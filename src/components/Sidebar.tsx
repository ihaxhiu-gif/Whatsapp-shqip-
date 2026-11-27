import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  Clock,
  EyeOff,
  Folder,
  Lock,
  Moon,
  QrCode,
  Search,
  Settings,
  Shield,
  Star,
  Sun,
  Unlock,
  Users,
  X,
} from "lucide-react";
import { PWAInstallButton } from "./PWAInstallModal.tsx";
import { UserAvatar } from "./UserAvatar.tsx";
import { getDisappearLabel, matchesSmartSearch } from "../utils/chatHelpers.ts";
import type {
  ChatFolderId,
  ChatMessage,
  ChatRoom,
  DirectoryUser,
  UserSession,
} from "../types.ts";

export type SidebarFilterId = ChatFolderId | "system";

const FOLDER_OPTIONS: Array<{
  id: "familje" | "pune" | "miq" | "rendesishme";
  label: string;
}> = [
  { id: "familje", label: "Familje" },
  { id: "pune", label: "Punë" },
  { id: "miq", label: "Miq" },
  { id: "rendesishme", label: "Të rëndësishme" },
];

const FOLDER_LABELS: Record<string, string> = {
  familje: "Familje",
  pune: "Punë",
  miq: "Miq",
  rendesishme: "E rëndësishme",
};

interface SidebarChatRowProps {
  chat: ChatRoom;
  latestThread: ChatRoom;
  unread: number;
  isSelected: boolean;
  isOnline: boolean;
  isVaultItem: boolean;
  hasStarred: boolean;
  assignedFolder?: string;
  draftText?: string;
  peerAvatarUrl?: string | null;
  sessionUsername: string;
  isDeveloper: boolean;
  onSelectChat: (chatId: string) => void;
  onAssignFolder?: (
    chatId: string,
    folder: "" | "familje" | "pune" | "miq" | "rendesishme"
  ) => void;
  getMessagePreview: (msg?: ChatMessage) => string;
}

