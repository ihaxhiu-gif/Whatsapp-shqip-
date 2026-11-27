export type MessageType =
  | "text"
  | "photo"
  | "video"
  | "voice"
  | "doc"
  | "call"
  | "sticker"
  | "poll"
  | "location";

export type MessageStatus = "pending" | "sent" | "delivered" | "read";

export type DisappearMode = "never" | "1m" | "1h" | "12h" | "24h" | "7d";

export type ChatRequestStatus = "pending" | "accepted" | "declined";

export type ChatFolderId = "all" | "unread" | "requests" | "favorites" | "familje" | "pune" | "miq" | "rendesishme";

export interface EncryptedEnvelope {
  algo: "ECDH-P256-AES-256-GCM";
  ivB64: string;
  cipherTextB64: string;
  senderPubJwk: JsonWebKey;
}

export type SocialVideoPlatform =
  | "tiktok"
  | "instagram"
  | "facebook"
  | "youtube"
  | "x"
  | "other";

export type VideoAspectFormat = "original" | "9:16" | "1:1" | "16:9";

export interface SocialVideoMeta {
  platform: SocialVideoPlatform;
  originalUrl: string;
  resolvedUrl?: string;
  embedUrl?: string;
  title?: string;
  author?: string;
  thumbnailUrl?: string;
}

export interface StickerItem {
  id: string;
  label: string;
  emoji?: string;
  dataUrl?: string;
}

export interface StickerPack {
  id: string;
  name: string;
  authorUsername: string;
  stickers: StickerItem[];
  isPublic?: boolean;
  createdAt: number;
}

export interface PollOption {
  id: string;
  text: string;
  votes: string[];
}

export interface PollData {
  id: string;
  question: string;
  allowMultiple?: boolean;
  options: PollOption[];
  closed?: boolean;
}

export interface LocationPayload {
  lat: number;
  lng: number;
  accuracy?: number;
  label?: string;
  isLive?: boolean;
  liveSessionId?: string;
  durationMinutes?: 15 | 60 | 480;
  expiresAt?: number;
  updatedAt?: number;
  stopped?: boolean;
}

export interface StoryComment {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  text: string;
  time: string;
  createdAt: number;
}

export interface AppSettings {
  maintenanceMode: boolean;
  allowNewRegistrations: boolean;
  maxMediaSizeMb: number;
  mediaRetentionDays: number;
  maxGroupCallParticipants: number;
}

export interface GlobalAnnouncement {
  id: string;
  title: string;
  message: string;
  severity: "info" | "warning" | "critical";
  createdAt: number;
  createdBy: string;
}

