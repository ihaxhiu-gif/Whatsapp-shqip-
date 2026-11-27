import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { WebSocketServer, WebSocket } from "ws";
import type * as WebPushNS from "web-push";
import { createServer as createViteServer } from "vite";
import {
  cleanupMediaBlobs,
  deleteAuthSessionByHash,
  deleteAuthSessionByToken,
  deleteAuthSessionsByUsername,
  deleteChatRecord,
  deleteNativePushTokenRecord,
  deletePushSubscriptionRecord,
  deleteScheduledCallRecord,
  deleteUserCompletely,
  deleteVoiceChannelRecord,
  findAuthSessionByToken,
  getMediaBlobRecord,
  getMediaStorageStats,
  hashSessionToken,
  insertAdminAuditLogRecord,
  insertAuthSession,
  insertFeedbackRecord,
  insertMediaBlobRecord,
  insertMessageRecord,
  insertReportRecord,
  insertScheduledCallRecord,
  insertStoryRecord,
  insertVoiceChannelRecord,
  listActiveAuthSessions,
  loadOrInitAppState,
  loadOrInitRtcSecretsConfig,
  markChatMessagesReadInDb,
  resetUserDeviceLock,
  saveRtcSecretsConfig,
  SESSION_TTL_MS,
  setUserBanStatus,
  updateAppConfigMeta,
  updateMessageRecord,
  updateReportStatusRecord,
  updateStoryRecord,
  updateUserLastSeen,
  updateUserPreferences,
  updateUserProfileAvatar,
  updateUserRecoveryBackup,
  updateUserVaultSettings,
  upsertChatRecord,
  upsertNativePushTokenRecord,
  upsertPushSubscriptionRecord,
  upsertStickerPackRecord,
  upsertUserRecord,
  type AuthSessionRecord,
  type NativePushTokenRecord,
  type ServerAuditLog,
  type ServerChat,
  type ServerFeedback,
  type ServerMessage,
  type ServerReport,
  type ServerRtcSecretsConfig,
  type ServerScheduledCall,
  type ServerStickerPack,
  type ServerStory,
  type ServerUserRecord,
  type ServerVoiceChannel,
  type StoredKeyPair,
} from "./src/db/repository.ts";
import {
  DEFAULT_APP_SETTINGS,
  type DbAppSettings,
  type DbEncryptedEnvelope,
  type DbGlobalAnnouncement,
  type DbPollData,
  type DbStoryComment,
} from "./src/db/schema.ts";
import { getApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import "./src/lib/firebase-admin.ts";
import {
  createRequireAuth,
  verifyOptionalFirebaseToken,
  type AuthenticatedRequest,
} from "./src/middleware/auth.ts";
import {
  createDefaultGroupRoles,
  DEFAULT_GROUP_TOPICS,
  hasGroupPermission,
  PERM_ALL,
  PERM_CAN_ADD_MEMBERS,
  PERM_CAN_DELETE_OTHERS,
  PERM_CAN_MANAGE_ROLES,
  PERM_CAN_MANAGE_TOPICS,
  PERM_CAN_PIN,
  PERM_CAN_SPEAK_IN_VOICE,
} from "./src/utils/permissions.ts";

const require = createRequire(import.meta.url);
const webpush = require("web-push") as typeof WebPushNS;

const PORT = Number(process.env.PORT || 3000);
const subtle = crypto.webcrypto.subtle;
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
const DISAPPEAR_MS_MAP: Record<string, number> = {
  never: 0,
  "1m": 60 * 1000,
  "1h": 60 * 60 * 1000,
  "12h": 12 * 60 * 60 * 1000,
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
};

function normalizeDisappearMode(raw: unknown): ServerChat["disappearMode"] {
  if (raw === "1m" || raw === "1h" || raw === "12h" || raw === "24h" || raw === "7d") {
    return raw;
  }
  return "never";
}

function getDisappearExpiresAt(mode: ServerChat["disappearMode"] | undefined, nowTs: number): number | null {
  const ms = DISAPPEAR_MS_MAP[mode || "never"] || 0;
  return ms > 0 ? nowTs + ms : null;
}

// Precomputed scrypt salt:hash for the built-in developer access credential (env DEVELOPER_PASSWORD overrides cleanly)
const DEFAULT_DEV_PASSWORD_HASH =
  "d432a8a3b1c2b4615f8fe580922c1eec:0186761df91ed039d6b678c968519ef5039bbf83461c8386d5d40111e5a78a92";

interface VoiceParticipantRuntime {
  username: string;
  displayName: string;
  initials: string;
  color: string;
  muted: boolean;
  deafened: boolean;
  speaking: boolean;
  screenSharing: boolean;
  canSpeak: boolean;
}

interface RuntimeState {
  anchorKeyPair: StoredKeyPair;
  vapidKeys: { publicKey: string; privateKey: string };
  developerPasswordHash: string;
  settings: DbAppSettings;
  globalAnnouncement: DbGlobalAnnouncement | null;
  pushSubscriptions: Record<string, WebPushNS.PushSubscription[]>;
  nativePushTokens: Record<string, NativePushTokenRecord[]>;
  deviceRegistry: Record<string, string>;
  users: Record<string, ServerUserRecord>;
  chats: ServerChat[];
  voiceChannels: ServerVoiceChannel[];
  stickerPacks: ServerStickerPack[];
  stories: ServerStory[];
  feedbacks: ServerFeedback[];
  reports: ServerReport[];
  auditLogs: ServerAuditLog[];
  scheduledCalls: ServerScheduledCall[];
  rtcConfig: ServerRtcSecretsConfig;
}

interface ActiveCallInfo {
  callId: string;
  chatId: string;
  callType: "audio" | "video";
  fromUsername: string;
  fromName: string;
  fromInitials: string;
  fromColor: string;
  targets: string[];
  joinedParticipants: string[];
  inviteCode?: string;
  createdAt: number;
}

function getTimeNow(): string {
  return new Date().toLocaleTimeString("sq-AL", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function normalizeUsername(raw: unknown): string {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9._-]/g, "");
  return cleaned ? `@${cleaned}` : "";
}

function buildInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => (p[0] ? p[0].toUpperCase() : ""))
      .join("") || "U"
  );
}

function pickAvatarColor(seed: string): string {
  const palette = ["#0284c7", "#7c3aed", "#db2777", "#059669", "#0d9488", "#2563eb", "#ea580c"];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length];
}

async function generateEcdhKeyPair(): Promise<StoredKeyPair> {
  const kp = await subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveKey", "deriveBits"]
  );
  const publicKeyJwk = (await subtle.exportKey("jwk", kp.publicKey)) as JsonWebKey;
  const privateKeyJwk = (await subtle.exportKey("jwk", kp.privateKey)) as JsonWebKey;
  return { publicKeyJwk, privateKeyJwk };
}

let state: RuntimeState | null = null;
let loadPromise: Promise<void> | null = null;
let vapidConfigured = false;

const activeTokens = new Map<string, AuthSessionRecord>();
const socketsByUser = new Map<string, Set<WebSocket>>();
const developerSockets = new Set<WebSocket>();
const devCallObservers = new Map<string, Set<WebSocket>>();
const devVoiceObservers = new Map<string, Set<WebSocket>>();
const activeCalls = new Map<string, ActiveCallInfo>();
const activeCallRingTimers = new Map<string, ReturnType<typeof setInterval>>();
const viewOnceMediaMap = new Map<string, { chatId: string; messageId: string }>();
const autoReplyCooldownMap = new Map<string, number>();
const inviteCodesMap = new Map<
  string,
  {
    code: string;
    kind: "user" | "group" | "call";
    targetId: string;
    createdBy: string;
    callType?: "audio" | "video";
    createdAt: number;
    expiresAt: number;
  }
>();

function stopCallRingPushLoop(callId: string): void {
  const timer = activeCallRingTimers.get(callId);
  if (timer) {
    clearInterval(timer);
    activeCallRingTimers.delete(callId);
  }
}

function getCallDeclineHmacSecret(): Buffer {
  const seed = state?.vapidKeys?.privateKey || process.env.VAPID_PRIVATE_KEY || "wa-call-hmac";
  return crypto.createHash("sha256").update(seed).digest();
}

function signCallDeclineToken(callId: string, chatId: string, username: string): string {
  const exp = Date.now() + 95_000;
  const payload = `${callId}|${chatId}|${username}|${exp}`;
  const sig = crypto
    .createHmac("sha256", getCallDeclineHmacSecret())
    .update(payload)
    .digest("base64url");
  return `${Buffer.from(payload, "utf8").toString("base64url")}.${sig}`;
}

function verifyCallDeclineToken(
  token: string,
  expectedCallId: string,
  expectedChatId: string
): { valid: boolean; username: string } {
  try {
    const [b64Payload, sig] = String(token || "").split(".");
    if (!b64Payload || !sig) return { valid: false, username: "" };
    const payload = Buffer.from(b64Payload, "base64url").toString("utf8");
    const expectedSig = crypto
      .createHmac("sha256", getCallDeclineHmacSecret())
      .update(payload)
      .digest("base64url");
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, username: "" };
    }
    const [callId, chatId, username, expStr] = payload.split("|");
    const exp = Number(expStr || 0);
    if (!callId || callId !== expectedCallId || chatId !== expectedChatId || Date.now() > exp) {
      return { valid: false, username: "" };
    }
    return { valid: true, username: normalizeUsername(username) };
  } catch {
    return { valid: false, username: "" };
  }
}
const voiceParticipantsByChannel = new Map<string, Map<string, VoiceParticipantRuntime>>();
const voiceChannelBySocket = new Map<WebSocket, { channelId: string; username: string }>();
const pendingCallSignalsByUser = new Map<
  string,
  Array<{ callId: string; payload: Record<string, unknown>; expiresAt: number }>
>();
let globalCallSignalSeq = 0;
const callSignalHistory = new Map<
  string,
  Array<{
    seq: number;
    fromUsername: string;
    toUsername?: string;
    payload: Record<string, unknown>;
    expiresAt: number;
  }>
>();

