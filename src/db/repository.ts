import crypto from "node:crypto";
import { and, asc, desc, eq, inArray, lt, ne, notInArray, sql } from "drizzle-orm";
import type * as WebPushNS from "web-push";
import { db } from "./index.ts";
import {
  adminAuditLogs,
  appConfig,
  authSessions,
  chats,
  DEFAULT_APP_SETTINGS,
  feedbacks,
  mediaBlobs,
  messages,
  nativePushTokens,
  pushSubscriptions,
  reports,
  scheduledCalls,
  stickerPacks,
  stories,
  users,
  voiceChannels,
  type DbAppSettings,
  type DbEncryptedEnvelope,
  type DbGlobalAnnouncement,
  type DbGroupRole,
  type DbPollData,
  type DbStickerItem,
  type DbStoryComment,
} from "./schema.ts";

export interface StoredKeyPair {
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
}

export interface ServerUserRecord {
  username: string;
  name: string;
  initials: string;
  color: string;
  avatarUrl?: string | null;
  bio: string;
  isSeeded?: boolean;
  deviceId: string | null;
  publicKeyJwk: JsonWebKey;
  lastSeen: string;
  uid?: string | null;
  email?: string | null;
  isBanned?: boolean;
  banReason?: string | null;
  bannedAt?: number | null;
  recoveryPinHash?: string | null;
  keyBackupEncrypted?: string | null;
  passwordHash?: string | null;
  vaultPinHash?: string | null;
  hiddenChatIds?: string[];
  chatFolders?: Record<string, string>;
  autoReplyEnabled?: boolean;
  autoReplyMessage?: string;
  appLockEnabled?: boolean;
  appLockPinHash?: string | null;
  appLockMode?: "pin" | "biometric" | "both";
  appLockOnEveryOpen?: boolean;
  webauthnCredentialId?: string | null;
  displayNameChangedAt?: number | null;
}

export interface ServerMessage {
  id: string;
  chatId: string;
  senderUsername: string;
  senderName: string;
  senderType?: "user" | "system_note";
  type:
    | "text"
    | "photo"
    | "video"
    | "voice"
    | "doc"
    | "call"
    | "sticker"
    | "poll"
    | "location";
  time: string;
  dateLabel: string;
  createdAt: number;
  editedAt?: number | null;
  expiresAt?: number | null;
  status: "sent" | "delivered" | "read";
  reactions: Array<{ emoji: string; user: string }>;
  starredBy?: Record<string, boolean>;
  pollData?: DbPollData | null;
  silent?: boolean;
  viewOnce?: boolean;
  viewOnceOpenedBy?: Record<string, number>;
  readBy?: Record<string, number>;
  deletedForEveryone?: boolean;
  deletedForUsers?: Record<string, boolean>;
  encrypted?: DbEncryptedEnvelope;
  encryptedByRecipient?: Record<string, DbEncryptedEnvelope>;
  anchorEncrypted?: DbEncryptedEnvelope;
  isInternalDevNote?: boolean;
}

export interface ServerChat {
  id: string;
  name: string;
  username: string;
  participants: string[];
  initials: string;
  color: string;
  isGroup?: boolean;
  parentChatId?: string | null;
  topicId?: string | null;
  pinnedMessageId?: string | null;
  pinnedMessageIds?: string[];
  roles?: DbGroupRole[];
  memberRoles?: Record<string, string>;
  createdBy?: string;
  requestStatus?: "pending" | "accepted" | "declined";
  requestedBy?: string;
  requestedTo?: string;
  pendingInviteUsers?: string[];
  disappearMode?: "never" | "1m" | "1h" | "12h" | "24h" | "7d";
  hiddenForUsers?: Record<string, boolean>;
  clearedAtByUser?: Record<string, number>;
  isSystemChat: boolean;
  statusText: string;
  unreadBy: Record<string, number>;
  lastTime: string;
  lastActivityAt: number;
  messages: ServerMessage[];
}

export interface ServerVoiceChannel {
  id: string;
  chatId: string;
  name: string;
  topicId?: string | null;
  createdBy: string;
  createdAt: number;
}

export interface ServerStickerPack {
  id: string;
  name: string;
  authorUsername: string;
  stickers: DbStickerItem[];
  isPublic: boolean;
  createdAt: number;
}

export interface ServerStory {
  id: string;
  authorUsername: string;
  author: string;
  text: string;
  mediaType?: "text" | "photo" | "video" | "music" | "poll";
  mediaUrl?: string | null;
  musicTitle?: string | null;
  musicArtist?: string | null;
  bgColor?: string | null;
  pollData?: DbPollData | null;
  comments?: DbStoryComment[];
  time: string;
  createdAt: number;
}

export interface ServerFeedback {
  id: string;
  username: string;
  displayName: string;
  category: "Sugjerim" | "Problem" | "Përmirësim";
  message: string;
  time: string;
  createdAt: number;
}

export interface ServerReport {
  id: string;
  reporterUsername: string;
  targetUsername: string;
  chatId?: string | null;
  messageId?: string | null;
  reason: string;
  details: string;
  status: "pending" | "resolved" | "dismissed";
  resolvedBy?: string | null;
  resolutionNote?: string | null;
  createdAt: number;
}

export interface ServerAuditLog {
  id: string;
  actorUsername: string;
  action: string;
  target: string;
  details: string;
  createdAt: number;
}

export const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export function hashSessionToken(token: string): string {
  const clean = String(token || "").trim();
  if (!clean) return "";
  if (clean.startsWith("sha256:") && clean.length === 71) return clean;
  return `sha256:${crypto.createHash("sha256").update(clean).digest("hex")}`;
}

export interface AuthSessionRecord {
  token: string;
  username: string;
  displayName: string;
  deviceId: string;
  isDeveloper: boolean;
  firebaseUid?: string | null;
  expiresAt?: number | null;
  createdAt?: number;
}

export interface NativePushTokenRecord {
  username: string;
  platform: "android_fcm" | "ios_voip" | "ios_apns";
  token: string;
  deviceId?: string | null;
}

export interface LoadedDbState {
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
  sessions: AuthSessionRecord[];
  scheduledCalls: ServerScheduledCall[];
}

export interface ServerScheduledCall {
  id: string;
  code: string;
  chatId: string;
  title: string;
  callType: "audio" | "video";
  scheduledFor: number;
  createdBy: string;
  createdAt: number;
}

export interface ServerRtcSecretsConfig {
  cfTurnKeyId: string;
  cfTurnApiToken: string;
  turnUrls: string;
  turnSecret: string;
  sfuUrl: string;
  updatedAt: number;
}

function wrapDbError(label: string, error: unknown): never {
  console.error(`Database query failed (${label}):`, error);
  throw new Error("Database query failed. Please try again later.", { cause: error });
}

function normalizeDisappearMode(raw: string | null | undefined): ServerChat["disappearMode"] {
  if (
    raw === "1m" ||
    raw === "1h" ||
    raw === "12h" ||
    raw === "24h" ||
    raw === "7d"
  ) {
    return raw;
  }
  return "never";
}

