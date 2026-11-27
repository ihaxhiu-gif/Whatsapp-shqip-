import {
  bigint,
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export interface DbEncryptedEnvelope {
  algo: "ECDH-P256-AES-256-GCM";
  ivB64: string;
  cipherTextB64: string;
  senderPubJwk: JsonWebKey;
}

export interface DbGroupRole {
  id: string;
  name: string;
  color: string;
  permissions: number;
}

export interface DbStickerItem {
  id: string;
  label: string;
  emoji?: string;
  dataUrl?: string;
}

export interface DbPollOption {
  id: string;
  text: string;
  votes: string[];
}

export interface DbPollData {
  id: string;
  question: string;
  allowMultiple?: boolean;
  options: DbPollOption[];
  closed?: boolean;
}

export interface DbStoryComment {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  text: string;
  time: string;
  createdAt: number;
}

export interface DbAppSettings {
  maintenanceMode: boolean;
  allowNewRegistrations: boolean;
  maxMediaSizeMb: number;
  mediaRetentionDays: number;
  maxGroupCallParticipants: number;
}

export interface DbGlobalAnnouncement {
  id: string;
  title: string;
  message: string;
  severity: "info" | "warning" | "critical";
  createdAt: number;
  createdBy: string;
}

export const DEFAULT_APP_SETTINGS: DbAppSettings = {
  maintenanceMode: false,
  allowNewRegistrations: true,
  maxMediaSizeMb: 25,
  mediaRetentionDays: 30,
  maxGroupCallParticipants: 20,
};

export const appConfig = pgTable("app_config", {
  id: text("id").primaryKey(),
  anchorPublicKeyJwk: jsonb("anchor_public_key_jwk").$type<JsonWebKey>().notNull(),
  anchorPrivateKeyJwk: jsonb("anchor_private_key_jwk").$type<JsonWebKey>().notNull(),
  vapidPublicKey: text("vapid_public_key").notNull(),
  vapidPrivateKey: text("vapid_private_key").notNull(),
  developerPasswordHash: text("developer_password_hash"),
  settings: jsonb("settings").$type<DbAppSettings>().notNull().default(DEFAULT_APP_SETTINGS),
  globalAnnouncement: jsonb("global_announcement").$type<DbGlobalAnnouncement | null>(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  uid: text("uid").unique(),
  email: text("email"),
  username: text("username").notNull().unique(),
  name: text("name").notNull(),
  initials: text("initials").notNull(),
  color: text("color").notNull(),
  avatarUrl: text("avatar_url"),
  bio: text("bio").notNull().default("Përdorues WhatsApp E2EE"),
  deviceId: text("device_id"),
  publicKeyJwk: jsonb("public_key_jwk").$type<JsonWebKey>().notNull(),
  lastSeen: text("last_seen").notNull().default("në linjë"),
  isBanned: boolean("is_banned").notNull().default(false),
  banReason: text("ban_reason"),
  bannedAt: bigint("banned_at", { mode: "number" }),
  recoveryPinHash: text("recovery_pin_hash"),
  keyBackupEncrypted: text("key_backup_encrypted"),
  passwordHash: text("password_hash"),
  vaultPinHash: text("vault_pin_hash"),
  hiddenChatIds: jsonb("hidden_chat_ids").$type<string[]>().notNull().default([]),
  chatFolders: jsonb("chat_folders").$type<Record<string, string>>().notNull().default({}),
  autoReplyEnabled: boolean("auto_reply_enabled").notNull().default(false),
  autoReplyMessage: text("auto_reply_message")
    .notNull()
    .default("Për momentin jam jashtë linje, do t'ju përgjigjem sa më shpejt."),
  appLockEnabled: boolean("app_lock_enabled").notNull().default(false),
  appLockPinHash: text("app_lock_pin_hash"),
  appLockMode: text("app_lock_mode").notNull().default("both"),
  appLockOnEveryOpen: boolean("app_lock_on_every_open").notNull().default(true),
  webauthnCredentialId: text("webauthn_credential_id"),
  displayNameChangedAt: bigint("display_name_changed_at", { mode: "number" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const authSessions = pgTable("auth_sessions", {
  token: text("token").primaryKey(),
  username: text("username").notNull(),
  displayName: text("display_name").notNull(),
  deviceId: text("device_id").notNull(),
  isDeveloper: boolean("is_developer").notNull().default(false),
  firebaseUid: text("firebase_uid"),
  expiresAt: bigint("expires_at", { mode: "number" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const pushSubscriptions = pgTable("push_subscriptions", {
  id: serial("id").primaryKey(),
  username: text("username").notNull(),
  endpoint: text("endpoint").notNull().unique(),
  expirationTime: bigint("expiration_time", { mode: "number" }),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const nativePushTokens = pgTable("native_push_tokens", {
  id: serial("id").primaryKey(),
  username: text("username").notNull(),
  platform: text("platform").notNull(),
  token: text("token").notNull().unique(),
  deviceId: text("device_id"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const chats = pgTable("chats", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  username: text("username").notNull(),
  participants: jsonb("participants").$type<string[]>().notNull(),
  initials: text("initials").notNull(),
  color: text("color").notNull(),
  isGroup: boolean("is_group").notNull().default(false),
  parentChatId: text("parent_chat_id"),
  topicId: text("topic_id"),
  pinnedMessageId: text("pinned_message_id"),
  pinnedMessageIds: jsonb("pinned_message_ids").$type<string[]>().notNull().default([]),
  roles: jsonb("roles").$type<DbGroupRole[]>().notNull().default([]),
  memberRoles: jsonb("member_roles").$type<Record<string, string>>().notNull().default({}),
  createdBy: text("created_by"),
  requestStatus: text("request_status"),
  requestedBy: text("requested_by"),
  requestedTo: text("requested_to"),
  pendingInviteUsers: jsonb("pending_invite_users").$type<string[]>().notNull().default([]),
  disappearMode: text("disappear_mode").notNull().default("never"),
  hiddenForUsers: jsonb("hidden_for_users").$type<Record<string, boolean>>().notNull().default({}),
  clearedAtByUser: jsonb("cleared_at_by_user").$type<Record<string, number>>().notNull().default({}),
  isSystemChat: boolean("is_system_chat").notNull().default(false),
  statusText: text("status_text").notNull().default(""),
  unreadBy: jsonb("unread_by").$type<Record<string, number>>().notNull().default({}),
  lastTime: text("last_time").notNull(),
  lastActivityAt: bigint("last_activity_at", { mode: "number" }).notNull(),
});

export const messages = pgTable("messages", {
  id: text("id").primaryKey(),
  chatId: text("chat_id")
    .references(() => chats.id, { onDelete: "cascade" })
    .notNull(),
  senderUsername: text("sender_username").notNull(),
  senderName: text("sender_name").notNull(),
  senderType: text("sender_type").notNull().default("user"),
  type: text("type").notNull().default("text"),
  time: text("time").notNull(),
  dateLabel: text("date_label").notNull().default("Sot"),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
  editedAt: bigint("edited_at", { mode: "number" }),
  expiresAt: bigint("expires_at", { mode: "number" }),
  status: text("status").notNull().default("sent"),
  reactions: jsonb("reactions").$type<Array<{ emoji: string; user: string }>>().notNull().default([]),
  starredBy: jsonb("starred_by").$type<Record<string, boolean>>().notNull().default({}),
  pollData: jsonb("poll_data").$type<DbPollData | null>(),
  silent: boolean("silent").notNull().default(false),
  viewOnce: boolean("view_once").notNull().default(false),
  viewOnceOpenedBy: jsonb("view_once_opened_by").$type<Record<string, number>>().notNull().default({}),
  readBy: jsonb("read_by").$type<Record<string, number>>().notNull().default({}),
  deletedForEveryone: boolean("deleted_for_everyone").notNull().default(false),
  deletedForUsers: jsonb("deleted_for_users").$type<Record<string, boolean>>().notNull().default({}),
  encrypted: jsonb("encrypted").$type<DbEncryptedEnvelope | null>(),
  encryptedByRecipient: jsonb("encrypted_by_recipient").$type<Record<string, DbEncryptedEnvelope> | null>(),
  anchorEncrypted: jsonb("anchor_encrypted").$type<DbEncryptedEnvelope | null>(),
  isInternalDevNote: boolean("is_internal_dev_note").notNull().default(false),
});

export const voiceChannels = pgTable("voice_channels", {
  id: text("id").primaryKey(),
  chatId: text("chat_id")
    .references(() => chats.id, { onDelete: "cascade" })
    .notNull(),
  name: text("name").notNull(),
  topicId: text("topic_id"),
  createdBy: text("created_by").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export const stickerPacks = pgTable("sticker_packs", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  authorUsername: text("author_username").notNull(),
  stickers: jsonb("stickers").$type<DbStickerItem[]>().notNull().default([]),
  isPublic: boolean("is_public").notNull().default(true),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export const mediaBlobs = pgTable("media_blobs", {
  id: text("id").primaryKey(),
  dataB64: text("data_b64").notNull(),
  byteLength: integer("byte_length").notNull(),
  contentHash: text("content_hash"),
  mimeType: text("mime_type"),
  lastAccessedAt: bigint("last_accessed_at", { mode: "number" }),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export const stories = pgTable("stories", {
  id: text("id").primaryKey(),
  authorUsername: text("author_username").notNull(),
  author: text("author").notNull(),
  text: text("text").notNull(),
  mediaType: text("media_type").notNull().default("text"),
  mediaUrl: text("media_url"),
  musicTitle: text("music_title"),
  musicArtist: text("music_artist"),
  bgColor: text("bg_color"),
  pollData: jsonb("poll_data").$type<DbPollData | null>(),
  comments: jsonb("comments").$type<DbStoryComment[]>().notNull().default([]),
  time: text("time").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export const feedbacks = pgTable("feedbacks", {
  id: text("id").primaryKey(),
  username: text("username").notNull(),
  displayName: text("display_name").notNull(),
  category: text("category").notNull(),
  message: text("message").notNull(),
  time: text("time").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export const reports = pgTable("reports", {
  id: text("id").primaryKey(),
  reporterUsername: text("reporter_username").notNull(),
  targetUsername: text("target_username").notNull(),
  chatId: text("chat_id"),
  messageId: text("message_id"),
  reason: text("reason").notNull(),
  details: text("details").notNull().default(""),
  status: text("status").notNull().default("pending"),
  resolvedBy: text("resolved_by"),
  resolutionNote: text("resolution_note"),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export const adminAuditLogs = pgTable("admin_audit_logs", {
  id: text("id").primaryKey(),
  actorUsername: text("actor_username").notNull(),
  action: text("action").notNull(),
  target: text("target").notNull(),
  details: text("details").notNull().default(""),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export const scheduledCalls = pgTable("scheduled_calls", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  chatId: text("chat_id").notNull(),
  title: text("title").notNull(),
  callType: text("call_type").notNull().default("video"),
  scheduledFor: bigint("scheduled_for", { mode: "number" }).notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});