export interface ReportItem {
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

export interface AuditLogItem {
  id: string;
  actorUsername: string;
  action: string;
  target: string;
  details: string;
  createdAt: number;
}

export interface GroupRole {
  id: string;
  name: string;
  color: string;
  permissions: number;
}

export interface VoiceChannel {
  id: string;
  chatId: string;
  name: string;
  topicId?: string | null;
  createdBy: string;
  createdAt: number;
}

export interface VoiceParticipantState {
  username: string;
  displayName: string;
  initials: string;
  color: string;
  avatarUrl?: string | null;
  muted: boolean;
  deafened: boolean;
  speaking: boolean;
  screenSharing: boolean;
  canSpeak: boolean;
}

export interface MessagePayloadPlain {
  text?: string;
  caption?: string;
  editedText?: string;
  transcript?: string;
  location?: LocationPayload;
  poll?: PollData;
  mediaUrl?: string;
  mediaId?: string;
  fileKeyB64?: string;
  fileIvB64?: string;
  mimeType?: string;
  fileName?: string;
  duration?: string;
  callType?: "audio" | "video";
  mentions?: string[];
  socialVideo?: SocialVideoMeta;
  forwardedFrom?: string;
  aspectFormat?: VideoAspectFormat;
  clipTitle?: string;
  viewOnce?: boolean;
  isGif?: boolean;
  gifUrl?: string;
  sticker?: {
    packId: string;
    packName?: string;
    stickerId: string;
    label: string;
    emoji?: string;
    dataUrl?: string;
  };
  replyTo?: {
    id: string;
    author: string;
    text: string;
  } | null;
}

export interface MessageReaction {
  emoji: string;
  user: string;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  senderUsername: string;
  senderName: string;
  senderType?: "user" | "system_note";
  type: MessageType;
  time: string;
  dateLabel: string;
  createdAt: number;
  editedAt?: number | null;
  expiresAt?: number | null;
  status: MessageStatus;
  reactions: MessageReaction[];
  starredBy?: Record<string, boolean>;
  pollData?: PollData | null;
  silent?: boolean;
  viewOnce?: boolean;
  viewOnceOpenedBy?: Record<string, number>;
  readBy?: Record<string, number>;
  deletedForEveryone?: boolean;
  deletedForUsers?: Record<string, boolean>;
  encrypted?: EncryptedEnvelope;
  encryptedByRecipient?: Record<string, EncryptedEnvelope>;
  anchorEncrypted?: EncryptedEnvelope;
  decrypted?: MessagePayloadPlain;
  localPlaintext?: MessagePayloadPlain;
  isInternalDevNote?: boolean;
}

export interface DirectoryUser {
  username: string;
  name: string;
  initials: string;
  color: string;
  avatarUrl?: string | null;
  bio: string;
  publicKeyJwk?: JsonWebKey;
  online?: boolean;
  lastSeen?: string;
  deviceId?: string | null;
  isBanned?: boolean;
  banReason?: string | null;
  bannedAt?: number | null;
}

export interface ChatRoom {
  id: string;
  name: string;
  username: string;
  participants: string[];
  initials: string;
  color: string;
  avatarUrl?: string | null;
  isGroup?: boolean;
  parentChatId?: string | null;
  topicId?: string | null;
  pinnedMessageId?: string | null;
  pinnedMessageIds?: string[];
  roles?: GroupRole[];
  memberRoles?: Record<string, string>;
  createdBy?: string;
  requestStatus?: ChatRequestStatus;
  requestedBy?: string;
  requestedTo?: string;
  pendingInviteUsers?: string[];
  disappearMode?: DisappearMode;
  hiddenForUsers?: Record<string, boolean>;
  isSystemChat: boolean;
  statusText: string;
  unreadBy: Record<string, number>;
  lastTime: string;
  lastActivityAt: number;
  messages: ChatMessage[];
}

export interface StoryItem {
  id: string;
  authorUsername: string;
  author: string;
  avatarUrl?: string | null;
  text: string;
  mediaType?: "text" | "photo" | "video" | "music" | "poll";
  mediaUrl?: string | null;
  musicTitle?: string | null;
  musicArtist?: string | null;
  bgColor?: string | null;
  pollData?: PollData | null;
  comments?: StoryComment[];
  time: string;
  createdAt: number;
}

export interface FeedbackItem {
  id: string;
  username: string;
  displayName: string;
  category: "Sugjerim" | "Problem" | "Përmirësim";
  message: string;
  time: string;
  createdAt: number;
}

export interface UserSession {
  displayName: string;
  username: string;
  initials: string;
  avatarUrl?: string | null;
  isDeveloper: boolean;
  deviceId: string;
  token: string;
  publicKeyJwk: JsonWebKey;
  hasVaultPin?: boolean;
  hiddenChatIds?: string[];
  chatFolders?: Record<string, string>;
  autoReplyEnabled?: boolean;
  autoReplyMessage?: string;
  appLockEnabled?: boolean;
  appLockMode?: "pin" | "biometric" | "both";
  appLockOnEveryOpen?: boolean;
  webauthnCredentialId?: string | null;
  displayNameChangedAt?: number | null;
  nextDisplayNameChangeAt?: number | null;
}

export type CallQualityMode = "auto" | "saver" | "hd";

export interface CallTelemetryStats {
  rttMs: number;
  packetLossPct: number;
  bitrateKbps: number;
  resolutionLabel: string;
}

export interface ScheduledCallItem {
  id: string;
  code: string;
  chatId: string;
  title: string;
  callType: "audio" | "video";
  scheduledFor: number;
  createdBy: string;
  createdAt: number;
}

export interface ActiveCallInfoDev {
  callId: string;
  chatId: string;
  chatName: string;
  isGroup: boolean;
  callType: "audio" | "video";
  fromUsername: string;
  fromName: string;
  targets: string[];
  joinedParticipants: string[];
  inviteCode?: string;
  createdAt: number;
}

export interface PopupNotification {
  id: string;
  kind: "message" | "story" | "call" | "request";
  chatId?: string;
  senderName: string;
  senderUsername: string;
  initials: string;
  color: string;
  avatarUrl?: string | null;
  title: string;
  body: string;
  time: string;
  callType?: "audio" | "video";
  callId?: string;
}