export async function loadOrInitAppState(
  createDefaultKeys: () => Promise<{
    anchorKeyPair: StoredKeyPair;
    vapidKeys: { publicKey: string; privateKey: string };
    developerPasswordHash: string;
  }>
): Promise<LoadedDbState> {
  try {
    let configRows = await db.select().from(appConfig).where(eq(appConfig.id, "singleton"));
    if (configRows.length === 0) {
      const defaults = await createDefaultKeys();
      await db
        .insert(appConfig)
        .values({
          id: "singleton",
          anchorPublicKeyJwk: defaults.anchorKeyPair.publicKeyJwk,
          anchorPrivateKeyJwk: defaults.anchorKeyPair.privateKeyJwk,
          vapidPublicKey: defaults.vapidKeys.publicKey,
          vapidPrivateKey: defaults.vapidKeys.privateKey,
          developerPasswordHash: defaults.developerPasswordHash,
          settings: DEFAULT_APP_SETTINGS,
          globalAnnouncement: null,
        })
        .onConflictDoNothing({ target: appConfig.id });
      configRows = await db.select().from(appConfig).where(eq(appConfig.id, "singleton"));
    }

    let cfg = configRows[0];
    if (!cfg.developerPasswordHash) {
      const defaults = await createDefaultKeys();
      await db
        .update(appConfig)
        .set({ developerPasswordHash: defaults.developerPasswordHash })
        .where(eq(appConfig.id, "singleton"));
      cfg = { ...cfg, developerPasswordHash: defaults.developerPasswordHash };
    }

    const [
      userRows,
      sessionRows,
      pushRows,
      nativePushRows,
      chatRows,
      messageRows,
      voiceRows,
      stickerRows,
      storyRows,
      feedbackRows,
      reportRows,
      auditRows,
      scheduledCallRows,
    ] = await Promise.all([
      db.select().from(users),
      db.select().from(authSessions),
      db.select().from(pushSubscriptions),
      db.select().from(nativePushTokens),
      db.select().from(chats).orderBy(desc(chats.lastActivityAt)),
      db.select().from(messages).orderBy(asc(messages.createdAt)),
      db.select().from(voiceChannels).orderBy(asc(voiceChannels.createdAt)),
      db.select().from(stickerPacks).orderBy(desc(stickerPacks.createdAt)),
      db.select().from(stories).orderBy(desc(stories.createdAt)),
      db.select().from(feedbacks).orderBy(desc(feedbacks.createdAt)),
      db.select().from(reports).orderBy(desc(reports.createdAt)),
      db.select().from(adminAuditLogs).orderBy(desc(adminAuditLogs.createdAt)).limit(300),
      db.select().from(scheduledCalls).orderBy(asc(scheduledCalls.scheduledFor)),
    ]);

    const usersMap: Record<string, ServerUserRecord> = {};
    const deviceRegistry: Record<string, string> = {};
    for (const u of userRows) {
      const lockMode =
        u.appLockMode === "pin" || u.appLockMode === "biometric" ? u.appLockMode : "both";
      usersMap[u.username] = {
        username: u.username,
        name: u.name,
        initials: u.initials,
        color: u.color,
        avatarUrl: u.avatarUrl ?? null,
        bio: u.bio,
        deviceId: u.deviceId,
        publicKeyJwk: u.publicKeyJwk,
        lastSeen: u.lastSeen,
        uid: u.uid,
        email: u.email,
        isBanned: Boolean(u.isBanned),
        banReason: u.banReason ?? null,
        bannedAt: u.bannedAt !== null && u.bannedAt !== undefined ? Number(u.bannedAt) : null,
        recoveryPinHash: u.recoveryPinHash ?? null,
        keyBackupEncrypted: u.keyBackupEncrypted ?? null,
        passwordHash: u.passwordHash ?? null,
        vaultPinHash: u.vaultPinHash ?? null,
        hiddenChatIds: Array.isArray(u.hiddenChatIds) ? u.hiddenChatIds : [],
        chatFolders: u.chatFolders && typeof u.chatFolders === "object" ? u.chatFolders : {},
        autoReplyEnabled: Boolean(u.autoReplyEnabled),
        autoReplyMessage:
          u.autoReplyMessage || "Për momentin jam jashtë linje, do t'ju përgjigjem sa më shpejt.",
        appLockEnabled: Boolean(u.appLockEnabled),
        appLockPinHash: u.appLockPinHash ?? null,
        appLockMode: lockMode,
        appLockOnEveryOpen: u.appLockOnEveryOpen ?? true,
        webauthnCredentialId: u.webauthnCredentialId ?? null,
        displayNameChangedAt:
          u.displayNameChangedAt !== null && u.displayNameChangedAt !== undefined
            ? Number(u.displayNameChangedAt)
            : null,
      };
      if (u.deviceId) {
        deviceRegistry[u.username] = u.deviceId;
      }
    }

    const pushSubsMap: Record<string, WebPushNS.PushSubscription[]> = {};
    for (const ps of pushRows) {
      if (!pushSubsMap[ps.username]) pushSubsMap[ps.username] = [];
      pushSubsMap[ps.username].push({
        endpoint: ps.endpoint,
        expirationTime: ps.expirationTime ?? null,
        keys: {
          p256dh: ps.p256dh,
          auth: ps.auth,
        },
      });
    }

    const nativePushMap: Record<string, NativePushTokenRecord[]> = {};
    for (const np of nativePushRows) {
      if (!nativePushMap[np.username]) nativePushMap[np.username] = [];
      const plat =
        np.platform === "ios_voip" || np.platform === "ios_apns" ? np.platform : "android_fcm";
      nativePushMap[np.username].push({
        username: np.username,
        platform: plat,
        token: np.token,
        deviceId: np.deviceId ?? null,
      });
    }

    const msgsByChat = new Map<string, ServerMessage[]>();
    for (const m of messageRows) {
      const list = msgsByChat.get(m.chatId) || [];
      list.push({
        id: m.id,
        chatId: m.chatId,
        senderUsername: m.senderUsername,
        senderName: m.senderName,
        senderType: m.senderType === "system_note" ? "system_note" : "user",
        type: m.type as ServerMessage["type"],
        time: m.time,
        dateLabel: m.dateLabel,
        createdAt: Number(m.createdAt),
        editedAt: m.editedAt !== null && m.editedAt !== undefined ? Number(m.editedAt) : null,
        expiresAt: m.expiresAt !== null && m.expiresAt !== undefined ? Number(m.expiresAt) : null,
        status: m.status as ServerMessage["status"],
        reactions: m.reactions || [],
        starredBy: m.starredBy || {},
        pollData: m.pollData ?? null,
        silent: Boolean(m.silent),
        viewOnce: Boolean(m.viewOnce),
        viewOnceOpenedBy: m.viewOnceOpenedBy || {},
        readBy: m.readBy || {},
        deletedForEveryone: m.deletedForEveryone,
        deletedForUsers: m.deletedForUsers || {},
        encrypted: m.encrypted || undefined,
        encryptedByRecipient: m.encryptedByRecipient || undefined,
        anchorEncrypted: m.anchorEncrypted || undefined,
        isInternalDevNote: m.isInternalDevNote,
      });
      msgsByChat.set(m.chatId, list);
    }

    const chatList: ServerChat[] = chatRows.map((c) => {
      const pinnedIds = Array.isArray(c.pinnedMessageIds) ? [...c.pinnedMessageIds] : [];
      if (c.pinnedMessageId && !pinnedIds.includes(c.pinnedMessageId)) {
        pinnedIds.unshift(c.pinnedMessageId);
      }
      return {
        id: c.id,
        name: c.name,
        username: c.username,
        participants: c.participants || [],
        initials: c.initials,
        color: c.color,
        isGroup: c.isGroup,
        parentChatId: c.parentChatId ?? null,
        topicId: c.topicId ?? null,
        pinnedMessageId: c.pinnedMessageId ?? pinnedIds[0] ?? null,
        pinnedMessageIds: pinnedIds,
        roles: Array.isArray(c.roles) ? c.roles : [],
        memberRoles: c.memberRoles || {},
        createdBy: c.createdBy || undefined,
        requestStatus: (c.requestStatus as ServerChat["requestStatus"]) || undefined,
        requestedBy: c.requestedBy || undefined,
        requestedTo: c.requestedTo || undefined,
        pendingInviteUsers: Array.isArray(c.pendingInviteUsers) ? c.pendingInviteUsers : [],
        disappearMode: normalizeDisappearMode(c.disappearMode),
        hiddenForUsers: c.hiddenForUsers || {},
        clearedAtByUser: c.clearedAtByUser || {},
        isSystemChat: c.isSystemChat,
        statusText: c.statusText,
        unreadBy: c.unreadBy || {},
        lastTime: c.lastTime,
        lastActivityAt: Number(c.lastActivityAt),
        messages: msgsByChat.get(c.id) || [],
      };
    });

    const nowTs = Date.now();
    const migratedSessions: AuthSessionRecord[] = [];
    for (const s of sessionRows) {
      const exp =
        s.expiresAt !== null && s.expiresAt !== undefined
          ? Number(s.expiresAt)
          : nowTs + SESSION_TTL_MS;
      if (exp <= nowTs) {
        void db.delete(authSessions).where(eq(authSessions.token, s.token)).catch(() => {});
        continue;
      }
      const hashed = hashSessionToken(s.token);
      if (s.token !== hashed || s.expiresAt === null || s.expiresAt === undefined) {
        try {
          await db
            .insert(authSessions)
            .values({
              token: hashed,
              username: s.username,
              displayName: s.displayName,
              deviceId: s.deviceId,
              isDeveloper: s.isDeveloper,
              firebaseUid: s.firebaseUid ?? null,
              expiresAt: exp,
            })
            .onConflictDoUpdate({
              target: authSessions.token,
              set: {
                displayName: s.displayName,
                firebaseUid: s.firebaseUid ?? null,
                expiresAt: exp,
              },
            });
          if (s.token !== hashed) {
            await db.delete(authSessions).where(eq(authSessions.token, s.token));
          }
        } catch {
          // Non-fatal migration race
        }
      }
      migratedSessions.push({
        token: hashed,
        username: s.username,
        displayName: s.displayName,
        deviceId: s.deviceId,
        isDeveloper: s.isDeveloper,
        firebaseUid: s.firebaseUid,
        expiresAt: exp,
        createdAt: s.createdAt ? new Date(s.createdAt).getTime() : undefined,
      });
    }

    const cutoff24h = nowTs - 24 * 60 * 60 * 1000;
    const validStories = storyRows.filter((s) => Number(s.createdAt) >= cutoff24h);

    return {
      anchorKeyPair: {
        publicKeyJwk: cfg.anchorPublicKeyJwk,
        privateKeyJwk: cfg.anchorPrivateKeyJwk,
      },
      vapidKeys: {
        publicKey: cfg.vapidPublicKey,
        privateKey: cfg.vapidPrivateKey,
      },
      developerPasswordHash: cfg.developerPasswordHash || "",
      settings: { ...DEFAULT_APP_SETTINGS, ...(cfg.settings || {}) },
      globalAnnouncement: cfg.globalAnnouncement ?? null,
      pushSubscriptions: pushSubsMap,
      nativePushTokens: nativePushMap,
      deviceRegistry,
      users: usersMap,
      chats: chatList,
      voiceChannels: voiceRows.map((v) => ({
        id: v.id,
        chatId: v.chatId,
        name: v.name,
        topicId: v.topicId ?? null,
        createdBy: v.createdBy,
        createdAt: Number(v.createdAt),
      })),
      stickerPacks: stickerRows.map((sp) => ({
        id: sp.id,
        name: sp.name,
        authorUsername: sp.authorUsername,
        stickers: Array.isArray(sp.stickers) ? sp.stickers : [],
        isPublic: Boolean(sp.isPublic),
        createdAt: Number(sp.createdAt),
      })),
      stories: validStories.map((s) => ({
        id: s.id,
        authorUsername: s.authorUsername,
        author: s.author,
        text: s.text,
        mediaType:
          s.mediaType === "photo" ||
          s.mediaType === "video" ||
          s.mediaType === "music" ||
          s.mediaType === "poll"
            ? s.mediaType
            : "text",
        mediaUrl: s.mediaUrl ?? null,
        musicTitle: s.musicTitle ?? null,
        musicArtist: s.musicArtist ?? null,
        bgColor: s.bgColor ?? null,
        pollData: s.pollData ?? null,
        comments: Array.isArray(s.comments) ? s.comments : [],
        time: s.time,
        createdAt: Number(s.createdAt),
      })),
      feedbacks: feedbackRows.map((f) => ({
        id: f.id,
        username: f.username,
        displayName: f.displayName,
        category:
          f.category === "Problem" || f.category === "Përmirësim" ? f.category : "Sugjerim",
        message: f.message,
        time: f.time,
        createdAt: Number(f.createdAt),
      })),
      reports: reportRows.map((r) => ({
        id: r.id,
        reporterUsername: r.reporterUsername,
        targetUsername: r.targetUsername,
        chatId: r.chatId ?? null,
        messageId: r.messageId ?? null,
        reason: r.reason,
        details: r.details || "",
        status:
          r.status === "resolved" || r.status === "dismissed" ? r.status : "pending",
        resolvedBy: r.resolvedBy ?? null,
        resolutionNote: r.resolutionNote ?? null,
        createdAt: Number(r.createdAt),
      })),
      auditLogs: auditRows.map((a) => ({
        id: a.id,
        actorUsername: a.actorUsername,
        action: a.action,
        target: a.target,
        details: a.details,
        createdAt: Number(a.createdAt),
      })),
      sessions: migratedSessions,
      scheduledCalls: scheduledCallRows.map((sc) => ({
        id: sc.id,
        code: sc.code,
        chatId: sc.chatId,
        title: sc.title,
        callType: sc.callType === "audio" ? "audio" : "video",
        scheduledFor: Number(sc.scheduledFor),
        createdBy: sc.createdBy,
        createdAt: Number(sc.createdAt),
      })),
    };
  } catch (error) {
    wrapDbError("loadOrInitAppState", error);
  }
}

