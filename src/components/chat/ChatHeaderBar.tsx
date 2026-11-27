import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  CalendarClock,
  ChevronRight,
  Clock,
  MoreVertical,
  Phone,
  Pin,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";
import { UserAvatar } from "../UserAvatar.tsx";
import { getDisappearLabel } from "../../utils/chatHelpers.ts";
import type { ChatMessage, ChatRoom, DirectoryUser, UserSession } from "../../types.ts";

interface ChatHeaderBarProps {
  session: UserSession;
  chat: ChatRoom;
  rootGroupChat: ChatRoom | null;
  peerUser?: DirectoryUser;
  isPeerOnline: boolean;
  isPendingGroupInvite: boolean;
  headerTitle: string;
  headerStatusText: string;
  inChatSearchOpen: boolean;
  verifyCode: { code: string; shortHex: string };
  pinnedMessages: ChatMessage[];
  canPin: boolean;
  canAddMembers?: boolean;
  getMessagePreview: (msg?: ChatMessage) => string;
  onBackMobile: () => void;
  onToggleSearch: () => void;
  onStartCall: (callType: "audio" | "video") => void;
  onOpenScheduleCall?: () => void;
  onOpenChatInfo: () => void;
  onOpenAddMembers?: () => void;
  onUnpinMessage: (msgId: string) => void;
  onJumpToMessage: (msgId: string) => void;
}

