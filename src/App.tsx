import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LoginScreen } from "./components/LoginScreen.tsx";
import { Sidebar, type SidebarFilterId } from "./components/Sidebar.tsx";
import { ChatPane } from "./components/ChatPane.tsx";
import { PopupNotifications } from "./components/PopupNotifications.tsx";
import { IncomingCallScreen } from "./components/IncomingCallScreen.tsx";
import type { IncomingCallOffer } from "./components/IncomingCallScreen.tsx";
import { HiddenVaultModal } from "./components/HiddenVaultModal.tsx";
import { AppLockOverlay } from "./components/AppLockOverlay.tsx";
import type { VoiceMediaPayload, VoiceSignalPayload } from "./components/VoiceChannelBar.tsx";
import type { CallMediaEvent, CallSignalEvent, DevTapEvent } from "./components/CallModal.tsx";
import {
  CallsTabView,
  SettingsTabView,
  UpdatesTabView,
  WhatsAppMobileBottomNav,
  WhatsAppNavRail,
  type RichStoryPayload,
  type WhatsAppNavTab,
} from "./components/WhatsAppTabViews.tsx";
import {
  ChatInfoModal,
  CreateGroupModal,
  FeedbackModal,
  GroupSeenByModal,
  MediaViewerModal,
  NewChatRequestModal,
  ProfileModal,
  ScheduleCallModal,
  StoriesModal,
  type ViewerMediaPayload,
} from "./components/Modals.tsx";
import { OfflineIndicator, PWAUpdateBanner } from "./components/PWAInstallModal.tsx";
import {
  decryptEnvelopeWithKey,
  decryptKeyPairBackup,
  encryptBinaryMedia,
  encryptKeyPairBackup,
  encryptPayloadWithKey,
  getOrCreateIdentityKeyPair,
} from "./crypto/e2ee.ts";
import {
  getSavedRingtoneId,
  installAudioAutoUnlock,
  playCallRingtone,
  playMessageChime,
  previewRingtone,
  saveRingtoneId,
  unlockSharedCallAudio,
  type RingtoneId,
} from "./utils/sound.ts";
import {
  checkNativeFullScreenIntentPermission,
  initNativeCallBridge,
  isCapacitorNative,
  requestNativeFullScreenIntentPermission,
  setNativeCallLockScreenMode,
  setNativeScreenProtection,
  stopNativeIncomingRinging,
  subscribeNativeScreenshotAttempt,
  type FullScreenIntentPermissionStatus,
} from "./utils/nativeCalls.ts";
import { apiUrl, wsUrl } from "./utils/apiConfig.ts";
import { detectSocialVideoPlatform, extractFirstUrl } from "./utils/socialVideo.ts";
import {
  formatTimeNow,
  getDisappearLabel,
  getMessagePreview,
  loadChatDrafts,
  urlBase64ToUint8Array,
} from "./utils/chatHelpers.ts";