export async function upsertUserRecord(user: ServerUserRecord): Promise<void> {
  try {
    await db
      .insert(users)
      .values({
        username: user.username,
        uid: user.uid ?? null,
        email: user.email ?? null,
        name: user.name,
        initials: user.initials,
        color: user.color,
        avatarUrl: user.avatarUrl ?? null,
        bio: user.bio,
        deviceId: user.deviceId,
        publicKeyJwk: user.publicKeyJwk,
        lastSeen: user.lastSeen,
        isBanned: Boolean(user.isBanned),
        banReason: user.banReason ?? null,
        bannedAt: user.bannedAt ?? null,
        recoveryPinHash: user.recoveryPinHash ?? null,
        keyBackupEncrypted: user.keyBackupEncrypted ?? null,
        passwordHash: user.passwordHash ?? null,
        vaultPinHash: user.vaultPinHash ?? null,
        hiddenChatIds: user.hiddenChatIds ?? [],
        chatFolders: user.chatFolders ?? {},
        autoReplyEnabled: Boolean(user.autoReplyEnabled),
        autoReplyMessage:
          user.autoReplyMessage ||
          "Për momentin jam jashtë linje, do t'ju përgjigjem sa më shpejt.",
        appLockEnabled: Boolean(user.appLockEnabled),
        appLockPinHash: user.appLockPinHash ?? null,
        appLockMode: user.appLockMode || "both",
        appLockOnEveryOpen: user.appLockOnEveryOpen ?? true,
        webauthnCredentialId: user.webauthnCredentialId ?? null,
      })
      .onConflictDoUpdate({
        target: users.username,
        set: {
          ...(user.uid !== undefined ? { uid: user.uid } : {}),
          ...(user.email !== undefined ? { email: user.email } : {}),
          ...(user.avatarUrl !== undefined ? { avatarUrl: user.avatarUrl } : {}),
          ...(user.isBanned !== undefined ? { isBanned: user.isBanned } : {}),
          ...(user.banReason !== undefined ? { banReason: user.banReason } : {}),
          ...(user.bannedAt !== undefined ? { bannedAt: user.bannedAt } : {}),
          ...(user.recoveryPinHash !== undefined ? { recoveryPinHash: user.recoveryPinHash } : {}),
          ...(user.keyBackupEncrypted !== undefined
            ? { keyBackupEncrypted: user.keyBackupEncrypted }
            : {}),
          ...(user.passwordHash !== undefined ? { passwordHash: user.passwordHash } : {}),
          ...(user.vaultPinHash !== undefined ? { vaultPinHash: user.vaultPinHash } : {}),
          ...(user.hiddenChatIds !== undefined ? { hiddenChatIds: user.hiddenChatIds } : {}),
          ...(user.chatFolders !== undefined ? { chatFolders: user.chatFolders } : {}),
          ...(user.autoReplyEnabled !== undefined
            ? { autoReplyEnabled: user.autoReplyEnabled }
            : {}),
          ...(user.autoReplyMessage !== undefined
            ? { autoReplyMessage: user.autoReplyMessage }
            : {}),
          ...(user.appLockEnabled !== undefined ? { appLockEnabled: user.appLockEnabled } : {}),
          ...(user.appLockPinHash !== undefined ? { appLockPinHash: user.appLockPinHash } : {}),
          ...(user.appLockMode !== undefined ? { appLockMode: user.appLockMode } : {}),
          ...(user.appLockOnEveryOpen !== undefined
            ? { appLockOnEveryOpen: user.appLockOnEveryOpen }
            : {}),
          ...(user.webauthnCredentialId !== undefined
            ? { webauthnCredentialId: user.webauthnCredentialId }
            : {}),
          name: user.name,
          initials: user.initials,
          color: user.color,
          bio: user.bio,
          deviceId: user.deviceId,
          publicKeyJwk: user.publicKeyJwk,
          lastSeen: user.lastSeen,
        },
      });
  } catch (error) {
    wrapDbError("upsertUserRecord", error);
  }
}

