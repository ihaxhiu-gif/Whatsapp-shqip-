import type { ChatMessage, ChatRoom, DisappearMode } from "../types";

export function formatTimeNow(): string {
  return new Date().toLocaleTimeString("sq-AL", { hour: "2-digit", minute: "2-digit" });
}

export function getDisappearLabel(mode?: DisappearMode): string {
  if (mode === "1m") return "1 minutë";
  if (mode === "1h") return "1 orë";
  if (mode === "12h") return "12 orë";
  if (mode === "24h") return "24 orë";
  if (mode === "7d") return "7 ditë";
  return "Joaktiv";
}

export function getMessagePreview(msg?: ChatMessage): string {
  if (!msg) return "Bisedë e re e enkriptuar 🔒";
  if (msg.deletedForEveryone) return "🚫 Ky mesazh u fshi";
  const body = msg.decrypted || msg.localPlaintext;
  if (msg.viewOnce) {
    if (msg.type === "photo") return "① Foto (Shiko një herë)";
    if (msg.type === "video") return "① Video (Shiko një herë)";
    if (msg.type === "voice") return "① Audio (Dëgjo një herë)";
  }
  if (msg.type === "sticker") {
    return body?.sticker?.label ? `🧩 Sticker: ${body.sticker.label}` : "🧩 Sticker";
  }
  if (msg.type === "poll") {
    const q = msg.pollData?.question || body?.poll?.question;
    return q ? `📊 Sondazh: ${q}` : "📊 Sondazh";
  }
  if (msg.type === "location") {
    return body?.location?.label
      ? `📍 ${body.location.label}`
      : "📍 Vendndodhje e ndarë";
  }
  if (msg.type === "photo") {
    if (body?.caption) return `📷 ${body.caption}`;
    return "📷 Foto";
  }
  if (msg.type === "video") {
    if (body?.socialVideo) {
      return `🎬 Video (${body.socialVideo.platform.toUpperCase()})`;
    }
    if (body?.caption) return `🎥 ${body.caption}`;
    return "🎥 Video";
  }
  if (msg.type === "voice") {
    if (body?.transcript) return `🎤 "${body.transcript}"`;
    return `🎤 Mesazh zanor (${body?.duration || "0:03"})`;
  }
  if (msg.type === "doc") return `📄 ${body?.fileName || "Dokument"}`;
  if (msg.type === "call") {
    return body?.callType === "video" ? "📹 Video Call" : "📞 Voice Call";
  }
  return body?.editedText || body?.text || "🔒 Mesazh i enkriptuar";
}

export interface SmartSearchFilters {
  query?: string;
  senderUsername?: string;
  dateFrom?: string; // YYYY-MM-DD
  dateTo?: string; // YYYY-MM-DD
}

export function matchesSmartSearch(
  msg: ChatMessage,
  filters: SmartSearchFilters
): boolean {
  if (msg.deletedForEveryone) return false;
  if (filters.senderUsername && msg.senderUsername !== filters.senderUsername) {
    return false;
  }
  if (filters.dateFrom) {
    const startTs = new Date(`${filters.dateFrom}T00:00:00`).getTime();
    if (Number.isFinite(startTs) && msg.createdAt < startTs) return false;
  }
  if (filters.dateTo) {
    const endTs = new Date(`${filters.dateTo}T23:59:59.999`).getTime();
    if (Number.isFinite(endTs) && msg.createdAt > endTs) return false;
  }
  const q = (filters.query || "").trim().toLowerCase();
  if (!q) return true;
  const body = msg.decrypted || msg.localPlaintext;
  const haystacks = [
    body?.editedText,
    body?.text,
    body?.caption,
    body?.transcript,
    body?.fileName,
    body?.location?.label,
    msg.pollData?.question,
    msg.senderName,
    msg.senderUsername,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystacks.includes(q);
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function normalizeChatSort(chats: ChatRoom[]): ChatRoom[] {
  return [...chats].sort((a, b) => (b.lastActivityAt || 0) - (a.lastActivityAt || 0));
}

export interface ExtractedChatLink {
  url: string;
  host: string;
  msgId: string;
  senderName: string;
  time: string;
  dateLabel: string;
  createdAt: number;
}

export function extractUrlsFromText(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/https?:\/\/[^\s<>"')\]}]+/gi) || [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,!?;:]+$/, "");
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
      if (!seen.has(parsed.href)) {
        seen.add(parsed.href);
        out.push(parsed.href);
      }
    } catch {
      // ignore invalid URL
    }
  }
  return out;
}

export function extractChatLinks(
  messages: ChatMessage[],
  currentUsername: string,
  isDeveloper = false
): ExtractedChatLink[] {
  const nowTs = Date.now();
  const list: ExtractedChatLink[] = [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    const plain = m.decrypted || m.localPlaintext;
    const isViewOnce = Boolean(m.viewOnce || plain?.viewOnce);
    if (isViewOnce || m.deletedForEveryone) continue;
    if (!isDeveloper) {
      if (m.deletedForUsers && m.deletedForUsers[currentUsername]) continue;
      if (m.isInternalDevNote) continue;
      if (m.expiresAt && nowTs >= m.expiresAt) continue;
    }
    const candidates = [
      plain?.editedText,
      plain?.text,
      plain?.caption,
      plain?.socialVideo?.originalUrl,
    ].filter((v): v is string => typeof v === "string" && v.length > 0);
    const seenInMsg = new Set<string>();
    for (const chunk of candidates) {
      for (const href of extractUrlsFromText(chunk)) {
        if (seenInMsg.has(href)) continue;
        seenInMsg.add(href);
        let host = href;
        try {
          host = new URL(href).hostname.replace(/^www\./, "");
        } catch {
          // keep href
        }
        list.push({
          url: href,
          host,
          msgId: m.id,
          senderName: m.senderName,
          time: m.time,
          dateLabel: m.dateLabel || "Sot",
          createdAt: m.createdAt,
        });
      }
    }
  }
  return list;
}

const CHAT_DRAFTS_STORAGE_KEY = "wa_chat_drafts_v1";

export function loadChatDrafts(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CHAT_DRAFTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim().length > 0) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function getChatDraft(chatId: string): string {
  if (!chatId) return "";
  return loadChatDrafts()[chatId] || "";
}

export function saveChatDraft(chatId: string, text: string): Record<string, string> {
  const current = loadChatDrafts();
  if (!chatId) return current;
  if (text.trim().length === 0) {
    delete current[chatId];
  } else {
    current[chatId] = text.slice(0, 4000);
  }
  const keys = Object.keys(current);
  if (keys.length > 80) {
    for (const oldKey of keys.slice(0, keys.length - 80)) {
      delete current[oldKey];
    }
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CHAT_DRAFTS_STORAGE_KEY, JSON.stringify(current));
    } catch {
      // ignore quota error
    }
  }
  return current;
}