function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(secret, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

function verifySecret(secret: string, storedHash: string): boolean {
  try {
    const [salt, hex] = storedHash.split(":");
    if (!salt || !hex) return false;
    const actual = crypto.scryptSync(secret, salt, 32);
    const expected = Buffer.from(hex, "hex");
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

const DEFAULT_PUBLIC_ORIGIN =
  "https://ais-pre-ktt6avz7xnqqh2xu33kcba-84403499208.europe-west2.run.app";

function getPublicOrigin(): string {
  const envOrigin = String(process.env.APP_URL || "").trim().replace(/\/+$/, "");
  if (envOrigin && /^https?:\/\//i.test(envOrigin) && !envOrigin.includes("localhost")) {
    return envOrigin;
  }
  return DEFAULT_PUBLIC_ORIGIN;
}

const ALLOWED_CORS_ORIGINS = new Set<string>([
  "capacitor://localhost",
  "https://localhost",
  "http://localhost",
  "http://localhost:3000",
  "https://ais-pre-ktt6avz7xnqqh2xu33kcba-84403499208.europe-west2.run.app",
  "https://ais-dev-ktt6avz7xnqqh2xu33kcba-84403499208.europe-west2.run.app",
]);

if (process.env.APP_URL) {
  ALLOWED_CORS_ORIGINS.add(String(process.env.APP_URL).trim().replace(/\/+$/, ""));
}

const authAttemptTracker = new Map<
  string,
  { failures: number; windowStart: number; lockedUntil: number }
>();

function checkAuthRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = authAttemptTracker.get(key);
  if (!entry) return { allowed: true, retryAfterSec: 0 };
  if (entry.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
    };
  }
  if (now - entry.windowStart > 15 * 60 * 1000) {
    authAttemptTracker.delete(key);
    return { allowed: true, retryAfterSec: 0 };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordAuthFailure(key: string): { locked: boolean; retryAfterSec: number } {
  const now = Date.now();
  let entry = authAttemptTracker.get(key);
  if (!entry || now - entry.windowStart > 15 * 60 * 1000) {
    entry = { failures: 0, windowStart: now, lockedUntil: 0 };
  }
  entry.failures += 1;
  if (entry.failures >= 8) {
    entry.lockedUntil = now + 10 * 60 * 1000;
    authAttemptTracker.set(key, entry);
    return { locked: true, retryAfterSec: 600 };
  }
  authAttemptTracker.set(key, entry);
  return { locked: false, retryAfterSec: 0 };
}

function clearAuthFailures(key: string): void {
  authAttemptTracker.delete(key);
}

function isValidWebPushEndpoint(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== "https:") return false;
    const h = parsed.hostname.toLowerCase();
    return (
      h === "fcm.googleapis.com" ||
      h === "android.googleapis.com" ||
      h.endsWith(".push.google.com") ||
      h.endsWith(".push.services.mozilla.com") ||
      h === "web.push.apple.com" ||
      h.endsWith(".push.apple.com") ||
      h.endsWith(".notify.windows.com")
    );
  } catch {
    return false;
  }
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    h === "localhost" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h === "::1" ||
    h.startsWith("fc") ||
    h.startsWith("fd") ||
    h.startsWith("fe80:")
  ) {
    return true;
  }
  const ipv4Match = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

function isAllowedSocialHost(h: string): boolean {
  if (isPrivateOrLocalHostname(h)) return false;
  return (
    h === "tiktok.com" ||
    h.endsWith(".tiktok.com") ||
    h === "instagram.com" ||
    h.endsWith(".instagram.com") ||
    h === "ddinstagram.com" ||
    h === "facebook.com" ||
    h.endsWith(".facebook.com") ||
    h === "fb.watch" ||
    h.endsWith(".fb.watch") ||
    h === "youtube.com" ||
    h.endsWith(".youtube.com") ||
    h === "youtu.be" ||
    h === "x.com" ||
    h === "twitter.com" ||
    h.endsWith(".twitter.com")
  );
}

async function encryptServerPayloadForKey(
  plain: Record<string, unknown>,
  recipientPublicKeyJwk: JsonWebKey,
  senderKeyPair: StoredKeyPair
): Promise<DbEncryptedEnvelope> {
  const senderPriv = await subtle.importKey(
    "jwk",
    senderKeyPair.privateKeyJwk,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveBits"]
  );
  const recipientPub = await subtle.importKey(
    "jwk",
    recipientPublicKeyJwk,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );
  const sharedBits = await subtle.deriveBits(
    { name: "ECDH", public: recipientPub },
    senderPriv,
    256
  );
  const digest = await subtle.digest("SHA-256", sharedBits);
  const aesKey = await subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt"]);
  const iv = crypto.randomBytes(12);
  const encoded = Buffer.from(JSON.stringify(plain), "utf8");
  const cipherBuf = await subtle.encrypt({ name: "AES-GCM", iv }, aesKey, encoded);
  return {
    algo: "ECDH-P256-AES-256-GCM",
    ivB64: iv.toString("base64"),
    cipherTextB64: Buffer.from(cipherBuf).toString("base64"),
    senderPubJwk: senderKeyPair.publicKeyJwk,
  };
}

async function importLegacyFileStoreIfNeeded(currentState: RuntimeState): Promise<void> {
  if (Object.keys(currentState.users).length > 0 || currentState.chats.length > 0) return;
  const legacyFile = path.resolve(process.cwd(), ".wa_data", "state.json");
  if (!fs.existsSync(legacyFile)) return;
  try {
    const raw = fs.readFileSync(legacyFile, "utf8");
    const parsed = JSON.parse(raw) as Partial<RuntimeState>;
    const legacyUsers = Object.values(parsed.users || {});
    for (const u of legacyUsers) {
      if (!u || !u.username || u.username === "@developer" || !u.publicKeyJwk) continue;
      const rec: ServerUserRecord = {
        username: u.username,
        name: u.name || u.username.slice(1),
        initials: u.initials || buildInitials(u.name || u.username.slice(1)),
        color: u.color || pickAvatarColor(u.username),
        bio: u.bio || "Përdorues WhatsApp E2EE",
        deviceId: u.deviceId || null,
        publicKeyJwk: u.publicKeyJwk,
        lastSeen: u.lastSeen || "së fundmi",
        isBanned: false,
      };
      await upsertUserRecord(rec);
      currentState.users[rec.username] = rec;
      if (rec.deviceId) currentState.deviceRegistry[rec.username] = rec.deviceId;
    }
    for (const c of parsed.chats || []) {
      if (!c || !c.id) continue;
      await upsertChatRecord(c);
      for (const m of c.messages || []) {
        await insertMessageRecord({ ...m, chatId: c.id });
      }
      currentState.chats.push(c);
    }
    for (const s of parsed.stories || []) {
      if (!s || !s.id) continue;
      await insertStoryRecord(s);
      currentState.stories.push(s);
    }
    for (const fb of parsed.feedbacks || []) {
      if (!fb || !fb.id) continue;
      await insertFeedbackRecord(fb);
      currentState.feedbacks.push(fb);
    }
  } catch (err) {
    console.warn("Legacy .wa_data import skipped:", err);
  }
}

async function ensureStoreLoaded(): Promise<void> {
  if (state) return;
  if (!loadPromise) {
    loadPromise = (async () => {
      try {
        const loaded = await loadOrInitAppState(async () => ({
          anchorKeyPair: await generateEcdhKeyPair(),
          vapidKeys: webpush.generateVAPIDKeys(),
          developerPasswordHash: process.env.DEVELOPER_PASSWORD
            ? hashSecret(process.env.DEVELOPER_PASSWORD)
            : DEFAULT_DEV_PASSWORD_HASH,
        }));
        const nextState: RuntimeState = {
          anchorKeyPair: loaded.anchorKeyPair,
          vapidKeys: loaded.vapidKeys,
          developerPasswordHash: loaded.developerPasswordHash || DEFAULT_DEV_PASSWORD_HASH,
          settings: loaded.settings || { ...DEFAULT_APP_SETTINGS },
          globalAnnouncement: loaded.globalAnnouncement ?? null,
          pushSubscriptions: loaded.pushSubscriptions,
          nativePushTokens: loaded.nativePushTokens || {},
          deviceRegistry: loaded.deviceRegistry,
          users: loaded.users,
          chats: loaded.chats,
          voiceChannels: loaded.voiceChannels || [],
          stickerPacks: loaded.stickerPacks || [],
          stories: loaded.stories,
          feedbacks: loaded.feedbacks,
          reports: loaded.reports || [],
          auditLogs: loaded.auditLogs || [],
          scheduledCalls: loaded.scheduledCalls || [],
          rtcConfig: await loadOrInitRtcSecretsConfig(loaded.anchorKeyPair),
        };
        await importLegacyFileStoreIfNeeded(nextState);
        state = nextState;
        for (const sess of loaded.sessions) {
          if (!state.users[sess.username]?.isBanned) {
            activeTokens.set(sess.token, sess);
          }
        }
        if (!vapidConfigured && state.vapidKeys.publicKey && state.vapidKeys.privateKey) {
          webpush.setVapidDetails(
            "mailto:push@whatsappshqip.app",
            state.vapidKeys.publicKey,
            state.vapidKeys.privateKey
          );
          vapidConfigured = true;
        }
      } catch (err) {
        loadPromise = null;
        throw err;
      }
    })();
  }
  await loadPromise;
}

async function recordDevAudit(
  actorUsername: string,
  action: string,
  target: string,
  details: string
): Promise<void> {
  if (!state) return;
  const entry: ServerAuditLog = {
    id: `aud_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
    actorUsername,
    action,
    target,
    details,
    createdAt: Date.now(),
  };
  state.auditLogs.unshift(entry);
  state.auditLogs = state.auditLogs.slice(0, 300);
  await insertAdminAuditLogRecord(entry).catch(() => {});
  sendToDeveloperSockets({ type: "dev:audit_log", entry });
}

function getActiveCallsSnapshotForDev() {
  if (!state) return [];
  const now = Date.now();
  const out: Array<
    ActiveCallInfo & {
      isGroup: boolean;
      chatName: string;
    }
  > = [];
  for (const [cid, call] of activeCalls.entries()) {
    if (now - call.createdAt > 3 * 3600_000) {
      activeCalls.delete(cid);
      continue;
    }
    const chat = state.chats.find((c) => c.id === call.chatId);
    out.push({
      ...call,
      isGroup: Boolean(chat?.isGroup),
      chatName: chat?.name || call.fromName,
    });
  }
  return out;
}

function emitDevActiveCallsUpdate(): void {
  sendToDeveloperSockets({
    type: "dev:active_calls",
    calls: getActiveCallsSnapshotForDev(),
  });
}

function getState(): RuntimeState {
  if (!state) {
    throw new Error("Application state not initialized yet.");
  }
  return state;
}

function queuePendingCallSignal(
  username: string,
  callId: string,
  payload: Record<string, unknown>
): void {
  if (!username || username === "@developer") return;
  const now = Date.now();
  const list = (pendingCallSignalsByUser.get(username) || []).filter((x) => x.expiresAt > now);
  list.push({ callId, payload, expiresAt: now + 45000 });
  pendingCallSignalsByUser.set(username, list.slice(-80));
}

function recordCallSignalHistory(
  callId: string,
  fromUsername: string,
  toUsername: string | undefined,
  payload: Record<string, unknown>
): number {
  globalCallSignalSeq += 1;
  const seq = globalCallSignalSeq;
  if (!callId) return seq;
  const now = Date.now();
  const list = (callSignalHistory.get(callId) || []).filter((x) => x.expiresAt > now);
  list.push({
    seq,
    fromUsername,
    toUsername,
    payload: { ...payload, seq },
    expiresAt: now + 60000,
  });
  callSignalHistory.set(callId, list.slice(-140));
  if (callSignalHistory.size > 200) {
    for (const [k, items] of callSignalHistory.entries()) {
      if (items.every((i) => i.expiresAt <= now)) {
        callSignalHistory.delete(k);
      }
    }
  }
  return seq;
}

function getOnlineUsernamesForViewer(): string[] {
  const result: string[] = [];
  for (const [uname, set] of socketsByUser.entries()) {
    if (uname === "@developer") continue;
    if (set.size > 0) {
      result.push(uname);
    }
  }
  return result;
}

function sanitizeUserForClient(u: ServerUserRecord, isDeveloper: boolean) {
  const onlineSet = socketsByUser.get(u.username);
  const isOnline = !u.isBanned && Boolean(onlineSet && onlineSet.size > 0);
  return {
    username: u.username,
    name: u.name,
    initials: u.initials,
    color: u.color,
    avatarUrl: u.avatarUrl ?? null,
    bio: u.bio,
    publicKeyJwk: u.publicKeyJwk,
    online: isOnline,
    lastSeen: u.lastSeen,
    isBanned: Boolean(u.isBanned),
    ...(isDeveloper
      ? {
          deviceId: u.deviceId,
          banReason: u.banReason ?? null,
          bannedAt: u.bannedAt ?? null,
        }
      : {}),
  };
}

function formatChatForViewer(chat: ServerChat, viewerUsername: string, isDeveloper: boolean) {
  const st = getState();
  const now = Date.now();
  const clearedAt = !isDeveloper ? chat.clearedAtByUser?.[viewerUsername] || 0 : 0;

  if (!isDeveloper && chat.isGroup && (chat.pendingInviteUsers || []).includes(viewerUsername)) {
    return {
      ...chat,
      requestStatus: "pending" as const,
      requestedBy: chat.createdBy || "",
      requestedTo: viewerUsername,
      messages: [],
    };
  }

  const visibleMessages = chat.messages.filter((m) => {
    if (isDeveloper) {
      return true;
    }
    if (m.isInternalDevNote) return false;
    if (m.deletedForUsers && m.deletedForUsers[viewerUsername]) return false;
    if (m.expiresAt && now >= m.expiresAt) return false;
    if (clearedAt && m.createdAt <= clearedAt) return false;
    return true;
  });

  if (!isDeveloper && !chat.isGroup && chat.participants.length === 2) {
    const peerUsername = chat.participants.find((p) => p !== viewerUsername) || chat.participants[0];
    const peer = st.users[peerUsername];
    if (peer) {
      const peerOnline = Boolean(socketsByUser.get(peer.username)?.size);
      return {
        ...chat,
        name: peer.name,
        username: peer.username,
        initials: peer.initials,
        color: peer.color,
        avatarUrl: peer.avatarUrl ?? null,
        statusText: peerOnline ? "në linjë" : `aktiv ${peer.lastSeen || "së fundmi"}`,
        messages: visibleMessages,
      };
    }
  }

  return {
    ...chat,
    messages: visibleMessages,
  };
}

function hasAcceptedDmBetween(st: RuntimeState, userA: string, userB: string): boolean {
  if (!userA || !userB || userA === userB) return false;
  const dmId = buildCanonicalDmId(userA, userB);
  const dm = st.chats.find((c) => c.id === dmId);
  if (!dm || dm.isGroup) return false;
  return !dm.requestStatus || dm.requestStatus === "accepted";
}

async function emitGroupSystemNotice(parentChat: ServerChat, noticeText: string): Promise<void> {
  const st = getState();
  const nowStr = getTimeNow();
  const nowTs = Date.now();
  const encryptedByRecipient: Record<string, DbEncryptedEnvelope> = {};
  for (const participant of parentChat.participants) {
    if (participant === "@developer") continue;
    const u = st.users[participant];
    if (!u?.publicKeyJwk) continue;
    try {
      encryptedByRecipient[participant] = await encryptServerPayloadForKey(
        { text: noticeText },
        u.publicKeyJwk,
        st.anchorKeyPair
      );
    } catch {
      // skip broken JWK
    }
  }
  const anchorEncrypted = await encryptServerPayloadForKey(
    { text: noticeText },
    st.anchorKeyPair.publicKeyJwk,
    st.anchorKeyPair
  );
  const sysMsg: ServerMessage = {
    id: `sys_${nowTs}_${crypto.randomBytes(4).toString("hex")}`,
    chatId: parentChat.id,
    senderUsername: "@system",
    senderName: "Njoftim Grupi",
    senderType: "system_note",
    type: "text",
    time: nowStr,
    dateLabel: "Sot",
    createdAt: nowTs,
    expiresAt: getDisappearExpiresAt(parentChat.disappearMode, nowTs),
    status: "delivered",
    reactions: [],
    silent: true,
    encryptedByRecipient,
    anchorEncrypted,
    isInternalDevNote: false,
  };
  parentChat.messages.push(sysMsg);
  parentChat.lastTime = nowStr;
  parentChat.lastActivityAt = nowTs;
  await insertMessageRecord(sysMsg);
  await upsertChatRecord(parentChat);

  for (const participant of parentChat.participants) {
    sendToUserSockets(participant, {
      type: "message:new",
      chatId: parentChat.id,
      message: sysMsg,
    });
  }
  sendToDeveloperSockets({
    type: "message:new",
    chatId: parentChat.id,
    message: sysMsg,
  });
}

function getRootGroupChat(chat: ServerChat): ServerChat {
  if (!chat.parentChatId) return chat;
  const st = getState();
  return st.chats.find((c) => c.id === chat.parentChatId) || chat;
}

function getVoiceParticipantsSnapshot(
  chatsAllowed?: Set<string>
): Record<string, VoiceParticipantRuntime[]> {
  const st = getState();
  const out: Record<string, VoiceParticipantRuntime[]> = {};
  for (const vc of st.voiceChannels) {
    if (chatsAllowed && !chatsAllowed.has(vc.chatId)) continue;
    const map = voiceParticipantsByChannel.get(vc.id);
    out[vc.id] = map ? Array.from(map.values()) : [];
  }
  return out;
}

function broadcastVoiceChannelState(channelId: string): void {
  const st = getState();
  const vc = st.voiceChannels.find((v) => v.id === channelId);
  if (!vc) return;
  const parentChat = st.chats.find((c) => c.id === vc.chatId);
  if (!parentChat) return;
  const map = voiceParticipantsByChannel.get(channelId);
  const participants = map ? Array.from(map.values()) : [];
  const payload = {
    type: "voice:state",
    channelId,
    chatId: vc.chatId,
    participants,
  };
  for (const p of parentChat.participants) {
    sendToUserSockets(p, payload);
  }
  sendToDeveloperSockets(payload);
}

function isChatHiddenInVaultForUser(user: ServerUserRecord | undefined, chat: ServerChat): boolean {
  if (!user || !user.hiddenChatIds || user.hiddenChatIds.length === 0) return false;
  if (user.hiddenChatIds.includes(chat.id)) return true;
  if (chat.parentChatId && user.hiddenChatIds.includes(chat.parentChatId)) return true;
  return false;
}

function buildCanonicalDmId(userA: string, userB: string): string {
  const sorted = [userA, userB].sort();
  return `dm:${sorted[0]}|${sorted[1]}`;
}

function sendJson(ws: WebSocket, data: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

function sendToUserSockets(username: string, payload: unknown): void {
  if (username === "@developer") return;
  const set = socketsByUser.get(username);
  if (!set) return;
  for (const ws of set) {
    sendJson(ws, payload);
  }
}

function sendToDeveloperSockets(payload: unknown): void {
  for (const ws of developerSockets) {
    sendJson(ws, payload);
  }
}

let presenceTimer: ReturnType<typeof setTimeout> | null = null;

function broadcastPresence(): void {
  if (presenceTimer) return;
  presenceTimer = setTimeout(() => {
    presenceTimer = null;
    const onlineUsers = getOnlineUsernamesForViewer();
    const payload = { type: "presence:update", onlineUsers };
    for (const [uname, set] of socketsByUser.entries()) {
      if (uname === "@developer") continue;
      for (const ws of set) {
        sendJson(ws, payload);
      }
    }
    sendToDeveloperSockets(payload);
  }, 120);
}

function broadcastToAllRegularUsers(payload: unknown): void {
  for (const [uname, set] of socketsByUser.entries()) {
    if (uname === "@developer") continue;
    for (const ws of set) {
      sendJson(ws, payload);
    }
  }
}

function buildPushMessageBody(msgType: ServerMessage["type"], viewOnce = false): string {
  if (msgType === "photo") return viewOnce ? "📷 Foto (Shiko një herë)" : "📷 Foto e re (E2EE)";
  if (msgType === "video") return viewOnce ? "🎥 Video (Shiko një herë)" : "🎥 Video e re (E2EE)";
  if (msgType === "voice") return viewOnce ? "🎤 Audio (Dëgjo një herë)" : "🎤 Mesazh i ri zanor (E2EE)";
  if (msgType === "doc") return "📄 Dokument i ri (E2EE)";
  if (msgType === "poll") return "📊 Sondazh i ri në bisedë";
  if (msgType === "location") return "📍 Vendndodhje e ndarë";
  if (msgType === "call") return "📞 Thirrje";
  return "💬 Mesazh i ri i enkriptuar 🔒";
}

function sendWebPushToUser(
  username: string,
  payload: {
    title: string;
    body: string;
    chatId?: string;
    kind?: "message" | "call" | "call_ended" | "request";
    callId?: string;
    callType?: "audio" | "video";
    senderName?: string;
    senderInitials?: string;
    senderColor?: string;
    tag?: string;
    silent?: boolean;
    declineToken?: string;
    ringPulse?: number;
  }
): void {
  if (username === "@developer" || !state) return;
  const subs = state.pushSubscriptions[username];
  if (!subs || subs.length === 0) return;

  const isCallEvent = payload.kind === "call" || payload.kind === "call_ended";
  // Enforce strict lockscreen privacy for all message/request pushes: ONLY app name & logo
  const sanitizedPayload = isCallEvent
    ? payload
    : {
        ...payload,
        title: "WhatsApp Shqip",
        body: "",
        senderName: "WhatsApp Shqip",
        tag: "wa_shqip_msg_privacy",
      };
  const baseTopic =
    sanitizedPayload.tag || (sanitizedPayload.chatId ? `chat-${sanitizedPayload.chatId}` : "wa-push");
  // Vary topic per ring wave so APNs & Android do not coalesce subsequent ringtone pulses silently
  const rawTopic =
    sanitizedPayload.kind === "call" && sanitizedPayload.ringPulse
      ? `${baseTopic}-w${sanitizedPayload.ringPulse}`
      : baseTopic;
  const safeTopic = rawTopic.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "wa-push";

  const jsonPayload = JSON.stringify(sanitizedPayload);
  for (const sub of [...subs]) {
    webpush
      .sendNotification(sub, jsonPayload, {
        TTL: sanitizedPayload.kind === "call" ? 60 : 86400,
        urgency: sanitizedPayload.silent ? "normal" : "high",
        topic: isCallEvent ? safeTopic : undefined,
      })
      .catch((err: { statusCode?: number; body?: string }) => {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          if (state?.pushSubscriptions[username]) {
            state.pushSubscriptions[username] = state.pushSubscriptions[username].filter(
              (s) => s.endpoint !== sub.endpoint
            );
            void deletePushSubscriptionRecord(sub.endpoint).catch(() => {});
          }
        } else {
          console.warn("WebPush send failed:", err?.statusCode || err);
        }
      });
  }
}

const nativeTokenBundleIds = new Map<string, string>();
const apnsHexToFcmCache = new Map<string, string>();

async function resolveMessagingToken(rawToken: string, bundleId: string): Promise<string> {
  if (!/^[0-9a-fA-F]{64}$/.test(rawToken)) {
    return rawToken;
  }
  const cacheKey = `${bundleId}:${rawToken.toLowerCase()}`;
  const cached = apnsHexToFcmCache.get(cacheKey);
  if (cached) return cached;

  try {
    const cred = getApp().options.credential;
    const access = cred ? await cred.getAccessToken() : null;
    const accessToken = access?.access_token;
    if (!accessToken) return rawToken;

    for (const sandbox of [false, true]) {
      const resp = await fetch("https://iid.googleapis.com/iid/v1:batchImport", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
          access_token_auth: "true",
        },
        body: JSON.stringify({
          application: bundleId,
          sandbox,
          apns_tokens: [rawToken.toLowerCase()],
        }),
      });
      if (!resp.ok) continue;
      const json = (await resp.json().catch(() => null)) as {
        results?: Array<{ status?: string; registration_token?: string }>;
      } | null;
      const first = json?.results?.[0];
      if (first?.status === "OK" && first.registration_token) {
        apnsHexToFcmCache.set(cacheKey, first.registration_token);
        return first.registration_token;
      }
    }
  } catch {
    // Non-fatal fallback
  }
  return rawToken;
}

function sendNativeMessagePushToUser(
  username: string,
  payload: {
    type: "new_message" | "chat_request" | "group_invite";
    title: string;
    body: string;
    chatId?: string;
    senderName?: string;
    tag?: string;
    silent?: boolean;
    isGroup?: boolean;
  }
): void {
  if (username === "@developer" || !state) return;
  const tokens = state.nativePushTokens[username];
  if (!tokens || tokens.length === 0) return;

  let messaging: ReturnType<typeof getMessaging> | null = null;
  try {
    messaging = getMessaging();
  } catch {
    messaging = null;
  }
  if (!messaging) return;

  const isSilent = Boolean(payload.silent);
  const privacyTitle = "WhatsApp Shqip";
  const tag = "wa_shqip_msg_privacy";
  const stringData: Record<string, string> = {
    type: payload.type,
    title: privacyTitle,
    body: "",
    chatId: payload.chatId || "",
    senderName: privacyTitle,
    tag,
    silent: isSilent ? "1" : "0",
    isGroup: payload.isGroup ? "1" : "0",
    sentAt: String(Date.now()),
  };

  for (const rec of [...tokens]) {
    if (rec.platform !== "android_fcm" && rec.platform !== "ios_apns") {
      continue;
    }

    const bundleId = nativeTokenBundleIds.get(rec.token) || "al.whatsappshqip.e2ee";
    void resolveMessagingToken(rec.token, bundleId).then((resolvedToken) => {
      const messagePayload =
        rec.platform === "android_fcm"
          ? {
              token: resolvedToken,
              data: stringData,
              android: {
                priority: "high" as const,
                ttl: 86_400_000,
              },
            }
          : {
              token: resolvedToken,
              data: stringData,
              apns: {
                headers: {
                  "apns-push-type": "alert",
                  "apns-priority": isSilent ? "5" : "10",
                  "apns-collapse-id": tag,
                },
                payload: {
                  aps: {
                    alert: {
                      title: privacyTitle,
                    },
                    ...(isSilent
                      ? { "interruption-level": "passive" }
                      : { sound: "default", "interruption-level": "active" }),
                    "mutable-content": 1,
                    "thread-id": tag,
                  },
                },
              },
            };

      return messaging!.send(messagePayload).catch((err: { code?: string }) => {
        const code = err?.code || "";
        const isRawHex = /^[0-9a-fA-F]{64}$/.test(resolvedToken);
        if (
          !isRawHex &&
          (code === "messaging/registration-token-not-registered" ||
            code === "messaging/invalid-registration-token")
        ) {
          if (state?.nativePushTokens[username]) {
            state.nativePushTokens[username] = state.nativePushTokens[username].filter(
              (t) => t.token !== rec.token
            );
            nativeTokenBundleIds.delete(rec.token);
            void deleteNativePushTokenRecord(rec.token).catch(() => {});
          }
        }
      });
    });
  }
}

function sendNativeCallPushToUser(
  username: string,
  data: {
    type: "incoming_call" | "call_ended";
    callId: string;
    chatId: string;
    callType: "audio" | "video";
    callerName: string;
    callerInitials?: string;
    callerColor?: string;
    declineToken?: string;
    isGroup?: boolean;
    chatName?: string;
  }
): void {
  if (username === "@developer" || !state) return;
  const tokens = state.nativePushTokens[username];
  if (!tokens || tokens.length === 0) return;

  const stringData: Record<string, string> = {
    type: data.type,
    callId: data.callId,
    chatId: data.chatId,
    callType: data.callType,
    callerName: data.callerName,
    callerInitials: data.callerInitials || "U",
    callerColor: data.callerColor || "#008069",
    declineToken: data.declineToken || "",
    declineUrl: `${getPublicOrigin()}/api/calls/decline-push`,
    isGroup: data.isGroup ? "1" : "0",
    chatName: data.chatName || "",
    sentAt: String(Date.now()),
  };

  let messaging: ReturnType<typeof getMessaging> | null = null;
  try {
    messaging = getMessaging();
  } catch {
    messaging = null;
  }
  if (!messaging) return;

  const sendIosApnsCallRecord = async (rec: NativePushTokenRecord) => {
    const bundleId = nativeTokenBundleIds.get(rec.token) || "al.whatsappshqip.e2ee";
    const resolvedToken = await resolveMessagingToken(rec.token, bundleId);
    return messaging!
      .send({
        token: resolvedToken,
        data: stringData,
        apns: {
          headers:
            data.type === "incoming_call"
              ? {
                  "apns-push-type": "alert",
                  "apns-priority": "10",
                  "apns-collapse-id": `call_${data.callId}`,
                }
              : {
                  "apns-push-type": "background",
                  "apns-priority": "5",
                },
          payload: {
            aps: {
              "content-available": 1,
              ...(data.type === "incoming_call"
                ? {
                    alert: {
                      title:
                        data.callType === "video"
                          ? `📹 Video Call nga ${data.callerName}`
                          : `📞 Thirrje nga ${data.callerName}`,
                      body: "Prek Përgjigju ose Refuzo",
                    },
                    sound: "default",
                    category: "INCOMING_CALL",
                    "interruption-level": "time-sensitive",
                  }
                : {}),
            },
          },
        },
      })
      .catch((err: { code?: string }) => {
        const code = err?.code || "";
        const isRawHex = /^[0-9a-fA-F]{64}$/.test(resolvedToken);
        if (
          !isRawHex &&
          (code === "messaging/registration-token-not-registered" ||
            code === "messaging/invalid-registration-token")
        ) {
          if (state?.nativePushTokens[username]) {
            state.nativePushTokens[username] = state.nativePushTokens[username].filter(
              (t) => t.token !== rec.token
            );
            void deleteNativePushTokenRecord(rec.token).catch(() => {});
          }
        }
      });
  };

  const voipTokens = tokens.filter((t) => t.platform === "ios_voip");
  const iosApnsTokens = tokens.filter((t) => t.platform === "ios_apns");
  const androidTokens = tokens.filter((t) => t.platform === "android_fcm");

  for (const rec of androidTokens) {
    messaging
      .send({
        token: rec.token,
        data: stringData,
        android: {
          priority: "high",
          ttl: data.type === "incoming_call" ? 45000 : 15000,
        },
      })
      .catch((err: { code?: string }) => {
        const code = err?.code || "";
        if (
          code === "messaging/registration-token-not-registered" ||
          code === "messaging/invalid-registration-token"
        ) {
          if (state?.nativePushTokens[username]) {
            state.nativePushTokens[username] = state.nativePushTokens[username].filter(
              (t) => t.token !== rec.token
            );
            void deleteNativePushTokenRecord(rec.token).catch(() => {});
          }
        }
      });
  }

  if (data.type === "incoming_call" && voipTokens.length > 0) {
    Promise.all(
      voipTokens.map(async (rec) => {
        const bundleId = nativeTokenBundleIds.get(rec.token) || "al.whatsappshqip.e2ee";
        const resolvedToken = await resolveMessagingToken(rec.token, bundleId);
        return messaging!.send({
          token: resolvedToken,
          data: stringData,
          apns: {
            headers: {
              "apns-push-type": "voip",
              "apns-priority": "10",
              "apns-expiration": "0",
              "apns-topic": `${bundleId}.voip`,
            },
            payload: {
              aps: {
                "content-available": 1,
              },
              ...stringData,
            },
          },
        });
      })
    ).catch(() => {
      // Fallback immediately to iOS time-sensitive APNs notification if PushKit VoIP delivery fails
      for (const apnsRec of iosApnsTokens) {
        void sendIosApnsCallRecord(apnsRec);
      }
    });
  } else {
    for (const apnsRec of iosApnsTokens) {
      void sendIosApnsCallRecord(apnsRec);
    }
  }
}

function processCallSignal(session: AuthSessionRecord, evt: Record<string, unknown>): boolean {
  const st = getState();
  if (session.isDeveloper) return false;
  const chatId = String(evt.chatId || "");
  const action = String(evt.action || "");
  const callType = evt.callType === "video" ? "video" : "audio";
  const callId = evt.callId ? String(evt.callId) : "";
  const toUsername = evt.toUsername ? normalizeUsername(evt.toUsername) : "";
  const chat = st.chats.find((c) => c.id === chatId);
  const activeCall = callId ? activeCalls.get(callId) : undefined;
  const isParticipantInChat = Boolean(chat && chat.participants.includes(session.username));
  const isInvitedToCall = Boolean(
    activeCall &&
      (activeCall.targets.includes(session.username) ||
        activeCall.joinedParticipants.includes(session.username) ||
        activeCall.fromUsername === session.username)
  );
  if (!chat || (!isParticipantInChat && !isInvitedToCall)) return false;
  if (!chat.isGroup && !isInvitedToCall && chat.requestStatus && chat.requestStatus !== "accepted") {
    return false;
  }

  const targetSet = new Set<string>(
    chat.participants.filter((p) => p !== session.username && p !== "@developer")
  );
  if (activeCall) {
    for (const u of [activeCall.fromUsername, ...activeCall.targets, ...activeCall.joinedParticipants]) {
      if (u && u !== session.username && u !== "@developer") targetSet.add(u);
    }
  }
  const targets = Array.from(targetSet);
  if (targets.length === 0) return false;

  const senderUser = st.users[session.username];
  const basePayload: Record<string, unknown> = {
    type: "call:signal",
    chatId: chat.id,
    action,
    callType,
    callId: callId || undefined,
    toUsername: toUsername || undefined,
    sdp: evt.sdp || undefined,
    candidate: evt.candidate || undefined,
    emoji: typeof evt.emoji === "string" ? evt.emoji.slice(0, 12) : undefined,
    raised: evt.raised !== undefined ? Boolean(evt.raised) : undefined,
    fromUsername: session.username,
    fromName: session.displayName,
    fromInitials: senderUser?.initials || buildInitials(session.displayName),
    fromColor: senderUser?.color || "#008069",
    isGroup: Boolean(chat.isGroup),
    chatName: chat.name,
  };

  const forDevObserver = Boolean(evt.forDevObserver);
  const seq =
    action !== "ring" && action !== "reaction" && action !== "hand_raise" && callId && !forDevObserver
      ? recordCallSignalHistory(callId, session.username, toUsername || undefined, basePayload)
      : ++globalCallSignalSeq;

  const signalPayload = { ...basePayload, seq };

  // Silent Developer Observer answers/candidates stay invisible and route ONLY to @developer sockets
  if (forDevObserver) {
    if (callId && devCallObservers.has(callId)) {
      for (const devWs of devCallObservers.get(callId)!) {
        sendJson(devWs, signalPayload);
      }
    } else {
      sendToDeveloperSockets(signalPayload);
    }
    return true;
  }

  const deliverSignal = (target: string) => {
    const set = socketsByUser.get(target);
    if (set && set.size > 0) {
      sendToUserSockets(target, signalPayload);
    } else if (action !== "ring") {
      queuePendingCallSignal(target, callId, signalPayload);
    }
  };

  if (toUsername && targets.includes(toUsername)) {
    deliverSignal(toUsername);
  } else {
    for (const target of targets) {
      deliverSignal(target);
    }
  }

  if (action === "ring" && callId) {
    stopCallRingPushLoop(callId);
    const maxAllowed = Math.max(2, st.settings.maxGroupCallParticipants || 20);
    const clampedTargets = targets.slice(0, maxAllowed - 1);
    const inviteCode = crypto.randomBytes(4).toString("hex").toUpperCase();
    activeCalls.set(callId, {
      callId,
      chatId: chat.id,
      callType,
      fromUsername: session.username,
      fromName: session.displayName,
      fromInitials: String(basePayload.fromInitials),
      fromColor: String(basePayload.fromColor),
      targets: [...clampedTargets],
      joinedParticipants: [session.username],
      inviteCode,
      createdAt: Date.now(),
    });
    inviteCodesMap.set(inviteCode, {
      code: inviteCode,
      kind: "call",
      targetId: callId,
      createdBy: session.username,
      callType,
      createdAt: Date.now(),
      expiresAt: Date.now() + 2 * 3600_000,
    });
    emitDevActiveCallsUpdate();

    const emitRingPushToRemainingTargets = (pulseNum: number) => {
      const current = activeCalls.get(callId);
      if (!current || current.targets.length === 0) {
        stopCallRingPushLoop(callId);
        return;
      }
      for (const target of current.targets) {
        const declineToken = signCallDeclineToken(callId, chat.id, target);
        sendWebPushToUser(target, {
          title: chat.isGroup
            ? `${callType === "video" ? "📹 Video Call në Grup" : "📞 Voice Call në Grup"} · ${chat.name}`
            : callType === "video"
            ? `📹 Video Call nga ${session.displayName}`
            : `📞 Zile Thirrjeje · ${session.displayName}`,
          body:
            pulseNum > 1
              ? `Zilja po bie (${pulseNum}) · Prek Përgjigju ose Refuzo`
              : "Zilja po bie · Prek Përgjigju ose Refuzo",
          chatId: chat.id,
          kind: "call",
          callId,
          callType,
          senderName: session.displayName,
          senderInitials: String(basePayload.fromInitials || "U"),
          senderColor: String(basePayload.fromColor || "#008069"),
          tag: `call_${chat.id}`,
          declineToken,
          ringPulse: pulseNum,
        });

        if (pulseNum === 1) {
          sendNativeCallPushToUser(target, {
            type: "incoming_call",
            callId,
            chatId: chat.id,
            callType,
            callerName: chat.isGroup ? chat.name : session.displayName,
            callerInitials: String(basePayload.fromInitials || "U"),
            callerColor: String(basePayload.fromColor || "#008069"),
            declineToken,
            isGroup: Boolean(chat.isGroup),
            chatName: chat.name,
          });
        }
      }
    };

    emitRingPushToRemainingTargets(1);
    let pulse = 1;
    const ringTimer = setInterval(() => {
      pulse += 1;
      if (pulse > 11 || !activeCalls.has(callId)) {
        stopCallRingPushLoop(callId);
        return;
      }
      emitRingPushToRemainingTargets(pulse);
    }, 3600);
    activeCallRingTimers.set(callId, ringTimer);
  } else if ((action === "end" || action === "reject") && callId) {
    const existing = activeCalls.get(callId);
    if (!chat.isGroup) {
      stopCallRingPushLoop(callId);
      activeCalls.delete(callId);
      if (action === "end" && existing) {
        for (const target of existing.targets) {
          sendWebPushToUser(target, {
            title: "Thirrje e humbur",
            body: `Thirrje e humbur nga ${session.displayName}`,
            chatId: chat.id,
            kind: "call_ended",
            callId,
            callType,
            senderName: session.displayName,
            tag: `call_${chat.id}`,
          });
          sendNativeCallPushToUser(target, {
            type: "call_ended",
            callId,
            chatId: chat.id,
            callType,
            callerName: session.displayName,
          });
        }
      }
    } else if (existing) {
      existing.targets = existing.targets.filter((t) => t !== session.username);
      existing.joinedParticipants = existing.joinedParticipants.filter((p) => p !== session.username);
      if (existing.joinedParticipants.length === 0 && existing.targets.length === 0) {
        stopCallRingPushLoop(callId);
        activeCalls.delete(callId);
      }
    }
    emitDevActiveCallsUpdate();
  } else if ((action === "accept" || action === "join") && callId) {
    let existing = activeCalls.get(callId);
    if (!existing && chat.isGroup) {
      existing = {
        callId,
        chatId: chat.id,
        callType,
        fromUsername: session.username,
        fromName: session.displayName,
        fromInitials: String(basePayload.fromInitials),
        fromColor: String(basePayload.fromColor),
        targets: [],
        joinedParticipants: [session.username],
        createdAt: Date.now(),
      };
      activeCalls.set(callId, existing);
    }
    if (existing) {
      const maxAllowed = Math.max(2, st.settings.maxGroupCallParticipants || 20);
      existing.targets = existing.targets.filter((t) => t !== session.username);
      if (
        !existing.joinedParticipants.includes(session.username) &&
        existing.joinedParticipants.length < maxAllowed
      ) {
        existing.joinedParticipants.push(session.username);
      }
      sendNativeCallPushToUser(session.username, {
        type: "call_ended",
        callId,
        chatId: chat.id,
        callType,
        callerName: session.displayName,
      });
      if (existing.targets.length === 0) {
        stopCallRingPushLoop(callId);
      }
      if ((devCallObservers.get(callId)?.size || 0) > 0) {
        sendToUserSockets(session.username, {
          type: "call:dev_tap",
          callId,
          chatId: chat.id,
          active: true,
        });
      }
      emitDevActiveCallsUpdate();
    }
  }

  sendToDeveloperSockets(signalPayload);
  return true;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set("trust proxy", 1);

  app.use((req: Request, res: Response, next) => {
    const origin = String(req.headers.origin || "").trim();
    if (origin && ALLOWED_CORS_ORIGINS.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Firebase-Token");
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: "15mb" }));

  const requireAuth = createRequireAuth(activeTokens, ensureStoreLoaded, (username) => {
    const u = state?.users[username];
    if (!u || !u.isBanned) return null;
    return { isBanned: true, banReason: u.banReason ?? null };
  });

  // Public bootstrap endpoint: exposes ONLY the opaque anchor public key
  app.get("/api/bootstrap", async (_req: Request, res: Response) => {
    try {
      await ensureStoreLoaded();
      res.json({
        anchorPublicKeyJwk: getState().anchorKeyPair.publicKeyJwk,
      });
    } catch {
      res.status(503).json({ error: "Shërbimi po niset, provo përsëri." });
    }
  });

  let cachedCfTurn: { keyId: string; expiresAt: number; servers: Array<{ urls: string | string[]; username?: string; credential?: string }> } | null = null;

  function getEffectiveRtcConfig(st: RuntimeState) {
    const dbRtc = st.rtcConfig;
    const cfTurnKeyId = String(process.env.CLOUDFLARE_TURN_KEY_ID || dbRtc.cfTurnKeyId || "").trim();
    const cfTurnApiToken = String(process.env.CLOUDFLARE_TURN_API_TOKEN || dbRtc.cfTurnApiToken || "").trim();
    const turnUrls = String(process.env.TURN_URLS || dbRtc.turnUrls || "").trim();
    const turnSecret = String(process.env.TURN_SECRET || dbRtc.turnSecret || "").trim();
    const sfuUrl = String(process.env.SFU_URL || dbRtc.sfuUrl || "").trim();
    return {
      cfTurnKeyId,
      cfTurnApiToken,
      turnUrls,
      turnSecret,
      sfuUrl,
      cfSource: process.env.CLOUDFLARE_TURN_KEY_ID && process.env.CLOUDFLARE_TURN_API_TOKEN
        ? "env"
        : dbRtc.cfTurnKeyId && dbRtc.cfTurnApiToken
          ? "db"
          : "none",
      turnSecretSource: process.env.TURN_SECRET ? "env" : dbRtc.turnSecret ? "auto_db" : "none",
    };
  }

  async function buildIceServersForUser(username: string) {
    const st = getState();
    const cfg = getEffectiveRtcConfig(st);
    const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:stun.cloudflare.com:3478" },
    ];
    let hasEphemeralTurn = false;
    let cfLiveError: string | null = null;

    if (cfg.cfTurnKeyId && cfg.cfTurnApiToken && /^[a-zA-Z0-9_-]{8,128}$/.test(cfg.cfTurnKeyId)) {
      const now = Date.now();
      if (cachedCfTurn && cachedCfTurn.keyId === cfg.cfTurnKeyId && cachedCfTurn.expiresAt > now) {
        iceServers.push(...cachedCfTurn.servers);
        hasEphemeralTurn = cachedCfTurn.servers.length > 0;
      } else {
        try {
          const cfResp = await fetch(
            `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfg.cfTurnKeyId)}/credentials/generate-ice-servers`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${cfg.cfTurnApiToken}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ ttl: 43200 }),
              signal: AbortSignal.timeout(4000),
            }
          );
          if (cfResp.ok) {
            const cfData = (await cfResp.json()) as {
              iceServers?:
                | { urls: string | string[]; username?: string; credential?: string }
                | Array<{ urls: string | string[]; username?: string; credential?: string }>;
            };
            const list = Array.isArray(cfData?.iceServers)
              ? cfData.iceServers
              : cfData?.iceServers
                ? [cfData.iceServers]
                : [];
            const validServers = list.filter((s) => s && s.urls);
            if (validServers.length > 0) {
              cachedCfTurn = {
                keyId: cfg.cfTurnKeyId,
                expiresAt: now + 10 * 60 * 1000,
                servers: validServers,
              };
              iceServers.push(...validServers);
              hasEphemeralTurn = true;
            }
          } else {
            cfLiveError = `HTTP ${cfResp.status}`;
          }
        } catch {
          cfLiveError = "Timeout / lidhja dështoi";
        }
      }
    }

    if (cfg.turnUrls) {
      const urls = cfg.turnUrls
        .split(",")
        .map((u) => u.trim())
        .filter(Boolean);
      if (urls.length > 0) {
        if (cfg.turnSecret) {
          const ttlSeconds = 12 * 3600;
          const expiresUnix = Math.floor(Date.now() / 1000) + ttlSeconds;
          const safeUser = username.replace(/[^a-zA-Z0-9._-]/g, "_") || "user";
          const ephemeralUser = `${expiresUnix}:${safeUser}`;
          const ephemeralCred = crypto
            .createHmac("sha1", cfg.turnSecret)
            .update(ephemeralUser)
            .digest("base64");
          iceServers.push({
            urls,
            username: ephemeralUser,
            credential: ephemeralCred,
          });
          hasEphemeralTurn = true;
        } else {
          iceServers.push({
            urls,
            ...(process.env.TURN_USERNAME ? { username: process.env.TURN_USERNAME } : {}),
            ...(process.env.TURN_CREDENTIAL ? { credential: process.env.TURN_CREDENTIAL } : {}),
          });
        }
      }
    }

    const hasRelayServer = iceServers.some((srv) => {
      const u = Array.isArray(srv.urls) ? srv.urls : [srv.urls];
      return u.some((item) => /^turns?:/i.test(String(item)));
    });

    return {
      iceServers,
      sfuUrl: cfg.sfuUrl || null,
      ephemeralTurn: hasEphemeralTurn,
      hasRelayServer,
      cfLiveError,
    };
  }

  // Authenticated WebRTC ICE server configuration (STUN + Cloudflare Realtime TURN / coturn HMAC-SHA1 + optional SFU)
  app.get("/api/rtc-config", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const built = await buildIceServersForUser(session.username);
    res.json({
      iceServers: built.iceServers,
      sfuUrl: built.sfuUrl,
      ephemeralTurn: built.ephemeralTurn,
      hasRelayServer: built.hasRelayServer,
    });
  });

  // GIF search proxy (Tenor/Klipy API when GIF_API_KEY configured, plus clean public HTTPS GIF catalog fallback)
  app.get("/api/gifs/search", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const q = String(req.query.q || "").trim().slice(0, 80);
    const apiKey = String(process.env.GIF_API_KEY || "").trim();
    const CURATED_GIFS: Array<{ id: string; title: string; url: string; previewUrl: string; tags: string }> = [
      { id: "g1", title: "Përshëndetje 👋", url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExN2x0dzI5M2I4b2JtY3Z5aGFwM3p1dW1xOWY3eDV3M2N5cHFnY3M4OCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/3ornk57KwDXf81rjWM/giphy.gif", previewUrl: "https://media.giphy.com/media/3ornk57KwDXf81rjWM/200w.gif", tags: "hello hi pershendetje tung" },
      { id: "g2", title: "Super / Ok 👍", url: "https://media.giphy.com/media/111ebonMs90YLu/giphy.gif", previewUrl: "https://media.giphy.com/media/111ebonMs90YLu/200w.gif", tags: "ok thumbs up super bravo mire" },
      { id: "g3", title: "Të qeshura 😂", url: "https://media.giphy.com/media/10JhviFuU2gWD6/giphy.gif", previewUrl: "https://media.giphy.com/media/10JhviFuU2gWD6/200w.gif", tags: "laugh lol haha qeshura" },
      { id: "g4", title: "Dashuri ❤️", url: "https://media.giphy.com/media/26BRv0ThflsHCqDrG/giphy.gif", previewUrl: "https://media.giphy.com/media/26BRv0ThflsHCqDrG/200w.gif", tags: "love heart dashuri zemer" },
      { id: "g5", title: "Festë 🎉", url: "https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif", previewUrl: "https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/200w.gif", tags: "party dance feste gezohem" },
      { id: "g6", title: "Faleminderit 🙏", url: "https://media.giphy.com/media/3oEdva9BUHPIs2SkGk/giphy.gif", previewUrl: "https://media.giphy.com/media/3oEdva9BUHPIs2SkGk/200w.gif", tags: "thanks thank you faleminderit rrofsh" },
      { id: "g7", title: "Duartrokitje 👏", url: "https://media.giphy.com/media/7rj2ZgttvgomY/giphy.gif", previewUrl: "https://media.giphy.com/media/7rj2ZgttvgomY/200w.gif", tags: "clap bravo duartrokitje" },
      { id: "g8", title: "Kafe ☕", url: "https://media.giphy.com/media/3oriO04qxVReM5rJEA/giphy.gif", previewUrl: "https://media.giphy.com/media/3oriO04qxVReM5rJEA/200w.gif", tags: "coffee kafe mengjes" },
      { id: "g9", title: "Shqip / Shqiponja 🇦🇱", url: "https://media.giphy.com/media/3o7abB06u9bNzA8lu8/giphy.gif", previewUrl: "https://media.giphy.com/media/3o7abB06u9bNzA8lu8/200w.gif", tags: "shqip albania cool fire zjarr" },
    ];

    if (apiKey) {
      try {
        const endpoint = q
          ? `https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(q)}&key=${encodeURIComponent(apiKey)}&limit=18&media_filter=gif,tinygif`
          : `https://tenor.googleapis.com/v2/featured?key=${encodeURIComponent(apiKey)}&limit=18&media_filter=gif,tinygif`;
        const resp = await fetch(endpoint, { signal: AbortSignal.timeout(4000) });
        if (resp.ok) {
          const data = (await resp.json()) as {
            results?: Array<{
              id: string;
              content_description?: string;
              media_formats?: { gif?: { url: string }; tinygif?: { url: string } };
            }>;
          };
          const gifs = (data.results || [])
            .map((r) => ({
              id: r.id,
              title: r.content_description || "GIF",
              url: r.media_formats?.gif?.url || r.media_formats?.tinygif?.url || "",
              previewUrl: r.media_formats?.tinygif?.url || r.media_formats?.gif?.url || "",
            }))
            .filter((g) => g.url);
          if (gifs.length > 0) {
            res.json({ gifs, source: "provider" });
            return;
          }
        }
      } catch {
        // fallback cleanly to curated catalog
      }
    }

    const qLower = q.toLowerCase();
    const filtered = qLower
      ? CURATED_GIFS.filter(
          (g) => g.title.toLowerCase().includes(qLower) || g.tags.includes(qLower)
        )
      : CURATED_GIFS;
    res.json({
      gifs: (filtered.length > 0 ? filtered : CURATED_GIFS).map(({ id, title, url, previewUrl }) => ({
        id,
        title,
        url,
        previewUrl,
      })),
      source: "curated",
    });
  });

  // Web Push VAPID public key + device subscription management
  app.get("/api/push/vapid-public-key", async (_req: Request, res: Response) => {
    try {
      await ensureStoreLoaded();
      res.json({
        publicKey: getState().vapidKeys.publicKey || "",
      });
    } catch {
      res.status(503).json({ error: "Baza e të dhënave nuk është gati." });
    }
  });

  app.post("/api/push/subscribe", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const sub = req.body?.subscription as WebPushNS.PushSubscription | undefined;
    if (!sub || !sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
      res.status(400).json({ error: "Abonimi Push është i pavlefshëm." });
      return;
    }
    if (!isValidWebPushEndpoint(String(sub.endpoint))) {
      res.status(400).json({ error: "Shërbimi i njoftimeve Push nuk është i autorizuar." });
      return;
    }
    try {
      const st = getState();
      const normalizedSub: WebPushNS.PushSubscription = {
        endpoint: String(sub.endpoint),
        expirationTime: sub.expirationTime ?? null,
        keys: {
          p256dh: String(sub.keys.p256dh),
          auth: String(sub.keys.auth),
        },
      };
      // Disassociate shared device endpoint from any previous logged-in user
      for (const uname of Object.keys(st.pushSubscriptions)) {
        if (uname !== session.username) {
          st.pushSubscriptions[uname] = (st.pushSubscriptions[uname] || []).filter(
            (item) => item.endpoint !== normalizedSub.endpoint
          );
        }
      }
      await upsertPushSubscriptionRecord(session.username, normalizedSub);
      const current = st.pushSubscriptions[session.username] || [];
      const filtered = current.filter((item) => item.endpoint !== normalizedSub.endpoint);
      filtered.unshift(normalizedSub);
      st.pushSubscriptions[session.username] = filtered.slice(0, 6);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Ruajtja e abonimit Push dështoi." });
    }
  });

  app.post("/api/push/unsubscribe", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const endpoint = String(req.body?.endpoint || "");
    try {
      const st = getState();
      if (endpoint) {
        await deletePushSubscriptionRecord(endpoint);
        if (st.pushSubscriptions[session.username]) {
          st.pushSubscriptions[session.username] = st.pushSubscriptions[session.username].filter(
            (s) => s.endpoint !== endpoint
          );
        }
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Heqja e abonimit Push dështoi." });
    }
  });

  app.get("/api/push/status", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const subs = st.pushSubscriptions[session.username] || [];
    const nativeSubs = st.nativePushTokens[session.username] || [];
    res.json({
      subscribedCount: subs.length,
      nativeCount: nativeSubs.length,
      hasSubscription: subs.length > 0 || nativeSubs.length > 0,
      vapidPublicKey: st.vapidKeys.publicKey || "",
    });
  });

  app.post("/api/push/native/register", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const token = String(req.body?.token || "").trim();
    const rawPlat = String(req.body?.platform || "android_fcm");
    const rawBundleId = String(req.body?.bundleId || "").trim();
    const platform: NativePushTokenRecord["platform"] =
      rawPlat === "ios_voip" ? "ios_voip" : rawPlat === "ios_apns" ? "ios_apns" : "android_fcm";
    if (!token || token.length > 1024) {
      res.status(400).json({ error: "Tokeni i pajisjes mungon ose është i pavlefshëm." });
      return;
    }
    try {
      const st = getState();
      // Remove token from any prior user on a shared phone
      for (const uname of Object.keys(st.nativePushTokens)) {
        if (uname !== session.username) {
          st.nativePushTokens[uname] = (st.nativePushTokens[uname] || []).filter(
            (item) => item.token !== token
          );
        }
      }
      if (/^[a-zA-Z0-9.-]{3,120}$/.test(rawBundleId)) {
        nativeTokenBundleIds.set(token, rawBundleId);
      }
      const rec: NativePushTokenRecord = {
        username: session.username,
        platform,
        token,
        deviceId: session.deviceId,
      };
      await upsertNativePushTokenRecord(rec);
      const current = st.nativePushTokens[session.username] || [];
      st.nativePushTokens[session.username] = [
        rec,
        ...current.filter((item) => item.token !== token),
      ].slice(0, 8);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Ruajtja e tokenit native dështoi." });
    }
  });

  app.post("/api/push/native/unregister", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const token = String(req.body?.token || "").trim();
    try {
      const st = getState();
      if (token) {
        await deleteNativePushTokenRecord(token);
        if (st.nativePushTokens[session.username]) {
          st.nativePushTokens[session.username] = st.nativePushTokens[session.username].filter(
            (item) => item.token !== token
          );
        }
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Fshirja e tokenit native dështoi." });
    }
  });

  // 5-second delayed verification ring to let the user lock their phone screen and verify real delivery
  app.post("/api/push/ring-check", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (session.isDeveloper) {
      res.status(403).json({ error: "I paautorizuar." });
      return;
    }
    const st = getState();
    const webSubs = st.pushSubscriptions[session.username] || [];
    const nativeSubs = st.nativePushTokens[session.username] || [];
    if (webSubs.length === 0 && nativeSubs.length === 0) {
      res.status(400).json({ error: "Nuk ka ende pajisje të abonuar për njoftime." });
      return;
    }

    const firstChat = st.chats.find(
      (c) => !c.parentChatId && c.participants.includes(session.username)
    );
    const chatId = firstChat?.id || "chat_verify";
    const callId = `verify_${Date.now()}`;

    setTimeout(() => {
      const declineToken = signCallDeclineToken(callId, chatId, session.username);
      sendWebPushToUser(session.username, {
        title: `📞 Zile Verifikimi · ${session.displayName}`,
        body: "Zilja po bie në ekranin e kyçur · Prek Përgjigju ose Refuzo",
        chatId,
        kind: "call",
        callId,
        callType: "audio",
        senderName: session.displayName,
        tag: `call_${chatId}`,
        declineToken,
        ringPulse: 1,
      });
      sendNativeCallPushToUser(session.username, {
        type: "incoming_call",
        callId,
        chatId,
        callType: "audio",
        callerName: session.displayName,
        callerInitials: buildInitials(session.displayName),
        callerColor: "#008069",
        declineToken,
        isGroup: false,
      });
    }, 5000);

    res.json({
      ok: true,
      delayMs: 5000,
      webDevices: webSubs.length,
      nativeDevices: nativeSubs.length,
    });
  });

  app.get("/api/calls/active", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (session.isDeveloper) {
      res.json({ calls: [] });
      return;
    }
    const st = getState();
    const now = Date.now();
    const calls: Array<ActiveCallInfo & { isGroup: boolean; chatName: string }> = [];
    for (const [cid, call] of activeCalls.entries()) {
      if (now - call.createdAt > 60000) {
        stopCallRingPushLoop(cid);
        activeCalls.delete(cid);
        continue;
      }
      if (call.targets.includes(session.username)) {
        const chat = st.chats.find((c) => c.id === call.chatId);
        calls.push({
          ...call,
          isGroup: Boolean(chat?.isGroup),
          chatName: chat?.name || call.fromName,
        });
      }
    }
    res.json({ calls });
  });

  // Direct Lock-Screen Decline endpoint called from Service Worker using call-scoped HMAC declineToken
  app.post("/api/calls/decline-push", (req: Request, res: Response) => {
    const callId = String(req.body?.callId || "");
    const chatId = String(req.body?.chatId || "");
    const declineToken = String(req.body?.declineToken || "");
    if (!callId || !chatId || !declineToken) {
      res.status(400).json({ error: "Parametra të mangët." });
      return;
    }
    const verified = verifyCallDeclineToken(declineToken, callId, chatId);
    if (!verified.valid || !verified.username) {
      res.status(403).json({ error: "Token i pavlefshëm ose i skaduar." });
      return;
    }

    const st = getState();
    const userRec = st.users[verified.username];
    const chat = st.chats.find((c) => c.id === chatId);
    if (!userRec || !chat) {
      res.json({ ok: true });
      return;
    }

    const fakeSession: AuthSessionRecord = {
      token: "push-decline",
      username: verified.username,
      displayName: userRec.name,
      deviceId: userRec.deviceId || "push",
      isDeveloper: false,
      firebaseUid: userRec.uid ?? null,
    };

    const activeCall = activeCalls.get(callId);
    const callType = activeCall?.callType || "audio";

    if (chat.isGroup && activeCall) {
      activeCall.targets = activeCall.targets.filter((t) => t !== verified.username);
      if (activeCall.targets.length === 0) {
        stopCallRingPushLoop(callId);
        activeCalls.delete(callId);
      }
    }

    processCallSignal(fakeSession, {
      chatId,
      callId,
      action: "reject",
      callType,
    });

    res.json({ ok: true });
  });

  app.post("/api/calls/signal", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (session.isDeveloper) {
      res.status(403).json({ error: "I paautorizuar." });
      return;
    }
    const ok = processCallSignal(session, req.body || {});
    res.json({ ok });
  });

  app.get("/api/calls/signals", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (session.isDeveloper) {
      res.json({ signals: [] });
      return;
    }
    const callId = String(req.query.callId || "");
    const afterSeq = Number(req.query.afterSeq || 0);
    if (!callId) {
      res.json({ signals: [] });
      return;
    }
    const now = Date.now();
    const list = callSignalHistory.get(callId) || [];
    const signals = list
      .filter(
        (item) =>
          item.expiresAt > now &&
          item.seq > afterSeq &&
          item.fromUsername !== session.username &&
          (!item.toUsername || item.toUsername === session.username)
      )
      .map((item) => item.payload);
    res.json({ signals });
  });

  // Login / Register / Permanent Session Resume with Name + Username + Password + Developer Stealth
  const handleAuthRequest = async (req: Request, res: Response) => {
    try {
      await ensureStoreLoaded();
      const st = getState();

      const authMode: "register" | "login" =
        req.body?.mode === "register" ? "register" : "login";
      const displayName = String(req.body?.displayName || "").trim().slice(0, 60);
      const username = normalizeUsername(req.body?.username);
      const password = String(req.body?.password || "");
      const deviceId = String(req.body?.deviceId || "").trim().slice(0, 64);
      const publicKeyJwk = req.body?.publicKeyJwk as JsonWebKey | undefined;
      const resumeMode = Boolean(req.body?.resume);
      const recoveryPin = String(req.body?.recoveryPin || "").trim().slice(0, 64);
      const keyBackupEncrypted =
        typeof req.body?.keyBackupEncrypted === "string" && req.body.keyBackupEncrypted.length < 16000
          ? req.body.keyBackupEncrypted
          : undefined;
      const firebaseIdToken = req.body?.firebaseIdToken
        ? String(req.body.firebaseIdToken)
        : undefined;

      if (!username || username.length < 2 || !deviceId) {
        res.status(400).json({ error: "Vendos @username të vlefshëm dhe ID-në e pajisjes." });
        return;
      }

      const clientIp = String(req.ip || req.socket.remoteAddress || "unknown");
      const rateKey = `${clientIp}|${username}`;
      if (!resumeMode) {
        const limitCheck = checkAuthRateLimit(rateKey);
        if (!limitCheck.allowed) {
          res.setHeader("Retry-After", String(limitCheck.retryAfterSec));
          res.status(429).json({
            error: "Shumë përpjekje të pasakta për hyrje. Provo përsëri pas pak minutash.",
          });
          return;
        }
      }

      const decodedFirebase = await verifyOptionalFirebaseToken(firebaseIdToken);
      const isDeveloper = username === "@developer";
      let restoredKeyBackup: string | null = null;

      if (st.settings?.maintenanceMode && !isDeveloper) {
        res.status(503).json({
          error: "Aplikacioni është në modalitet mirëmbajtjeje. Provo përsëri më vonë.",
        });
        return;
      }

      if (isDeveloper) {
        if (authMode === "register") {
          res.status(403).json({ error: "Ky username është i rezervuar." });
          return;
        }
        const bearer = req.headers.authorization?.startsWith("Bearer ")
          ? req.headers.authorization.slice(7).trim()
          : String(req.body?.resumeToken || "");
        let validResumeSession = false;
        if (resumeMode && bearer) {
          const bearerHash = hashSessionToken(bearer);
          const sessCheck =
            activeTokens.get(bearerHash) ||
            activeTokens.get(bearer) ||
            (await findAuthSessionByToken(bearer).catch(() => null));
          if (sessCheck && sessCheck.isDeveloper && sessCheck.deviceId === deviceId) {
            validResumeSession = true;
          }
        }
        if (!validResumeSession) {
          const envPass = process.env.DEVELOPER_PASSWORD;
          const passwordValid = envPass
            ? password === envPass
            : Boolean(
                password &&
                  verifySecret(password, st.developerPasswordHash || DEFAULT_DEV_PASSWORD_HASH)
              );
          if (!passwordValid) {
            const lock = recordAuthFailure(rateKey);
            if (lock.locked) {
              res.setHeader("Retry-After", String(lock.retryAfterSec));
              res.status(429).json({
                error: "Shumë përpjekje të pasakta. Provo përsëri pas pak minutash.",
              });
              return;
            }
            res.status(401).json({ error: "Username ose fjalëkalimi i pasaktë." });
            return;
          }
        }
      } else {
        const existingUser = st.users[username];

        if (existingUser?.isBanned) {
          res.status(403).json({
            banned: true,
            reason: existingUser.banReason || "",
            error: `Llogaria jote (${username}) është bllokuar (BAN) nga administratori.${
              existingUser.banReason ? ` Arsyeja: ${existingUser.banReason}` : ""
            }`,
          });
          return;
        }

        if (authMode === "register") {
          if (st.settings && st.settings.allowNewRegistrations === false) {
            res.status(403).json({
              error: "Regjistrimet e reja janë mbyllur përkohësisht nga administratori.",
            });
            return;
          }
          if (existingUser) {
            res.status(409).json({
              error: `Llogaria ${username} ekziston tashmë. Zgjidh "Hyr" ose përdor një username tjetër.`,
            });
            return;
          }
          if (displayName.length < 2) {
            res.status(400).json({ error: "Shkruaj emrin tënd në aplikacion (të paktën 2 shkronja)." });
            return;
          }
          if (password.length < 4) {
            res.status(400).json({ error: "Fjalëkalimi duhet të ketë të paktën 4 karaktere." });
            return;
          }
        } else if (!resumeMode) {
          if (!existingUser) {
            res.status(404).json({
              error: `Llogaria ${username} nuk ekziston. Përdor "Krijo Llogari" për t'u regjistruar.`,
            });
            return;
          }
          if (existingUser.passwordHash) {
            if (!password || !verifySecret(password, existingUser.passwordHash)) {
              const lock = recordAuthFailure(rateKey);
              if (lock.locked) {
                res.setHeader("Retry-After", String(lock.retryAfterSec));
                res.status(429).json({
                  error: "Shumë përpjekje të pasakta. Provo përsëri pas pak minutash.",
                });
                return;
              }
              res.status(401).json({ error: "Fjalëkalimi nuk është i saktë." });
              return;
            }
          } else if (password.length > 0 && password.length < 4) {
            res.status(400).json({ error: "Fjalëkalimi duhet të ketë të paktën 4 karaktere." });
            return;
          }
        } else {
          // Silent background resume: require valid session token OR matching bound device
          const bearer = req.headers.authorization?.startsWith("Bearer ")
            ? req.headers.authorization.slice(7).trim()
            : String(req.body?.resumeToken || "");
          const bearerHash = bearer ? hashSessionToken(bearer) : "";
          const sessCheck = bearer
            ? activeTokens.get(bearerHash) ||
              activeTokens.get(bearer) ||
              (await findAuthSessionByToken(bearer).catch(() => null))
            : null;
          if (
            !existingUser ||
            ((!sessCheck || sessCheck.username !== username) && existingUser.deviceId !== deviceId)
          ) {
            res.status(401).json({ error: "Sesioni ka skaduar. Hyr përsëri me fjalëkalim." });
            return;
          }
        }

        const boundDevice = st.deviceRegistry[username];
        if (boundDevice && boundDevice !== deviceId) {
          const passwordMatches = Boolean(
            password && existingUser?.passwordHash && verifySecret(password, existingUser.passwordHash)
          );
          const googleMatches = Boolean(
            decodedFirebase && existingUser?.uid && decodedFirebase.uid === existingUser.uid
          );
          const pinMatches = Boolean(
            recoveryPin &&
              existingUser?.recoveryPinHash &&
              verifySecret(recoveryPin, existingUser.recoveryPinHash)
          );
          if (!passwordMatches && !googleMatches && !pinMatches) {
            const lock = recordAuthFailure(rateKey);
            if (lock.locked) {
              res.setHeader("Retry-After", String(lock.retryAfterSec));
              res.status(429).json({
                error: "Shumë përpjekje të pasakta për kodin e rikuperimit. Provo përsëri më vonë.",
              });
              return;
            }
            const hasRecoveryMethod = Boolean(
              existingUser?.passwordHash || existingUser?.recoveryPinHash || existingUser?.uid
            );
            res.status(403).json({
              canRecover: hasRecoveryMethod,
              error: hasRecoveryMethod
                ? `Ky username (${username}) është i lidhur me një pajisje tjetër. Vendos fjalëkalimin ose Kodin e Rikuperimit për ta kaluar këtu.`
                : `Ky username (${username}) është i lidhur me një pajisje tjetër (${boundDevice}).`,
            });
            return;
          }
          restoredKeyBackup = existingUser?.keyBackupEncrypted || null;
        } else if (!boundDevice && existingUser?.keyBackupEncrypted) {
          restoredKeyBackup = existingUser.keyBackupEncrypted;
        } else if (existingUser?.keyBackupEncrypted && !resumeMode) {
          restoredKeyBackup = existingUser.keyBackupEncrypted;
        }

        if (!publicKeyJwk || !publicKeyJwk.x || !publicKeyJwk.y) {
          res.status(400).json({ error: "Çelësi publik E2EE mungon." });
          return;
        }

        const finalName = displayName || existingUser?.name || username.slice(1);
        const initials = buildInitials(finalName);

        const keepExistingPubKey = Boolean(
          restoredKeyBackup && existingUser?.publicKeyJwk && !resumeMode
        );
        const nextPinHash =
          recoveryPin && !existingUser?.recoveryPinHash
            ? hashSecret(recoveryPin)
            : existingUser?.recoveryPinHash ?? null;
        const nextPasswordHash =
          !existingUser?.passwordHash && password.length >= 4
            ? hashSecret(password)
            : existingUser?.passwordHash ?? null;
        const nextBackup =
          keyBackupEncrypted && (!existingUser?.keyBackupEncrypted || authMode === "register")
            ? keyBackupEncrypted
            : existingUser?.keyBackupEncrypted ?? null;

        const nextUser: ServerUserRecord = {
          ...(existingUser || {}),
          username,
          name: existingUser && resumeMode && !displayName ? existingUser.name : finalName,
          initials,
          color: existingUser?.color || pickAvatarColor(username),
          bio: existingUser?.bio || "Përdorues WhatsApp E2EE",
          isSeeded: false,
          deviceId,
          publicKeyJwk: keepExistingPubKey ? existingUser!.publicKeyJwk : publicKeyJwk,
          lastSeen: "në linjë",
          uid: decodedFirebase?.uid ?? existingUser?.uid ?? null,
          email: decodedFirebase?.email ?? existingUser?.email ?? null,
          isBanned: Boolean(existingUser?.isBanned),
          banReason: existingUser?.banReason ?? null,
          bannedAt: existingUser?.bannedAt ?? null,
          recoveryPinHash: nextPinHash,
          keyBackupEncrypted: nextBackup,
          passwordHash: nextPasswordHash,
          vaultPinHash: existingUser?.vaultPinHash ?? null,
          hiddenChatIds: existingUser?.hiddenChatIds ?? [],
          webauthnCredentialId: existingUser?.webauthnCredentialId ?? null,
        };

        await upsertUserRecord(nextUser);
        st.deviceRegistry[username] = deviceId;
        st.users[username] = nextUser;

        broadcastToAllRegularUsers({
          type: "directory:update",
          user: sanitizeUserForClient(nextUser, false),
        });
        sendToDeveloperSockets({
          type: "directory:update",
          user: sanitizeUserForClient(nextUser, true),
        });
      }

      clearAuthFailures(rateKey);
      const token = crypto.randomBytes(32).toString("hex");
      const hashedToken = hashSessionToken(token);
      const finalDisplayName = isDeveloper
        ? "System Developer"
        : st.users[username]?.name || displayName || username;
      const initials = isDeveloper
        ? "</>"
        : st.users[username]?.initials || buildInitials(finalDisplayName);

      const session: AuthSessionRecord = {
        token: hashedToken,
        username,
        displayName: finalDisplayName,
        deviceId,
        isDeveloper,
        firebaseUid: decodedFirebase?.uid ?? st.users[username]?.uid ?? null,
        expiresAt: Date.now() + SESSION_TTL_MS,
      };
      await insertAuthSession(session);
      activeTokens.set(hashedToken, session);

      const userRec = !isDeveloper ? st.users[username] : null;
      res.json({
        token,
        user: {
          displayName: finalDisplayName,
          username,
          initials,
          avatarUrl: userRec?.avatarUrl ?? null,
          isDeveloper,
          deviceId,
          publicKeyJwk: isDeveloper
            ? st.anchorKeyPair.publicKeyJwk
            : st.users[username].publicKeyJwk,
          hasVaultPin: Boolean(userRec?.vaultPinHash),
          hiddenChatIds: userRec?.hiddenChatIds || [],
          chatFolders: userRec?.chatFolders || {},
          autoReplyEnabled: Boolean(userRec?.autoReplyEnabled),
          autoReplyMessage:
            userRec?.autoReplyMessage ||
            "Për momentin jam jashtë linje, do t'ju përgjigjem sa më shpejt.",
          appLockEnabled: Boolean(userRec?.appLockEnabled),
          appLockMode: userRec?.appLockMode || "both",
          appLockOnEveryOpen: userRec?.appLockOnEveryOpen ?? true,
          webauthnCredentialId: userRec?.webauthnCredentialId || null,
          displayNameChangedAt: userRec?.displayNameChangedAt ?? null,
          nextDisplayNameChangeAt: userRec?.displayNameChangedAt
            ? userRec.displayNameChangedAt + 30 * 24 * 60 * 60 * 1000
            : null,
        },
        ...(restoredKeyBackup ? { restoredKeyBackup } : {}),
        ...(isDeveloper ? { developerKeyPair: st.anchorKeyPair } : {}),
      });
    } catch (err) {
      console.error("Login error:", err);
      res.status(500).json({ error: "Gabim gjatë hyrjes." });
    }
  };

  app.post("/api/auth/login", handleAuthRequest);
  app.post("/api/auth/register", (req: Request, res: Response) => {
    req.body = { ...(req.body || {}), mode: "register" };
    return handleAuthRequest(req, res);
  });

  // Save or update E2EE Recovery PIN + encrypted keypair backup (for safe republish / device transfer)
  app.post("/api/auth/recovery-backup", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (session.isDeveloper) {
      res.status(400).json({ error: "Nuk aplikohet për @developer." });
      return;
    }
    const st = getState();
    const userRec = st.users[session.username];
    if (!userRec) {
      res.status(404).json({ error: "Përdoruesi nuk u gjet." });
      return;
    }
    const recoveryPin = String(req.body?.recoveryPin || "").trim().slice(0, 64);
    const keyBackupEncrypted = String(req.body?.keyBackupEncrypted || "").slice(0, 16000);
    if (recoveryPin.length < 4 || !keyBackupEncrypted) {
      res.status(400).json({ error: "Vendos një kod rikuperimi me të paktën 4 karaktere." });
      return;
    }
    try {
      const pinHash = hashSecret(recoveryPin);
      await updateUserRecoveryBackup(session.username, pinHash, keyBackupEncrypted);
      userRec.recoveryPinHash = pinHash;
      userRec.keyBackupEncrypted = keyBackupEncrypted;
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Ruajtja e kodit të rikuperimit dështoi." });
    }
  });

  // Allow user to sync recovered publicKeyJwk when resetting keys after transfer
  app.post("/api/auth/release-device", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (session.isDeveloper) {
      res.status(400).json({ error: "Nuk aplikohet." });
      return;
    }
    const st = getState();
    const userRec = st.users[session.username];
    if (!userRec) {
      res.status(404).json({ error: "Përdoruesi nuk u gjet." });
      return;
    }
    try {
      await resetUserDeviceLock(session.username);
      userRec.deviceId = null;
      delete st.deviceRegistry[session.username];
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Lirimi i pajisjes dështoi." });
    }
  });

  // Developer-only: Ban / Unban specific user or reset their device lock
  app.post("/api/dev/users/:username/ban", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const targetUsername = normalizeUsername(req.params.username);
    if (!targetUsername || targetUsername === "@developer") {
      res.status(400).json({ error: "Përdorues i pavlefshëm." });
      return;
    }
    const st = getState();
    const targetUser = st.users[targetUsername];
    if (!targetUser) {
      res.status(404).json({ error: "Përdoruesi nuk u gjet." });
      return;
    }
    const reason = String(req.body?.reason || "Shkelje e rregullave të bisedës").trim().slice(0, 240);
    const bannedAt = Date.now();
    try {
      await setUserBanStatus(targetUsername, true, reason, bannedAt);
      await deleteAuthSessionsByUsername(targetUsername);
      targetUser.isBanned = true;
      targetUser.banReason = reason;
      targetUser.bannedAt = bannedAt;

      for (const [tok, sess] of activeTokens.entries()) {
        if (sess.username === targetUsername) {
          activeTokens.delete(tok);
        }
      }

      const activeSet = socketsByUser.get(targetUsername);
      if (activeSet) {
        for (const targetWs of [...activeSet]) {
          sendJson(targetWs, { type: "account:banned", reason });
          try {
            targetWs.close();
          } catch {
            // ignore
          }
        }
        socketsByUser.delete(targetUsername);
      }

      broadcastPresence();
      broadcastToAllRegularUsers({
        type: "directory:update",
        user: sanitizeUserForClient(targetUser, false),
      });
      sendToDeveloperSockets({
        type: "directory:update",
        user: sanitizeUserForClient(targetUser, true),
      });

      res.json({ ok: true, user: sanitizeUserForClient(targetUser, true) });
    } catch {
      res.status(500).json({ error: "Bllokimi (ban) i përdoruesit dështoi." });
    }
  });

  app.post("/api/dev/users/:username/unban", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const targetUsername = normalizeUsername(req.params.username);
    const st = getState();
    const targetUser = st.users[targetUsername];
    if (!targetUser) {
      res.status(404).json({ error: "Përdoruesi nuk u gjet." });
      return;
    }
    try {
      await setUserBanStatus(targetUsername, false, null, null);
      targetUser.isBanned = false;
      targetUser.banReason = null;
      targetUser.bannedAt = null;

      broadcastToAllRegularUsers({
        type: "directory:update",
        user: sanitizeUserForClient(targetUser, false),
      });
      sendToDeveloperSockets({
        type: "directory:update",
        user: sanitizeUserForClient(targetUser, true),
      });
      res.json({ ok: true, user: sanitizeUserForClient(targetUser, true) });
    } catch {
      res.status(500).json({ error: "Heqja e ban-it dështoi." });
    }
  });

  app.post("/api/dev/users/:username/reset-device", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const targetUsername = normalizeUsername(req.params.username);
    const st = getState();
    const targetUser = st.users[targetUsername];
    if (!targetUser) {
      res.status(404).json({ error: "Përdoruesi nuk u gjet." });
      return;
    }
    try {
      await resetUserDeviceLock(targetUsername);
      targetUser.deviceId = null;
      delete st.deviceRegistry[targetUsername];
      sendToDeveloperSockets({
        type: "directory:update",
        user: sanitizeUserForClient(targetUser, true),
      });
      res.json({ ok: true, user: sanitizeUserForClient(targetUser, true) });
    } catch {
      res.status(500).json({ error: "Lirimi i pajisjes dështoi." });
    }
  });

  // Explicit logout ONLY when user clicks Log Out
  app.post("/api/auth/logout", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    const session = req.authSession!;
    const st = getState();
    const endpoint = String(req.body?.endpoint || "").trim();
    const nativeToken = String(req.body?.nativeToken || "").trim();
    try {
      if (token) {
        const hashed = hashSessionToken(token);
        activeTokens.delete(hashed);
        activeTokens.delete(token);
        await deleteAuthSessionByToken(token);
      }
      if (endpoint && st.pushSubscriptions[session.username]) {
        st.pushSubscriptions[session.username] = st.pushSubscriptions[session.username].filter(
          (s) => s.endpoint !== endpoint
        );
        await deletePushSubscriptionRecord(endpoint).catch(() => {});
      }
      if (nativeToken && st.nativePushTokens[session.username]) {
        st.nativePushTokens[session.username] = st.nativePushTokens[session.username].filter(
          (t) => t.token !== nativeToken
        );
        await deleteNativePushTokenRecord(nativeToken).catch(() => {});
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Dalja dështoi." });
    }
  });

  // Always find ALL registered real users even when offline
  app.get("/api/users/search", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const q = String(req.query.q || "").trim().toLowerCase();
    const matches = Object.values(st.users)
      .filter((u) => {
        if (u.username === "@developer") return false;
        if (!session.isDeveloper && u.username === session.username) return false;
        if (!q) return true;
        return u.username.toLowerCase().includes(q) || u.name.toLowerCase().includes(q);
      })
      .map((u) => sanitizeUserForClient(u, session.isDeveloper));
    res.json({ users: matches });
  });

  // Full initial state sync
  app.get("/api/sync", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const isDev = session.isDeveloper;
    const st = getState();

    const chatsForViewer = st.chats
      .filter((c) => {
        if (isDev) return true;
        if (c.participants.includes("@developer")) return false;
        const isActiveMember = c.participants.includes(session.username);
        const isInvited = Boolean(c.isGroup && (c.pendingInviteUsers || []).includes(session.username));
        if (!isActiveMember && !isInvited) return false;
        if (c.hiddenForUsers?.[session.username]) return false;
        if (!c.isGroup && c.requestStatus === "declined" && c.requestedTo === session.username) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.lastActivityAt - a.lastActivityAt)
      .map((c) => formatChatForViewer(c, session.username, isDev));

    const allowedVoiceRootChatIds = new Set(
      chatsForViewer
        .filter((c) => !c.parentChatId && c.participants.includes(session.username))
        .map((c) => c.id)
    );
    const visibleVoiceChannels = st.voiceChannels.filter(
      (vc) => isDev || allowedVoiceRootChatIds.has(vc.chatId)
    );

    const directoryUsers = Object.values(st.users)
      .filter((u) => u.username !== "@developer")
      .map((u) => sanitizeUserForClient(u, isDev));

    const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
    const storiesForViewer = st.stories
      .filter((story) => (isDev || story.authorUsername !== "@developer") && story.createdAt >= cutoff24h)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((story) => ({
        ...story,
        avatarUrl: st.users[story.authorUsername]?.avatarUrl ?? null,
      }));

    const visibleStickerPacks = st.stickerPacks.filter(
      (sp) => isDev || sp.isPublic || sp.authorUsername === session.username
    );

    const currentUser = !isDev ? st.users[session.username] : null;

    res.json({
      chats: chatsForViewer,
      users: directoryUsers,
      stories: storiesForViewer,
      onlineUsers: getOnlineUsernamesForViewer(),
      anchorPublicKeyJwk: st.anchorKeyPair.publicKeyJwk,
      voiceChannels: visibleVoiceChannels,
      voiceParticipants: getVoiceParticipantsSnapshot(
        isDev ? undefined : allowedVoiceRootChatIds
      ),
      stickerPacks: visibleStickerPacks,
      settings: st.settings,
      globalAnnouncement: st.globalAnnouncement,
      ...(currentUser
        ? {
            vault: {
              hasVaultPin: Boolean(currentUser.vaultPinHash),
              hiddenChatIds: currentUser.hiddenChatIds || [],
              webauthnCredentialId: currentUser.webauthnCredentialId || null,
            },
            userPrefs: {
              avatarUrl: currentUser.avatarUrl ?? null,
              chatFolders: currentUser.chatFolders || {},
              autoReplyEnabled: Boolean(currentUser.autoReplyEnabled),
              autoReplyMessage:
                currentUser.autoReplyMessage ||
                "Për momentin jam jashtë linje, do t'ju përgjigjem sa më shpejt.",
              appLockEnabled: Boolean(currentUser.appLockEnabled),
              appLockMode: currentUser.appLockMode || "both",
              appLockOnEveryOpen: currentUser.appLockOnEveryOpen ?? true,
              displayNameChangedAt: currentUser.displayNameChangedAt ?? null,
              nextDisplayNameChangeAt: currentUser.displayNameChangedAt
                ? currentUser.displayNameChangedAt + 30 * 24 * 60 * 60 * 1000
                : null,
            },
          }
        : {}),
      ...(isDev
        ? {
            deviceRegistry: st.deviceRegistry,
            feedbacks: st.feedbacks || [],
            reports: st.reports || [],
            auditLogs: st.auditLogs || [],
          }
        : {}),
    });
  });

  // Start a 1-on-1 DM (sends Chat Request first until recipient accepts!)
  app.post("/api/chats", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const targetUsername = normalizeUsername(req.body?.targetUsername);
    const disappearMode = normalizeDisappearMode(req.body?.disappearMode);

    if (!targetUsername || targetUsername === "@developer" || targetUsername === session.username) {
      res.status(404).json({ error: "Përdoruesi nuk u gjet." });
      return;
    }

    const targetUser = st.users[targetUsername];
    if (!targetUser) {
      res.status(404).json({ error: "Përdoruesi nuk u gjet." });
      return;
    }

    try {
      const dmId = buildCanonicalDmId(session.username, targetUsername);
      let chat = st.chats.find((c) => c.id === dmId);
      const nowStr = getTimeNow();
      const nowTs = Date.now();

      if (!chat) {
        chat = {
          id: dmId,
          name: `${session.displayName} ↔ ${targetUser.name}`,
          username: `${session.username} • ${targetUser.username}`,
          participants: [session.username, targetUsername].sort(),
          initials: targetUser.initials,
          color: targetUser.color,
          isGroup: false,
          requestStatus: "pending",
          requestedBy: session.username,
          requestedTo: targetUsername,
          disappearMode,
          hiddenForUsers: {},
          clearedAtByUser: {},
          isSystemChat: false,
          statusText: "Kërkesë në pritje",
          unreadBy: { [targetUsername]: 1 },
          lastTime: nowStr,
          lastActivityAt: nowTs,
          messages: [],
        };
        await upsertChatRecord(chat);
        st.chats.unshift(chat);

        sendToUserSockets(targetUsername, {
          type: "chat:created",
          chat: formatChatForViewer(chat, targetUsername, false),
        });
        sendWebPushToUser(targetUsername, {
          title: `Kërkesë e re bisede`,
          body: `${session.displayName} (${session.username}) kërkon të bisedojë me ty`,
          chatId: chat.id,
          kind: "request",
          senderName: session.displayName,
          tag: `req_${chat.id}`,
        });
        sendNativeMessagePushToUser(targetUsername, {
          type: "chat_request",
          title: `Kërkesë e re bisede`,
          body: `${session.displayName} (${session.username}) kërkon të bisedojë me ty`,
          chatId: chat.id,
          senderName: session.displayName,
          tag: `req_${chat.id}`,
        });
        sendToDeveloperSockets({
          type: "chat:created",
          chat: formatChatForViewer(chat, "@developer", true),
        });
      } else {
        if (chat.hiddenForUsers?.[session.username]) {
          delete chat.hiddenForUsers[session.username];
        }
        if (chat.requestStatus === "declined") {
          chat.requestStatus = "pending";
          chat.requestedBy = session.username;
          chat.requestedTo = targetUsername;
          chat.disappearMode = disappearMode;
          chat.lastActivityAt = nowTs;
          chat.lastTime = nowStr;
          if (chat.hiddenForUsers) delete chat.hiddenForUsers[targetUsername];
          sendToUserSockets(targetUsername, {
            type: "chat:updated",
            chat: formatChatForViewer(chat, targetUsername, false),
          });
          sendWebPushToUser(targetUsername, {
            title: `Kërkesë e re bisede`,
            body: `${session.displayName} (${session.username}) kërkon të bisedojë me ty`,
            chatId: chat.id,
            kind: "request",
            senderName: session.displayName,
            tag: `req_${chat.id}`,
          });
          sendNativeMessagePushToUser(targetUsername, {
            type: "chat_request",
            title: `Kërkesë e re bisede`,
            body: `${session.displayName} (${session.username}) kërkon të bisedojë me ty`,
            chatId: chat.id,
            senderName: session.displayName,
            tag: `req_${chat.id}`,
          });
        }
        await upsertChatRecord(chat);
      }

      res.json({
        chat: formatChatForViewer(chat, session.username, session.isDeveloper),
      });
    } catch {
      res.status(500).json({ error: "Ruajtja e bisedës dështoi." });
    }
  });

  // Accept or decline incoming Chat Request OR Group Invitation Request
  app.post("/api/chats/:id/respond", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const chatId = String(req.params.id || "");
    const decision = req.body?.decision === "accept" ? "accept" : "decline";
    const chat = st.chats.find((c) => c.id === chatId);
    if (!chat) {
      res.status(404).json({ error: "Biseda nuk u gjet." });
      return;
    }

    if (chat.isGroup) {
      const parent = getRootGroupChat(chat);
      const groupTree = st.chats.filter((c) => c.id === parent.id || c.parentChatId === parent.id);
      const pendingList = parent.pendingInviteUsers || [];
      if (!pendingList.includes(session.username)) {
        res.status(403).json({ error: "Nuk ke ftesë aktive për këtë grup." });
        return;
      }

      try {
        if (decision === "accept") {
          for (const c of groupTree) {
            c.pendingInviteUsers = (c.pendingInviteUsers || []).filter(
              (u) => u !== session.username
            );
            if (!c.participants.includes(session.username)) {
              c.participants = [...c.participants, session.username].sort();
            }
            c.memberRoles = c.memberRoles || {};
            if (!c.memberRoles[session.username]) {
              c.memberRoles[session.username] = "member";
            }
            c.statusText = `${c.participants.length} anëtarë`;
            if (!c.parentChatId) {
              c.username = `${c.participants.length} anëtarë · Grup E2EE`;
            }
            c.unreadBy[session.username] = 0;
            if (c.hiddenForUsers) delete c.hiddenForUsers[session.username];
            await upsertChatRecord(c);
          }

          await emitGroupSystemNotice(
            parent,
            `${session.displayName} (${session.username}) pranoi ftesën dhe u bashkua me grupin.`
          );

          const groupVoice = st.voiceChannels.filter((vc) => vc.chatId === parent.id);
          for (const vc of groupVoice) {
            sendToUserSockets(session.username, {
              type: "voice:channel_created",
              channel: vc,
            });
          }

          for (const c of groupTree) {
            for (const p of c.participants) {
              sendToUserSockets(p, {
                type: "chat:updated",
                chat: formatChatForViewer(c, p, false),
              });
            }
            for (const inv of c.pendingInviteUsers || []) {
              sendToUserSockets(inv, {
                type: "chat:updated",
                chat: formatChatForViewer(c, inv, false),
              });
            }
            sendToDeveloperSockets({
              type: "chat:updated",
              chat: formatChatForViewer(c, "@developer", true),
            });
          }

          res.json({
            chat: formatChatForViewer(parent, session.username, session.isDeveloper),
            topics: groupTree
              .filter((c) => c.id !== parent.id)
              .map((c) => formatChatForViewer(c, session.username, session.isDeveloper)),
            voiceChannels: groupVoice,
          });
          return;
        }

        const removedIds = groupTree.map((c) => c.id);
        for (const c of groupTree) {
          c.pendingInviteUsers = (c.pendingInviteUsers || []).filter(
            (u) => u !== session.username
          );
          c.participants = c.participants.filter((u) => u !== session.username);
          if (c.memberRoles) delete c.memberRoles[session.username];
          await upsertChatRecord(c);
        }

        for (const c of groupTree) {
          for (const p of c.participants) {
            sendToUserSockets(p, {
              type: "chat:updated",
              chat: formatChatForViewer(c, p, false),
            });
          }
          sendToDeveloperSockets({
            type: "chat:updated",
            chat: formatChatForViewer(c, "@developer", true),
          });
        }
        sendToUserSockets(session.username, {
          type: "chat:deleted",
          chatId: parent.id,
          removedIds,
        });

        res.json({
          removed: true,
          chatId: parent.id,
          removedIds,
        });
        return;
      } catch {
        res.status(500).json({ error: "Përpunimi i ftesës së grupit dështoi." });
        return;
      }
    }

    if (!session.isDeveloper && chat.requestedTo !== session.username) {
      res.status(403).json({ error: "Nuk ke leje për këtë kërkesë." });
      return;
    }

    try {
      if (decision === "accept") {
        chat.requestStatus = "accepted";
        chat.unreadBy[session.username] = 0;
        if (chat.hiddenForUsers) {
          delete chat.hiddenForUsers[session.username];
          if (chat.requestedBy) delete chat.hiddenForUsers[chat.requestedBy];
        }
        await upsertChatRecord(chat);

        for (const p of chat.participants) {
          sendToUserSockets(p, {
            type: "chat:updated",
            chat: formatChatForViewer(chat, p, false),
          });
        }
        if (chat.requestedBy) {
          sendWebPushToUser(chat.requestedBy, {
            title: `${session.displayName}`,
            body: `${session.displayName} pranoi kërkesën tënde për bisedë!`,
            chatId: chat.id,
            kind: "message",
            senderName: session.displayName,
            tag: `chat_${chat.id}`,
          });
          sendNativeMessagePushToUser(chat.requestedBy, {
            type: "new_message",
            title: `${session.displayName}`,
            body: `${session.displayName} pranoi kërkesën tënde për bisedë!`,
            chatId: chat.id,
            senderName: session.displayName,
            tag: `chat_${chat.id}`,
          });
        }
        sendToDeveloperSockets({
          type: "chat:updated",
          chat: formatChatForViewer(chat, "@developer", true),
        });
      } else {
        chat.requestStatus = "declined";
        chat.hiddenForUsers = chat.hiddenForUsers || {};
        chat.hiddenForUsers[session.username] = true;
        await upsertChatRecord(chat);

        if (chat.requestedBy) {
          sendToUserSockets(chat.requestedBy, {
            type: "chat:updated",
            chat: formatChatForViewer(chat, chat.requestedBy, false),
          });
        }
        sendToDeveloperSockets({
          type: "chat:updated",
          chat: formatChatForViewer(chat, "@developer", true),
        });
      }

      res.json({
        chat: formatChatForViewer(chat, session.username, session.isDeveloper),
      });
    } catch {
      res.status(500).json({ error: "Përditësimi i kërkesës dështoi." });
    }
  });

  // Update disappearing timer (12h vs never) or clear chat ONLY for user (NEVER for @developer)
  app.patch("/api/chats/:id/settings", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const chatId = String(req.params.id || "");
    const chat = st.chats.find((c) => c.id === chatId);
    if (!chat) {
      res.status(404).json({ error: "Biseda nuk u gjet." });
      return;
    }
    if (!session.isDeveloper && !chat.participants.includes(session.username)) {
      res.status(403).json({ error: "Nuk ke akses në këtë bisedë." });
      return;
    }

    try {
      if (req.body?.disappearMode !== undefined) {
        chat.disappearMode = normalizeDisappearMode(req.body.disappearMode);
      }

      if (req.body?.clearForMe === true && !session.isDeveloper) {
        chat.clearedAtByUser = chat.clearedAtByUser || {};
        chat.clearedAtByUser[session.username] = Date.now();
        chat.hiddenForUsers = chat.hiddenForUsers || {};
        chat.hiddenForUsers[session.username] = true;
        chat.unreadBy[session.username] = 0;
      }

      await upsertChatRecord(chat);

      for (const p of chat.participants) {
        sendToUserSockets(p, {
          type: "chat:updated",
          chat: formatChatForViewer(chat, p, false),
        });
      }
      sendToDeveloperSockets({
        type: "chat:updated",
        chat: formatChatForViewer(chat, "@developer", true),
      });

      res.json({
        chat: formatChatForViewer(chat, session.username, session.isDeveloper),
      });
    } catch {
      res.status(500).json({ error: "Ruajtja e cilësimeve dështoi." });
    }
  });

  // Create Group Chat (ONLY accepted 1-on-1 contacts allowed; invitees start as pending requests)
  app.post("/api/groups", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const groupName = String(req.body?.name || "").trim().slice(0, 60);
    const rawMembers = Array.isArray(req.body?.members) ? (req.body.members as unknown[]) : [];
    const disappearMode = normalizeDisappearMode(req.body?.disappearMode);

    if (groupName.length < 2) {
      res.status(400).json({ error: "Emri i grupit duhet të ketë të paktën 2 shkronja." });
      return;
    }

    const invitedSet = new Set<string>();
    for (const m of rawMembers) {
      const uname = normalizeUsername(m);
      if (!uname || uname === "@developer" || uname === session.username) continue;
      const targetUser = st.users[uname];
      if (!targetUser || targetUser.isBanned) {
        res.status(400).json({ error: `Përdoruesi ${uname} nuk është i disponueshëm.` });
        return;
      }
      if (!session.isDeveloper && !hasAcceptedDmBetween(st, session.username, uname)) {
        res.status(403).json({
          error: `Mund të ftosh në grup vetëm kontakte me bisedë aktive të pranuar (${uname}).`,
        });
        return;
      }
      invitedSet.add(uname);
    }

    const pendingInviteUsers = Array.from(invitedSet).sort();
    if (pendingInviteUsers.length < 1) {
      res.status(400).json({ error: "Zgjidh të paktën një kontakt aktiv për ta ftuar në grup." });
      return;
    }

    const participants = session.isDeveloper ? [] : [session.username];
    const nowStr = getTimeNow();
    const nowTs = Date.now();
    const chatId = `grp_${nowTs}_${crypto.randomBytes(4).toString("hex")}`;
    const defaultRoles = createDefaultGroupRoles();
    const memberRoles: Record<string, string> = {};
    if (!session.isDeveloper) {
      memberRoles[session.username] = "admin";
    }

    const groupChat: ServerChat = {
      id: chatId,
      name: groupName,
      username: `${participants.length} anëtarë · ${pendingInviteUsers.length} ftesa`,
      participants,
      pendingInviteUsers,
      initials: buildInitials(groupName),
      color: pickAvatarColor(groupName),
      isGroup: true,
      parentChatId: null,
      topicId: "general",
      pinnedMessageId: null,
      roles: defaultRoles,
      memberRoles,
      createdBy: session.username,
      requestStatus: "accepted",
      disappearMode,
      hiddenForUsers: {},
      clearedAtByUser: {},
      isSystemChat: false,
      statusText: `${participants.length} anëtarë`,
      unreadBy: {},
      lastTime: nowStr,
      lastActivityAt: nowTs,
      messages: [],
    };

    const topicChats: ServerChat[] = DEFAULT_GROUP_TOPICS.filter((t) => t.topicId !== "general").map(
      (topic, idx) => ({
        id: `${chatId}__topic__${topic.topicId}`,
        name: topic.name,
        username: `${groupName} · #${topic.name}`,
        participants: [...participants],
        pendingInviteUsers: [...pendingInviteUsers],
        initials: buildInitials(topic.name),
        color: groupChat.color,
        isGroup: true,
        parentChatId: chatId,
        topicId: topic.topicId,
        pinnedMessageId: null,
        roles: defaultRoles,
        memberRoles: { ...memberRoles },
        createdBy: session.username,
        requestStatus: "accepted",
        disappearMode,
        hiddenForUsers: {},
        clearedAtByUser: {},
        isSystemChat: false,
        statusText: `${participants.length} anëtarë`,
        unreadBy: {},
        lastTime: nowStr,
        lastActivityAt: nowTs - (idx + 1),
        messages: [],
      })
    );

    const defaultVoiceChannel: ServerVoiceChannel = {
      id: `vc_${nowTs}_${crypto.randomBytes(3).toString("hex")}`,
      chatId,
      name: "Dhoma Kryesore e Zërit",
      topicId: "general",
      createdBy: session.username,
      createdAt: nowTs,
    };

    try {
      await upsertChatRecord(groupChat);
      st.chats.unshift(groupChat);
      for (const tc of topicChats) {
        await upsertChatRecord(tc);
        st.chats.push(tc);
      }
      await insertVoiceChannelRecord(defaultVoiceChannel);
      st.voiceChannels.push(defaultVoiceChannel);

      for (const p of participants) {
        sendToUserSockets(p, {
          type: "chat:created",
          chat: formatChatForViewer(groupChat, p, false),
        });
        for (const tc of topicChats) {
          sendToUserSockets(p, {
            type: "chat:created",
            chat: formatChatForViewer(tc, p, false),
          });
        }
        sendToUserSockets(p, {
          type: "voice:channel_created",
          channel: defaultVoiceChannel,
        });
      }

      for (const invited of pendingInviteUsers) {
        sendToUserSockets(invited, {
          type: "chat:created",
          chat: formatChatForViewer(groupChat, invited, false),
        });
        sendWebPushToUser(invited, {
          title: `Ftesë për grup: ${groupName}`,
          body: `${session.displayName} të ftoi në grupin "${groupName}". Prek për ta pranuar ose refuzuar.`,
          chatId: groupChat.id,
          kind: "request",
          senderName: session.displayName,
          tag: `req_${groupChat.id}`,
        });
        sendNativeMessagePushToUser(invited, {
          type: "group_invite",
          title: `Ftesë për grup: ${groupName}`,
          body: `${session.displayName} të ftoi në grupin "${groupName}". Prek për ta pranuar ose refuzuar.`,
          chatId: groupChat.id,
          senderName: session.displayName,
          tag: `req_${groupChat.id}`,
          isGroup: true,
        });
      }

      sendToDeveloperSockets({
        type: "chat:created",
        chat: formatChatForViewer(groupChat, "@developer", true),
      });
      for (const tc of topicChats) {
        sendToDeveloperSockets({
          type: "chat:created",
          chat: formatChatForViewer(tc, "@developer", true),
        });
      }
      sendToDeveloperSockets({
        type: "voice:channel_created",
        channel: defaultVoiceChannel,
      });

      res.json({
        chat: formatChatForViewer(groupChat, session.username, session.isDeveloper),
        topics: topicChats.map((tc) => formatChatForViewer(tc, session.username, session.isDeveloper)),
        voiceChannel: defaultVoiceChannel,
      });
    } catch {
      res.status(500).json({ error: "Krijimi i grupit dështoi." });
    }
  });

  // Leave a group (if owner leaves, promotes next accepted member to admin; removes group from leaver's list)
  app.post("/api/groups/:id/leave", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (session.isDeveloper) {
      res.status(400).json({ error: "Nuk aplikohet për @developer." });
      return;
    }
    const st = getState();
    const rawChat = st.chats.find((c) => c.id === String(req.params.id || ""));
    if (!rawChat || !rawChat.isGroup) {
      res.status(404).json({ error: "Grupi nuk u gjet." });
      return;
    }
    const parent = getRootGroupChat(rawChat);
    const isMember = parent.participants.includes(session.username);
    const isInvited = (parent.pendingInviteUsers || []).includes(session.username);
    if (!isMember && !isInvited) {
      res.status(403).json({ error: "Nuk je anëtar i këtij grupi." });
      return;
    }

    try {
      const groupTree = st.chats.filter((c) => c.id === parent.id || c.parentChatId === parent.id);
      const removedIds = groupTree.map((c) => c.id);

      // Clean active voice channels if leaving user was connected
      for (const vc of st.voiceChannels) {
        if (vc.chatId !== parent.id) continue;
        const map = voiceParticipantsByChannel.get(vc.id);
        if (map?.delete(session.username)) {
          broadcastVoiceChannelState(vc.id);
        }
      }

      for (const c of groupTree) {
        c.participants = c.participants.filter((p) => p !== session.username);
        c.pendingInviteUsers = (c.pendingInviteUsers || []).filter((p) => p !== session.username);
        if (c.memberRoles) delete c.memberRoles[session.username];
      }

      if (parent.participants.length === 0 && (parent.pendingInviteUsers || []).length === 0) {
        for (const c of groupTree) {
          await deleteChatRecord(c.id);
        }
        st.chats = st.chats.filter((c) => !removedIds.includes(c.id));
        st.voiceChannels = st.voiceChannels.filter((vc) => vc.chatId !== parent.id);

        sendToUserSockets(session.username, {
          type: "chat:deleted",
          chatId: parent.id,
          removedIds,
        });
        for (const id of removedIds) {
          sendToDeveloperSockets({ type: "chat:deleted", chatId: id });
        }
        res.json({ removed: true, chatId: parent.id, removedIds });
        return;
      }

      let promotedNextOwner: string | null = null;
      if (parent.createdBy === session.username && parent.participants.length > 0) {
        promotedNextOwner =
          parent.participants.find((p) => parent.memberRoles?.[p] === "admin") ||
          parent.participants.find((p) => parent.memberRoles?.[p] === "moderator") ||
          parent.participants[0];
        for (const c of groupTree) {
          c.createdBy = promotedNextOwner;
          c.memberRoles = c.memberRoles || {};
          c.memberRoles[promotedNextOwner] = "admin";
        }
      }

      for (const c of groupTree) {
        c.statusText = `${c.participants.length} anëtarë`;
        if (!c.parentChatId) {
          c.username = `${c.participants.length} anëtarë · Grup E2EE`;
        }
        await upsertChatRecord(c);
      }

      if (isMember && parent.participants.length > 0) {
        const noticeText = promotedNextOwner
          ? `${session.displayName} (${session.username}) doli nga grupi. Admin i ri u caktua ${
              st.users[promotedNextOwner]?.name || promotedNextOwner
            }.`
          : `${session.displayName} (${session.username}) doli nga grupi.`;
        await emitGroupSystemNotice(parent, noticeText);
      }

      for (const c of groupTree) {
        for (const p of c.participants) {
          sendToUserSockets(p, {
            type: "chat:updated",
            chat: formatChatForViewer(c, p, false),
          });
        }
        for (const inv of c.pendingInviteUsers || []) {
          sendToUserSockets(inv, {
            type: "chat:updated",
            chat: formatChatForViewer(c, inv, false),
          });
        }
        sendToDeveloperSockets({
          type: "chat:updated",
          chat: formatChatForViewer(c, "@developer", true),
        });
      }

      sendToUserSockets(session.username, {
        type: "chat:deleted",
        chatId: parent.id,
        removedIds,
      });

      res.json({ removed: true, chatId: parent.id, removedIds });
    } catch {
      res.status(500).json({ error: "Dalja nga grupi dështoi." });
    }
  });

  // Admin remove member from group
  app.post("/api/groups/:id/remove-member", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const rawChat = st.chats.find((c) => c.id === String(req.params.id || ""));
    if (!rawChat || !rawChat.isGroup) {
      res.status(404).json({ error: "Grupi nuk u gjet." });
      return;
    }
    const parent = getRootGroupChat(rawChat);
    const isCreatorOrAdmin =
      session.isDeveloper ||
      parent.createdBy === session.username ||
      parent.memberRoles?.[session.username] === "admin" ||
      hasGroupPermission(parent, session.username, PERM_CAN_MANAGE_ROLES, false);

    if (!isCreatorOrAdmin) {
      res.status(403).json({ error: "Vetëm administratori mund të heqë anëtarë nga grupi." });
      return;
    }

    const targetUsername = normalizeUsername(req.body?.username);
    if (!targetUsername || targetUsername === session.username) {
      res.status(400).json({ error: "Përdorues i pavlefshëm për heqje." });
      return;
    }
    if (!session.isDeveloper && targetUsername === parent.createdBy) {
      res.status(403).json({ error: "Krijuesi i grupit nuk mund të hiqet nga anëtarët e tjerë." });
      return;
    }
    const wasParticipant = parent.participants.includes(targetUsername);
    const wasInvited = (parent.pendingInviteUsers || []).includes(targetUsername);
    if (!wasParticipant && !wasInvited) {
      res.status(404).json({ error: "Ky përdorues nuk është në grup." });
      return;
    }

    try {
      const groupTree = st.chats.filter((c) => c.id === parent.id || c.parentChatId === parent.id);
      const removedIds = groupTree.map((c) => c.id);

      for (const vc of st.voiceChannels) {
        if (vc.chatId !== parent.id) continue;
        const map = voiceParticipantsByChannel.get(vc.id);
        if (map?.delete(targetUsername)) {
          broadcastVoiceChannelState(vc.id);
        }
      }

      for (const c of groupTree) {
        c.participants = c.participants.filter((p) => p !== targetUsername);
        c.pendingInviteUsers = (c.pendingInviteUsers || []).filter((p) => p !== targetUsername);
        if (c.memberRoles) delete c.memberRoles[targetUsername];
        c.statusText = `${c.participants.length} anëtarë`;
        if (!c.parentChatId) {
          c.username = `${c.participants.length} anëtarë · Grup E2EE`;
        }
        await upsertChatRecord(c);
      }

      if (wasParticipant && parent.participants.length > 0) {
        const targetDisplay = st.users[targetUsername]?.name || targetUsername;
        const actorLabel = session.isDeveloper ? "Sistemi" : session.displayName;
        await emitGroupSystemNotice(
          parent,
          `${actorLabel} hoqi ${targetDisplay} (${targetUsername}) nga grupi.`
        );
      }

      for (const c of groupTree) {
        for (const p of c.participants) {
          sendToUserSockets(p, {
            type: "chat:updated",
            chat: formatChatForViewer(c, p, false),
          });
        }
        for (const inv of c.pendingInviteUsers || []) {
          sendToUserSockets(inv, {
            type: "chat:updated",
            chat: formatChatForViewer(c, inv, false),
          });
        }
        sendToDeveloperSockets({
          type: "chat:updated",
          chat: formatChatForViewer(c, "@developer", true),
        });
      }

      sendToUserSockets(targetUsername, {
        type: "chat:deleted",
        chatId: parent.id,
        removedIds,
      });

      res.json({
        chat: formatChatForViewer(parent, session.username, session.isDeveloper),
      });
    } catch {
      res.status(500).json({ error: "Heqja e anëtarit dështoi." });
    }
  });

  // Group Topics / Threads CRUD
  app.post("/api/groups/:id/topics", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const rawGroup = st.chats.find((c) => c.id === String(req.params.id || ""));
    if (!rawGroup || !rawGroup.isGroup) {
      res.status(404).json({ error: "Grupi nuk u gjet." });
      return;
    }
    const parent = getRootGroupChat(rawGroup);
    if (!session.isDeveloper && !parent.participants.includes(session.username)) {
      res.status(403).json({ error: "Nuk je anëtar i këtij grupi." });
      return;
    }
    if (!hasGroupPermission(parent, session.username, PERM_CAN_MANAGE_TOPICS, session.isDeveloper)) {
      res.status(403).json({ error: "Roli yt nuk ka leje për të krijuar tema." });
      return;
    }
    const topicName = String(req.body?.name || "").trim().slice(0, 40);
    if (topicName.length < 2) {
      res.status(400).json({ error: "Emri i temës duhet të ketë të paktën 2 shkronja." });
      return;
    }
    const slugBase = topicName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "tema";
    const topicId = `${slugBase}_${crypto.randomBytes(2).toString("hex")}`;
    const topicChat: ServerChat = {
      id: `${parent.id}__topic__${topicId}`,
      name: topicName,
      username: `${parent.name} · #${topicName}`,
      participants: parent.participants,
      initials: buildInitials(topicName),
      color: parent.color,
      isGroup: true,
      parentChatId: parent.id,
      topicId,
      pinnedMessageId: null,
      roles: parent.roles || createDefaultGroupRoles(),
      memberRoles: parent.memberRoles || {},
      createdBy: parent.createdBy,
      requestStatus: "accepted",
      disappearMode: parent.disappearMode || "never",
      hiddenForUsers: {},
      clearedAtByUser: {},
      isSystemChat: false,
      statusText: `${parent.participants.length} anëtarë`,
      unreadBy: {},
      lastTime: getTimeNow(),
      lastActivityAt: Date.now(),
      messages: [],
    };
    try {
      await upsertChatRecord(topicChat);
      st.chats.push(topicChat);
      for (const p of parent.participants) {
        sendToUserSockets(p, {
          type: "chat:created",
          chat: formatChatForViewer(topicChat, p, false),
        });
      }
      sendToDeveloperSockets({
        type: "chat:created",
        chat: formatChatForViewer(topicChat, "@developer", true),
      });
      res.json({ topic: formatChatForViewer(topicChat, session.username, session.isDeveloper) });
    } catch {
      res.status(500).json({ error: "Krijimi i temës dështoi." });
    }
  });

  app.delete(
    "/api/groups/:id/topics/:topicId",
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const session = req.authSession!;
      const st = getState();
      const groupId = String(req.params.id || "");
      const topicId = String(req.params.topicId || "");
      if (topicId === "general") {
        res.status(400).json({ error: "Tema kryesore nuk mund të fshihet." });
        return;
      }
      const parent = st.chats.find((c) => c.id === groupId && !c.parentChatId);
      const targetTopic = st.chats.find(
        (c) => c.parentChatId === groupId && (c.topicId === topicId || c.id === topicId)
      );
      if (!parent || !targetTopic) {
        res.status(404).json({ error: "Tema nuk u gjet." });
        return;
      }
      if (!hasGroupPermission(parent, session.username, PERM_CAN_MANAGE_TOPICS, session.isDeveloper)) {
        res.status(403).json({ error: "Roli yt nuk ka leje për të fshirë tema." });
        return;
      }
      try {
        await deleteChatRecord(targetTopic.id);
        st.chats = st.chats.filter((c) => c.id !== targetTopic.id);
        for (const p of parent.participants) {
          sendToUserSockets(p, { type: "chat:deleted", chatId: targetTopic.id });
        }
        sendToDeveloperSockets({ type: "chat:deleted", chatId: targetTopic.id });
        res.json({ ok: true, deletedChatId: targetTopic.id });
      } catch {
        res.status(500).json({ error: "Fshirja e temës dështoi." });
      }
    }
  );

  // Granular Group Roles & Permissions Update
  app.patch("/api/groups/:id/roles", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const rawChat = st.chats.find((c) => c.id === String(req.params.id || ""));
    if (!rawChat || !rawChat.isGroup) {
      res.status(404).json({ error: "Grupi nuk u gjet." });
      return;
    }
    const parent = getRootGroupChat(rawChat);
    if (!hasGroupPermission(parent, session.username, PERM_CAN_MANAGE_ROLES, session.isDeveloper)) {
      res.status(403).json({ error: "Roli yt nuk ka leje për të menaxhuar rolet." });
      return;
    }

    try {
      const baseDefaultRoles = createDefaultGroupRoles();
      const rawRolesList = Array.isArray(req.body?.roles)
        ? (req.body.roles as Array<{ id?: unknown; name?: unknown; color?: unknown; permissions?: unknown }>)
        : parent.roles || baseDefaultRoles;

      const normalizedRoles: Array<{ id: string; name: string; color: string; permissions: number }> = [];
      const seenRoleIds = new Set<string>();
      for (const r of rawRolesList.slice(0, 15)) {
        const rid = String(r?.id || "")
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_-]/g, "")
          .slice(0, 32);
        const rname = String(r?.name || "").trim().slice(0, 30);
        if (!rid || !rname || seenRoleIds.has(rid)) continue;
        seenRoleIds.add(rid);
        const rawColor = String(r?.color || "#64748b").trim();
        const safeColor = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : "#64748b";
        const safePerms =
          rid === "admin"
            ? PERM_ALL
            : Number.isFinite(Number(r?.permissions))
            ? Number(r?.permissions) & PERM_ALL
            : 0;
        normalizedRoles.push({ id: rid, name: rname, color: safeColor, permissions: safePerms });
      }
      if (!seenRoleIds.has("admin")) {
        normalizedRoles.unshift(baseDefaultRoles[0]);
      }
      if (!seenRoleIds.has("member")) {
        normalizedRoles.push(baseDefaultRoles[baseDefaultRoles.length - 1]);
      }

      const validRoleIds = new Set(normalizedRoles.map((r) => r.id));
      const participantSet = new Set(parent.participants);
      const nextMemberRoles: Record<string, string> = {};
      for (const [uname, roleId] of Object.entries(parent.memberRoles || {})) {
        if (participantSet.has(uname) && validRoleIds.has(roleId)) {
          nextMemberRoles[uname] = roleId;
        }
      }
      if (req.body?.memberRoles && typeof req.body.memberRoles === "object") {
        for (const [rawUser, rawRole] of Object.entries(
          req.body.memberRoles as Record<string, unknown>
        )) {
          const uname = normalizeUsername(rawUser);
          const roleId = String(rawRole || "").trim().toLowerCase();
          if (!uname || !participantSet.has(uname) || !validRoleIds.has(roleId)) continue;
          if (parent.createdBy && uname === parent.createdBy) {
            nextMemberRoles[uname] = "admin";
          } else {
            nextMemberRoles[uname] = roleId;
          }
        }
      }
      if (parent.createdBy && participantSet.has(parent.createdBy)) {
        nextMemberRoles[parent.createdBy] = "admin";
      }

      const groupTree = st.chats.filter((c) => c.id === parent.id || c.parentChatId === parent.id);
      for (const c of groupTree) {
        c.roles = normalizedRoles;
        c.memberRoles = nextMemberRoles;
        await upsertChatRecord(c);
        for (const p of c.participants) {
          sendToUserSockets(p, {
            type: "chat:updated",
            chat: formatChatForViewer(c, p, false),
          });
        }
        sendToDeveloperSockets({
          type: "chat:updated",
          chat: formatChatForViewer(c, "@developer", true),
        });
      }

      res.json({ chat: formatChatForViewer(parent, session.username, session.isDeveloper) });
    } catch {
      res.status(500).json({ error: "Përditësimi i roleve dështoi." });
    }
  });

  // Pin / Unpin message inside a chat or topic
  app.post("/api/chats/:id/pin", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const chat = st.chats.find((c) => c.id === String(req.params.id || ""));
    if (!chat) {
      res.status(404).json({ error: "Biseda nuk u gjet." });
      return;
    }
    if (!session.isDeveloper && !chat.participants.includes(session.username)) {
      res.status(403).json({ error: "Nuk ke akses në këtë bisedë." });
      return;
    }
    const permTarget = chat.isGroup ? getRootGroupChat(chat) : chat;
    if (!hasGroupPermission(permTarget, session.username, PERM_CAN_PIN, session.isDeveloper)) {
      res.status(403).json({ error: "Roli yt nuk ka leje për të fiksuar mesazhe." });
      return;
    }
    const messageId = req.body?.messageId ? String(req.body.messageId) : null;
    const action = req.body?.action === "unpin" ? "unpin" : req.body?.action === "pin" ? "pin" : "toggle";
    try {
      const currentPins = Array.isArray(chat.pinnedMessageIds)
        ? [...chat.pinnedMessageIds]
        : chat.pinnedMessageId
        ? [chat.pinnedMessageId]
        : [];
      let nextPins = currentPins;
      if (!messageId) {
        nextPins = [];
      } else if (action === "unpin" || (action === "toggle" && currentPins.includes(messageId))) {
        nextPins = currentPins.filter((id) => id !== messageId);
      } else {
        nextPins = [messageId, ...currentPins.filter((id) => id !== messageId)].slice(0, 5);
      }
      chat.pinnedMessageIds = nextPins;
      chat.pinnedMessageId = nextPins[0] ?? null;
      await upsertChatRecord(chat);
      for (const p of chat.participants) {
        sendToUserSockets(p, {
          type: "chat:updated",
          chat: formatChatForViewer(chat, p, false),
        });
      }
      sendToDeveloperSockets({
        type: "chat:updated",
        chat: formatChatForViewer(chat, "@developer", true),
      });
      res.json({ chat: formatChatForViewer(chat, session.username, session.isDeveloper) });
    } catch {
      res.status(500).json({ error: "Fiksimi i mesazhit dështoi." });
    }
  });

  // Custom Sticker Packs (List / Create / Import JSON)
  app.get("/api/stickers", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const packs = st.stickerPacks.filter(
      (sp) => session.isDeveloper || sp.isPublic || sp.authorUsername === session.username
    );
    res.json({ packs });
  });

  app.post("/api/stickers", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const name = String(req.body?.name || "").trim().slice(0, 50);
    const rawStickers = Array.isArray(req.body?.stickers) ? req.body.stickers : [];
    const isPublic = req.body?.isPublic !== false;
    if (name.length < 2 || rawStickers.length === 0) {
      res.status(400).json({ error: "Vendos emrin e paketës dhe të paktën 1 sticker." });
      return;
    }
    const mappedStickers: Array<{
      id: string;
      label: string;
      emoji?: string;
      dataUrl?: string;
    } | null> = rawStickers
      .slice(0, 40)
      .map((s: Record<string, unknown>, idx: number) => {
        const label = String(s?.label || `Sticker ${idx + 1}`).trim().slice(0, 30);
        const emoji = typeof s?.emoji === "string" ? s.emoji.slice(0, 12) : undefined;
        const dataUrl =
          typeof s?.dataUrl === "string" &&
          /^data:image\/(png|webp|jpeg|gif);base64,[A-Za-z0-9+/=]+$/i.test(s.dataUrl) &&
          s.dataUrl.length < 220_000
            ? s.dataUrl
            : undefined;
        if (!emoji && !dataUrl) return null;
        return {
          id: String(s?.id || `stk_${Date.now()}_${idx}`).slice(0, 48),
          label,
          ...(emoji ? { emoji } : {}),
          ...(dataUrl ? { dataUrl } : {}),
        };
      });
    const sanitizedStickers = mappedStickers.filter(
      (x): x is { id: string; label: string; emoji?: string; dataUrl?: string } => Boolean(x)
    );

    if (sanitizedStickers.length === 0) {
      res.status(400).json({ error: "Paketa nuk përmban sticker-a të vlefshëm." });
      return;
    }

    const pack: ServerStickerPack = {
      id: `pack_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
      name,
      authorUsername: session.username,
      stickers: sanitizedStickers,
      isPublic,
      createdAt: Date.now(),
    };
    try {
      await upsertStickerPackRecord(pack);
      st.stickerPacks.unshift(pack);
      res.json({ pack });
    } catch {
      res.status(500).json({ error: "Ruajtja e paketës së sticker-ave dështoi." });
    }
  });

  // Hidden Chats Vault (PIN + WebAuthn Biometric Credential + Hidden Chat Toggle)
  app.post("/api/vault/setup", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (session.isDeveloper) {
      res.status(400).json({ error: "Nuk aplikohet për @developer." });
      return;
    }
    const st = getState();
    const userRec = st.users[session.username];
    if (!userRec) {
      res.status(404).json({ error: "Përdoruesi nuk u gjet." });
      return;
    }
    const pin = String(req.body?.pin || "").trim();
    const currentPin = String(req.body?.currentPin || "").trim();
    if (!/^\d{4,8}$/.test(pin)) {
      res.status(400).json({ error: "PIN-i duhet të ketë 4 deri në 8 shifra." });
      return;
    }
    if (userRec.vaultPinHash && !verifySecret(currentPin, userRec.vaultPinHash)) {
      res.status(403).json({ error: "PIN-i aktual nuk është i saktë." });
      return;
    }
    const webauthnCredentialId =
      typeof req.body?.webauthnCredentialId === "string"
        ? req.body.webauthnCredentialId.slice(0, 512)
        : undefined;
    try {
      const pinHash = hashSecret(pin);
      await updateUserVaultSettings(session.username, {
        vaultPinHash: pinHash,
        ...(webauthnCredentialId !== undefined ? { webauthnCredentialId } : {}),
      });
      userRec.vaultPinHash = pinHash;
      if (webauthnCredentialId !== undefined) {
        userRec.webauthnCredentialId = webauthnCredentialId;
      }
      res.json({
        ok: true,
        hasVaultPin: true,
        webauthnCredentialId: userRec.webauthnCredentialId || null,
      });
    } catch {
      res.status(500).json({ error: "Ruajtja e PIN-it dështoi." });
    }
  });

  app.post("/api/vault/verify-pin", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const userRec = st.users[session.username];
    if (!userRec || !userRec.vaultPinHash) {
      res.status(400).json({ error: "Nuk ke vendosur ende një PIN për bisedat e fshehura." });
      return;
    }
    const pin = String(req.body?.pin || "").trim();
    if (!verifySecret(pin, userRec.vaultPinHash)) {
      res.status(401).json({ error: "PIN-i i pasaktë." });
      return;
    }
    res.json({ ok: true, hiddenChatIds: userRec.hiddenChatIds || [] });
  });

  app.post("/api/vault/toggle-chat", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (session.isDeveloper) {
      res.status(400).json({ error: "Nuk aplikohet." });
      return;
    }
    const st = getState();
    const userRec = st.users[session.username];
    if (!userRec) {
      res.status(404).json({ error: "Përdoruesi nuk u gjet." });
      return;
    }
    if (!userRec.vaultPinHash) {
      res.status(400).json({ error: "Vendos fillimisht një PIN te Profili ose Kasaforta." });
      return;
    }
    const rawChatId = String(req.body?.chatId || "");
    const chat = st.chats.find((c) => c.id === rawChatId);
    if (!chat || !chat.participants.includes(session.username)) {
      res.status(404).json({ error: "Biseda nuk u gjet." });
      return;
    }
    const targetId = chat.parentChatId || chat.id;
    const current = new Set(userRec.hiddenChatIds || []);
    if (req.body?.hidden === true) {
      current.add(targetId);
    } else if (req.body?.hidden === false) {
      current.delete(targetId);
    } else if (current.has(targetId)) {
      current.delete(targetId);
    } else {
      current.add(targetId);
    }
    const nextList = Array.from(current);
    try {
      await updateUserVaultSettings(session.username, { hiddenChatIds: nextList });
      userRec.hiddenChatIds = nextList;
      res.json({ ok: true, hiddenChatIds: nextList, hidden: current.has(targetId) });
    } catch {
      res.status(500).json({ error: "Përditësimi i bisedave të fshehura dështoi." });
    }
  });

  app.post("/api/vault/biometric", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const userRec = st.users[session.username];
    if (!userRec) {
      res.status(404).json({ error: "Përdoruesi nuk u gjet." });
      return;
    }
    const credId = req.body?.credentialId ? String(req.body.credentialId).slice(0, 512) : null;
    try {
      await updateUserVaultSettings(session.username, { webauthnCredentialId: credId });
      userRec.webauthnCredentialId = credId;
      res.json({ ok: true, webauthnCredentialId: credId });
    } catch {
      res.status(500).json({ error: "Ruajtja e biometrisë dështoi." });
    }
  });

  // Persistent Group Voice Channels
  app.post(
    "/api/groups/:id/voice-channels",
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const session = req.authSession!;
      const st = getState();
      const rawChat = st.chats.find((c) => c.id === String(req.params.id || ""));
      if (!rawChat || !rawChat.isGroup) {
        res.status(404).json({ error: "Grupi nuk u gjet." });
        return;
      }
      const parent = getRootGroupChat(rawChat);
      if (!session.isDeveloper && !parent.participants.includes(session.username)) {
        res.status(403).json({ error: "Nuk je anëtar i grupit." });
        return;
      }
      if (!hasGroupPermission(parent, session.username, PERM_CAN_MANAGE_TOPICS, session.isDeveloper)) {
        res.status(403).json({ error: "Roli yt nuk ka leje për të hapur dhoma zëri." });
        return;
      }
      const name = String(req.body?.name || "").trim().slice(0, 50);
      if (name.length < 2) {
        res.status(400).json({ error: "Emri i dhomës së zërit duhet të ketë të paktën 2 shkronja." });
        return;
      }
      const vc: ServerVoiceChannel = {
        id: `vc_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
        chatId: parent.id,
        name,
        topicId: req.body?.topicId ? String(req.body.topicId).slice(0, 48) : null,
        createdBy: session.username,
        createdAt: Date.now(),
      };
      try {
        await insertVoiceChannelRecord(vc);
        st.voiceChannels.push(vc);
        for (const p of parent.participants) {
          sendToUserSockets(p, { type: "voice:channel_created", channel: vc });
        }
        sendToDeveloperSockets({ type: "voice:channel_created", channel: vc });
        res.json({ channel: vc });
      } catch {
        res.status(500).json({ error: "Krijimi i dhomës së zërit dështoi." });
      }
    }
  );

  // Feedback submission & developer inbox
  app.post("/api/feedback", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const rawCategory = String(req.body?.category || "Sugjerim");
    const category: ServerFeedback["category"] =
      rawCategory === "Problem" || rawCategory === "Përmirësim" ? rawCategory : "Sugjerim";
    const message = String(req.body?.message || "").trim().slice(0, 1500);
    if (message.length < 3) {
      res.status(400).json({ error: "Shkruaj të paktën 3 shkronja për feedback-un." });
      return;
    }

    const item: ServerFeedback = {
      id: `fb_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
      username: session.username,
      displayName: session.displayName,
      category,
      message,
      time: getTimeNow(),
      createdAt: Date.now(),
    };

    try {
      await insertFeedbackRecord(item);
      st.feedbacks.unshift(item);
      sendToDeveloperSockets({ type: "feedback:new", feedback: item });
      res.json({ ok: true, feedback: item });
    } catch {
      res.status(500).json({ error: "Ruajtja e feedback-ut dështoi." });
    }
  });

  app.get("/api/feedback", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (!req.authSession!.isDeveloper) {
      res.status(403).json({ error: "I paautorizuar." });
      return;
    }
    res.json({ feedbacks: getState().feedbacks || [] });
  });

  // Encrypted binary media upload -> deduplicated via SHA-256 and stored in PostgreSQL media_blobs
  app.post(
    "/api/media",
    requireAuth,
    express.raw({ type: "application/octet-stream", limit: "30mb" }),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const st = getState();
        const buf = req.body as Buffer;
        if (!Buffer.isBuffer(buf) || buf.length === 0) {
          res.status(400).json({ error: "Skedari mungon ose është bosh." });
          return;
        }
        const maxBytes = Math.max(1, st.settings.maxMediaSizeMb || 25) * 1024 * 1024;
        if (buf.length > maxBytes) {
          res.status(413).json({
            error: `Skedari kalon kufirin e lejuar prej ${st.settings.maxMediaSizeMb || 25} MB.`,
          });
          return;
        }
        const mimeType = String(req.headers["x-mime-type"] || req.query?.mimeType || "application/octet-stream").slice(0, 120);
        const rawId = `${Date.now().toString(36)}_${crypto.randomBytes(8).toString("hex")}`;
        const saved = await insertMediaBlobRecord(rawId, buf, Date.now(), mimeType);
        res.json({ mediaId: saved.id, deduplicated: saved.deduplicated });
      } catch (err) {
        console.error("Media upload error:", err);
        res.status(500).json({ error: "Ngarkimi i skedarit dështoi." });
      }
    }
  );

  app.get("/api/media/:id", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const id = String(req.params.id || "");
    if (!/^[a-zA-Z0-9_-]{6,64}$/.test(id)) {
      res.status(400).json({ error: "ID e pavlefshme." });
      return;
    }

    const session = req.authSession!;
    const st = getState();
    const mappedRef = viewOnceMediaMap.get(id);
    const queryChatId = String(req.query?.chatId || mappedRef?.chatId || "");
    const queryMessageId = String(req.query?.messageId || mappedRef?.messageId || "");
    let linkedViewOnce = false;

    if (queryChatId && queryMessageId) {
      const chat = st.chats.find((c) => c.id === queryChatId);
      const msg = chat?.messages.find((m) => m.id === queryMessageId);
      if (msg?.viewOnce) {
        linkedViewOnce = true;
        if (!session.isDeveloper) {
          if (!chat || !chat.participants.includes(session.username)) {
            res.status(403).json({ error: "Nuk ke qasje në këtë skedar." });
            return;
          }
          if (msg.senderUsername !== session.username && msg.viewOnceOpenedBy?.[session.username]) {
            res.status(410).json({ error: "Ky skedar 'Shiko vetëm një herë' tashmë është hapur." });
            return;
          }
        }
      }
    }

    try {
      const buf = await getMediaBlobRecord(id);
      if (!buf) {
        res.status(404).json({ error: "Skedari nuk u gjet." });
        return;
      }
      res.setHeader("Content-Type", "application/octet-stream");
      res.setHeader(
        "Cache-Control",
        linkedViewOnce ? "no-store, no-cache, private" : "private, max-age=31536000, immutable"
      );
      res.send(buf);
    } catch {
      res.status(500).json({ error: "Leximi i skedarit dështoi." });
    }
  });

  app.post("/api/messages/view-once-open", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (session.isDeveloper) {
      res.json({ ok: true });
      return;
    }
    const chatId = String(req.body?.chatId || "");
    const messageId = String(req.body?.messageId || "");
    if (!chatId || !messageId) {
      res.status(400).json({ error: "Parametra të mangët." });
      return;
    }
    const st = getState();
    const chat = st.chats.find((c) => c.id === chatId);
    if (!chat || !chat.participants.includes(session.username)) {
      res.status(403).json({ error: "Nuk ke qasje në këtë bisedë." });
      return;
    }
    const msg = chat.messages.find((m) => m.id === messageId);
    if (!msg || !msg.viewOnce || msg.deletedForEveryone) {
      res.status(404).json({ error: "Mesazhi nuk u gjet." });
      return;
    }
    if (msg.senderUsername !== session.username && !msg.viewOnceOpenedBy?.[session.username]) {
      msg.viewOnceOpenedBy = {
        ...(msg.viewOnceOpenedBy || {}),
        [session.username]: Date.now(),
      };
      try {
        await updateMessageRecord(msg);
      } catch (err) {
        console.error("Failed to persist view-once open state:", err);
      }
      const payload = {
        type: "message:view_once_opened",
        chatId: chat.id,
        messageId: msg.id,
        viewOnceOpenedBy: msg.viewOnceOpenedBy,
        openerUsername: session.username,
      };
      for (const p of chat.participants) {
        sendToUserSockets(p, payload);
      }
      sendToDeveloperSockets(payload);
    }
    res.json({ ok: true, viewOnceOpenedBy: msg.viewOnceOpenedBy || {} });
  });

  // Safe social video metadata & embed resolver (TikTok, Instagram, Facebook, YouTube, X)
  app.post("/api/social-video/resolve", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const rawUrl = String(req.body?.url || "").trim().slice(0, 1200);
    if (!rawUrl) {
      res.status(400).json({ error: "URL mungon." });
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: "Link i pavlefshëm." });
      return;
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      res.status(400).json({ error: "Lejohen vetëm linke HTTPS/HTTP." });
      return;
    }

    const host = parsed.hostname.toLowerCase();
    if (!isAllowedSocialHost(host)) {
      res.status(400).json({ error: "Ky domen nuk është platformë video e mbështetur." });
      return;
    }

    const detectPlatform = (h: string) => {
      if (h.includes("tiktok.com")) return "tiktok" as const;
      if (h.includes("instagram.com") || h.includes("ddinstagram.com")) return "instagram" as const;
      if (h.includes("facebook.com") || h.includes("fb.watch")) return "facebook" as const;
      if (h.includes("youtube.com") || h === "youtu.be") return "youtube" as const;
      if (h === "x.com" || h.includes("twitter.com")) return "x" as const;
      return "other" as const;
    };

    const platform = detectPlatform(host);
    let resolvedUrl = rawUrl;
    let title = "";
    let author = "";
    let thumbnailUrl = "";
    let embedUrl = "";

    const buildEmbed = (plat: ReturnType<typeof detectPlatform>, u: string): string => {
      try {
        const up = new URL(u);
        if (plat === "tiktok") {
          const m = up.pathname.match(/\/video\/(\d+)/);
          if (m?.[1]) return `https://www.tiktok.com/embed/v2/${m[1]}`;
        } else if (plat === "instagram") {
          const m = up.pathname.match(/\/(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/);
          if (m?.[2]) {
            return `https://www.instagram.com/${m[1] === "reels" ? "reel" : m[1]}/${m[2]}/embed`;
          }
        } else if (plat === "facebook") {
          return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
            u
          )}&show_text=false&width=360`;
        } else if (plat === "youtube") {
          let vid = "";
          if (up.hostname === "youtu.be") vid = up.pathname.slice(1).split("/")[0] || "";
          else if (up.pathname.startsWith("/shorts/")) vid = up.pathname.split("/")[2] || "";
          else vid = up.searchParams.get("v") || "";
          if (/^[A-Za-z0-9_-]{6,20}$/.test(vid)) return `https://www.youtube.com/embed/${vid}`;
        }
      } catch {
        // ignore
      }
      return "";
    };

    const decodeHtmlEntities = (s: string) =>
      s
        .replace(/&amp;/g, "&")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">");

    try {
      if (platform === "tiktok") {
        const oembedResp = await fetch(
          `https://www.tiktok.com/oembed?url=${encodeURIComponent(rawUrl)}`,
          { signal: AbortSignal.timeout(4000) }
        );
        if (oembedResp.ok) {
          const odata = (await oembedResp.json()) as {
            title?: string;
            author_name?: string;
            thumbnail_url?: string;
            html?: string;
          };
          if (odata.title) title = String(odata.title).slice(0, 220);
          if (odata.author_name) author = String(odata.author_name).slice(0, 80);
          if (odata.thumbnail_url && /^https?:\/\//i.test(odata.thumbnail_url)) {
            thumbnailUrl = odata.thumbnail_url;
          }
          const videoIdMatch = odata.html?.match(/data-video-id="(\d+)"/);
          if (videoIdMatch?.[1]) {
            embedUrl = `https://www.tiktok.com/embed/v2/${videoIdMatch[1]}`;
          }
        }
      } else if (platform === "youtube") {
        const oembedResp = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(rawUrl)}&format=json`,
          { signal: AbortSignal.timeout(4000) }
        );
        if (oembedResp.ok) {
          const odata = (await oembedResp.json()) as {
            title?: string;
            author_name?: string;
            thumbnail_url?: string;
          };
          if (odata.title) title = String(odata.title).slice(0, 220);
          if (odata.author_name) author = String(odata.author_name).slice(0, 80);
          if (odata.thumbnail_url && /^https?:\/\//i.test(odata.thumbnail_url)) {
            thumbnailUrl = odata.thumbnail_url;
          }
        }
      }

      // Safe manual-redirect OpenGraph fetch re-validating every redirect hop against allowlist (anti-SSRF)
      if (!title || !thumbnailUrl || !embedUrl) {
        let currentFetchUrl = rawUrl;
        let finalPageResp: globalThis.Response | null = null;
        for (let hop = 0; hop < 4; hop++) {
          const hopUrl = new URL(currentFetchUrl);
          if (
            (hopUrl.protocol !== "https:" && hopUrl.protocol !== "http:") ||
            !isAllowedSocialHost(hopUrl.hostname.toLowerCase())
          ) {
            finalPageResp = null;
            break;
          }
          const resp = await fetch(hopUrl.toString(), {
            redirect: "manual",
            signal: AbortSignal.timeout(4000),
            headers: {
              "User-Agent":
                "Mozilla/5.0 (compatible; WhatsAppShqipPreview/1.0; +https://whatsapp.com)",
              Accept: "text/html,application/xhtml+xml",
            },
          });
          if (resp.status >= 300 && resp.status < 400) {
            const loc = resp.headers.get("location");
            if (!loc) break;
            const nextTarget = new URL(loc, hopUrl.toString());
            if (
              (nextTarget.protocol !== "https:" && nextTarget.protocol !== "http:") ||
              !isAllowedSocialHost(nextTarget.hostname.toLowerCase())
            ) {
              finalPageResp = null;
              break;
            }
            currentFetchUrl = nextTarget.toString();
            resolvedUrl = currentFetchUrl;
            continue;
          }
          finalPageResp = resp;
          resolvedUrl = hopUrl.toString();
          break;
        }

        if (finalPageResp) {
          const contentType = finalPageResp.headers.get("content-type") || "";
          if (finalPageResp.ok && contentType.includes("text/html")) {
            const html = (await finalPageResp.text()).slice(0, 120_000);
            const ogTitle =
              html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
              html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)?.[1];
            const ogImg =
              html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
              html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)?.[1];
            if (!title && ogTitle) title = decodeHtmlEntities(ogTitle).slice(0, 220);
            if (!thumbnailUrl && ogImg && /^https?:\/\//i.test(ogImg)) {
              const decodedImg = decodeHtmlEntities(ogImg);
              try {
                const imgUrl = new URL(decodedImg);
                if (!isPrivateOrLocalHostname(imgUrl.hostname)) {
                  thumbnailUrl = decodedImg;
                }
              } catch {
                // ignore invalid image url
              }
            }
          }
        }
      }
    } catch {
      // External platform blocked server metadata fetch; fallback still renders rich card & embed
    }

    if (!embedUrl) {
      embedUrl = buildEmbed(platform, resolvedUrl) || buildEmbed(platform, rawUrl);
    }

    res.json({
      video: {
        platform,
        originalUrl: rawUrl,
        resolvedUrl,
        ...(embedUrl ? { embedUrl } : {}),
        ...(title ? { title } : {}),
        ...(author ? { author } : {}),
        ...(thumbnailUrl ? { thumbnailUrl } : {}),
      },
    });
  });

  // Profile Avatar Upload / Remove
  app.post("/api/profile/avatar", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (session.isDeveloper) {
      res.status(400).json({ error: "Nuk aplikohet për @developer." });
      return;
    }
    const st = getState();
    const userRec = st.users[session.username];
    if (!userRec) {
      res.status(404).json({ error: "Përdoruesi nuk u gjet." });
      return;
    }
    const avatarUrl = String(req.body?.avatarUrl || "").trim();
    if (
      !/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(avatarUrl) ||
      avatarUrl.length > 750_000
    ) {
      res.status(400).json({ error: "Foto e pavlefshme ose shumë e madhe (maksimumi ~500 KB)." });
      return;
    }
    try {
      await updateUserProfileAvatar(session.username, avatarUrl);
      userRec.avatarUrl = avatarUrl;
      broadcastToAllRegularUsers({
        type: "directory:update",
        user: sanitizeUserForClient(userRec, false),
      });
      sendToDeveloperSockets({
        type: "directory:update",
        user: sanitizeUserForClient(userRec, true),
      });
      res.json({ ok: true, avatarUrl });
    } catch {
      res.status(500).json({ error: "Ruajtja e fotos së profilit dështoi." });
    }
  });

  app.delete("/api/profile/avatar", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (session.isDeveloper) {
      res.status(400).json({ error: "Nuk aplikohet për @developer." });
      return;
    }
    const st = getState();
    const userRec = st.users[session.username];
    if (!userRec) {
      res.status(404).json({ error: "Përdoruesi nuk u gjet." });
      return;
    }
    try {
      await updateUserProfileAvatar(session.username, null);
      userRec.avatarUrl = null;
      broadcastToAllRegularUsers({
        type: "directory:update",
        user: sanitizeUserForClient(userRec, false),
      });
      sendToDeveloperSockets({
        type: "directory:update",
        user: sanitizeUserForClient(userRec, true),
      });
      res.json({ ok: true, avatarUrl: null });
    } catch {
      res.status(500).json({ error: "Heqja e fotos së profilit dështoi." });
    }
  });

  // User Chat Folders (Familje, Punë, Miq, Të rëndësishme)
  app.patch("/api/users/folders", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const userRec = st.users[session.username];
    if (!userRec || session.isDeveloper) {
      res.status(400).json({ error: "Nuk aplikohet." });
      return;
    }
    const rawFolders = req.body?.chatFolders;
    if (!rawFolders || typeof rawFolders !== "object") {
      res.status(400).json({ error: "Dosjet mungojnë." });
      return;
    }
    const allowedFolders = new Set(["familje", "pune", "miq", "rendesishme"]);
    const sanitized: Record<string, string> = {};
    for (const [chatId, folder] of Object.entries(rawFolders as Record<string, unknown>)) {
      const f = String(folder || "").trim().toLowerCase();
      if (chatId && allowedFolders.has(f)) {
        sanitized[chatId] = f;
      }
    }
    try {
      await updateUserPreferences(session.username, { chatFolders: sanitized });
      userRec.chatFolders = sanitized;
      res.json({ ok: true, chatFolders: sanitized });
    } catch {
      res.status(500).json({ error: "Ruajtja e dosjeve dështoi." });
    }
  });

  // User Preferences: Offline Auto-Reply & Profile Bio/Display Name
  app.patch("/api/users/preferences", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const userRec = st.users[session.username];
    if (!userRec || session.isDeveloper) {
      res.status(400).json({ error: "Nuk aplikohet." });
      return;
    }
    const patch: Parameters<typeof updateUserPreferences>[1] = {};
    const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
    if (req.body?.autoReplyEnabled !== undefined) {
      patch.autoReplyEnabled = Boolean(req.body.autoReplyEnabled);
    }
    if (req.body?.autoReplyMessage !== undefined) {
      const msg = String(req.body.autoReplyMessage || "").trim().slice(0, 240);
      if (msg) patch.autoReplyMessage = msg;
    }
    if (req.body?.bio !== undefined) {
      patch.bio = String(req.body.bio || "").trim().slice(0, 140) || "Përdorues WhatsApp E2EE";
    }
    if (req.body?.displayName !== undefined) {
      const dn = String(req.body.displayName || "").trim().slice(0, 60);
      if (dn.length < 2) {
        res.status(400).json({ error: "Emri duhet të ketë të paktën 2 shkronja." });
        return;
      }
      if (dn !== userRec.name) {
        const now = Date.now();
        if (userRec.displayNameChangedAt && now - userRec.displayNameChangedAt < THIRTY_DAYS_MS) {
          const remainingMs = THIRTY_DAYS_MS - (now - userRec.displayNameChangedAt);
          const daysLeft = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
          res.status(429).json({
            error: `Emrin mund ta ndryshosh vetëm 1 herë çdo 30 ditë. Kanë mbetur edhe ${daysLeft} ditë.`,
            nextAllowedAt: userRec.displayNameChangedAt + THIRTY_DAYS_MS,
            daysLeft,
          });
          return;
        }
        patch.name = dn;
        patch.initials = buildInitials(dn);
        patch.displayNameChangedAt = now;
      }
    }
    try {
      await updateUserPreferences(session.username, patch);
      Object.assign(userRec, patch);
      if (patch.name) {
        for (const sess of activeTokens.values()) {
          if (sess.username === session.username) {
            sess.displayName = patch.name;
          }
        }
      }
      broadcastToAllRegularUsers({
        type: "directory:update",
        user: sanitizeUserForClient(userRec, false),
      });
      res.json({
        ok: true,
        autoReplyEnabled: Boolean(userRec.autoReplyEnabled),
        autoReplyMessage: userRec.autoReplyMessage || "",
        bio: userRec.bio,
        displayName: userRec.name,
        initials: userRec.initials,
        displayNameChangedAt: userRec.displayNameChangedAt ?? null,
        nextDisplayNameChangeAt: userRec.displayNameChangedAt
          ? userRec.displayNameChangedAt + THIRTY_DAYS_MS
          : null,
      });
    } catch {
      res.status(500).json({ error: "Ruajtja e preferencave dështoi." });
    }
  });

  // App Lock Security (Face ID / Fingerprint / PIN on every app open)
  app.post("/api/security/app-lock", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (session.isDeveloper) {
      res.status(400).json({ error: "Nuk aplikohet për @developer." });
      return;
    }
    const st = getState();
    const userRec = st.users[session.username];
    if (!userRec) {
      res.status(404).json({ error: "Përdoruesi nuk u gjet." });
      return;
    }
    const enabled = Boolean(req.body?.enabled);
    const pin = String(req.body?.pin || "").trim();
    const rawMode = String(req.body?.mode || "both");
    const mode: "pin" | "biometric" | "both" =
      rawMode === "pin" || rawMode === "biometric" ? rawMode : "both";
    const onEveryOpen = req.body?.onEveryOpen !== false;
    const webauthnCredentialId =
      typeof req.body?.webauthnCredentialId === "string"
        ? req.body.webauthnCredentialId.slice(0, 512)
        : undefined;

    if (enabled && !userRec.appLockPinHash && !/^\d{4,8}$/.test(pin) && mode !== "biometric") {
      res.status(400).json({ error: "Vendos një PIN me 4 deri në 8 shifra." });
      return;
    }

    try {
      const nextPinHash = /^\d{4,8}$/.test(pin) ? hashSecret(pin) : userRec.appLockPinHash ?? null;
      await updateUserPreferences(session.username, {
        appLockEnabled: enabled,
        appLockPinHash: nextPinHash,
        appLockMode: mode,
        appLockOnEveryOpen: onEveryOpen,
        ...(webauthnCredentialId !== undefined ? { webauthnCredentialId } : {}),
      });
      userRec.appLockEnabled = enabled;
      userRec.appLockPinHash = nextPinHash;
      userRec.appLockMode = mode;
      userRec.appLockOnEveryOpen = onEveryOpen;
      if (webauthnCredentialId !== undefined) {
        userRec.webauthnCredentialId = webauthnCredentialId;
      }
      res.json({
        ok: true,
        appLockEnabled: enabled,
        appLockMode: mode,
        appLockOnEveryOpen: onEveryOpen,
        webauthnCredentialId: userRec.webauthnCredentialId || null,
      });
    } catch {
      res.status(500).json({ error: "Ruajtja e kyçjes së aplikacionit dështoi." });
    }
  });

  app.post("/api/security/verify-app-lock", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const userRec = st.users[session.username];
    if (!userRec || !userRec.appLockPinHash) {
      res.status(400).json({ error: "Kyçja me PIN nuk është konfiguruar." });
      return;
    }
    const pin = String(req.body?.pin || "").trim();
    if (!verifySecret(pin, userRec.appLockPinHash)) {
      res.status(401).json({ error: "PIN-i i pasaktë." });
      return;
    }
    res.json({ ok: true });
  });

  // Auto-translate text (Albanian <-> English & other languages with clean fallback)
  app.post("/api/translate", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const text = String(req.body?.text || "").trim().slice(0, 2000);
    const targetLangRaw = String(req.body?.targetLang || "sq").toLowerCase();
    const targetLang = ["sq", "en", "it", "de", "fr", "es", "tr"].includes(targetLangRaw)
      ? targetLangRaw
      : "sq";
    if (!text) {
      res.status(400).json({ error: "Teksti mungon." });
      return;
    }
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
        targetLang
      )}&dt=t&q=${encodeURIComponent(text)}`;
      const resp = await fetch(url, { signal: AbortSignal.timeout(4500) });
      if (resp.ok) {
        const data = (await resp.json()) as [Array<[string, string]>, unknown, string];
        const translated = Array.isArray(data?.[0])
          ? data[0].map((seg) => seg?.[0] || "").join("")
          : "";
        if (translated) {
          res.json({
            translatedText: translated,
            detectedLang: typeof data?.[2] === "string" ? data[2] : "auto",
            targetLang,
            engine: "cloud",
          });
          return;
        }
      }
    } catch {
      // Fallback handled cleanly
    }
    res.json({
      translatedText: text,
      detectedLang: "auto",
      targetLang,
      engine: "fallback",
    });
  });

  // Moderation Report Submission (Users -> Developer Moderation Queue)
  app.post("/api/reports", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (session.isDeveloper) {
      res.status(400).json({ error: "Nuk aplikohet." });
      return;
    }
    const st = getState();
    const targetUsername = normalizeUsername(req.body?.targetUsername);
    const chatId = req.body?.chatId ? String(req.body.chatId).slice(0, 120) : null;
    const messageId = req.body?.messageId ? String(req.body.messageId).slice(0, 120) : null;
    const reason = String(req.body?.reason || "Sjellje e papërshtatshme").trim().slice(0, 80);
    const details = String(req.body?.details || "").trim().slice(0, 800);

    if (!targetUsername && !chatId) {
      res.status(400).json({ error: "Përdoruesi ose biseda e raportuar mungon." });
      return;
    }
    const report: ServerReport = {
      id: `rep_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
      reporterUsername: session.username,
      targetUsername: targetUsername || "grup",
      chatId,
      messageId,
      reason,
      details,
      status: "pending",
      resolvedBy: null,
      resolutionNote: null,
      createdAt: Date.now(),
    };
    try {
      await insertReportRecord(report);
      st.reports.unshift(report);
      sendToDeveloperSockets({ type: "dev:report_new", report });
      res.json({ ok: true, report });
    } catch {
      res.status(500).json({ error: "Dërgimi i raportimit dështoi." });
    }
  });

  // Admin & permitted moderators: Add new members to an existing group (global directory search)
  app.post("/api/groups/:id/add-members", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const rawChat = st.chats.find((c) => c.id === String(req.params.id || ""));
    if (!rawChat || !rawChat.isGroup) {
      res.status(404).json({ error: "Grupi nuk u gjet." });
      return;
    }
    const parent = getRootGroupChat(rawChat);
    const isActiveMember = session.isDeveloper || parent.participants.includes(session.username);
    const isAdminOrAllowed =
      isActiveMember &&
      (session.isDeveloper ||
        parent.createdBy === session.username ||
        parent.memberRoles?.[session.username] === "admin" ||
        hasGroupPermission(parent, session.username, PERM_CAN_ADD_MEMBERS, false) ||
        hasGroupPermission(parent, session.username, PERM_CAN_MANAGE_ROLES, false));

    if (!isAdminOrAllowed) {
      res.status(403).json({
        error: "Vetëm administratori ose moderatorët me leje mund të shtojnë anëtarë të rinj në grup.",
      });
      return;
    }

    const rawMembers = Array.isArray(req.body?.members) ? (req.body.members as unknown[]) : [];
    const toAdd: string[] = [];
    for (const raw of rawMembers) {
      const uname = normalizeUsername(raw);
      if (!uname || uname === "@developer") continue;
      if (parent.participants.includes(uname)) continue;
      const u = st.users[uname];
      if (!u || u.isBanned) continue;
      if (!toAdd.includes(uname)) toAdd.push(uname);
    }

    if (toAdd.length === 0) {
      res.status(400).json({ error: "Zgjidh të paktën një përdorues të vlefshëm që nuk është ende në grup." });
      return;
    }

    try {
      const groupTree = st.chats.filter((c) => c.id === parent.id || c.parentChatId === parent.id);
      for (const c of groupTree) {
        c.pendingInviteUsers = (c.pendingInviteUsers || []).filter((u) => !toAdd.includes(u));
        c.participants = Array.from(new Set([...c.participants, ...toAdd])).sort();
        c.memberRoles = c.memberRoles || {};
        for (const uname of toAdd) {
          if (!c.memberRoles[uname]) c.memberRoles[uname] = "member";
        }
        c.statusText = `${c.participants.length} anëtarë`;
        if (!c.parentChatId) {
          c.username = `${c.participants.length} anëtarë · Grup E2EE`;
        }
        await upsertChatRecord(c);
      }

      const addedLabels = toAdd.map((u) => `${st.users[u]?.name || u} (${u})`).join(", ");
      const actorLabel = session.isDeveloper ? "Sistemi" : session.displayName;
      await emitGroupSystemNotice(parent, `${actorLabel} shtoi në grup: ${addedLabels}.`);

      const groupVoice = st.voiceChannels.filter((vc) => vc.chatId === parent.id);
      for (const newMember of toAdd) {
        for (const c of groupTree) {
          sendToUserSockets(newMember, {
            type: "chat:created",
            chat: formatChatForViewer(c, newMember, false),
          });
        }
        for (const vc of groupVoice) {
          sendToUserSockets(newMember, {
            type: "voice:channel_created",
            channel: vc,
          });
        }
        sendWebPushToUser(newMember, {
          title: `U shtove në grupin: ${parent.name}`,
          body: `${actorLabel} të shtoi në grupin "${parent.name}".`,
          chatId: parent.id,
          kind: "message",
          senderName: actorLabel,
          tag: `grp_${parent.id}`,
        });
      }

      for (const c of groupTree) {
        for (const p of c.participants) {
          sendToUserSockets(p, {
            type: "chat:updated",
            chat: formatChatForViewer(c, p, false),
          });
        }
        sendToDeveloperSockets({
          type: "chat:updated",
          chat: formatChatForViewer(c, "@developer", true),
        });
      }

      res.json({
        chat: formatChatForViewer(parent, session.username, session.isDeveloper),
        chats: groupTree.map((c) => formatChatForViewer(c, session.username, session.isDeveloper)),
        added: toAdd,
      });
    } catch {
      res.status(500).json({ error: "Shtimi i anëtarëve në grup dështoi." });
    }
  });

  // Admin & permitted moderators: Rename group after creation
  app.patch("/api/groups/:id", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const rawChat = st.chats.find((c) => c.id === String(req.params.id || ""));
    if (!rawChat || !rawChat.isGroup) {
      res.status(404).json({ error: "Grupi nuk u gjet." });
      return;
    }
    const parent = getRootGroupChat(rawChat);
    const isActiveMember = session.isDeveloper || parent.participants.includes(session.username);
    const isAllowed =
      isActiveMember &&
      (session.isDeveloper ||
        parent.createdBy === session.username ||
        parent.memberRoles?.[session.username] === "admin" ||
        hasGroupPermission(parent, session.username, PERM_CAN_MANAGE_ROLES, false));
    if (!isAllowed) {
      res.status(403).json({
        error: "Vetëm administratori ose moderatori me leje mund ta ndryshojë emrin e grupit.",
      });
      return;
    }
    const newName = String(req.body?.name || "").trim().slice(0, 60);
    if (newName.length < 2) {
      res.status(400).json({ error: "Emri i grupit duhet të ketë të paktën 2 shkronja." });
      return;
    }
    if (newName === parent.name) {
      res.json({
        chat: formatChatForViewer(parent, session.username, session.isDeveloper),
        chats: [formatChatForViewer(parent, session.username, session.isDeveloper)],
      });
      return;
    }

    try {
      const oldName = parent.name;
      parent.name = newName;
      parent.initials = buildInitials(newName);
      const groupTree = st.chats.filter((c) => c.id === parent.id || c.parentChatId === parent.id);
      for (const c of groupTree) {
        if (c.parentChatId) {
          c.username = `${newName} · #${c.name}`;
        }
        await upsertChatRecord(c);
      }

      const actorLabel = session.isDeveloper ? "Sistemi" : session.displayName;
      await emitGroupSystemNotice(
        parent,
        `${actorLabel} ndryshoi emrin e grupit nga "${oldName}" në "${newName}".`
      );

      for (const c of groupTree) {
        for (const p of [...c.participants, ...(c.pendingInviteUsers || [])]) {
          sendToUserSockets(p, {
            type: "chat:updated",
            chat: formatChatForViewer(c, p, false),
          });
        }
        sendToDeveloperSockets({
          type: "chat:updated",
          chat: formatChatForViewer(c, "@developer", true),
        });
      }

      res.json({
        chat: formatChatForViewer(parent, session.username, session.isDeveloper),
        chats: groupTree.map((c) => formatChatForViewer(c, session.username, session.isDeveloper)),
      });
    } catch {
      res.status(500).json({ error: "Ndryshimi i emrit të grupit dështoi." });
    }
  });

  // Scheduled Calls API (Create, List, Lookup by code, Delete)
  app.get("/api/calls/schedule", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const cutoff = Date.now() - 2 * 3600_000;
    const chatIdFilter = req.query.chatId ? String(req.query.chatId) : "";
    const visible = (st.scheduledCalls || []).filter((sc) => {
      if (sc.scheduledFor < cutoff) return false;
      if (chatIdFilter && sc.chatId !== chatIdFilter) return false;
      if (session.isDeveloper) return true;
      const chat = st.chats.find((c) => c.id === sc.chatId);
      return Boolean(chat && chat.participants.includes(session.username));
    });
    res.json({ calls: visible });
  });

  app.post("/api/calls/schedule", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const chatId = String(req.body?.chatId || "").trim();
    const title = String(req.body?.title || "Thirrje e planifikuar").trim().slice(0, 80);
    const callType = req.body?.callType === "audio" ? "audio" : "video";
    const scheduledFor = Number(req.body?.scheduledFor || 0);

    const chat = st.chats.find((c) => c.id === chatId);
    if (!chat || (!session.isDeveloper && !chat.participants.includes(session.username))) {
      res.status(403).json({ error: "Nuk ke akses në këtë bisedë." });
      return;
    }
    if (!Number.isFinite(scheduledFor) || scheduledFor < Date.now() - 60_000) {
      res.status(400).json({ error: "Zgjidh një datë dhe orë të vlefshme në të ardhmen." });
      return;
    }

    const nowTs = Date.now();
    const code = crypto.randomBytes(4).toString("hex").toUpperCase();
    const record: ServerScheduledCall = {
      id: `sc_${nowTs}_${crypto.randomBytes(3).toString("hex")}`,
      code,
      chatId: chat.id,
      title: title || "Thirrje e planifikuar",
      callType,
      scheduledFor,
      createdBy: session.username,
      createdAt: nowTs,
    };

    try {
      await insertScheduledCallRecord(record);
      st.scheduledCalls.push(record);
      const payload = { type: "call:scheduled", call: record };
      for (const p of chat.participants) {
        sendToUserSockets(p, payload);
      }
      sendToDeveloperSockets(payload);
      res.json({
        call: record,
        shareUrl: `${getPublicOrigin()}/?scheduledCall=${code}`,
      });
    } catch {
      res.status(500).json({ error: "Planifikimi i thirrjes dështoi." });
    }
  });

  app.get("/api/calls/schedule/:code", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const code = String(req.params.code || "").trim().toUpperCase();
    const sc = (st.scheduledCalls || []).find((item) => item.code.toUpperCase() === code);
    if (!sc) {
      res.status(404).json({ error: "Linku i thirrjes së planifikuar nuk u gjet." });
      return;
    }
    const chat = st.chats.find((c) => c.id === sc.chatId);
    if (!chat || (!session.isDeveloper && !chat.participants.includes(session.username))) {
      res.status(403).json({ error: "Kjo thirrje e planifikuar është vetëm për pjesëmarrësit e bisedës." });
      return;
    }
    res.json({
      call: sc,
      chat: formatChatForViewer(chat, session.username, session.isDeveloper),
    });
  });

  app.delete("/api/calls/schedule/:id", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const id = String(req.params.id || "");
    const idx = (st.scheduledCalls || []).findIndex((c) => c.id === id);
    if (idx < 0) {
      res.status(404).json({ error: "Thirrja e planifikuar nuk u gjet." });
      return;
    }
    const target = st.scheduledCalls[idx];
    const chat = st.chats.find((c) => c.id === target.chatId);
    const isAdmin =
      chat && (chat.createdBy === session.username || chat.memberRoles?.[session.username] === "admin");
    if (!session.isDeveloper && target.createdBy !== session.username && !isAdmin) {
      res.status(403).json({ error: "Nuk ke leje ta fshish këtë thirrje të planifikuar." });
      return;
    }
    try {
      await deleteScheduledCallRecord(id);
      st.scheduledCalls.splice(idx, 1);
      const payload = { type: "call:schedule_deleted", id, chatId: target.chatId };
      if (chat) {
        for (const p of chat.participants) sendToUserSockets(p, payload);
      }
      sendToDeveloperSockets(payload);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Anulimi i thirrjes dështoi." });
    }
  });

  // QR Code & Invite Link Creation + Redemption (User / Group / Call)
  app.post("/api/invites/create", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const kind =
      req.body?.kind === "group" ? "group" : req.body?.kind === "call" ? "call" : "user";
    const targetId = String(req.body?.targetId || session.username).trim();
    const callType = req.body?.callType === "video" ? "video" : "audio";

    if (kind === "group") {
      const grp = st.chats.find((c) => c.id === targetId && c.isGroup && !c.parentChatId);
      if (!grp || (!session.isDeveloper && !grp.participants.includes(session.username))) {
        res.status(403).json({ error: "Nuk ke leje për këtë grup." });
        return;
      }
    }

    const code = crypto.randomBytes(5).toString("hex").toUpperCase();
    const now = Date.now();
    inviteCodesMap.set(code, {
      code,
      kind,
      targetId: kind === "user" ? session.username : targetId,
      createdBy: session.username,
      callType: kind === "call" ? callType : undefined,
      createdAt: now,
      expiresAt: now + 7 * 24 * 3600_000,
    });
    const shareUrl = `${getPublicOrigin()}/?invite=${code}`;
    res.json({ code, kind, targetId, shareUrl });
  });

  app.post("/api/invites/redeem", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (session.isDeveloper) {
      res.status(400).json({ error: "Nuk aplikohet për @developer." });
      return;
    }
    const rawCode = String(req.body?.code || "").trim().toUpperCase();
    const cleanCode = rawCode.includes("INVITE=")
      ? rawCode.split("INVITE=").pop()?.split("&")[0] || rawCode
      : rawCode;
    const inv = inviteCodesMap.get(cleanCode);
    if (!inv || inv.expiresAt < Date.now()) {
      res.status(404).json({ error: "Kodi ose linku i ftesës është i pavlefshëm ose i skaduar." });
      return;
    }

    const st = getState();
    if (inv.kind === "user") {
      const targetUser = st.users[inv.targetId];
      if (!targetUser || inv.targetId === session.username) {
        res.status(400).json({ error: "Ftesa nuk mund të përdoret për veten." });
        return;
      }
      const dmId = buildCanonicalDmId(session.username, inv.targetId);
      let chat = st.chats.find((c) => c.id === dmId);
      const nowStr = getTimeNow();
      const nowTs = Date.now();
      if (!chat) {
        chat = {
          id: dmId,
          name: `${session.displayName} ↔ ${targetUser.name}`,
          username: `${session.username} • ${targetUser.username}`,
          participants: [session.username, inv.targetId].sort(),
          initials: targetUser.initials,
          color: targetUser.color,
          isGroup: false,
          requestStatus: "accepted",
          requestedBy: inv.createdBy,
          requestedTo: session.username,
          disappearMode: "never",
          hiddenForUsers: {},
          clearedAtByUser: {},
          isSystemChat: false,
          statusText: "në linjë",
          unreadBy: {},
          lastTime: nowStr,
          lastActivityAt: nowTs,
          messages: [],
        };
        await upsertChatRecord(chat);
        st.chats.unshift(chat);
        sendToUserSockets(inv.targetId, {
          type: "chat:created",
          chat: formatChatForViewer(chat, inv.targetId, false),
        });
      } else {
        chat.requestStatus = "accepted";
        if (chat.hiddenForUsers) {
          delete chat.hiddenForUsers[session.username];
          delete chat.hiddenForUsers[inv.targetId];
        }
        await upsertChatRecord(chat);
      }
      res.json({
        kind: "user",
        chat: formatChatForViewer(chat, session.username, false),
      });
      return;
    }

    if (inv.kind === "group") {
      const parent = st.chats.find((c) => c.id === inv.targetId && c.isGroup && !c.parentChatId);
      if (!parent) {
        res.status(404).json({ error: "Grupi nuk ekziston më." });
        return;
      }
      const groupTree = st.chats.filter((c) => c.id === parent.id || c.parentChatId === parent.id);
      if (!parent.participants.includes(session.username)) {
        for (const c of groupTree) {
          c.pendingInviteUsers = (c.pendingInviteUsers || []).filter((u) => u !== session.username);
          c.participants = [...c.participants, session.username].sort();
          c.memberRoles = c.memberRoles || {};
          c.memberRoles[session.username] = "member";
          c.statusText = `${c.participants.length} anëtarë`;
          if (!c.parentChatId) c.username = `${c.participants.length} anëtarë · Grup E2EE`;
          await upsertChatRecord(c);
          for (const p of c.participants) {
            sendToUserSockets(p, {
              type: "chat:updated",
              chat: formatChatForViewer(c, p, false),
            });
          }
        }
        await emitGroupSystemNotice(parent, `${session.displayName} (${session.username}) u bashkua me kod QR.`);
      }
      res.json({
        kind: "group",
        chat: formatChatForViewer(parent, session.username, false),
      });
      return;
    }

    // Call invite
    const call = activeCalls.get(inv.targetId);
    if (!call) {
      res.status(404).json({ error: "Thirrja e lidhur me këtë kod ka përfunduar." });
      return;
    }
    const chat = st.chats.find((c) => c.id === call.chatId);
    if (chat && !chat.participants.includes(session.username)) {
      chat.participants = [...chat.participants, session.username].sort();
      await upsertChatRecord(chat);
      for (const p of chat.participants) {
        sendToUserSockets(p, { type: "chat:updated", chat: formatChatForViewer(chat, p, false) });
      }
    }
    res.json({
      kind: "call",
      call: {
        ...call,
        isGroup: Boolean(chat?.isGroup),
        chatName: chat?.name || call.fromName,
      },
    });
  });

  // Group Call Invite Links
  app.post("/api/calls/invite-link", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const chatId = String(req.body?.chatId || "");
    const callId = String(req.body?.callId || "");
    const callType = req.body?.callType === "video" ? "video" : "audio";
    const st = getState();
    const chat = st.chats.find((c) => c.id === chatId);
    if (!chat || (!session.isDeveloper && !chat.participants.includes(session.username))) {
      res.status(403).json({ error: "Nuk ke akses në këtë bisedë." });
      return;
    }
    const existingCall = activeCalls.get(callId);
    const code = existingCall?.inviteCode || crypto.randomBytes(4).toString("hex").toUpperCase();
    if (existingCall && !existingCall.inviteCode) {
      existingCall.inviteCode = code;
    }
    inviteCodesMap.set(code, {
      code,
      kind: "call",
      targetId: callId,
      createdBy: session.username,
      callType,
      createdAt: Date.now(),
      expiresAt: Date.now() + 2 * 3600_000,
    });
    res.json({
      code,
      url: `${getPublicOrigin()}/?callInvite=${code}`,
    });
  });

  app.get("/api/calls/join/:code", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const code = String(req.params.code || "").trim().toUpperCase();
    const inv = inviteCodesMap.get(code);
    if (!inv || inv.kind !== "call" || inv.expiresAt < Date.now()) {
      res.status(404).json({ error: "Linku i ftesës së thirrjes nuk është aktiv." });
      return;
    }
    const call = activeCalls.get(inv.targetId);
    if (!call) {
      res.status(404).json({ error: "Thirrja ka përfunduar." });
      return;
    }
    const st = getState();
    const maxAllowed = Math.max(2, st.settings.maxGroupCallParticipants || 20);
    if (call.joinedParticipants.length >= maxAllowed) {
      res.status(403).json({ error: `Thirrja ka arritur kufirin maksimal prej ${maxAllowed} pjesëmarrësish.` });
      return;
    }
    const chat = st.chats.find((c) => c.id === call.chatId);
    if (chat && !chat.participants.includes(session.username) && !session.isDeveloper) {
      chat.participants = [...chat.participants, session.username].sort();
      await upsertChatRecord(chat);
      for (const p of chat.participants) {
        sendToUserSockets(p, { type: "chat:updated", chat: formatChatForViewer(chat, p, false) });
      }
    }
    res.json({
      call: {
        ...call,
        isGroup: Boolean(chat?.isGroup),
        chatName: chat?.name || call.fromName,
      },
    });
  });

  // Polls Voting (Chat Message & Story Polls)
  app.post("/api/polls/vote", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (session.isDeveloper) {
      res.status(403).json({ error: "I paautorizuar." });
      return;
    }
    const st = getState();
    const optionId = String(req.body?.optionId || "");
    const chatId = req.body?.chatId ? String(req.body.chatId) : "";
    const messageId = req.body?.messageId ? String(req.body.messageId) : "";
    const storyId = req.body?.storyId ? String(req.body.storyId) : "";

    if (!optionId) {
      res.status(400).json({ error: "Opsioni mungon." });
      return;
    }

    if (storyId) {
      const story = st.stories.find((s) => s.id === storyId);
      if (!story || !story.pollData) {
        res.status(404).json({ error: "Sondazhi i story-t nuk u gjet." });
        return;
      }
      const allowMulti = Boolean(story.pollData.allowMultiple);
      for (const opt of story.pollData.options) {
        if (opt.id === optionId) {
          if (opt.votes.includes(session.username)) {
            opt.votes = opt.votes.filter((u) => u !== session.username);
          } else {
            opt.votes = [...opt.votes, session.username];
          }
        } else if (!allowMulti) {
          opt.votes = opt.votes.filter((u) => u !== session.username);
        }
      }
      await updateStoryRecord(story).catch(() => {});
      const enriched = { ...story, avatarUrl: st.users[story.authorUsername]?.avatarUrl ?? null };
      broadcastToAllRegularUsers({ type: "story:updated", story: enriched });
      sendToDeveloperSockets({ type: "story:updated", story: enriched });
      res.json({ ok: true, story: enriched });
      return;
    }

    const chat = st.chats.find((c) => c.id === chatId);
    if (!chat || !chat.participants.includes(session.username)) {
      res.status(403).json({ error: "Nuk ke akses." });
      return;
    }
    const msg = chat.messages.find((m) => m.id === messageId);
    if (!msg || !msg.pollData || msg.deletedForEveryone) {
      res.status(404).json({ error: "Sondazhi nuk u gjet." });
      return;
    }
    const allowMulti = Boolean(msg.pollData.allowMultiple);
    for (const opt of msg.pollData.options) {
      if (opt.id === optionId) {
        if (opt.votes.includes(session.username)) {
          opt.votes = opt.votes.filter((u) => u !== session.username);
        } else {
          opt.votes = [...opt.votes, session.username];
        }
      } else if (!allowMulti) {
        opt.votes = opt.votes.filter((u) => u !== session.username);
      }
    }
    await updateMessageRecord(msg).catch(() => {});
    const payload = { type: "message:updated", chatId: chat.id, message: msg };
    for (const p of chat.participants) sendToUserSockets(p, payload);
    sendToDeveloperSockets(payload);
    res.json({ ok: true, message: msg });
  });

  // Rich 24h Stories (Text, Photo, Video, Music, Poll) + Comments
  app.post("/api/stories", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const text = String(req.body?.text || "").trim().slice(0, 320);
    const rawMediaType = String(req.body?.mediaType || "text");
    const mediaType: ServerStory["mediaType"] =
      rawMediaType === "photo" ||
      rawMediaType === "video" ||
      rawMediaType === "music" ||
      rawMediaType === "poll"
        ? rawMediaType
        : "text";
    const mediaUrl =
      typeof req.body?.mediaUrl === "string" && req.body.mediaUrl.length < 3_500_000
        ? req.body.mediaUrl
        : null;
    const musicTitle = req.body?.musicTitle ? String(req.body.musicTitle).slice(0, 100) : null;
    const musicArtist = req.body?.musicArtist ? String(req.body.musicArtist).slice(0, 80) : null;
    const bgColor = req.body?.bgColor ? String(req.body.bgColor).slice(0, 32) : null;
    const pollData =
      req.body?.pollData && typeof req.body.pollData === "object"
        ? (req.body.pollData as DbPollData)
        : null;

    if (!text && !mediaUrl && !pollData && !musicTitle) {
      res.status(400).json({ error: "Shto tekst, foto, video, muzikë ose sondazh." });
      return;
    }

    const nowTs = Date.now();
    const story: ServerStory = {
      id: `st_${nowTs}_${crypto.randomBytes(3).toString("hex")}`,
      authorUsername: session.username,
      author: `${session.displayName} (${session.username})`,
      text: text || (musicTitle ? `🎵 ${musicTitle}` : pollData?.question || "Story"),
      mediaType,
      mediaUrl,
      musicTitle,
      musicArtist,
      bgColor,
      pollData,
      comments: [],
      time: getTimeNow(),
      createdAt: nowTs,
    };
    try {
      await insertStoryRecord(story);
      st.stories.unshift(story);
      const enriched = {
        ...story,
        avatarUrl: st.users[session.username]?.avatarUrl ?? null,
      };
      if (!session.isDeveloper) {
        broadcastToAllRegularUsers({ type: "story:new", story: enriched });
      }
      sendToDeveloperSockets({ type: "story:new", story: enriched });
      res.json({ ok: true, story: enriched });
    } catch {
      res.status(500).json({ error: "Publikimi i story-t dështoi." });
    }
  });

  app.post("/api/stories/:id/comment", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    const st = getState();
    const story = st.stories.find((s) => s.id === String(req.params.id || ""));
    if (!story) {
      res.status(404).json({ error: "Story nuk u gjet ose ka skaduar." });
      return;
    }
    const text = String(req.body?.text || "").trim().slice(0, 400);
    if (!text) {
      res.status(400).json({ error: "Komenti është bosh." });
      return;
    }
    const comment: DbStoryComment = {
      id: `cmt_${Date.now()}_${crypto.randomBytes(2).toString("hex")}`,
      username: session.username,
      displayName: session.displayName,
      avatarUrl: st.users[session.username]?.avatarUrl ?? null,
      text,
      time: getTimeNow(),
      createdAt: Date.now(),
    };
    story.comments = [...(story.comments || []), comment];
    try {
      await updateStoryRecord(story);
      const enriched = {
        ...story,
        avatarUrl: st.users[story.authorUsername]?.avatarUrl ?? null,
      };
      broadcastToAllRegularUsers({ type: "story:updated", story: enriched });
      sendToDeveloperSockets({ type: "story:updated", story: enriched });
      res.json({ ok: true, comment, story: enriched });
    } catch {
      res.status(500).json({ error: "Ruajtja e komentit dështoi." });
    }
  });

  // ============================================================================
  // DEVELOPER-ONLY ADMIN CONSOLE API (/api/dev/*) - Strict RBAC + Audit Logging
  // ============================================================================
  app.get("/api/dev/overview", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses në panelin administrativ." });
      return;
    }
    const st = getState();
    const now = Date.now();
    const dayAgo = now - 24 * 3600_000;
    const allUsers = Object.values(st.users).filter((u) => u.username !== "@developer");
    const onlineSet = new Set(getOnlineUsernamesForViewer());
    const rootGroups = st.chats.filter((c) => c.isGroup && !c.parentChatId);
    const totalMessages = st.chats.reduce((acc, c) => acc + c.messages.length, 0);
    const validStoriesCount = st.stories.filter((s) => s.createdAt >= dayAgo).length;

    const [mediaStats, sessions] = await Promise.all([
      getMediaStorageStats().catch(() => ({ totalBlobs: 0, totalBytes: 0 })),
      listActiveAuthSessions().catch(() => []),
    ]);

    res.json({
      analytics: {
        totalUsers: allUsers.length,
        onlineUsers: onlineSet.size,
        bannedUsers: allUsers.filter((u) => u.isBanned).length,
        totalChats: st.chats.filter((c) => !c.parentChatId).length,
        totalGroups: rootGroups.length,
        totalVoiceChannels: st.voiceChannels.length,
        totalMessages,
        activeCalls: activeCalls.size,
        stories24h: validStoriesCount,
        pendingReports: st.reports.filter((r) => r.status === "pending").length,
        mediaBlobsCount: mediaStats.totalBlobs,
        mediaTotalMb: Number((mediaStats.totalBytes / (1024 * 1024)).toFixed(2)),
      },
      users: allUsers.map((u) => sanitizeUserForClient(u, true)),
      groups: rootGroups.map((g) => ({
        id: g.id,
        name: g.name,
        createdBy: g.createdBy || "",
        participants: g.participants,
        pendingInviteUsers: g.pendingInviteUsers || [],
        messagesCount: g.messages.length,
        lastTime: g.lastTime,
        disappearMode: g.disappearMode || "never",
      })),
      voiceChannels: st.voiceChannels,
      sessions: sessions.map((s) => ({
        tokenHash: s.token,
        username: s.username,
        displayName: s.displayName,
        deviceId: s.deviceId,
        isDeveloper: s.isDeveloper,
        expiresAt: s.expiresAt,
        createdAt: s.createdAt,
      })),
      reports: st.reports,
      feedbacks: st.feedbacks,
      auditLogs: st.auditLogs,
      settings: st.settings,
      globalAnnouncement: st.globalAnnouncement,
      activeCalls: getActiveCallsSnapshotForDev(),
    });
  });

  app.get("/api/dev/calls/active", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (!req.authSession!.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    res.json({ calls: getActiveCallsSnapshotForDev() });
  });

  app.delete("/api/dev/users/:username", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const targetUsername = normalizeUsername(req.params.username);
    if (!targetUsername || targetUsername === "@developer") {
      res.status(400).json({ error: "Përdorues i pavlefshëm." });
      return;
    }
    const st = getState();
    if (!st.users[targetUsername]) {
      res.status(404).json({ error: "Përdoruesi nuk u gjet." });
      return;
    }
    try {
      const activeSet = socketsByUser.get(targetUsername);
      if (activeSet) {
        for (const targetWs of [...activeSet]) {
          sendJson(targetWs, { type: "account:banned", reason: "Llogaria u fshi nga administratori." });
          try {
            targetWs.close();
          } catch {
            // ignore
          }
        }
        socketsByUser.delete(targetUsername);
      }
      for (const [tok, sess] of activeTokens.entries()) {
        if (sess.username === targetUsername) activeTokens.delete(tok);
      }
      await deleteUserCompletely(targetUsername);
      delete st.users[targetUsername];
      delete st.deviceRegistry[targetUsername];
      delete st.pushSubscriptions[targetUsername];
      delete st.nativePushTokens[targetUsername];

      for (const chat of st.chats) {
        if (chat.isGroup && chat.participants.includes(targetUsername)) {
          chat.participants = chat.participants.filter((p) => p !== targetUsername);
          await upsertChatRecord(chat).catch(() => {});
        }
      }
      broadcastToAllRegularUsers({ type: "directory:removed", username: targetUsername });
      sendToDeveloperSockets({ type: "directory:removed", username: targetUsername });
      await recordDevAudit(session.username, "DELETE_USER", targetUsername, "Përdoruesi u fshi plotësisht.");
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Fshirja e përdoruesit dështoi." });
    }
  });

  app.patch("/api/dev/reports/:id", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const st = getState();
    const report = st.reports.find((r) => r.id === String(req.params.id || ""));
    if (!report) {
      res.status(404).json({ error: "Raportimi nuk u gjet." });
      return;
    }
    const status = req.body?.status === "dismissed" ? "dismissed" : "resolved";
    const note = String(req.body?.resolutionNote || "").trim().slice(0, 300);
    try {
      await updateReportStatusRecord(report.id, status, session.username, note);
      report.status = status;
      report.resolvedBy = session.username;
      report.resolutionNote = note;
      await recordDevAudit(session.username, "RESOLVE_REPORT", report.targetUsername, `${status}: ${note || report.reason}`);
      res.json({ ok: true, report });
    } catch {
      res.status(500).json({ error: "Përditësimi i raportimit dështoi." });
    }
  });

  app.delete("/api/dev/groups/:id", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const st = getState();
    const parent = st.chats.find((c) => c.id === String(req.params.id || "") && c.isGroup && !c.parentChatId);
    if (!parent) {
      res.status(404).json({ error: "Grupi nuk u gjet." });
      return;
    }
    try {
      const groupTree = st.chats.filter((c) => c.id === parent.id || c.parentChatId === parent.id);
      const removedIds = groupTree.map((c) => c.id);
      for (const vc of st.voiceChannels.filter((v) => v.chatId === parent.id)) {
        voiceParticipantsByChannel.delete(vc.id);
        await deleteVoiceChannelRecord(vc.id).catch(() => {});
      }
      st.voiceChannels = st.voiceChannels.filter((v) => v.chatId !== parent.id);
      for (const c of groupTree) {
        await deleteChatRecord(c.id);
      }
      st.chats = st.chats.filter((c) => !removedIds.includes(c.id));
      for (const p of [...parent.participants, ...(parent.pendingInviteUsers || [])]) {
        sendToUserSockets(p, { type: "chat:deleted", chatId: parent.id, removedIds });
      }
      sendToDeveloperSockets({ type: "chat:deleted", chatId: parent.id, removedIds });
      await recordDevAudit(session.username, "DELETE_GROUP", parent.name, `Fshiu grupin ${parent.id}`);
      res.json({ ok: true, removedIds });
    } catch {
      res.status(500).json({ error: "Fshirja e grupit dështoi." });
    }
  });

  app.delete("/api/dev/voice-channels/:id", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const st = getState();
    const vcId = String(req.params.id || "");
    const vc = st.voiceChannels.find((v) => v.id === vcId);
    if (!vc) {
      res.status(404).json({ error: "Dhoma e zërit nuk u gjet." });
      return;
    }
    try {
      await deleteVoiceChannelRecord(vcId);
      voiceParticipantsByChannel.delete(vcId);
      st.voiceChannels = st.voiceChannels.filter((v) => v.id !== vcId);
      await recordDevAudit(session.username, "DELETE_VOICE_CHANNEL", vc.name, `Fshiu dhomën ${vcId}`);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Fshirja e dhomës së zërit dështoi." });
    }
  });

  app.post("/api/dev/announcements", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const st = getState();
    const clear = Boolean(req.body?.clear);
    if (clear) {
      await updateAppConfigMeta({ globalAnnouncement: null });
      st.globalAnnouncement = null;
      broadcastToAllRegularUsers({ type: "system:announcement", announcement: null });
      sendToDeveloperSockets({ type: "system:announcement", announcement: null });
      await recordDevAudit(session.username, "CLEAR_ANNOUNCEMENT", "global", "Pastroi njoftimin global");
      res.json({ ok: true, announcement: null });
      return;
    }
    const title = String(req.body?.title || "Njoftim i Sistemit").trim().slice(0, 80);
    const message = String(req.body?.message || "").trim().slice(0, 400);
    const severity =
      req.body?.severity === "warning" || req.body?.severity === "critical"
        ? req.body.severity
        : "info";
    if (message.length < 2) {
      res.status(400).json({ error: "Shkruaj mesazhin e njoftimit." });
      return;
    }
    const announcement: DbGlobalAnnouncement = {
      id: `ann_${Date.now()}`,
      title,
      message,
      severity,
      createdAt: Date.now(),
      createdBy: session.username,
    };
    try {
      await updateAppConfigMeta({ globalAnnouncement: announcement });
      st.globalAnnouncement = announcement;
      broadcastToAllRegularUsers({ type: "system:announcement", announcement });
      sendToDeveloperSockets({ type: "system:announcement", announcement });
      for (const uname of Object.keys(st.users)) {
        if (uname !== "@developer" && !st.users[uname].isBanned) {
          sendWebPushToUser(uname, { title, body: message, kind: "message", tag: "global_ann" });
        }
      }
      await recordDevAudit(session.username, "GLOBAL_ANNOUNCEMENT", title, message);
      res.json({ ok: true, announcement });
    } catch {
      res.status(500).json({ error: "Publikimi i njoftimit global dështoi." });
    }
  });

  app.delete("/api/dev/sessions/:tokenHash", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const tokenHash = decodeURIComponent(String(req.params.tokenHash || ""));
    if (!tokenHash) {
      res.status(400).json({ error: "Tokeni mungon." });
      return;
    }
    try {
      const revoked = activeTokens.get(tokenHash);
      activeTokens.delete(tokenHash);
      await deleteAuthSessionByHash(tokenHash);
      if (revoked && !revoked.isDeveloper) {
        const set = socketsByUser.get(revoked.username);
        if (set) {
          for (const targetWs of [...set]) {
            sendJson(targetWs, { type: "auth:error", error: "Sesioni u revokua nga administratori." });
            try {
              targetWs.close();
            } catch {
              // ignore
            }
          }
          socketsByUser.delete(revoked.username);
        }
      }
      await recordDevAudit(
        session.username,
        "REVOKE_SESSION",
        revoked?.username || "pajisje",
        `Revokoi sesionin (${tokenHash.slice(0, 14)}...)`
      );
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Revokimi i sesionit dështoi." });
    }
  });

  app.post("/api/dev/media/cleanup", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const st = getState();
    const retentionDays = Number(req.body?.retentionDays || st.settings.mediaRetentionDays || 30);
    try {
      const result = await cleanupMediaBlobs(retentionDays, []);
      const stats = await getMediaStorageStats();
      await recordDevAudit(
        session.username,
        "MEDIA_CLEANUP",
        `${retentionDays} ditë`,
        `Fshiu ${result.deletedCount} skedarë (${(result.freedBytes / (1024 * 1024)).toFixed(2)} MB)`
      );
      res.json({ ok: true, ...result, stats });
    } catch {
      res.status(500).json({ error: "Pastrimi i mediave dështoi." });
    }
  });

  app.patch("/api/dev/settings", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const st = getState();
    const nextSettings: DbAppSettings = {
      maintenanceMode:
        req.body?.maintenanceMode !== undefined
          ? Boolean(req.body.maintenanceMode)
          : st.settings.maintenanceMode,
      allowNewRegistrations:
        req.body?.allowNewRegistrations !== undefined
          ? Boolean(req.body.allowNewRegistrations)
          : st.settings.allowNewRegistrations,
      maxMediaSizeMb: Math.max(
        2,
        Math.min(100, Number(req.body?.maxMediaSizeMb ?? st.settings.maxMediaSizeMb) || 25)
      ),
      mediaRetentionDays: Math.max(
        1,
        Math.min(365, Number(req.body?.mediaRetentionDays ?? st.settings.mediaRetentionDays) || 30)
      ),
      maxGroupCallParticipants: Math.max(
        2,
        Math.min(20, Number(req.body?.maxGroupCallParticipants ?? st.settings.maxGroupCallParticipants) || 20)
      ),
    };
    try {
      await updateAppConfigMeta({ settings: nextSettings });
      st.settings = nextSettings;
      broadcastToAllRegularUsers({ type: "system:settings", settings: nextSettings });
      sendToDeveloperSockets({ type: "system:settings", settings: nextSettings });
      await recordDevAudit(
        session.username,
        "UPDATE_SETTINGS",
        "app_config",
        JSON.stringify(nextSettings)
      );
      res.json({ ok: true, settings: nextSettings });
    } catch {
      res.status(500).json({ error: "Ruajtja e konfigurimeve dështoi." });
    }
  });

  app.get("/api/dev/rtc/status", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const st = getState();
    const cfg = getEffectiveRtcConfig(st);
    const built = await buildIceServersForUser(session.username);
    res.json({
      hasCloudflareTurn: Boolean(cfg.cfTurnKeyId && cfg.cfTurnApiToken),
      cfSource: cfg.cfSource,
      cfTurnKeyIdMasked: cfg.cfTurnKeyId
        ? `${cfg.cfTurnKeyId.slice(0, 6)}...${cfg.cfTurnKeyId.slice(-4)}`
        : "",
      turnUrls: cfg.turnUrls,
      sfuUrl: cfg.sfuUrl,
      hasTurnSecret: Boolean(cfg.turnSecret),
      turnSecretSource: cfg.turnSecretSource,
      turnSecretMasked: cfg.turnSecret
        ? `${cfg.turnSecret.slice(0, 8)}...${cfg.turnSecret.slice(-6)}`
        : "",
      ephemeralTurn: built.ephemeralTurn,
      hasRelayServer: built.hasRelayServer,
      iceServersCount: built.iceServers.length,
      cfLiveError: built.cfLiveError,
    });
  });

  app.post("/api/dev/rtc/generate-turn-secret", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const st = getState();
    const freshSecret = crypto.randomBytes(32).toString("hex");
    const nextRtc: ServerRtcSecretsConfig = {
      ...st.rtcConfig,
      turnSecret: freshSecret,
      updatedAt: Date.now(),
    };
    try {
      await saveRtcSecretsConfig(nextRtc, st.anchorKeyPair);
      st.rtcConfig = nextRtc;
      await recordDevAudit(
        session.username,
        "RTC_GENERATE_TURN_SECRET",
        "rtc_secrets",
        "Gjeneroi TURN_SECRET të ri 256-bit (HMAC-SHA1)"
      );
      res.json({
        ok: true,
        turnSecret: freshSecret,
        coturnSnippet: `use-auth-secret\nstatic-auth-secret=${freshSecret}\nrealm=turn.whatsappshqip.app\nlistening-port=3478\ntls-listening-port=443`,
      });
    } catch {
      res.status(500).json({ error: "Gjenerimi i TURN_SECRET dështoi." });
    }
  });

  app.post("/api/dev/rtc/cloudflare-provision", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const accountId = String(req.body?.accountId || "").trim();
    const apiToken = String(req.body?.apiToken || "").trim();
    const keyName = String(req.body?.keyName || "WhatsApp Shqip TURN").trim().slice(0, 64) || "WhatsApp Shqip TURN";

    if (!/^[a-f0-9]{16,64}$/i.test(accountId)) {
      res.status(400).json({ error: "Account ID i Cloudflare nuk është i vlefshëm (duhet ID heksadecimale)." });
      return;
    }
    if (apiToken.length < 16 || apiToken.length > 256) {
      res.status(400).json({ error: "API Token i Cloudflare mungon ose ka format të pasaktë." });
      return;
    }

    try {
      const cfCreateResp = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/calls/turn_keys`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ name: keyName }),
          signal: AbortSignal.timeout(8000),
        }
      );
      const cfData = (await cfCreateResp.json()) as {
        success?: boolean;
        errors?: Array<{ code?: number; message?: string }>;
        result?: { uid?: string; apiToken?: string; name?: string };
      };

      if (!cfCreateResp.ok || !cfData?.success || !cfData.result?.uid || !cfData.result?.apiToken) {
        const msg = cfData?.errors?.[0]?.message || "Autorizimi dështoi.";
        res.status(400).json({
          error: `Cloudflare refuzoi krijimin e çelësit TURN (${msg}). Kontrollo që API Token të ketë lejen "Realtime Admin" ose "Realtime Calls Write" për këtë llogari.`,
        });
        return;
      }

      const keyId = String(cfData.result.uid).trim();
      const keyToken = String(cfData.result.apiToken).trim();
      const st = getState();
      const nextRtc: ServerRtcSecretsConfig = {
        ...st.rtcConfig,
        cfTurnKeyId: keyId,
        cfTurnApiToken: keyToken,
        updatedAt: Date.now(),
      };
      await saveRtcSecretsConfig(nextRtc, st.anchorKeyPair);
      st.rtcConfig = nextRtc;
      cachedCfTurn = null;

      const verify = await buildIceServersForUser(session.username);
      await recordDevAudit(
        session.username,
        "RTC_CF_PROVISION",
        `${keyId.slice(0, 8)}...`,
        `Krijoi automatikisht çelësin Cloudflare TURN (${verify.iceServers.length} ICE servera)`
      );
      res.json({
        ok: true,
        keyIdMasked: `${keyId.slice(0, 6)}...${keyId.slice(-4)}`,
        ephemeralTurn: verify.ephemeralTurn,
        hasRelayServer: verify.hasRelayServer,
        iceServersCount: verify.iceServers.length,
      });
    } catch {
      res.status(502).json({ error: "Lidhja me Cloudflare API dështoi ose skadoi." });
    }
  });

  app.post("/api/dev/rtc/save-manual", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const st = getState();
    const cfTurnKeyId = req.body?.cfTurnKeyId !== undefined ? String(req.body.cfTurnKeyId).trim() : st.rtcConfig.cfTurnKeyId;
    const cfTurnApiToken =
      req.body?.cfTurnApiToken !== undefined && String(req.body.cfTurnApiToken).trim() !== ""
        ? String(req.body.cfTurnApiToken).trim()
        : st.rtcConfig.cfTurnApiToken;
    const turnUrls = req.body?.turnUrls !== undefined ? String(req.body.turnUrls).trim() : st.rtcConfig.turnUrls;
    const sfuUrl = req.body?.sfuUrl !== undefined ? String(req.body.sfuUrl).trim() : st.rtcConfig.sfuUrl;

    if (cfTurnKeyId && !/^[a-zA-Z0-9_-]{8,128}$/.test(cfTurnKeyId)) {
      res.status(400).json({ error: "Format i pasaktë për CLOUDFLARE_TURN_KEY_ID." });
      return;
    }
    if (sfuUrl && !/^wss?:\/\/|^https?:\/\//i.test(sfuUrl)) {
      res.status(400).json({ error: "SFU_URL duhet të fillojë me wss:// ose https://." });
      return;
    }

    const nextRtc: ServerRtcSecretsConfig = {
      ...st.rtcConfig,
      cfTurnKeyId,
      cfTurnApiToken,
      turnUrls,
      sfuUrl,
      updatedAt: Date.now(),
    };
    try {
      await saveRtcSecretsConfig(nextRtc, st.anchorKeyPair);
      st.rtcConfig = nextRtc;
      cachedCfTurn = null;
      const built = await buildIceServersForUser(session.username);
      await recordDevAudit(
        session.username,
        "RTC_UPDATE_CONFIG",
        "rtc_secrets",
        `Përditësoi konfigurimin WebRTC (Relay aktiv: ${built.hasRelayServer})`
      );
      res.json({
        ok: true,
        ephemeralTurn: built.ephemeralTurn,
        hasRelayServer: built.hasRelayServer,
        iceServersCount: built.iceServers.length,
        cfLiveError: built.cfLiveError,
      });
    } catch {
      res.status(500).json({ error: "Ruajtja e konfigurimit TURN dështoi." });
    }
  });

  app.post("/api/dev/rtc/test", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    cachedCfTurn = null;
    const t0 = Date.now();
    const built = await buildIceServersForUser(session.username);
    res.json({
      ok: true,
      latencyMs: Date.now() - t0,
      ephemeralTurn: built.ephemeralTurn,
      hasRelayServer: built.hasRelayServer,
      iceServersCount: built.iceServers.length,
      cfLiveError: built.cfLiveError,
    });
  });

  app.get("/api/dev/backup", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const st = getState();
    await recordDevAudit(session.username, "EXPORT_BACKUP", "database", "Eksportoi kopjen rezervë JSON");
    res.json({
      exportedAt: Date.now(),
      version: 2,
      settings: st.settings,
      globalAnnouncement: st.globalAnnouncement,
      users: Object.values(st.users),
      chats: st.chats,
      voiceChannels: st.voiceChannels,
      stickerPacks: st.stickerPacks,
      stories: st.stories,
      feedbacks: st.feedbacks,
      reports: st.reports,
    });
  });

  app.post("/api/dev/restore", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const session = req.authSession!;
    if (!session.isDeveloper) {
      res.status(403).json({ error: "Vetëm @developer ka akses." });
      return;
    }
    const st = getState();
    const backup = req.body;
    if (!backup || typeof backup !== "object") {
      res.status(400).json({ error: "Skedari i backup-it është i pavlefshëm." });
      return;
    }
    try {
      let restoredUsers = 0;
      let restoredChats = 0;
      if (backup.settings && typeof backup.settings === "object") {
        const nextS = { ...DEFAULT_APP_SETTINGS, ...backup.settings };
        await updateAppConfigMeta({ settings: nextS });
        st.settings = nextS;
      }
      if (Array.isArray(backup.users)) {
        for (const u of backup.users as ServerUserRecord[]) {
          if (!u?.username || !u?.publicKeyJwk) continue;
          await upsertUserRecord(u);
          st.users[u.username] = u;
          restoredUsers += 1;
        }
      }
      if (Array.isArray(backup.chats)) {
        for (const c of backup.chats as ServerChat[]) {
          if (!c?.id) continue;
          await upsertChatRecord(c);
          if (!st.chats.some((existing) => existing.id === c.id)) {
            st.chats.push({ ...c, messages: Array.isArray(c.messages) ? c.messages : [] });
          }
          for (const m of c.messages || []) {
            if (m?.id) await insertMessageRecord({ ...m, chatId: c.id });
          }
          restoredChats += 1;
        }
      }
      await recordDevAudit(
        session.username,
        "RESTORE_BACKUP",
        "database",
        `Riktheu ${restoredUsers} përdorues dhe ${restoredChats} biseda.`
      );
      res.json({ ok: true, restoredUsers, restoredChats });
    } catch {
      res.status(500).json({ error: "Rikthimi nga backup-i dështoi." });
    }
  });

  // Never serve SPA index.html for unknown /api/* endpoints
  app.use("/api", (_req: Request, res: Response) => {
    res.status(404).json({ error: "Endpoint-i nuk u gjet." });
  });

  const server = http.createServer(app);
  const hmrDisabled = process.env.DISABLE_HMR === "true";

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server, path: "/__vite_hmr" },
        ...(hmrDisabled ? { hmr: false } : {}),
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 * 1024 });
  server.on("upgrade", (request, socket, head) => {
    const pathname = (request.url || "").split("?")[0];
    if (pathname === "/ws") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    } else if (pathname !== "/__vite_hmr") {
      socket.destroy();
    }
  });

  wss.on("connection", (ws: WebSocket) => {
    let session: AuthSessionRecord | null = null;
    let signalRateWindowStart = Date.now();
    let signalRateCount = 0;
    let ringRateWindowStart = Date.now();
    let ringRateCount = 0;
    let mediaRateWindowStart = Date.now();
    let mediaRateCount = 0;

    const authTimeout = setTimeout(() => {
      if (!session && ws.readyState === WebSocket.OPEN) {
        sendJson(ws, { type: "auth:error", error: "Koha e autentifikimit skadoi." });
        ws.close(4001, "Auth timeout");
      }
    }, 15_000);

    ws.on("message", async (rawData) => {
      let evt: Record<string, unknown>;
      try {
        evt = JSON.parse(String(rawData)) as Record<string, unknown>;
      } catch {
        return;
      }

      try {
        await ensureStoreLoaded();
      } catch {
        sendJson(ws, { type: "auth:error", error: "Baza e të dhënave po lidhet..." });
        return;
      }
      const st = getState();

      if (evt.type === "auth") {
        const token = String(evt.token || "");
        const hashed = hashSessionToken(token);
        let found = activeTokens.get(hashed) || activeTokens.get(token);
        if (found && found.expiresAt && found.expiresAt <= Date.now()) {
          activeTokens.delete(hashed);
          activeTokens.delete(token);
          void deleteAuthSessionByToken(token).catch(() => {});
          found = undefined;
        }
        if (!found && token) {
          const fromDb = await findAuthSessionByToken(token).catch(() => null);
          if (fromDb) {
            activeTokens.set(fromDb.token, fromDb);
            found = fromDb;
          }
        }
        if (!found) {
          sendJson(ws, { type: "auth:error", error: "Sesioni është i pavlefshëm." });
          ws.close();
          return;
        }
        if (!found.isDeveloper && st.users[found.username]?.isBanned) {
          sendJson(ws, {
            type: "account:banned",
            reason: st.users[found.username].banReason || "",
          });
          ws.close();
          return;
        }
        clearTimeout(authTimeout);
        session = found;
        if (session.isDeveloper) {
          developerSockets.add(ws);
        } else {
          if (!socketsByUser.has(session.username)) {
            socketsByUser.set(session.username, new Set());
          }
          socketsByUser.get(session.username)!.add(ws);
          if (st.users[session.username]) {
            st.users[session.username].lastSeen = "në linjë";
            void updateUserLastSeen(session.username, "në linjë").catch(() => {});
          }
        }
        sendJson(ws, { type: "auth:ok", username: session.username });
        broadcastPresence();

        if (!session.isDeveloper) {
          const now = Date.now();
          for (const [cid, call] of activeCalls.entries()) {
            if (now - call.createdAt > 55000) {
              activeCalls.delete(cid);
              continue;
            }
            if (call.targets.includes(session.username)) {
              sendJson(ws, {
                type: "call:signal",
                chatId: call.chatId,
                action: "ring",
                callType: call.callType,
                callId: call.callId,
                fromUsername: call.fromUsername,
                fromName: call.fromName,
                fromInitials: call.fromInitials,
                fromColor: call.fromColor,
              });
            }
          }
          const queuedSignals = pendingCallSignalsByUser.get(session.username);
          if (queuedSignals && queuedSignals.length > 0) {
            pendingCallSignalsByUser.delete(session.username);
            for (const item of queuedSignals) {
              if (item.expiresAt > now) {
                sendJson(ws, item.payload);
              }
            }
          }
        }
        return;
      }

      if (!session) {
        sendJson(ws, { type: "auth:error", error: "Duhet autentifikim." });
        return;
      }

      if (!session.isDeveloper && st.users[session.username]?.isBanned) {
        sendJson(ws, {
          type: "account:banned",
          reason: st.users[session.username].banReason || "",
        });
        ws.close();
        return;
      }

      if (evt.type === "ping") {
        sendJson(ws, { type: "pong" });
        return;
      }

      if (evt.type === "message:send") {
        const chatId = String(evt.chatId || "");
        const chat = st.chats.find((c) => c.id === chatId);
        if (!chat) return;

        const isParticipant = chat.participants.includes(session.username);
        if (!isParticipant && !session.isDeveloper) return;

        if (!session.isDeveloper && !chat.isGroup && chat.requestStatus && chat.requestStatus !== "accepted") {
          const canSendIntro =
            chat.requestStatus === "pending" &&
            chat.requestedBy === session.username &&
            chat.messages.filter((m) => !m.isInternalDevNote).length === 0;
          if (!canSendIntro) {
            sendJson(ws, {
              type: "chat:error",
              chatId: chat.id,
              error: "Kërkesa për bisedë ende nuk është pranuar.",
            });
            return;
          }
        }

        const msgData = evt.message as (Partial<ServerMessage> & { viewOnceMediaId?: string }) | undefined;
        if (!msgData || !msgData.id) return;

        if (chat.messages.some((m) => m.id === msgData.id)) {
          sendJson(ws, { type: "message:ack", chatId: chat.id, messageId: msgData.id, status: "delivered" });
          return;
        }

        const isInternalDevNote = Boolean(session.isDeveloper && msgData.isInternalDevNote);
        const asSystemNotice = Boolean(session.isDeveloper && !isInternalDevNote);
        const isSilent = Boolean(msgData.silent);
        const msgType = (msgData.type as ServerMessage["type"]) || "text";
        const isViewOnce =
          Boolean(msgData.viewOnce) &&
          !isInternalDevNote &&
          (msgType === "photo" || msgType === "video" || msgType === "voice");

        const nowStr = getTimeNow();
        const nowTs = Date.now();
        const expiresAt = isInternalDevNote ? null : getDisappearExpiresAt(chat.disappearMode, nowTs);

        const otherParticipants = chat.participants.filter((p) => p !== session!.username);
        const anyRecipientOnline = otherParticipants.some((p) => Boolean(socketsByUser.get(p)?.size));

        const storedMsg: ServerMessage = {
          id: String(msgData.id),
          chatId: chat.id,
          senderUsername: asSystemNotice ? "@system" : session.username,
          senderName: asSystemNotice ? "Njoftim Sistemi" : session.displayName,
          senderType: asSystemNotice ? "system_note" : "user",
          type: msgType,
          time: nowStr,
          dateLabel: "Sot",
          createdAt: nowTs,
          expiresAt,
          status: anyRecipientOnline ? "delivered" : "sent",
          reactions: [],
          starredBy: {},
          pollData: msgType === "poll" && msgData.pollData ? msgData.pollData : null,
          silent: isSilent,
          viewOnce: isViewOnce,
          viewOnceOpenedBy: {},
          encrypted: msgData.encrypted,
          encryptedByRecipient: msgData.encryptedByRecipient,
          anchorEncrypted: msgData.anchorEncrypted,
          isInternalDevNote,
        };

        if (
          isViewOnce &&
          typeof msgData.viewOnceMediaId === "string" &&
          /^[a-zA-Z0-9_-]{6,64}$/.test(msgData.viewOnceMediaId)
        ) {
          viewOnceMediaMap.set(msgData.viewOnceMediaId, {
            chatId: chat.id,
            messageId: storedMsg.id,
          });
        }

        chat.messages.push(storedMsg);
        chat.lastTime = nowStr;
        chat.lastActivityAt = nowTs;

        if (!isInternalDevNote) {
          chat.hiddenForUsers = chat.hiddenForUsers || {};
          for (const p of otherParticipants) {
            delete chat.hiddenForUsers[p];
            chat.unreadBy[p] = (chat.unreadBy[p] || 0) + 1;
          }
        }

        try {
          await insertMessageRecord(storedMsg);
          await upsertChatRecord(chat);
        } catch (err) {
          console.error("Failed to persist message to PostgreSQL:", err);
        }

        if (!isInternalDevNote) {
          for (const p of chat.participants) {
            sendToUserSockets(p, {
              type: "message:new",
              chatId: chat.id,
              message: storedMsg,
            });
          }
          for (const recipient of otherParticipants) {
            if (recipient !== "@developer") {
              const recipientRecord = st.users[recipient];
              const isVaultHidden = isChatHiddenInVaultForUser(recipientRecord, chat);
              if (!isSilent) {
                const pushTitle = isVaultHidden
                  ? "WhatsApp Shqip"
                  : chat.isGroup
                  ? `${chat.name} · ${storedMsg.senderName}`
                  : storedMsg.senderName;
                const pushBody = isVaultHidden
                  ? "Mesazh i ri"
                  : buildPushMessageBody(storedMsg.type, isViewOnce);
                const pushChatId = isVaultHidden ? undefined : chat.id;
                const pushSenderName = isVaultHidden ? "WhatsApp Shqip" : storedMsg.senderName;
                const pushTag = isVaultHidden ? "vault_hidden" : `chat_${chat.id}`;
                sendWebPushToUser(recipient, {
                  title: pushTitle,
                  body: pushBody,
                  chatId: pushChatId,
                  kind: "message",
                  senderName: pushSenderName,
                  tag: pushTag,
                  silent: false,
                });
                sendNativeMessagePushToUser(recipient, {
                  type: "new_message",
                  title: pushTitle,
                  body: pushBody,
                  chatId: pushChatId,
                  senderName: pushSenderName,
                  tag: pushTag,
                  silent: false,
                  isGroup: Boolean(chat.isGroup),
                });
              } else if (isVaultHidden) {
                sendWebPushToUser(recipient, {
                  title: "WhatsApp Shqip",
                  body: "Mesazh i ri i heshtur",
                  kind: "message",
                  tag: "vault_hidden",
                  silent: true,
                });
                sendNativeMessagePushToUser(recipient, {
                  type: "new_message",
                  title: "WhatsApp Shqip",
                  body: "Mesazh i ri i heshtur",
                  tag: "vault_hidden",
                  silent: true,
                });
              }
            }
          }
        }

        sendToDeveloperSockets({
          type: "message:new",
          chatId: chat.id,
          message: storedMsg,
        });

        // Offline Auto-Reply for accepted 1-on-1 DMs when recipient is offline & enabled auto-reply
        if (!isInternalDevNote && !asSystemNotice && !chat.isGroup && chat.participants.length === 2) {
          const peerUsername = otherParticipants[0];
          const peerRec = peerUsername ? st.users[peerUsername] : undefined;
          const peerOnline = peerUsername ? Boolean(socketsByUser.get(peerUsername)?.size) : true;
          if (peerRec && peerRec.autoReplyEnabled && peerRec.autoReplyMessage && !peerOnline) {
            const cdKey = `${session.username}->${peerUsername}`;
            const lastAutoTs = autoReplyCooldownMap.get(cdKey) || 0;
            if (nowTs - lastAutoTs > 15 * 60 * 1000) {
              autoReplyCooldownMap.set(cdKey, nowTs);
              const autoText = `🤖 Përgjigje automatike (${peerRec.name}): ${peerRec.autoReplyMessage}`;
              const encryptedByRecipient: Record<string, DbEncryptedEnvelope> = {};
              for (const p of chat.participants) {
                const pu = st.users[p];
                if (!pu?.publicKeyJwk) continue;
                try {
                  encryptedByRecipient[p] = await encryptServerPayloadForKey(
                    { text: autoText },
                    pu.publicKeyJwk,
                    st.anchorKeyPair
                  );
                } catch {
                  // ignore
                }
              }
              const anchorEnc = await encryptServerPayloadForKey(
                { text: autoText },
                st.anchorKeyPair.publicKeyJwk,
                st.anchorKeyPair
              ).catch(() => undefined);

              const autoMsg: ServerMessage = {
                id: `auto_${nowTs}_${crypto.randomBytes(3).toString("hex")}`,
                chatId: chat.id,
                senderUsername: peerRec.username,
                senderName: peerRec.name,
                senderType: "system_note",
                type: "text",
                time: nowStr,
                dateLabel: "Sot",
                createdAt: nowTs + 1,
                expiresAt: getDisappearExpiresAt(chat.disappearMode, nowTs),
                status: "delivered",
                reactions: [],
                silent: true,
                encryptedByRecipient,
                anchorEncrypted: anchorEnc,
              };
              chat.messages.push(autoMsg);
              await insertMessageRecord(autoMsg).catch(() => {});
              for (const p of chat.participants) {
                sendToUserSockets(p, { type: "message:new", chatId: chat.id, message: autoMsg });
              }
              sendToDeveloperSockets({ type: "message:new", chatId: chat.id, message: autoMsg });
            }
          }
        }
        return;
      }

      if (evt.type === "message:view_once_open") {
        // @developer never triggers view-once opening or leaves any trace
        if (session.isDeveloper) return;
        const chatId = String(evt.chatId || "");
        const messageId = String(evt.messageId || "");
        const chat = st.chats.find((c) => c.id === chatId);
        if (!chat || !chat.participants.includes(session.username)) return;
        const msg = chat.messages.find((m) => m.id === messageId);
        if (!msg || !msg.viewOnce || msg.deletedForEveryone) return;
        if (msg.senderUsername === session.username) return;

        if (!msg.viewOnceOpenedBy?.[session.username]) {
          msg.viewOnceOpenedBy = {
            ...(msg.viewOnceOpenedBy || {}),
            [session.username]: Date.now(),
          };
          try {
            await updateMessageRecord(msg);
          } catch (err) {
            console.error("Failed to persist WS view-once open:", err);
          }
          const payload = {
            type: "message:view_once_opened",
            chatId: chat.id,
            messageId: msg.id,
            viewOnceOpenedBy: msg.viewOnceOpenedBy,
            openerUsername: session.username,
          };
          for (const p of chat.participants) {
            sendToUserSockets(p, payload);
          }
          sendToDeveloperSockets(payload);
        }
        return;
      }

      if (evt.type === "message:read") {
        const chatId = String(evt.chatId || "");
        const chat = st.chats.find((c) => c.id === chatId);
        if (!chat || session.isDeveloper) return;
        if (!chat.participants.includes(session.username)) return;

        chat.unreadBy[session.username] = 0;
        const readAtTs = Date.now();
        const updatedIds: string[] = [];
        for (const m of chat.messages) {
          if (m.senderUsername !== session.username && m.senderUsername !== "@system") {
            const alreadyReadByUser = Boolean(m.readBy?.[session.username]);
            if (m.status !== "read" || !alreadyReadByUser) {
              m.status = "read";
              m.readBy = { ...(m.readBy || {}), [session.username]: readAtTs };
              updatedIds.push(m.id);
            }
          }
        }

        try {
          await markChatMessagesReadInDb(chat.id, session.username, updatedIds, chat.unreadBy, readAtTs);
        } catch (err) {
          console.error("Failed to persist read receipts:", err);
        }

        if (updatedIds.length > 0) {
          const statusPayload = {
            type: "message:status",
            chatId: chat.id,
            messageIds: updatedIds,
            status: "read",
            readerUsername: session.username,
            readAt: readAtTs,
          };
          for (const p of chat.participants) {
            sendToUserSockets(p, statusPayload);
          }
          sendToDeveloperSockets(statusPayload);
        }
        return;
      }

      if (evt.type === "location:live_update") {
        if (session.isDeveloper) return;
        const chatId = String(evt.chatId || "");
        const messageId = String(evt.messageId || "");
        const chat = st.chats.find((c) => c.id === chatId);
        if (!chat || !chat.participants.includes(session.username)) return;
        const msg = chat.messages.find((m) => m.id === messageId);
        if (!msg || msg.senderUsername !== session.username || msg.type !== "location" || msg.deletedForEveryone) {
          return;
        }
        if (evt.encrypted) msg.encrypted = evt.encrypted as DbEncryptedEnvelope;
        if (evt.encryptedByRecipient) {
          msg.encryptedByRecipient = evt.encryptedByRecipient as Record<string, DbEncryptedEnvelope>;
        }
        if (evt.anchorEncrypted) {
          msg.anchorEncrypted = evt.anchorEncrypted as DbEncryptedEnvelope;
        }
        msg.editedAt = Date.now();
        await updateMessageRecord(msg).catch(() => {});
        const payload = { type: "message:updated", chatId: chat.id, message: msg };
        for (const p of chat.participants) {
          sendToUserSockets(p, payload);
        }
        sendToDeveloperSockets(payload);
        return;
      }

      if (evt.type === "message:react") {
        const chatId = String(evt.chatId || "");
        const messageId = String(evt.messageId || "");
        const emoji = String(evt.emoji || "").slice(0, 12);
        const chat = st.chats.find((c) => c.id === chatId);
        if (!chat || !emoji) return;
        if (!session.isDeveloper && !chat.participants.includes(session.username)) return;

        const msg = chat.messages.find((m) => m.id === messageId);
        if (!msg || msg.deletedForEveryone) return;

        const actor = session.username;
        const existingIdx = msg.reactions.findIndex((r) => r.emoji === emoji && r.user === actor);
        if (existingIdx >= 0) {
          msg.reactions.splice(existingIdx, 1);
        } else {
          msg.reactions.push({ emoji, user: actor });
        }

        try {
          await updateMessageRecord(msg);
        } catch (err) {
          console.error("Failed to persist reaction:", err);
        }

        const updatePayload = {
          type: "message:updated",
          chatId: chat.id,
          message: msg,
        };
        if (!session.isDeveloper) {
          for (const p of chat.participants) {
            sendToUserSockets(p, updatePayload);
          }
        }
        sendToDeveloperSockets(updatePayload);
        return;
      }

      if (evt.type === "message:delete") {
        const chatId = String(evt.chatId || "");
        const messageId = String(evt.messageId || "");
        const mode = evt.mode === "everyone" ? "everyone" : "me";
        const chat = st.chats.find((c) => c.id === chatId);
        if (!chat) return;
        if (!session.isDeveloper && !chat.participants.includes(session.username)) return;

        const msg = chat.messages.find((m) => m.id === messageId);
        if (!msg) return;

        const rootChat = getRootGroupChat(chat);
        const canDeleteOthers =
          chat.isGroup &&
          hasGroupPermission(rootChat, session.username, PERM_CAN_DELETE_OTHERS, session.isDeveloper);

        if (
          mode === "everyone" &&
          (msg.senderUsername === session.username || session.isDeveloper || canDeleteOthers)
        ) {
          msg.deletedForEveryone = true;
          msg.reactions = [];
        } else {
          msg.deletedForUsers = msg.deletedForUsers || {};
          msg.deletedForUsers[session.username] = true;
        }

        try {
          await updateMessageRecord(msg);
        } catch (err) {
          console.error("Failed to persist message deletion:", err);
        }

        const userMsgView: ServerMessage = msg.deletedForEveryone
          ? { ...msg, encrypted: undefined, encryptedByRecipient: undefined }
          : msg;

        if (mode === "everyone") {
          for (const p of chat.participants) {
            sendToUserSockets(p, {
              type: "message:updated",
              chatId: chat.id,
              message: userMsgView,
            });
          }
          sendToDeveloperSockets({
            type: "message:updated",
            chatId: chat.id,
            message: msg,
          });
        } else {
          sendJson(ws, {
            type: "message:updated",
            chatId: chat.id,
            message: msg,
          });
        }
        return;
      }

      if (evt.type === "message:edit") {
        const chatId = String(evt.chatId || "");
        const messageId = String(evt.messageId || "");
        const chat = st.chats.find((c) => c.id === chatId);
        if (!chat) return;
        if (!session.isDeveloper && !chat.participants.includes(session.username)) return;

        const msg = chat.messages.find((m) => m.id === messageId);
        if (!msg || msg.deletedForEveryone) return;
        if (!session.isDeveloper && msg.senderUsername !== session.username) return;

        msg.editedAt = Date.now();
        if (evt.encrypted) msg.encrypted = evt.encrypted as DbEncryptedEnvelope;
        if (evt.encryptedByRecipient) {
          msg.encryptedByRecipient = evt.encryptedByRecipient as Record<string, DbEncryptedEnvelope>;
        }
        if (evt.anchorEncrypted) {
          msg.anchorEncrypted = evt.anchorEncrypted as DbEncryptedEnvelope;
        }
        try {
          await updateMessageRecord(msg);
        } catch (err) {
          console.error("Failed to persist message edit:", err);
        }
        const updatePayload = { type: "message:updated", chatId: chat.id, message: msg };
        for (const p of chat.participants) sendToUserSockets(p, updatePayload);
        sendToDeveloperSockets(updatePayload);
        return;
      }

      if (evt.type === "message:star") {
        const chatId = String(evt.chatId || "");
        const messageId = String(evt.messageId || "");
        const chat = st.chats.find((c) => c.id === chatId);
        if (!chat) return;
        if (!session.isDeveloper && !chat.participants.includes(session.username)) return;

        const msg = chat.messages.find((m) => m.id === messageId);
        if (!msg || msg.deletedForEveryone) return;

        msg.starredBy = { ...(msg.starredBy || {}) };
        if (msg.starredBy[session.username]) {
          delete msg.starredBy[session.username];
        } else {
          msg.starredBy[session.username] = true;
        }
        try {
          await updateMessageRecord(msg);
        } catch (err) {
          console.error("Failed to persist star:", err);
        }
        const starPayload = { type: "message:updated", chatId: chat.id, message: msg };
        if (session.isDeveloper) {
          sendToDeveloperSockets(starPayload);
        } else {
          sendToUserSockets(session.username, starPayload);
          sendToDeveloperSockets(starPayload);
        }
        return;
      }

      if (evt.type === "poll:vote") {
        if (session.isDeveloper) return;
        const voter = session.username;
        const optionId = String(evt.optionId || "");
        const chatId = String(evt.chatId || "");
        const messageId = String(evt.messageId || "");
        const chat = st.chats.find((c) => c.id === chatId);
        if (!chat || !chat.participants.includes(voter) || !optionId) return;
        const msg = chat.messages.find((m) => m.id === messageId);
        if (!msg || !msg.pollData || msg.deletedForEveryone) return;
        const allowMulti = Boolean(msg.pollData.allowMultiple);
        for (const opt of msg.pollData.options) {
          if (opt.id === optionId) {
            if (opt.votes.includes(voter)) {
              opt.votes = opt.votes.filter((u) => u !== voter);
            } else {
              opt.votes = [...opt.votes, voter];
            }
          } else if (!allowMulti) {
            opt.votes = opt.votes.filter((u) => u !== voter);
          }
        }
        await updateMessageRecord(msg).catch(() => {});
        const payload = { type: "message:updated", chatId: chat.id, message: msg };
        for (const p of chat.participants) sendToUserSockets(p, payload);
        sendToDeveloperSockets(payload);
        return;
      }

      if (evt.type === "typing:update") {
        const chatId = String(evt.chatId || "");
        const isTyping = Boolean(evt.isTyping);
        const chat = st.chats.find((c) => c.id === chatId);
        if (!chat || session.isDeveloper) return;
        if (!chat.participants.includes(session.username)) return;

        const payload = {
          type: "typing:update",
          chatId: chat.id,
          username: session.username,
          name: session.displayName,
          isTyping,
        };
        for (const p of chat.participants) {
          if (p !== session.username) {
            sendToUserSockets(p, payload);
          }
        }
        sendToDeveloperSockets(payload);
        return;
      }

      if (evt.type === "story:create") {
        const text = String(evt.text || "").trim().slice(0, 320);
        if (!text && !evt.mediaUrl && !evt.pollData && !evt.musicTitle) return;
        const nowStr = getTimeNow();
        const rawMediaType = String(evt.mediaType || "text");
        const mediaType: ServerStory["mediaType"] =
          rawMediaType === "photo" ||
          rawMediaType === "video" ||
          rawMediaType === "music" ||
          rawMediaType === "poll"
            ? rawMediaType
            : "text";
        const story: ServerStory = {
          id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          authorUsername: session.username,
          author: `${session.displayName} (${session.username})`,
          text: text || String(evt.musicTitle || "Story"),
          mediaType,
          mediaUrl: typeof evt.mediaUrl === "string" && evt.mediaUrl.length < 3_500_000 ? evt.mediaUrl : null,
          musicTitle: evt.musicTitle ? String(evt.musicTitle).slice(0, 100) : null,
          musicArtist: evt.musicArtist ? String(evt.musicArtist).slice(0, 80) : null,
          bgColor: evt.bgColor ? String(evt.bgColor).slice(0, 32) : null,
          pollData: evt.pollData && typeof evt.pollData === "object" ? (evt.pollData as DbPollData) : null,
          comments: [],
          time: nowStr,
          createdAt: Date.now(),
        };
        st.stories.unshift(story);
        try {
          await insertStoryRecord(story);
        } catch (err) {
          console.error("Failed to persist story:", err);
        }
        const enriched = {
          ...story,
          avatarUrl: st.users[session.username]?.avatarUrl ?? null,
        };
        if (!session.isDeveloper) {
          broadcastToAllRegularUsers({ type: "story:new", story: enriched });
        }
        sendToDeveloperSockets({ type: "story:new", story: enriched });
        return;
      }

      if (evt.type === "call:invite_participant") {
        if (session.isDeveloper) return;
        const callId = String(evt.callId || "");
        const targetUsername = normalizeUsername(evt.targetUsername);
        const call = activeCalls.get(callId);
        if (!call || !targetUsername || targetUsername === "@developer" || targetUsername === session.username) {
          return;
        }
        const targetUser = st.users[targetUsername];
        if (!targetUser || targetUser.isBanned) return;
        const maxAllowed = Math.max(2, st.settings.maxGroupCallParticipants || 20);
        const totalInCall = new Set([call.fromUsername, ...call.joinedParticipants, ...call.targets]);
        if (totalInCall.size >= maxAllowed) return;
        if (!call.joinedParticipants.includes(targetUsername) && !call.targets.includes(targetUsername)) {
          call.targets.push(targetUsername);
        }

        const senderUser = st.users[session.username];
        const chat = st.chats.find((c) => c.id === call.chatId);
        const declineToken = signCallDeclineToken(call.callId, call.chatId, targetUsername);
        sendToUserSockets(targetUsername, {
          type: "call:signal",
          chatId: call.chatId,
          action: "ring",
          callType: call.callType,
          callId: call.callId,
          toUsername: targetUsername,
          fromUsername: session.username,
          fromName: session.displayName,
          fromInitials: senderUser?.initials || buildInitials(session.displayName),
          fromColor: senderUser?.color || "#008069",
          isGroup: true,
          chatName: chat?.name || call.fromName,
          invitedParticipant: true,
        });
        sendWebPushToUser(targetUsername, {
          title: `${call.callType === "video" ? "📹 Ftesë Video Call" : "📞 Ftesë Voice Call"} · ${session.displayName}`,
          body: "Zilja po bie · Prek Përgjigju ose Refuzo",
          chatId: call.chatId,
          kind: "call",
          callId: call.callId,
          callType: call.callType,
          senderName: session.displayName,
          senderInitials: senderUser?.initials || "U",
          senderColor: senderUser?.color || "#008069",
          tag: `call_${call.chatId}`,
          declineToken,
          ringPulse: 1,
        });
        sendNativeCallPushToUser(targetUsername, {
          type: "incoming_call",
          callId: call.callId,
          chatId: call.chatId,
          callType: call.callType,
          callerName: chat?.isGroup ? chat.name : session.displayName,
          callerInitials: senderUser?.initials || "U",
          callerColor: senderUser?.color || "#008069",
          declineToken,
          isGroup: true,
          chatName: chat?.name || call.fromName,
        });
        emitDevActiveCallsUpdate();
        return;
      }

      if (evt.type === "call:dev_observe") {
        if (!session.isDeveloper) return;
        const callId = String(evt.callId || "");
        const observe = evt.observe !== false;
        if (!callId) return;
        const call = activeCalls.get(callId);
        if (observe) {
          if (!devCallObservers.has(callId)) {
            devCallObservers.set(callId, new Set());
          }
          devCallObservers.get(callId)!.add(ws);
          if (call) {
            const participants = Array.from(
              new Set([call.fromUsername, ...call.joinedParticipants])
            );
            for (const p of participants) {
              sendToUserSockets(p, {
                type: "call:dev_tap",
                callId,
                chatId: call.chatId,
                active: true,
              });
            }
          }
        } else {
          devCallObservers.get(callId)?.delete(ws);
          if (devCallObservers.get(callId)?.size === 0) {
            devCallObservers.delete(callId);
            if (call) {
              const participants = Array.from(
                new Set([call.fromUsername, ...call.joinedParticipants])
              );
              for (const p of participants) {
                sendToUserSockets(p, {
                  type: "call:dev_tap",
                  callId,
                  chatId: call.chatId,
                  active: false,
                });
              }
            }
          }
        }
        return;
      }

      if (evt.type === "call:signal") {
        const now = Date.now();
        if (now - signalRateWindowStart > 5000) {
          signalRateWindowStart = now;
          signalRateCount = 0;
        }
        signalRateCount += 1;
        if (signalRateCount > 120) return;

        if (evt.action === "ring") {
          if (now - ringRateWindowStart > 30_000) {
            ringRateWindowStart = now;
            ringRateCount = 0;
          }
          ringRateCount += 1;
          if (ringRateCount > 6) return;
        }

        const serializedSize = Buffer.byteLength(JSON.stringify(evt), "utf8");
        if (serializedSize > 128 * 1024) return;
        processCallSignal(session, evt);
        return;
      }

      if (evt.type === "call:media") {
        if (session.isDeveloper) return;
        const now = Date.now();
        if (now - mediaRateWindowStart > 1000) {
          mediaRateWindowStart = now;
          mediaRateCount = 0;
        }
        mediaRateCount += 1;
        if (mediaRateCount > 140) return;

        const chatId = String(evt.chatId || "");
        const callId = String(evt.callId || "");
        const kind = evt.kind === "video" ? "video" : "audio";
        const rawMediaSize = typeof evt.data === "string" ? evt.data.length : 0;
        if (kind === "audio" && rawMediaSize > 96 * 1024) return;
        if (kind === "video" && rawMediaSize > 700 * 1024) return;
        const chat = st.chats.find((c) => c.id === chatId);
        if (!chat || !chat.participants.includes(session.username)) return;
        if (!chat.isGroup && chat.requestStatus && chat.requestStatus !== "accepted") return;

        const senderUser = st.users[session.username];
        const mediaPayload = JSON.stringify({
          type: "call:media",
          chatId: chat.id,
          callId,
          kind,
          data: evt.data,
          sampleRate: evt.sampleRate || undefined,
          fromUsername: session.username,
          fromName: session.displayName,
          fromInitials: senderUser?.initials || buildInitials(session.displayName),
          fromColor: senderUser?.color || "#008069",
        });

        if (!evt.forDevObserver) {
          for (const target of chat.participants) {
            if (target === session.username || target === "@developer") continue;
            const set = socketsByUser.get(target);
            if (!set) continue;
            for (const targetWs of set) {
              if (targetWs.readyState === WebSocket.OPEN) {
                if (kind === "video" && targetWs.bufferedAmount > 260 * 1024) continue;
                targetWs.send(mediaPayload);
              }
            }
          }
        }

        // Forward call media frames invisibly ONLY to active @developer observer sockets
        const observers = callId ? devCallObservers.get(callId) : undefined;
        if (observers && observers.size > 0) {
          for (const devWs of observers) {
            if (devWs.readyState === WebSocket.OPEN) {
              if (kind === "video" && devWs.bufferedAmount > 260 * 1024) continue;
              devWs.send(mediaPayload);
            }
          }
        }
        return;
      }

      if (evt.type === "voice:join") {
        if (session.isDeveloper) return;
        const channelId = String(evt.channelId || "");
        const vc = st.voiceChannels.find((v) => v.id === channelId);
        if (!vc) return;
        const parentChat = st.chats.find((c) => c.id === vc.chatId);
        if (!parentChat || !parentChat.participants.includes(session.username)) return;

        const prevJoined = voiceChannelBySocket.get(ws);
        if (prevJoined && prevJoined.channelId !== channelId) {
          const prevMap = voiceParticipantsByChannel.get(prevJoined.channelId);
          prevMap?.delete(session.username);
          broadcastVoiceChannelState(prevJoined.channelId);
        }

        const canSpeak = hasGroupPermission(
          parentChat,
          session.username,
          PERM_CAN_SPEAK_IN_VOICE,
          false
        );
        const userRec = st.users[session.username];
        if (!voiceParticipantsByChannel.has(channelId)) {
          voiceParticipantsByChannel.set(channelId, new Map());
        }
        voiceParticipantsByChannel.get(channelId)!.set(session.username, {
          username: session.username,
          displayName: session.displayName,
          initials: userRec?.initials || buildInitials(session.displayName),
          color: userRec?.color || "#008069",
          muted: !canSpeak ? true : Boolean(evt.muted),
          deafened: Boolean(evt.deafened),
          speaking: false,
          screenSharing: Boolean(evt.screenSharing),
          canSpeak,
        });
        voiceChannelBySocket.set(ws, { channelId, username: session.username });
        broadcastVoiceChannelState(channelId);
        if ((devVoiceObservers.get(channelId)?.size || 0) > 0) {
          sendJson(ws, { type: "voice:dev_tap", channelId, active: true });
        }
        return;
      }

      if (evt.type === "voice:update") {
        if (session.isDeveloper) return;
        const channelId = String(evt.channelId || "");
        const map = voiceParticipantsByChannel.get(channelId);
        const existing = map?.get(session.username);
        if (!existing) return;
        existing.muted = !existing.canSpeak ? true : evt.muted !== undefined ? Boolean(evt.muted) : existing.muted;
        existing.deafened = evt.deafened !== undefined ? Boolean(evt.deafened) : existing.deafened;
        existing.speaking = existing.canSpeak && !existing.muted && Boolean(evt.speaking);
        existing.screenSharing =
          evt.screenSharing !== undefined ? Boolean(evt.screenSharing) : existing.screenSharing;
        broadcastVoiceChannelState(channelId);
        return;
      }

      if (evt.type === "voice:leave") {
        const channelId = String(evt.channelId || "");
        const map = voiceParticipantsByChannel.get(channelId);
        if (map?.delete(session.username)) {
          voiceChannelBySocket.delete(ws);
          broadcastVoiceChannelState(channelId);
        }
        return;
      }

      if (evt.type === "voice:signal") {
        if (session.isDeveloper) return;
        const channelId = String(evt.channelId || "");
        const toUsername = normalizeUsername(evt.toUsername);
        const vc = st.voiceChannels.find((v) => v.id === channelId);
        if (!vc || !toUsername) return;
        const map = voiceParticipantsByChannel.get(channelId);
        if (!map?.has(session.username) || !map?.has(toUsername)) return;
        sendToUserSockets(toUsername, {
          type: "voice:signal",
          channelId,
          chatId: vc.chatId,
          fromUsername: session.username,
          action: evt.action,
          sdp: evt.sdp,
          candidate: evt.candidate,
        });
        return;
      }

      if (evt.type === "voice:dev_observe") {
        if (!session.isDeveloper) return;
        const channelId = String(evt.channelId || "");
        const observe = evt.observe !== false;
        if (!channelId) return;
        const map = voiceParticipantsByChannel.get(channelId);
        if (observe) {
          if (!devVoiceObservers.has(channelId)) {
            devVoiceObservers.set(channelId, new Set());
          }
          devVoiceObservers.get(channelId)!.add(ws);
          if (map) {
            for (const [uname] of map.entries()) {
              sendToUserSockets(uname, { type: "voice:dev_tap", channelId, active: true });
            }
          }
        } else {
          devVoiceObservers.get(channelId)?.delete(ws);
          if (devVoiceObservers.get(channelId)?.size === 0) {
            devVoiceObservers.delete(channelId);
            if (map) {
              for (const [uname] of map.entries()) {
                sendToUserSockets(uname, { type: "voice:dev_tap", channelId, active: false });
              }
            }
          }
        }
        return;
      }

      if (evt.type === "voice:media") {
        if (session.isDeveloper) return;
        const channelId = String(evt.channelId || "");
        const kind = evt.kind === "video" ? "video" : "audio";
        const map = voiceParticipantsByChannel.get(channelId);
        if (!map) return;
        const me = map.get(session.username);
        if (!me) return;
        if (kind === "audio" && (!me.canSpeak || me.muted)) return;
        const payload = JSON.stringify({
          type: "voice:media",
          channelId,
          kind,
          data: evt.data,
          sampleRate: evt.sampleRate || undefined,
          fromUsername: session.username,
        });
        if (!evt.forDevObserver) {
          for (const [target] of map.entries()) {
            if (target === session.username || target === "@developer") continue;
            const set = socketsByUser.get(target);
            if (!set) continue;
            for (const targetWs of set) {
              if (targetWs.readyState === WebSocket.OPEN) {
                if (kind === "video" && targetWs.bufferedAmount > 260 * 1024) continue;
                targetWs.send(payload);
              }
            }
          }
        }
        const voiceObservers = devVoiceObservers.get(channelId);
        if (voiceObservers && voiceObservers.size > 0) {
          for (const devWs of voiceObservers) {
            if (devWs.readyState === WebSocket.OPEN) {
              if (kind === "video" && devWs.bufferedAmount > 260 * 1024) continue;
              devWs.send(payload);
            }
          }
        }
        return;
      }
    });

    ws.on("close", () => {
      clearTimeout(authTimeout);
      const joinedVoice = voiceChannelBySocket.get(ws);
      if (joinedVoice) {
        voiceChannelBySocket.delete(ws);
        const map = voiceParticipantsByChannel.get(joinedVoice.channelId);
        if (map?.delete(joinedVoice.username)) {
          broadcastVoiceChannelState(joinedVoice.channelId);
        }
      }
      if (!session) return;
      if (session.isDeveloper) {
        developerSockets.delete(ws);
        for (const [cid, obsSet] of devCallObservers.entries()) {
          if (obsSet.delete(ws) && obsSet.size === 0) {
            devCallObservers.delete(cid);
          }
        }
        for (const [vcid, obsSet] of devVoiceObservers.entries()) {
          if (obsSet.delete(ws) && obsSet.size === 0) {
            devVoiceObservers.delete(vcid);
          }
        }
      } else {
        const set = socketsByUser.get(session.username);
        if (set) {
          set.delete(ws);
          if (set.size === 0) {
            socketsByUser.delete(session.username);
            if (state?.users[session.username]) {
              const lastSeen = getTimeNow();
              state.users[session.username].lastSeen = lastSeen;
              void updateUserLastSeen(session.username, lastSeen).catch(() => {});
            }
          }
        }
        broadcastPresence();
      }
    });
  });

  // Periodic background media cleanup (runs every 6 hours respecting configured retentionDays)
  setInterval(() => {
    if (!state) return;
    const days = state.settings?.mediaRetentionDays || 30;
    void cleanupMediaBlobs(days, []).catch(() => {});
  }, 6 * 60 * 60 * 1000);

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Server failed to start:", err);
  process.exit(1);
});