export async function updateUserProfileAvatar(
  username: string,
  avatarUrl: string | null
): Promise<void> {
  try {
    await db.update(users).set({ avatarUrl }).where(eq(users.username, username));
  } catch (error) {
    wrapDbError("updateUserProfileAvatar", error);
  }
}

export async function updateUserPreferences(
  username: string,
  patch: {
    chatFolders?: Record<string, string>;
    autoReplyEnabled?: boolean;
    autoReplyMessage?: string;
    appLockEnabled?: boolean;
    appLockPinHash?: string | null;
    appLockMode?: "pin" | "biometric" | "both";
    appLockOnEveryOpen?: boolean;
    webauthnCredentialId?: string | null;
    bio?: string;
    name?: string;
    initials?: string;
    displayNameChangedAt?: number | null;
  }
): Promise<void> {
  try {
    const updateSet: Record<string, unknown> = {};
    if (patch.chatFolders !== undefined) updateSet.chatFolders = patch.chatFolders;
    if (patch.autoReplyEnabled !== undefined) updateSet.autoReplyEnabled = patch.autoReplyEnabled;
    if (patch.autoReplyMessage !== undefined) updateSet.autoReplyMessage = patch.autoReplyMessage;
    if (patch.appLockEnabled !== undefined) updateSet.appLockEnabled = patch.appLockEnabled;
    if (patch.appLockPinHash !== undefined) updateSet.appLockPinHash = patch.appLockPinHash;
    if (patch.appLockMode !== undefined) updateSet.appLockMode = patch.appLockMode;
    if (patch.appLockOnEveryOpen !== undefined)
      updateSet.appLockOnEveryOpen = patch.appLockOnEveryOpen;
    if (patch.webauthnCredentialId !== undefined)
      updateSet.webauthnCredentialId = patch.webauthnCredentialId;
    if (patch.bio !== undefined) updateSet.bio = patch.bio;
    if (patch.name !== undefined) updateSet.name = patch.name;
    if (patch.initials !== undefined) updateSet.initials = patch.initials;
    if (patch.displayNameChangedAt !== undefined)
      updateSet.displayNameChangedAt = patch.displayNameChangedAt;
    if (Object.keys(updateSet).length === 0) return;
    await db.update(users).set(updateSet).where(eq(users.username, username));
  } catch (error) {
    wrapDbError("updateUserPreferences", error);
  }
}

export async function deleteUserCompletely(username: string): Promise<void> {
  try {
    await db.delete(authSessions).where(eq(authSessions.username, username));
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.username, username));
    await db.delete(nativePushTokens).where(eq(nativePushTokens.username, username));
    await db.delete(users).where(eq(users.username, username));
  } catch (error) {
    wrapDbError("deleteUserCompletely", error);
  }
}

export async function updateUserLastSeen(username: string, lastSeen: string): Promise<void> {
  try {
    await db.update(users).set({ lastSeen }).where(eq(users.username, username));
  } catch (error) {
    wrapDbError("updateUserLastSeen", error);
  }
}