export const ChatHeaderBar: React.FC<ChatHeaderBarProps> = ({
  session,
  chat,
  rootGroupChat,
  peerUser,
  isPeerOnline,
  isPendingGroupInvite,
  headerTitle,
  headerStatusText,
  inChatSearchOpen,
  verifyCode,
  pinnedMessages,
  canPin,
  canAddMembers = false,
  getMessagePreview,
  onBackMobile,
  onToggleSearch,
  onStartCall,
  onOpenScheduleCall,
  onOpenChatInfo,
  onOpenAddMembers,
  onUnpinMessage,
  onJumpToMessage,
}) => {
  const [showE2eePopover, setShowE2eePopover] = useState(false);
  const [pinIndex, setPinIndex] = useState(0);

  useEffect(() => {
    if (!showE2eePopover) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowE2eePopover(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showE2eePopover]);

  const effectiveTarget = rootGroupChat || chat;
  const activePin =
    pinnedMessages.length > 0 ? pinnedMessages[pinIndex % pinnedMessages.length] : null;
  const disappearText =
    chat.disappearMode && chat.disappearMode !== "never"
      ? getDisappearLabel(chat.disappearMode)
      : null;

  return (
    <>
      <div className="relative flex min-h-[60px] items-center justify-between gap-1.5 sm:gap-2 border-b border-[var(--border-color)] bg-[var(--bg-header)] px-2 sm:px-3.5 pt-[env(safe-area-inset-top)]">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            onClick={onBackMobile}
            title="Kthehu"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-slate-400/15 md:hidden cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          {chat.isGroup && !effectiveTarget.avatarUrl ? (
            <button
              type="button"
              onClick={onOpenChatInfo}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-bold text-white cursor-pointer"
              style={{ backgroundColor: effectiveTarget.color || "#008069" }}
              title="Detajet e grupit"
            >
              <Users className="h-4 w-4" />
            </button>
          ) : (
            <UserAvatar
              name={headerTitle}
              initials={effectiveTarget.initials || "U"}
              color={effectiveTarget.color || "#008069"}
              avatarUrl={effectiveTarget.avatarUrl || peerUser?.avatarUrl}
              size="sm"
              online={!session.isDeveloper && !chat.isGroup && isPeerOnline}
            />
          )}

          <button
            type="button"
            onClick={onOpenChatInfo}
            className="min-w-0 flex-1 text-left cursor-pointer"
          >
            <div className="flex items-center gap-1">
              <span className="truncate text-[14.5px] sm:text-[15px] font-bold text-[var(--text-primary)]">
                {headerTitle}
              </span>
              <ShieldCheck
                aria-label="Enkriptuar E2EE"
                className="h-3.5 w-3.5 shrink-0 text-[var(--accent-teal)] sm:hidden"
              />
              {disappearText && (
                <span
                  title={`Mesazhet fshihen pas: ${disappearText}`}
                  className="hidden sm:inline-flex shrink-0 items-center gap-0.5 text-[10px] font-bold text-[var(--accent-teal)]"
                >
                  <Clock className="h-2.5 w-2.5" /> {disappearText}
                </span>
              )}
              {session.isDeveloper && (
                <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 font-mono-tabular">
                  · STEALTH
                </span>
              )}
            </div>
            <div className="truncate text-[11.5px] sm:text-xs font-medium text-[var(--accent-teal)]">
              {headerStatusText}
            </div>
          </button>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          {chat.isGroup && !isPendingGroupInvite && canAddMembers && onOpenAddMembers && (
            <button
              type="button"
              title="Shto anëtar të ri në grup"
              onClick={onOpenAddMembers}
              className="flex h-10 w-10 sm:w-auto sm:px-2.5 items-center justify-center gap-1.5 rounded-full sm:rounded-lg bg-[var(--accent-green)]/12 text-[var(--accent-teal)] hover:bg-[var(--accent-green)]/20 cursor-pointer"
            >
              <UserPlus className="h-[18px] w-[18px] shrink-0" />
              <span className="hidden lg:inline text-xs font-bold whitespace-nowrap">
                Shto anëtar
              </span>
            </button>
          )}

          <button
            type="button"
            title="Kërko në bisedë"
            onClick={onToggleSearch}
            className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors cursor-pointer ${
              inChatSearchOpen
                ? "bg-[var(--accent-teal)]/15 text-[var(--accent-teal)]"
                : "text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)]"
            }`}
          >
            <Search className="h-[18px] w-[18px]" />
          </button>

          <button
            type="button"
            title="Verifikimi i sigurisë E2EE"
            onClick={() => setShowE2eePopover((s) => !s)}
            className="hidden sm:inline-flex h-9 items-center gap-1 rounded-lg border border-emerald-600/25 bg-emerald-600/10 px-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 font-mono-tabular hover:bg-emerald-600/15 cursor-pointer"
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>{verifyCode.shortHex}</span>
          </button>

          {!session.isDeveloper &&
            !isPendingGroupInvite &&
            (chat.isGroup || !chat.requestStatus || chat.requestStatus === "accepted") && (
              <>
                <button
                  type="button"
                  title={chat.isGroup ? "Video Call në Grup" : "Video Call"}
                  onClick={() => onStartCall("video")}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Video className="h-[19px] w-[19px]" />
                </button>
                <button
                  type="button"
                  title={chat.isGroup ? "Voice Call në Grup" : "Voice Call"}
                  onClick={() => onStartCall("audio")}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Phone className="h-[18px] w-[18px]" />
                </button>
                {onOpenScheduleCall && (
                  <button
                    type="button"
                    title="Planifiko thirrje me link"
                    onClick={onOpenScheduleCall}
                    className="hidden sm:flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <CalendarClock className="h-[18px] w-[18px]" />
                  </button>
                )}
              </>
            )}

          <button
            type="button"
            title="Detaje, Media & Anëtarë"
            onClick={onOpenChatInfo}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)] cursor-pointer"
          >
            <MoreVertical className="h-[19px] w-[19px]" />
          </button>
        </div>

        {showE2eePopover && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setShowE2eePopover(false)}
            />
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute top-[60px] right-3 z-40 w-[280px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-3.5 shadow-[var(--shadow-soft)] text-xs"
            >
              <div className="mb-1.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-bold text-[var(--accent-teal)]">
                  <ShieldCheck className="h-4 w-4" /> Bisedë e Verifikuar E2EE
                </span>
                <button
                  type="button"
                  onClick={() => setShowE2eePopover(false)}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="my-2 rounded-lg bg-[var(--bg-input-muted)] px-3 py-2 text-center text-sm font-extrabold tracking-wider text-[var(--text-primary)] font-mono-tabular">
                {verifyCode.code}
              </div>
              <p className="text-[11px] leading-snug text-[var(--text-secondary)]">
                Ky kod vërteton që biseda është e mbrojtur me ECDH P-256 + AES-256-GCM.
              </p>
              <button
                type="button"
                onClick={() => {
                  setShowE2eePopover(false);
                  onOpenChatInfo();
                }}
                className="mt-2.5 w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-input-muted)] py-1.5 text-[11px] font-bold text-[var(--accent-teal)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Shiko numrin e plotë (60 shifra)
              </button>
            </div>
          </>
        )}
      </div>

      {/* Multi-Pinned Messages Banner (up to 5 pinned items per chat) */}
      {activePin && (
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-color)] bg-[var(--bg-panel)] px-3.5 py-2 text-xs">
          <button
            type="button"
            onClick={() => {
              onJumpToMessage(activePin.id);
              if (pinnedMessages.length > 1) {
                setPinIndex((i) => (i + 1) % pinnedMessages.length);
              }
            }}
            className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
          >
            <Pin className="h-3.5 w-3.5 shrink-0 text-[var(--accent-teal)]" />
            <span className="truncate font-semibold text-[var(--text-primary)]">
              <strong className="text-[var(--accent-teal)]">
                E fiksuar
                {pinnedMessages.length > 1
                  ? ` (${(pinIndex % pinnedMessages.length) + 1}/${pinnedMessages.length})`
                  : ""}
                :
              </strong>{" "}
              {getMessagePreview(activePin)}
            </span>
          </button>

          <div className="flex shrink-0 items-center gap-1">
            {pinnedMessages.length > 1 && (
              <button
                type="button"
                title="Shiko mesazhin tjetër të fiksuar"
                onClick={() => {
                  const nextIdx = (pinIndex + 1) % pinnedMessages.length;
                  setPinIndex(nextIdx);
                  onJumpToMessage(pinnedMessages[nextIdx].id);
                }}
                className="flex h-6 w-6 items-center justify-center rounded text-[var(--accent-teal)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
            {canPin && (
              <button
                type="button"
                title="Hiq këtë fiksim"
                onClick={() => onUnpinMessage(activePin.id)}
                className="flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
};
