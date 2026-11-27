import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Copy,
  Edit3,
  Eye,
  Flag,
  Hash,
  Languages,
  Lock,
  Pin,
  Plus,
  Reply,
  Share2,
  Star,
  Trash2,
} from "lucide-react";
import { VoiceChannelBar } from "./VoiceChannelBar.tsx";
import type { VoiceMediaPayload, VoiceSignalPayload } from "./VoiceChannelBar.tsx";
import type { ViewerMediaPayload } from "./Modals.tsx";
import { ChatHeaderBar } from "./chat/ChatHeaderBar.tsx";
import { SmartSearchBar } from "./chat/SmartSearchBar.tsx";
import { MessageBubbleRow, QUICK_EMOJIS } from "./chat/MessageBubbleRow.tsx";
import { ChatComposerBar } from "./chat/ChatComposerBar.tsx";
import { computeShortVerificationCode } from "../crypto/e2ee.ts";
import { matchesSmartSearch, getDisappearLabel } from "../utils/chatHelpers.ts";
import {
  hasGroupPermission,
  PERM_CAN_ADD_MEMBERS,
  PERM_CAN_DELETE_OTHERS,
  PERM_CAN_MANAGE_ROLES,
  PERM_CAN_MANAGE_TOPICS,
  PERM_CAN_PIN,
  PERM_CAN_SPEAK_IN_VOICE,
} from "../utils/permissions.ts";
import type {
  ChatMessage,
  ChatRoom,
  DirectoryUser,
  LocationPayload,
  PollData,
  StickerItem,
  StickerPack,
  UserSession,
  VideoAspectFormat,
  VoiceChannel,
  VoiceParticipantState,
} from "../types.ts";

interface ChatPaneProps {
  session: UserSession;
  chat: ChatRoom | null;
  rootGroupChat: ChatRoom | null;
  groupTopics: ChatRoom[];
  directoryUsers: DirectoryUser[];
  onlineUsers: Set<string>;
  typingLabel: string | null;
  wsConnected: boolean;
  pendingOutboxCount: number;
  stickerPacks: StickerPack[];
  voiceChannels: VoiceChannel[];
  voiceParticipantsByChannel: Record<string, VoiceParticipantState[]>;
  iceServers: RTCIceServer[];
  observeVoiceRequest?: { channelId: string; nonce: number } | null;
  registerVoiceSignalHandler: (handler: ((sig: VoiceSignalPayload) => void) | null) => void;
  registerVoiceMediaHandler: (handler: ((evt: VoiceMediaPayload) => void) | null) => void;
  onSendWs: (payload: Record<string, unknown>) => void;
  onCreateVoiceChannel: (groupId: string, name: string) => Promise<void>;
  onSelectTopic: (topicChatId: string) => void;
  onCreateTopic: (groupId: string, name: string) => Promise<void>;
  onDeleteTopic: (groupId: string, topicId: string) => Promise<void>;
  onPinMessage: (chatId: string, messageId: string | null, remove?: boolean) => Promise<void>;
  onForwardMessage: (msg: ChatMessage) => void;
  onCaptureForward: (
    kind: "photo" | "video",
    file: Blob,
    meta: {
      fileName?: string;
      caption?: string;
      duration?: string;
      mimeType: string;
      aspectFormat?: VideoAspectFormat;
      clipTitle?: string;
    }
  ) => void;
  onOpenSocialVideoModal: (initialUrl?: string) => void;
  onSendSticker: (
    pack: StickerPack,
    sticker: StickerItem,
    replyTo: { id: string; author: string; text: string } | null,
    devMode: "internal" | "system",
    silent: boolean
  ) => void;
  onImportOrCreateStickerPack: (payload: {
    name: string;
    stickers: StickerItem[];
    isPublic?: boolean;
  }) => Promise<void>;
  onBackMobile: () => void;
  onStartCall: (callType: "audio" | "video") => void;
  onOpenScheduleCall?: () => void;
  onRespondRequest: (chatId: string, decision: "accept" | "decline") => Promise<void>;
  onOpenChatInfo: () => void;
  onOpenAddMembers?: () => void;
  onOpenMedia: (payload: ViewerMediaPayload) => void;
  onOpenViewOnce: (msg: ChatMessage) => void;
  onSendText: (
    text: string,
    replyTo: { id: string; author: string; text: string } | null,
    devMode: "internal" | "system",
    mentions?: string[],
    silent?: boolean
  ) => void;
  onSendPoll: (
    poll: PollData,
    replyTo: { id: string; author: string; text: string } | null,
    devMode: "internal" | "system",
    silent?: boolean
  ) => void;
  onSendLocation: (
    location: LocationPayload,
    replyTo: { id: string; author: string; text: string } | null,
    devMode: "internal" | "system",
    silent?: boolean
  ) => void;
  onSendGif?: (
    payload: { gifUrl?: string; gifFile?: File; title?: string },
    replyTo: { id: string; author: string; text: string } | null,
    devMode: "internal" | "system",
    silent?: boolean
  ) => void;
  onStopLiveLocation?: (chatId: string, msg: ChatMessage) => void;
  onOpenSeenBy?: (chatId: string, msg: ChatMessage) => void;
  onSendMediaFile: (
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
    silent?: boolean
  ) => Promise<void> | void;
  onSendDocOrSimulatedVoice: (
    kind: "doc" | "voice",
    payload: { fileName?: string; duration?: string; transcript?: string; viewOnce?: boolean },
    replyTo: { id: string; author: string; text: string } | null,
    devMode: "internal" | "system",
    silent?: boolean
  ) => void;
  onEditMessage: (chatId: string, msg: ChatMessage, newText: string) => Promise<void>;
  onToggleStarMessage: (chatId: string, messageId: string) => void;
  onVotePoll: (chatId: string, messageId: string, pollId: string, optionId: string) => void;
  onReportMessage: (msg: ChatMessage) => void;
  onTypingChange: (isTyping: boolean) => void;
  onReactMessage: (msgId: string, emoji: string) => void;
  onDeleteMessage: (msgId: string, mode: "me" | "everyone") => void;
  onCopyMessage: (msg: ChatMessage) => void;
  onDraftChange?: (chatId: string, draftText: string) => void;
  getMessagePreview: (msg?: ChatMessage) => string;
}