export async function setUserBanStatus(
  username: string,
  isBanned: boolean,
  banReason: string | null,
  bannedAt: number | null
): Promise<void> {
  try {
    await db
      .update(users)
      .set({ isBanned, banReason, bannedAt })
      .where(eq(users.username, username));
  } catch (error) {
    wrapDbError("setUserBanStatus", error);
  }
}

export async function resetUserDeviceLock(username: string): Promise<void> {
  try {
    await db.update(users).set({ deviceId: null }).where(eq(users.username, username));
  } catch (error) {
    wrapDbError("resetUserDeviceLock", error);
  }
}

export async function updateUserRecoveryBackup(
  username: string,
  recoveryPinHash: string | null,
  keyBackupEncrypted: string | null
): Promise<void> {
  try {
    await db
      .update(users)
      .set({ recoveryPinHash, keyBackupEncrypted })
      .where(eq(users.username, username));
  } catch (error) {
    wrapDbError("updateUserRecoveryBackup", error);
  }
}

export async function updateUserVaultSettings(
  username: string,
  patch: {
    vaultPinHash?: string | null;
    hiddenChatIds?: string[];
    webauthnCredentialId?: string | null;
  }
): Promise<void> {
  try {
    const updateSet: Record<string, unknown> = {};
    if (patch.vaultPinHash !== undefined) updateSet.vaultPinHash = patch.vaultPinHash;
    if (patch.hiddenChatIds !== undefined) updateSet.hiddenChatIds = patch.hiddenChatIds;
    if (patch.webauthnCredentialId !== undefined) {
      updateSet.webauthnCredentialId = patch.webauthnCredentialId;
    }
    if (Object.keys(updateSet).length === 0) return;
    await db.update(users).set(updateSet).where(eq(users.username, username));
  } catch (error) {
    wrapDbError("updateUserVaultSettings", error);
  }
}

export async function deleteAuthSessionsByUsername(username: string): Promise<void> {
  try {
    await db.delete(authSessions).where(eq(authSessions.username, username));
  } catch (error) {
    wrapDbError("deleteAuthSessionsByUsername", error);
  }
}

export async function insertAuthSession(session: AuthSessionRecord): Promise<void> {
  try {
    const hashed = hashSessionToken(session.token);
    const expiresAt = session.expiresAt ?? Date.now() + SESSION_TTL_MS;
    await db
      .insert(authSessions)
      .values({
        token: hashed,
        username: session.username,
        displayName: session.displayName,
        deviceId: session.deviceId,
        isDeveloper: session.isDeveloper,
        firebaseUid: session.firebaseUid ?? null,
        expiresAt,
      })
      .onConflictDoUpdate({
        target: authSessions.token,
        set: {
          displayName: session.displayName,
          firebaseUid: session.firebaseUid ?? null,
          expiresAt,
        },
      });
  } catch (error) {
    wrapDbError("insertAuthSession", error);
  }
}

export async function findAuthSessionByToken(rawToken: string): Promise<AuthSessionRecord | null> {
  try {
    const clean = String(rawToken || "").trim();
    if (!clean) return null;
    const hashed = hashSessionToken(clean);
    let rows = await db.select().from(authSessions).where(eq(authSessions.token, hashed));
    let matchedLegacyToken: string | null = null;
    if (rows.length === 0 && clean !== hashed) {
      rows = await db.select().from(authSessions).where(eq(authSessions.token, clean));
      if (rows.length > 0) matchedLegacyToken = clean;
    }
    if (rows.length === 0) return null;

    const s = rows[0];
    const nowTs = Date.now();
    const exp =
      s.expiresAt !== null && s.expiresAt !== undefined
        ? Number(s.expiresAt)
        : nowTs + SESSION_TTL_MS;

    if (exp <= nowTs) {
      await db.delete(authSessions).where(eq(authSessions.token, s.token)).catch(() => {});
      return null;
    }

    if (matchedLegacyToken || s.expiresAt === null || s.expiresAt === undefined) {
      try {
        await db
          .insert(authSessions)
          .values({
            token: hashed,
            username: s.username,
            displayName: s.displayName,
            deviceId: s.deviceId,
            isDeveloper: s.isDeveloper,
            firebaseUid: s.firebaseUid ?? null,
            expiresAt: exp,
          })
          .onConflictDoUpdate({
            target: authSessions.token,
            set: {
              displayName: s.displayName,
              firebaseUid: s.firebaseUid ?? null,
              expiresAt: exp,
            },
          });
        if (matchedLegacyToken) {
          await db.delete(authSessions).where(eq(authSessions.token, matchedLegacyToken));
        }
      } catch {
        // Non-fatal
      }
    }

    return {
      token: hashed,
      username: s.username,
      displayName: s.displayName,
      deviceId: s.deviceId,
      isDeveloper: s.isDeveloper,
      firebaseUid: s.firebaseUid,
      expiresAt: exp,
    };
  } catch (error) {
    wrapDbError("findAuthSessionByToken", error);
  }
}

export async function deleteAuthSessionByToken(token: string): Promise<void> {
  try {
    const clean = String(token || "").trim();
    if (!clean) return;
    const hashed = hashSessionToken(clean);
    await db.delete(authSessions).where(eq(authSessions.token, hashed));
    if (clean !== hashed) {
      await db.delete(authSessions).where(eq(authSessions.token, clean));
    }
  } catch (error) {
    wrapDbError("deleteAuthSessionByToken", error);
  }
}

export async function listActiveAuthSessions(): Promise<AuthSessionRecord[]> {
  try {
    const rows = await db.select().from(authSessions).orderBy(desc(authSessions.createdAt));
    const now = Date.now();
    return rows
      .filter((r) => !r.expiresAt || Number(r.expiresAt) > now)
      .map((r) => ({
        token: r.token,
        username: r.username,
        displayName: r.displayName,
        deviceId: r.deviceId,
        isDeveloper: Boolean(r.isDeveloper),
        firebaseUid: r.firebaseUid ?? null,
        expiresAt: r.expiresAt ? Number(r.expiresAt) : null,
        createdAt: r.createdAt ? new Date(r.createdAt).getTime() : undefined,
      }));
  } catch (error) {
    wrapDbError("listActiveAuthSessions", error);
  }
}

export async function deleteAuthSessionByHash(tokenHash: string): Promise<void> {
  try {
    await db.delete(authSessions).where(eq(authSessions.token, tokenHash));
  } catch (error) {
    wrapDbError("deleteAuthSessionByHash", error);
  }
}

export async function upsertPushSubscriptionRecord(
  username: string,
  sub: WebPushNS.PushSubscription
): Promise<void> {
  try {
    await db
      .insert(pushSubscriptions)
      .values({
        username,
        endpoint: sub.endpoint,
        expirationTime: sub.expirationTime ?? null,
        p256dh: String(sub.keys.p256dh),
        auth: String(sub.keys.auth),
      })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: {
          username,
          expirationTime: sub.expirationTime ?? null,
          p256dh: String(sub.keys.p256dh),
          auth: String(sub.keys.auth),
        },
      });
  } catch (error) {
    wrapDbError("upsertPushSubscriptionRecord", error);
  }
}

