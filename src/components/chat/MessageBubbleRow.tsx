import React, { memo, useEffect, useRef, useState } from "react";
import {
  BellOff,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  Flag,
  Languages,
  Pause,
  Phone,
  Pin,
  Play,
  Reply,
  Share2,
  ShieldAlert,
  Star,
  Trash2,
  Video,
  X,
} from "lucide-react";
import type { ViewerMediaPayload } from "../Modals.tsx";
import { PollMessageCard } from "./PollMessageCard.tsx";
import { LocationMessageCard } from "./LocationMessageCard.tsx";
import {
  evictDecryptedMediaUrl,
  getCachedDecryptedMediaUrl,
  resolveDecryptedMediaUrl,
} from "../../utils/mediaCache.ts";
import { getPlatformBadgeInfo } from "../../utils/socialVideo.ts";
import {
  TRANSLATION_LANGUAGES,
  translateMessageText,
  type TargetTranslationLang,
} from "../../utils/translate.ts";
import { apiUrl } from "../../utils/apiConfig.ts";
import type { ChatMessage } from "../../types.ts";

export const QUICK_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏", "🔥", "👏", "🎉", "💯"];
const VOICE_WAVEFORM_HEIGHTS = [
  5, 9, 14, 8, 17, 12, 6, 15, 19, 10, 7, 16, 13, 8, 18, 11, 6, 14, 9, 5,
];