const LazyCallModal = lazy(() =>
  import("./components/CallModal.tsx").then((m) => ({ default: m.CallModal }))
);
const LazyForwardModal = lazy(() =>
  import("./components/ForwardModal.tsx").then((m) => ({ default: m.ForwardModal }))
);
const LazySocialVideoModal = lazy(() =>
  import("./components/ForwardModal.tsx").then((m) => ({ default: m.SocialVideoModal }))
);
const LazyQRInviteModal = lazy(() =>
  import("./components/QRInviteModal.tsx").then((m) => ({ default: m.QRInviteModal }))
);
const LazyDeveloperAdminModal = lazy(() =>
  import("./components/DeveloperAdminModal.tsx").then((m) => ({
    default: m.DeveloperAdminModal,
  }))
);

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
  { urls: "stun:stun3.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];
import type {
  ActiveCallInfoDev,
  ChatMessage,
  ChatRoom,
  DirectoryUser,
  DisappearMode,
  EncryptedEnvelope,
  FeedbackItem,
  GlobalAnnouncement,
  GroupRole,
  LocationPayload,
  MessagePayloadPlain,
  MessageType,
  PollData,
  PopupNotification,
  ScheduledCallItem,
  StickerItem,
  StickerPack,
  StoryItem,
  UserSession,
  VideoAspectFormat,
  VoiceChannel,
  VoiceParticipantState,
} from "./types.ts";

const STORAGE_KEYS = {
  DEVICE_ID: "wa_demo_device_id_v1",
  PROFILE: "wa_demo_profile_v2",
  THEME: "wa_demo_theme_v1",
  SOUND: "wa_demo_sound_v1",
};

const DISAPPEAR_DURATION_MS: Record<string, number> = {
  "1m": 60_000,
  "1h": 3_600_000,
  "12h": 43_200_000,
  "24h": 86_400_000,
  "7d": 604_800_000,
};

const TOPIC_SORT_ORDER: Record<string, number> = {
  general: 0,
  media: 1,
  announcements: 2,
  support: 3,
};

function getOrCreateDeviceId(): string {
  try {
    let id = localStorage.getItem(STORAGE_KEYS.DEVICE_ID);
    if (!id) {
      const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
      id = `DEV-${rand}-${Date.now().toString(36).toUpperCase().slice(-4)}`;
      localStorage.setItem(STORAGE_KEYS.DEVICE_ID, id);
    }
    return id;
  } catch {
    return `DEV-MEM-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  }
}

// formatTimeNow & urlBase64ToUint8Array imported from ./utils/chatHelpers.ts

function arraysEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

async function subscribeBrowserToWebPush(token: string): Promise<boolean> {
  if (
    !token ||
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  ) {
    return false;
  }
  try {
    const keyResp = await fetch(apiUrl("/api/push/vapid-public-key"));
    if (!keyResp.ok) return false;
    const { publicKey } = (await keyResp.json()) as { publicKey?: string };
    if (!publicKey) return false;
    const expectedKeyBytes = urlBase64ToUint8Array(publicKey);

    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();

    if (sub && sub.options?.applicationServerKey) {
      const currentBytes = new Uint8Array(sub.options.applicationServerKey);
      if (!arraysEqualBytes(currentBytes, expectedKeyBytes)) {
        await sub.unsubscribe().catch(() => {});
        sub = null;
      }
    }

    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: expectedKeyBytes,
      });
    }

    const resp = await fetch(apiUrl("/api/push/subscribe"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ subscription: sub.toJSON() }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

// getMessagePreview imported from ./utils/chatHelpers.ts

type ForwardState =
  | { open: false }
  | { open: true; kind: "message"; msg: ChatMessage; preview: string }
  | {
      open: true;
      kind: "captured";
      mediaKind: "photo" | "video";
      file: Blob;
      meta: {
        fileName?: string;
        caption?: string;
        duration?: string;
        mimeType: string;
        aspectFormat?: VideoAspectFormat;
        clipTitle?: string;
        viewOnce?: boolean;
      };
      preview: string;
    };

export default function App() {
  const [deviceId] = useState<string>(() => getOrCreateDeviceId());
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.THEME) === "dark";
    } catch {
      return false;
    }
  });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.SOUND) !== "false";
    } catch {
      return true;
    }
  });
  const [selectedRingtone, setSelectedRingtone] = useState<RingtoneId>(() => getSavedRingtoneId());

  const [session, setSession] = useState<UserSession | null>(null);
  const [bootingSession, setBootingSession] = useState<boolean>(true);
  const [loginLoading, setLoginLoading] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginCanRecover, setLoginCanRecover] = useState<boolean>(false);

  const [chats, setChats] = useState<ChatRoom[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<DirectoryUser[]>([]);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());
  const [deviceRegistry, setDeviceRegistry] = useState<Record<string, string>>({});
  const [stickerPacks, setStickerPacks] = useState<StickerPack[]>([]);
  const [voiceChannels, setVoiceChannels] = useState<VoiceChannel[]>([]);
  const [voiceParticipantsByChannel, setVoiceParticipantsByChannel] = useState<
    Record<string, VoiceParticipantState[]>
  >({});

  const [activeNavTab, setActiveNavTab] = useState<WhatsAppNavTab>("chats");
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [filter, setFilter] = useState<SidebarFilterId>("all");
  const [mobileChatOpen, setMobileChatOpen] = useState<boolean>(false);

  const [vaultUnlocked, setVaultUnlocked] = useState<boolean>(false);
  const [vaultModal, setVaultModal] = useState<{ open: boolean; mode: "unlock" | "setup" }>({
    open: false,
    mode: "unlock",
  });
  const [appLocked, setAppLocked] = useState<boolean>(false);

  const [typingByChat, setTypingByChat] = useState<Record<string, string>>({});
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [pendingOutboxCount, setPendingOutboxCount] = useState<number>(0);

  const [popups, setPopups] = useState<PopupNotification[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [incomingCall, setIncomingCall] = useState<IncomingCallOffer | null>(null);

  const [callState, setCallState] = useState<{
    open: boolean;
    role: "caller" | "callee";
    callId: string;
    callType: "audio" | "video";
    chatId: string;
    isGroup?: boolean;
    isSilentObserver?: boolean;
    targetName: string;
    targetInitials: string;
    targetColor: string;
  } | null>(null);
  const [iceServers, setIceServers] = useState<RTCIceServer[]>(DEFAULT_ICE_SERVERS);
  const [storiesOpen, setStoriesOpen] = useState<boolean>(false);
  const [createGroupOpen, setCreateGroupOpen] = useState<boolean>(false);
  const [feedbackOpen, setFeedbackOpen] = useState<boolean>(false);
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);
  const [pendingRequestTarget, setPendingRequestTarget] = useState<DirectoryUser | null>(null);
  const [profileOpen, setProfileOpen] = useState<boolean>(false);
  const [chatInfoModal, setChatInfoModal] = useState<{
    open: boolean;
    initialTab: "details" | "members" | "media" | "files";
    openAddMembers: boolean;
  }>({ open: false, initialTab: "details", openAddMembers: false });
  const [draftsByChat, setDraftsByChat] = useState<Record<string, string>>(() => loadChatDrafts());
  const [qrInviteModal, setQrInviteModal] = useState<{
    open: boolean;
    kind: "user" | "group" | "call";
    targetId?: string;
    targetTitle?: string;
    callType?: "audio" | "video";
  }>({ open: false, kind: "user" });
  const [devConsoleOpen, setDevConsoleOpen] = useState<boolean>(false);
  const [devActiveCalls, setDevActiveCalls] = useState<ActiveCallInfoDev[]>([]);
  const [scheduledCalls, setScheduledCalls] = useState<ScheduledCallItem[]>([]);
  const [seenByModalTarget, setSeenByModalTarget] = useState<{
    chatId: string;
    messageId: string;
  } | null>(null);
  const [scheduleCallModalOpen, setScheduleCallModalOpen] = useState<boolean>(false);
  const [observeVoiceRequest, setObserveVoiceRequest] = useState<{
    channelId: string;
    nonce: number;
  } | null>(null);
  const [activeLiveLocations, setActiveLiveLocations] = useState<
    Record<
      string,
      {
        chatId: string;
        messageId: string;
        expiresAt: number;
        label?: string;
        durationMinutes?: 15 | 60 | 480;
        liveSessionId?: string;
        lastLat: number;
        lastLng: number;
      }
    >
  >({});
  const [nativePermDismissed, setNativePermDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("wa_native_perm_prompted_v1") === "1";
    } catch {
      return false;
    }
  });
  const [globalAnnouncement, setGlobalAnnouncement] = useState<GlobalAnnouncement | null>(null);
  const [dismissedAnnouncementId, setDismissedAnnouncementId] = useState<string | null>(null);
  const [forwardState, setForwardState] = useState<ForwardState>({ open: false });
  const [socialVideoModal, setSocialVideoModal] = useState<{
    open: boolean;
    initialUrl: string;
  }>({ open: false, initialUrl: "" });
  const [viewerMedia, setViewerMedia] = useState<ViewerMediaPayload | null>(null);
  const [webPrivacyBlur, setWebPrivacyBlur] = useState<boolean>(false);
  const [screenshotBlockedNotice, setScreenshotBlockedNotice] = useState<boolean>(false);

  const [browserNotifPermission, setBrowserNotifPermission] = useState<
    NotificationPermission | "unsupported"
  >(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    return Notification.permission;
  });
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushDeviceCounts, setPushDeviceCounts] = useState<{
    webDevices: number;
    nativeDevices: number;
  }>({ webDevices: 0, nativeDevices: 0 });
  const [pushBannerDismissed, setPushBannerDismissed] = useState(false);
  const [ringtoneAudioBlocked, setRingtoneAudioBlocked] = useState(false);
  const [fullScreenIntentStatus, setFullScreenIntentStatus] =
    useState<FullScreenIntentPermissionStatus | null>(null);
  const [isIOSDevice] = useState<boolean>(() => {
    if (typeof navigator === "undefined") return false;
    return /iphone|ipad|ipod/i.test(navigator.userAgent);
  });
  const [isStandalonePWA, setIsStandalonePWA] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(display-mode: standalone)");
    const update = () => {
      setIsStandalonePWA(
        mq.matches || (window.navigator as unknown as { standalone?: boolean }).standalone === true
      );
      if ("Notification" in window) {
        setBrowserNotifPermission(Notification.permission);
      }
    };
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  // Capture cold-start query parameters ONCE before URL cleanup so lock-screen calls never get lost while chats sync
  const initialUrlCallParamsRef = useRef<{
    chatId: string;
    callId?: string;
    callType: "audio" | "video";
    callAction?: string;
    senderName?: string;
    senderInitials?: string;
    senderColor?: string;
  } | null>(
    (() => {
      if (typeof window === "undefined") return null;
      const params = new URLSearchParams(window.location.search);
      const chat = params.get("chat");
      if (!chat) return null;
      return {
        chatId: chat,
        callId: params.get("callId") || undefined,
        callType: params.get("callType") === "video" ? "video" : "audio",
        callAction: params.get("callAction") || undefined,
        senderName: params.get("senderName") || undefined,
        senderInitials: params.get("senderInitials") || undefined,
        senderColor: params.get("senderColor") || undefined,
      };
    })()
  );

  // Security & runtime refs held strictly in memory
  const privateKeyJwkRef = useRef<JsonWebKey | null>(null);
  const anchorPubJwkRef = useRef<JsonWebKey | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const wsAuthedRef = useRef<boolean>(false);
  const callSignalSubscriberRef = useRef<((sig: CallSignalEvent) => void) | null>(null);
  const callMediaSubscriberRef = useRef<((evt: CallMediaEvent) => void) | null>(null);
  const devTapSubscriberRef = useRef<((evt: DevTapEvent) => void) | null>(null);
  const voiceSignalSubscriberRef = useRef<((sig: VoiceSignalPayload) => void) | null>(null);
  const voiceMediaSubscriberRef = useRef<((evt: VoiceMediaPayload) => void) | null>(null);
  const appLockUnlockedOnceRef = useRef<boolean>(false);
  const bufferedCallSignalsRef = useRef<Array<{ sig: CallSignalEvent; ts: number }>>([]);
  const outboxRef = useRef<Array<Record<string, unknown>>>([]);
  const activeChatIdRef = useRef<string | null>(null);
  const sessionRef = useRef<UserSession | null>(null);
  const directoryUsersRef = useRef<DirectoryUser[]>([]);
  const chatsRef = useRef<ChatRoom[]>([]);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  const selectedRingtoneRef = useRef<RingtoneId>(selectedRingtone);
  const stopRingtoneRef = useRef<(() => void) | null>(null);
  const decryptedCacheRef = useRef<Map<string, MessagePayloadPlain>>(new Map());
  const pushSubscribedRef = useRef<boolean>(false);
  const incomingCallRef = useRef<IncomingCallOffer | null>(incomingCall);
  const pendingCallActionRef = useRef<{
    chatId: string;
    callId: string;
    callType: "audio" | "video";
    callAction: string;
    senderName?: string;
    senderInitials?: string;
    senderColor?: string;
  } | null>(null);
  const pendingOpenChatIdRef = useRef<string | null>(null);
  const performLoginRef = useRef<
    ((
      mode: "login" | "register",
      displayName: string,
      rawUsername: string,
      password?: string,
      resume?: boolean,
      recoveryPin?: string,
      firebaseIdToken?: string
    ) => Promise<void>) | null
  >(null);
  const callStateRef = useRef(callState);
  const viewerMediaRef = useRef(viewerMedia);
  const screenshotBlockedRef = useRef(false);
  const acceptIncomingCallRef = useRef<(offer: IncomingCallOffer) => void>(() => {});
  const declineIncomingCallRef = useRef<(offer: IncomingCallOffer) => void>(() => {});

  activeChatIdRef.current = activeChatId;
  sessionRef.current = session;
  directoryUsersRef.current = directoryUsers;
  chatsRef.current = chats;
  soundEnabledRef.current = soundEnabled;
  selectedRingtoneRef.current = selectedRingtone;
  callStateRef.current = callState;
  incomingCallRef.current = incomingCall;
  viewerMediaRef.current = viewerMedia;

  // Unlock HTML5 <audio> & AudioContext on first user touch so async WS ringtones play loudly
  useEffect(() => installAudioAutoUnlock(), []);

  // Fetch WebRTC ICE server config (STUN + TURN) with session Bearer auth
  useEffect(() => {
    if (!session?.token) {
      setIceServers(DEFAULT_ICE_SERVERS);
      return;
    }
    fetch(apiUrl("/api/rtc-config"), {
      headers: { Authorization: `Bearer ${session.token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { iceServers?: RTCIceServer[] } | null) => {
        if (data?.iceServers && data.iceServers.length > 0) {
          setIceServers(data.iceServers);
        }
      })
      .catch(() => {});
  }, [session?.token]);

  // Theme sync
  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, isDark ? "dark" : "light");
    } catch {
      // ignore
    }
  }, [isDark]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2600);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // OS-level + Web/PWA screenshot & screen-recording protection (bypassed ONLY for @developer)
  useEffect(() => {
    const isProtected = Boolean(session && !session.isDeveloper);
    document.documentElement.classList.toggle("wa-protected-active", isProtected);
    setNativeScreenProtection(isProtected);

    if (!isProtected) {
      screenshotBlockedRef.current = false;
      setScreenshotBlockedNotice(false);
      setWebPrivacyBlur(false);
      return () => {
        document.documentElement.classList.remove("wa-protected-active");
        setNativeScreenProtection(false);
      };
    }

    const closeViewOnceIfOpen = () => {
      const currentViewer = viewerMediaRef.current;
      if (currentViewer?.viewOnce) {
        currentViewer.onViewedCleanup?.();
        setViewerMedia(null);
      }
    };

    const unsubNativeAttempt = subscribeNativeScreenshotAttempt(() => {
      closeViewOnceIfOpen();
      showToast("Screenshot dhe regjistrimi i ekranit janë të ndaluara.");
    });

    const onBlur = () => {
      if (!isCapacitorNative()) {
        closeViewOnceIfOpen();
        setWebPrivacyBlur(true);
      }
    };

    const onVisibility = () => {
      if (document.hidden && !isCapacitorNative()) {
        closeViewOnceIfOpen();
        setWebPrivacyBlur(true);
      }
    };

    const onFocus = () => {
      if (!screenshotBlockedRef.current) {
        setWebPrivacyBlur(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const keyLower = (e.key || "").toLowerCase();
      const isPrintScreen = e.key === "PrintScreen" || e.keyCode === 44;
      const isMacScreenshot =
        (e.metaKey || e.ctrlKey) && e.shiftKey && ["3", "4", "5", "s"].includes(keyLower);
      const isPrint = (e.ctrlKey || e.metaKey) && keyLower === "p";

      if (isPrintScreen || isMacScreenshot || isPrint) {
        e.preventDefault();
        if (isPrintScreen && navigator.clipboard?.writeText) {
          navigator.clipboard.writeText("").catch(() => {});
        }
        closeViewOnceIfOpen();
        screenshotBlockedRef.current = true;
        setScreenshotBlockedNotice(true);
        setWebPrivacyBlur(true);
        showToast("Kapja e ekranit (screenshot / print) nuk lejohet.");
      }
    };

    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("keydown", onKeyDown, true);

    return () => {
      unsubNativeAttempt();
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("keydown", onKeyDown, true);
      document.documentElement.classList.remove("wa-protected-active");
      setNativeScreenProtection(false);
    };
  }, [session?.username, session?.isDeveloper, showToast]);

  const stopIncomingRingtone = useCallback(() => {
    setRingtoneAudioBlocked(false);
    stopNativeIncomingRinging();
    if (stopRingtoneRef.current) {
      stopRingtoneRef.current();
      stopRingtoneRef.current = null;
    }
  }, []);

  const triggerIncomingCallRing = useCallback(
    (offer: IncomingCallOffer) => {
      if (callStateRef.current?.open && callStateRef.current.callId === offer.callId) {
        return;
      }
      if (incomingCallRef.current?.callId === offer.callId) return;
      setRingtoneAudioBlocked(false);
      setIncomingCall(offer);
      if (soundEnabledRef.current) {
        if (stopRingtoneRef.current) {
          stopRingtoneRef.current();
          stopRingtoneRef.current = null;
        }
        const callerTitle = offer.isGroup && offer.chatName ? offer.chatName : offer.senderName;
        stopRingtoneRef.current = playCallRingtone({
          ringtoneId: selectedRingtoneRef.current,
          callerName: callerTitle || "Thirrje hyrëse",
          subtitle:
            offer.callType === "video"
              ? "Video Call hyrës · Zile celulari"
              : "Thirrje hyrëse · Zile celulari",
          onAnswer: () => acceptIncomingCallRef.current(offer),
          onDecline: () => declineIncomingCallRef.current(offer),
          onAutoplayBlocked: (blocked) => setRingtoneAudioBlocked(blocked),
        });
      }
    },
    []
  );

  const handleUnlockRingtoneAudio = useCallback(() => {
    unlockSharedCallAudio();
    setRingtoneAudioBlocked(false);
    const current = incomingCallRef.current;
    if (current && soundEnabledRef.current) {
      if (stopRingtoneRef.current) {
        stopRingtoneRef.current();
        stopRingtoneRef.current = null;
      }
      const callerTitle = current.isGroup && current.chatName ? current.chatName : current.senderName;
      stopRingtoneRef.current = playCallRingtone({
        ringtoneId: selectedRingtoneRef.current,
        callerName: callerTitle || "Thirrje hyrëse",
        subtitle:
          current.callType === "video"
            ? "Video Call hyrës · Zile celulari"
            : "Thirrje hyrëse · Zile celulari",
        onAnswer: () => acceptIncomingCallRef.current(current),
        onDecline: () => declineIncomingCallRef.current(current),
        onAutoplayBlocked: (blocked) => setRingtoneAudioBlocked(blocked),
      });
    }
  }, []);

  const pushPopup = useCallback((notif: PopupNotification) => {
    setPopups((prev) => [notif, ...prev].slice(0, 4));
    if (notif.kind !== "call") {
      setTimeout(() => {
        setPopups((prev) => prev.filter((p) => p.id !== notif.id));
      }, 6000);
    }
    if (
      typeof document !== "undefined" &&
      document.hidden &&
      "Notification" in window &&
      Notification.permission === "granted" &&
      !pushSubscribedRef.current
    ) {
      const isCallNotif = notif.kind === "call";
      const osTitle = isCallNotif ? notif.title : "WhatsApp Shqip";
      const osBody = isCallNotif
        ? notif.senderUsername && notif.senderUsername !== "Kasafortë"
          ? `${notif.senderUsername}: ${notif.body}`
          : notif.body
        : "";
      const osTag = isCallNotif
        ? notif.chatId
          ? `call_${notif.chatId}`
          : notif.id
        : "wa_shqip_msg_privacy";
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.ready
          .then((reg) =>
            reg.showNotification(osTitle, {
              body: osBody,
              icon: "/pwa-192x192.png",
              badge: "/pwa-192x192.png",
              tag: osTag,
              data: { chatId: isCallNotif ? notif.chatId || "" : "" },
            })
          )
          .catch(() => {});
      } else {
        try {
          new Notification(osTitle, {
            body: osBody,
            icon: "/pwa-192x192.png",
            tag: osTag,
          });
        } catch {
          // ignore
        }
      }
    }
  }, []);

  const dismissPopup = useCallback((id: string) => {
    setPopups((prev) => prev.filter((p) => p.id !== id));
  }, []);

  // Decrypt a single message for the active session
  const decryptMessageForSession = useCallback(
    async (
      msg: ChatMessage,
      chat: ChatRoom,
      sess: UserSession,
      usersList: DirectoryUser[]
    ): Promise<ChatMessage> => {
      if (msg.deletedForEveryone && !sess.isDeveloper) return msg;
      if (msg.decrypted) return msg;
      const cachedPlain = decryptedCacheRef.current.get(msg.id);
      if (cachedPlain) return { ...msg, decrypted: cachedPlain };

      const myPriv = privateKeyJwkRef.current;
      if (!myPriv) return msg;

      let plain: MessagePayloadPlain | null = null;

      if (sess.isDeveloper) {
        if (msg.anchorEncrypted) {
          plain = await decryptEnvelopeWithKey(
            msg.anchorEncrypted,
            myPriv,
            msg.anchorEncrypted.senderPubJwk
          );
        } else if (msg.encrypted) {
          plain = await decryptEnvelopeWithKey(
            msg.encrypted,
            myPriv,
            msg.encrypted.senderPubJwk
          );
        }
      } else {
        const perRecipient = msg.encryptedByRecipient?.[sess.username];
        if (perRecipient) {
          plain = await decryptEnvelopeWithKey(
            perRecipient,
            myPriv,
            perRecipient.senderPubJwk
          );
        } else if (msg.encrypted) {
          if (msg.senderUsername === sess.username) {
            const peerUsername = chat.participants.find((p) => p !== sess.username);
            const peer = usersList.find((u) => u.username === peerUsername);
            if (peer?.publicKeyJwk) {
              plain = await decryptEnvelopeWithKey(msg.encrypted, myPriv, peer.publicKeyJwk);
            }
          } else {
            plain = await decryptEnvelopeWithKey(
              msg.encrypted,
              myPriv,
              msg.encrypted.senderPubJwk
            );
          }
        }
      }

      if (plain) {
        decryptedCacheRef.current.set(msg.id, plain);
        return { ...msg, decrypted: plain };
      }
      return msg;
    },
    []
  );

  // Sync full state from server
  const syncFromServer = useCallback(
    async (sess: UserSession) => {
      const resp = await fetch(apiUrl("/api/sync"), {
        headers: { Authorization: `Bearer ${sess.token}` },
      });
      if (!resp.ok) return;
      const data = await resp.json();

      if (data.anchorPublicKeyJwk) {
        anchorPubJwkRef.current = data.anchorPublicKeyJwk;
      }

      const usersList: DirectoryUser[] = data.users || [];
      setDirectoryUsers(usersList);
      setStories(data.stories || []);
      setOnlineUsers(new Set<string>(data.onlineUsers || []));
      if (data.deviceRegistry) {
        setDeviceRegistry(data.deviceRegistry);
      }
      if (Array.isArray(data.feedbacks)) {
        setFeedbacks(data.feedbacks);
      }
      if (Array.isArray(data.voiceChannels)) {
        setVoiceChannels(data.voiceChannels);
      }
      if (data.voiceParticipants && typeof data.voiceParticipants === "object") {
        setVoiceParticipantsByChannel(data.voiceParticipants);
      }
      if (Array.isArray(data.stickerPacks)) {
        setStickerPacks(data.stickerPacks);
      }
      if (data.globalAnnouncement !== undefined) {
        setGlobalAnnouncement(data.globalAnnouncement || null);
      }
      if (data.vault || data.userPrefs) {
        setSession((prev) => {
          if (!prev) return prev;
          const nextAvatar =
            data.userPrefs?.avatarUrl !== undefined ? data.userPrefs.avatarUrl : prev.avatarUrl;
          const nextFolders = data.userPrefs?.chatFolders ?? prev.chatFolders ?? {};
          const nextAutoEnabled =
            data.userPrefs?.autoReplyEnabled !== undefined
              ? Boolean(data.userPrefs.autoReplyEnabled)
              : prev.autoReplyEnabled;
          const nextAutoMsg = data.userPrefs?.autoReplyMessage ?? prev.autoReplyMessage;
          const nextAppLockEnabled =
            data.userPrefs?.appLockEnabled !== undefined
              ? Boolean(data.userPrefs.appLockEnabled)
              : prev.appLockEnabled;
          const nextAppLockMode = data.userPrefs?.appLockMode ?? prev.appLockMode ?? "both";
          const nextAppLockEvery =
            data.userPrefs?.appLockOnEveryOpen !== undefined
              ? Boolean(data.userPrefs.appLockOnEveryOpen)
              : prev.appLockOnEveryOpen ?? true;
          const nextNameChangedAt =
            data.userPrefs?.displayNameChangedAt !== undefined
              ? data.userPrefs.displayNameChangedAt
              : prev.displayNameChangedAt ?? null;
          const nextNameChangeAt =
            data.userPrefs?.nextDisplayNameChangeAt !== undefined
              ? data.userPrefs.nextDisplayNameChangeAt
              : prev.nextDisplayNameChangeAt ?? null;
          return {
            ...prev,
            avatarUrl: nextAvatar,
            chatFolders: nextFolders,
            autoReplyEnabled: nextAutoEnabled,
            autoReplyMessage: nextAutoMsg,
            appLockEnabled: nextAppLockEnabled,
            appLockMode: nextAppLockMode,
            appLockOnEveryOpen: nextAppLockEvery,
            displayNameChangedAt: nextNameChangedAt,
            nextDisplayNameChangeAt: nextNameChangeAt,
            hasVaultPin: data.vault ? Boolean(data.vault.hasVaultPin) : prev.hasVaultPin,
            hiddenChatIds: data.vault
              ? Array.isArray(data.vault.hiddenChatIds)
                ? data.vault.hiddenChatIds
                : []
              : prev.hiddenChatIds,
            webauthnCredentialId: data.vault
              ? data.vault.webauthnCredentialId ?? null
              : prev.webauthnCredentialId,
          };
        });
        if (
          data.userPrefs?.appLockEnabled &&
          data.userPrefs?.appLockOnEveryOpen !== false &&
          !appLockUnlockedOnceRef.current &&
          !sess.isDeveloper &&
          !callStateRef.current?.open &&
          !incomingCallRef.current
        ) {
          setAppLocked(true);
        }
      }

      const rawChats: ChatRoom[] = data.chats || [];
      const decryptedChats = await Promise.all(
        rawChats.map(async (chat) => {
          const decryptedMsgs = await Promise.all(
            (chat.messages || []).map((m) =>
              decryptMessageForSession(m, chat, sess, usersList)
            )
          );
          return { ...chat, messages: decryptedMsgs };
        })
      );

      setChats(decryptedChats);
      setActiveChatId((prev) => {
        if (prev && decryptedChats.some((c) => c.id === prev)) return prev;
        const hiddenSet = new Set(data.vault?.hiddenChatIds || []);
        const firstVisible = decryptedChats.find(
          (c) => !c.parentChatId && !hiddenSet.has(c.id)
        );
        return firstVisible?.id || decryptedChats.find((c) => !c.parentChatId)?.id || null;
      });

      fetch(apiUrl("/api/calls/schedule"), {
        headers: { Authorization: `Bearer ${sess.token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((sdata: { calls?: ScheduledCallItem[] } | null) => {
          if (Array.isArray(sdata?.calls)) {
            setScheduledCalls(sdata.calls);
          }
        })
        .catch(() => {});
    },
    [decryptMessageForSession]
  );

  const sendWsPayload = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && wsAuthedRef.current) {
      ws.send(JSON.stringify(payload));
    } else {
      outboxRef.current.push(payload);
      setPendingOutboxCount(outboxRef.current.length);
    }
  }, []);

  // Select chat & emit read receipt (never for stealth developer!)
  const handleSelectChat = useCallback(
    (chatId: string) => {
      setActiveNavTab("chats");
      setActiveChatId(chatId);
      setMobileChatOpen(true);

      const sess = sessionRef.current;
      if (!sess) return;

      setChats((prev) =>
        prev.map((c) =>
          c.id === chatId
            ? { ...c, unreadBy: { ...c.unreadBy, [sess.username]: 0 } }
            : c
        )
      );

      if (!sess.isDeveloper) {
        sendWsPayload({ type: "message:read", chatId });
      }
    },
    [sendWsPayload]
  );

  // WebSocket Connection & Real-Time Event Handlers
  useEffect(() => {
    if (!session || !session.token) return;
    let closedByCleanup = false;
    let reconnectAttempt = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let pongTimeoutTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closedByCleanup) return;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      wsAuthedRef.current = false;
      const ws = new WebSocket(wsUrl("/ws"));
      wsRef.current = ws;

      ws.onopen = () => {
        reconnectAttempt = 0;
        ws.send(JSON.stringify({ type: "auth", token: session.token }));
      };

      ws.onmessage = async (ev) => {
        let evt: Record<string, unknown>;
        try {
          evt = JSON.parse(String(ev.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        if (evt.type === "pong") {
          if (pongTimeoutTimer) {
            clearTimeout(pongTimeoutTimer);
            pongTimeoutTimer = null;
          }
          return;
        }

        const currentSess = sessionRef.current;
        if (!currentSess) return;

        if (evt.type === "auth:error") {
          performLoginRef.current?.(
            "login",
            currentSess.displayName,
            currentSess.username,
            "",
            true
          );
          return;
        }

        if (evt.type === "account:banned") {
          stopIncomingRingtone();
          try {
            localStorage.removeItem(STORAGE_KEYS.PROFILE);
          } catch {
            // ignore
          }
          setIncomingCall(null);
          setCallState(null);
          setSession(null);
          setChats([]);
          setActiveChatId(null);
          const reason = evt.reason ? String(evt.reason) : "";
          setLoginError(
            `Llogaria jote u bllokua (BAN) nga administratori.${
              reason ? ` Arsyeja: ${reason}` : ""
            }`
          );
          return;
        }

        if (evt.type === "auth:ok") {
          wsAuthedRef.current = true;
          setWsConnected(true);
          if (outboxRef.current.length > 0) {
            const queued = [...outboxRef.current];
            outboxRef.current = [];
            setPendingOutboxCount(0);
            for (const item of queued) {
              ws.send(JSON.stringify(item));
            }
          }
          await syncFromServer(currentSess);
          return;
        }

        if (evt.type === "presence:update") {
          setOnlineUsers(new Set<string>((evt.onlineUsers as string[]) || []));
          return;
        }

        if (evt.type === "directory:update") {
          const userObj = evt.user as DirectoryUser | undefined;
          if (!userObj || userObj.username === "@developer") return;
          setDirectoryUsers((prev) => {
            const idx = prev.findIndex((u) => u.username === userObj.username);
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = userObj;
              return copy;
            }
            return [userObj, ...prev];
          });
          return;
        }

        if (evt.type === "feedback:new") {
          const fb = evt.feedback as FeedbackItem | undefined;
          if (!fb || !currentSess.isDeveloper) return;
          setFeedbacks((prev) => {
            if (prev.some((x) => x.id === fb.id)) return prev;
            return [fb, ...prev];
          });
          if (soundEnabledRef.current) playMessageChime();
          showToast(`Feedback i ri nga ${fb.username}`);
          return;
        }

        if (evt.type === "chat:created") {
          const newChat = evt.chat as ChatRoom | undefined;
          if (!newChat) return;
          const decryptedMsgs = await Promise.all(
            (newChat.messages || []).map((m) =>
              decryptMessageForSession(m, newChat, currentSess, directoryUsersRef.current)
            )
          );
          const readyChat = { ...newChat, messages: decryptedMsgs };
          setChats((prev) => {
            if (prev.some((c) => c.id === readyChat.id)) return prev;
            return [readyChat, ...prev];
          });
          if (
            !currentSess.isDeveloper &&
            readyChat.requestStatus === "pending" &&
            (readyChat.isGroup || readyChat.requestedTo === currentSess.username)
          ) {
            if (soundEnabledRef.current) playMessageChime();
            pushPopup({
              id: `pop_req_${readyChat.id}`,
              kind: "request",
              chatId: readyChat.id,
              senderName: readyChat.name,
              senderUsername: readyChat.requestedBy || readyChat.username,
              initials: readyChat.initials,
              color: readyChat.color,
              title: readyChat.isGroup ? "Ftesë e re për grup" : "Kërkesë e re për bisedë",
              body: readyChat.isGroup
                ? `Je ftuar në grupin "${readyChat.name}" — prek për Prano/Refuzo`
                : `${readyChat.name} kërkon leje për të biseduar me ty`,
              time: readyChat.lastTime || formatTimeNow(),
            });
          }
          return;
        }

        if (evt.type === "chat:updated") {
          const updatedChat = evt.chat as ChatRoom | undefined;
          if (!updatedChat) return;
          if (
            !currentSess.isDeveloper &&
            (updatedChat.hiddenForUsers?.[currentSess.username] ||
              (updatedChat.requestStatus === "declined" &&
                updatedChat.requestedTo === currentSess.username))
          ) {
            setChats((prev) => prev.filter((c) => c.id !== updatedChat.id));
            return;
          }
          const decryptedMsgs = await Promise.all(
            (updatedChat.messages || []).map((m) =>
              decryptMessageForSession(m, updatedChat, currentSess, directoryUsersRef.current)
            )
          );
          const readyChat = { ...updatedChat, messages: decryptedMsgs };
          setChats((prev) => {
            const exists = prev.some((c) => c.id === readyChat.id);
            if (!exists) return [readyChat, ...prev];
            return prev.map((c) => (c.id === readyChat.id ? readyChat : c));
          });
          if (
            !currentSess.isDeveloper &&
            !readyChat.isGroup &&
            readyChat.requestStatus === "pending" &&
            readyChat.requestedTo === currentSess.username
          ) {
            if (soundEnabledRef.current) playMessageChime();
            pushPopup({
              id: `pop_req_${readyChat.id}_${Date.now()}`,
              kind: "request",
              chatId: readyChat.id,
              senderName: readyChat.name,
              senderUsername: readyChat.requestedBy || readyChat.username,
              initials: readyChat.initials,
              color: readyChat.color,
              title: "Kërkesë e re për bisedë",
              body: `${readyChat.name} kërkon leje për të biseduar me ty`,
              time: readyChat.lastTime || formatTimeNow(),
            });
          }
          return;
        }

        if (evt.type === "chat:deleted") {
          const deletedId = String(evt.chatId || "");
          const removedIds = Array.isArray(evt.removedIds)
            ? evt.removedIds.map((x) => String(x))
            : [];
          const deletedSet = new Set([deletedId, ...removedIds].filter(Boolean));
          if (deletedSet.size === 0) return;
          const deletedChat = chatsRef.current.find((c) => c.id === deletedId);
          setChats((prev) => prev.filter((c) => !deletedSet.has(c.id)));
          if (activeChatIdRef.current && deletedSet.has(activeChatIdRef.current)) {
            const fallbackId =
              (deletedChat?.parentChatId && !deletedSet.has(deletedChat.parentChatId)
                ? deletedChat.parentChatId
                : null) ||
              chatsRef.current.find((c) => !deletedSet.has(c.id) && !c.parentChatId)?.id ||
              null;
            setActiveChatId(fallbackId);
            if (removedIds.length > 0 || !deletedChat?.parentChatId) {
              setMobileChatOpen(false);
            }
          }
          return;
        }

        if (evt.type === "voice:channel_created") {
          const channel = evt.channel as VoiceChannel | undefined;
          if (!channel) return;
          setVoiceChannels((prev) =>
            prev.some((vc) => vc.id === channel.id) ? prev : [...prev, channel]
          );
          return;
        }

        if (evt.type === "voice:state") {
          const channelId = String(evt.channelId || "");
          const participants = (evt.participants as VoiceParticipantState[]) || [];
          if (!channelId) return;
          setVoiceParticipantsByChannel((prev) => ({
            ...prev,
            [channelId]: participants,
          }));
          return;
        }

        if (evt.type === "voice:signal") {
          if (currentSess.isDeveloper) return;
          voiceSignalSubscriberRef.current?.({
            channelId: String(evt.channelId || ""),
            action: String(evt.action || "") as VoiceSignalPayload["action"],
            fromUsername: String(evt.fromUsername || ""),
            sdp: evt.sdp as RTCSessionDescriptionInit | undefined,
            candidate: evt.candidate as RTCIceCandidateInit | undefined,
          });
          return;
        }

        if (evt.type === "voice:media") {
          voiceMediaSubscriberRef.current?.({
            channelId: String(evt.channelId || ""),
            kind: evt.kind === "video" ? "video" : "audio",
            data: String(evt.data || ""),
            sampleRate: typeof evt.sampleRate === "number" ? evt.sampleRate : undefined,
            fromUsername: String(evt.fromUsername || ""),
          });
          return;
        }

        if (evt.type === "typing:update") {
          const chatId = String(evt.chatId || "");
          const uname = String(evt.username || "");
          const name = String(evt.name || "");
          const isTyping = Boolean(evt.isTyping);
          if (uname === currentSess.username) return;
          setTypingByChat((prev) => {
            const next = { ...prev };
            if (isTyping) {
              next[chatId] = `${name} po shkruan...`;
            } else {
              delete next[chatId];
            }
            return next;
          });
          return;
        }

        if (evt.type === "message:new") {
          const chatId = String(evt.chatId || "");
          const rawMsg = evt.message as ChatMessage | undefined;
          if (!rawMsg) return;

          let targetChat = chatsRef.current.find((c) => c.id === chatId);
          if (!targetChat) {
            await syncFromServer(currentSess);
            targetChat = chatsRef.current.find((c) => c.id === chatId);
          }

          const decryptedMsg = targetChat
            ? await decryptMessageForSession(
                rawMsg,
                targetChat,
                currentSess,
                directoryUsersRef.current
              )
            : rawMsg;

          const isFromMe =
            rawMsg.senderUsername === currentSess.username ||
            (currentSess.isDeveloper && rawMsg.senderType === "system_note") ||
            (currentSess.isDeveloper && rawMsg.isInternalDevNote);

          const isViewingChat = activeChatIdRef.current === chatId && !document.hidden;

          setChats((prev) => {
            const exists = prev.some((c) => c.id === chatId);
            if (!exists) return prev;
            const updated = prev.map((c) => {
              if (c.id !== chatId) return c;
              const existingIdx = c.messages.findIndex((m) => m.id === decryptedMsg.id);
              let nextMsgs: ChatMessage[];
              if (existingIdx >= 0) {
                nextMsgs = [...c.messages];
                nextMsgs[existingIdx] = {
                  ...nextMsgs[existingIdx],
                  ...decryptedMsg,
                  decrypted: decryptedMsg.decrypted || nextMsgs[existingIdx].localPlaintext,
                };
              } else {
                nextMsgs = [...c.messages, decryptedMsg];
              }

              const nextUnread = { ...c.unreadBy };
              if (!isFromMe && !isViewingChat) {
                nextUnread[currentSess.username] =
                  (nextUnread[currentSess.username] || 0) + 1;
              } else if (isViewingChat) {
                nextUnread[currentSess.username] = 0;
              }

              return {
                ...c,
                lastTime: decryptedMsg.time,
                lastActivityAt: decryptedMsg.createdAt,
                unreadBy: nextUnread,
                messages: nextMsgs,
              };
            });
            return [...updated].sort((a, b) => b.lastActivityAt - a.lastActivityAt);
          });

          if (!isFromMe && !rawMsg.isInternalDevNote) {
            if (isViewingChat && !currentSess.isDeveloper) {
              sendWsPayload({ type: "message:read", chatId });
            } else {
              const hiddenSet = new Set(currentSess.hiddenChatIds || []);
              const rootId = targetChat?.parentChatId || chatId;
              const isVaultHidden = !currentSess.isDeveloper && hiddenSet.has(rootId);

              if (soundEnabledRef.current && !rawMsg.silent && !isVaultHidden) {
                playMessageChime();
              }

              if (isVaultHidden) {
                pushPopup({
                  id: `pop_${rawMsg.id}`,
                  kind: "message",
                  chatId,
                  senderName: "Bisedë private",
                  senderUsername: "Kasafortë",
                  initials: "🔒",
                  color: "#475569",
                  title: "WhatsApp Shqip",
                  body: "Mesazh i ri",
                  time: rawMsg.time,
                });
              } else {
                const senderUser = directoryUsersRef.current.find(
                  (u) => u.username === rawMsg.senderUsername
                );
                const isTaggedMe = Boolean(
                  decryptedMsg.decrypted?.mentions?.some(
                    (m) => m.toLowerCase() === currentSess.username.toLowerCase()
                  )
                );
                pushPopup({
                  id: `pop_${rawMsg.id}`,
                  kind: "message",
                  chatId,
                  senderName: rawMsg.senderName,
                  senderUsername:
                    rawMsg.senderType === "system_note"
                      ? "Njoftim Sistemi"
                      : rawMsg.senderUsername,
                  initials:
                    senderUser?.initials ||
                    targetChat?.initials ||
                    rawMsg.senderName.slice(0, 2).toUpperCase(),
                  color: senderUser?.color || targetChat?.color || "#008069",
                  title: isTaggedMe
                    ? `🏷️ Të etiketoi (@tag) në ${targetChat?.name || "grup"}`
                    : targetChat?.username || targetChat?.name || rawMsg.senderName,
                  body: rawMsg.silent
                    ? `🔕 ${getMessagePreview(decryptedMsg)}`
                    : getMessagePreview(decryptedMsg),
                  time: rawMsg.time,
                });
              }
            }
          }
          return;
        }

        if (evt.type === "message:status") {
          const chatId = String(evt.chatId || "");
          const msgIds = new Set<string>((evt.messageIds as string[]) || []);
          const nextStatus = (evt.status as ChatMessage["status"]) || "read";
          const readerUsername = evt.readerUsername ? String(evt.readerUsername) : "";
          const readAtTs = typeof evt.readAt === "number" ? evt.readAt : Date.now();
          setChats((prev) =>
            prev.map((c) => {
              if (c.id !== chatId) return c;
              return {
                ...c,
                messages: c.messages.map((m) =>
                  msgIds.has(m.id)
                    ? {
                        ...m,
                        status: nextStatus,
                        ...(readerUsername && readerUsername !== "@developer"
                          ? { readBy: { ...(m.readBy || {}), [readerUsername]: readAtTs } }
                          : {}),
                      }
                    : m
                ),
              };
            })
          );
          return;
        }

        if (evt.type === "message:updated") {
          const chatId = String(evt.chatId || "");
          const updatedMsg = evt.message as ChatMessage | undefined;
          if (!updatedMsg) return;
          const targetChat = chatsRef.current.find((c) => c.id === chatId);
          const decryptedMsg = targetChat
            ? await decryptMessageForSession(
                updatedMsg,
                targetChat,
                currentSess,
                directoryUsersRef.current
              )
            : updatedMsg;

          setChats((prev) =>
            prev.map((c) => {
              if (c.id !== chatId) return c;
              return {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === decryptedMsg.id
                    ? {
                        ...decryptedMsg,
                        decrypted:
                          decryptedMsg.deletedForEveryone && !currentSess.isDeveloper
                            ? undefined
                            : decryptedMsg.decrypted || m.decrypted || m.localPlaintext,
                      }
                    : m
                ),
              };
            })
          );
          return;
        }

        if (evt.type === "message:view_once_opened") {
          const chatId = String(evt.chatId || "");
          const messageId = String(evt.messageId || "");
          const openedMap = (evt.viewOnceOpenedBy as Record<string, number>) || {};
          if (!chatId || !messageId) return;
          setChats((prev) =>
            prev.map((c) => {
              if (c.id !== chatId) return c;
              return {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === messageId
                    ? {
                        ...m,
                        viewOnceOpenedBy: {
                          ...(m.viewOnceOpenedBy || {}),
                          ...openedMap,
                        },
                      }
                    : m
                ),
              };
            })
          );
          return;
        }

        if (evt.type === "story:new") {
          const story = evt.story as StoryItem | undefined;
          if (!story) return;
          if (!currentSess.isDeveloper && story.authorUsername === "@developer") return;
          setStories((prev) => {
            if (prev.some((s) => s.id === story.id)) return prev;
            return [story, ...prev];
          });
          if (story.authorUsername !== currentSess.username) {
            if (soundEnabledRef.current) playMessageChime();
            pushPopup({
              id: `pop_st_${story.id}`,
              kind: "story",
              senderName: story.author,
              senderUsername: story.authorUsername,
              initials: story.author.slice(0, 2).toUpperCase(),
              color: "#00a884",
              title: "Status i ri (24h)",
              body: story.text,
              time: story.time,
            });
          }
          return;
        }

        if (evt.type === "story:updated") {
          const updatedStory = evt.story as StoryItem | undefined;
          if (!updatedStory) return;
          setStories((prev) =>
            prev.map((s) => (s.id === updatedStory.id ? updatedStory : s))
          );
          return;
        }

        if (evt.type === "announcement:new") {
          const ann = (evt.announcement as GlobalAnnouncement | null) || null;
          setGlobalAnnouncement(ann);
          setDismissedAnnouncementId(null);
          return;
        }

        if (evt.type === "call:scheduled") {
          const sc = evt.call as ScheduledCallItem | undefined;
          if (!sc) return;
          setScheduledCalls((prev) =>
            prev.some((x) => x.id === sc.id)
              ? prev.map((x) => (x.id === sc.id ? sc : x))
              : [sc, ...prev]
          );
          return;
        }

        if (evt.type === "call:schedule_deleted") {
          const deletedId = String(evt.id || "");
          if (!deletedId) return;
          setScheduledCalls((prev) => prev.filter((x) => x.id !== deletedId));
          return;
        }

        if (evt.type === "dev:active_calls_update") {
          if (currentSess.isDeveloper) {
            setDevActiveCalls(
              Array.isArray(evt.calls) ? (evt.calls as ActiveCallInfoDev[]) : []
            );
          }
          return;
        }

        if (evt.type === "call:dev_tap") {
          devTapSubscriberRef.current?.({
            callId: String(evt.callId || ""),
            chatId: String(evt.chatId || ""),
            active: Boolean(evt.active),
          });
          return;
        }

        if (evt.type === "call:signal") {
          const action = String(evt.action || "") as CallSignalEvent["action"];
          const chatId = String(evt.chatId || "");
          const callType = evt.callType === "video" ? "video" : "audio";
          const callId = String(evt.callId || `call_${Date.now()}`);
          const fromName = String(evt.fromName || "Kontakt");
          const fromUsername = String(evt.fromUsername || "");
          const isGroupCall = Boolean(evt.isGroup);
          const chatName = evt.chatName ? String(evt.chatName) : undefined;
          const toUsername = evt.toUsername ? String(evt.toUsername) : undefined;
          if (currentSess.isDeveloper) return;

          if (action === "ring") {
            triggerIncomingCallRing({
              chatId,
              callId,
              callType,
              isGroup: isGroupCall,
              chatName,
              senderName: fromName,
              senderUsername: fromUsername,
              initials: String(evt.fromInitials || "U"),
              color: String(evt.fromColor || "#008069"),
            });
          } else {
            if (action === "end" || action === "reject") {
              if (!isGroupCall || action === "end") {
                if (incomingCallRef.current?.callId === callId) {
                  stopIncomingRingtone();
                  setIncomingCall(null);
                }
              }
            }
            const sig: CallSignalEvent = {
              seq: typeof evt.seq === "number" ? evt.seq : undefined,
              chatId,
              action,
              callType,
              callId,
              toUsername,
              sdp: evt.sdp as RTCSessionDescriptionInit | undefined,
              candidate: evt.candidate as RTCIceCandidateInit | undefined,
              fromUsername,
              fromName,
              fromInitials: evt.fromInitials ? String(evt.fromInitials) : undefined,
              fromColor: evt.fromColor ? String(evt.fromColor) : undefined,
              isGroup: isGroupCall,
              chatName,
            };
            if (callSignalSubscriberRef.current) {
              callSignalSubscriberRef.current(sig);
            } else {
              const now = Date.now();
              bufferedCallSignalsRef.current = bufferedCallSignalsRef.current
                .filter((x) => now - x.ts < 30000)
                .slice(-99);
              bufferedCallSignalsRef.current.push({ sig, ts: now });
            }
          }
          return;
        }

        if (evt.type === "call:media") {
          if (currentSess.isDeveloper) return;
          if (callMediaSubscriberRef.current) {
            callMediaSubscriberRef.current({
              chatId: String(evt.chatId || ""),
              callId: String(evt.callId || ""),
              kind: evt.kind === "video" ? "video" : "audio",
              data: String(evt.data || ""),
              sampleRate: typeof evt.sampleRate === "number" ? evt.sampleRate : undefined,
              fromUsername: evt.fromUsername ? String(evt.fromUsername) : undefined,
              fromName: evt.fromName ? String(evt.fromName) : undefined,
              fromInitials: evt.fromInitials ? String(evt.fromInitials) : undefined,
              fromColor: evt.fromColor ? String(evt.fromColor) : undefined,
            });
          }
          return;
        }
      };

      ws.onclose = () => {
        wsAuthedRef.current = false;
        setWsConnected(false);
        if (pongTimeoutTimer) {
          clearTimeout(pongTimeoutTimer);
          pongTimeoutTimer = null;
        }
        if (!closedByCleanup) {
          const delay = Math.min(800 * Math.pow(1.7, reconnectAttempt), 8000);
          reconnectAttempt += 1;
          reconnectTimer = setTimeout(connect, delay);
        }
      };
    };

    const verifySocketAndCatchUp = () => {
      const currentSess = sessionRef.current;
      if (!currentSess || !currentSess.token) return;
      const ws = wsRef.current;
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
        reconnectAttempt = 0;
        connect();
        return;
      }
      if (ws.readyState === WebSocket.OPEN) {
        void syncFromServer(currentSess);
        try {
          ws.send(JSON.stringify({ type: "ping" }));
          if (pongTimeoutTimer) clearTimeout(pongTimeoutTimer);
          pongTimeoutTimer = setTimeout(() => {
            if (wsRef.current === ws) {
              ws.close();
            }
          }, 2500);
        } catch {
          ws.close();
        }
      }
    };

    const handleVisibilityOrWake = () => {
      if (document.visibilityState === "visible") {
        verifySocketAndCatchUp();
      }
    };

    connect();
    heartbeatTimer = setInterval(() => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: "ping" }));
        } catch {
          // ignore
        }
      }
    }, 20000);

    document.addEventListener("visibilitychange", handleVisibilityOrWake);
    window.addEventListener("focus", verifySocketAndCatchUp);
    window.addEventListener("pageshow", verifySocketAndCatchUp);
    window.addEventListener("online", verifySocketAndCatchUp);

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (pongTimeoutTimer) clearTimeout(pongTimeoutTimer);
      document.removeEventListener("visibilitychange", handleVisibilityOrWake);
      window.removeEventListener("focus", verifySocketAndCatchUp);
      window.removeEventListener("pageshow", verifySocketAndCatchUp);
      window.removeEventListener("online", verifySocketAndCatchUp);
      if (wsRef.current) {
        wsAuthedRef.current = false;
        wsRef.current.close();
        wsRef.current = null;
      }
      setWsConnected(false);
    };
  }, [
    session?.token,
    decryptMessageForSession,
    pushPopup,
    sendWsPayload,
    showToast,
    stopIncomingRingtone,
    syncFromServer,
    triggerIncomingCallRing,
  ]);

  const refreshPushStatus = useCallback(async (token: string) => {
    if (!token) return;
    try {
      const resp = await fetch(apiUrl("/api/push/status"), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        subscribedCount?: number;
        nativeCount?: number;
      };
      setPushDeviceCounts({
        webDevices: Number(data.subscribedCount || 0),
        nativeDevices: Number(data.nativeCount || 0),
      });
    } catch {
      // ignore offline
    }
  }, []);

  // Register real Web Push subscription & keep it synced with server VAPID key
  useEffect(() => {
    if (!session?.token) {
      pushSubscribedRef.current = false;
      setPushSubscribed(false);
      setPushDeviceCounts({ webDevices: 0, nativeDevices: 0 });
      return;
    }
    void refreshPushStatus(session.token);
    if (browserNotifPermission === "granted") {
      subscribeBrowserToWebPush(session.token).then((ok) => {
        pushSubscribedRef.current = ok;
        setPushSubscribed(ok);
        if (ok) void refreshPushStatus(session.token);
      });
    }
  }, [session?.token, browserNotifPermission, refreshPushStatus]);

  const handleDeepLinkAction = useCallback(
    (payload: {
      chatId: string;
      callId?: string;
      callType?: "audio" | "video";
      callAction?: string;
      senderName?: string;
      senderInitials?: string;
      senderColor?: string;
    }) => {
      if (!payload.chatId) return;
      const targetChat = chatsRef.current.find((c) => c.id === payload.chatId);
      if (targetChat) {
        pendingOpenChatIdRef.current = null;
        handleSelectChat(targetChat.id);
      } else if (!payload.callId) {
        pendingOpenChatIdRef.current = payload.chatId;
        return;
      } else if (payload.callAction !== "decline") {
        pendingOpenChatIdRef.current = payload.chatId;
      }

      if (!payload.callId) return;

      const resolvedName = targetChat?.name || payload.senderName || "Thirrje hyrëse";
      const resolvedInitials =
        targetChat?.initials ||
        payload.senderInitials ||
        resolvedName.slice(0, 2).toUpperCase() ||
        "U";
      const resolvedColor = targetChat?.color || payload.senderColor || "#008069";

      if (payload.callAction === "decline") {
        stopIncomingRingtone();
        setIncomingCall(null);
        if (sessionRef.current?.token) {
          fetch(apiUrl("/api/calls/signal"), {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${sessionRef.current.token}`,
            },
            body: JSON.stringify({
              chatId: payload.chatId,
              action: "reject",
              callType: payload.callType || "audio",
              callId: payload.callId,
            }),
          }).catch(() => {});
        } else {
          sendWsPayload({
            type: "call:signal",
            chatId: payload.chatId,
            action: "reject",
            callType: payload.callType || "audio",
            callId: payload.callId,
          });
        }
      } else if (payload.callAction === "answer") {
        unlockSharedCallAudio();
        stopIncomingRingtone();
        setIncomingCall(null);
        setCallState({
          open: true,
          role: "callee",
          callId: payload.callId,
          callType: payload.callType || "audio",
          chatId: payload.chatId,
          isGroup: Boolean(targetChat?.isGroup),
          targetName: resolvedName,
          targetInitials: resolvedInitials,
          targetColor: resolvedColor,
        });
      } else {
        triggerIncomingCallRing({
          chatId: payload.chatId,
          callId: payload.callId,
          callType: payload.callType || "audio",
          isGroup: Boolean(targetChat?.isGroup),
          chatName: targetChat?.isGroup ? targetChat.name : undefined,
          senderName: resolvedName,
          senderUsername: targetChat?.username || "",
          initials: resolvedInitials,
          color: resolvedColor,
        });
      }
    },
    [handleSelectChat, sendWsPayload, stopIncomingRingtone, triggerIncomingCallRing]
  );

  // Register Capacitor Native Push (Android Full-Screen Intent + iOS PushKit/CallKit)
  useEffect(() => {
    if (!session?.token || session.isDeveloper) return;
    return initNativeCallBridge({
      authToken: session.token,
      onCallAction: (payload) => {
        handleDeepLinkAction(payload);
      },
      onOpenChat: (chatId) => {
        if (!chatId) return;
        const target = chatsRef.current.find((c) => c.id === chatId);
        if (target) {
          pendingOpenChatIdRef.current = null;
          setActiveNavTab("chats");
          handleSelectChat(chatId);
        } else {
          pendingOpenChatIdRef.current = chatId;
        }
      },
      onNativeRegistered: () => {
        if (sessionRef.current?.token) {
          void refreshPushStatus(sessionRef.current.token);
        }
      },
    });
  }, [session?.token, session?.isDeveloper, handleDeepLinkAction, handleSelectChat, refreshPushStatus]);

  // Keep Android MainActivity visible over lockscreen during an active/incoming call
  useEffect(() => {
    setNativeCallLockScreenMode(Boolean(callState?.open || incomingCall));
  }, [callState?.open, incomingCall]);

  // Check Android 14+ Full-Screen Intent permission status so lockscreen ringing shows Full-Screen
  const refreshFullScreenIntentStatus = useCallback(async () => {
    if (!isCapacitorNative()) return;
    const status = await checkNativeFullScreenIntentPermission();
    setFullScreenIntentStatus(status);
  }, []);

  const handleRequestFullScreenIntentPermission = useCallback(async () => {
    await requestNativeFullScreenIntentPermission();
    setTimeout(() => {
      void refreshFullScreenIntentStatus();
    }, 500);
  }, [refreshFullScreenIntentStatus]);

  useEffect(() => {
    if (!session?.token || session.isDeveloper) return;
    void refreshFullScreenIntentStatus();
  }, [session?.token, session?.isDeveloper, refreshFullScreenIntentStatus]);

  // Recover pending notification click or active ringing calls when phone unlocks / PWA opens
  const checkLockScreenCallRecovery = useCallback(async () => {
    const currentSess = sessionRef.current;
    if (!currentSess || currentSess.isDeveloper) return;

    if (typeof caches !== "undefined") {
      try {
        const cache = await caches.open("wa-push-state-v1");
        const matched = await cache.match("/__wa_pending_call__");
        if (matched) {
          const data = (await matched.json()) as {
            type?: string;
            chatId?: string;
            callId?: string;
            callType?: "audio" | "video";
            callAction?: string;
            senderName?: string;
            senderInitials?: string;
            senderColor?: string;
            createdAt?: number;
          };
          if (data.createdAt && Date.now() - data.createdAt < 65000 && data.chatId) {
            if (data.type === "OPEN_CALL" && data.callId) {
              await cache.delete("/__wa_pending_call__");
              handleDeepLinkAction({
                chatId: data.chatId,
                callId: data.callId,
                callType: data.callType === "video" ? "video" : "audio",
                callAction: data.callAction || "open",
                senderName: data.senderName,
                senderInitials: data.senderInitials,
                senderColor: data.senderColor,
              });
            } else if (chatsRef.current.some((c) => c.id === data.chatId)) {
              await cache.delete("/__wa_pending_call__");
              setActiveNavTab("chats");
              handleSelectChat(data.chatId);
            } else {
              pendingOpenChatIdRef.current = data.chatId;
              await cache.delete("/__wa_pending_call__");
            }
          } else {
            await cache.delete("/__wa_pending_call__");
          }
        }
      } catch {
        // ignore
      }
    }

    if (currentSess.token) {
      try {
        const resp = await fetch(apiUrl("/api/calls/active"), {
          headers: { Authorization: `Bearer ${currentSess.token}` },
        });
        if (!resp.ok) return;
        const { calls } = (await resp.json()) as {
          calls?: Array<{
            callId: string;
            chatId: string;
            callType: "audio" | "video";
            fromUsername: string;
            fromName: string;
            fromInitials: string;
            fromColor: string;
            isGroup: boolean;
            chatName: string;
          }>;
        };
        if (!calls || calls.length === 0) return;
        const c = calls[0];
        triggerIncomingCallRing({
          chatId: c.chatId,
          callId: c.callId,
          callType: c.callType,
          isGroup: c.isGroup,
          chatName: c.chatName,
          senderName: c.fromName,
          senderUsername: c.fromUsername,
          initials: c.fromInitials || "U",
          color: c.fromColor || "#008069",
        });
      } catch {
        // ignore offline
      }
    }
  }, [handleDeepLinkAction, handleSelectChat, triggerIncomingCallRing]);

  useEffect(() => {
    if (!session?.token) return;
    void checkLockScreenCallRecovery();
  }, [session?.token, chats.length, checkLockScreenCallRecovery]);

  useEffect(() => {
    const onWake = () => {
      if (document.visibilityState === "visible") {
        void checkLockScreenCallRecovery();
        void refreshFullScreenIntentStatus();
        const currSess = sessionRef.current;
        if (
          currSess &&
          !currSess.isDeveloper &&
          currSess.appLockEnabled &&
          currSess.appLockOnEveryOpen !== false &&
          !callStateRef.current?.open &&
          !incomingCallRef.current
        ) {
          setAppLocked(true);
        }
        const tok = currSess?.token;
        if (
          tok &&
          typeof window !== "undefined" &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          subscribeBrowserToWebPush(tok).then((ok) => {
            pushSubscribedRef.current = ok;
            setPushSubscribed(ok);
            if (ok) void refreshPushStatus(tok);
          });
        }
      }
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);
    window.addEventListener("pageshow", onWake);
    return () => {
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
      window.removeEventListener("pageshow", onWake);
    };
  }, [checkLockScreenCallRecovery, refreshPushStatus]);

  // Handle deep links, QR/call invite links, & PWA Share Target (?share_url=... / ?invite=... / ?callInvite=...)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const inviteCodeParam = params.get("invite");
    const callInviteParam = params.get("callInvite");
    const scheduledCallParam = params.get("scheduledCall");
    if (session?.token && inviteCodeParam) {
      window.history.replaceState({}, "", "/");
      fetch(apiUrl("/api/invites/redeem"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ code: inviteCodeParam }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { chat?: ChatRoom; call?: ActiveCallInfoDev & { fromInitials?: string; fromColor?: string } } | null) => {
          if (data?.chat) {
            setChats((prev) =>
              prev.some((c) => c.id === data.chat!.id) ? prev : [data.chat!, ...prev]
            );
            handleSelectChat(data.chat.id);
            showToast(`U bashkove me "${data.chat.name}"`);
          } else if (data?.call) {
            stopIncomingRingtone();
            setIncomingCall(null);
            setCallState({
              open: true,
              role: "callee",
              callId: data.call.callId,
              callType: data.call.callType,
              chatId: data.call.chatId,
              isGroup: Boolean(data.call.isGroup),
              targetName: data.call.chatName || data.call.fromName,
              targetInitials: data.call.fromInitials || "U",
              targetColor: data.call.fromColor || "#008069",
            });
          }
        })
        .catch(() => {});
      return;
    }

    if (session?.token && callInviteParam) {
      window.history.replaceState({}, "", "/");
      fetch(apiUrl(`/api/calls/join/${encodeURIComponent(callInviteParam)}`), {
        headers: { Authorization: `Bearer ${session.token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { call?: { callId: string; chatId: string; callType: "audio" | "video"; fromName: string; fromInitials: string; fromColor: string; isGroup: boolean; chatName: string } } | null) => {
          if (data?.call) {
            stopIncomingRingtone();
            setIncomingCall(null);
            setCallState({
              open: true,
              role: "callee",
              callId: data.call.callId,
              callType: data.call.callType,
              chatId: data.call.chatId,
              isGroup: Boolean(data.call.isGroup),
              targetName: data.call.chatName || data.call.fromName,
              targetInitials: data.call.fromInitials || "U",
              targetColor: data.call.fromColor || "#008069",
            });
          }
        })
        .catch(() => {});
      return;
    }

    if (session?.token && scheduledCallParam) {
      window.history.replaceState({}, "", "/");
      fetch(apiUrl(`/api/calls/schedule/${encodeURIComponent(scheduledCallParam)}`), {
        headers: { Authorization: `Bearer ${session.token}` },
      })
        .then(async (r) => {
          const data = await r.json().catch(() => ({}));
          if (!r.ok || !data?.call) {
            showToast(data?.error || "Linku i thirrjes së planifikuar nuk u gjet");
            return;
          }
          const sc = data.call as ScheduledCallItem;
          const schedChat = data.chat as ChatRoom | undefined;
          if (schedChat) {
            setChats((prev) =>
              prev.some((c) => c.id === schedChat.id) ? prev : [schedChat, ...prev]
            );
          }
          handleSelectChat(sc.chatId);
          setScheduledCalls((prev) => (prev.some((x) => x.id === sc.id) ? prev : [sc, ...prev]));
          const targetCallId = `sched_${sc.code}`;
          const activeResp = await fetch(apiUrl("/api/calls/active"), {
            headers: { Authorization: `Bearer ${session.token}` },
          }).catch(() => null);
          const activeJson = activeResp && activeResp.ok ? await activeResp.json().catch(() => ({})) : {};
          const alreadyActive = Array.isArray(activeJson?.calls)
            ? activeJson.calls.some((c: { callId?: string }) => c.callId === targetCallId)
            : false;
          stopIncomingRingtone();
          setIncomingCall(null);
          if (!alreadyActive) {
            sendWsPayload({
              type: "call:signal",
              chatId: sc.chatId,
              action: "ring",
              callType: sc.callType,
              callId: targetCallId,
            });
          }
          setCallState({
            open: true,
            role: alreadyActive ? "callee" : "caller",
            callId: targetCallId,
            callType: sc.callType,
            chatId: sc.chatId,
            isGroup: Boolean(schedChat?.isGroup),
            targetName: sc.title || schedChat?.name || "Thirrje e Planifikuar",
            targetInitials: schedChat?.initials || "TC",
            targetColor: schedChat?.color || "#008069",
          });
        })
        .catch(() => showToast("Gabim gjatë hapjes së thirrjes së planifikuar"));
      return;
    }

    const shareCandidate =
      params.get("share_url") || params.get("share_text") || params.get("share_title") || "";
    const sharedUrl = shareCandidate ? extractFirstUrl(shareCandidate) : null;
    if (sharedUrl && session?.token && detectSocialVideoPlatform(sharedUrl)) {
      setSocialVideoModal({ open: true, initialUrl: sharedUrl });
      window.history.replaceState({}, "", "/");
      return;
    }

    const initialCall = initialUrlCallParamsRef.current;
    if (initialCall && session?.token) {
      if (initialCall.callId) {
        initialUrlCallParamsRef.current = null;
        handleDeepLinkAction(initialCall);
        window.history.replaceState({}, "", "/");
        return;
      }
      if (chats.some((c) => c.id === initialCall.chatId)) {
        initialUrlCallParamsRef.current = null;
        handleDeepLinkAction(initialCall);
        window.history.replaceState({}, "", "/");
        return;
      }
    }

    if (
      pendingCallActionRef.current &&
      chats.some((c) => c.id === pendingCallActionRef.current!.chatId)
    ) {
      const pending = pendingCallActionRef.current;
      pendingCallActionRef.current = null;
      handleDeepLinkAction(pending);
    }

    if (
      pendingOpenChatIdRef.current &&
      chats.some((c) => c.id === pendingOpenChatIdRef.current)
    ) {
      const targetId = pendingOpenChatIdRef.current;
      pendingOpenChatIdRef.current = null;
      setActiveNavTab("chats");
      handleSelectChat(targetId);
    }
  }, [chats, session?.token, handleDeepLinkAction, handleSelectChat, showToast, stopIncomingRingtone]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const onSwMessage = (ev: MessageEvent) => {
      if (ev.data?.type === "OPEN_CALL" && ev.data.chatId) {
        handleDeepLinkAction({
          chatId: String(ev.data.chatId),
          callId: ev.data.callId ? String(ev.data.callId) : undefined,
          callType: ev.data.callType === "video" ? "video" : "audio",
          callAction: ev.data.callAction ? String(ev.data.callAction) : "open",
          senderName: ev.data.senderName ? String(ev.data.senderName) : undefined,
          senderInitials: ev.data.senderInitials ? String(ev.data.senderInitials) : undefined,
          senderColor: ev.data.senderColor ? String(ev.data.senderColor) : undefined,
        });
      } else if (ev.data?.type === "CALL_DECLINED_FROM_PUSH") {
        const declinedCallId = ev.data.callId ? String(ev.data.callId) : "";
        if (!declinedCallId || incomingCallRef.current?.callId === declinedCallId) {
          stopIncomingRingtone();
          setIncomingCall(null);
        }
      } else if (ev.data?.type === "OPEN_CHAT" && ev.data.chatId) {
        const targetId = String(ev.data.chatId);
        if (chatsRef.current.some((c) => c.id === targetId)) {
          pendingOpenChatIdRef.current = null;
          setActiveNavTab("chats");
          handleSelectChat(targetId);
        } else {
          pendingOpenChatIdRef.current = targetId;
        }
      } else if (
        ev.data?.type === "PUSH_SUBSCRIPTION_CHANGED" &&
        ev.data.subscription &&
        sessionRef.current?.token
      ) {
        fetch(apiUrl("/api/push/subscribe"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sessionRef.current.token}`,
          },
          body: JSON.stringify({ subscription: ev.data.subscription }),
        })
          .then(() => {
            if (sessionRef.current?.token) void refreshPushStatus(sessionRef.current.token);
          })
          .catch(() => {});
      }
    };
    navigator.serviceWorker.addEventListener("message", onSwMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onSwMessage);
  }, [handleDeepLinkAction, handleSelectChat, stopIncomingRingtone, refreshPushStatus]);

  const handleEnableBackgroundNotifications = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      showToast(
        "Shto aplikacionin në Home Screen (Share → Add to Home Screen) për njoftime në iPhone."
      );
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setBrowserNotifPermission(perm);
      if (perm === "granted") {
        const token = sessionRef.current?.token || "";
        const ok = await subscribeBrowserToWebPush(token);
        pushSubscribedRef.current = ok;
        setPushSubscribed(ok);
        if (ok) {
          void refreshPushStatus(token);
          showToast("Njoftimet për thirrje & mesazhe u aktivizuan (edhe i kyçur)!");
        } else {
          showToast("Njoftimet u lejuan, por pajisja nuk u abonua dot — provo përsëri");
        }
      } else if (perm === "denied") {
        showToast("Njoftimet u bllokuan — lejoji nga cilësimet e telefonit");
      }
    } catch {
      showToast("Nuk u arrit aktivizimi i njoftimeve");
    }
  }, [refreshPushStatus, showToast]);

  const handleTriggerLockScreenRingCheck = useCallback(async () => {
    const token = sessionRef.current?.token;
    if (!token) return;
    try {
      const resp = await fetch(apiUrl("/api/push/ring-check"), {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await resp.json().catch(() => ({}))) as { error?: string };
      if (!resp.ok) {
        showToast(
          data.error || "Aktivizo njoftimet fillimisht për të verifikuar zilen në Lock Screen"
        );
        return;
      }
      showToast("Zilja e verifikimit do të vijë pas 5 sekondash — kyç ekranin e telefonit!");
    } catch {
      showToast("Nuk u arrit dërgimi i ziles së verifikimit");
    }
  }, [showToast]);

  // Perform Login / Register / Silent Resume
  const performLogin = useCallback(
    async (
      mode: "login" | "register",
      displayName: string,
      rawUsername: string,
      password = "",
      resume = false,
      recoveryPin?: string,
      firebaseIdToken?: string
    ) => {
      if (!resume) {
        setLoginLoading(true);
        setLoginCanRecover(false);
      }
      setLoginError(null);

      const hydrateCachedSession = async (uname: string, dName: string, dId: string) => {
        try {
          const rawProf = localStorage.getItem(STORAGE_KEYS.PROFILE);
          const parsedProf = rawProf ? JSON.parse(rawProf) : null;
          const kp = await getOrCreateIdentityKeyPair(uname, dId);
          privateKeyJwkRef.current = kp.privateKeyJwk;
          const fallbackSession: UserSession = {
            displayName: parsedProf?.displayName || dName || uname,
            username: uname,
            initials: parsedProf?.initials || uname.slice(1, 3).toUpperCase(),
            avatarUrl: parsedProf?.avatarUrl ?? null,
            isDeveloper: Boolean(parsedProf?.isDeveloper || uname === "@developer"),
            deviceId: dId,
            token: sessionRef.current?.token || parsedProf?.token || "",
            publicKeyJwk: parsedProf?.publicKeyJwk || kp.publicKeyJwk,
            chatFolders: parsedProf?.chatFolders || {},
            autoReplyEnabled: Boolean(parsedProf?.autoReplyEnabled),
            autoReplyMessage: parsedProf?.autoReplyMessage,
            appLockEnabled: Boolean(parsedProf?.appLockEnabled),
            appLockMode: parsedProf?.appLockMode || "both",
            appLockOnEveryOpen: parsedProf?.appLockOnEveryOpen ?? true,
            webauthnCredentialId: parsedProf?.webauthnCredentialId ?? null,
            displayNameChangedAt: parsedProf?.displayNameChangedAt ?? null,
            nextDisplayNameChangeAt: parsedProf?.nextDisplayNameChangeAt ?? null,
          };
          const rawCache = localStorage.getItem(`wa_offline_cache_v1_${uname}`);
          if (rawCache && chatsRef.current.length === 0) {
            const cached = JSON.parse(rawCache);
            setChats(cached.chats || []);
            setDirectoryUsers(cached.directoryUsers || []);
            setStories(cached.stories || []);
            setActiveChatId(cached.chats?.[0]?.id || null);
          }
          if (!sessionRef.current) {
            setSession(fallbackSession);
            if (
              fallbackSession.appLockEnabled &&
              fallbackSession.appLockOnEveryOpen !== false &&
              !fallbackSession.isDeveloper &&
              !appLockUnlockedOnceRef.current
            ) {
              setAppLocked(true);
            }
          }
          return true;
        } catch {
          return false;
        }
      };

      try {
        const cleaned = rawUsername
          .trim()
          .toLowerCase()
          .replace(/^@+/, "")
          .replace(/[^a-z0-9._-]/g, "");
        if (!cleaned) {
          setLoginError("Vendos një @username të vlefshëm.");
          setLoginLoading(false);
          return;
        }
        const uname = `@${cleaned}`;

        let savedResumeToken = "";
        try {
          const rawProf = localStorage.getItem(STORAGE_KEYS.PROFILE);
          if (rawProf) {
            const parsedProf = JSON.parse(rawProf) as { token?: string; username?: string };
            if (parsedProf?.username === uname && parsedProf.token) {
              savedResumeToken = parsedProf.token;
            }
          }
        } catch {
          // ignore
        }

        const bootResp = await fetch(apiUrl("/api/bootstrap"));
        if (bootResp.ok) {
          const boot = await bootResp.json();
          anchorPubJwkRef.current = boot.anchorPublicKeyJwk;
        }

        let keyPair = await getOrCreateIdentityKeyPair(uname, deviceId);
        let keyBackupEncrypted: string | undefined;
        const backupSecret = password.trim() || recoveryPin?.trim() || "";
        if (!resume && uname !== "@developer" && backupSecret.length >= 4) {
          keyBackupEncrypted = await encryptKeyPairBackup(uname, backupSecret, keyPair);
        }

        const headers: Record<string, string> = { "Content-Type": "application/json" };
        const bearerTok = sessionRef.current?.token || savedResumeToken;
        if (resume && bearerTok) {
          headers.Authorization = `Bearer ${bearerTok}`;
        }

        const resp = await fetch(apiUrl("/api/auth/login"), {
          method: "POST",
          headers,
          body: JSON.stringify({
            mode,
            displayName: displayName.trim(),
            username: uname,
            password,
            deviceId,
            publicKeyJwk: keyPair.publicKeyJwk,
            resume,
            resumeToken: bearerTok || undefined,
            ...(recoveryPin ? { recoveryPin } : {}),
            ...(keyBackupEncrypted ? { keyBackupEncrypted } : {}),
            ...(firebaseIdToken ? { firebaseIdToken } : {}),
          }),
        });

        const data = await resp.json();
        if (!resp.ok) {
          if (resp.status === 403 && data.banned) {
            try {
              localStorage.removeItem(STORAGE_KEYS.PROFILE);
            } catch {
              // ignore
            }
            setSession(null);
            setLoginError(data.error || "Llogaria jote është bllokuar (BAN).");
            setLoginLoading(false);
            return;
          }
          if (resume) {
            if (resp.status === 401) {
              try {
                localStorage.removeItem(STORAGE_KEYS.PROFILE);
              } catch {
                // ignore
              }
              setSession(null);
              return;
            }
            await hydrateCachedSession(uname, displayName, deviceId);
            return;
          }
          if (resp.status === 403 && data.canRecover) {
            setLoginCanRecover(true);
          }
          setLoginError(data.error || "Hyrja dështoi.");
          setLoginLoading(false);
          return;
        }

        let finalPubKey = data.user.publicKeyJwk;
        if (data.user.isDeveloper && data.developerKeyPair) {
          privateKeyJwkRef.current = data.developerKeyPair.privateKeyJwk;
          await getOrCreateIdentityKeyPair(uname, deviceId, data.developerKeyPair);
          finalPubKey = data.developerKeyPair.publicKeyJwk;
        } else {
          if (data.restoredKeyBackup && backupSecret) {
            const recovered = await decryptKeyPairBackup(
              uname,
              backupSecret,
              data.restoredKeyBackup
            );
            if (recovered) {
              keyPair = await getOrCreateIdentityKeyPair(uname, deviceId, recovered);
              finalPubKey = recovered.publicKeyJwk;
            }
          }
          privateKeyJwkRef.current = keyPair.privateKeyJwk;
        }

        const newSession: UserSession = {
          displayName: data.user.displayName,
          username: data.user.username,
          initials: data.user.initials,
          avatarUrl: data.user.avatarUrl ?? null,
          isDeveloper: Boolean(data.user.isDeveloper),
          deviceId: data.user.deviceId,
          token: data.token,
          publicKeyJwk: finalPubKey,
          hasVaultPin: Boolean(data.user.hasVaultPin),
          hiddenChatIds: Array.isArray(data.user.hiddenChatIds) ? data.user.hiddenChatIds : [],
          chatFolders: data.user.chatFolders || {},
          autoReplyEnabled: Boolean(data.user.autoReplyEnabled),
          autoReplyMessage: data.user.autoReplyMessage,
          appLockEnabled: Boolean(data.user.appLockEnabled),
          appLockMode: data.user.appLockMode || "both",
          appLockOnEveryOpen: data.user.appLockOnEveryOpen ?? true,
          webauthnCredentialId: data.user.webauthnCredentialId ?? null,
          displayNameChangedAt: data.user.displayNameChangedAt ?? null,
          nextDisplayNameChangeAt: data.user.nextDisplayNameChangeAt ?? null,
        };

        try {
          localStorage.setItem(
            STORAGE_KEYS.PROFILE,
            JSON.stringify({
              displayName: newSession.displayName,
              username: newSession.username,
              initials: newSession.initials,
              avatarUrl: newSession.avatarUrl,
              isDeveloper: newSession.isDeveloper,
              deviceId: newSession.deviceId,
              publicKeyJwk: newSession.publicKeyJwk,
              token: newSession.token,
              chatFolders: newSession.chatFolders,
              autoReplyEnabled: newSession.autoReplyEnabled,
              autoReplyMessage: newSession.autoReplyMessage,
              appLockEnabled: newSession.appLockEnabled,
              appLockMode: newSession.appLockMode,
              appLockOnEveryOpen: newSession.appLockOnEveryOpen,
              webauthnCredentialId: newSession.webauthnCredentialId,
              displayNameChangedAt: newSession.displayNameChangedAt,
              nextDisplayNameChangeAt: newSession.nextDisplayNameChangeAt,
            })
          );
        } catch {
          // ignore
        }

        if (!resume) {
          appLockUnlockedOnceRef.current = true;
          setAppLocked(false);
        }
        setSession(newSession);
        await syncFromServer(newSession);
        if (!resume) {
          showToast(
            mode === "register"
              ? `Llogaria ${newSession.username} u krijua me sukses!`
              : `Hyrja u krye si ${newSession.username}`
          );
        }
      } catch {
        if (resume) {
          const cleaned = rawUsername
            .trim()
            .toLowerCase()
            .replace(/^@+/, "")
            .replace(/[^a-z0-9._-]/g, "");
          if (cleaned) {
            await hydrateCachedSession(`@${cleaned}`, displayName, deviceId);
          }
          return;
        }
        setLoginError("Nuk u arrit lidhja me serverin.");
      } finally {
        setLoginLoading(false);
        setBootingSession(false);
      }
    },
    [deviceId, showToast, syncFromServer]
  );

  performLoginRef.current = performLogin;

  // Debounced non-blocking offline cache
  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(() => {
      try {
        const lightweightChats = chats.map((c) => ({
          ...c,
          messages: c.messages.slice(-50).map((m) => ({
            ...m,
            localPlaintext: undefined,
          })),
        }));
        localStorage.setItem(
          `wa_offline_cache_v1_${session.username}`,
          JSON.stringify({ chats: lightweightChats, directoryUsers, stories })
        );
      } catch {
        // ignore quota
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [session, chats, directoryUsers, stories]);

  // Re-authenticate automatically if resumed offline and connectivity returns
  useEffect(() => {
    const handleBackOnline = () => {
      const curr = sessionRef.current;
      if (curr && !curr.token) {
        void performLogin("login", curr.displayName, curr.username, "", true);
      }
    };
    window.addEventListener("online", handleBackOnline);
    return () => window.removeEventListener("online", handleBackOnline);
  }, [performLogin]);

  // Resume 1-Time Login automatically on mount
  useEffect(() => {
    (async () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.PROFILE);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<UserSession>;
          if (parsed?.username && parsed.deviceId === deviceId) {
            const kp = await getOrCreateIdentityKeyPair(parsed.username, deviceId);
            privateKeyJwkRef.current = kp.privateKeyJwk;
            const rawCache = localStorage.getItem(`wa_offline_cache_v1_${parsed.username}`);
            if (rawCache) {
              try {
                const cached = JSON.parse(rawCache);
                setChats(cached.chats || []);
                setDirectoryUsers(cached.directoryUsers || []);
                setStories(cached.stories || []);
                setActiveChatId(cached.chats?.[0]?.id || null);
              } catch {
                // ignore
              }
            }
            const restored: UserSession = {
              displayName: parsed.displayName || parsed.username,
              username: parsed.username,
              initials: parsed.initials || "U",
              avatarUrl: parsed.avatarUrl ?? null,
              isDeveloper: Boolean(parsed.isDeveloper),
              deviceId,
              token: parsed.token || "",
              publicKeyJwk: parsed.publicKeyJwk || kp.publicKeyJwk,
              chatFolders: parsed.chatFolders || {},
              autoReplyEnabled: Boolean(parsed.autoReplyEnabled),
              autoReplyMessage: parsed.autoReplyMessage,
              appLockEnabled: Boolean(parsed.appLockEnabled),
              appLockMode: parsed.appLockMode || "both",
              appLockOnEveryOpen: parsed.appLockOnEveryOpen ?? true,
              webauthnCredentialId: parsed.webauthnCredentialId ?? null,
              displayNameChangedAt: parsed.displayNameChangedAt ?? null,
              nextDisplayNameChangeAt: parsed.nextDisplayNameChangeAt ?? null,
            };
            if (
              restored.appLockEnabled &&
              restored.appLockOnEveryOpen !== false &&
              !restored.isDeveloper
            ) {
              setAppLocked(true);
            }
            setSession(restored);
            setBootingSession(false);
            void performLogin("login", parsed.displayName || "", parsed.username, "", true);
            return;
          }
        }
      } catch {
        // ignore
      }
      setBootingSession(false);
    })();
  }, [deviceId, performLogin]);

  // Always search ALL registered users (online + offline) from server when typing in search bar
  useEffect(() => {
    if (!session?.token || !searchQuery.trim()) return;
    const timer = setTimeout(async () => {
      try {
        const resp = await fetch(
          apiUrl(`/api/users/search?q=${encodeURIComponent(searchQuery.trim())}`),
          {
            headers: { Authorization: `Bearer ${session.token}` },
          }
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as { users?: DirectoryUser[] };
        if (Array.isArray(data.users) && data.users.length > 0) {
          setDirectoryUsers((prev) => {
            const byName = new Map<string, DirectoryUser>();
            for (const u of prev) byName.set(u.username, u);
            for (const u of data.users!) byName.set(u.username, u);
            return Array.from(byName.values());
          });
        }
      } catch {
        // ignore offline
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery, session?.token]);

  // Encrypt & send outgoing message to any target chatId
  const sendEncryptedMessageToChat = useCallback(
    async (
      targetChatId: string,
      type: ChatMessage["type"],
      plainPayload: MessagePayloadPlain,
      devMode: "internal" | "system" = "internal",
      mentions?: string[],
      silent = false
    ) => {
      const sess = sessionRef.current;
      const chat = chatsRef.current.find((c) => c.id === targetChatId);
      const myPriv = privateKeyJwkRef.current;
      const anchorPub = anchorPubJwkRef.current;

      if (!sess || !chat || !myPriv) return;

      const finalPayload: MessagePayloadPlain =
        mentions && mentions.length > 0 ? { ...plainPayload, mentions } : plainPayload;

      const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nowStr = formatTimeNow();
      const nowTs = Date.now();
      const isInternalDevNote = sess.isDeveloper && devMode === "internal";
      const durMs =
        !isInternalDevNote && chat.disappearMode
          ? DISAPPEAR_DURATION_MS[chat.disappearMode] || 0
          : 0;
      const expiresAt = durMs ? nowTs + durMs : null;

      const isViewOnce =
        Boolean(finalPayload.viewOnce) &&
        (type === "photo" || type === "video" || type === "voice");

      const optimisticMsg: ChatMessage = {
        id: msgId,
        chatId: chat.id,
        senderUsername:
          sess.isDeveloper && !isInternalDevNote ? "@system" : sess.username,
        senderName:
          sess.isDeveloper && !isInternalDevNote ? "Njoftim Sistemi" : sess.displayName,
        senderType: sess.isDeveloper && !isInternalDevNote ? "system_note" : "user",
        type,
        time: nowStr,
        dateLabel: "Sot",
        createdAt: nowTs,
        expiresAt,
        status: "pending",
        reactions: [],
        starredBy: {},
        pollData: type === "poll" && finalPayload.poll ? finalPayload.poll : null,
        silent: Boolean(silent),
        viewOnce: isViewOnce,
        viewOnceOpenedBy: {},
        decrypted: finalPayload,
        localPlaintext: finalPayload,
        isInternalDevNote,
      };

      setChats((prev) => {
        const updated = prev.map((c) =>
          c.id === chat.id
            ? {
                ...c,
                lastTime: nowStr,
                lastActivityAt: nowTs,
                messages: [...c.messages, optimisticMsg],
              }
            : c
        );
        return [...updated].sort((a, b) => b.lastActivityAt - a.lastActivityAt);
      });

      let encrypted: EncryptedEnvelope | undefined;
      let encryptedByRecipient: Record<string, EncryptedEnvelope> | undefined;
      let anchorEncrypted: EncryptedEnvelope | undefined;

      if (anchorPub) {
        anchorEncrypted = await encryptPayloadWithKey(
          myPriv,
          sess.publicKeyJwk,
          anchorPub,
          finalPayload
        );
      }

      if (sess.isDeveloper) {
        if (!isInternalDevNote) {
          encryptedByRecipient = {};
          for (const p of chat.participants) {
            const peerUser = directoryUsersRef.current.find((u) => u.username === p);
            if (peerUser?.publicKeyJwk) {
              encryptedByRecipient[p] = await encryptPayloadWithKey(
                myPriv,
                sess.publicKeyJwk,
                peerUser.publicKeyJwk,
                finalPayload
              );
            }
          }
        }
      } else if (chat.isGroup || chat.participants.length > 2) {
        encryptedByRecipient = {};
        for (const p of chat.participants) {
          if (p === "@developer") continue;
          const pubKey =
            p === sess.username
              ? sess.publicKeyJwk
              : directoryUsersRef.current.find((u) => u.username === p)?.publicKeyJwk;
          if (pubKey) {
            encryptedByRecipient[p] = await encryptPayloadWithKey(
              myPriv,
              sess.publicKeyJwk,
              pubKey,
              finalPayload
            );
          }
        }
      } else {
        const peerUsername = chat.participants.find((p) => p !== sess.username);
        const peerUser = directoryUsersRef.current.find((u) => u.username === peerUsername);
        if (peerUser?.publicKeyJwk) {
          encrypted = await encryptPayloadWithKey(
            myPriv,
            sess.publicKeyJwk,
            peerUser.publicKeyJwk,
            finalPayload
          );
        }
      }

      sendWsPayload({
        type: "message:send",
        chatId: chat.id,
        message: {
          id: msgId,
          type,
          encrypted,
          encryptedByRecipient,
          anchorEncrypted,
          pollData: type === "poll" && finalPayload.poll ? finalPayload.poll : undefined,
          isInternalDevNote,
          silent: Boolean(silent),
          viewOnce: isViewOnce,
          viewOnceMediaId: isViewOnce ? finalPayload.mediaId : undefined,
        },
      });
      return msgId;
    },
    [sendWsPayload]
  );

  const sendEncryptedMessage = useCallback(
    async (
      type: ChatMessage["type"],
      plainPayload: MessagePayloadPlain,
      devMode: "internal" | "system" = "internal",
      mentions?: string[],
      silent = false
    ) => {
      if (!activeChatIdRef.current) return undefined;
      return sendEncryptedMessageToChat(
        activeChatIdRef.current,
        type,
        plainPayload,
        devMode,
        mentions,
        silent
      );
    },
    [sendEncryptedMessageToChat]
  );

  const handleRequestDirectChat = useCallback(
    (user: DirectoryUser) => {
      if (!session) return;
      const existing = chatsRef.current.find(
        (c) =>
          !c.isGroup &&
          c.participants.includes(user.username) &&
          !c.hiddenForUsers?.[session.username]
      );
      if (existing) {
        setSearchQuery("");
        handleSelectChat(existing.id);
        return;
      }
      setPendingRequestTarget(user);
    },
    [session, handleSelectChat]
  );

  const handleConfirmNewChatRequest = useCallback(
    async (user: DirectoryUser, disappearMode: DisappearMode) => {
      if (!session?.token) return;
      try {
        const resp = await fetch(apiUrl("/api/chats"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({ targetUsername: user.username, disappearMode }),
        });
        if (!resp.ok) {
          showToast("Nuk u arrit dërgimi i kërkesës");
          return;
        }
        const data = await resp.json();
        const chat: ChatRoom = data.chat;
        setChats((prev) => {
          const exists = prev.some((c) => c.id === chat.id);
          if (exists) return prev.map((c) => (c.id === chat.id ? chat : c));
          return [chat, ...prev];
        });
        setSearchQuery("");
        handleSelectChat(chat.id);
        showToast(`Kërkesa për bisedë u dërgua te ${user.username}`);
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [session, handleSelectChat, showToast]
  );

  const handleRespondRequest = useCallback(
    async (chatId: string, decision: "accept" | "decline") => {
      if (!session?.token) return;
      try {
        const resp = await fetch(apiUrl(`/api/chats/${encodeURIComponent(chatId)}/respond`), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({ decision }),
        });
        if (!resp.ok) {
          showToast("Veprimi dështoi");
          return;
        }
        const data = await resp.json();
        if (data.removed || (decision === "decline" && !session.isDeveloper)) {
          const removedSet = new Set<string>(
            Array.isArray(data.removedIds) && data.removedIds.length > 0
              ? data.removedIds.map(String)
              : [chatId]
          );
          setChats((prev) => prev.filter((c) => !removedSet.has(c.id)));
          setActiveChatId((prev) => (prev && removedSet.has(prev) ? null : prev));
          setMobileChatOpen(false);
          showToast("Ftesa u refuzua dhe u fshi");
        } else {
          const updatedChat: ChatRoom = data.chat;
          const extraTopics: ChatRoom[] = Array.isArray(data.topics) ? data.topics : [];
          const extraVoice: VoiceChannel[] = Array.isArray(data.voiceChannels)
            ? data.voiceChannels
            : [];
          setChats((prev) => {
            const incoming = [updatedChat, ...extraTopics];
            const incomingMap = new Map(incoming.map((c) => [c.id, c]));
            const next = prev.map((c) => incomingMap.get(c.id) || c);
            for (const inc of incoming) {
              if (!next.some((x) => x.id === inc.id)) {
                next.push(inc);
              }
            }
            return next;
          });
          if (extraVoice.length > 0) {
            setVoiceChannels((prev) => {
              const seen = new Set(prev.map((v) => v.id));
              return [...prev, ...extraVoice.filter((v) => !seen.has(v.id))];
            });
          }
          showToast(
            updatedChat.isGroup
              ? `U bashkove në grupin "${updatedChat.name}"`
              : "Kërkesa u pranua! Tani mund të bisedoni"
          );
        }
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [session, showToast]
  );

  const handleCreateGroup = useCallback(
    async (name: string, members: string[], disappearMode: DisappearMode) => {
      if (!session?.token) return;
      try {
        const resp = await fetch(apiUrl("/api/groups"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({ name, members, disappearMode }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          showToast(data.error || "Krijimi i grupit dështoi");
          return;
        }
        const newGroup: ChatRoom = data.chat;
        const topicChats: ChatRoom[] = Array.isArray(data.topics) ? data.topics : [];
        const newVoiceChannel: VoiceChannel | undefined = data.voiceChannel;

        setChats((prev) => {
          const added = [newGroup, ...topicChats];
          const addedIds = new Set(added.map((x) => x.id));
          return [...added, ...prev.filter((c) => !addedIds.has(c.id))];
        });
        if (newVoiceChannel) {
          setVoiceChannels((prev) =>
            prev.some((vc) => vc.id === newVoiceChannel.id) ? prev : [...prev, newVoiceChannel]
          );
        }
        handleSelectChat(newGroup.id);
        showToast(`Grupi "${newGroup.name}" me tema dhe dhomë zëri u krijua`);
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [session, handleSelectChat, showToast]
  );

  const handleCreateTopic = useCallback(
    async (groupId: string, name: string) => {
      if (!session?.token) return;
      try {
        const resp = await fetch(apiUrl(`/api/groups/${encodeURIComponent(groupId)}/topics`), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({ name }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          showToast(data.error || "Krijimi i temës dështoi");
          return;
        }
        const topic: ChatRoom = data.topic;
        setChats((prev) => (prev.some((c) => c.id === topic.id) ? prev : [topic, ...prev]));
        handleSelectChat(topic.id);
        showToast(`Tema #${topic.name} u krijua`);
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [session, handleSelectChat, showToast]
  );

  const handleDeleteTopic = useCallback(
    async (groupId: string, topicId: string) => {
      if (!session?.token) return;
      try {
        const resp = await fetch(
          apiUrl(`/api/groups/${encodeURIComponent(groupId)}/topics/${encodeURIComponent(topicId)}`),
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${session.token}` },
          }
        );
        const data = await resp.json();
        if (!resp.ok) {
          showToast(data.error || "Fshirja e temës dështoi");
          return;
        }
        const deletedId = String(data.deletedChatId || "");
        setChats((prev) => prev.filter((c) => c.id !== deletedId));
        if (activeChatIdRef.current === deletedId) {
          handleSelectChat(groupId);
        }
        showToast("Tema u fshi");
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [session, handleSelectChat, showToast]
  );

  const handleCreateVoiceChannel = useCallback(
    async (groupId: string, name: string) => {
      if (!session?.token) return;
      try {
        const resp = await fetch(
          apiUrl(`/api/groups/${encodeURIComponent(groupId)}/voice-channels`),
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.token}`,
            },
            body: JSON.stringify({ name }),
          }
        );
        const data = await resp.json();
        if (!resp.ok) {
          showToast(data.error || "Krijimi i dhomës së zërit dështoi");
          return;
        }
        const vc: VoiceChannel = data.channel;
        setVoiceChannels((prev) => (prev.some((x) => x.id === vc.id) ? prev : [...prev, vc]));
        showToast(`Dhoma "${vc.name}" u hap`);
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [session, showToast]
  );

  const handleUpdateGroupRoles = useCallback(
    async (groupId: string, roles: GroupRole[], memberRoles: Record<string, string>) => {
      if (!session?.token) return;
      try {
        const resp = await fetch(apiUrl(`/api/groups/${encodeURIComponent(groupId)}/roles`), {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({ roles, memberRoles }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          showToast(data.error || "Ruajtja e roleve dështoi");
          return;
        }
        setChats((prev) => {
          const target = prev.find((c) => c.id === groupId);
          const rootGroupId = target?.parentChatId || groupId;
          return prev.map((c) =>
            c.id === rootGroupId || c.parentChatId === rootGroupId
              ? { ...c, roles, memberRoles }
              : c
          );
        });
        showToast("Rolet & lejet u përditësuan");
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [session, showToast]
  );

  const handleLeaveGroup = useCallback(
    async (groupId: string) => {
      if (!session?.token || session.isDeveloper) return;
      try {
        const resp = await fetch(apiUrl(`/api/groups/${encodeURIComponent(groupId)}/leave`), {
          method: "POST",
          headers: { Authorization: `Bearer ${session.token}` },
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          showToast(data.error || "Dalja nga grupi dështoi");
          return;
        }
        const removedSet = new Set<string>(
          Array.isArray(data.removedIds) && data.removedIds.length > 0
            ? data.removedIds.map(String)
            : [groupId]
        );
        setChats((prev) => prev.filter((c) => !removedSet.has(c.id)));
        setVoiceChannels((prev) => prev.filter((vc) => vc.chatId !== groupId));
        setActiveChatId((prev) => (prev && removedSet.has(prev) ? null : prev));
        setMobileChatOpen(false);
        showToast("Dole nga grupi dhe biseda u fshi nga lista jote");
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [session, showToast]
  );

  const handleRemoveGroupMember = useCallback(
    async (groupId: string, targetUsername: string) => {
      if (!session?.token) return;
      try {
        const resp = await fetch(
          apiUrl(`/api/groups/${encodeURIComponent(groupId)}/remove-member`),
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.token}`,
            },
            body: JSON.stringify({ username: targetUsername }),
          }
        );
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          showToast(data.error || "Heqja e anëtarit dështoi");
          return;
        }
        if (data.chat) {
          const updated: ChatRoom = data.chat;
          const rootId = updated.parentChatId || updated.id;
          setChats((prev) =>
            prev.map((c) => {
              if (c.id === updated.id) return updated;
              if (c.parentChatId === rootId) {
                return {
                  ...c,
                  participants: updated.participants,
                  pendingInviteUsers: updated.pendingInviteUsers,
                  memberRoles: updated.memberRoles,
                  statusText: updated.statusText,
                };
              }
              return c;
            })
          );
        }
        showToast(`${targetUsername} u hoq nga grupi`);
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [session, showToast]
  );

  const handlePinMessage = useCallback(
    async (chatId: string, messageId: string | null, remove = false) => {
      if (!session?.token) return;
      try {
        const action = !messageId || remove ? "unpin" : "pin";
        const resp = await fetch(apiUrl(`/api/chats/${encodeURIComponent(chatId)}/pin`), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({ messageId, action }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          showToast(data.error || "Fiksimi dështoi");
          return;
        }
        const updated: ChatRoom | undefined = data.chat;
        if (updated) {
          setChats((prev) =>
            prev.map((c) =>
              c.id === chatId
                ? {
                    ...c,
                    pinnedMessageId: updated.pinnedMessageId ?? null,
                    pinnedMessageIds: updated.pinnedMessageIds ?? [],
                  }
                : c
            )
          );
        }
        showToast(action === "unpin" ? "Fiksimi u hoq" : "Mesazhi u fiksua në krye");
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [session, showToast]
  );

  const handleImportOrCreateStickerPack = useCallback(
    async (payload: { name: string; stickers: StickerItem[]; isPublic?: boolean }) => {
      if (!session?.token) return;
      try {
        const resp = await fetch(apiUrl("/api/stickers"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify(payload),
        });
        const data = await resp.json();
        if (!resp.ok) {
          showToast(data.error || "Ruajtja e paketës së sticker-ave dështoi");
          return;
        }
        const pack: StickerPack = data.pack;
        setStickerPacks((prev) => [pack, ...prev.filter((p) => p.id !== pack.id)]);
        showToast(`Paketa "${pack.name}" u ruajt!`);
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [session, showToast]
  );

  const handleSaveRecoveryBackup = useCallback(
    async (recoveryPin: string): Promise<boolean> => {
      const sess = sessionRef.current;
      const priv = privateKeyJwkRef.current;
      if (!sess?.token || !priv || sess.isDeveloper) return false;
      try {
        const keyBackupEncrypted = await encryptKeyPairBackup(sess.username, recoveryPin, {
          publicKeyJwk: sess.publicKeyJwk,
          privateKeyJwk: priv,
        });
        const resp = await fetch(apiUrl("/api/auth/recovery-backup"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sess.token}`,
          },
          body: JSON.stringify({ recoveryPin, keyBackupEncrypted }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          showToast(data.error || "Ruajtja e kodit dështoi");
          return false;
        }
        showToast("Backup i çelësave E2EE u ruajt me sukses!");
        return true;
      } catch {
        showToast("Gabim gjatë ruajtjes së backup-it");
        return false;
      }
    },
    [showToast]
  );

  const handleSetupVaultPin = useCallback(
    async (pin: string, currentPin?: string, webauthnCredentialId?: string): Promise<boolean> => {
      const sess = sessionRef.current;
      if (!sess?.token || sess.isDeveloper) return false;
      try {
        const resp = await fetch(apiUrl("/api/vault/setup"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sess.token}`,
          },
          body: JSON.stringify({
            pin,
            ...(currentPin ? { currentPin } : {}),
            ...(webauthnCredentialId !== undefined ? { webauthnCredentialId } : {}),
          }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          showToast(data.error || "Ruajtja e PIN-it dështoi");
          return false;
        }
        setSession((prev) =>
          prev
            ? {
                ...prev,
                hasVaultPin: true,
                webauthnCredentialId: data.webauthnCredentialId ?? prev.webauthnCredentialId ?? null,
              }
            : prev
        );
        showToast("PIN-i i Kasafortës u ruajt");
        return true;
      } catch {
        showToast("Gabim rrjeti");
        return false;
      }
    },
    [showToast]
  );

  const handleVerifyVaultPin = useCallback(async (pin: string): Promise<boolean> => {
    const sess = sessionRef.current;
    if (!sess?.token) return false;
    try {
      const resp = await fetch(apiUrl("/api/vault/verify-pin"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sess.token}`,
        },
        body: JSON.stringify({ pin }),
      });
      if (!resp.ok) return false;
      const data = await resp.json();
      if (Array.isArray(data.hiddenChatIds)) {
        setSession((prev) =>
          prev ? { ...prev, hiddenChatIds: data.hiddenChatIds } : prev
        );
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  const handleRegisterVaultBiometric = useCallback(
    async (credentialId: string | null) => {
      const sess = sessionRef.current;
      if (!sess?.token) return;
      try {
        const resp = await fetch(apiUrl("/api/vault/biometric"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sess.token}`,
          },
          body: JSON.stringify({ credentialId }),
        });
        if (!resp.ok) {
          showToast("Aktivizimi i biometrisë dështoi");
          return;
        }
        setSession((prev) => (prev ? { ...prev, webauthnCredentialId: credentialId } : prev));
        showToast("Face ID / Gjurma e Gishtit u lidh me Kasafortën!");
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [showToast]
  );

  const handleToggleHideChat = useCallback(
    async (chatId: string) => {
      const sess = sessionRef.current;
      if (!sess?.token || sess.isDeveloper) return;
      if (!sess.hasVaultPin) {
        setVaultModal({ open: true, mode: "setup" });
        showToast("Vendos fillimisht PIN-in e Kasafortës");
        return;
      }
      try {
        const resp = await fetch(apiUrl("/api/vault/toggle-chat"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sess.token}`,
          },
          body: JSON.stringify({ chatId }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          showToast(data.error || "Veprimi dështoi");
          return;
        }
        const nextHidden: string[] = Array.isArray(data.hiddenChatIds) ? data.hiddenChatIds : [];
        setSession((prev) => (prev ? { ...prev, hiddenChatIds: nextHidden } : prev));
        if (data.hidden && !vaultUnlocked) {
          const visibleFallback = chatsRef.current.find(
            (c) => !c.parentChatId && !nextHidden.includes(c.id)
          );
          setActiveChatId(visibleFallback?.id || null);
          setMobileChatOpen(false);
        }
        showToast(
          data.hidden ? "Biseda u fsheh në Kasafortë 🔒" : "Biseda u rikthye në listën kryesore"
        );
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [showToast, vaultUnlocked]
  );

  const handleDevBanUser = useCallback(
    async (username: string, reason: string) => {
      const sess = sessionRef.current;
      if (!sess?.token || !sess.isDeveloper) return;
      try {
        const resp = await fetch(apiUrl(`/api/dev/users/${encodeURIComponent(username)}/ban`), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sess.token}`,
          },
          body: JSON.stringify({ reason }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          showToast(data.error || "Bllokimi dështoi");
          return;
        }
        if (data.user) {
          setDirectoryUsers((prev) =>
            prev.map((u) => (u.username === data.user.username ? data.user : u))
          );
        }
        showToast(`${username} u bllokua (BAN)`);
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [showToast]
  );

  const handleDevUnbanUser = useCallback(
    async (username: string) => {
      const sess = sessionRef.current;
      if (!sess?.token || !sess.isDeveloper) return;
      try {
        const resp = await fetch(apiUrl(`/api/dev/users/${encodeURIComponent(username)}/unban`), {
          method: "POST",
          headers: { Authorization: `Bearer ${sess.token}` },
        });
        const data = await resp.json();
        if (!resp.ok) {
          showToast(data.error || "Heqja e ban-it dështoi");
          return;
        }
        if (data.user) {
          setDirectoryUsers((prev) =>
            prev.map((u) => (u.username === data.user.username ? data.user : u))
          );
        }
        showToast(`Ban-i u hoq për ${username}`);
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [showToast]
  );

  const handleDevResetDevice = useCallback(
    async (username: string) => {
      const sess = sessionRef.current;
      if (!sess?.token || !sess.isDeveloper) return;
      try {
        const resp = await fetch(
          apiUrl(`/api/dev/users/${encodeURIComponent(username)}/reset-device`),
          {
            method: "POST",
            headers: { Authorization: `Bearer ${sess.token}` },
          }
        );
        const data = await resp.json();
        if (!resp.ok) {
          showToast(data.error || "Lirimi i pajisjes dështoi");
          return;
        }
        setDeviceRegistry((prev) => {
          const next = { ...prev };
          delete next[username];
          return next;
        });
        if (data.user) {
          setDirectoryUsers((prev) =>
            prev.map((u) => (u.username === data.user.username ? data.user : u))
          );
        }
        showToast(`Pajisja u lirua për ${username}`);
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [showToast]
  );

  const handleUpdateDisappearMode = useCallback(
    async (chatId: string, mode: DisappearMode) => {
      if (!session?.token) return;
      try {
        const resp = await fetch(apiUrl(`/api/chats/${encodeURIComponent(chatId)}/settings`), {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({ disappearMode: mode }),
        });
        if (!resp.ok) {
          showToast("Ndryshimi dështoi");
          return;
        }
        const data = await resp.json();
        const updatedChat: ChatRoom = data.chat;
        setChats((prev) => prev.map((c) => (c.id === chatId ? updatedChat : c)));
        showToast(
          mode === "never"
            ? "Mesazhet nuk do të fshihen kurrë"
            : `Mesazhet do të fshihen pas ${getDisappearLabel(mode)}`
        );
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [session, showToast]
  );

  const handleClearChatForMe = useCallback(
    async (chatId: string) => {
      if (!session?.token || session.isDeveloper) return;
      try {
        const resp = await fetch(apiUrl(`/api/chats/${encodeURIComponent(chatId)}/settings`), {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({ clearForMe: true }),
        });
        if (!resp.ok) {
          showToast("Fshirja dështoi");
          return;
        }
        setChats((prev) => prev.filter((c) => c.id !== chatId));
        setActiveChatId((prev) => (prev === chatId ? null : prev));
        setMobileChatOpen(false);
        showToast("Biseda u fshi nga pajisja jote");
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [session, showToast]
  );

  const handleSubmitFeedback = useCallback(
    async (category: FeedbackItem["category"], message: string) => {
      if (!session?.token) return;
      try {
        const resp = await fetch(apiUrl("/api/feedback"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({ category, message }),
        });
        if (!resp.ok) {
          showToast("Dërgimi i feedback-ut dështoi");
          return;
        }
        const data = await resp.json();
        if (session.isDeveloper && data.feedback) {
          setFeedbacks((prev) => [data.feedback, ...prev]);
        }
        showToast("Faleminderit! Feedback-u u dërgua");
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [session, showToast]
  );

  const handleLogout = useCallback(async () => {
    const token = sessionRef.current?.token;
    let endpoint: string | undefined;
    try {
      if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        endpoint = sub?.endpoint;
      }
    } catch {
      // ignore
    }
    if (token) {
      try {
        await fetch(apiUrl("/api/auth/logout"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(endpoint ? { endpoint } : {}),
        });
      } catch {
        // ignore
      }
    }
    try {
      localStorage.removeItem(STORAGE_KEYS.PROFILE);
    } catch {
      // ignore
    }
    stopIncomingRingtone();
    appLockUnlockedOnceRef.current = false;
    setAppLocked(false);
    setDevConsoleOpen(false);
    setDevActiveCalls([]);
    setScheduledCalls([]);
    setSeenByModalTarget(null);
    setScheduleCallModalOpen(false);
    setObserveVoiceRequest(null);
    setActiveLiveLocations({});
    setIncomingCall(null);
    setVaultUnlocked(false);
    setProfileOpen(false);
    setSession(null);
    setChats([]);
    setFeedbacks([]);
    setVoiceChannels([]);
    setVoiceParticipantsByChannel({});
    setActiveChatId(null);
  }, [stopIncomingRingtone]);

  const handleUpdateAvatar = useCallback(
    async (avatarUrl: string | null) => {
      const sess = sessionRef.current;
      if (!sess?.token || sess.isDeveloper) return;
      try {
        const resp = await fetch(apiUrl("/api/profile/avatar"), {
          method: avatarUrl ? "POST" : "DELETE",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sess.token}`,
          },
          body: avatarUrl ? JSON.stringify({ avatarUrl }) : undefined,
        });
        if (!resp.ok) {
          showToast("Ndryshimi i fotos së profilit dështoi");
          return;
        }
        setSession((prev) => (prev ? { ...prev, avatarUrl } : prev));
        setDirectoryUsers((prev) =>
          prev.map((u) => (u.username === sess.username ? { ...u, avatarUrl } : u))
        );
        try {
          const raw = localStorage.getItem(STORAGE_KEYS.PROFILE);
          if (raw) {
            const p = JSON.parse(raw);
            p.avatarUrl = avatarUrl;
            localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(p));
          }
        } catch {
          // ignore
        }
        showToast(avatarUrl ? "Fotoja e profilit u përditësua" : "Fotoja e profilit u hoq");
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [showToast]
  );

  const handleAssignChatFolder = useCallback(
    async (
      chatId: string,
      folder: "" | "familje" | "pune" | "miq" | "rendesishme"
    ) => {
      const sess = sessionRef.current;
      if (!sess?.token) return;
      const nextFolders = { ...(sess.chatFolders || {}) };
      if (!folder) {
        delete nextFolders[chatId];
      } else {
        nextFolders[chatId] = folder;
      }
      setSession((prev) => (prev ? { ...prev, chatFolders: nextFolders } : prev));
      try {
        await fetch(apiUrl("/api/users/folders"), {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sess.token}`,
          },
          body: JSON.stringify({ chatFolders: nextFolders }),
        });
        showToast(folder ? "Biseda u shtua në dosje" : "Biseda u hoq nga dosja");
      } catch {
        showToast("Ruajtja e dosjes dështoi");
      }
    },
    [showToast]
  );

  const handleUpdatePreferences = useCallback(
    async (patch: {
      autoReplyEnabled?: boolean;
      autoReplyMessage?: string;
      bio?: string;
      displayName?: string;
    }): Promise<{ ok: boolean; error?: string; nextDisplayNameChangeAt?: number | null }> => {
      const sess = sessionRef.current;
      if (!sess?.token) return { ok: false, error: "Sesioni nuk është aktiv." };
      try {
        const resp = await fetch(apiUrl("/api/users/preferences"), {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sess.token}`,
          },
          body: JSON.stringify(patch),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          const errMsg = data.error || "Ruajtja e preferencave dështoi";
          showToast(errMsg);
          return {
            ok: false,
            error: errMsg,
            nextDisplayNameChangeAt: data.nextAllowedAt ?? null,
          };
        }
        const nextDisplayName = data.displayName || patch.displayName;
        const nextInitials = data.initials;
        const nextChangedAt =
          data.displayNameChangedAt !== undefined ? data.displayNameChangedAt : undefined;
        const nextAllowedAt =
          data.nextDisplayNameChangeAt !== undefined ? data.nextDisplayNameChangeAt : undefined;
        setSession((prev) =>
          prev
            ? {
                ...prev,
                ...(patch.autoReplyEnabled !== undefined
                  ? { autoReplyEnabled: patch.autoReplyEnabled }
                  : {}),
                ...(patch.autoReplyMessage !== undefined
                  ? { autoReplyMessage: patch.autoReplyMessage }
                  : {}),
                ...(nextDisplayName ? { displayName: nextDisplayName } : {}),
                ...(nextInitials ? { initials: nextInitials } : {}),
                ...(nextChangedAt !== undefined ? { displayNameChangedAt: nextChangedAt } : {}),
                ...(nextAllowedAt !== undefined ? { nextDisplayNameChangeAt: nextAllowedAt } : {}),
              }
            : prev
        );
        if (nextDisplayName) {
          setDirectoryUsers((prev) =>
            prev.map((u) =>
              u.username === sess.username
                ? {
                    ...u,
                    name: nextDisplayName,
                    ...(nextInitials ? { initials: nextInitials } : {}),
                  }
                : u
            )
          );
          try {
            const raw = localStorage.getItem(STORAGE_KEYS.PROFILE);
            if (raw) {
              const p = JSON.parse(raw);
              p.displayName = nextDisplayName;
              if (nextInitials) p.initials = nextInitials;
              if (nextChangedAt !== undefined) p.displayNameChangedAt = nextChangedAt;
              if (nextAllowedAt !== undefined) p.nextDisplayNameChangeAt = nextAllowedAt;
              localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(p));
            }
          } catch {
            // ignore
          }
        }
        showToast(patch.displayName ? "Emri u përditësua" : "Preferencat u ruajtën");
        return {
          ok: true,
          nextDisplayNameChangeAt: nextAllowedAt ?? null,
        };
      } catch {
        showToast("Gabim rrjeti");
        return { ok: false, error: "Gabim rrjeti" };
      }
    },
    [showToast]
  );

  const handleSaveAppLock = useCallback(
    async (cfg: {
      enabled: boolean;
      pin?: string;
      mode: "pin" | "biometric" | "both";
      onEveryOpen: boolean;
      webauthnCredentialId?: string | null;
    }): Promise<boolean> => {
      const sess = sessionRef.current;
      if (!sess?.token || sess.isDeveloper) return false;
      try {
        const resp = await fetch(apiUrl("/api/security/app-lock"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sess.token}`,
          },
          body: JSON.stringify(cfg),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          showToast(data.error || "Ruajtja e kyçjes dështoi");
          return false;
        }
        appLockUnlockedOnceRef.current = true;
        setSession((prev) =>
          prev
            ? {
                ...prev,
                appLockEnabled: Boolean(cfg.enabled),
                appLockMode: cfg.mode,
                appLockOnEveryOpen: cfg.onEveryOpen,
                ...(cfg.webauthnCredentialId !== undefined
                  ? { webauthnCredentialId: cfg.webauthnCredentialId }
                  : {}),
              }
            : prev
        );
        try {
          const raw = localStorage.getItem(STORAGE_KEYS.PROFILE);
          if (raw) {
            const p = JSON.parse(raw);
            p.appLockEnabled = Boolean(cfg.enabled);
            p.appLockMode = cfg.mode;
            p.appLockOnEveryOpen = cfg.onEveryOpen;
            if (cfg.webauthnCredentialId !== undefined) {
              p.webauthnCredentialId = cfg.webauthnCredentialId;
            }
            localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(p));
          }
        } catch {
          // ignore
        }
        showToast(
          cfg.enabled
            ? "Kyçja e aplikacionit u aktivizua 🔐"
            : "Kyçja e aplikacionit u çaktivizua"
        );
        return true;
      } catch {
        showToast("Gabim rrjeti");
        return false;
      }
    },
    [showToast]
  );

  const handlePublishStory = useCallback(
    async (payload: RichStoryPayload | string) => {
      const sess = sessionRef.current;
      if (!sess?.token) return;
      const body: RichStoryPayload =
        typeof payload === "string"
          ? { text: payload, mediaType: "text" }
          : payload;
      try {
        const resp = await fetch(apiUrl("/api/stories"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sess.token}`,
          },
          body: JSON.stringify(body),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          showToast(data.error || "Publikimi i statusit dështoi");
          return;
        }
        if (data.story) {
          setStories((prev) =>
            prev.some((s) => s.id === data.story.id) ? prev : [data.story, ...prev]
          );
        }
        showToast("Statusi u publikua");
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [showToast]
  );

  const handleCommentStory = useCallback(
    async (storyId: string, text: string) => {
      const sess = sessionRef.current;
      if (!sess?.token || !text.trim()) return;
      try {
        const resp = await fetch(
          apiUrl(`/api/stories/${encodeURIComponent(storyId)}/comment`),
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${sess.token}`,
            },
            body: JSON.stringify({ text: text.trim() }),
          }
        );
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data.story) {
          setStories((prev) =>
            prev.map((s) => (s.id === data.story.id ? data.story : s))
          );
        }
      } catch {
        showToast("Komenti nuk u dërgua");
      }
    },
    [showToast]
  );

  const handleVoteStoryPoll = useCallback(
    async (storyId: string, optionId: string) => {
      const sess = sessionRef.current;
      if (!sess?.token) return;
      try {
        const resp = await fetch(apiUrl("/api/polls/vote"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sess.token}`,
          },
          body: JSON.stringify({ storyId, optionId }),
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data.story) {
          setStories((prev) =>
            prev.map((s) => (s.id === data.story.id ? data.story : s))
          );
        }
      } catch {
        showToast("Votimi dështoi");
      }
    },
    [showToast]
  );

  const handleVotePoll = useCallback(
    async (chatId: string, messageId: string, _pollId: string, optionId: string) => {
      const sess = sessionRef.current;
      if (!sess?.token || sess.isDeveloper) return;
      try {
        const resp = await fetch(apiUrl("/api/polls/vote"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sess.token}`,
          },
          body: JSON.stringify({ chatId, messageId, optionId }),
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data.message) {
          setChats((prev) =>
            prev.map((c) =>
              c.id === chatId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === messageId
                        ? { ...m, pollData: data.message.pollData }
                        : m
                    ),
                  }
                : c
            )
          );
        }
      } catch {
        showToast("Votimi dështoi");
      }
    },
    [showToast]
  );

  const handleEditMessage = useCallback(
    async (chatId: string, msg: ChatMessage, newText: string) => {
      const sess = sessionRef.current;
      const myPriv = privateKeyJwkRef.current;
      const anchorPub = anchorPubJwkRef.current;
      const chat = chatsRef.current.find((c) => c.id === chatId);
      if (!sess || !myPriv || !chat) return;

      const updatedPayload: MessagePayloadPlain = {
        ...(msg.decrypted || msg.localPlaintext || {}),
        text: newText,
        editedText: newText,
      };

      let encrypted: EncryptedEnvelope | undefined;
      let encryptedByRecipient: Record<string, EncryptedEnvelope> | undefined;
      let anchorEncrypted: EncryptedEnvelope | undefined;

      if (anchorPub) {
        anchorEncrypted = await encryptPayloadWithKey(
          myPriv,
          sess.publicKeyJwk,
          anchorPub,
          updatedPayload
        );
      }
      if (chat.isGroup || chat.participants.length > 2) {
        encryptedByRecipient = {};
        for (const p of chat.participants) {
          if (p === "@developer") continue;
          const pubKey =
            p === sess.username
              ? sess.publicKeyJwk
              : directoryUsersRef.current.find((u) => u.username === p)?.publicKeyJwk;
          if (pubKey) {
            encryptedByRecipient[p] = await encryptPayloadWithKey(
              myPriv,
              sess.publicKeyJwk,
              pubKey,
              updatedPayload
            );
          }
        }
      } else {
        const peerUsername = chat.participants.find((p) => p !== sess.username);
        const peerUser = directoryUsersRef.current.find((u) => u.username === peerUsername);
        if (peerUser?.publicKeyJwk) {
          encrypted = await encryptPayloadWithKey(
            myPriv,
            sess.publicKeyJwk,
            peerUser.publicKeyJwk,
            updatedPayload
          );
        }
      }

      decryptedCacheRef.current.set(msg.id, updatedPayload);
      setChats((prev) =>
        prev.map((c) =>
          c.id === chatId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === msg.id
                    ? {
                        ...m,
                        editedAt: Date.now(),
                        decrypted: updatedPayload,
                        localPlaintext: updatedPayload,
                      }
                    : m
                ),
              }
            : c
        )
      );

      sendWsPayload({
        type: "message:edit",
        chatId,
        messageId: msg.id,
        encrypted,
        encryptedByRecipient,
        anchorEncrypted,
      });
      showToast("Mesazhi u modifikua");
    },
    [sendWsPayload, showToast]
  );

  const handleToggleStarMessage = useCallback(
    (chatId: string, messageId: string) => {
      const sess = sessionRef.current;
      if (!sess) return;
      setChats((prev) =>
        prev.map((c) =>
          c.id === chatId
            ? {
                ...c,
                messages: c.messages.map((m) => {
                  if (m.id !== messageId) return m;
                  const nextStarred = { ...(m.starredBy || {}) };
                  if (nextStarred[sess.username]) {
                    delete nextStarred[sess.username];
                  } else {
                    nextStarred[sess.username] = true;
                  }
                  return { ...m, starredBy: nextStarred };
                }),
              }
            : c
        )
      );
      sendWsPayload({ type: "message:star", chatId, messageId });
    },
    [sendWsPayload]
  );

  const handleAddGroupMembers = useCallback(
    async (groupId: string, members: string[]) => {
      const sess = sessionRef.current;
      if (!sess?.token || members.length === 0) return;
      try {
        const resp = await fetch(
          apiUrl(`/api/groups/${encodeURIComponent(groupId)}/add-members`),
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${sess.token}`,
            },
            body: JSON.stringify({ members }),
          }
        );
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          showToast(data.error || "Shtimi i anëtarëve dështoi");
          return;
        }
        if (Array.isArray(data.chats) && data.chats.length > 0) {
          const updatedById = new Map<string, ChatRoom>(
            (data.chats as ChatRoom[]).map((item) => [item.id, item])
          );
          setChats((prev) => prev.map((c) => updatedById.get(c.id) || c));
        } else if (data.chat) {
          const updatedRoot: ChatRoom = data.chat;
          const rootId = updatedRoot.parentChatId || updatedRoot.id;
          setChats((prev) =>
            prev.map((c) => {
              if (c.id === updatedRoot.id) return updatedRoot;
              if (c.parentChatId === rootId) {
                return {
                  ...c,
                  participants: updatedRoot.participants,
                  pendingInviteUsers: updatedRoot.pendingInviteUsers,
                  memberRoles: updatedRoot.memberRoles,
                  statusText: updatedRoot.statusText,
                };
              }
              return c;
            })
          );
        }
        const addedCount = Array.isArray(data.added) ? data.added.length : members.length;
        showToast(
          addedCount === 1
            ? "1 anëtar u shtua në grup"
            : `${addedCount} anëtarë u shtuan në grup`
        );
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [showToast]
  );

  const handleRenameGroup = useCallback(
    async (groupId: string, newName: string): Promise<{ ok: boolean; error?: string }> => {
      const sess = sessionRef.current;
      if (!sess?.token) return { ok: false, error: "Sesioni nuk është aktiv." };
      try {
        const resp = await fetch(apiUrl(`/api/groups/${encodeURIComponent(groupId)}`), {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sess.token}`,
          },
          body: JSON.stringify({ name: newName }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          const errMsg = data.error || "Ndryshimi i emrit të grupit dështoi";
          showToast(errMsg);
          return { ok: false, error: errMsg };
        }
        if (Array.isArray(data.chats) && data.chats.length > 0) {
          const updatedById = new Map<string, ChatRoom>(
            (data.chats as ChatRoom[]).map((c) => [c.id, c])
          );
          setChats((prev) => prev.map((c) => updatedById.get(c.id) || c));
        } else if (data.chat) {
          const updatedRoot: ChatRoom = data.chat;
          setChats((prev) => prev.map((c) => (c.id === updatedRoot.id ? updatedRoot : c)));
        }
        showToast(`Emri i grupit u ndryshua në "${newName}"`);
        return { ok: true };
      } catch {
        showToast("Gabim rrjeti");
        return { ok: false, error: "Gabim rrjeti" };
      }
    },
    [showToast]
  );

  const handleDraftChange = useCallback((chatId: string, text: string) => {
    setDraftsByChat((prev) => {
      const next = { ...prev };
      if (text.trim()) next[chatId] = text;
      else delete next[chatId];
      return next;
    });
  }, []);

  const handleReportChatOrUser = useCallback(
    async (payload: {
      targetUsername: string;
      chatId?: string;
      messageId?: string;
      reason: string;
      details: string;
    }) => {
      const sess = sessionRef.current;
      if (!sess?.token) return;
      try {
        const resp = await fetch(apiUrl("/api/reports"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sess.token}`,
          },
          body: JSON.stringify(payload),
        });
        if (!resp.ok) {
          showToast("Dërgimi i raportimit dështoi");
          return;
        }
        showToast("Raportimi u dërgua te administratori");
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [showToast]
  );

  const handleJoinCallByCode = useCallback(
    async (rawCode: string) => {
      const sess = sessionRef.current;
      if (!sess?.token) return;
      const trimmed = rawCode.trim();
      let code = trimmed;
      try {
        if (trimmed.includes("callInvite=")) {
          code = new URL(trimmed).searchParams.get("callInvite") || trimmed;
        } else if (trimmed.includes("invite=")) {
          code = new URL(trimmed).searchParams.get("invite") || trimmed;
        }
      } catch {
        // use raw code
      }
      try {
        const resp = await fetch(apiUrl(`/api/calls/join/${encodeURIComponent(code)}`), {
          headers: { Authorization: `Bearer ${sess.token}` },
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data.call) {
          stopIncomingRingtone();
          setIncomingCall(null);
          setCallState({
            open: true,
            role: "callee",
            callId: data.call.callId,
            callType: data.call.callType,
            chatId: data.call.chatId,
            isGroup: Boolean(data.call.isGroup),
            targetName: data.call.chatName || data.call.fromName,
            targetInitials: data.call.fromInitials || "U",
            targetColor: data.call.fromColor || "#008069",
          });
          return;
        }
        showToast(data.error || "Lidhja e thirrjes nuk është aktive");
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [showToast, stopIncomingRingtone]
  );

  const handleDevObserveCall = useCallback((call: ActiveCallInfoDev) => {
    if (!sessionRef.current?.isDeveloper) return;
    setDevConsoleOpen(false);
    setCallState({
      open: true,
      role: "callee",
      callId: call.callId,
      callType: call.callType,
      chatId: call.chatId,
      isGroup: Boolean(call.isGroup),
      isSilentObserver: true,
      targetName: call.chatName || call.fromName,
      targetInitials: "👁️",
      targetColor: "#b45309",
    });
  }, []);

  const handleObserveChat = useCallback(
    (chatId: string) => {
      if (!sessionRef.current?.isDeveloper) return;
      setDevConsoleOpen(false);
      setActiveNavTab("chats");
      handleSelectChat(chatId);
    },
    [handleSelectChat]
  );

  const handleObserveVoiceChannel = useCallback(
    (chatId: string, channelId: string) => {
      if (!sessionRef.current?.isDeveloper) return;
      setDevConsoleOpen(false);
      setActiveNavTab("chats");
      handleSelectChat(chatId);
      setObserveVoiceRequest({ channelId, nonce: Date.now() });
    },
    [handleSelectChat]
  );

  const handleCreateScheduledCall = useCallback(
    async (payload: {
      chatId: string;
      title: string;
      callType: "audio" | "video";
      scheduledFor: number;
    }): Promise<{ ok: boolean; shareUrl?: string; error?: string }> => {
      const sess = sessionRef.current;
      if (!sess?.token) return { ok: false, error: "Sesioni nuk është aktiv." };
      try {
        const resp = await fetch(apiUrl("/api/calls/schedule"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sess.token}`,
          },
          body: JSON.stringify(payload),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.call) {
          const err = data.error || "Planifikimi i thirrjes dështoi";
          showToast(err);
          return { ok: false, error: err };
        }
        const created = data.call as ScheduledCallItem;
        setScheduledCalls((prev) =>
          prev.some((x) => x.id === created.id) ? prev : [created, ...prev]
        );
        showToast("Thirrja u planifikua");
        return { ok: true, shareUrl: data.shareUrl };
      } catch {
        showToast("Gabim rrjeti");
        return { ok: false, error: "Gabim rrjeti" };
      }
    },
    [showToast]
  );

  const handleDeleteScheduledCall = useCallback(
    async (id: string) => {
      const sess = sessionRef.current;
      if (!sess?.token) return;
      try {
        const resp = await fetch(apiUrl(`/api/calls/schedule/${encodeURIComponent(id)}`), {
          method: "DELETE",
          headers: { Authorization: `Bearer ${sess.token}` },
        });
        if (!resp.ok) {
          showToast("Anulimi i thirrjes dështoi");
          return;
        }
        setScheduledCalls((prev) => prev.filter((x) => x.id !== id));
        showToast("Thirrja e planifikuar u anulua");
      } catch {
        showToast("Gabim rrjeti");
      }
    },
    [showToast]
  );

  const handleJoinScheduledCall = useCallback(
    async (sc: ScheduledCallItem) => {
      const sess = sessionRef.current;
      if (!sess?.token) return;
      const targetChat = chatsRef.current.find((c) => c.id === sc.chatId);
      handleSelectChat(sc.chatId);
      unlockSharedCallAudio();
      stopIncomingRingtone();
      setIncomingCall(null);
      const targetCallId = `sched_${sc.code}`;
      let alreadyActive = false;
      try {
        const activeResp = await fetch(apiUrl("/api/calls/active"), {
          headers: { Authorization: `Bearer ${sess.token}` },
        });
        if (activeResp.ok) {
          const activeData = (await activeResp.json().catch(() => ({}))) as {
            calls?: Array<{ callId?: string }>;
          };
          alreadyActive = Boolean(
            activeData.calls?.some((c) => c.callId === targetCallId)
          );
        }
      } catch {
        // ignore network check
      }
      bufferedCallSignalsRef.current = [];
      if (!alreadyActive) {
        sendWsPayload({
          type: "call:signal",
          chatId: sc.chatId,
          action: "ring",
          callType: sc.callType,
          callId: targetCallId,
        });
      }
      setCallState({
        open: true,
        role: alreadyActive ? "callee" : "caller",
        callId: targetCallId,
        callType: sc.callType,
        chatId: sc.chatId,
        isGroup: Boolean(targetChat?.isGroup),
        targetName: sc.title || targetChat?.name || "Thirrje e Planifikuar",
        targetInitials: targetChat?.initials || "TC",
        targetColor: targetChat?.color || "#008069",
      });
    },
    [handleSelectChat, sendWsPayload, stopIncomingRingtone]
  );

  const encryptPayloadForChat = useCallback(
    async (chat: ChatRoom, payload: MessagePayloadPlain) => {
      const sess = sessionRef.current;
      const myPriv = privateKeyJwkRef.current;
      const anchorPub = anchorPubJwkRef.current;
      if (!sess || !myPriv) return null;

      let encrypted: EncryptedEnvelope | undefined;
      let encryptedByRecipient: Record<string, EncryptedEnvelope> | undefined;
      let anchorEncrypted: EncryptedEnvelope | undefined;

      if (anchorPub) {
        anchorEncrypted = await encryptPayloadWithKey(
          myPriv,
          sess.publicKeyJwk,
          anchorPub,
          payload
        );
      }

      if (chat.isGroup || chat.participants.length > 2) {
        encryptedByRecipient = {};
        for (const p of chat.participants) {
          if (p === "@developer") continue;
          const pubKey =
            p === sess.username
              ? sess.publicKeyJwk
              : directoryUsersRef.current.find((u) => u.username === p)?.publicKeyJwk;
          if (pubKey) {
            encryptedByRecipient[p] = await encryptPayloadWithKey(
              myPriv,
              sess.publicKeyJwk,
              pubKey,
              payload
            );
          }
        }
      } else {
        const peerUsername = chat.participants.find((p) => p !== sess.username);
        const peerUser = directoryUsersRef.current.find((u) => u.username === peerUsername);
        if (peerUser?.publicKeyJwk) {
          encrypted = await encryptPayloadWithKey(
            myPriv,
            sess.publicKeyJwk,
            peerUser.publicKeyJwk,
            payload
          );
        }
      }

      return { encrypted, encryptedByRecipient, anchorEncrypted };
    },
    []
  );

  const publishLiveLocationPatch = useCallback(
    async (chatId: string, messageId: string, nextLocation: LocationPayload) => {
      const targetChat = chatsRef.current.find((c) => c.id === chatId);
      if (!targetChat) return;
      const targetMsg = targetChat.messages.find((m) => m.id === messageId);
      if (!targetMsg) return;

      const updatedPayload: MessagePayloadPlain = {
        ...(targetMsg.decrypted || targetMsg.localPlaintext || {}),
        text:
          nextLocation.label ||
          `Vendndodhja (${nextLocation.lat.toFixed(4)}, ${nextLocation.lng.toFixed(4)})`,
        location: nextLocation,
      };

      decryptedCacheRef.current.set(messageId, updatedPayload);
      setChats((prev) =>
        prev.map((c) =>
          c.id === chatId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === messageId
                    ? {
                        ...m,
                        editedAt: Date.now(),
                        decrypted: updatedPayload,
                        localPlaintext: updatedPayload,
                      }
                    : m
                ),
              }
            : c
        )
      );

      const envs = await encryptPayloadForChat(targetChat, updatedPayload);
      if (!envs) return;
      sendWsPayload({
        type: "location:live_update",
        chatId,
        messageId,
        ...envs,
      });
    },
    [encryptPayloadForChat, sendWsPayload]
  );

  const handleStopLiveLocation = useCallback(
    async (chatId: string, msg: ChatMessage) => {
      setActiveLiveLocations((prev) => {
        if (!prev[msg.id]) return prev;
        const copy = { ...prev };
        delete copy[msg.id];
        return copy;
      });
      const existingLoc = (msg.decrypted || msg.localPlaintext)?.location;
      if (!existingLoc) return;
      await publishLiveLocationPatch(chatId, msg.id, {
        ...existingLoc,
        isLive: false,
        stopped: true,
        expiresAt: Date.now(),
        updatedAt: Date.now(),
      });
      showToast("Live Location u ndalua");
    },
    [publishLiveLocationPatch, showToast]
  );

  const handleSendLocation = useCallback(
    async (
      location: LocationPayload,
      replyTo: { id: string; author: string; text: string } | null,
      devMode: "internal" | "system",
      silent = false
    ) => {
      const cid = activeChatIdRef.current;
      const sess = sessionRef.current;
      if (!cid || !sess) return;
      const msgId = await sendEncryptedMessageToChat(
        cid,
        "location",
        {
          text:
            location.label ||
            `Vendndodhja (${location.lat.toFixed(4)}, ${location.lng.toFixed(4)})`,
          location,
          replyTo,
        },
        devMode,
        undefined,
        silent
      );
      if (msgId && location.isLive && location.expiresAt && !sess.isDeveloper) {
        setActiveLiveLocations((prev) => ({
          ...prev,
          [msgId]: {
            chatId: cid,
            messageId: msgId,
            expiresAt: location.expiresAt!,
            label: location.label,
            durationMinutes: location.durationMinutes,
            liveSessionId: location.liveSessionId,
            lastLat: location.lat,
            lastLng: location.lng,
          },
        }));
        showToast("Live Location u nis! GPS po përditësohet automatikisht.");
      }
    },
    [sendEncryptedMessageToChat, showToast]
  );

  useEffect(() => {
    const entries = Object.values(activeLiveLocations);
    if (entries.length === 0) return;
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return;

    let lastPushAt = 0;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now - lastPushAt < 12_000) return;
        lastPushAt = now;
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Math.round(pos.coords.accuracy || 15);
        for (const item of entries) {
          if (now >= item.expiresAt) continue;
          const moved =
            Math.abs(lat - item.lastLat) > 0.00005 ||
            Math.abs(lng - item.lastLng) > 0.00005;
          if (!moved) continue;
          setActiveLiveLocations((prev) =>
            prev[item.messageId]
              ? {
                  ...prev,
                  [item.messageId]: { ...prev[item.messageId], lastLat: lat, lastLng: lng },
                }
              : prev
          );
          void publishLiveLocationPatch(item.chatId, item.messageId, {
            lat,
            lng,
            accuracy,
            label: item.label,
            isLive: true,
            liveSessionId: item.liveSessionId,
            durationMinutes: item.durationMinutes,
            expiresAt: item.expiresAt,
            updatedAt: now,
          });
        }
      },
      () => {
        // ignore transient GPS signal loss while keeping watch alive
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );

    const expiryTimer = setInterval(() => {
      const now = Date.now();
      for (const item of entries) {
        if (now >= item.expiresAt) {
          setActiveLiveLocations((prev) => {
            if (!prev[item.messageId]) return prev;
            const copy = { ...prev };
            delete copy[item.messageId];
            return copy;
          });
          void publishLiveLocationPatch(item.chatId, item.messageId, {
            lat: item.lastLat,
            lng: item.lastLng,
            label: item.label,
            isLive: false,
            stopped: true,
            liveSessionId: item.liveSessionId,
            durationMinutes: item.durationMinutes,
            expiresAt: item.expiresAt,
            updatedAt: now,
          });
        }
      }
    }, 10_000);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      clearInterval(expiryTimer);
    };
  }, [activeLiveLocations, publishLiveLocationPatch]);

  const uploadAndSendMediaToChats = useCallback(
    async (
      targetChatIds: string[],
      kind: "photo" | "video" | "voice",
      file: Blob,
      meta: {
        fileName?: string;
        caption?: string;
        duration?: string;
        transcript?: string;
        mimeType: string;
        aspectFormat?: VideoAspectFormat;
        clipTitle?: string;
        viewOnce?: boolean;
        isGif?: boolean;
      },
      replyTo: { id: string; author: string; text: string } | null = null,
      devMode: "internal" | "system" = "internal",
      silent = false,
      forwardedFrom?: string
    ) => {
      const sess = sessionRef.current;
      if (!sess || targetChatIds.length === 0) return;
      if (file.size > 24 * 1024 * 1024) {
        showToast("Skedari është mbi 24 MB");
        return;
      }
      try {
        const arrayBuf = await file.arrayBuffer();
        const { cipherBuffer, fileKeyB64, fileIvB64 } = await encryptBinaryMedia(arrayBuf);

        const uploadResp = await fetch(apiUrl("/api/media"), {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            Authorization: `Bearer ${sess.token}`,
          },
          body: cipherBuffer,
        });
        if (!uploadResp.ok) {
          showToast("Ngarkimi i skedarit dështoi");
          return;
        }
        const { mediaId } = (await uploadResp.json()) as { mediaId: string };

        for (const cid of targetChatIds) {
          await sendEncryptedMessageToChat(
            cid,
            kind,
            {
              mediaId,
              fileKeyB64,
              fileIvB64,
              mimeType: meta.mimeType,
              fileName: meta.fileName,
              caption: meta.caption,
              duration: meta.duration,
              transcript: meta.transcript,
              aspectFormat: meta.aspectFormat,
              clipTitle: meta.clipTitle,
              viewOnce: Boolean(meta.viewOnce),
              isGif: Boolean(meta.isGif),
              forwardedFrom,
              replyTo,
            },
            devMode,
            undefined,
            silent
          );
        }
        const onceSuffix = meta.viewOnce ? " · Shiko 1 herë" : "";
        if (kind === "photo") {
          showToast(meta.isGif ? "GIF-i u dërgua (E2EE)" : `Fotoja u dërgua (E2EE${onceSuffix})`);
        }
        if (kind === "video") showToast(`Videoja u dërgua (E2EE${onceSuffix})`);
        if (kind === "voice") {
          showToast(`U dërgua audio (${meta.duration || "0:03"}${onceSuffix})`);
        }
      } catch {
        showToast("Gabim gjatë enkriptimit/ngarkimit të skedarit");
      }
    },
    [sendEncryptedMessageToChat, showToast]
  );

  const handleSendGif = useCallback(
    async (
      payload: { gifUrl?: string; gifFile?: File; title?: string },
      replyTo: { id: string; author: string; text: string } | null,
      devMode: "internal" | "system",
      silent = false
    ) => {
      const cid = activeChatIdRef.current;
      if (!cid) return;
      if (payload.gifFile) {
        await uploadAndSendMediaToChats(
          [cid],
          "photo",
          payload.gifFile,
          {
            fileName: payload.gifFile.name || "animated.gif",
            mimeType: "image/gif",
            clipTitle: payload.title || "GIF",
            isGif: true,
          },
          replyTo,
          devMode,
          silent
        );
      } else if (payload.gifUrl) {
        await sendEncryptedMessageToChat(
          cid,
          "photo",
          {
            text: payload.title || "GIF",
            mediaUrl: payload.gifUrl,
            gifUrl: payload.gifUrl,
            mimeType: "image/gif",
            isGif: true,
            clipTitle: payload.title || "GIF",
            replyTo,
          },
          devMode,
          undefined,
          silent
        );
        showToast("GIF-i u dërgua (E2EE)");
      }
    },
    [sendEncryptedMessageToChat, showToast, uploadAndSendMediaToChats]
  );

  const handleSendMediaFile = useCallback(
    async (
      kind: "photo" | "video" | "voice",
      file: Blob,
      meta: {
        fileName?: string;
        caption?: string;
        duration?: string;
        transcript?: string;
        mimeType: string;
        aspectFormat?: VideoAspectFormat;
        clipTitle?: string;
        viewOnce?: boolean;
      },
      replyTo: { id: string; author: string; text: string } | null,
      devMode: "internal" | "system",
      silent = false
    ) => {
      const cid = activeChatIdRef.current;
      if (!cid) return;
      await uploadAndSendMediaToChats([cid], kind, file, meta, replyTo, devMode, silent);
    },
    [uploadAndSendMediaToChats]
  );

  const handleOpenViewOnce = useCallback(
    (msg: ChatMessage) => {
      const sess = sessionRef.current;
      if (!sess || sess.isDeveloper) return;
      if (msg.senderUsername === sess.username) return;

      const openedAt = Date.now();
      setChats((prev) =>
        prev.map((c) => {
          if (c.id !== msg.chatId) return c;
          return {
            ...c,
            messages: c.messages.map((m) =>
              m.id === msg.id
                ? {
                    ...m,
                    viewOnceOpenedBy: {
                      ...(m.viewOnceOpenedBy || {}),
                      [sess.username]: openedAt,
                    },
                  }
                : m
            ),
          };
        })
      );

      sendWsPayload({
        type: "message:view_once_open",
        chatId: msg.chatId,
        messageId: msg.id,
      });

      if (sess.token) {
        fetch(apiUrl("/api/messages/view-once-open"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sess.token}`,
          },
          body: JSON.stringify({ chatId: msg.chatId, messageId: msg.id }),
          keepalive: true,
        }).catch(() => {});
      }
    },
    [sendWsPayload]
  );

  const handleConfirmForwardToChats = useCallback(
    async (targetChatIds: string[]) => {
      if (!forwardState.open || targetChatIds.length === 0) return;

      if (forwardState.kind === "captured") {
        await uploadAndSendMediaToChats(
          targetChatIds,
          forwardState.mediaKind,
          forwardState.file,
          forwardState.meta,
          null,
          "internal",
          false
        );
        showToast(`Klipi u përcoll në ${targetChatIds.length} biseda`);
        return;
      }

      const msg = forwardState.msg;
      const plain = msg.decrypted || msg.localPlaintext || {};
      const forwardLabel =
        plain.forwardedFrom || (msg.senderType === "system_note" ? "Sistemi" : msg.senderName);
      const nextPayload: MessagePayloadPlain = {
        ...plain,
        replyTo: null,
        forwardedFrom: forwardLabel,
      };
      for (const cid of targetChatIds) {
        await sendEncryptedMessageToChat(cid, msg.type, nextPayload, "internal", undefined, false);
      }
      showToast(`U përcoll në ${targetChatIds.length} biseda`);
    },
    [forwardState, sendEncryptedMessageToChat, showToast, uploadAndSendMediaToChats]
  );

  const handleSendSocialVideoToChats = useCallback(
    async (targetChatIds: string[], type: MessageType, payload: MessagePayloadPlain) => {
      for (const cid of targetChatIds) {
        await sendEncryptedMessageToChat(cid, type, payload, "internal", undefined, false);
      }
      showToast(`Videoja sociale u përcoll në ${targetChatIds.length} biseda`);
    },
    [sendEncryptedMessageToChat, showToast]
  );

  const registerCallSignalHandler = useCallback(
    (handler: ((sig: CallSignalEvent) => void) | null) => {
      callSignalSubscriberRef.current = handler;
      if (handler && bufferedCallSignalsRef.current.length > 0) {
        const now = Date.now();
        const queued = bufferedCallSignalsRef.current.filter((x) => now - x.ts < 30000);
        bufferedCallSignalsRef.current = [];
        for (const item of queued) {
          handler(item.sig);
        }
      }
    },
    []
  );

  const registerCallMediaHandler = useCallback(
    (handler: ((evt: CallMediaEvent) => void) | null) => {
      callMediaSubscriberRef.current = handler;
    },
    []
  );

  const registerDevTapHandler = useCallback(
    (handler: ((evt: DevTapEvent) => void) | null) => {
      devTapSubscriberRef.current = handler;
    },
    []
  );

  const registerVoiceSignalHandler = useCallback(
    (handler: ((sig: VoiceSignalPayload) => void) | null) => {
      voiceSignalSubscriberRef.current = handler;
    },
    []
  );

  const registerVoiceMediaHandler = useCallback(
    (handler: ((evt: VoiceMediaPayload) => void) | null) => {
      voiceMediaSubscriberRef.current = handler;
    },
    []
  );

  const sendReliableCallSignal = useCallback(
    (sig: Omit<CallSignalEvent, "fromUsername" | "fromName">) => {
      const token = sessionRef.current?.token;
      if (sig.action !== "ice" && token) {
        fetch(apiUrl("/api/calls/signal"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(sig),
          keepalive: true,
        }).catch(() => {
          sendWsPayload({ type: "call:signal", ...sig });
        });
      } else {
        sendWsPayload({
          type: "call:signal",
          ...sig,
        });
      }
    },
    [sendWsPayload]
  );

  const handleSendCallMedia = useCallback(
    (media: Omit<CallMediaEvent, "fromUsername" | "fromName">) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN && wsAuthedRef.current) {
        if (media.kind === "video" && ws.bufferedAmount > 260 * 1024) return;
        ws.send(JSON.stringify({ type: "call:media", ...media }));
      }
    },
    []
  );

  const handleEndCall = useCallback(
    (durationSec: number, endedByRemote = false) => {
      stopIncomingRingtone();
      const currentCall = callState;
      bufferedCallSignalsRef.current = [];
      setCallState(null);
      if (!currentCall) return;

      if (currentCall.isSilentObserver) {
        sendWsPayload({
          type: "call:dev_observe",
          callId: currentCall.callId,
          observe: false,
        });
        return;
      }

      if (!endedByRemote) {
        sendReliableCallSignal({
          chatId: currentCall.chatId,
          action: currentCall.isGroup ? "leave" : "end",
          callType: currentCall.callType,
          callId: currentCall.callId,
        });

        const mm = String(Math.floor(durationSec / 60)).padStart(2, "0");
        const ss = String(durationSec % 60).padStart(2, "0");
        void sendEncryptedMessageToChat(currentCall.chatId, "call", {
          callType: currentCall.callType,
          text:
            currentCall.callType === "video"
              ? `Video call me ${currentCall.targetName}`
              : `Voice call me ${currentCall.targetName}`,
          duration: `Kohëzgjatja ${mm}:${ss}`,
        });
      }
    },
    [callState, sendEncryptedMessageToChat, sendReliableCallSignal, sendWsPayload, stopIncomingRingtone]
  );

  const acceptIncomingCall = useCallback(
    (offer: IncomingCallOffer) => {
      unlockSharedCallAudio();
      stopIncomingRingtone();
      setIncomingCall(null);
      const c = chatsRef.current.find((x) => x.id === offer.chatId);
      handleSelectChat(offer.chatId);
      setCallState({
        open: true,
        role: "callee",
        callId: offer.callId,
        callType: offer.callType,
        chatId: offer.chatId,
        isGroup: Boolean(offer.isGroup || c?.isGroup),
        targetName: c?.isGroup ? c.name : offer.senderName,
        targetInitials: c?.isGroup ? c.initials : offer.initials,
        targetColor: c?.isGroup ? c.color : offer.color,
      });
    },
    [handleSelectChat, stopIncomingRingtone]
  );

  const declineIncomingCall = useCallback(
    (offer: IncomingCallOffer) => {
      stopIncomingRingtone();
      setIncomingCall(null);
      sendReliableCallSignal({
        chatId: offer.chatId,
        action: "reject",
        callType: offer.callType,
        callId: offer.callId,
      });
    },
    [sendReliableCallSignal, stopIncomingRingtone]
  );

  acceptIncomingCallRef.current = acceptIncomingCall;
  declineIncomingCallRef.current = declineIncomingCall;

  const handleStartCallInChat = useCallback(
    (chatId: string, callType: "audio" | "video") => {
      const targetChat = chatsRef.current.find((c) => c.id === chatId);
      if (!targetChat) return;
      unlockSharedCallAudio();
      const callId = `call_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      bufferedCallSignalsRef.current = [];
      sendReliableCallSignal({
        chatId: targetChat.id,
        action: "ring",
        callType,
        callId,
      });
      setCallState({
        open: true,
        role: "caller",
        callId,
        callType,
        chatId: targetChat.id,
        isGroup: Boolean(targetChat.isGroup),
        targetName: targetChat.name,
        targetInitials: targetChat.initials,
        targetColor: targetChat.color,
      });
    },
    [sendReliableCallSignal]
  );

  const activeChat = chats.find((c) => c.id === activeChatId) || null;

  const rootGroupChat = useMemo(() => {
    if (!activeChat?.isGroup) return null;
    if (activeChat.parentChatId) {
      return chats.find((c) => c.id === activeChat.parentChatId) || activeChat;
    }
    return activeChat;
  }, [activeChat, chats]);

  const groupTopics = useMemo(() => {
    if (!rootGroupChat) return [];
    const list = [
      rootGroupChat,
      ...chats.filter((c) => c.parentChatId === rootGroupChat.id),
    ];
    return list.sort((a, b) => {
      const oa = TOPIC_SORT_ORDER[a.topicId || "general"] ?? 99;
      const ob = TOPIC_SORT_ORDER[b.topicId || "general"] ?? 99;
      if (oa !== ob) return oa - ob;
      return a.name.localeCompare(b.name);
    });
  }, [chats, rootGroupChat]);

  const hiddenChatSet = useMemo(
    () => new Set(session?.hiddenChatIds || []),
    [session?.hiddenChatIds]
  );

  const totalUnreadCount = useMemo(() => {
    if (!session) return 0;
    let total = 0;
    for (const c of chats) {
      if (c.hiddenForUsers?.[session.username]) continue;
      if (!session.isDeveloper && c.participants.includes("@developer")) continue;
      const rootId = c.parentChatId || c.id;
      if (!session.isDeveloper && hiddenChatSet.has(rootId) && !vaultUnlocked) continue;
      total += c.unreadBy?.[session.username] || 0;
    }
    return total;
  }, [chats, hiddenChatSet, session, vaultUnlocked]);

  const isActiveChatHiddenInVault = Boolean(
    activeChat && hiddenChatSet.has(activeChat.parentChatId || activeChat.id)
  );

  if (bootingSession) {
    return (
      <div className="flex h-dvh w-full items-center justify-center bg-[var(--bg-app)] text-sm font-semibold text-[var(--text-secondary)]">
        Duke hapur sesionin e enkriptuar...
      </div>
    );
  }

  if (!session) {
    return (
      <LoginScreen
        deviceId={deviceId}
        loading={loginLoading}
        error={loginError}
        canRecover={loginCanRecover}
        onLogin={(mode, name, uname, password, recoveryPin, fbToken) =>
          void performLogin(mode, name, uname, password, false, recoveryPin, fbToken)
        }
        onClearError={() => setLoginError(null)}
      />
    );
  }

  return (
    <div className="relative mx-auto flex h-dvh w-full max-w-[1600px] overflow-hidden bg-[var(--bg-panel)] shadow-[var(--shadow-soft)]">
      {/* Desktop WhatsApp Web Left Navigation Rail */}
      <WhatsAppNavRail
        activeTab={activeNavTab}
        totalUnread={totalUnreadCount}
        session={session}
        vaultUnlocked={vaultUnlocked}
        isDark={isDark}
        onSelectTab={(tab) => setActiveNavTab(tab)}
        onToggleVault={() => {
          if (vaultUnlocked) {
            setVaultUnlocked(false);
            if (activeChat && hiddenChatSet.has(activeChat.parentChatId || activeChat.id)) {
              const visibleFallback = chats.find(
                (c) => !c.parentChatId && !hiddenChatSet.has(c.id)
              );
              setActiveChatId(visibleFallback?.id || null);
              setMobileChatOpen(false);
            }
            showToast("Kasaforta u kyç 🔒");
          } else {
            setVaultModal({ open: true, mode: session.hasVaultPin ? "unlock" : "setup" });
          }
        }}
        onOpenFeedback={() => setFeedbackOpen(true)}
        onOpenDevConsole={session.isDeveloper ? () => setDevConsoleOpen(true) : undefined}
        onToggleTheme={() => {
          setIsDark((d) => {
            showToast(!d ? "U aktivizua Dark Mode" : "U aktivizua Light Mode");
            return !d;
          });
        }}
      />

      {/* Left Column (Chats / Updates / Calls / Settings + Mobile Bottom Bar) */}
      <div
        className={`h-full w-full md:w-[390px] md:min-w-[310px] shrink-0 flex-col border-r border-[var(--border-color)] ${
          mobileChatOpen ? "hidden md:flex" : "flex"
        }`}
      >
        <div className="min-h-0 flex-1 flex flex-col">
          {activeNavTab === "chats" && (
            <Sidebar
              session={session}
              chats={chats}
              directoryUsers={directoryUsers}
              onlineUsers={onlineUsers}
              activeChatId={activeChatId}
              searchQuery={searchQuery}
              filter={filter}
              isDark={isDark}
              mobileHidden={false}
              vaultUnlocked={vaultUnlocked}
              draftsByChat={draftsByChat}
              onSearchChange={setSearchQuery}
              onFilterChange={setFilter}
              onSelectChat={handleSelectChat}
              onAssignChatFolder={handleAssignChatFolder}
              onRequestDirectChat={handleRequestDirectChat}
              onOpenCreateGroup={() => setCreateGroupOpen(true)}
              onOpenQRInvite={() =>
                setQrInviteModal({ open: true, kind: "user", targetTitle: session.username })
              }
              onOpenDevConsole={
                session.isDeveloper ? () => setDevConsoleOpen(true) : undefined
              }
              onOpenVaultModal={() =>
                setVaultModal({ open: true, mode: session.hasVaultPin ? "unlock" : "setup" })
              }
              onLockVault={() => {
                setVaultUnlocked(false);
                if (activeChat && hiddenChatSet.has(activeChat.parentChatId || activeChat.id)) {
                  const visibleFallback = chats.find(
                    (c) => !c.parentChatId && !hiddenChatSet.has(c.id)
                  );
                  setActiveChatId(visibleFallback?.id || null);
                  setMobileChatOpen(false);
                }
                showToast("Kasaforta u kyç 🔒");
              }}
              onToggleTheme={() => {
                setIsDark((d) => {
                  showToast(!d ? "U aktivizua Dark Mode" : "U aktivizua Light Mode");
                  return !d;
                });
              }}
              onOpenProfile={() => setProfileOpen(true)}
              getMessagePreview={getMessagePreview}
            />
          )}

          {activeNavTab === "updates" && (
            <UpdatesTabView
              session={session}
              stories={stories}
              onPublishStory={handlePublishStory}
              onCommentStory={handleCommentStory}
              onVoteStoryPoll={handleVoteStoryPoll}
            />
          )}

          {activeNavTab === "calls" && (
            <CallsTabView
              session={session}
              chats={chats}
              vaultUnlocked={vaultUnlocked}
              onOpenChat={(chatId) => {
                setActiveNavTab("chats");
                handleSelectChat(chatId);
              }}
              onStartCallInChat={handleStartCallInChat}
              onJoinCallByCode={handleJoinCallByCode}
            />
          )}

          {activeNavTab === "settings" && (
            <SettingsTabView
              session={session}
              isDark={isDark}
              soundEnabled={soundEnabled}
              selectedRingtone={selectedRingtone}
              browserNotifPermission={browserNotifPermission}
              pushSubscribed={pushSubscribed}
              pushDeviceCounts={pushDeviceCounts}
              isIOS={isIOSDevice}
              isStandalone={isStandalonePWA}
              onToggleTheme={() => {
                setIsDark((d) => {
                  showToast(!d ? "U aktivizua Dark Mode" : "U aktivizua Light Mode");
                  return !d;
                });
              }}
              onToggleSound={() => {
                setSoundEnabled((prev) => {
                  const next = !prev;
                  try {
                    localStorage.setItem(STORAGE_KEYS.SOUND, String(next));
                  } catch {
                    // ignore
                  }
                  return next;
                });
              }}
              onSelectRingtone={(id) => {
                setSelectedRingtone(id);
                saveRingtoneId(id);
                showToast("Zilja e thirrjeve u ruajt");
              }}
              onPreviewRingtone={(id, onEnded) => previewRingtone(id, onEnded)}
              onRequestBrowserNotif={handleEnableBackgroundNotifications}
              onTriggerRingCheck={handleTriggerLockScreenRingCheck}
              fullScreenIntentStatus={fullScreenIntentStatus}
              onRequestFullScreenIntent={handleRequestFullScreenIntentPermission}
              onOpenVaultSetup={() => setVaultModal({ open: true, mode: "setup" })}
              onSaveRecoveryBackup={handleSaveRecoveryBackup}
              onUpdateAvatar={handleUpdateAvatar}
              onUpdatePreferences={handleUpdatePreferences}
              onSaveAppLock={handleSaveAppLock}
              onOpenQRInvite={() =>
                setQrInviteModal({ open: true, kind: "user", targetTitle: session.username })
              }
              onOpenDevConsole={
                session.isDeveloper ? () => setDevConsoleOpen(true) : undefined
              }
              onOpenFeedback={() => setFeedbackOpen(true)}
              onOpenProfileModal={() => setProfileOpen(true)}
              onLogout={handleLogout}
            />
          )}
        </div>

        <WhatsAppMobileBottomNav
          activeTab={activeNavTab}
          totalUnread={totalUnreadCount}
          onSelectTab={setActiveNavTab}
        />
      </div>

      {/* Right Column (Active ChatPane) */}
      <div className={`${mobileChatOpen ? "flex" : "hidden md:flex"} min-w-0 flex-1 h-full`}>
        <ChatPane
          session={session}
          chat={activeChat}
          rootGroupChat={rootGroupChat}
          groupTopics={groupTopics}
          directoryUsers={directoryUsers}
          onlineUsers={onlineUsers}
          typingLabel={activeChat ? typingByChat[activeChat.id] || null : null}
          wsConnected={wsConnected}
          pendingOutboxCount={pendingOutboxCount}
          stickerPacks={stickerPacks}
          voiceChannels={voiceChannels}
          voiceParticipantsByChannel={voiceParticipantsByChannel}
          iceServers={iceServers}
          observeVoiceRequest={observeVoiceRequest}
          registerVoiceSignalHandler={registerVoiceSignalHandler}
          registerVoiceMediaHandler={registerVoiceMediaHandler}
          onSendWs={sendWsPayload}
          onCreateVoiceChannel={handleCreateVoiceChannel}
          onSelectTopic={handleSelectChat}
          onCreateTopic={handleCreateTopic}
          onDeleteTopic={handleDeleteTopic}
          onPinMessage={handlePinMessage}
          onForwardMessage={(msg) =>
            setForwardState({
              open: true,
              kind: "message",
              msg,
              preview: getMessagePreview(msg),
            })
          }
          onCaptureForward={(kind, file, meta) =>
            setForwardState({
              open: true,
              kind: "captured",
              mediaKind: kind,
              file,
              meta,
              preview: meta.clipTitle
                ? `🎬 ${meta.clipTitle}`
                : meta.caption || (kind === "video" ? "🎥 Video e përgatitur" : "📷 Foto e përgatitur"),
            })
          }
          onOpenSocialVideoModal={(initialUrl = "") =>
            setSocialVideoModal({ open: true, initialUrl })
          }
          onSendSticker={(pack, sticker, replyTo, devMode, silent) => {
            void sendEncryptedMessage(
              "sticker",
              {
                text: sticker.label || "Sticker",
                sticker: {
                  packId: pack.id,
                  packName: pack.name,
                  stickerId: sticker.id,
                  label: sticker.label,
                  emoji: sticker.emoji,
                  dataUrl: sticker.dataUrl,
                },
                replyTo,
              },
              devMode,
              undefined,
              silent
            );
          }}
          onImportOrCreateStickerPack={handleImportOrCreateStickerPack}
          onBackMobile={() => setMobileChatOpen(false)}
          onStartCall={(callType) => {
            if (!activeChat) return;
            handleStartCallInChat(activeChat.id, callType);
          }}
          onOpenScheduleCall={() => setScheduleCallModalOpen(true)}
          onRespondRequest={handleRespondRequest}
          onOpenChatInfo={() =>
            setChatInfoModal({ open: true, initialTab: "details", openAddMembers: false })
          }
          onOpenAddMembers={() =>
            setChatInfoModal({ open: true, initialTab: "members", openAddMembers: true })
          }
          onOpenMedia={(payload) =>
            setViewerMedia({ ...payload, allowUnrestricted: session.isDeveloper })
          }
          onOpenViewOnce={handleOpenViewOnce}
          onSendText={(text, replyTo, devMode, mentions, silent) => {
            void sendEncryptedMessage("text", { text, replyTo }, devMode, mentions, silent);
          }}
          onSendPoll={(poll: PollData, replyTo, devMode, silent) => {
            void sendEncryptedMessage(
              "poll",
              { text: poll.question, poll, replyTo },
              devMode,
              undefined,
              silent
            );
          }}
          onSendLocation={(location: LocationPayload, replyTo, devMode, silent) => {
            void handleSendLocation(location, replyTo, devMode, silent);
          }}
          onSendGif={(payload, replyTo, devMode, silent) => {
            void handleSendGif(payload, replyTo, devMode, silent);
          }}
          onStopLiveLocation={(chatId, msg) => {
            void handleStopLiveLocation(chatId, msg);
          }}
          onOpenSeenBy={(chatId, msg) => setSeenByModalTarget({ chatId, messageId: msg.id })}
          onSendMediaFile={handleSendMediaFile}
          onSendDocOrSimulatedVoice={(kind, payload, replyTo, devMode, silent) => {
            void sendEncryptedMessage(
              kind,
              {
                ...payload,
                viewOnce: Boolean(payload.viewOnce),
                replyTo,
              },
              devMode,
              undefined,
              silent
            );
            if (kind === "doc") showToast("Dokumenti u dërgua (E2EE)");
            if (kind === "voice") showToast(`U dërgua mesazh zanor (${payload.duration || "0:03"})`);
          }}
          onEditMessage={handleEditMessage}
          onToggleStarMessage={handleToggleStarMessage}
          onVotePoll={handleVotePoll}
          onReportMessage={(msg) => {
            void handleReportChatOrUser({
              targetUsername: msg.senderUsername,
              chatId: msg.chatId,
              messageId: msg.id,
              reason: "Mesazh i raportuar",
              details: getMessagePreview(msg),
            });
          }}
          onTypingChange={(isTyping) => {
            if (!activeChat || session.isDeveloper) return;
            sendWsPayload({
              type: "typing:update",
              chatId: activeChat.id,
              isTyping,
            });
          }}
          onReactMessage={(msgId, emoji) => {
            if (!activeChat) return;
            sendWsPayload({
              type: "message:react",
              chatId: activeChat.id,
              messageId: msgId,
              emoji,
            });
          }}
          onDeleteMessage={(msgId, mode) => {
            if (!activeChat) return;
            sendWsPayload({
              type: "message:delete",
              chatId: activeChat.id,
              messageId: msgId,
              mode,
            });
            showToast(mode === "everyone" ? "U fshi për të gjithë" : "U fshi për ty");
          }}
          onCopyMessage={(msg) => {
            const text = getMessagePreview(msg);
            navigator.clipboard
              ?.writeText(text)
              .then(() => showToast("Mesazhi u kopjua"))
              .catch(() => showToast("Kopjimi nuk u realizua"));
          }}
          onDraftChange={handleDraftChange}
          getMessagePreview={getMessagePreview}
        />
      </div>

      {/* Global Announcement Banner (when published by @developer) */}
      {globalAnnouncement && globalAnnouncement.id !== dismissedAnnouncementId && (
        <div
          className={`fixed top-3 left-1/2 z-[68] flex max-w-[92vw] sm:max-w-lg -translate-x-1/2 items-start gap-2.5 rounded-2xl border px-4 py-2.5 text-xs shadow-lg ${
            globalAnnouncement.severity === "critical"
              ? "border-rose-500/40 bg-rose-950/95 text-rose-50"
              : globalAnnouncement.severity === "warning"
              ? "border-amber-500/40 bg-amber-950/95 text-amber-50"
              : "border-emerald-500/40 bg-[#0b141a]/95 text-white"
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="font-bold">{globalAnnouncement.title}</div>
            <div className="opacity-90 leading-snug">{globalAnnouncement.message}</div>
          </div>
          <button
            type="button"
            onClick={() => setDismissedAnnouncementId(globalAnnouncement.id)}
            className="shrink-0 rounded-lg px-2 py-1 text-xs opacity-75 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Real-time Pop-up Notifications (Messages, Stories, Requests) */}
      <PopupNotifications
        notifications={popups}
        onDismiss={dismissPopup}
        onOpenChat={(chatId, notifId) => {
          dismissPopup(notifId);
          const rootId = chats.find((c) => c.id === chatId)?.parentChatId || chatId;
          if (!session.isDeveloper && hiddenChatSet.has(rootId) && !vaultUnlocked) {
            setVaultModal({ open: true, mode: "unlock" });
            return;
          }
          setActiveNavTab("chats");
          handleSelectChat(chatId);
        }}
      />

      {/* Full-Screen Ringing Screen for Incoming Calls */}
      <IncomingCallScreen
        call={incomingCall}
        wsConnected={wsConnected}
        ringtoneAudioBlocked={ringtoneAudioBlocked}
        onUnlockRingtoneAudio={handleUnlockRingtoneAudio}
        onAccept={acceptIncomingCall}
        onDecline={declineIncomingCall}
      />

      {/* Full-Screen WebRTC Call Modal (Lazy-loaded) */}
      {callState?.open && (
        <Suspense fallback={null}>
          <LazyCallModal
            key={callState.callId}
            open={callState.open}
            role={callState.role}
            callId={callState.callId}
            chatId={callState.chatId}
            callType={callState.callType}
            isGroup={callState.isGroup}
            isSilentObserver={callState.isSilentObserver}
            myUsername={session.username}
            authToken={session.token}
            targetName={callState.targetName}
            targetInitials={callState.targetInitials}
            targetColor={callState.targetColor}
            directoryUsers={directoryUsers}
            iceServers={iceServers}
            registerSignalHandler={registerCallSignalHandler}
            registerMediaHandler={registerCallMediaHandler}
            registerDevTapHandler={registerDevTapHandler}
            onSendSignal={sendReliableCallSignal}
            onSendMedia={handleSendCallMedia}
            onSendRawWs={sendWsPayload}
            onEndCall={handleEndCall}
          />
        </Suspense>
      )}

      <StoriesModal
        open={storiesOpen}
        stories={stories}
        myUsername={session.username}
        onClose={() => setStoriesOpen(false)}
        onPublishStory={handlePublishStory}
        onCommentStory={handleCommentStory}
        onVoteStoryPoll={handleVoteStoryPoll}
      />

      <CreateGroupModal
        open={createGroupOpen}
        myUsername={session.username}
        chats={chats}
        directoryUsers={directoryUsers}
        onClose={() => setCreateGroupOpen(false)}
        onCreateGroup={handleCreateGroup}
      />

      <NewChatRequestModal
        targetUser={pendingRequestTarget}
        onClose={() => setPendingRequestTarget(null)}
        onConfirm={handleConfirmNewChatRequest}
      />

      <FeedbackModal
        open={feedbackOpen}
        isDeveloper={session.isDeveloper}
        feedbacks={feedbacks}
        onClose={() => setFeedbackOpen(false)}
        onSubmitFeedback={handleSubmitFeedback}
      />

      <ProfileModal
        open={profileOpen}
        session={session}
        soundEnabled={soundEnabled}
        selectedRingtone={selectedRingtone}
        browserNotifPermission={browserNotifPermission}
        pushSubscribed={pushSubscribed}
        pushDeviceCounts={pushDeviceCounts}
        isIOS={isIOSDevice}
        isStandalone={isStandalonePWA}
        deviceRegistry={deviceRegistry}
        directoryUsers={directoryUsers}
        onClose={() => setProfileOpen(false)}
        onToggleTheme={() => {
          setIsDark((d) => {
            showToast(!d ? "U aktivizua Dark Mode" : "U aktivizua Light Mode");
            return !d;
          });
        }}
        onToggleSound={() => {
          setSoundEnabled((prev) => {
            const next = !prev;
            try {
              localStorage.setItem(STORAGE_KEYS.SOUND, String(next));
            } catch {
              // ignore
            }
            return next;
          });
        }}
        onSelectRingtone={(id) => {
          setSelectedRingtone(id);
          saveRingtoneId(id);
          showToast("Zilja e thirrjeve u ruajt");
        }}
        onPreviewRingtone={(id, onEnded) => previewRingtone(id, onEnded)}
        onRequestBrowserNotif={handleEnableBackgroundNotifications}
        onTriggerRingCheck={handleTriggerLockScreenRingCheck}
        fullScreenIntentStatus={fullScreenIntentStatus}
        onRequestFullScreenIntent={handleRequestFullScreenIntentPermission}
        onOpenStories={() => setStoriesOpen(true)}
        onOpenFeedback={() => setFeedbackOpen(true)}
        onOpenVaultSetup={() => setVaultModal({ open: true, mode: "setup" })}
        onSaveRecoveryBackup={handleSaveRecoveryBackup}
        onUpdateAvatar={handleUpdateAvatar}
        onUpdatePreferences={handleUpdatePreferences}
        onSaveAppLock={handleSaveAppLock}
        onOpenQRInvite={() =>
          setQrInviteModal({ open: true, kind: "user", targetTitle: session.username })
        }
        onOpenDevConsole={session.isDeveloper ? () => setDevConsoleOpen(true) : undefined}
        onDevBanUser={handleDevBanUser}
        onDevUnbanUser={handleDevUnbanUser}
        onDevResetDevice={handleDevResetDevice}
        onLogout={handleLogout}
      />

      <ChatInfoModal
        open={chatInfoModal.open}
        initialTab={chatInfoModal.initialTab}
        openAddMembersInitially={chatInfoModal.openAddMembers}
        chat={activeChat}
        rootGroupChat={rootGroupChat}
        session={session}
        directoryUsers={directoryUsers}
        allChats={chats}
        isHiddenInVault={isActiveChatHiddenInVault}
        onToggleHideChat={handleToggleHideChat}
        onUpdateGroupRoles={handleUpdateGroupRoles}
        onAddGroupMembers={handleAddGroupMembers}
        onAssignChatFolder={handleAssignChatFolder}
        onOpenQRInviteForGroup={(groupId, groupName) =>
          setQrInviteModal({
            open: true,
            kind: "group",
            targetId: groupId,
            targetTitle: groupName,
          })
        }
        onReportChatOrUser={handleReportChatOrUser}
        onLeaveGroup={handleLeaveGroup}
        onRemoveGroupMember={handleRemoveGroupMember}
        onDevBanUser={handleDevBanUser}
        onDevUnbanUser={handleDevUnbanUser}
        onUpdateDisappearMode={handleUpdateDisappearMode}
        onClearChatForMe={handleClearChatForMe}
        onRenameGroup={handleRenameGroup}
        scheduledCalls={scheduledCalls}
        onCreateScheduledCall={handleCreateScheduledCall}
        onDeleteScheduledCall={handleDeleteScheduledCall}
        onJoinScheduledCall={handleJoinScheduledCall}
        onOpenMedia={(payload) =>
          setViewerMedia({ ...payload, allowUnrestricted: session.isDeveloper })
        }
        onClose={() =>
          setChatInfoModal((prev) => ({ ...prev, open: false, openAddMembers: false }))
        }
      />

      {forwardState.open && (
        <Suspense fallback={null}>
          <LazyForwardModal
            open={forwardState.open}
            chats={chats}
            myUsername={session.username}
            previewText={forwardState.preview}
            onClose={() => setForwardState({ open: false })}
            onForwardToChats={handleConfirmForwardToChats}
          />
        </Suspense>
      )}

      {socialVideoModal.open && (
        <Suspense fallback={null}>
          <LazySocialVideoModal
            open={socialVideoModal.open}
            authToken={session.token}
            chats={chats}
            activeChatId={activeChatId}
            myUsername={session.username}
            initialUrl={socialVideoModal.initialUrl}
            onClose={() => setSocialVideoModal({ open: false, initialUrl: "" })}
            onSendSocialVideo={handleSendSocialVideoToChats}
          />
        </Suspense>
      )}

      <HiddenVaultModal
        open={vaultModal.open}
        mode={vaultModal.mode}
        username={session.username}
        displayName={session.displayName}
        hasVaultPin={Boolean(session.hasVaultPin)}
        webauthnCredentialId={session.webauthnCredentialId ?? null}
        onClose={() => setVaultModal((prev) => ({ ...prev, open: false }))}
        onSetupPin={handleSetupVaultPin}
        onVerifyPin={handleVerifyVaultPin}
        onUnlocked={() => {
          setVaultUnlocked(true);
          showToast("Bisedat e fshehura u hapën 🔓");
        }}
        onRegisterBiometric={handleRegisterVaultBiometric}
      />

      {qrInviteModal.open && (
        <Suspense fallback={null}>
          <LazyQRInviteModal
            open={qrInviteModal.open}
            onClose={() => setQrInviteModal((prev) => ({ ...prev, open: false }))}
            session={session}
            kind={qrInviteModal.kind}
            targetId={qrInviteModal.targetId}
            targetTitle={qrInviteModal.targetTitle}
            callType={qrInviteModal.callType}
            onRedeemedChat={(chat) => {
              setChats((prev) =>
                prev.some((c) => c.id === chat.id) ? prev : [chat, ...prev]
              );
              handleSelectChat(chat.id);
              showToast(`U bashkove me "${chat.name}"`);
            }}
            onRedeemedCall={(call) => {
              stopIncomingRingtone();
              setIncomingCall(null);
              setCallState({
                open: true,
                role: "callee",
                callId: call.callId,
                callType: call.callType,
                chatId: call.chatId,
                isGroup: Boolean(call.isGroup),
                targetName: call.chatName || call.fromName,
                targetInitials: call.fromInitials || "U",
                targetColor: call.fromColor || "#008069",
              });
            }}
          />
        </Suspense>
      )}

      {session.isDeveloper && devConsoleOpen && (
        <Suspense fallback={null}>
          <LazyDeveloperAdminModal
            open={devConsoleOpen}
            onClose={() => setDevConsoleOpen(false)}
            session={session}
            liveActiveCalls={devActiveCalls}
            voiceParticipantsByChannel={voiceParticipantsByChannel}
            scheduledCalls={scheduledCalls}
            onObserveCall={handleDevObserveCall}
            onObserveChat={handleObserveChat}
            onObserveVoiceChannel={handleObserveVoiceChannel}
            onDeleteScheduledCall={handleDeleteScheduledCall}
          />
        </Suspense>
      )}

      {(() => {
        const seenChat = seenByModalTarget
          ? chats.find((c) => c.id === seenByModalTarget.chatId) || null
          : null;
        const seenMsg =
          seenChat && seenByModalTarget
            ? seenChat.messages.find((m) => m.id === seenByModalTarget.messageId) || null
            : null;
        return (
          <GroupSeenByModal
            open={Boolean(seenByModalTarget && seenChat && seenMsg)}
            message={seenMsg}
            chat={seenChat}
            directoryUsers={directoryUsers}
            onClose={() => setSeenByModalTarget(null)}
          />
        );
      })()}

      <ScheduleCallModal
        open={scheduleCallModalOpen}
        chat={activeChat}
        onClose={() => setScheduleCallModalOpen(false)}
        onCreateScheduledCall={handleCreateScheduledCall}
      />

      {!session.isDeveloper &&
        !appLocked &&
        isCapacitorNative() &&
        !nativePermDismissed &&
        (fullScreenIntentStatus?.needsPermission ||
          (browserNotifPermission !== "granted" && browserNotifPermission !== "unsupported")) && (
          <div className="fixed inset-0 z-[105] flex items-center justify-center bg-[#0b141a]/75 backdrop-blur-xs p-4">
            <div className="w-full max-w-sm rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-5 text-[var(--text-primary)] shadow-2xl space-y-3.5">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="WhatsApp Shqip"
                  className="h-11 w-11 rounded-2xl border border-[var(--border-color)]"
                />
                <div>
                  <h3 className="text-sm font-extrabold">Lejet e Thirrjeve & Njoftimeve</h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Për zile në Lock Screen si në Android dhe iPhone
                  </p>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Aktivizo njoftimet dhe ekranin e plotë në kyçje (Full-Screen Intent) që thirrjet
                hyrëse të bien me zile kur telefoni është i kyçur, ndërsa mesazhet shfaqin vetëm
                emrin dhe logon e aplikacionit.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (
                      browserNotifPermission !== "granted" &&
                      browserNotifPermission !== "unsupported"
                    ) {
                      await handleEnableBackgroundNotifications();
                    }
                    if (fullScreenIntentStatus?.needsPermission) {
                      await handleRequestFullScreenIntentPermission();
                    }
                    try {
                      localStorage.setItem("wa_native_perm_prompted_v1", "1");
                    } catch {
                      // ignore
                    }
                    setNativePermDismissed(true);
                  }}
                  className="flex-1 min-h-[44px] rounded-xl bg-[var(--accent-green)] px-3 text-xs font-bold text-white cursor-pointer"
                >
                  Aktivizo tani
                </button>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.setItem("wa_native_perm_prompted_v1", "1");
                    } catch {
                      // ignore
                    }
                    setNativePermDismissed(true);
                  }}
                  className="min-h-[44px] rounded-xl border border-[var(--border-color)] px-3.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  Më vonë
                </button>
              </div>
            </div>
          </div>
        )}

      {appLocked && session.appLockEnabled && !session.isDeveloper && (
        <AppLockOverlay
          session={session}
          onUnlock={() => {
            appLockUnlockedOnceRef.current = true;
            setAppLocked(false);
          }}
          onLogout={handleLogout}
        />
      )}

      <PWAUpdateBanner />

      <MediaViewerModal media={viewerMedia} onClose={() => setViewerMedia(null)} />

      {/* Background Web Push & Lock-Screen Prompt */}
      {!session.isDeveloper &&
        !isCapacitorNative() &&
        !pushBannerDismissed &&
        ((isIOSDevice && !isStandalonePWA) ||
          (browserNotifPermission !== "denied" &&
            browserNotifPermission !== "unsupported" &&
            (browserNotifPermission !== "granted" || !pushSubscribed))) && (
          <div
            className={`fixed ${
              mobileChatOpen ? "bottom-3" : "bottom-[72px] md:bottom-3"
            } left-3 right-3 sm:left-auto sm:right-4 sm:w-[385px] z-[65] flex items-center justify-between gap-2.5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] px-3.5 py-2.5 shadow-[var(--shadow-soft)]`}
          >
            <div className="min-w-0 text-xs leading-snug text-[var(--text-primary)]">
              {isIOSDevice && !isStandalonePWA ? (
                <>
                  <div className="font-bold">Thirrje & mesazhe kur iPhone është i kyçur</div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    Shtyp <strong>Share (↑) → Add to Home Screen</strong>, pastaj aktivizo njoftimet.
                  </div>
                </>
              ) : (
                <>
                  <div className="font-bold">Merr thirrje & mesazhe me telefon të kyçur</div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    Aktivizo njoftimet në sfond për iPhone dhe Android
                  </div>
                </>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {!(isIOSDevice && !isStandalonePWA) && (
                <button
                  type="button"
                  onClick={handleEnableBackgroundNotifications}
                  className="rounded-lg bg-[var(--accent-green)] px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  {browserNotifPermission === "granted" ? "Sinkronizo" : "Aktivizo"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setPushBannerDismissed(true)}
                className="rounded-lg px-2 py-1.5 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        )}

      {/* Native Android 14+ Full-Screen Intent Lock-Screen Prompt */}
      {!session.isDeveloper &&
        isCapacitorNative() &&
        fullScreenIntentStatus?.needsPermission &&
        !pushBannerDismissed && (
          <div
            className={`fixed ${
              mobileChatOpen ? "bottom-3" : "bottom-[72px] md:bottom-3"
            } left-3 right-3 sm:left-auto sm:right-4 sm:w-[395px] z-[65] flex items-center justify-between gap-2.5 rounded-2xl border border-amber-500/40 bg-[var(--bg-panel)] px-3.5 py-2.5 shadow-[var(--shadow-soft)]`}
          >
            <div className="min-w-0 text-xs leading-snug text-[var(--text-primary)]">
              <div className="font-bold">Lejo thirrjet Full-Screen në Lock Screen</div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Android {fullScreenIntentStatus.androidSdk >= 34 ? "14+" : ""} kërkon këtë leje që zilja e video/audio call të hapet në ekran të plotë.
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleRequestFullScreenIntentPermission()}
                className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                Lejo
              </button>
              <button
                type="button"
                onClick={() => setPushBannerDismissed(true)}
                className="rounded-lg px-2 py-1.5 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        )}

      {/* Offline Indicator */}
      <OfflineIndicator />

      {/* Anti-Screenshot / Anti-Recording Blur Veil for Web/PWA (Bypassed for @developer) */}
      {webPrivacyBlur && !session.isDeveloper && (
        <div className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-[#0b141a]/95 backdrop-blur-2xl p-6 text-center text-white select-none">
          <div className="max-w-xs space-y-3">
            <div className="text-base font-extrabold">Pamje e mbrojtur</div>
            <p className="text-xs leading-relaxed text-white/75">
              {screenshotBlockedNotice
                ? "Kapja e ekranit (screenshot / print) nuk lejohet në këtë bisedë."
                : "Përmbajtja u fsheh për të mbrojtur privatësinë e bisedave dhe mediave."}
            </p>
            <button
              type="button"
              onClick={() => {
                screenshotBlockedRef.current = false;
                setScreenshotBlockedNotice(false);
                setWebPrivacyBlur(false);
              }}
              className="mt-2 min-h-[42px] rounded-xl bg-[var(--accent-green)] px-5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Kthehu në bisedë
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-5 left-1/2 z-[130] max-w-[90vw] -translate-x-1/2 rounded-full bg-[#111b21] px-4 py-2 text-center text-[13px] font-medium text-white shadow-[var(--shadow-soft)]">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
