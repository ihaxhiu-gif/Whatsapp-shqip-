import React, { useMemo, useState } from "react";
import { Check, Film, Link2, Loader2, Search, Send, Share2, Users, X } from "lucide-react";
import type { ChatRoom, MessagePayloadPlain, MessageType, SocialVideoMeta } from "../types.ts";
import {
  buildLocalSocialVideoFallback,
  detectSocialVideoPlatform,
  getPlatformBadgeInfo,
  resolveSocialVideoMeta,
} from "../utils/socialVideo.ts";

/* ---------------- FORWARD MESSAGE / VIDEO MODAL ---------------- */
interface ForwardModalProps {
  open: boolean;
  chats: ChatRoom[];
  myUsername: string;
  previewText: string;
  onClose: () => void;
  onForwardToChats: (targetChatIds: string[]) => Promise<void>;
}

export const ForwardModal: React.FC<ForwardModalProps> = ({
  open,
  chats,
  myUsername,
  previewText,
  onClose,
  onForwardToChats,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sending, setSending] = useState(false);

  const eligibleChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chats.filter((c) => {
      if (c.participants.includes("@developer") && myUsername !== "@developer") return false;
      if (!c.isGroup && c.requestStatus && c.requestStatus !== "accepted") return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.username.toLowerCase().includes(q);
    });
  }, [chats, myUsername, query]);

  if (!open) return null;

  const toggleChat = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleConfirm = async () => {
    if (selectedIds.length === 0 || sending) return;
    setSending(true);
    try {
      await onForwardToChats(selectedIds);
      setSelectedIds([]);
      setQuery("");
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[72] flex items-center justify-center bg-[#0b141a]/65 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-5 text-[var(--text-primary)] shadow-[var(--shadow-soft)] max-h-[86dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Share2 className="h-5 w-5 text-[var(--accent-teal)]" />
            <h3 className="text-[17px] font-extrabold">Përcill (Forward)</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-3 py-2 text-xs text-[var(--text-secondary)] truncate">
          {previewText}
        </div>

        <div className="mb-2.5 flex items-center gap-2 rounded-[10px] bg-[var(--bg-input-muted)] px-3 py-2">
          <Search className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Kërko bisedë, temë ose grup..."
            className="w-full bg-transparent text-xs text-[var(--text-primary)] outline-none"
          />
        </div>

        <div className="flex-1 overflow-y-auto space-y-1.5 rounded-xl border border-[var(--border-color)] p-2 min-h-[180px] max-h-[42dvh]">
          {eligibleChats.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">
              Nuk u gjet asnjë bisedë ose grup i gatshëm.
            </div>
          ) : (
            eligibleChats.map((c) => {
              const picked = selectedIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleChat(c.id)}
                  className={`flex w-full min-h-[44px] items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                    picked ? "bg-[var(--accent-green)]/12" : "hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: c.color || "#008069" }}
                    >
                      {c.isGroup ? <Users className="h-4 w-4" /> : c.initials}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold">{c.name}</div>
                      <div className="truncate text-[11px] text-[var(--text-muted)]">
                        {c.parentChatId ? `#${c.name} (Temë)` : c.isGroup ? "Grup E2EE" : c.username}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      picked
                        ? "border-[var(--accent-green)] bg-[var(--accent-green)] text-white"
                        : "border-[var(--border-color)]"
                    }`}
                  >
                    {picked && <Check className="h-3 w-3" />}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <button
          type="button"
          disabled={selectedIds.length === 0 || sending}
          onClick={handleConfirm}
          className="mt-3.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-green)] px-4 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
        >
          {sending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          Dërgo te {selectedIds.length > 0 ? `${selectedIds.length} biseda` : "të zgjedhurit"}
        </button>
      </div>
    </div>
  );
};

/* ---------------- SOCIAL VIDEO FORWARD MODAL (TikTok / Instagram / Facebook / YouTube / X) ---------------- */
interface SocialVideoModalProps {
  open: boolean;
  authToken: string;
  chats: ChatRoom[];
  activeChatId: string | null;
  myUsername: string;
  initialUrl?: string;
  onClose: () => void;
  onSendSocialVideo: (
    targetChatIds: string[],
    type: MessageType,
    payload: MessagePayloadPlain
  ) => Promise<void>;
}

export const SocialVideoModal: React.FC<SocialVideoModalProps> = ({
  open,
  authToken,
  chats,
  activeChatId,
  myUsername,
  initialUrl = "",
  onClose,
  onSendSocialVideo,
}) => {
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [caption, setCaption] = useState("");
  const [resolving, setResolving] = useState(false);
  const [resolvedMeta, setResolvedMeta] = useState<SocialVideoMeta | null>(() =>
    initialUrl ? buildLocalSocialVideoFallback(initialUrl) : null
  );
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    activeChatId ? [activeChatId] : []
  );
  const [sending, setSending] = useState(false);

  React.useEffect(() => {
    if (open) {
      if (initialUrl) {
        setUrlInput(initialUrl);
        setResolvedMeta(buildLocalSocialVideoFallback(initialUrl));
      }
      if (activeChatId) {
        setSelectedIds((prev) => (prev.length > 0 ? prev : [activeChatId]));
      }
    }
  }, [open, initialUrl, activeChatId]);

  if (!open) return null;

  const eligibleChats = chats.filter(
    (c) =>
      (myUsername === "@developer" || !c.participants.includes("@developer")) &&
      (c.isGroup || !c.requestStatus || c.requestStatus === "accepted")
  );

  const handleResolve = async () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (!detectSocialVideoPlatform(trimmed)) {
      setError("Vendos një link të vlefshëm nga TikTok, Instagram, Facebook, YouTube ose X.");
      return;
    }
    setError(null);
    setResolving(true);
    try {
      const meta = await resolveSocialVideoMeta(trimmed, authToken);
      setResolvedMeta(meta);
    } finally {
      setResolving(false);
    }
  };

  const toggleChat = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSend = async () => {
    if (selectedIds.length === 0 || sending) return;
    const trimmed = urlInput.trim();
    let meta = resolvedMeta;
    if (!meta && trimmed) {
      meta = await resolveSocialVideoMeta(trimmed, authToken);
    }
    if (!meta) {
      setError("Vendos një link video nga TikTok, Instagram, Facebook, YouTube ose X.");
      return;
    }
    setSending(true);
    try {
      await onSendSocialVideo(selectedIds, "text", {
        text: caption.trim() || meta.title || meta.originalUrl,
        caption: caption.trim() || undefined,
        socialVideo: meta,
      });
      setUrlInput("");
      setCaption("");
      setResolvedMeta(null);
      setError(null);
      onClose();
    } finally {
      setSending(false);
    }
  };

  const badge = resolvedMeta ? getPlatformBadgeInfo(resolvedMeta.platform) : null;

  return (
    <div
      className="fixed inset-0 z-[72] flex items-center justify-center bg-[#0b141a]/65 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-5 text-[var(--text-primary)] shadow-[var(--shadow-soft)] max-h-[88dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Film className="h-5 w-5 text-[var(--accent-teal)]" />
            <h3 className="text-[17px] font-extrabold">Përcill Video Sociale</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-3 text-xs text-[var(--text-secondary)]">
          Ngjit linkun e videos nga <strong>TikTok</strong>, <strong>Instagram Reels</strong>,{" "}
          <strong>Facebook</strong>, <strong>YouTube</strong> ose <strong>X</strong> dhe përcille
          direkt në biseda apo grupe.
        </p>

        <div className="flex gap-2">
          <div className="flex flex-1 items-center gap-2 rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2">
            <Link2 className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
            <input
              type="url"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                setError(null);
              }}
              placeholder="https://www.tiktok.com/... ose instagram.com/reel/..."
              className="w-full bg-transparent text-xs text-[var(--text-primary)] outline-none"
            />
          </div>
          <button
            type="button"
            disabled={resolving || !urlInput.trim()}
            onClick={handleResolve}
            className="h-10 shrink-0 rounded-[10px] bg-[var(--accent-teal)] px-3.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {resolving ? "..." : "Kontrollo"}
          </button>
        </div>

        {error && (
          <div className="mt-2 rounded-lg bg-red-600/12 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        {resolvedMeta && badge && (
          <div className="mt-3 overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)]">
            {resolvedMeta.thumbnailUrl && (
              <img
                src={resolvedMeta.thumbnailUrl}
                alt={resolvedMeta.title || "Video preview"}
                className="max-h-40 w-full object-cover"
              />
            )}
            <div className="p-3">
              <div className="flex items-center gap-2">
                <span
                  className="rounded px-2 py-0.5 text-[10px] font-bold"
                  style={{ backgroundColor: badge.bg, color: badge.text }}
                >
                  {badge.label}
                </span>
                {resolvedMeta.author && (
                  <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                    @{resolvedMeta.author.replace(/^@/, "")}
                  </span>
                )}
              </div>
              <div className="mt-1 text-xs font-bold line-clamp-2">
                {resolvedMeta.title || resolvedMeta.originalUrl}
              </div>
            </div>
          </div>
        )}

        <input
          type="text"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Shto koment (opsionale)..."
          className="mt-3 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-green)]"
        />

        <div className="mt-3">
          <div className="mb-1.5 text-xs font-bold text-[var(--text-secondary)]">
            Dërgo në ({selectedIds.length} të zgjedhur):
          </div>
          <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-[var(--border-color)] p-2">
            {eligibleChats.map((c) => {
              const picked = selectedIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleChat(c.id)}
                  className={`flex w-full min-h-[40px] items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs cursor-pointer ${
                    picked ? "bg-[var(--accent-green)]/12" : "hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <span className="truncate font-semibold">
                    {c.parentChatId ? `${c.username}` : c.name}
                  </span>
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      picked
                        ? "border-[var(--accent-green)] bg-[var(--accent-green)] text-white"
                        : "border-[var(--border-color)]"
                    }`}
                  >
                    {picked && <Check className="h-2.5 w-2.5" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          disabled={!urlInput.trim() || selectedIds.length === 0 || sending}
          onClick={handleSend}
          className="mt-3.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-green)] px-4 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
        >
          <Send className="h-4 w-4" />
          {sending ? "Duke dërguar..." : "Përcill Videon (E2EE)"}
        </button>
      </div>
    </div>
  );
};