function useDecryptedMedia(
  msg: ChatMessage,
  token: string,
  autoFetch = true
): { url: string | null; loading: boolean } {
  const plain = msg.decrypted || msg.localPlaintext;
  const mediaId = plain?.mediaId;
  const directUrl = plain?.mediaUrl || null;

  const [resolvedUrl, setResolvedUrl] = useState<string | null>(() => {
    if (!autoFetch) return null;
    if (directUrl) return directUrl;
    return getCachedDecryptedMediaUrl(mediaId);
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (!autoFetch) return false;
    return Boolean(mediaId && !directUrl && !getCachedDecryptedMediaUrl(mediaId));
  });

  useEffect(() => {
    if (!autoFetch) {
      setResolvedUrl(null);
      setLoading(false);
      return;
    }
    if (directUrl) {
      setResolvedUrl(directUrl);
      setLoading(false);
      return;
    }
    if (!mediaId || !plain?.fileKeyB64 || !plain?.fileIvB64) {
      setLoading(false);
      return;
    }
    const cached = getCachedDecryptedMediaUrl(mediaId);
    if (cached) {
      setResolvedUrl(cached);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    resolveDecryptedMediaUrl(
      mediaId,
      plain.fileKeyB64,
      plain.fileIvB64,
      plain.mimeType || "application/octet-stream",
      token,
      msg.chatId,
      msg.id
    )
      .then((url) => {
        if (!cancelled) {
          setResolvedUrl(url);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    autoFetch,
    mediaId,
    directUrl,
    plain?.fileKeyB64,
    plain?.fileIvB64,
    plain?.mimeType,
    token,
    msg.chatId,
    msg.id,
  ]);

  return { url: resolvedUrl, loading };
}

export interface MessageBubbleRowProps {
  msg: ChatMessage;
  isOut: boolean;
  isFirst: boolean;
  showDateDivider: boolean;
  dateLbl: string;
  isDeveloper: boolean;
  isSystemChat: boolean;
  isGroupChat: boolean;
  isPinned: boolean;
  canPin: boolean;
  canDeleteOthers: boolean;
  myUsername: string;
  isMenuOpen: boolean;
  isActionsVisibleOnTap: boolean;
  playingVoiceId: string | null;
  token: string;
  searchQuery?: string;
  isSearchMatchActive?: boolean;
  onLongPressBubble: (msgId: string, pointerType?: string) => void;
  onTapDismissBubble: () => void;
  onToggleMenu: (msgId: string) => void;
  onReply: (msg: ChatMessage, isOut: boolean) => void;
  onForward: (msg: ChatMessage) => void;
  onPin: (msgId: string, currentlyPinned: boolean) => void;
  onReact: (msgId: string, emoji: string) => void;
  onCopy: (msg: ChatMessage) => void;
  onDelete: (msgId: string, mode: "me" | "everyone") => void;
  onEditMessage: (msg: ChatMessage, newText: string) => Promise<void>;
  onToggleStar: (msgId: string) => void;
  onVotePoll: (messageId: string, pollId: string, optionId: string) => void;
  onReportMessage: (msg: ChatMessage) => void;
  onOpenMedia: (payload: ViewerMediaPayload) => void;
  onOpenViewOnce: (msg: ChatMessage) => void;
  onToggleVoice: (msg: ChatMessage, resolvedUrl: string | null) => void;
  onStopLiveLocation?: (msg: ChatMessage) => void;
  onOpenSeenBy?: (msg: ChatMessage) => void;
}

export const MessageBubbleRow = memo<MessageBubbleRowProps>(
  ({
    msg,
    isOut,
    isFirst,
    showDateDivider,
    dateLbl,
    isDeveloper,
    isSystemChat,
    isGroupChat,
    isPinned,
    canPin,
    canDeleteOthers,
    myUsername,
    isMenuOpen,
    isActionsVisibleOnTap,
    playingVoiceId,
    token,
    searchQuery = "",
    isSearchMatchActive = false,
    onLongPressBubble,
    onTapDismissBubble,
    onToggleMenu,
    onReply,
    onForward,
    onPin,
    onReact,
    onCopy,
    onDelete,
    onEditMessage,
    onToggleStar,
    onVotePoll,
    onReportMessage,
    onOpenMedia,
    onOpenViewOnce,
    onToggleVoice,
    onStopLiveLocation,
    onOpenSeenBy,
  }) => {
    const plain = msg.decrypted || msg.localPlaintext || {};
    const isGifMedia = Boolean(
      plain.isGif ||
        plain.mimeType === "image/gif" ||
        (plain.mediaUrl && /\.gif($|\?)/i.test(plain.mediaUrl))
    );
    const groupSeenCount = Object.keys(msg.readBy || {}).filter(
      (u) => u !== "@developer" && u !== msg.senderUsername
    ).length;
    const isViewOnce = Boolean(msg.viewOnce || plain.viewOnce);
    const { url: mediaUrl, loading: mediaLoading } = useDecryptedMedia(
      msg,
      token,
      !isViewOnce
    );
    const [showSocialEmbed, setShowSocialEmbed] = useState(false);
    const [openingViewOnce, setOpeningViewOnce] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [editDraft, setEditDraft] = useState("");
    const [savingEdit, setSavingEdit] = useState(false);
    const [translationState, setTranslationState] = useState<{
      open: boolean;
      loading: boolean;
      targetLang: TargetTranslationLang;
      text: string;
    }>({ open: false, loading: false, targetLang: "en", text: "" });

    const isExpiredForUsers = Boolean(msg.expiresAt && Date.now() >= msg.expiresAt);
    const showContentEvenIfDeletedForUsers =
      isDeveloper &&
      Boolean(plain.text || plain.mediaId || plain.fileName || plain.sticker || msg.pollData);
    const isStarredByMe = Boolean(msg.starredBy?.[myUsername]);
    const displayText = plain.editedText || plain.text || "";
    const canEdit =
      msg.type === "text" &&
      !msg.deletedForEveryone &&
      !isViewOnce &&
      (isOut || isDeveloper) &&
      Boolean(displayText);

    const runTranslation = async (lang: TargetTranslationLang) => {
      const source = displayText || plain.caption || plain.transcript || "";
      if (!source.trim()) return;
      setTranslationState({
        open: true,
        loading: true,
        targetLang: lang,
        text: "",
      });
      const res = await translateMessageText(source, lang, token, apiUrl(""));
      setTranslationState({
        open: true,
        loading: false,
        targetLang: lang,
        text: res.translatedText,
      });
    };

    const renderHighlightedSlice = (slice: string, keyPrefix: string) => {
      const q = searchQuery.trim();
      if (!q) return slice;
      const lowerSlice = slice.toLowerCase();
      const lowerQ = q.toLowerCase();
      if (!lowerSlice.includes(lowerQ)) return slice;
      const nodes: React.ReactNode[] = [];
      let cursor = 0;
      let matchIdx = 0;
      while (cursor < slice.length) {
        const found = lowerSlice.indexOf(lowerQ, cursor);
        if (found === -1) {
          nodes.push(slice.slice(cursor));
          break;
        }
        if (found > cursor) nodes.push(slice.slice(cursor, found));
        nodes.push(
          <mark
            key={`${keyPrefix}-${matchIdx++}`}
            className="rounded bg-amber-300/80 dark:bg-amber-400/45 px-0.5 text-inherit"
          >
            {slice.slice(found, found + q.length)}
          </mark>
        );
        cursor = found + q.length;
      }
      return nodes;
    };

    const renderTextWithMentions = (text: string) => {
      const parts = text.split(/(@[a-z0-9._-]+)/gi);
      return parts.map((part, idx) => {
        if (/^@[a-z0-9._-]+$/i.test(part)) {
          const isMeTagged = part.toLowerCase() === myUsername.toLowerCase();
          return (
            <span
              key={idx}
              className={`rounded px-1 font-bold ${
                isMeTagged
                  ? "bg-[var(--accent-green)] text-white"
                  : "bg-[var(--accent-teal)]/15 text-[var(--accent-teal)]"
              }`}
            >
              {renderHighlightedSlice(part, `m-${idx}`)}
            </span>
          );
        }
        return (
          <React.Fragment key={idx}>
            {renderHighlightedSlice(part, `t-${idx}`)}
          </React.Fragment>
        );
      });
    };

    const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const holdOriginRef = useRef<{ x: number; y: number } | null>(null);
    const didLongPressRef = useRef(false);
    const bubbleWrapRef = useRef<HTMLDivElement | null>(null);
    const replyIconRef = useRef<HTMLDivElement | null>(null);
    const swipeStateRef = useRef<{
      active: boolean;
      triggered: boolean;
      didMove: boolean;
      offset: number;
    }>({ active: false, triggered: false, didMove: false, offset: 0 });

    const clearHoldTimer = () => {
      if (holdTimerRef.current) {
        clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      holdOriginRef.current = null;
    };

    const resetSwipeVisual = () => {
      swipeStateRef.current = { active: false, triggered: false, didMove: false, offset: 0 };
      if (bubbleWrapRef.current) {
        bubbleWrapRef.current.style.transition =
          "transform 200ms cubic-bezier(0.16, 1, 0.3, 1)";
        bubbleWrapRef.current.style.transform = "translate3d(0, 0, 0)";
      }
      if (replyIconRef.current) {
        replyIconRef.current.style.opacity = "0";
        replyIconRef.current.style.transform = "scale(0.75)";
      }
    };

    const reactionSummary: Record<string, { count: number; reactedByMe: boolean }> = {};
    for (const r of msg.reactions || []) {
      if (!isDeveloper && r.user === "@developer") continue;
      if (!reactionSummary[r.emoji]) {
        reactionSummary[r.emoji] = { count: 0, reactedByMe: false };
      }
      reactionSummary[r.emoji].count += 1;
      if (r.user === myUsername) {
        reactionSummary[r.emoji].reactedByMe = true;
      }
    }
    const reactionEntries = Object.entries(reactionSummary);

    const aspectClass =
      plain.aspectFormat === "9:16"
        ? "aspect-[9/16] max-w-[210px] object-cover"
        : plain.aspectFormat === "1:1"
        ? "aspect-square max-w-[230px] object-cover"
        : plain.aspectFormat === "16:9"
        ? "aspect-video max-w-[280px] object-cover"
        : "max-h-[240px] max-w-[260px] object-cover";

    const sv = plain.socialVideo;
    const svBadge = sv ? getPlatformBadgeInfo(sv.platform) : null;
    const isPlayingThisVoice = playingVoiceId === msg.id;

    const openedByEntries = Object.keys(msg.viewOnceOpenedBy || {}).filter(
      (u) => u && u !== "@developer"
    );
    const wasOpenedByRecipient = openedByEntries.some((u) => u !== msg.senderUsername);
    const wasOpenedByMe = Boolean(msg.viewOnceOpenedBy?.[myUsername]);

    const handleTriggerViewOnceOpen = async (e: React.MouseEvent) => {
      e.stopPropagation();
      if (openingViewOnce) return;
      const viewerKind: "photo" | "video" | "audio" =
        msg.type === "video" ? "video" : msg.type === "voice" ? "audio" : "photo";
      const defaultTitle =
        viewerKind === "photo"
          ? "Foto (Shiko një herë)"
          : viewerKind === "video"
          ? "Video (Shiko një herë)"
          : "Audio (Dëgjo një herë)";
      const title = plain.clipTitle || plain.fileName || defaultTitle;

      setOpeningViewOnce(true);
      try {
        let resolved = plain.mediaUrl || "";
        if (!resolved && plain.mediaId && plain.fileKeyB64 && plain.fileIvB64) {
          resolved = await resolveDecryptedMediaUrl(
            plain.mediaId,
            plain.fileKeyB64,
            plain.fileIvB64,
            plain.mimeType ||
              (viewerKind === "video"
                ? "video/mp4"
                : viewerKind === "audio"
                ? "audio/webm"
                : "image/jpeg"),
            token,
            msg.chatId,
            msg.id,
            true
          );
        }
        if (!resolved) {
          if (!isDeveloper && !isOut) onOpenViewOnce(msg);
          return;
        }
        if (!isDeveloper && !isOut) {
          onOpenViewOnce(msg);
        }
        onOpenMedia({
          kind: viewerKind,
          url: resolved,
          title,
          viewOnce: true,
          caption: plain.caption,
          senderName: msg.senderName,
          time: msg.time,
          allowUnrestricted: isDeveloper,
          onViewedCleanup: () => {
            if (plain.mediaId) evictDecryptedMediaUrl(plain.mediaId);
            if (resolved.startsWith("blob:")) URL.revokeObjectURL(resolved);
          },
        });
      } catch (err) {
        if (err instanceof Error && err.message === "VIEW_ONCE_EXPIRED" && !isDeveloper && !isOut) {
          onOpenViewOnce(msg);
        }
      } finally {
        setOpeningViewOnce(false);
      }
    };

    if (
      isGroupChat &&
      msg.senderType === "system_note" &&
      msg.senderUsername === "@system" &&
      msg.type === "text" &&
      !plain.replyTo &&
      !msg.deletedForEveryone &&
      !isDeveloper
    ) {
      return (
        <>
          {showDateDivider && (
            <div className="my-2 self-center rounded-lg bg-[var(--bg-panel)] px-3 py-1 text-[11px] font-semibold text-[var(--text-secondary)] shadow-xs">
              {dateLbl}
            </div>
          )}
          <div
            id={`msg-${msg.id}`}
            className="my-1.5 self-center max-w-[460px] rounded-[9px] bg-[var(--bubble-system)] px-3 py-1.5 text-center text-[11.5px] font-medium text-[var(--bubble-system-text)] shadow-xs"
          >
            <span>{displayText || "Njoftim i grupit"}</span>
            <span className="ml-2 text-[10px] opacity-75 tabular-nums">{msg.time}</span>
          </div>
        </>
      );
    }

    const activePoll = msg.pollData || plain.poll;

    return (
      <>
        {showDateDivider && (
          <div className="my-2 self-center rounded-lg bg-[var(--bg-panel)] px-3 py-1 text-[11px] font-semibold text-[var(--text-secondary)] shadow-xs">
            {dateLbl}
          </div>
        )}

        <div
          id={`msg-${msg.id}`}
          className={`msg-row relative flex flex-col ${isFirst ? "mt-2" : ""} ${
            isMenuOpen || isActionsVisibleOnTap ? "menu-open" : ""
          }`}
        >
          {!msg.deletedForEveryone && (
            <div
              ref={replyIconRef}
              aria-hidden="true"
              style={{
                opacity: 0,
                transform: "scale(0.75)",
                transition: "opacity 120ms ease, transform 120ms ease",
              }}
              className="pointer-events-none absolute top-1/2 left-2 z-20 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-panel)] text-[var(--accent-teal)] shadow-sm border border-[var(--border-color)]"
            >
              <Reply className="h-4 w-4" />
            </div>
          )}

          <div
            ref={bubbleWrapRef}
            className={`flex items-end gap-1.5 ${isOut ? "justify-end" : "justify-start"}`}
          >
            {!msg.deletedForEveryone && (
              <div
                className={`msg-actions hidden md:inline-flex absolute -top-9 z-30 items-center gap-0.5 rounded-full border border-[var(--border-color)] bg-[var(--bg-panel)] px-1.5 py-0.5 shadow-[var(--shadow-soft)] ${
                  isOut ? "order-first right-1" : "order-last left-1"
                }`}
                onClick={(e) => e.stopPropagation()}
              >
                {QUICK_EMOJIS.slice(0, 8).map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => onReact(msg.id, em)}
                    className={`rounded-full px-1 py-0.5 text-xs transition-transform hover:scale-110 cursor-pointer ${
                      reactionSummary[em]?.reactedByMe
                        ? "bg-[var(--accent-teal)]/20"
                        : "hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    {em}
                  </button>
                ))}
                <button
                  type="button"
                  title="Përgjigju"
                  onClick={() => onReply(msg, isOut)}
                  className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Reply className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Veprime"
                  onClick={() => onToggleMenu(msg.id)}
                  className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div
              onPointerDown={(e) => {
                if (msg.deletedForEveryone || isEditing) return;
                if (e.pointerType === "mouse" && e.button !== 0) return;
                didLongPressRef.current = false;
                swipeStateRef.current = {
                  active: false,
                  triggered: false,
                  didMove: false,
                  offset: 0,
                };
                holdOriginRef.current = { x: e.clientX, y: e.clientY };
                const ptrType = e.pointerType;
                clearHoldTimer();
                holdTimerRef.current = setTimeout(() => {
                  didLongPressRef.current = true;
                  onLongPressBubble(msg.id, ptrType);
                }, 360);
              }}
              onPointerMove={(e) => {
                if (!holdOriginRef.current || isEditing) return;
                const rawDx = e.clientX - holdOriginRef.current.x;
                const absDx = Math.abs(rawDx);
                const absDy = Math.abs(e.clientY - holdOriginRef.current.y);
                if (absDx > 10 || absDy > 10) {
                  if (holdTimerRef.current) {
                    clearTimeout(holdTimerRef.current);
                    holdTimerRef.current = null;
                  }
                }
                if (!msg.deletedForEveryone && rawDx > 12 && rawDx > absDy * 1.4) {
                  swipeStateRef.current.active = true;
                  swipeStateRef.current.didMove = true;
                  const offset = Math.min(72, rawDx * 0.72);
                  swipeStateRef.current.offset = offset;
                  if (bubbleWrapRef.current) {
                    bubbleWrapRef.current.style.transition = "none";
                    bubbleWrapRef.current.style.transform = `translate3d(${offset}px, 0, 0)`;
                  }
                  if (replyIconRef.current) {
                    const ratio = Math.min(1, offset / 44);
                    replyIconRef.current.style.opacity = String(ratio);
                    replyIconRef.current.style.transform = `scale(${0.75 + ratio * 0.3})`;
                  }
                  if (offset >= 44 && !swipeStateRef.current.triggered) {
                    swipeStateRef.current.triggered = true;
                    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
                      navigator.vibrate(12);
                    }
                  }
                }
              }}
              onPointerUp={() => {
                const shouldReply = swipeStateRef.current.triggered;
                const didSwipe = swipeStateRef.current.didMove;
                clearHoldTimer();
                resetSwipeVisual();
                if (shouldReply) {
                  onReply(msg, isOut);
                  didLongPressRef.current = true;
                } else if (didSwipe) {
                  didLongPressRef.current = true;
                }
              }}
              onPointerCancel={() => {
                clearHoldTimer();
                resetSwipeVisual();
              }}
              onContextMenu={(e) => {
                if (msg.deletedForEveryone) return;
                e.preventDefault();
                e.stopPropagation();
                clearHoldTimer();
                resetSwipeVisual();
                onLongPressBubble(msg.id, "touch");
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (didLongPressRef.current) {
                  didLongPressRef.current = false;
                  return;
                }
                onTapDismissBubble();
              }}
              style={{ WebkitTouchCallout: "none", touchAction: "pan-y" }}
              className={`wa-bubble group select-none ${
                isOut ? "wa-bubble-out" : "wa-bubble-in"
              } ${isFirst ? "has-tail" : ""} ${
                isSearchMatchActive ? "ring-2 ring-[var(--accent-teal)]" : ""
              }`}
            >
              {!msg.deletedForEveryone && !isEditing && (
                <button
                  type="button"
                  aria-label="Menyja e mesazhit"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleMenu(msg.id);
                  }}
                  className="hidden md:flex absolute top-1 right-1 z-10 h-5 w-5 items-center justify-center rounded-full bg-[var(--bg-panel)]/80 text-[var(--text-secondary)] opacity-0 transition-opacity group-hover:opacity-100 cursor-pointer"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              )}

              {!isOut &&
                isFirst &&
                (isDeveloper || isSystemChat || isGroupChat || msg.senderType === "system_note") && (
                  <div className="mb-0.5 text-[11.5px] font-bold text-[var(--accent-teal)]">
                    {msg.senderType === "system_note"
                      ? "Njoftim Sistemi"
                      : `${msg.senderName} (${msg.senderUsername})`}
                  </div>
                )}

              {plain.forwardedFrom && !msg.deletedForEveryone && (
                <div className="mb-1 flex items-center gap-1 text-[10.5px] italic text-[var(--text-muted)]">
                  <Share2 className="h-3 w-3 shrink-0" />
                  <span>Përcjellë nga {plain.forwardedFrom}</span>
                </div>
              )}

              {isPinned && !msg.deletedForEveryone && (
                <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-[var(--accent-teal)]">
                  <Pin className="h-3 w-3 shrink-0" /> E fiksuar
                </div>
              )}

              {isDeveloper && isExpiredForUsers && (
                <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 font-mono-tabular">
                  <Clock className="h-3 w-3" /> Skaduar për përdoruesit (Ruajtur për DEV)
                </div>
              )}

              {isDeveloper && msg.deletedForEveryone && (
                <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-red-500 font-mono-tabular">
                  <Trash2 className="h-3 w-3" /> Fshirë nga përdoruesi (Ruajtur për DEV)
                </div>
              )}

              {msg.isInternalDevNote && isDeveloper && (
                <div className="mb-1 flex items-center gap-1 text-[10.5px] font-bold text-amber-600 dark:text-amber-400 font-mono-tabular">
                  <EyeOff className="h-3 w-3" /> Shënim i Brendshëm (Vetëm DEV)
                </div>
              )}

              {msg.senderType === "system_note" && isOut && isDeveloper && (
                <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 font-mono-tabular">
                  <ShieldAlert className="h-3 w-3" /> Dërguar si Njoftim Sistemi (DEV i fshehur)
                </div>
              )}

              {plain.replyTo && (!msg.deletedForEveryone || isDeveloper) && (
                <div
                  className="mb-1.5 rounded-[7px] bg-black/5 dark:bg-white/10 px-2 py-1 text-[11.5px]"
                  style={{ borderLeft: "3px solid var(--accent-teal)" }}
                >
                  <div className="font-bold text-[var(--accent-teal)]">{plain.replyTo.author}</div>
                  <div className="truncate text-[var(--text-secondary)]">{plain.replyTo.text}</div>
                </div>
              )}

              {msg.deletedForEveryone && !showContentEvenIfDeletedForUsers ? (
                <span className="text-[12.5px] italic text-[var(--text-muted)]">
                  🚫 Ky mesazh u fshi
                </span>
              ) : isEditing ? (
                <div className="min-w-[220px] space-y-1.5" onClick={(e) => e.stopPropagation()}>
                  <textarea
                    rows={2}
                    autoFocus
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    className="w-full rounded-lg border border-[var(--accent-teal)] bg-[var(--bg-input)] px-2.5 py-1.5 text-sm text-[var(--text-primary)] outline-none"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="rounded-lg border border-[var(--border-color)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
                    >
                      Anulo
                    </button>
                    <button
                      type="button"
                      disabled={savingEdit || !editDraft.trim()}
                      onClick={async () => {
                        if (!editDraft.trim()) return;
                        setSavingEdit(true);
                        try {
                          await onEditMessage(msg, editDraft.trim());
                          setIsEditing(false);
                        } finally {
                          setSavingEdit(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-green)] px-2.5 py-1 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="h-3 w-3" /> Ruaj
                    </button>
                  </div>
                </div>
              ) : msg.type === "poll" && activePoll ? (
                <PollMessageCard
                  poll={activePoll}
                  myUsername={myUsername}
                  isDeveloper={isDeveloper}
                  onVote={(pollId, optionId) => onVotePoll(msg.id, pollId, optionId)}
                />
              ) : msg.type === "location" && plain.location ? (
                <LocationMessageCard
                  location={plain.location}
                  isMine={isOut}
                  onStopLive={
                    onStopLiveLocation ? () => onStopLiveLocation(msg) : undefined
                  }
                />
              ) : msg.type === "sticker" && plain.sticker ? (
                <div className="flex flex-col items-center py-1">
                  {plain.sticker.dataUrl ? (
                    <img
                      src={plain.sticker.dataUrl}
                      alt={plain.sticker.label}
                      loading="lazy"
                      decoding="async"
                      className="h-28 w-28 object-contain"
                    />
                  ) : (
                    <span className="text-6xl leading-none select-none">
                      {plain.sticker.emoji || "✨"}
                    </span>
                  )}
                  <span className="mt-1 text-[10px] font-semibold text-[var(--text-muted)]">
                    {plain.sticker.label}
                  </span>
                </div>
              ) : sv && svBadge ? (
                <div className="w-[min(290px,72vw)] space-y-2">
                  <div className="overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-panel)]">
                    {showSocialEmbed && sv.embedUrl ? (
                      <iframe
                        src={sv.embedUrl}
                        title={sv.title || "Social Video"}
                        className="h-[310px] w-full border-0 bg-black"
                        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                        sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
                      />
                    ) : (
                      sv.thumbnailUrl && (
                        <img
                          src={sv.thumbnailUrl}
                          alt={sv.title || "Video"}
                          loading="lazy"
                          className="max-h-44 w-full object-cover"
                        />
                      )
                    )}
                    <div className="p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="rounded px-2 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: svBadge.bg, color: svBadge.text }}
                        >
                          {svBadge.label}
                        </span>
                        {sv.author && (
                          <span className="truncate text-[10.5px] font-semibold text-[var(--text-muted)]">
                            @{sv.author.replace(/^@/, "")}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold leading-snug line-clamp-2">
                        {plain.clipTitle || sv.title || sv.originalUrl}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {sv.embedUrl && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setShowSocialEmbed((s) => !s);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-teal)] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                          >
                            <Film className="h-3 w-3" />
                            {showSocialEmbed ? "Mbyll videon" : "Shiko videon"}
                          </button>
                        )}
                        <a
                          href={sv.resolvedUrl || sv.originalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)]"
                        >
                          <ExternalLink className="h-3 w-3" /> Hap në {svBadge.label}
                        </a>
                      </div>
                    </div>
                  </div>
                  {plain.caption && (
                    <div className="text-[13.5px]">{renderTextWithMentions(plain.caption)}</div>
                  )}
                </div>
              ) : isViewOnce && (msg.type === "photo" || msg.type === "video" || msg.type === "voice") ? (
                (() => {
                  const mediaWord =
                    msg.type === "video" ? "Video" : msg.type === "voice" ? "Audio" : "Foto";
                  const canOpenViewOnce = isDeveloper || (!isOut && !wasOpenedByMe);

                  if (!isDeveloper && !isOut && wasOpenedByMe) {
                    return (
                      <div className="flex min-w-[190px] items-center gap-2.5 py-1 text-[var(--text-muted)]">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-dashed border-[var(--border-color)]">
                          <Eye className="h-4 w-4 opacity-70" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold italic">U hap</div>
                          <div className="text-[11px] opacity-80">
                            {mediaWord} u mbyll pas shikimit
                          </div>
                        </div>
                      </div>
                    );
                  }

                  if (!isDeveloper && isOut) {
                    return (
                      <div className="flex min-w-[195px] items-center gap-2.5 py-1">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
                            wasOpenedByRecipient
                              ? "border-[var(--border-color)] bg-black/5 dark:bg-white/10 text-[var(--text-muted)]"
                              : "border-[var(--accent-teal)]/50 bg-[var(--accent-teal)]/15 text-[var(--accent-teal)]"
                          }`}
                        >
                          {wasOpenedByRecipient ? (
                            <Eye className="h-4 w-4" />
                          ) : (
                            <span className="text-xs font-extrabold">1</span>
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[13px] font-bold text-[var(--text-primary)]">
                            {wasOpenedByRecipient ? "U hap" : `${mediaWord} · 1x`}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {wasOpenedByRecipient
                              ? `${openedByEntries.filter((u) => u !== msg.senderUsername).join(", ")}`
                              : "Shiko vetëm një herë"}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <button
                      type="button"
                      disabled={!canOpenViewOnce || openingViewOnce}
                      onClick={(e) => void handleTriggerViewOnceOpen(e)}
                      className="flex min-h-[42px] min-w-[205px] items-center gap-2.5 rounded-xl bg-black/5 dark:bg-white/8 px-2.5 py-1.5 text-left transition-colors hover:bg-black/10 dark:hover:bg-white/12 cursor-pointer"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-[var(--accent-teal)] text-xs font-extrabold text-[var(--accent-teal)]">
                        1
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-bold text-[var(--text-primary)]">
                          {openingViewOnce
                            ? "Duke dekriptuar..."
                            : isDeveloper
                            ? `${mediaWord} (1x · Pamje DEV)`
                            : `${mediaWord} · Shiko një herë`}
                        </div>
                        <div className="text-[11px] text-[var(--accent-teal)]">
                          {isDeveloper
                            ? wasOpenedByRecipient
                              ? "E hapur nga marrësi · E padukshme për DEV"
                              : "Hap pa lënë gjurmë"
                            : "Prek për ta hapur (mbyllet pas 1 hapjeje)"}
                        </div>
                      </div>
                    </button>
                  );
                })()
              ) : msg.type === "photo" ? (
                <div>
                  {plain.clipTitle && (
                    <div className="mb-1 text-xs font-bold text-[var(--accent-teal)]">
                      {renderHighlightedSlice(plain.clipTitle, "ptitle")}
                    </div>
                  )}
                  {mediaUrl ? (
                    <div className="relative">
                      <img
                        src={mediaUrl}
                        alt={plain.fileName || (isGifMedia ? "GIF" : "Foto")}
                        loading="lazy"
                        decoding="async"
                        draggable={isDeveloper}
                        onContextMenu={(e) => {
                          if (!isDeveloper) e.preventDefault();
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenMedia({
                            kind: "photo",
                            url: mediaUrl,
                            title: plain.clipTitle || plain.fileName || (isGifMedia ? "GIF" : "Foto"),
                            caption: plain.caption,
                            senderName: msg.senderName,
                            time: msg.time,
                            allowUnrestricted: isDeveloper,
                          });
                        }}
                        className={`block w-full cursor-pointer rounded-lg ${aspectClass}`}
                      />
                      {isGifMedia && (
                        <span className="pointer-events-none absolute top-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white">
                          GIF
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="flex h-36 w-52 items-center justify-center rounded-lg bg-black/10 text-xs text-[var(--text-muted)]">
                      {mediaLoading ? "Duke dekriptuar..." : "Media e enkriptuar"}
                    </div>
                  )}
                  {plain.caption && (
                    <div className="mt-1.5 text-[13.5px]">{renderTextWithMentions(plain.caption)}</div>
                  )}
                </div>
              ) : msg.type === "video" ? (
                <div className="max-w-[280px]">
                  {plain.clipTitle && (
                    <div className="mb-1 text-xs font-bold text-[var(--accent-teal)]">
                      {renderHighlightedSlice(plain.clipTitle, "vtitle")}
                    </div>
                  )}
                  {mediaUrl ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenMedia({
                          kind: "video",
                          url: mediaUrl,
                          title: plain.clipTitle || plain.fileName || "Video",
                          caption: plain.caption,
                          senderName: msg.senderName,
                          time: msg.time,
                          allowUnrestricted: isDeveloper,
                        });
                      }}
                      className="group/vid relative block w-full overflow-hidden rounded-lg bg-black text-left cursor-pointer"
                    >
                      <video
                        src={mediaUrl}
                        muted
                        playsInline
                        preload="metadata"
                        disablePictureInPicture={!isDeveloper}
                        onContextMenu={(e) => {
                          if (!isDeveloper) e.preventDefault();
                        }}
                        className={`block w-full bg-black pointer-events-none ${aspectClass}`}
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors group-hover/vid:bg-black/35">
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/70 text-white shadow-lg ring-1 ring-white/25 transition-transform group-hover/vid:scale-105">
                          <Play className="h-5 w-5 ml-0.5" />
                        </span>
                      </span>
                      {plain.duration && (
                        <span className="absolute right-2 bottom-2 rounded bg-black/70 px-1.5 py-0.5 text-[10.5px] font-semibold text-white tabular-nums">
                          {plain.duration}
                        </span>
                      )}
                    </button>
                  ) : (
                    <div className="flex h-36 w-56 items-center justify-center rounded-lg bg-black/15 text-xs text-[var(--text-muted)]">
                      {mediaLoading ? "Duke dekriptuar videon..." : "Video e enkriptuar"}
                    </div>
                  )}
                  {plain.caption && (
                    <div className="mt-1.5 text-[13.5px]">{renderTextWithMentions(plain.caption)}</div>
                  )}
                </div>
              ) : msg.type === "voice" ? (
                <div className="min-w-[205px] space-y-1.5 py-0.5 pr-1">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleVoice(msg, mediaUrl);
                      }}
                      aria-label={isPlayingThisVoice ? "Ndalo mesazhin zanor" : "Dëgjo mesazhin zanor"}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-teal)] text-white cursor-pointer"
                    >
                      {isPlayingThisVoice ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4 ml-0.5" />
                      )}
                    </button>
                    <div className="flex-1 space-y-1">
                      <div className="flex h-5 items-center gap-[2.5px]" aria-hidden="true">
                        {VOICE_WAVEFORM_HEIGHTS.map((h, i) => (
                          <span
                            key={i}
                            className={`w-[3px] rounded-full transition-colors ${
                              isPlayingThisVoice
                                ? "bg-[var(--accent-green)]"
                                : "bg-slate-400/55 dark:bg-slate-500/70"
                            }`}
                            style={{ height: `${h}px` }}
                          />
                        ))}
                      </div>
                      <div className="text-[10.5px] text-[var(--text-muted)] tabular-nums">
                        {plain.duration || "0:03"}
                      </div>
                    </div>
                  </div>
                  {plain.transcript && (
                    <div className="rounded-lg bg-black/5 dark:bg-white/8 px-2.5 py-1 text-[11.5px] italic text-[var(--text-secondary)]">
                      &ldquo;{renderHighlightedSlice(plain.transcript, "tr")}&rdquo;
                    </div>
                  )}
                </div>
              ) : msg.type === "doc" ? (
                <div className="flex items-center gap-2.5 px-0.5 py-1">
                  <FileText className="h-6 w-6 shrink-0 text-[var(--accent-teal)]" />
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-bold">
                      {plain.fileName || "Specifikimet_WhatsApp_E2EE.pdf"}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">PDF · 1.2 MB</div>
                  </div>
                </div>
              ) : msg.type === "call" ? (
                <div className="flex items-center gap-2.5 px-0.5 py-0.5">
                  {plain.callType === "video" ? (
                    <Video className="h-5 w-5 text-[var(--accent-teal)]" />
                  ) : (
                    <Phone className="h-5 w-5 text-[var(--accent-teal)]" />
                  )}
                  <div>
                    <div className="text-[13px] font-bold">{displayText}</div>
                    <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      {plain.duration || "E përfunduar"}
                    </div>
                  </div>
                </div>
              ) : (
                <span className="whitespace-pre-wrap text-[14px] leading-[19px]">
                  {displayText ? renderTextWithMentions(displayText) : "🔒 Mesazh i enkriptuar"}
                </span>
              )}

              {/* Inline Translation Output */}
              {translationState.open && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="mt-2 rounded-lg border border-[var(--border-color)] bg-black/5 dark:bg-white/8 p-2 text-xs"
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-[var(--accent-teal)]">
                      <Languages className="h-3.5 w-3.5" />
                      <select
                        value={translationState.targetLang}
                        onChange={(e) =>
                          void runTranslation(e.target.value as TargetTranslationLang)
                        }
                        className="rounded bg-transparent text-[11px] font-bold outline-none cursor-pointer"
                      >
                        {TRANSLATION_LANGUAGES.map((l) => (
                          <option key={l.code} value={l.code}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setTranslationState((s) => ({ ...s, open: false }))
                      }
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="text-[12.5px] text-[var(--text-primary)]">
                    {translationState.loading ? "Duke përkthyer..." : translationState.text}
                  </div>
                </div>
              )}

              <span className="float-right mt-1 ml-2.5 inline-flex items-center gap-1 text-[10.5px] text-[var(--text-muted)] select-none tabular-nums">
                {isStarredByMe && (
                  <span title="Shënuar si i preferuar">
                    <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                  </span>
                )}
                {msg.editedAt && (
                  <span className="text-[9.5px] italic opacity-80">e redaktuar</span>
                )}
                {msg.silent && (
                  <span title="Mesazh i heshtur (pa tingull)">
                    <BellOff className="h-2.5 w-2.5" />
                  </span>
                )}
                {isGroupChat &&
                  !msg.deletedForEveryone &&
                  !msg.isInternalDevNote &&
                  groupSeenCount > 0 &&
                  onOpenSeenBy && (
                    <button
                      type="button"
                      title="Shiko kush e pa"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenSeenBy(msg);
                      }}
                      className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-bold text-[var(--accent-teal)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Eye className="h-2.5 w-2.5" />
                      <span>{groupSeenCount}</span>
                    </button>
                  )}
                <span>{msg.time}</span>
                {isOut && !msg.deletedForEveryone && !msg.isInternalDevNote && (
                  <>
                    {msg.status === "pending" && <span title="Në pritje">◷</span>}
                    {msg.status === "sent" && <span title="Dërguar">✓</span>}
                    {msg.status === "delivered" && <span title="Dorëzuar">✓✓</span>}
                    {msg.status === "read" && (
                      <span title="Lexuar" className="font-bold text-[var(--tick-read)]">
                        ✓✓
                      </span>
                    )}
                  </>
                )}
              </span>
            </div>
          </div>

          {!msg.deletedForEveryone && reactionEntries.length > 0 && (
            <div
              className={`z-10 -mt-1.5 flex flex-wrap gap-1 ${
                isOut ? "justify-end pr-2" : "justify-start pl-2"
              }`}
            >
              {reactionEntries.map(([emoji, info]) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onReact(msg.id, emoji)}
                  className={`rounded-full border px-1.5 py-0.5 text-[11px] shadow-xs cursor-pointer ${
                    info.reactedByMe
                      ? "border-[var(--accent-teal)] bg-[var(--accent-teal)]/15 text-[var(--accent-teal)] font-bold"
                      : "border-[var(--border-color)] bg-[var(--bg-panel)] text-[var(--text-primary)]"
                  }`}
                >
                  {emoji}
                  {info.count > 1 ? ` ${info.count}` : ""}
                </button>
              ))}
            </div>
          )}

          {isMenuOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`hidden md:block absolute top-full z-30 mt-1 min-w-[200px] rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-panel)] py-1 shadow-[var(--shadow-soft)] ${
                isOut ? "right-1" : "left-1"
              }`}
            >
              {!msg.deletedForEveryone && (
                <>
                  <button
                    type="button"
                    onClick={() => onReply(msg, isOut)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Reply className="h-3.5 w-3.5" /> Përgjigju
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        onToggleMenu(msg.id);
                        setEditDraft(displayText);
                        setIsEditing(true);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Redakto mesazhin
                    </button>
                  )}
                  {(displayText || plain.caption || plain.transcript) && (
                    <button
                      type="button"
                      onClick={() => {
                        onToggleMenu(msg.id);
                        void runTranslation(translationState.targetLang);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Languages className="h-3.5 w-3.5" /> Përkthe automatikisht
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onToggleMenu(msg.id);
                      onToggleStar(msg.id);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${
                        isStarredByMe ? "fill-amber-400 text-amber-400" : ""
                      }`}
                    />{" "}
                    {isStarredByMe ? "Hiq nga të preferuarat" : "Shëno si të preferuar"}
                  </button>
                  {isGroupChat && !msg.isInternalDevNote && onOpenSeenBy && (
                    <button
                      type="button"
                      onClick={() => {
                        onToggleMenu(msg.id);
                        onOpenSeenBy(msg);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5 text-[var(--accent-teal)]" /> Kush e pa ({groupSeenCount})
                    </button>
                  )}
                  {(!isViewOnce || isDeveloper) && (
                    <button
                      type="button"
                      onClick={() => onForward(msg)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" /> Përcill (Forward)
                    </button>
                  )}
                  {canPin && (
                    <button
                      type="button"
                      onClick={() => onPin(msg.id, isPinned)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Pin className="h-3.5 w-3.5" />{" "}
                      {isPinned ? "Hiq fiksimin" : "Fikso mesazhin"}
                    </button>
                  )}
                  {(!isViewOnce || isDeveloper) && (
                    <button
                      type="button"
                      onClick={() => onCopy(msg)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" /> Kopjo
                    </button>
                  )}
                  {!isOut && !isDeveloper && (
                    <button
                      type="button"
                      onClick={() => {
                        onToggleMenu(msg.id);
                        onReportMessage(msg);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-amber-600 dark:text-amber-400 hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Flag className="h-3.5 w-3.5" /> Raporto mesazhin
                    </button>
                  )}
                  {(isOut || isDeveloper || canDeleteOthers) && (
                    <button
                      type="button"
                      onClick={() => onDelete(msg.id, "everyone")}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-red-600 hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Fshi për të gjithë
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => onDelete(msg.id, "me")}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12.5px] text-red-600 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" /> Fshi për mua
              </button>
            </div>
          )}
        </div>
      </>
    );
  }
);
MessageBubbleRow.displayName = "MessageBubbleRow";