export async function deletePushSubscriptionRecord(endpoint: string): Promise<void> {
  try {
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
  } catch (error) {
    wrapDbError("deletePushSubscriptionRecord", error);
  }
}

export async function upsertNativePushTokenRecord(rec: NativePushTokenRecord): Promise<void> {
  try {
    await db
      .insert(nativePushTokens)
      .values({
        username: rec.username,
        platform: rec.platform,
        token: rec.token,
        deviceId: rec.deviceId ?? null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: nativePushTokens.token,
        set: {
          username: rec.username,
          platform: rec.platform,
          deviceId: rec.deviceId ?? null,
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    wrapDbError("upsertNativePushTokenRecord", error);
  }
}

export async function deleteNativePushTokenRecord(token: string): Promise<void> {
  try {
    await db.delete(nativePushTokens).where(eq(nativePushTokens.token, token));
  } catch (error) {
    wrapDbError("deleteNativePushTokenRecord", error);
  }
}

export async function upsertChatRecord(chat: ServerChat): Promise<void> {
  try {
    const pinnedIds = Array.isArray(chat.pinnedMessageIds)
      ? chat.pinnedMessageIds
      : chat.pinnedMessageId
      ? [chat.pinnedMessageId]
      : [];
    await db
      .insert(chats)
      .values({
        id: chat.id,
        name: chat.name,
        username: chat.username,
        participants: chat.participants,
        initials: chat.initials,
        color: chat.color,
        isGroup: Boolean(chat.isGroup),
        parentChatId: chat.parentChatId ?? null,
        topicId: chat.topicId ?? null,
        pinnedMessageId: chat.pinnedMessageId ?? pinnedIds[0] ?? null,
        pinnedMessageIds: pinnedIds,
        roles: chat.roles ?? [],
        memberRoles: chat.memberRoles ?? {},
        createdBy: chat.createdBy ?? null,
        requestStatus: chat.requestStatus ?? null,
        requestedBy: chat.requestedBy ?? null,
        requestedTo: chat.requestedTo ?? null,
        pendingInviteUsers: chat.pendingInviteUsers ?? [],
        disappearMode: chat.disappearMode || "never",
        hiddenForUsers: chat.hiddenForUsers || {},
        clearedAtByUser: chat.clearedAtByUser || {},
        isSystemChat: Boolean(chat.isSystemChat),
        statusText: chat.statusText || "",
        unreadBy: chat.unreadBy || {},
        lastTime: chat.lastTime,
        lastActivityAt: chat.lastActivityAt,
      })
      .onConflictDoUpdate({
        target: chats.id,
        set: {
          name: chat.name,
          username: chat.username,
          participants: chat.participants,
          initials: chat.initials,
          color: chat.color,
          createdBy: chat.createdBy ?? null,
          parentChatId: chat.parentChatId ?? null,
          topicId: chat.topicId ?? null,
          pinnedMessageId: chat.pinnedMessageId ?? pinnedIds[0] ?? null,
          pinnedMessageIds: pinnedIds,
          roles: chat.roles ?? [],
          memberRoles: chat.memberRoles ?? {},
          requestStatus: chat.requestStatus ?? null,
          requestedBy: chat.requestedBy ?? null,
          requestedTo: chat.requestedTo ?? null,
          pendingInviteUsers: chat.pendingInviteUsers ?? [],
          disappearMode: chat.disappearMode || "never",
          hiddenForUsers: chat.hiddenForUsers || {},
          clearedAtByUser: chat.clearedAtByUser || {},
          statusText: chat.statusText || "",
          unreadBy: chat.unreadBy || {},
          lastTime: chat.lastTime,
          lastActivityAt: chat.lastActivityAt,
        },
      });
  } catch (error) {
    wrapDbError("upsertChatRecord", error);
  }
}

export async function deleteChatRecord(chatId: string): Promise<void> {
  try {
    await db.delete(chats).where(eq(chats.id, chatId));
  } catch (error) {
    wrapDbError("deleteChatRecord", error);
  }
}

export async function insertVoiceChannelRecord(vc: ServerVoiceChannel): Promise<void> {
  try {
    await db
      .insert(voiceChannels)
      .values({
        id: vc.id,
        chatId: vc.chatId,
        name: vc.name,
        topicId: vc.topicId ?? null,
        createdBy: vc.createdBy,
        createdAt: vc.createdAt,
      })
      .onConflictDoNothing({ target: voiceChannels.id });
  } catch (error) {
    wrapDbError("insertVoiceChannelRecord", error);
  }
}

export async function deleteVoiceChannelRecord(id: string): Promise<void> {
  try {
    await db.delete(voiceChannels).where(eq(voiceChannels.id, id));
  } catch (error) {
    wrapDbError("deleteVoiceChannelRecord", error);
  }
}

export async function upsertStickerPackRecord(pack: ServerStickerPack): Promise<void> {
  try {
    await db
      .insert(stickerPacks)
      .values({
        id: pack.id,
        name: pack.name,
        authorUsername: pack.authorUsername,
        stickers: pack.stickers,
        isPublic: pack.isPublic,
        createdAt: pack.createdAt,
      })
      .onConflictDoUpdate({
        target: stickerPacks.id,
        set: {
          name: pack.name,
          stickers: pack.stickers,
          isPublic: pack.isPublic,
        },
      });
  } catch (error) {
    wrapDbError("upsertStickerPackRecord", error);
  }
}

export async function insertMessageRecord(msg: ServerMessage): Promise<void> {
  try {
    await db
      .insert(messages)
      .values({
        id: msg.id,
        chatId: msg.chatId,
        senderUsername: msg.senderUsername,
        senderName: msg.senderName,
        senderType: msg.senderType || "user",
        type: msg.type,
        time: msg.time,
        dateLabel: msg.dateLabel,
        createdAt: msg.createdAt,
        editedAt: msg.editedAt ?? null,
        expiresAt: msg.expiresAt ?? null,
        status: msg.status,
        reactions: msg.reactions || [],
        starredBy: msg.starredBy || {},
        pollData: msg.pollData ?? null,
        silent: Boolean(msg.silent),
        viewOnce: Boolean(msg.viewOnce),
        viewOnceOpenedBy: msg.viewOnceOpenedBy || {},
        readBy: msg.readBy || {},
        deletedForEveryone: Boolean(msg.deletedForEveryone),
        deletedForUsers: msg.deletedForUsers || {},
        encrypted: msg.encrypted ?? null,
        encryptedByRecipient: msg.encryptedByRecipient ?? null,
        anchorEncrypted: msg.anchorEncrypted ?? null,
        isInternalDevNote: Boolean(msg.isInternalDevNote),
      })
      .onConflictDoNothing({ target: messages.id });
  } catch (error) {
    wrapDbError("insertMessageRecord", error);
  }
}

export async function updateMessageRecord(msg: ServerMessage): Promise<void> {
  try {
    await db
      .update(messages)
      .set({
        status: msg.status,
        editedAt: msg.editedAt ?? null,
        reactions: msg.reactions || [],
        starredBy: msg.starredBy || {},
        pollData: msg.pollData ?? null,
        viewOnce: Boolean(msg.viewOnce),
        viewOnceOpenedBy: msg.viewOnceOpenedBy || {},
        readBy: msg.readBy || {},
        deletedForEveryone: Boolean(msg.deletedForEveryone),
        deletedForUsers: msg.deletedForUsers || {},
        encrypted: msg.encrypted ?? null,
        encryptedByRecipient: msg.encryptedByRecipient ?? null,
        anchorEncrypted: msg.anchorEncrypted ?? null,
      })
      .where(eq(messages.id, msg.id));
  } catch (error) {
    wrapDbError("updateMessageRecord", error);
  }
}

export async function markChatMessagesReadInDb(
  chatId: string,
  readerUsername: string,
  messageIds: string[],
  unreadBy: Record<string, number>,
  readAtTs = Date.now()
): Promise<void> {
  try {
    await db.update(chats).set({ unreadBy }).where(eq(chats.id, chatId));
    if (messageIds.length > 0 && readerUsername !== "@developer") {
      const readPatch = JSON.stringify({ [readerUsername]: readAtTs });
      await db
        .update(messages)
        .set({
          status: "read",
          readBy: sql`coalesce(${messages.readBy}, '{}'::jsonb) || ${readPatch}::jsonb`,
        })
        .where(
          and(
            eq(messages.chatId, chatId),
            ne(messages.senderUsername, readerUsername),
            inArray(messages.id, messageIds)
          )
        );
    }
  } catch (error) {
    wrapDbError("markChatMessagesReadInDb", error);
  }
}

export async function insertMediaBlobRecord(
  id: string,
  buf: Buffer,
  createdAt: number,
  mimeType?: string
): Promise<{ id: string; deduplicated: boolean }> {
  try {
    const contentHash = crypto.createHash("sha256").update(buf).digest("hex");
    const existing = await db
      .select({ id: mediaBlobs.id })
      .from(mediaBlobs)
      .where(eq(mediaBlobs.contentHash, contentHash))
      .limit(1);
    if (existing.length > 0) {
      await db
        .update(mediaBlobs)
        .set({ lastAccessedAt: createdAt })
        .where(eq(mediaBlobs.id, existing[0].id));
      return { id: existing[0].id, deduplicated: true };
    }
    await db
      .insert(mediaBlobs)
      .values({
        id,
        dataB64: buf.toString("base64"),
        byteLength: buf.length,
        contentHash,
        mimeType: mimeType || "application/octet-stream",
        lastAccessedAt: createdAt,
        createdAt,
      })
      .onConflictDoNothing({ target: mediaBlobs.id });
    return { id, deduplicated: false };
  } catch (error) {
    wrapDbError("insertMediaBlobRecord", error);
  }
}

export async function getMediaBlobRecord(id: string): Promise<Buffer | null> {
  try {
    const rows = await db.select().from(mediaBlobs).where(eq(mediaBlobs.id, id));
    if (rows.length === 0) return null;
    void db
      .update(mediaBlobs)
      .set({ lastAccessedAt: Date.now() })
      .where(eq(mediaBlobs.id, id))
      .catch(() => {});
    return Buffer.from(rows[0].dataB64, "base64");
  } catch (error) {
    wrapDbError("getMediaBlobRecord", error);
  }
}

export async function getMediaStorageStats(): Promise<{
  totalBlobs: number;
  totalBytes: number;
}> {
  try {
    const rows = await db
      .select({
        count: sql<number>`count(*)::int`,
        bytes: sql<number>`coalesce(sum(${mediaBlobs.byteLength}), 0)::bigint`,
      })
      .from(mediaBlobs);
    const row = rows[0];
    return {
      totalBlobs: Number(row?.count || 0),
      totalBytes: Number(row?.bytes || 0),
    };
  } catch (error) {
    wrapDbError("getMediaStorageStats", error);
  }
}

export async function cleanupMediaBlobs(
  retentionDays: number,
  protectedIds: string[] = []
): Promise<{ deletedCount: number; freedBytes: number }> {
  try {
    const safeDays = Math.max(1, Math.min(3650, retentionDays));
    const cutoff = Date.now() - safeDays * 24 * 60 * 60 * 1000;
    const cond =
      protectedIds.length > 0
        ? and(lt(mediaBlobs.createdAt, cutoff), notInArray(mediaBlobs.id, protectedIds))
        : lt(mediaBlobs.createdAt, cutoff);

    const victims = await db
      .select({ id: mediaBlobs.id, byteLength: mediaBlobs.byteLength })
      .from(mediaBlobs)
      .where(cond);

    if (victims.length === 0) {
      return { deletedCount: 0, freedBytes: 0 };
    }

    const freedBytes = victims.reduce((acc, v) => acc + Number(v.byteLength || 0), 0);
    await db
      .delete(mediaBlobs)
      .where(
        inArray(
          mediaBlobs.id,
          victims.map((v) => v.id)
        )
      );
    return { deletedCount: victims.length, freedBytes };
  } catch (error) {
    wrapDbError("cleanupMediaBlobs", error);
  }
}

export async function insertStoryRecord(story: ServerStory): Promise<void> {
  try {
    await db
      .insert(stories)
      .values({
        id: story.id,
        authorUsername: story.authorUsername,
        author: story.author,
        text: story.text,
        mediaType: story.mediaType || "text",
        mediaUrl: story.mediaUrl ?? null,
        musicTitle: story.musicTitle ?? null,
        musicArtist: story.musicArtist ?? null,
        bgColor: story.bgColor ?? null,
        pollData: story.pollData ?? null,
        comments: story.comments || [],
        time: story.time,
        createdAt: story.createdAt,
      })
      .onConflictDoNothing({ target: stories.id });
  } catch (error) {
    wrapDbError("insertStoryRecord", error);
  }
}

export async function updateStoryRecord(story: ServerStory): Promise<void> {
  try {
    await db
      .update(stories)
      .set({
        comments: story.comments || [],
        pollData: story.pollData ?? null,
      })
      .where(eq(stories.id, story.id));
  } catch (error) {
    wrapDbError("updateStoryRecord", error);
  }
}

export async function insertFeedbackRecord(fb: ServerFeedback): Promise<void> {
  try {
    await db
      .insert(feedbacks)
      .values({
        id: fb.id,
        username: fb.username,
        displayName: fb.displayName,
        category: fb.category,
        message: fb.message,
        time: fb.time,
        createdAt: fb.createdAt,
      })
      .onConflictDoNothing({ target: feedbacks.id });
  } catch (error) {
    wrapDbError("insertFeedbackRecord", error);
  }
}

export async function insertReportRecord(rep: ServerReport): Promise<void> {
  try {
    await db
      .insert(reports)
      .values({
        id: rep.id,
        reporterUsername: rep.reporterUsername,
        targetUsername: rep.targetUsername,
        chatId: rep.chatId ?? null,
        messageId: rep.messageId ?? null,
        reason: rep.reason,
        details: rep.details,
        status: rep.status,
        resolvedBy: rep.resolvedBy ?? null,
        resolutionNote: rep.resolutionNote ?? null,
        createdAt: rep.createdAt,
      })
      .onConflictDoNothing({ target: reports.id });
  } catch (error) {
    wrapDbError("insertReportRecord", error);
  }
}

export async function updateReportStatusRecord(
  id: string,
  status: ServerReport["status"],
  resolvedBy: string,
  resolutionNote: string
): Promise<void> {
  try {
    await db
      .update(reports)
      .set({ status, resolvedBy, resolutionNote })
      .where(eq(reports.id, id));
  } catch (error) {
    wrapDbError("updateReportStatusRecord", error);
  }
}

export async function insertAdminAuditLogRecord(entry: ServerAuditLog): Promise<void> {
  try {
    await db
      .insert(adminAuditLogs)
      .values({
        id: entry.id,
        actorUsername: entry.actorUsername,
        action: entry.action,
        target: entry.target,
        details: entry.details,
        createdAt: entry.createdAt,
      })
      .onConflictDoNothing({ target: adminAuditLogs.id });
  } catch (error) {
    wrapDbError("insertAdminAuditLogRecord", error);
  }
}

export async function updateAppConfigMeta(patch: {
  settings?: DbAppSettings;
  globalAnnouncement?: DbGlobalAnnouncement | null;
}): Promise<void> {
  try {
    const updateSet: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.settings !== undefined) updateSet.settings = patch.settings;
    if (patch.globalAnnouncement !== undefined)
      updateSet.globalAnnouncement = patch.globalAnnouncement;
    await db.update(appConfig).set(updateSet).where(eq(appConfig.id, "singleton"));
  } catch (error) {
    wrapDbError("updateAppConfigMeta", error);
  }
}

export async function insertScheduledCallRecord(sc: ServerScheduledCall): Promise<void> {
  try {
    await db
      .insert(scheduledCalls)
      .values({
        id: sc.id,
        code: sc.code,
        chatId: sc.chatId,
        title: sc.title,
        callType: sc.callType,
        scheduledFor: sc.scheduledFor,
        createdBy: sc.createdBy,
        createdAt: sc.createdAt,
      })
      .onConflictDoNothing({ target: scheduledCalls.id });
  } catch (error) {
    wrapDbError("insertScheduledCallRecord", error);
  }
}

export async function deleteScheduledCallRecord(id: string): Promise<void> {
  try {
    await db.delete(scheduledCalls).where(eq(scheduledCalls.id, id));
  } catch (error) {
    wrapDbError("deleteScheduledCallRecord", error);
  }
}

function deriveRtcSealKey(anchorPrivateJwk: JsonWebKey): Buffer {
  const seed = JSON.stringify({
    d: anchorPrivateJwk.d || "",
    x: anchorPrivateJwk.x || "",
    y: anchorPrivateJwk.y || "",
    purpose: "wa_rtc_secrets_seal_v1",
  });
  return crypto.createHash("sha256").update(seed).digest();
}

function sealRtcConfig(cfg: ServerRtcSecretsConfig, anchorPrivateJwk: JsonWebKey): string {
  const key = deriveRtcSealKey(anchorPrivateJwk);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plain = Buffer.from(JSON.stringify(cfg), "utf8");
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    v: 1,
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    ct: encrypted.toString("base64"),
  });
}