const SidebarChatRow = memo<SidebarChatRowProps>(
  ({
    chat,
    latestThread,
    unread,
    isSelected,
    isOnline,
    isVaultItem,
    hasStarred,
    assignedFolder,
    draftText,
    peerAvatarUrl,
    sessionUsername,
    isDeveloper,
    onSelectChat,
    onAssignFolder,
    getMessagePreview,
  }) => {
    const [folderMenuOpen, setFolderMenuOpen] = useState(false);

    useEffect(() => {
      if (!folderMenuOpen) return;
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") setFolderMenuOpen(false);
      };
      window.addEventListener("keydown", handleKeyDown);
      return () => window.removeEventListener("keydown", handleKeyDown);
    }, [folderMenuOpen]);
    const nowTs = Date.now();
    const visibleMsgs = latestThread.messages.filter(
      (m) =>
        (isDeveloper || !m.deletedForUsers?.[sessionUsername]) &&
        (isDeveloper || !m.isInternalDevNote) &&
        (isDeveloper || !m.expiresAt || nowTs < m.expiresAt)
    );
    const lastMsg = visibleMsgs[visibleMsgs.length - 1];
    const previewBase =
      chat.requestStatus === "pending"
        ? chat.isGroup
          ? "Ftesë e re për grup"
          : chat.requestedTo === sessionUsername
          ? "Kërkesë e re për bisedë"
          : "Kërkesa në pritje..."
        : chat.requestStatus === "declined"
        ? "Kërkesa u refuzua"
        : getMessagePreview(lastMsg);

    const topicTag =
      chat.isGroup && latestThread.parentChatId ? `#${latestThread.name}: ` : "";
    const isMe =
      lastMsg &&
      lastMsg.senderUsername === sessionUsername &&
      !lastMsg.deletedForEveryone &&
      lastMsg.type === "text";
    const prefix = isMe ? "Ti: " : "";
    const effectiveAvatar = chat.avatarUrl ?? peerAvatarUrl ?? null;

    return (
      <div
        onClick={() => onSelectChat(chat.id)}
        className={`group relative flex min-h-[68px] cursor-pointer items-center gap-3 border-b border-[var(--border-color)]/60 px-3.5 py-2.5 transition-colors ${
          isSelected ? "bg-[var(--bg-active)]" : "hover:bg-[var(--bg-hover)]"
        }`}
      >
        <div className="relative shrink-0">
          {chat.isGroup && !effectiveAvatar ? (
            <div
              className="flex h-12 w-12 items-center justify-center rounded-full text-[14px] font-bold text-white"
              style={{ backgroundColor: chat.color || "#008069" }}
            >
              <Users className="h-5 w-5" />
            </div>
          ) : (
            <UserAvatar
              name={chat.name}
              initials={chat.initials || "U"}
              color={chat.color || "#008069"}
              avatarUrl={effectiveAvatar}
              size="lg"
              online={isOnline}
            />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
                {chat.name}
              </span>
              {isVaultItem && (
                <EyeOff
                  aria-label="E fshehur në kasafortë"
                  className="h-3.5 w-3.5 shrink-0 text-amber-500"
                />
              )}
              {hasStarred && (
                <Star
                  aria-label="Ka mesazhe të preferuara"
                  className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400"
                />
              )}
              {chat.disappearMode && chat.disappearMode !== "never" && (
                <span
                  title={`Fshihet pas ${getDisappearLabel(chat.disappearMode)}`}
                  className="inline-flex shrink-0"
                >
                  <Clock
                    aria-label={`Fshihet pas ${getDisappearLabel(chat.disappearMode)}`}
                    className="h-3.5 w-3.5 text-[var(--accent-teal)]"
                  />
                </span>
              )}
              {chat.requestStatus === "pending" && (
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400">
                  · Kërkesë
                </span>
              )}
              {assignedFolder && FOLDER_LABELS[assignedFolder] && (
                <span className="shrink-0 text-[10px] font-semibold text-[var(--accent-teal)]">
                  · {FOLDER_LABELS[assignedFolder]}
                </span>
              )}
              {isDeveloper && (
                <span className="shrink-0 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 font-mono-tabular">
                  · {chat.isGroup ? "GRUP" : "LIVE"}
                </span>
              )}
            </div>
            <span
              className={`shrink-0 text-[11.5px] tabular-nums ${
                unread > 0
                  ? "font-bold text-[var(--accent-green)]"
                  : "text-[var(--text-muted)]"
              }`}
            >
              {latestThread.lastTime || chat.lastTime}
            </span>
          </div>

          <div className="mt-0.5 flex items-center justify-between gap-2">
            {draftText && !isSelected ? (
              <span className="truncate text-[13px] text-[var(--text-secondary)]">
                <span className="font-semibold text-amber-600 dark:text-amber-400">Draft: </span>
                {draftText}
              </span>
            ) : (
              <span className="truncate text-[13px] text-[var(--text-secondary)]">
                {isMe && lastMsg?.status === "read" && (
                  <span className="mr-1 font-bold text-[var(--tick-read)]">✓✓</span>
                )}
                {isMe && lastMsg?.status === "delivered" && (
                  <span className="mr-1 text-[var(--text-muted)]">✓✓</span>
                )}
                {isMe && lastMsg?.status === "sent" && (
                  <span className="mr-1 text-[var(--text-muted)]">✓</span>
                )}
                {topicTag + prefix + previewBase}
              </span>
            )}

            <div className="flex shrink-0 items-center gap-1">
              {!isDeveloper && onAssignFolder && (
                <button
                  type="button"
                  title="Cakto dosjen e bisedës"
                  aria-label="Cakto dosjen e bisedës"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFolderMenuOpen((v) => !v);
                  }}
                  className="flex opacity-70 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-input-muted)] hover:text-[var(--accent-teal)] cursor-pointer transition-opacity"
                >
                  <Folder className="h-3.5 w-3.5" />
                </button>
              )}
              {unread > 0 && (
                <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[var(--accent-green)] px-1.5 text-[11px] font-bold text-white tabular-nums">
                  {unread}
                </span>
              )}
            </div>
          </div>
        </div>

        {folderMenuOpen && onAssignFolder && (
          <>
            <div
              className="fixed inset-0 z-20"
              onClick={(e) => {
                e.stopPropagation();
                setFolderMenuOpen(false);
              }}
            />
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-3 top-12 z-30 w-44 rounded-xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-1.5 shadow-xl text-xs"
            >
              <div className="px-2 py-1 text-[10.5px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Dosja e bisedës
              </div>
              {FOLDER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onAssignFolder(chat.id, assignedFolder === opt.id ? "" : opt.id);
                    setFolderMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left font-medium cursor-pointer ${
                    assignedFolder === opt.id
                      ? "bg-[var(--accent-green)]/15 text-[var(--accent-teal)] font-bold"
                      : "hover:bg-[var(--bg-hover)] text-[var(--text-primary)]"
                  }`}
                >
                  <span>{opt.label}</span>
                  {assignedFolder === opt.id && <span>✓</span>}
                </button>
              ))}
              {assignedFolder && (
                <button
                  type="button"
                  onClick={() => {
                    onAssignFolder(chat.id, "");
                    setFolderMenuOpen(false);
                  }}
                  className="mt-1 flex w-full items-center rounded-lg border-t border-[var(--border-color)] px-2.5 py-1.5 text-left text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                >
                  Hiq nga dosja
                </button>
              )}
            </div>
          </>
        )}
      </div>
    );
  }
);
SidebarChatRow.displayName = "SidebarChatRow";

interface SidebarProps {
  session: UserSession;
  chats: ChatRoom[];
  directoryUsers: DirectoryUser[];
  onlineUsers: Set<string>;
  activeChatId: string | null;
  searchQuery: string;
  filter: SidebarFilterId;
  isDark: boolean;
  mobileHidden: boolean;
  vaultUnlocked: boolean;
  draftsByChat?: Record<string, string>;
  onSearchChange: (q: string) => void;
  onFilterChange: (f: SidebarFilterId) => void;
  onSelectChat: (chatId: string) => void;
  onAssignChatFolder?: (
    chatId: string,
    folder: "" | "familje" | "pune" | "miq" | "rendesishme"
  ) => void;
  onRequestDirectChat: (user: DirectoryUser) => void;
  onOpenCreateGroup: () => void;
  onOpenQRInvite?: () => void;
  onOpenDevConsole?: () => void;
  onOpenVaultModal: () => void;
  onLockVault: () => void;
  onToggleTheme: () => void;
  onOpenProfile: () => void;
  getMessagePreview: (msg?: ChatMessage) => string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  session,
  chats,
  directoryUsers,
  onlineUsers,
  activeChatId,
  searchQuery,
  filter,
  isDark,
  mobileHidden,
  vaultUnlocked,
  draftsByChat,
  onSearchChange,
  onFilterChange,
  onSelectChat,
  onAssignChatFolder,
  onRequestDirectChat,
  onOpenCreateGroup,
  onOpenQRInvite,
  onOpenDevConsole,
  onOpenVaultModal,
  onLockVault,
  onToggleTheme,
  onOpenProfile,
  getMessagePreview,
}) => {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const queryNorm = searchQuery.trim().toLowerCase();
  const queryClean = queryNorm.replace(/^@+/, "");

  const hiddenSet = useMemo(
    () => new Set(session.hiddenChatIds || []),
    [session.hiddenChatIds]
  );

  const directoryByUsername = useMemo(() => {
    const map = new Map<string, DirectoryUser>();
    for (const u of directoryUsers) map.set(u.username, u);
    return map;
  }, [directoryUsers]);

  const rootChats = useMemo(() => chats.filter((c) => !c.parentChatId), [chats]);

  const { groupUnreadMap, latestThreadMap, starredChatSet, selectedRootId, rootDraftMap } = useMemo(() => {
    const unreadMap = new Map<string, number>();
    const threadMap = new Map<string, ChatRoom>();
    const starredSet = new Set<string>();
    const draftMap = new Map<string, string>();
    const childrenByParent = new Map<string, ChatRoom[]>();

    for (const c of chats) {
      if (c.parentChatId) {
        const arr = childrenByParent.get(c.parentChatId) || [];
        arr.push(c);
        childrenByParent.set(c.parentChatId, arr);
      }
    }

    let resolvedActiveRoot: string | null = activeChatId;
    if (activeChatId) {
      const activeObj = chats.find((c) => c.id === activeChatId);
      if (activeObj?.parentChatId) resolvedActiveRoot = activeObj.parentChatId;
    }

    for (const root of rootChats) {
      const children = childrenByParent.get(root.id) || [];
      let totalUnread = root.unreadBy[session.username] || 0;
      let latest = root;
      let anyStar = root.messages.some((m) => m.starredBy?.[session.username]);
      let rootDraft = draftsByChat?.[root.id] || "";
      for (const t of children) {
        totalUnread += t.unreadBy[session.username] || 0;
        if (t.lastActivityAt > latest.lastActivityAt && t.messages.length > 0) {
          latest = t;
        }
        if (t.messages.some((m) => m.starredBy?.[session.username])) {
          anyStar = true;
        }
        if (!rootDraft && draftsByChat?.[t.id]) {
          rootDraft = draftsByChat[t.id];
        }
      }
      if (rootDraft) draftMap.set(root.id, rootDraft);
      if (anyStar) starredSet.add(root.id);
      unreadMap.set(root.id, totalUnread);
      threadMap.set(root.id, latest);
    }

    return {
      groupUnreadMap: unreadMap,
      latestThreadMap: threadMap,
      starredChatSet: starredSet,
      selectedRootId: resolvedActiveRoot,
      rootDraftMap: draftMap,
    };
  }, [chats, rootChats, activeChatId, session.username, draftsByChat]);

  const chatFoldersMap = session.chatFolders || {};

  const visibleChats = useMemo(() => {
    return rootChats.filter((c) => {
      if (!session.isDeveloper && c.participants.includes("@developer")) return false;
      if (!session.isDeveloper && c.isSystemChat && !c.participants.includes(session.username)) {
        return false;
      }
      if (!session.isDeveloper && hiddenSet.has(c.id) && !vaultUnlocked) {
        return false;
      }
      const myUnread = groupUnreadMap.get(c.id) || 0;
      if (filter === "unread" && myUnread <= 0) return false;
      if (filter === "requests" && c.requestStatus !== "pending") return false;
      if (filter === "system" && !c.isSystemChat) return false;
      if (filter === "favorites" && !starredChatSet.has(c.id)) return false;
      if (
        (filter === "familje" ||
          filter === "pune" ||
          filter === "miq" ||
          filter === "rendesishme") &&
        chatFoldersMap[c.id] !== filter
      ) {
        return false;
      }

      if (!queryNorm) return true;
      return (
        c.name.toLowerCase().includes(queryNorm) ||
        c.username.toLowerCase().includes(queryNorm) ||
        c.participants.some((p) => p.toLowerCase().includes(queryClean))
      );
    });
  }, [
    rootChats,
    session.isDeveloper,
    session.username,
    hiddenSet,
    vaultUnlocked,
    groupUnreadMap,
    starredChatSet,
    chatFoldersMap,
    filter,
    queryNorm,
    queryClean,
  ]);

  const smartMessageHits = useMemo(() => {
    if (queryNorm.length < 2) return [];
    const nowTs = Date.now();
    const hits: Array<{ chat: ChatRoom; msg: ChatMessage }> = [];
    for (const c of chats) {
      const rootId = c.parentChatId || c.id;
      if (!session.isDeveloper && c.participants.includes("@developer")) continue;
      if (!session.isDeveloper && hiddenSet.has(rootId) && !vaultUnlocked) continue;
      for (let i = c.messages.length - 1; i >= 0; i--) {
        const m = c.messages[i];
        if (!session.isDeveloper && m.deletedForUsers?.[session.username]) continue;
        if (!session.isDeveloper && m.isInternalDevNote) continue;
        if (!session.isDeveloper && m.expiresAt && nowTs >= m.expiresAt) continue;
        if (matchesSmartSearch(m, { query: queryNorm })) {
          hits.push({ chat: c, msg: m });
          if (hits.length >= 12) return hits;
        }
      }
    }
    return hits;
  }, [chats, queryNorm, session.isDeveloper, session.username, hiddenSet, vaultUnlocked]);

  const directoryMatches = useMemo(() => {
    if (!queryClean) return [];
    const existingDmPeerUsernames = new Set<string>();
    for (const c of rootChats) {
      if (!c.isGroup && c.participants.length === 2 && c.requestStatus !== "declined") {
        for (const p of c.participants) {
          if (p !== session.username) existingDmPeerUsernames.add(p.toLowerCase());
        }
      }
    }
    return directoryUsers.filter((u) => {
      if (u.username === "@developer" || u.isBanned) return false;
      if (u.username.toLowerCase() === session.username.toLowerCase()) return false;
      if (existingDmPeerUsernames.has(u.username.toLowerCase())) return false;
      return (
        u.username.toLowerCase().includes(queryClean) ||
        u.name.toLowerCase().includes(queryNorm)
      );
    });
  }, [queryClean, queryNorm, rootChats, directoryUsers, session.username]);

  const pendingReqCount = useMemo(
    () =>
      rootChats.filter(
        (c) =>
          c.requestStatus === "pending" &&
          c.requestedTo === session.username &&
          (vaultUnlocked || !hiddenSet.has(c.id))
      ).length,
    [rootChats, session.username, vaultUnlocked, hiddenSet]
  );

  const filterChips: Array<{ id: SidebarFilterId; label: string }> = [
    { id: "all", label: "Të gjitha" },
    { id: "unread", label: "Të palexuara" },
    { id: "favorites", label: "Të preferuarat" },
    {
      id: "requests",
      label: `Kërkesa${pendingReqCount > 0 ? ` (${pendingReqCount})` : ""}`,
    },
    { id: "familje", label: "Familje" },
    { id: "pune", label: "Punë" },
    { id: "miq", label: "Miq" },
    { id: "rendesishme", label: "Të rëndësishme" },
  ];
  if (session.isDeveloper) {
    filterChips.push({ id: "system", label: "Sistemi (DEV)" });
  }

  return (
    <aside
      className={`flex h-full w-full flex-col bg-[var(--bg-panel)] ${
        mobileHidden ? "hidden md:flex" : "flex"
      }`}
    >
      {/* Top Header */}
      <div className="flex min-h-[60px] items-center justify-between gap-2 border-b border-[var(--border-color)] bg-[var(--bg-header)] px-3.5 pt-[env(safe-area-inset-top)]">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenProfile}
            className="hidden md:flex items-center gap-2 text-left cursor-pointer"
            title="Profili & Cilësimet"
          >
            <span className="text-[19px] font-extrabold tracking-tight text-[var(--accent-teal)] dark:text-[var(--text-primary)]">
              WhatsApp
            </span>
          </button>
          <div className="flex md:hidden items-center gap-2 min-w-0">
            <span className="text-[20px] font-extrabold tracking-tight text-[var(--accent-teal)] dark:text-[var(--text-primary)]">
              WhatsApp
            </span>
          </div>
          {session.isDeveloper && (
            <span className="inline-flex items-center rounded-md border border-amber-600/35 bg-amber-600/15 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-600 dark:text-amber-400 font-mono-tabular">
              DEV
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <PWAInstallButton variant="icon" />
          {session.isDeveloper && onOpenDevConsole && (
            <button
              type="button"
              title="Paneli i Plotë Admin (DEV)"
              onClick={onOpenDevConsole}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 cursor-pointer"
            >
              <Shield className="h-[18px] w-[18px]" />
            </button>
          )}
          {!session.isDeveloper && (
            <button
              type="button"
              title={vaultUnlocked ? "Mbyll Kasafortën" : "Bisedat e Fshehura"}
              onClick={vaultUnlocked ? onLockVault : onOpenVaultModal}
              className={`flex h-10 w-10 items-center justify-center rounded-full cursor-pointer ${
                vaultUnlocked
                  ? "bg-emerald-600/15 text-[var(--accent-teal)]"
                  : "text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)]"
              }`}
            >
              {vaultUnlocked ? (
                <Unlock className="h-[18px] w-[18px]" />
              ) : (
                <Lock className="h-[18px] w-[18px]" />
              )}
            </button>
          )}
          {!session.isDeveloper && onOpenQRInvite && (
            <button
              type="button"
              title="Fto me QR Code / Link"
              onClick={onOpenQRInvite}
              className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)] cursor-pointer"
            >
              <QrCode className="h-[18px] w-[18px]" />
            </button>
          )}
          {!session.isDeveloper && (
            <button
              type="button"
              title="Krijo Grup"
              onClick={onOpenCreateGroup}
              className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Users className="h-[19px] w-[19px]" />
            </button>
          )}
          <button
            type="button"
            title="Tema e errët / e çelët"
            onClick={onToggleTheme}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)] cursor-pointer md:hidden"
          >
            {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
          <button
            type="button"
            title="Cilësimet & Profili"
            onClick={onOpenProfile}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>

      {/* Unlocked Vault Banner */}
      {!session.isDeveloper && vaultUnlocked && (
        <div className="flex items-center justify-between gap-2 border-b border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
            <Unlock className="h-3.5 w-3.5" />
            Kasaforta e hapur ({hiddenSet.size} biseda të fshehura)
          </span>
          <button
            type="button"
            onClick={onLockVault}
            className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
          >
            Kyç tani
          </button>
        </div>
      )}

      {/* Search bar */}
      <div className="bg-[var(--bg-panel)] px-3 pt-2.5 pb-1.5">
        <div className="flex items-center gap-2.5 rounded-full bg-[var(--bg-input-muted)] px-3.5 py-2">
          <Search className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Kërko biseda, mesazhe ose @username..."
            className="w-full bg-transparent text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Pastro kërkimin"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Filter & Folder Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--border-color)] bg-[var(--bg-panel)] px-3 py-2 no-scrollbar">
        {filterChips.map((chip) => {
          const active = filter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => onFilterChange(chip.id)}
              className={`whitespace-nowrap shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? "bg-[#d9fdd3] text-[#065f46] dark:bg-[#005c4b] dark:text-[#d9fdd3]"
                  : "bg-[var(--bg-input-muted)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Chat List */}
      <div className="flex-1 overflow-y-auto">
        {visibleChats.length === 0 &&
          directoryMatches.length === 0 &&
          smartMessageHits.length === 0 && (
            <div className="px-6 py-10 text-center text-[13px] text-[var(--text-muted)]">
              {queryClean
                ? "Nuk u gjet asnjë përdorues, bisedë ose mesazh me këtë kërkim."
                : filter !== "all"
                ? "Nuk ka biseda në këtë kategori/dosje ende."
                : "Nuk ke biseda ende. Kërko një @username lart për t'i dërguar kërkesë ose krijo një grup."}
            </div>
          )}

        {visibleChats.map((chat) => {
          const latestThread = latestThreadMap.get(chat.id) || chat;
          const unread = groupUnreadMap.get(chat.id) || 0;
          const peerUsername = !chat.isGroup
            ? chat.participants.find((p) => p !== session.username && p !== "@developer") || ""
            : "";
          const peerUser = peerUsername ? directoryByUsername.get(peerUsername) : undefined;
          const isOnline = Boolean(peerUsername && onlineUsers.has(peerUsername));
          return (
            <SidebarChatRow
              key={chat.id}
              chat={chat}
              latestThread={latestThread}
              unread={unread}
              isSelected={selectedRootId === chat.id}
              isOnline={isOnline}
              isVaultItem={hiddenSet.has(chat.id)}
              hasStarred={starredChatSet.has(chat.id)}
              assignedFolder={chatFoldersMap[chat.id]}
              draftText={rootDraftMap.get(chat.id)}
              peerAvatarUrl={peerUser?.avatarUrl}
              sessionUsername={session.username}
              isDeveloper={session.isDeveloper}
              onSelectChat={onSelectChat}
              onAssignFolder={onAssignChatFolder}
              getMessagePreview={getMessagePreview}
            />
          );
        })}

        {/* Smart Message Search Results */}
        {smartMessageHits.length > 0 && (
          <div>
            <div className="bg-[var(--bg-header)] px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[var(--accent-teal)]">
              Mesazhe që përputhen ({smartMessageHits.length})
            </div>
            {smartMessageHits.map(({ chat, msg }) => (
              <button
                key={`hit_${chat.id}_${msg.id}`}
                type="button"
                onClick={() => onSelectChat(chat.id)}
                className="flex w-full items-start justify-between gap-2 border-b border-[var(--border-color)]/60 px-3.5 py-2.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                    <span className="truncate">{chat.name}</span>
                    <span className="text-[11px] font-normal text-[var(--text-muted)]">
                      · {msg.senderName}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[12.5px] text-[var(--text-secondary)]">
                    {getMessagePreview(msg)}
                  </div>
                </div>
                <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums">
                  {msg.time}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Directory Search Results */}
        {directoryMatches.length > 0 && (
          <div>
            <div className="bg-[var(--bg-header)] px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[var(--accent-teal)]">
              Përdoruesit e regjistruar (Online & Offline)
            </div>
            {directoryMatches.map((u) => {
              const isUserOnline = onlineUsers.has(u.username);
              return (
                <div
                  key={u.username}
                  onClick={() => onRequestDirectChat(u)}
                  className="flex min-h-[64px] cursor-pointer items-center gap-3 border-b border-[var(--border-color)]/60 px-3.5 py-2.5 transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <UserAvatar
                    name={u.name}
                    initials={u.initials}
                    color={u.color || "#008069"}
                    avatarUrl={u.avatarUrl}
                    size="md"
                    online={isUserOnline}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-[var(--text-primary)]">
                      {u.name}
                    </div>
                    <div className="truncate text-xs text-[var(--accent-teal)]">
                      {u.username} ·{" "}
                      <span className="text-[var(--text-muted)]">
                        {isUserOnline
                          ? "në linjë"
                          : `jashtë linje${u.lastSeen ? ` · ${u.lastSeen}` : ""}`}
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg bg-[var(--accent-green)]/12 px-2.5 py-1.5 text-[11px] font-bold text-[var(--accent-teal)]">
                    Dërgo Kërkesë
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};