export const ChatPane: React.FC<ChatPaneProps> = ({
  session,
  chat,
  rootGroupChat,
  groupTopics,
  directoryUsers,
  onlineUsers,
  typingLabel,
  wsConnected,
  pendingOutboxCount,
  stickerPacks,
  voiceChannels,
  voiceParticipantsByChannel,
  iceServers,
  observeVoiceRequest,
  registerVoiceSignalHandler,
  registerVoiceMediaHandler,
  onSendWs,
  onCreateVoiceChannel,
  onSelectTopic,
  onCreateTopic,
  onDeleteTopic,
  onPinMessage,
  onForwardMessage,
  onCaptureForward,
  onOpenSocialVideoModal,
  onSendSticker,
  onImportOrCreateStickerPack,
  onBackMobile,
  onStartCall,
  onOpenScheduleCall,
  onRespondRequest,
  onOpenChatInfo,
  onOpenAddMembers,
  onOpenMedia,
  onOpenViewOnce,
  onSendText,
  onSendPoll,
  onSendLocation,
  onSendGif,
  onStopLiveLocation,
  onOpenSeenBy,
  onSendMediaFile,
  onSendDocOrSimulatedVoice,
  onEditMessage,
  onToggleStarMessage,
  onVotePoll,
  onReportMessage,
  onTypingChange,
  onReactMessage,
  onDeleteMessage,
  onCopyMessage,
  onDraftChange,
  getMessagePreview,
}) => {
  const [replyingTo, setReplyingTo] = useState<{
    id: string;
    author: string;
    text: string;
  } | null>(null);
  const [openMenuMsgId, setOpenMenuMsgId] = useState<string | null>(null);
  const [tappedMsgId, setTappedMsgId] = useState<string | null>(null);
  const [mobileSheetMsgId, setMobileSheetMsgId] = useState<string | null>(null);
  const [devComposerMode, setDevComposerMode] = useState<"internal" | "system">("internal");
  const [isSilentMode, setIsSilentMode] = useState(false);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(60);
  const [verifyCode, setVerifyCode] = useState<{ code: string; shortHex: string }>({
    code: "•••• · •••• · ••••",
    shortHex: "E2EE",
  });
  const [creatingTopicName, setCreatingTopicName] = useState<string | null>(null);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatQuery, setInChatQuery] = useState("");
  const [searchSender, setSearchSender] = useState("");
  const [searchDateFrom, setSearchDateFrom] = useState("");
  const [searchDateTo, setSearchDateTo] = useState("");
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [newMsgsWhileScrolled, setNewMsgsWhileScrolled] = useState(0);
  const [mobileEditTarget, setMobileEditTarget] = useState<{
    msg: ChatMessage;
    draft: string;
  } | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const audioElemRef = useRef<HTMLAudioElement | null>(null);
  const prevVisibleCountRef = useRef(0);
  const prevChatIdRef = useRef<string | null>(null);
  const showScrollBottomRef = useRef(false);
  showScrollBottomRef.current = showScrollBottom;

  const [expiryTick, setExpiryTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setExpiryTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  const permTarget = rootGroupChat || chat;
  const canPin = hasGroupPermission(permTarget, session.username, PERM_CAN_PIN, session.isDeveloper);
  const canDeleteOthers =
    Boolean(permTarget?.isGroup) &&
    hasGroupPermission(permTarget, session.username, PERM_CAN_DELETE_OTHERS, session.isDeveloper);
  const canManageTopics =
    Boolean(permTarget?.isGroup) &&
    hasGroupPermission(permTarget, session.username, PERM_CAN_MANAGE_TOPICS, session.isDeveloper);
  const canSpeakInVoice = hasGroupPermission(
    permTarget,
    session.username,
    PERM_CAN_SPEAK_IN_VOICE,
    session.isDeveloper
  );
  const canAddMembers =
    Boolean(permTarget?.isGroup) &&
    (session.isDeveloper ||
      permTarget?.createdBy === session.username ||
      permTarget?.memberRoles?.[session.username] === "admin" ||
      hasGroupPermission(permTarget, session.username, PERM_CAN_ADD_MEMBERS, session.isDeveloper) ||
      hasGroupPermission(permTarget, session.username, PERM_CAN_MANAGE_ROLES, session.isDeveloper));

  useEffect(() => {
    if (!chat) return;
    const peerUsername = chat.participants.find((p) => p !== session.username) || "";
    const peer = directoryUsers.find((u) => u.username === peerUsername);
    computeShortVerificationCode(
      session.publicKeyJwk,
      chat.isGroup ? null : peer?.publicKeyJwk,
      chat.parentChatId || chat.id
    )
      .then(setVerifyCode)
      .catch(() => setVerifyCode({ code: "E2EE · AKTIV", shortHex: "E2EE" }));
  }, [chat, session.username, session.publicKeyJwk, directoryUsers]);

  const allVisibleMessages = useMemo(() => {
    const nowTs = Date.now();
    void expiryTick;
    return (chat?.messages || []).filter((m) => {
      if (session.isDeveloper) return true;
      if (m.deletedForUsers && m.deletedForUsers[session.username]) return false;
      if (m.isInternalDevNote) return false;
      if (m.expiresAt && nowTs >= m.expiresAt) return false;
      return true;
    });
  }, [chat?.messages, session.isDeveloper, session.username, expiryTick]);

  const searchMatches = useMemo(() => {
    const hasFilter =
      Boolean(inChatQuery.trim()) ||
      Boolean(searchSender) ||
      Boolean(searchDateFrom) ||
      Boolean(searchDateTo);
    if (!hasFilter) return [];
    const results: Array<{ msgId: string; index: number }> = [];
    allVisibleMessages.forEach((m, index) => {
      if (m.deletedForEveryone && !session.isDeveloper) return;
      if (
        matchesSmartSearch(m, {
          query: inChatQuery,
          senderUsername: searchSender || undefined,
          dateFrom: searchDateFrom || undefined,
          dateTo: searchDateTo || undefined,
        })
      ) {
        results.push({ msgId: m.id, index });
      }
    });
    return results;
  }, [
    allVisibleMessages,
    inChatQuery,
    searchSender,
    searchDateFrom,
    searchDateTo,
    session.isDeveloper,
  ]);

  const activeMatchedMsgId =
    searchMatches.length > 0
      ? searchMatches[Math.min(activeMatchIdx, searchMatches.length - 1)]?.msgId || null
      : null;

  useEffect(() => {
    setActiveMatchIdx(searchMatches.length > 0 ? searchMatches.length - 1 : 0);
  }, [inChatQuery, searchSender, searchDateFrom, searchDateTo, searchMatches.length]);

  useEffect(() => {
    if (!inChatSearchOpen || searchMatches.length === 0) return;
    const match = searchMatches[Math.min(activeMatchIdx, searchMatches.length - 1)];
    if (!match) return;
    const neededFromEnd = allVisibleMessages.length - match.index;
    if (neededFromEnd > visibleLimit) {
      setVisibleLimit(neededFromEnd + 20);
      return;
    }
    const timer = setTimeout(() => {
      document
        .getElementById(`msg-${match.msgId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
    return () => clearTimeout(timer);
  }, [inChatSearchOpen, searchMatches, activeMatchIdx, allVisibleMessages.length, visibleLimit]);

  const hiddenEarlierCount = Math.max(0, allVisibleMessages.length - visibleLimit);
  const windowedMessages = useMemo(
    () =>
      hiddenEarlierCount > 0
        ? allVisibleMessages.slice(hiddenEarlierCount)
        : allVisibleMessages,
    [allVisibleMessages, hiddenEarlierCount]
  );

  useEffect(() => {
    setReplyingTo(null);
    setOpenMenuMsgId(null);
    setTappedMsgId(null);
    setMobileSheetMsgId(null);
    setCreatingTopicName(null);
    setVisibleLimit(60);
    setInChatSearchOpen(false);
    setInChatQuery("");
    setSearchSender("");
    setSearchDateFrom("");
    setSearchDateTo("");
    setActiveMatchIdx(0);
    setShowScrollBottom(false);
    setNewMsgsWhileScrolled(0);
    setMobileEditTarget(null);
  }, [chat?.id]);

  useEffect(() => {
    const cid = chat?.id || null;
    const switchedChat = cid !== prevChatIdRef.current;
    const grew = allVisibleMessages.length > prevVisibleCountRef.current;
    prevChatIdRef.current = cid;
    prevVisibleCountRef.current = allVisibleMessages.length;

    if (switchedChat) {
      messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
      return;
    }

    if (grew) {
      const last = allVisibleMessages[allVisibleMessages.length - 1];
      const sentByMe =
        last &&
        (session.isDeveloper
          ? last.senderUsername === "@developer" || last.isInternalDevNote
          : last.senderUsername === session.username);
      if (!showScrollBottomRef.current || sentByMe) {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        setNewMsgsWhileScrolled(0);
      } else {
        setNewMsgsWhileScrolled((n) => n + 1);
      }
    }
  }, [chat?.id, allVisibleMessages, session.isDeveloper, session.username]);

  const handleCanvasScroll = useCallback(() => {
    const el = canvasRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const away = distanceFromBottom > 180;
    setShowScrollBottom(away);
    if (distanceFromBottom <= 80) {
      setNewMsgsWhileScrolled(0);
    }
  }, []);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    setNewMsgsWhileScrolled(0);
    setShowScrollBottom(false);
  }, []);

  const handleToggleVoice = useCallback(
    (msg: ChatMessage, resolvedUrl: string | null) => {
      if (playingVoiceId === msg.id) {
        audioElemRef.current?.pause();
        setPlayingVoiceId(null);
        return;
      }
      if (resolvedUrl) {
        if (audioElemRef.current) audioElemRef.current.pause();
        const audio = new Audio(resolvedUrl);
        audioElemRef.current = audio;
        setPlayingVoiceId(msg.id);
        audio.onended = () => setPlayingVoiceId(null);
        audio.play().catch(() => setPlayingVoiceId(null));
      } else {
        setPlayingVoiceId(msg.id);
        setTimeout(() => {
          setPlayingVoiceId((curr) => (curr === msg.id ? null : curr));
        }, 1500);
      }
    },
    [playingVoiceId]
  );

  const handleLongPressBubble = useCallback((msgId: string, pointerType?: string) => {
    const isMobileViewport = typeof window !== "undefined" && window.innerWidth < 768;
    if (isMobileViewport || pointerType === "touch") {
      setMobileSheetMsgId(msgId);
      setTappedMsgId(null);
      setOpenMenuMsgId(null);
    } else {
      setTappedMsgId(msgId);
      setOpenMenuMsgId(null);
    }
  }, []);

  const handleTapDismissBubble = useCallback(() => {
    setTappedMsgId(null);
    setOpenMenuMsgId(null);
    setMobileSheetMsgId(null);
  }, []);

  const handleToggleMenu = useCallback((msgId: string) => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setMobileSheetMsgId((curr) => (curr === msgId ? null : msgId));
      setOpenMenuMsgId(null);
      return;
    }
    setOpenMenuMsgId((curr) => (curr === msgId ? null : msgId));
  }, []);

  const handleReplyMsg = useCallback(
    (msg: ChatMessage, isOut: boolean) => {
      setReplyingTo({
        id: msg.id,
        author: isOut ? "Ti" : msg.senderName,
        text: getMessagePreview(msg),
      });
      setOpenMenuMsgId(null);
      setTappedMsgId(null);
      setMobileSheetMsgId(null);
      setFocusTrigger((v) => v + 1);
    },
    [getMessagePreview]
  );

  const handleForwardRow = useCallback(
    (msg: ChatMessage) => {
      onForwardMessage(msg);
      setOpenMenuMsgId(null);
      setTappedMsgId(null);
      setMobileSheetMsgId(null);
    },
    [onForwardMessage]
  );

  const handlePinRow = useCallback(
    (messageId: string, currentlyPinned: boolean) => {
      if (!chat) return;
      void onPinMessage(chat.id, messageId, currentlyPinned);
      setOpenMenuMsgId(null);
      setTappedMsgId(null);
      setMobileSheetMsgId(null);
    },
    [chat, onPinMessage]
  );

  const handleReactRow = useCallback(
    (id: string, emoji: string) => {
      onReactMessage(id, emoji);
      setOpenMenuMsgId(null);
      setTappedMsgId(null);
      setMobileSheetMsgId(null);
    },
    [onReactMessage]
  );

  const handleCopyRow = useCallback(
    (m: ChatMessage) => {
      onCopyMessage(m);
      setOpenMenuMsgId(null);
      setTappedMsgId(null);
      setMobileSheetMsgId(null);
    },
    [onCopyMessage]
  );

  const handleDeleteRow = useCallback(
    (id: string, mode: "me" | "everyone") => {
      onDeleteMessage(id, mode);
      setOpenMenuMsgId(null);
      setTappedMsgId(null);
      setMobileSheetMsgId(null);
    },
    [onDeleteMessage]
  );

  const handleEditRow = useCallback(
    async (msg: ChatMessage, newText: string) => {
      if (!chat) return;
      await onEditMessage(chat.id, msg, newText);
    },
    [chat, onEditMessage]
  );

  const handleStarRow = useCallback(
    (messageId: string) => {
      if (!chat) return;
      onToggleStarMessage(chat.id, messageId);
      setMobileSheetMsgId(null);
    },
    [chat, onToggleStarMessage]
  );

  const handleVotePollRow = useCallback(
    (messageId: string, pollId: string, optionId: string) => {
      if (!chat) return;
      onVotePoll(chat.id, messageId, pollId, optionId);
    },
    [chat, onVotePoll]
  );

  const peerUsername = chat?.participants.find((p) => p !== session.username) || "";
  const peerUser = directoryUsers.find((u) => u.username === peerUsername);
  const isPeerOnline = Boolean(peerUsername && onlineUsers.has(peerUsername));

  const headerTitle = chat
    ? chat.isGroup && rootGroupChat
      ? rootGroupChat.name
      : chat.name
    : "";

  const headerStatusText = !chat
    ? ""
    : typingLabel
    ? typingLabel
    : session.isDeveloper
    ? "Akses i plotë @developer · Vëzhgim i fshehtë në kohë reale"
    : chat.isGroup
    ? `${chat.participants.length} anëtarë${
        chat.parentChatId ? ` · #${chat.name}` : " · #Të Përgjithshme"
      }`
    : isPeerOnline
    ? "në linjë"
    : chat.statusText || "në linjë";

  const pinnedIdSet = useMemo(() => {
    const ids = new Set<string>(chat?.pinnedMessageIds || []);
    if (chat?.pinnedMessageId) ids.add(chat.pinnedMessageId);
    return ids;
  }, [chat?.pinnedMessageId, chat?.pinnedMessageIds]);

  const pinnedMessages = useMemo(
    () => allVisibleMessages.filter((m) => pinnedIdSet.has(m.id)),
    [allVisibleMessages, pinnedIdSet]
  );

  const groupVoiceChannels = useMemo(
    () => (rootGroupChat ? voiceChannels.filter((vc) => vc.chatId === rootGroupChat.id) : []),
    [rootGroupChat, voiceChannels]
  );

  const mobileSheetMsg = useMemo(
    () =>
      mobileSheetMsgId
        ? allVisibleMessages.find((m) => m.id === mobileSheetMsgId) || null
        : null,
    [mobileSheetMsgId, allVisibleMessages]
  );

  if (!chat) {
    return (
      <main className="hidden md:flex flex-1 flex-col items-center justify-center bg-[var(--bg-header)] p-6 text-center">
        <div className="max-w-md space-y-3">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[var(--accent-green)]/15 text-[var(--accent-teal)]">
            <Lock className="h-8 w-8" />
          </div>
          <h2 className="text-xl font-bold text-[var(--text-primary)]">
            WhatsApp Shqip E2EE
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Zgjidh një bisedë në panelin e majtë ose kërko një <strong>@username</strong> për të
            nisur bisedë të enkriptuar fund-në-fund në kohë reale.
          </p>
        </div>
      </main>
    );
  }

  let prevDate = "";
  let prevGroupKey = "";

  const isPendingGroupInvite = Boolean(
    !session.isDeveloper && chat.isGroup && chat.requestStatus === "pending"
  );

  const composerLocked =
    !session.isDeveloper &&
    (isPendingGroupInvite ||
      (!chat.isGroup &&
        (chat.requestStatus === "declined" ||
          (chat.requestStatus === "pending" &&
            (chat.requestedTo === session.username || allVisibleMessages.length > 0)))));

  const mobileSheetIsOut = mobileSheetMsg
    ? session.isDeveloper
      ? mobileSheetMsg.senderUsername === "@developer" ||
        mobileSheetMsg.senderType === "system_note" ||
        mobileSheetMsg.isInternalDevNote === true
      : mobileSheetMsg.senderUsername === session.username
    : false;
  const mobileSheetIsPinned = Boolean(mobileSheetMsg && pinnedIdSet.has(mobileSheetMsg.id));
  const mobileSheetIsStarred = Boolean(
    mobileSheetMsg && mobileSheetMsg.starredBy?.[session.username]
  );
  const mobileSheetIsViewOnce = Boolean(
    mobileSheetMsg &&
      (mobileSheetMsg.viewOnce ||
        (mobileSheetMsg.decrypted || mobileSheetMsg.localPlaintext)?.viewOnce)
  );
  const mobileSheetPlain = mobileSheetMsg
    ? mobileSheetMsg.decrypted || mobileSheetMsg.localPlaintext || {}
    : {};
  const mobileSheetCanEdit = Boolean(
    mobileSheetMsg &&
      mobileSheetMsg.type === "text" &&
      !mobileSheetMsg.deletedForEveryone &&
      !mobileSheetIsViewOnce &&
      (mobileSheetIsOut || session.isDeveloper) &&
      (mobileSheetPlain.editedText || mobileSheetPlain.text)
  );

  return (
    <main
      className="relative flex h-full min-w-0 flex-1 flex-col"
      onContextMenu={(e) => {
        if (!session.isDeveloper) e.preventDefault();
      }}
    >
      <ChatHeaderBar
        session={session}
        chat={chat}
        rootGroupChat={rootGroupChat}
        peerUser={peerUser}
        isPeerOnline={isPeerOnline}
        isPendingGroupInvite={isPendingGroupInvite}
        headerTitle={headerTitle}
        headerStatusText={headerStatusText}
        inChatSearchOpen={inChatSearchOpen}
        verifyCode={verifyCode}
        pinnedMessages={pinnedMessages}
        canPin={canPin}
        canAddMembers={canAddMembers}
        getMessagePreview={getMessagePreview}
        onBackMobile={onBackMobile}
        onToggleSearch={() => {
          setInChatSearchOpen((prev) => {
            if (prev) {
              setInChatQuery("");
              setSearchSender("");
              setSearchDateFrom("");
              setSearchDateTo("");
            }
            return !prev;
          });
        }}
        onStartCall={onStartCall}
        onOpenScheduleCall={onOpenScheduleCall}
        onOpenChatInfo={onOpenChatInfo}
        onOpenAddMembers={onOpenAddMembers}
        onUnpinMessage={(msgId) => void onPinMessage(chat.id, msgId, true)}
        onJumpToMessage={(msgId) => {
          document
            .getElementById(`msg-${msgId}`)
            ?.scrollIntoView({ behavior: "smooth", block: "center" });
        }}
      />

      {inChatSearchOpen && (
        <SmartSearchBar
          query={inChatQuery}
          senderUsername={searchSender}
          dateFrom={searchDateFrom}
          dateTo={searchDateTo}
          participants={chat.participants}
          directoryUsers={directoryUsers}
          matchCount={searchMatches.length}
          activeMatchIdx={activeMatchIdx}
          onQueryChange={setInChatQuery}
          onSenderChange={setSearchSender}
          onDateFromChange={setSearchDateFrom}
          onDateToChange={setSearchDateTo}
          onPrevMatch={() =>
            setActiveMatchIdx((idx) =>
              searchMatches.length === 0
                ? 0
                : (idx - 1 + searchMatches.length) % searchMatches.length
            )
          }
          onNextMatch={() =>
            setActiveMatchIdx((idx) =>
              searchMatches.length === 0 ? 0 : (idx + 1) % searchMatches.length
            )
          }
          onClose={() => {
            setInChatSearchOpen(false);
            setInChatQuery("");
            setSearchSender("");
            setSearchDateFrom("");
            setSearchDateTo("");
          }}
        />
      )}

      {rootGroupChat?.isGroup && !isPendingGroupInvite && groupTopics.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--border-color)] bg-[var(--bg-panel)] px-3 py-1.5 no-scrollbar">
          <span className="shrink-0 text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] pr-1">
            Temat:
          </span>
          {groupTopics.map((topic) => {
            const isSelected = chat.id === topic.id;
            const topicUnread = topic.unreadBy[session.username] || 0;
            const label = topic.parentChatId ? topic.name : "Të Përgjithshme";
            const isCustomRemovable = Boolean(topic.parentChatId && topic.topicId !== "general");
            return (
              <div
                key={topic.id}
                className={`inline-flex shrink-0 items-center rounded-lg border transition-colors ${
                  isSelected
                    ? "border-[var(--accent-teal)] bg-[var(--accent-teal)] text-white"
                    : "border-[var(--border-color)] bg-[var(--bg-input-muted)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTopic(topic.id)}
                  className="inline-flex min-h-[34px] items-center gap-1 px-2.5 text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  <Hash className="h-3 w-3 shrink-0" />
                  <span>{label}</span>
                  {topicUnread > 0 && !isSelected && (
                    <span className="rounded-full bg-[var(--accent-green)] px-1.5 text-[10px] font-bold text-white tabular-nums">
                      {topicUnread}
                    </span>
                  )}
                </button>
                {isCustomRemovable && canManageTopics && (
                  <button
                    type="button"
                    title="Fshi temën"
                    aria-label={`Fshi temën ${label}`}
                    onClick={() => void onDeleteTopic(rootGroupChat.id, topic.topicId || topic.id)}
                    className={`mr-1 flex h-6 w-6 items-center justify-center rounded text-[10px] cursor-pointer ${
                      isSelected
                        ? "text-white/80 hover:bg-white/15 hover:text-white"
                        : "text-[var(--text-muted)] hover:bg-red-500/15 hover:text-red-500"
                    }`}
                  >
                    ✕
                  </button>
                )}
              </div>
            );
          })}

          {canManageTopics && creatingTopicName === null && (
            <button
              type="button"
              onClick={() => setCreatingTopicName("")}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-dashed border-[var(--border-color)] px-2.5 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3 w-3" /> Temë
            </button>
          )}

          {creatingTopicName !== null && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (creatingTopicName.trim().length >= 2) {
                  await onCreateTopic(rootGroupChat.id, creatingTopicName.trim());
                  setCreatingTopicName(null);
                }
              }}
              className="flex shrink-0 items-center gap-1"
            >
              <input
                type="text"
                value={creatingTopicName}
                onChange={(e) => setCreatingTopicName(e.target.value)}
                placeholder="Emri i temës..."
                autoFocus
                className="min-h-[34px] w-32 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2 py-1 text-xs outline-none focus:border-[var(--accent-teal)]"
              />
              <button
                type="submit"
                className="min-h-[34px] rounded-lg bg-[var(--accent-green)] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
              >
                OK
              </button>
              <button
                type="button"
                onClick={() => setCreatingTopicName(null)}
                aria-label="Anulo krijimin e temës"
                className="min-h-[34px] px-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                ✕
              </button>
            </form>
          )}
        </div>
      )}

      {rootGroupChat?.isGroup && !isPendingGroupInvite && (
        <VoiceChannelBar
          chatId={rootGroupChat.id}
          session={session}
          channels={groupVoiceChannels}
          participantsByChannel={voiceParticipantsByChannel}
          canManageChannels={canManageTopics}
          canSpeak={canSpeakInVoice}
          wsConnected={wsConnected}
          iceServers={iceServers}
          observeVoiceRequest={observeVoiceRequest}
          registerVoiceSignalHandler={registerVoiceSignalHandler}
          registerVoiceMediaHandler={registerVoiceMediaHandler}
          onSendWs={onSendWs}
          onCreateVoiceChannel={(name) => onCreateVoiceChannel(rootGroupChat.id, name)}
        />
      )}

      {!wsConnected && (
        <div className="flex items-center justify-center gap-2 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 border-b border-amber-500/20">
          <span>
            Duke u rilidhur me serverin në kohë reale...
            {pendingOutboxCount > 0 ? ` (${pendingOutboxCount} mesazhe në pritje)` : ""}
          </span>
        </div>
      )}

      <div className="relative flex flex-1 flex-col min-h-0 overflow-hidden">
        <div
          ref={canvasRef}
          onScroll={handleCanvasScroll}
          className="wa-chat-canvas flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 sm:px-[4%] py-3"
          onClick={() => {
            setOpenMenuMsgId(null);
            setTappedMsgId(null);
            setMobileSheetMsgId(null);
          }}
        >
          <div className="mx-auto mb-2 max-w-[490px] rounded-[9px] bg-[var(--bubble-system)] px-3 py-1.5 text-center text-[11px] text-[var(--bubble-system-text)] shadow-xs">
            {session.isDeveloper
              ? "🔒 Modaliteti @developer (100% Akses · 0% Dukshmëri): Përdoruesit nuk shohin asnjë gjurmë të zhvilluesit."
              : "🔒 Mesazhet dhe thirrjet janë të enkriptuara fund-në-fund (ECDH P-256 + AES-256-GCM)."}
          </div>

          {hiddenEarlierCount > 0 && (
            <button
              type="button"
              onClick={() => setVisibleLimit((v) => v + 60)}
              className="my-1.5 self-center rounded-full border border-[var(--border-color)] bg-[var(--bg-panel)] px-3.5 py-1 text-xs font-semibold text-[var(--accent-teal)] shadow-xs hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              Ngarko mesazhe të mëparshme ({hiddenEarlierCount})
            </button>
          )}

          {windowedMessages.map((msg) => {
            const dateLbl = msg.dateLabel || "Sot";
            const showDateDivider = dateLbl !== prevDate;
            if (showDateDivider) {
              prevDate = dateLbl;
              prevGroupKey = "";
            }

            const isOut = session.isDeveloper
              ? msg.senderUsername === "@developer" ||
                msg.senderType === "system_note" ||
                msg.isInternalDevNote === true
              : msg.senderUsername === session.username;

            const groupKey = `${msg.senderUsername}|${msg.senderName}|${
              msg.type === "call" ? "call" : "msg"
            }`;
            const isFirst = groupKey !== prevGroupKey;
            prevGroupKey = groupKey;

            return (
              <MessageBubbleRow
                key={msg.id}
                msg={msg}
                isOut={isOut}
                isFirst={isFirst}
                showDateDivider={showDateDivider}
                dateLbl={dateLbl}
                isDeveloper={session.isDeveloper}
                isSystemChat={chat.isSystemChat}
                isGroupChat={Boolean(chat.isGroup)}
                isPinned={pinnedIdSet.has(msg.id)}
                canPin={canPin}
                canDeleteOthers={canDeleteOthers}
                myUsername={session.username}
                isMenuOpen={openMenuMsgId === msg.id}
                isActionsVisibleOnTap={tappedMsgId === msg.id}
                playingVoiceId={playingVoiceId}
                token={session.token}
                searchQuery={inChatSearchOpen ? inChatQuery : ""}
                isSearchMatchActive={inChatSearchOpen && activeMatchedMsgId === msg.id}
                onLongPressBubble={handleLongPressBubble}
                onTapDismissBubble={handleTapDismissBubble}
                onToggleMenu={handleToggleMenu}
                onReply={handleReplyMsg}
                onForward={handleForwardRow}
                onPin={handlePinRow}
                onReact={handleReactRow}
                onCopy={handleCopyRow}
                onDelete={handleDeleteRow}
                onEditMessage={handleEditRow}
                onToggleStar={handleStarRow}
                onVotePoll={handleVotePollRow}
                onReportMessage={onReportMessage}
                onOpenMedia={onOpenMedia}
                onOpenViewOnce={onOpenViewOnce}
                onToggleVoice={handleToggleVoice}
                onStopLiveLocation={
                  onStopLiveLocation ? (m) => onStopLiveLocation(chat.id, m) : undefined
                }
                onOpenSeenBy={onOpenSeenBy ? (m) => onOpenSeenBy(chat.id, m) : undefined}
              />
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {showScrollBottom && (
          <button
            type="button"
            onClick={scrollToBottom}
            aria-label="Zbrit te mesazhi i fundit"
            className="absolute right-4 bottom-4 z-25 flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-color)] bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-[var(--shadow-soft)] transition-transform active:scale-95 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <ChevronDown className="h-5 w-5" />
            {newMsgsWhileScrolled > 0 && (
              <span className="absolute -top-1.5 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--accent-green)] px-1 text-[10px] font-extrabold text-white tabular-nums shadow-xs">
                {newMsgsWhileScrolled}
              </span>
            )}
          </button>
        )}
      </div>

      {isPendingGroupInvite && (
        <div className="border-t border-[var(--border-color)] bg-[var(--bg-panel)] px-4 py-3 text-center shadow-xs">
          <div className="mx-auto max-w-md space-y-2.5">
            <div className="text-xs font-bold text-[var(--text-primary)]">
              Je ftuar të bashkohesh në grupin &ldquo;{headerTitle}&rdquo;. Dëshiron të pranosh apo ta
              refuzosh ftesën?
              {chat.disappearMode && chat.disappearMode !== "never" &&
                ` (Fshirje automatike: ${getDisappearLabel(chat.disappearMode)})`}
            </div>
            <div className="flex justify-center gap-2.5">
              <button
                type="button"
                onClick={() => onRespondRequest(chat.id, "accept")}
                className="min-h-[40px] rounded-xl bg-[var(--accent-green)] px-4 py-2 text-xs font-bold text-white hover:opacity-90 cursor-pointer"
              >
                Prano Ftesën
              </button>
              <button
                type="button"
                onClick={() => onRespondRequest(chat.id, "decline")}
                className="min-h-[40px] rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/15 cursor-pointer"
              >
                Refuzo dhe Fshi
              </button>
            </div>
          </div>
        </div>
      )}

      {!session.isDeveloper && !chat.isGroup && chat.requestStatus === "pending" && (
        <div className="border-t border-[var(--border-color)] bg-[var(--bg-panel)] px-4 py-3 text-center shadow-xs">
          {chat.requestedTo === session.username ? (
            <div className="mx-auto max-w-md space-y-2.5">
              <div className="text-xs font-bold text-[var(--text-primary)]">
                {chat.name} ({chat.requestedBy}) dëshiron të bisedojë me ty.
                {chat.disappearMode && chat.disappearMode !== "never" &&
                  ` (Fshirje automatike: ${getDisappearLabel(chat.disappearMode)})`}
              </div>
              <div className="flex justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onRespondRequest(chat.id, "accept")}
                  className="min-h-[40px] rounded-xl bg-[var(--accent-green)] px-4 py-2 text-xs font-bold text-white hover:opacity-90 cursor-pointer"
                >
                  Prano Bisedën
                </button>
                <button
                  type="button"
                  onClick={() => onRespondRequest(chat.id, "decline")}
                  className="min-h-[40px] rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/15 cursor-pointer"
                >
                  Refuzo
                </button>
              </div>
            </div>
          ) : (
            <div className="text-xs font-semibold text-[var(--text-secondary)]">
              ⏳ Kërkesa për bisedë u dërgua.{" "}
              {allVisibleMessages.length === 0
                ? "Mund të shkruash një mesazh prezantues më poshtë ose prit pranimin."
                : "Prit derisa përdoruesi ta pranojë kërkesën."}
            </div>
          )}
        </div>
      )}

      {!session.isDeveloper && !chat.isGroup && chat.requestStatus === "declined" && (
        <div className="border-t border-[var(--border-color)] bg-red-500/10 px-4 py-2.5 text-center text-xs font-semibold text-red-600 dark:text-red-400">
          Kërkesa për këtë bisedë u refuzua.
        </div>
      )}

      {typingLabel && (
        <div className="bg-[var(--chat-bg)]/85 px-[4%] py-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-panel)] px-3 py-1 text-xs font-semibold text-[var(--accent-teal)] shadow-xs">
            <span>{typingLabel}</span>
          </div>
        </div>
      )}

      <ChatComposerBar
        chat={chat}
        session={session}
        directoryUsers={directoryUsers}
        stickerPacks={stickerPacks}
        replyingTo={replyingTo}
        devComposerMode={devComposerMode}
        isSilentMode={isSilentMode}
        composerLocked={composerLocked}
        focusTrigger={focusTrigger}
        onClearReply={() => setReplyingTo(null)}
        onChangeDevMode={setDevComposerMode}
        onToggleSilentMode={setIsSilentMode}
        onImportOrCreateStickerPack={onImportOrCreateStickerPack}
        onSendSticker={onSendSticker}
        onSendText={onSendText}
        onSendPoll={onSendPoll}
        onSendLocation={onSendLocation}
        onSendGif={onSendGif}
        onSendMediaFile={onSendMediaFile}
        onSendDocOrSimulatedVoice={onSendDocOrSimulatedVoice}
        onCaptureForward={onCaptureForward}
        onOpenSocialVideoModal={onOpenSocialVideoModal}
        onTypingChange={onTypingChange}
        onDraftChange={onDraftChange}
      />

      {/* Mobile Edit Dialog */}
      {mobileEditTarget && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0b141a]/60 backdrop-blur-xs p-4"
          onClick={() => setMobileEditTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-4 space-y-3 shadow-xl"
          >
            <div className="text-sm font-bold text-[var(--text-primary)]">Redakto mesazhin</div>
            <textarea
              rows={3}
              autoFocus
              value={mobileEditTarget.draft}
              onChange={(e) =>
                setMobileEditTarget((prev) =>
                  prev ? { ...prev, draft: e.target.value } : null
                )
              }
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)] p-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-teal)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMobileEditTarget(null)}
                className="rounded-xl border border-[var(--border-color)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
              >
                Anulo
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = mobileEditTarget;
                  if (!target || !target.draft.trim()) return;
                  await onEditMessage(chat.id, target.msg, target.draft.trim());
                  setMobileEditTarget(null);
                }}
                className="rounded-xl bg-[var(--accent-green)] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Ruaj
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Touch-Friendly Mobile WhatsApp Bottom-Sheet Context Menu */}
      {mobileSheetMsg && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-[#0b141a]/50 backdrop-blur-xs md:hidden"
          onClick={() => setMobileSheetMsgId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="wa-sheet-up w-full rounded-t-3xl border-t border-[var(--border-color)] bg-[var(--bg-panel)] px-4 pt-3 pb-[max(24px,env(safe-area-inset-bottom))] shadow-2xl space-y-3"
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-slate-400/40" />

            {!mobileSheetMsg.deletedForEveryone && (
              <div className="flex items-center justify-between gap-1 overflow-x-auto rounded-2xl bg-[var(--bg-input-muted)] px-2 py-2">
                {QUICK_EMOJIS.slice(0, 7).map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => handleReactRow(mobileSheetMsg.id, em)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl active:scale-90 hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}

            <div className="divide-y divide-[var(--border-color)]/60 rounded-2xl border border-[var(--border-color)] overflow-hidden">
              {!mobileSheetMsg.deletedForEveryone && (
                <>
                  <button
                    type="button"
                    onClick={() => handleReplyMsg(mobileSheetMsg, mobileSheetIsOut)}
                    className="flex min-h-[46px] w-full items-center gap-3 px-4 text-sm font-semibold text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Reply className="h-4 w-4 text-[var(--accent-teal)]" /> Përgjigju
                  </button>
                  {mobileSheetCanEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSheetMsgId(null);
                        setMobileEditTarget({
                          msg: mobileSheetMsg,
                          draft: mobileSheetPlain.editedText || mobileSheetPlain.text || "",
                        });
                      }}
                      className="flex min-h-[46px] w-full items-center gap-3 px-4 text-sm font-semibold text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Edit3 className="h-4 w-4 text-[var(--accent-teal)]" /> Redakto mesazhin
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleStarRow(mobileSheetMsg.id)}
                    className="flex min-h-[46px] w-full items-center gap-3 px-4 text-sm font-semibold text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Star
                      className={`h-4 w-4 ${
                        mobileSheetIsStarred
                          ? "fill-amber-400 text-amber-400"
                          : "text-[var(--accent-teal)]"
                      }`}
                    />
                    {mobileSheetIsStarred ? "Hiq nga të preferuarat" : "Shëno si të preferuar"}
                  </button>
                  {chat.isGroup && !mobileSheetMsg.isInternalDevNote && onOpenSeenBy && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetMsg = mobileSheetMsg;
                        setMobileSheetMsgId(null);
                        onOpenSeenBy(chat.id, targetMsg);
                      }}
                      className="flex min-h-[46px] w-full items-center gap-3 px-4 text-sm font-semibold text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Eye className="h-4 w-4 text-[var(--accent-teal)]" />
                      Kush e pa (
                      {
                        Object.keys(mobileSheetMsg.readBy || {}).filter(
                          (u) => u !== "@developer" && u !== mobileSheetMsg.senderUsername
                        ).length
                      }
                      )
                    </button>
                  )}
                  {(!mobileSheetIsViewOnce || session.isDeveloper) && (
                    <button
                      type="button"
                      onClick={() => handleForwardRow(mobileSheetMsg)}
                      className="flex min-h-[46px] w-full items-center gap-3 px-4 text-sm font-semibold text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Share2 className="h-4 w-4 text-[var(--accent-teal)]" /> Përcill (Forward)
                    </button>
                  )}
                  {canPin && (
                    <button
                      type="button"
                      onClick={() => handlePinRow(mobileSheetMsg.id, mobileSheetIsPinned)}
                      className="flex min-h-[46px] w-full items-center gap-3 px-4 text-sm font-semibold text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Pin className="h-4 w-4 text-[var(--accent-teal)]" />
                      {mobileSheetIsPinned ? "Hiq fiksimin" : "Fikso mesazhin"}
                    </button>
                  )}
                  {(!mobileSheetIsViewOnce || session.isDeveloper) && (
                    <button
                      type="button"
                      onClick={() => handleCopyRow(mobileSheetMsg)}
                      className="flex min-h-[46px] w-full items-center gap-3 px-4 text-sm font-semibold text-[var(--text-primary)] active:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Copy className="h-4 w-4 text-[var(--accent-teal)]" /> Kopjo tekstin
                    </button>
                  )}
                  {!mobileSheetIsOut && !session.isDeveloper && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSheetMsgId(null);
                        onReportMessage(mobileSheetMsg);
                      }}
                      className="flex min-h-[46px] w-full items-center gap-3 px-4 text-sm font-semibold text-amber-600 dark:text-amber-400 active:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Flag className="h-4 w-4" /> Raporto mesazhin
                    </button>
                  )}
                  {(mobileSheetIsOut || session.isDeveloper || canDeleteOthers) && (
                    <button
                      type="button"
                      onClick={() => handleDeleteRow(mobileSheetMsg.id, "everyone")}
                      className="flex min-h-[46px] w-full items-center gap-3 px-4 text-sm font-semibold text-red-600 active:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" /> Fshi për të gjithë
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => handleDeleteRow(mobileSheetMsg.id, "me")}
                className="flex min-h-[46px] w-full items-center gap-3 px-4 text-sm font-semibold text-red-600 active:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" /> Fshi për mua
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