function unsealRtcConfig(sealed: string, anchorPrivateJwk: JsonWebKey): ServerRtcSecretsConfig | null {
  try {
    const parsed = JSON.parse(sealed) as { v?: number; iv?: string; tag?: string; ct?: string };
    if (!parsed?.iv || !parsed?.tag || !parsed?.ct) return null;
    const key = deriveRtcSealKey(anchorPrivateJwk);
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(parsed.iv, "base64")
    );
    decipher.setAuthTag(Buffer.from(parsed.tag, "base64"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(parsed.ct, "base64")),
      decipher.final(),
    ]);
    const cfg = JSON.parse(plain.toString("utf8")) as Partial<ServerRtcSecretsConfig>;
    return {
      cfTurnKeyId: String(cfg.cfTurnKeyId || ""),
      cfTurnApiToken: String(cfg.cfTurnApiToken || ""),
      turnUrls: String(cfg.turnUrls || ""),
      turnSecret: String(cfg.turnSecret || ""),
      sfuUrl: String(cfg.sfuUrl || ""),
      updatedAt: Number(cfg.updatedAt || Date.now()),
    };
  } catch {
    return null;
  }
}

export async function loadOrInitRtcSecretsConfig(
  anchorKeyPair: StoredKeyPair
): Promise<ServerRtcSecretsConfig> {
  try {
    const rows = await db.select().from(appConfig).where(eq(appConfig.id, "rtc_secrets"));
    if (rows.length > 0 && rows[0].developerPasswordHash) {
      const unsealed = unsealRtcConfig(rows[0].developerPasswordHash, anchorKeyPair.privateKeyJwk);
      if (unsealed) {
        if (!unsealed.turnSecret) {
          unsealed.turnSecret = crypto.randomBytes(32).toString("hex");
          unsealed.updatedAt = Date.now();
          await saveRtcSecretsConfig(unsealed, anchorKeyPair);
        }
        return unsealed;
      }
    }
    const fresh: ServerRtcSecretsConfig = {
      cfTurnKeyId: "",
      cfTurnApiToken: "",
      turnUrls: "",
      turnSecret: crypto.randomBytes(32).toString("hex"),
      sfuUrl: "",
      updatedAt: Date.now(),
    };
    await saveRtcSecretsConfig(fresh, anchorKeyPair);
    return fresh;
  } catch (error) {
    wrapDbError("loadOrInitRtcSecretsConfig", error);
  }
}

export async function saveRtcSecretsConfig(
  cfg: ServerRtcSecretsConfig,
  anchorKeyPair: StoredKeyPair
): Promise<void> {
  try {
    const sealed = sealRtcConfig(cfg, anchorKeyPair.privateKeyJwk);
    const existing = await db.select().from(appConfig).where(eq(appConfig.id, "rtc_secrets"));
    if (existing.length === 0) {
      await db
        .insert(appConfig)
        .values({
          id: "rtc_secrets",
          anchorPublicKeyJwk: anchorKeyPair.publicKeyJwk,
          anchorPrivateKeyJwk: { kty: "EC", crv: "P-256" },
          vapidPublicKey: "",
          vapidPrivateKey: "",
          developerPasswordHash: sealed,
          settings: DEFAULT_APP_SETTINGS,
          globalAnnouncement: null,
        })
        .onConflictDoNothing({ target: appConfig.id });
    }
    await db
      .update(appConfig)
      .set({
        developerPasswordHash: sealed,
        updatedAt: new Date(),
      })
      .where(eq(appConfig.id, "rtc_secrets"));
  } catch (error) {
    wrapDbError("saveRtcSecretsConfig", error);
  }
}

