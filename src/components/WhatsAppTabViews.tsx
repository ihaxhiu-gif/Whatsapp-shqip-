import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart2,
  Bell,
  Camera,
  Check,
  CircleDashed,
  Film,
  Fingerprint,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  MessageCircle,
  MessageSquare,
  MessageSquarePlus,
  Moon,
  Music,
  Phone,
  Play,
  Plus,
  QrCode,
  Search,
  Send,
  Settings,
  Shield,
  ShieldCheck,
  Square,
  Sun,
  Trash2,
  Unlock,
  Users,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { ChatRoom, PollData, StoryItem, UserSession } from "../types.ts";
import { RINGTONE_OPTIONS, type RingtoneId } from "../utils/sound.ts";
import { PWAInstallButton } from "./PWAInstallModal.tsx";
import { UserAvatar } from "./UserAvatar.tsx";
import { compressAvatarFile } from "../utils/avatarHelper.ts";
import { registerDeviceBiometric } from "../utils/biometrics.ts";

export type WhatsAppNavTab = "chats" | "updates" | "calls" | "settings";

/* ---------------- DESKTOP WHATSAPP WEB LEFT NAV RAIL ---------------- */
interface WhatsAppNavRailProps {
  activeTab: WhatsAppNavTab;
  totalUnread: number;
  session: UserSession;
  vaultUnlocked: boolean;
  isDark: boolean;
  onSelectTab: (tab: WhatsAppNavTab) => void;
  onToggleVault: () => void;
  onOpenFeedback: () => void;
  onOpenDevConsole?: () => void;
  onToggleTheme: () => void;
}

export const WhatsAppNavRail: React.FC<WhatsAppNavRailProps> = ({
  activeTab,
  totalUnread,
  session,
  vaultUnlocked,
  isDark,
  onSelectTab,
  onToggleVault,
  onOpenFeedback,
  onOpenDevConsole,
  onToggleTheme,
}) => {
  return (
    <nav
      aria-label="Navigimi kryesor"
      className="hidden md:flex w-[64px] shrink-0 flex-col items-center justify-between border-r border-[var(--border-color)] bg-[var(--bg-header)] py-3 select-none"
    >
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          title="Bisedat"
          onClick={() => onSelectTab("chats")}
          className={`relative flex h-11 w-11 items-center justify-center rounded-xl transition-colors cursor-pointer ${
            activeTab === "chats"
              ? "bg-[var(--accent-green)]/18 text-[var(--accent-teal)]"
              : "text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)]"
          }`}
        >
          <MessageCircle className="h-5 w-5" />
          {totalUnread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent-green)] px-1 text-[10px] font-bold text-white tabular-nums">
              {totalUnread > 99 ? "99+" : totalUnread}
            </span>
          )}
        </button>

        <button
          type="button"
          title="Statuset (24h)"
          onClick={() => onSelectTab("updates")}
          className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors cursor-pointer ${
            activeTab === "updates"
              ? "bg-[var(--accent-green)]/18 text-[var(--accent-teal)]"
              : "text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)]"
          }`}
        >
          <CircleDashed className="h-5 w-5" />
        </button>

        <button
          type="button"
          title="Thirrjet"
          onClick={() => onSelectTab("calls")}
          className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors cursor-pointer ${
            activeTab === "calls"
              ? "bg-[var(--accent-green)]/18 text-[var(--accent-teal)]"
              : "text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)]"
          }`}
        >
          <Phone className="h-5 w-5" />
        </button>

        {!session.isDeveloper && (
          <button
            type="button"
            title={vaultUnlocked ? "Kyç Kasafortën" : "Bisedat e Fshehura"}
            onClick={onToggleVault}
            className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors cursor-pointer ${
              vaultUnlocked
                ? "bg-emerald-600/15 text-[var(--accent-teal)]"
                : "text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)]"
            }`}
          >
            {vaultUnlocked ? <Unlock className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
          </button>
        )}

        {session.isDeveloper && onOpenDevConsole && (
          <button
            type="button"
            title="Paneli i Plotë Admin (DEV)"
            onClick={onOpenDevConsole}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 cursor-pointer"
          >
            <Shield className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          title="Feedback"
          onClick={onOpenFeedback}
          className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)] cursor-pointer"
        >
          <MessageSquarePlus className="h-5 w-5" />
        </button>

        <button
          type="button"
          title="Ndrysho Temën"
          onClick={onToggleTheme}
          className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)] cursor-pointer"
        >
          {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>

        <button
          type="button"
          title="Cilësimet"
          onClick={() => onSelectTab("settings")}
          className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors cursor-pointer ${
            activeTab === "settings"
              ? "bg-[var(--accent-green)]/18 text-[var(--accent-teal)]"
              : "text-[var(--text-secondary)] hover:bg-slate-400/15 hover:text-[var(--text-primary)]"
          }`}
        >
          <Settings className="h-5 w-5" />
        </button>

        <button
          type="button"
          title={`${session.displayName} (${session.username})`}
          onClick={() => onSelectTab("settings")}
          className="mt-1 cursor-pointer rounded-full"
        >
          <UserAvatar
            name={session.displayName}
            initials={session.initials}
            color={session.isDeveloper ? "#b45309" : "#008069"}
            avatarUrl={session.avatarUrl}
            size="sm"
          />
        </button>
      </div>
    </nav>
  );
};

/* ---------------- MOBILE WHATSAPP BOTTOM NAVIGATION BAR ---------------- */
interface WhatsAppMobileBottomNavProps {
  activeTab: WhatsAppNavTab;
  totalUnread: number;
  onSelectTab: (tab: WhatsAppNavTab) => void;
}

export const WhatsAppMobileBottomNav: React.FC<WhatsAppMobileBottomNavProps> = ({
  activeTab,
  totalUnread,
  onSelectTab,
}) => {
  const items: Array<{
    id: WhatsAppNavTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: "chats",
      label: "Bisedat",
      icon: <MessageCircle className="h-5 w-5" />,
      badge: totalUnread,
    },
    {
      id: "updates",
      label: "Statuset",
      icon: <CircleDashed className="h-5 w-5" />,
    },
    {
      id: "calls",
      label: "Thirrjet",
      icon: <Phone className="h-5 w-5" />,
    },
    {
      id: "settings",
      label: "Cilësimet",
      icon: <Settings className="h-5 w-5" />,
    },
  ];

  return (
    <nav
      aria-label="Tabet kryesore WhatsApp"
      className="flex md:hidden min-h-[62px] shrink-0 items-center justify-around border-t border-[var(--border-color)] bg-[var(--bg-panel)] px-2 pt-1.5 pb-[max(8px,env(safe-area-inset-bottom))] select-none z-20"
    >
      {items.map((item) => {
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTab(item.id)}
            className="flex min-h-[46px] min-w-[68px] flex-col items-center justify-center gap-0.5 cursor-pointer"
          >
            <span
              className={`relative flex h-8 w-14 items-center justify-center rounded-full transition-colors ${
                active
                  ? "bg-[#d9fdd3] text-[#008069] dark:bg-[#005c4b] dark:text-[#d9fdd3]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              {item.icon}
              {item.badge !== undefined && item.badge > 0 && (
                <span className="absolute -top-0.5 right-2 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent-green)] px-1 text-[10px] font-bold text-white tabular-nums">
                  {item.badge > 99 ? "99+" : item.badge}
                </span>
              )}
            </span>
            <span
              className={`text-[11px] leading-tight ${
                active
                  ? "font-bold text-[var(--text-primary)]"
                  : "font-medium text-[var(--text-secondary)]"
              }`}
            >
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};

/* ---------------- TAB 2: STATUSET (24H STORIES + MEDIA/MUSIC/POLLS/COMMENTS) ---------------- */
export interface RichStoryPayload {
  text: string;
  mediaType: "text" | "photo" | "video" | "music" | "poll";
  mediaUrl?: string | null;
  musicTitle?: string | null;
  musicArtist?: string | null;
  bgColor?: string | null;
  pollData?: PollData | null;
}

const STORY_COLORS = ["#008069", "#1d4ed8", "#7c3aed", "#be123c", "#0f172a"];

interface UpdatesTabViewProps {
  session: UserSession;
  stories: StoryItem[];
  onPublishStory: (payload: RichStoryPayload) => Promise<void> | void;
  onCommentStory?: (storyId: string, text: string) => Promise<void>;
  onVoteStoryPoll?: (storyId: string, optionId: string) => Promise<void>;
}

export const UpdatesTabView: React.FC<UpdatesTabViewProps> = ({
  session,
  stories,
  onPublishStory,
  onCommentStory,
  onVoteStoryPoll,
}) => {
  const [mode, setMode] = useState<"text" | "photo" | "video" | "music" | "poll">("text");
  const [text, setText] = useState("");
  const [bgColor, setBgColor] = useState<string>("#008069");
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [musicTitle, setMusicTitle] = useState("");
  const [musicArtist, setMusicArtist] = useState("");
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState<string[]>(["Po", "Jo"]);
  const [publishing, setPublishing] = useState(false);
  const [openCommentsFor, setOpenCommentsFor] = useState<string | null>(null);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [commentBusy, setCommentBusy] = useState<string | null>(null);
  const [fileError, setFileError] = useState("");

  const handlePickMedia = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFileError("");
    if (file.size > 2_500_000) {
      setFileError("Skedari është më i madh se 2.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setMediaUrl(String(reader.result || ""));
    reader.readAsDataURL(file);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (publishing) return;
    let pollData: PollData | null = null;
    if (mode === "poll") {
      const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
      if (!pollQuestion.trim() || cleanOpts.length < 2) return;
      pollData = {
        id: `spoll_${Date.now()}`,
        question: pollQuestion.trim(),
        allowMultiple: false,
        options: cleanOpts.map((txt, idx) => ({
          id: `opt_${idx + 1}`,
          text: txt,
          votes: [],
        })),
      };
    } else if (mode === "music") {
      if (!musicTitle.trim()) return;
    } else if (mode === "photo" || mode === "video") {
      if (!mediaUrl) return;
    } else if (!text.trim()) {
      return;
    }

    setPublishing(true);
    try {
      await onPublishStory({
        text: text.trim(),
        mediaType: mode,
        mediaUrl: mode === "photo" || mode === "video" ? mediaUrl : null,
        musicTitle: mode === "music" ? musicTitle.trim() : null,
        musicArtist: mode === "music" ? musicArtist.trim() || null : null,
        bgColor: mode === "text" ? bgColor : null,
        pollData,
      });
      setText("");
      setMediaUrl(null);
      setMusicTitle("");
      setMusicArtist("");
      setPollQuestion("");
      setPollOptions(["Po", "Jo"]);
      setMode("text");
    } finally {
      setPublishing(false);
    }
  };

  const handleSubmitComment = async (storyId: string) => {
    const val = (commentInputs[storyId] || "").trim();
    if (!val || !onCommentStory) return;
    setCommentBusy(storyId);
    try {
      await onCommentStory(storyId, val);
      setCommentInputs((prev) => ({ ...prev, [storyId]: "" }));
    } finally {
      setCommentBusy(null);
    }
  };

  return (
    <div className="flex h-full w-full flex-col bg-[var(--bg-panel)]">
      <div className="flex min-h-[60px] items-center justify-between border-b border-[var(--border-color)] bg-[var(--bg-header)] px-4 pt-[env(safe-area-inset-top)]">
        <h2 className="text-[19px] font-extrabold text-[var(--text-primary)]">Statuset</h2>
        <span className="text-xs font-medium text-[var(--text-muted)]">Skadojnë pas 24h</span>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* Statusi im (Rich Story Creator) */}
        <form
          onSubmit={(e) => void handlePublish(e)}
          className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-input-muted)]/60 p-3 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rounded-full ring-2 ring-[var(--accent-green)] ring-offset-2 ring-offset-[var(--bg-panel)]">
                <UserAvatar
                  name={session.displayName}
                  initials={session.initials}
                  color={session.isDeveloper ? "#b45309" : "#008069"}
                  avatarUrl={session.avatarUrl}
                  size="md"
                />
              </div>
              <div>
                <div className="text-sm font-bold text-[var(--text-primary)]">Statusi im (24h)</div>
                <div className="text-xs text-[var(--text-muted)]">
                  Foto, video, muzikë, tekst ose sondazh
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: "text", label: "Tekst", Icon: MessageCircle },
                { id: "photo", label: "Foto", Icon: ImageIcon },
                { id: "video", label: "Video", Icon: Film },
                { id: "music", label: "Muzikë", Icon: Music },
                { id: "poll", label: "Sondazh", Icon: BarChart2 },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setMode(id);
                  setMediaUrl(null);
                  setFileError("");
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer ${
                  mode === id
                    ? "bg-[var(--accent-teal)] text-white"
                    : "bg-[var(--bg-panel)] text-[var(--text-secondary)] border border-[var(--border-color)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          {mode === "text" && (
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-[var(--text-muted)]">Sfondi:</span>
              {STORY_COLORS.map((clr) => (
                <button
                  key={clr}
                  type="button"
                  onClick={() => setBgColor(clr)}
                  style={{ backgroundColor: clr }}
                  className={`h-6 w-6 rounded-full cursor-pointer border-2 ${
                    bgColor === clr ? "border-white ring-2 ring-[var(--accent-green)]" : "border-transparent"
                  }`}
                />
              ))}
            </div>
          )}

          {(mode === "photo" || mode === "video") && (
            <div className="space-y-2">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--accent-teal)]/50 bg-[var(--bg-panel)] px-3 py-2.5 text-xs font-bold text-[var(--accent-teal)] hover:bg-[var(--bg-hover)]">
                {mode === "photo" ? <ImageIcon className="h-4 w-4" /> : <Film className="h-4 w-4" />}
                <span>{mediaUrl ? "Ndrysho skedarin" : `Zgjidh ${mode === "photo" ? "Foto" : "Video"} (max 2.5MB)`}</span>
                <input
                  type="file"
                  accept={mode === "photo" ? "image/*" : "video/*"}
                  onChange={handlePickMedia}
                  className="hidden"
                />
              </label>
              {fileError && <div className="text-xs text-rose-500">{fileError}</div>}
              {mediaUrl && mode === "photo" && (
                <img src={mediaUrl} alt="Preview" className="max-h-44 w-full rounded-xl object-cover" />
              )}
              {mediaUrl && mode === "video" && (
                <video src={mediaUrl} controls playsInline className="max-h-44 w-full rounded-xl bg-black" />
              )}
            </div>
          )}

          {mode === "music" && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={musicTitle}
                onChange={(e) => setMusicTitle(e.target.value)}
                placeholder="Titulli i këngës..."
                className="min-h-[40px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)] px-3 text-xs outline-none"
              />
              <input
                type="text"
                value={musicArtist}
                onChange={(e) => setMusicArtist(e.target.value)}
                placeholder="Artisti..."
                className="min-h-[40px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)] px-3 text-xs outline-none"
              />
            </div>
          )}

          {mode === "poll" && (
            <div className="space-y-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-2.5">
              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="Pyetja e sondazhit në story..."
                className="min-h-[38px] w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-3 text-xs outline-none"
              />
              <div className="space-y-1.5">
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex gap-1.5">
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) =>
                        setPollOptions((prev) =>
                          prev.map((x, i) => (i === idx ? e.target.value : x))
                        )
                      }
                      placeholder={`Opsioni ${idx + 1}`}
                      className="min-h-[34px] flex-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2.5 text-xs outline-none"
                    />
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="px-2 text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                {pollOptions.length < 5 && (
                  <button
                    type="button"
                    onClick={() => setPollOptions((prev) => [...prev, ""])}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent-teal)] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Shto opsion
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                mode === "text"
                  ? "Shkruaj një status të ri..."
                  : "Shënim ose përshkrim shtesë (opsional)..."
              }
              className="min-h-[44px] flex-1 rounded-full border border-[var(--border-color)] bg-[var(--bg-input)] px-4 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-green)]"
            />
            <button
              type="submit"
              disabled={publishing}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent-green)] text-white hover:opacity-90 disabled:opacity-45 cursor-pointer"
              aria-label="Posto statusin"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>

        {/* Përditësimet e fundit */}
        <div>
          <div className="mb-2 px-1 text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
            Përditësimet e fundit ({stories.length})
          </div>
          {stories.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-color)] px-4 py-8 text-center text-xs text-[var(--text-muted)]">
              Ende nuk ka asnjë status aktiv në 24 orët e fundit.
            </div>
          ) : (
            <div className="space-y-3">
              {stories.map((st) => {
                const comments = st.comments || [];
                const commentsOpen = openCommentsFor === st.id;
                const totalVotes = st.pollData
                  ? st.pollData.options.reduce((acc, o) => acc + o.votes.length, 0)
                  : 0;

                return (
                  <div
                    key={st.id}
                    className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-input-muted)]/35 p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="rounded-full ring-2 ring-[var(--accent-green)] ring-offset-2 ring-offset-[var(--bg-panel)]">
                          <UserAvatar
                            name={st.author}
                            initials={st.author.slice(0, 2).toUpperCase()}
                            color="#008069"
                            avatarUrl={st.avatarUrl}
                            size="sm"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-[var(--text-primary)]">
                            {st.author}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                            {st.time}
                          </div>
                        </div>
                      </div>
                    </div>

                    {st.mediaType === "photo" && st.mediaUrl && (
                      <img
                        src={st.mediaUrl}
                        alt={st.author}
                        className="max-h-72 w-full rounded-xl object-cover"
                      />
                    )}
                    {st.mediaType === "video" && st.mediaUrl && (
                      <video
                        src={st.mediaUrl}
                        controls
                        playsInline
                        className="max-h-72 w-full rounded-xl bg-black"
                      />
                    )}
                    {st.mediaType === "music" && st.musicTitle && (
                      <div className="flex items-center gap-3 rounded-xl bg-gradient-to-r from-[#008069] to-[#0d9488] p-3 text-white">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20">
                          <Music className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold">{st.musicTitle}</div>
                          {st.musicArtist && (
                            <div className="truncate text-xs text-emerald-100">
                              {st.musicArtist}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                    {st.mediaType === "text" && st.bgColor ? (
                      <div
                        style={{ backgroundColor: st.bgColor }}
                        className="rounded-xl p-5 text-center text-[15px] font-bold text-white shadow-xs"
                      >
                        {st.text}
                      </div>
                    ) : st.text && st.mediaType !== "poll" ? (
                      <p className="text-[13.5px] leading-snug text-[var(--text-primary)]">
                        {st.text}
                      </p>
                    ) : null}

                    {st.pollData && (
                      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-3 space-y-2">
                        <div className="text-xs font-bold text-[var(--text-primary)]">
                          {st.pollData.question}
                        </div>
                        <div className="space-y-1.5">
                          {st.pollData.options.map((opt) => {
                            const voted = opt.votes.includes(session.username);
                            const pct =
                              totalVotes > 0 ? Math.round((opt.votes.length / totalVotes) * 100) : 0;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={!onVoteStoryPoll}
                                onClick={() => void onVoteStoryPoll?.(st.id, opt.id)}
                                className={`relative w-full overflow-hidden rounded-lg border px-2.5 py-2 text-left text-xs cursor-pointer ${
                                  voted
                                    ? "border-[var(--accent-green)] font-bold"
                                    : "border-[var(--border-color)]"
                                }`}
                              >
                                <div
                                  className="absolute inset-y-0 left-0 bg-[var(--accent-green)]/18 transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                                <div className="relative flex items-center justify-between gap-2">
                                  <span>{opt.text}</span>
                                  <span className="text-[11px] font-bold tabular-nums">
                                    {pct}% ({opt.votes.length})
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Comments Trigger & Drawer */}
                    <div className="border-t border-[var(--border-color)]/60 pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenCommentsFor(commentsOpen ? null : st.id)
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-teal)] hover:underline cursor-pointer"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Komente ({comments.length})
                      </button>

                      {commentsOpen && (
                        <div className="mt-2.5 space-y-2">
                          {comments.length > 0 && (
                            <div className="space-y-1.5 max-h-40 overflow-y-auto">
                              {comments.map((c) => (
                                <div
                                  key={c.id}
                                  className="flex items-start gap-2 rounded-lg bg-[var(--bg-panel)] px-2.5 py-1.5 text-xs"
                                >
                                  <UserAvatar
                                    name={c.displayName}
                                    initials={c.displayName.slice(0, 2).toUpperCase()}
                                    color="#008069"
                                    avatarUrl={c.avatarUrl}
                                    size="xs"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-bold text-[var(--text-primary)]">
                                        {c.displayName}
                                      </span>
                                      <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                                        {c.time}
                                      </span>
                                    </div>
                                    <p className="text-[var(--text-secondary)]">{c.text}</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {onCommentStory && (
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={commentInputs[st.id] || ""}
                                onChange={(e) =>
                                  setCommentInputs((prev) => ({
                                    ...prev,
                                    [st.id]: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    void handleSubmitComment(st.id);
                                  }
                                }}
                                placeholder="Shkruaj një koment..."
                                className="min-h-[36px] flex-1 rounded-full border border-[var(--border-color)] bg-[var(--bg-input)] px-3 text-xs outline-none"
                              />
                              <button
                                type="button"
                                disabled={
                                  commentBusy === st.id ||
                                  !(commentInputs[st.id] || "").trim()
                                }
                                onClick={() => void handleSubmitComment(st.id)}
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-green)] text-white disabled:opacity-45 cursor-pointer"
                              >
                                <Send className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------------- TAB 3: THIRRJES / CALLS LOG ---------------- */
interface CallsTabViewProps {
  session: UserSession;
  chats: ChatRoom[];
  vaultUnlocked: boolean;
  onOpenChat: (chatId: string) => void;
  onStartCallInChat: (chatId: string, callType: "audio" | "video") => void;
  onJoinCallByCode?: (code: string) => Promise<void>;
}

export const CallsTabView: React.FC<CallsTabViewProps> = ({
  session,
  chats,
  vaultUnlocked,
  onOpenChat,
  onStartCallInChat,
  onJoinCallByCode,
}) => {
  const [callFilter, setCallFilter] = useState<"all" | "incoming" | "outgoing" | "audio" | "video">("all");
  const [callSearch, setCallSearch] = useState("");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [joining, setJoining] = useState(false);

  const hiddenSet = useMemo(
    () => new Set(session.hiddenChatIds || []),
    [session.hiddenChatIds]
  );

  const callEntries = useMemo(() => {
    const list: Array<{
      id: string;
      chatId: string;
      chatName: string;
      initials: string;
      color: string;
      avatarUrl?: string | null;
      isGroup: boolean;
      callType: "audio" | "video";
      isOutgoing: boolean;
      time: string;
      dateLabel: string;
      duration: string;
      createdAt: number;
    }> = [];

    for (const c of chats) {
      const rootId = c.parentChatId || c.id;
      if (!session.isDeveloper && hiddenSet.has(rootId) && !vaultUnlocked) continue;
      for (const m of c.messages) {
        if (m.type !== "call") continue;
        if (!session.isDeveloper && m.deletedForUsers?.[session.username]) continue;
        const plain = m.decrypted || m.localPlaintext || {};
        list.push({
          id: m.id,
          chatId: c.id,
          chatName: c.name,
          initials: c.initials || "U",
          color: c.color || "#008069",
          avatarUrl: c.avatarUrl ?? null,
          isGroup: Boolean(c.isGroup),
          callType: plain.callType === "video" ? "video" : "audio",
          isOutgoing: m.senderUsername === session.username,
          time: m.time,
          dateLabel: m.dateLabel || "Sot",
          duration: plain.duration || "E përfunduar",
          createdAt: m.createdAt,
        });
      }
    }
    return list.sort((a, b) => b.createdAt - a.createdAt);
  }, [chats, hiddenSet, vaultUnlocked, session.isDeveloper, session.username]);

  const filteredCalls = useMemo(() => {
    const q = callSearch.trim().toLowerCase();
    return callEntries.filter((item) => {
      if (callFilter === "incoming" && item.isOutgoing) return false;
      if (callFilter === "outgoing" && !item.isOutgoing) return false;
      if (callFilter === "audio" && item.callType !== "audio") return false;
      if (callFilter === "video" && item.callType !== "video") return false;
      if (q && !item.chatName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [callEntries, callFilter, callSearch]);

  const handleJoinCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim() || !onJoinCallByCode) return;
    setJoining(true);
    try {
      await onJoinCallByCode(joinCodeInput.trim());
      setJoinCodeInput("");
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="flex h-full w-full flex-col bg-[var(--bg-panel)]">
      <div className="flex min-h-[60px] items-center justify-between border-b border-[var(--border-color)] bg-[var(--bg-header)] px-4 pt-[env(safe-area-inset-top)]">
        <h2 className="text-[19px] font-extrabold text-[var(--text-primary)]">Thirrjet</h2>
        <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
          {filteredCalls.length} regjistrime
        </span>
      </div>

      {/* Join call by link/code */}
      {!session.isDeveloper && onJoinCallByCode && (
        <form
          onSubmit={(e) => void handleJoinCode(e)}
          className="flex items-center gap-2 border-b border-[var(--border-color)] bg-[var(--bg-input-muted)]/50 px-3.5 py-2.5"
        >
          <Link2 className="h-4 w-4 shrink-0 text-[var(--accent-teal)]" />
          <input
            type="text"
            value={joinCodeInput}
            onChange={(e) => setJoinCodeInput(e.target.value)}
            placeholder="Bashkohu në thirrje në grup me kod / link..."
            className="min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] outline-none"
          />
          <button
            type="submit"
            disabled={joining || !joinCodeInput.trim()}
            className="rounded-lg bg-[var(--accent-green)] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-45 cursor-pointer"
          >
            {joining ? "..." : "Bashkohu"}
          </button>
        </form>
      )}

      {/* Search & Filters */}
      <div className="space-y-2 border-b border-[var(--border-color)] px-3.5 py-2">
        <div className="flex items-center gap-2 rounded-full bg-[var(--bg-input-muted)] px-3 py-1.5">
          <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          <input
            type="text"
            value={callSearch}
            onChange={(e) => setCallSearch(e.target.value)}
            placeholder="Kërko në historinë e thirrjeve..."
            className="w-full bg-transparent text-xs outline-none"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: "all", label: "Të gjitha" },
              { id: "incoming", label: "Hyrëse" },
              { id: "outgoing", label: "Dalëse" },
              { id: "audio", label: "Audio" },
              { id: "video", label: "Video" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setCallFilter(f.id)}
              className={`whitespace-nowrap shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                callFilter === f.id
                  ? "bg-[#d9fdd3] text-[#065f46] dark:bg-[#005c4b] dark:text-[#d9fdd3]"
                  : "bg-[var(--bg-input-muted)] text-[var(--text-secondary)]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {filteredCalls.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-input-muted)] text-[var(--accent-teal)]">
              <Phone className="h-5 w-5" />
            </div>
            <div className="text-sm font-bold text-[var(--text-primary)]">
              Nuk ka thirrje në këtë filtër
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Thirrjet zanore dhe me video të bëra me kontaktet ose grupet do të shfaqen këtu.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-color)]/60">
            {filteredCalls.map((item) => (
              <div
                key={item.id}
                className="flex min-h-[68px] items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-[var(--bg-hover)]"
              >
                <button
                  type="button"
                  onClick={() => onOpenChat(item.chatId)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                >
                  {item.isGroup && !item.avatarUrl ? (
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: item.color }}
                    >
                      <Users className="h-5 w-5" />
                    </div>
                  ) : (
                    <UserAvatar
                      name={item.chatName}
                      initials={item.initials}
                      color={item.color}
                      avatarUrl={item.avatarUrl}
                      size="md"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
                      {item.chatName}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                      <span
                        className={`font-bold ${
                          item.isOutgoing
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-sky-600 dark:text-sky-400"
                        }`}
                      >
                        {item.isOutgoing ? "↗" : "↙"}
                      </span>
                      <span className="tabular-nums">
                        {item.dateLabel}, {item.time} · {item.duration}
                      </span>
                    </div>
                  </div>
                </button>

                {!session.isDeveloper && (
                  <button
                    type="button"
                    onClick={() => onStartCallInChat(item.chatId, item.callType)}
                    aria-label={
                      item.callType === "video"
                        ? `Video call me ${item.chatName}`
                        : `Voice call me ${item.chatName}`
                    }
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--accent-teal)] hover:bg-[var(--accent-teal)]/12 cursor-pointer"
                  >
                    {item.callType === "video" ? (
                      <Video className="h-5 w-5" />
                    ) : (
                      <Phone className="h-5 w-5" />
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------------- TAB 4: CILËSIMET (WHATSAPP SETTINGS VIEW) ---------------- */
interface SettingsTabViewProps {
  session: UserSession;
  isDark: boolean;
  soundEnabled: boolean;
  selectedRingtone: RingtoneId;
  browserNotifPermission: NotificationPermission | "unsupported";
  pushSubscribed: boolean;
  pushDeviceCounts?: { webDevices: number; nativeDevices: number };
  isIOS: boolean;
  isStandalone: boolean;
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onSelectRingtone: (id: RingtoneId) => void;
  onPreviewRingtone: (id: RingtoneId, onEnded?: () => void) => () => void;
  onRequestBrowserNotif: () => void;
  onTriggerRingCheck?: () => Promise<void>;
  fullScreenIntentStatus?: { granted: boolean; needsPermission: boolean; androidSdk: number } | null;
  onRequestFullScreenIntent?: () => Promise<void>;
  onOpenVaultSetup: () => void;
  onSaveRecoveryBackup: (recoveryPin: string) => Promise<boolean>;
  onUpdateAvatar?: (avatarUrl: string | null) => Promise<void>;
  onUpdatePreferences?: (patch: {
    autoReplyEnabled?: boolean;
    autoReplyMessage?: string;
    bio?: string;
    displayName?: string;
  }) => Promise<{ ok: boolean; error?: string; nextDisplayNameChangeAt?: number | null } | void>;
  onSaveAppLock?: (cfg: {
    enabled: boolean;
    pin?: string;
    mode: "pin" | "biometric" | "both";
    onEveryOpen: boolean;
    webauthnCredentialId?: string | null;
  }) => Promise<boolean>;
  onOpenQRInvite?: () => void;
  onOpenDevConsole?: () => void;
  onOpenFeedback: () => void;
  onOpenProfileModal: () => void;
  onLogout: () => void;
}

export const SettingsTabView: React.FC<SettingsTabViewProps> = ({
  session,
  isDark,
  soundEnabled,
  selectedRingtone,
  browserNotifPermission,
  pushSubscribed,
  pushDeviceCounts,
  isIOS,
  isStandalone,
  onToggleTheme,
  onToggleSound,
  onSelectRingtone,
  onPreviewRingtone,
  onRequestBrowserNotif,
  onTriggerRingCheck,
  fullScreenIntentStatus,
  onRequestFullScreenIntent,
  onOpenVaultSetup,
  onSaveRecoveryBackup,
  onUpdateAvatar,
  onUpdatePreferences,
  onSaveAppLock,
  onOpenQRInvite,
  onOpenDevConsole,
  onOpenFeedback,
  onOpenProfileModal,
  onLogout,
}) => {
  const [recoveryPinInput, setRecoveryPinInput] = useState("");
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [ringCheckBusy, setRingCheckBusy] = useState(false);
  const [previewingId, setPreviewingId] = useState<RingtoneId | null>(null);
  const stopRingPreviewRef = useRef<(() => void) | null>(null);

  const [avatarBusy, setAvatarBusy] = useState(false);
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(Boolean(session.autoReplyEnabled));
  const [autoReplyMessage, setAutoReplyMessage] = useState(
    session.autoReplyMessage || "Jam jashtë linje tani. Do t'ju përgjigjem sapo të kthehem!"
  );
  const [prefBusy, setPrefBusy] = useState(false);

  const [appLockEnabled, setAppLockEnabled] = useState(Boolean(session.appLockEnabled));
  const [appLockMode, setAppLockMode] = useState<"pin" | "biometric" | "both">(
    session.appLockMode || "both"
  );
  const [appLockOnEveryOpen, setAppLockOnEveryOpen] = useState(
    session.appLockOnEveryOpen !== false
  );
  const [appLockPin, setAppLockPin] = useState("");
  const [appLockBusy, setAppLockBusy] = useState(false);

  useEffect(() => {
    setAutoReplyEnabled(Boolean(session.autoReplyEnabled));
    if (session.autoReplyMessage) setAutoReplyMessage(session.autoReplyMessage);
    setAppLockEnabled(Boolean(session.appLockEnabled));
    if (session.appLockMode) setAppLockMode(session.appLockMode);
    setAppLockOnEveryOpen(session.appLockOnEveryOpen !== false);
  }, [
    session.autoReplyEnabled,
    session.autoReplyMessage,
    session.appLockEnabled,
    session.appLockMode,
    session.appLockOnEveryOpen,
  ]);

  useEffect(() => {
    return () => {
      if (stopRingPreviewRef.current) {
        stopRingPreviewRef.current();
        stopRingPreviewRef.current = null;
      }
    };
  }, []);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !onUpdateAvatar) return;
    setAvatarBusy(true);
    try {
      const dataUrl = await compressAvatarFile(file, 256);
      await onUpdateAvatar(dataUrl);
    } finally {
      setAvatarBusy(false);
    }
  };

  return (
    <div className="flex h-full w-full flex-col bg-[var(--bg-panel)]">
      <div className="flex min-h-[60px] items-center justify-between border-b border-[var(--border-color)] bg-[var(--bg-header)] px-4 pt-[env(safe-area-inset-top)]">
        <h2 className="text-[19px] font-extrabold text-[var(--text-primary)]">Cilësimet</h2>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-teal)]">
          <ShieldCheck className="h-3.5 w-3.5" /> E2EE
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {/* Profile Header Card + Avatar Upload */}
        <div className="flex items-center gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-input-muted)]/60 p-3.5">
          <div className="relative shrink-0">
            <UserAvatar
              name={session.displayName}
              initials={session.initials}
              color={session.isDeveloper ? "#b45309" : "#008069"}
              avatarUrl={session.avatarUrl}
              size="lg"
            />
            {!session.isDeveloper && onUpdateAvatar && (
              <label
                title="Ndrysho foton e profilit"
                className="absolute -bottom-1 -right-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[var(--accent-green)] text-white shadow-sm hover:opacity-90"
              >
                <Camera className="h-3 w-3" />
                <input
                  type="file"
                  accept="image/*"
                  disabled={avatarBusy}
                  onChange={(e) => void handleAvatarChange(e)}
                  className="hidden"
                />
              </label>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-extrabold text-[var(--text-primary)]">
              {session.displayName}
            </div>
            <div className="truncate text-xs text-[var(--text-muted)]">
              {session.username} · {session.deviceId}
            </div>
            {!session.isDeveloper && session.avatarUrl && onUpdateAvatar && (
              <button
                type="button"
                disabled={avatarBusy}
                onClick={() => void onUpdateAvatar(null)}
                className="mt-1 text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
              >
                Hiq foton e profilit
              </button>
            )}
          </div>
          {session.isDeveloper && (
            <button
              type="button"
              onClick={onOpenDevConsole || onOpenProfileModal}
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-amber-600 px-2.5 text-xs font-bold text-white cursor-pointer"
            >
              <Shield className="h-3.5 w-3.5" /> Paneli DEV
            </button>
          )}
        </div>

        {/* QR Code Invite */}
        {!session.isDeveloper && onOpenQRInvite && (
          <button
            type="button"
            onClick={onOpenQRInvite}
            className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-[var(--border-color)] px-3.5 py-2.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5 text-xs font-semibold text-[var(--text-primary)]">
              <QrCode className="h-4 w-4 text-[var(--accent-teal)]" />
              Ftesa me QR Code & Link
            </span>
            <span className="text-xs font-bold text-[var(--accent-teal)]">Hap</span>
          </button>
        )}

        {/* Theme & Sounds */}
        <div className="divide-y divide-[var(--border-color)] rounded-2xl border border-[var(--border-color)] overflow-hidden">
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex min-h-[48px] w-full items-center justify-between px-3.5 py-2.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5 text-xs font-semibold text-[var(--text-primary)]">
              {isDark ? (
                <Sun className="h-4 w-4 text-[var(--accent-teal)]" />
              ) : (
                <Moon className="h-4 w-4 text-[var(--accent-teal)]" />
              )}
              Tema e pamjes
            </span>
            <span className="text-xs font-bold text-[var(--accent-teal)]">
              {isDark ? "Dark Mode" : "Light Mode"}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className="flex min-h-[48px] w-full items-center justify-between px-3.5 py-2.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5 text-xs font-semibold text-[var(--text-primary)]">
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-[var(--accent-teal)]" />
              ) : (
                <VolumeX className="h-4 w-4 text-[var(--text-muted)]" />
              )}
              Tingulli i njoftimeve & zilja
            </span>
            <span className="text-xs font-bold text-[var(--accent-teal)]">
              {soundEnabled ? "Aktiv" : "Pa zë"}
            </span>
          </button>
        </div>

        {/* App Lock Security (Face ID / Fingerprint / PIN) */}
        {!session.isDeveloper && onSaveAppLock && (
          <div className="rounded-2xl border border-[var(--border-color)] px-3.5 py-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Fingerprint className="h-4 w-4 text-[var(--accent-teal)] shrink-0" />
                <span>Kyçja e Aplikacionit (Face ID / Gjurmë / PIN)</span>
              </div>
              <input
                type="checkbox"
                checked={appLockEnabled}
                onChange={(e) => setAppLockEnabled(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-green)] cursor-pointer"
              />
            </div>

            {appLockEnabled && (
              <div className="space-y-2 pt-1 border-t border-[var(--border-color)]/60">
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "both", label: "Face ID + PIN" },
                      { id: "biometric", label: "Vetëm Biometri" },
                      { id: "pin", label: "Vetëm PIN" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setAppLockMode(m.id)}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                        appLockMode === m.id
                          ? "border-[var(--accent-green)] bg-[var(--accent-green)]/12 text-[var(--accent-teal)]"
                          : "border-[var(--border-color)] bg-[var(--bg-input-muted)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <label className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Kërko kyçjen në çdo hapje të aplikacionit</span>
                  <input
                    type="checkbox"
                    checked={appLockOnEveryOpen}
                    onChange={(e) => setAppLockOnEveryOpen(e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent-green)] cursor-pointer"
                  />
                </label>

                {appLockMode !== "biometric" && (
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    value={appLockPin}
                    onChange={(e) => setAppLockPin(e.target.value.replace(/\D/g, ""))}
                    placeholder="Vendos PIN të ri (4–8 shifra)"
                    className="min-h-[38px] w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-3 text-xs outline-none"
                  />
                )}

                <div className="flex gap-2">
                  {appLockMode !== "pin" && !session.webauthnCredentialId && (
                    <button
                      type="button"
                      disabled={appLockBusy}
                      onClick={async () => {
                        setAppLockBusy(true);
                        try {
                          const credId = await registerDeviceBiometric(
                            session.username,
                            session.displayName
                          );
                          if (credId) {
                            await onSaveAppLock({
                              enabled: true,
                              pin: appLockPin || undefined,
                              mode: appLockMode,
                              onEveryOpen: appLockOnEveryOpen,
                              webauthnCredentialId: credId,
                            });
                          }
                        } finally {
                          setAppLockBusy(false);
                        }
                      }}
                      className="flex-1 min-h-[38px] rounded-lg border border-[var(--accent-teal)] bg-[var(--accent-teal)]/10 px-2.5 text-xs font-bold text-[var(--accent-teal)] cursor-pointer"
                    >
                      Regjistro Face ID / Gjurmë
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={appLockBusy}
                    onClick={async () => {
                      setAppLockBusy(true);
                      try {
                        const ok = await onSaveAppLock({
                          enabled: appLockEnabled,
                          pin: appLockPin || undefined,
                          mode: appLockMode,
                          onEveryOpen: appLockOnEveryOpen,
                        });
                        if (ok) setAppLockPin("");
                      } finally {
                        setAppLockBusy(false);
                      }
                    }}
                    className="flex-1 min-h-[38px] rounded-lg bg-[var(--accent-green)] px-3 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {appLockBusy ? "..." : "Ruaj Kyçjen"}
                  </button>
                </div>
              </div>
            )}

            {!appLockEnabled && session.appLockEnabled && (
              <button
                type="button"
                disabled={appLockBusy}
                onClick={async () => {
                  setAppLockBusy(true);
                  try {
                    await onSaveAppLock({
                      enabled: false,
                      mode: appLockMode,
                      onEveryOpen: appLockOnEveryOpen,
                    });
                  } finally {
                    setAppLockBusy(false);
                  }
                }}
                className="w-full min-h-[36px] rounded-lg bg-rose-600/15 text-xs font-bold text-rose-600 dark:text-rose-400 cursor-pointer"
              >
                Çaktivizo Kyçjen e Aplikacionit
              </button>
            )}
          </div>
        )}

        {/* Offline Auto-Reply */}
        {!session.isDeveloper && onUpdatePreferences && (
          <div className="rounded-2xl border border-[var(--border-color)] px-3.5 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <MessageCircle className="h-4 w-4 text-[var(--accent-teal)] shrink-0" />
                <span>Përgjigje automatike kur je jashtë linje</span>
              </div>
              <input
                type="checkbox"
                checked={autoReplyEnabled}
                onChange={(e) => setAutoReplyEnabled(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-green)] cursor-pointer"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={autoReplyMessage}
                onChange={(e) => setAutoReplyMessage(e.target.value)}
                placeholder="Mesazhi automatik kur je offline..."
                className="min-h-[38px] flex-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-3 text-xs outline-none"
              />
              <button
                type="button"
                disabled={prefBusy}
                onClick={async () => {
                  setPrefBusy(true);
                  try {
                    await onUpdatePreferences({
                      autoReplyEnabled,
                      autoReplyMessage: autoReplyMessage.trim(),
                    });
                  } finally {
                    setPrefBusy(false);
                  }
                }}
                className="min-h-[38px] rounded-lg bg-[var(--accent-teal)] px-3 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                {prefBusy ? "..." : "Ruaj"}
              </button>
            </div>
          </div>
        )}

        {/* 5 Ringtones Picker */}
        <div className="rounded-2xl border border-[var(--border-color)] overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[var(--bg-input-muted)]/60 border-b border-[var(--border-color)]">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Music className="h-4 w-4 text-[var(--accent-teal)] shrink-0" />
              <span>Zilja e thirrjeve</span>
            </div>
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              {RINGTONE_OPTIONS.find((r) => r.id === selectedRingtone)?.name}
            </span>
          </div>
          <div className="divide-y divide-[var(--border-color)]">
            {RINGTONE_OPTIONS.map((opt) => {
              const isSelected = selectedRingtone === opt.id;
              const isPlaying = previewingId === opt.id;
              return (
                <div
                  key={opt.id}
                  className={`flex items-center justify-between gap-2 px-3 py-2 transition-colors ${
                    isSelected ? "bg-emerald-500/8" : "hover:bg-[var(--bg-hover)]/60"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectRingtone(opt.id);
                      if (stopRingPreviewRef.current) {
                        stopRingPreviewRef.current();
                        stopRingPreviewRef.current = null;
                      }
                      setPreviewingId(opt.id);
                      stopRingPreviewRef.current = onPreviewRingtone(opt.id, () => {
                        stopRingPreviewRef.current = null;
                        setPreviewingId(null);
                      });
                    }}
                    className="flex min-h-[40px] flex-1 items-center gap-2.5 text-left cursor-pointer"
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        isSelected
                          ? "border-[var(--accent-green)] bg-[var(--accent-green)] text-white"
                          : "border-[var(--border-color)]"
                      }`}
                    >
                      {isSelected && <Check className="h-3 w-3" />}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold leading-tight text-[var(--text-primary)]">
                        {opt.name}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {opt.subtitle}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (isPlaying && stopRingPreviewRef.current) {
                        stopRingPreviewRef.current();
                        stopRingPreviewRef.current = null;
                        setPreviewingId(null);
                        return;
                      }
                      if (stopRingPreviewRef.current) {
                        stopRingPreviewRef.current();
                        stopRingPreviewRef.current = null;
                      }
                      setPreviewingId(opt.id);
                      stopRingPreviewRef.current = onPreviewRingtone(opt.id, () => {
                        stopRingPreviewRef.current = null;
                        setPreviewingId(null);
                      });
                    }}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    {isPlaying ? (
                      <>
                        <Square className="h-3 w-3 fill-current text-[var(--accent-green)]" />
                        <span>Ndalo</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3 fill-current text-[var(--accent-teal)]" />
                        <span>Dëgjo</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Hidden Vault & Push Notifications */}
        {!session.isDeveloper && (
          <div className="flex min-h-[54px] items-center justify-between gap-2 rounded-2xl border border-[var(--border-color)] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 text-xs font-semibold">
              <Lock className="h-4 w-4 text-[var(--accent-teal)] shrink-0" />
              <div>
                <div>Kasaforta e Bisedave të Fshehura</div>
                <div className="text-[11px] font-normal text-[var(--text-muted)]">
                  {session.hasVaultPin
                    ? `PIN aktiv${session.webauthnCredentialId ? " + Face ID / Gjurmë Gishti" : ""}`
                    : "Vendos PIN / Biometri për bisedat private"}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenVaultSetup}
              className="min-h-[38px] shrink-0 rounded-lg bg-[var(--accent-teal)] px-3 text-xs font-bold text-white cursor-pointer"
            >
              {session.hasVaultPin ? "Menaxho" : "Konfiguro"}
            </button>
          </div>
        )}

        <div className="rounded-2xl border border-[var(--border-color)] px-3.5 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-xs font-semibold">
              <Bell className="h-4 w-4 text-[var(--accent-teal)] shrink-0" />
              Thirrje kur telefoni është i kyçur
            </span>
            {isIOS && !isStandalone && (pushDeviceCounts?.nativeDevices || 0) === 0 ? (
              <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                Shto në Home Screen
              </span>
            ) : (browserNotifPermission === "granted" && pushSubscribed) ||
              (pushDeviceCounts?.nativeDevices || 0) > 0 ? (
              <span className="text-xs font-bold text-[var(--accent-green)]">Aktiv & Gati ✓</span>
            ) : browserNotifPermission === "denied" ? (
              <span className="text-[11px] font-semibold text-red-500">E bllokuar</span>
            ) : browserNotifPermission === "unsupported" ? (
              <span className="text-xs text-[var(--text-muted)]">Nuk suportohet</span>
            ) : (
              <button
                type="button"
                onClick={onRequestBrowserNotif}
                className="min-h-[36px] rounded-lg bg-[var(--accent-teal)] px-3 text-xs font-bold text-white cursor-pointer"
              >
                {browserNotifPermission === "granted" ? "Sinkronizo" : "Aktivizo"}
              </button>
            )}
          </div>

          {!session.isDeveloper && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-color)]/60">
              <span className="text-[11px] text-[var(--text-muted)]">
                Pajisje aktive:{" "}
                <strong>{pushDeviceCounts?.webDevices || 0} Web/PWA</strong> ·{" "}
                <strong>{pushDeviceCounts?.nativeDevices || 0} Native</strong>
              </span>
              {onTriggerRingCheck && (
                <button
                  type="button"
                  disabled={
                    ringCheckBusy ||
                    (!pushSubscribed &&
                      (pushDeviceCounts?.webDevices || 0) === 0 &&
                      (pushDeviceCounts?.nativeDevices || 0) === 0)
                  }
                  onClick={async () => {
                    setRingCheckBusy(true);
                    try {
                      await onTriggerRingCheck();
                    } finally {
                      setRingCheckBusy(false);
                    }
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-45 cursor-pointer"
                >
                  <Phone className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
                  {ringCheckBusy ? "Duke dërguar..." : "Provo zilen në Lock Screen (5s)"}
                </button>
              )}
            </div>
          )}

          {fullScreenIntentStatus?.needsPermission && onRequestFullScreenIntent && (
            <div className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 space-y-2">
              <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 leading-snug">
                Android {fullScreenIntentStatus.androidSdk >= 34 ? "14+" : ""} kërkon lejen "Full screen intents" që zilja e thirrjes të hapet në ekran të plotë kur telefoni është i kyçur.
              </div>
              <button
                type="button"
                onClick={() => void onRequestFullScreenIntent()}
                className="w-full min-h-[36px] rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700 cursor-pointer"
              >
                Lejo zilen Full-Screen në Lock Screen (Android 14+)
              </button>
            </div>
          )}
        </div>

        {/* E2EE Backup */}
        {!session.isDeveloper && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (recoveryPinInput.trim().length < 4) return;
              setRecoveryBusy(true);
              try {
                const ok = await onSaveRecoveryBackup(recoveryPinInput.trim());
                if (ok) setRecoveryPinInput("");
              } finally {
                setRecoveryBusy(false);
              }
            }}
            className="rounded-2xl border border-[var(--border-color)] px-3.5 py-3 space-y-2"
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              <KeyRound className="h-4 w-4 text-[var(--accent-teal)] shrink-0" />
              <span>Backup i Çelësave E2EE</span>
            </div>
            <div className="flex gap-2">
              <input
                type="password"
                value={recoveryPinInput}
                onChange={(e) => setRecoveryPinInput(e.target.value)}
                placeholder="Kodi i rikuperimit (min 4 karaktere)"
                minLength={4}
                className="min-h-[40px] flex-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-3 text-xs outline-none"
              />
              <button
                type="submit"
                disabled={recoveryBusy || recoveryPinInput.trim().length < 4}
                className="min-h-[40px] rounded-lg bg-[var(--accent-green)] px-3.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                {recoveryBusy ? "..." : "Ruaj"}
              </button>
            </div>
          </form>
        )}

        <PWAInstallButton variant="full" />

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onOpenFeedback}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-3 text-xs font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <MessageSquarePlus className="h-4 w-4 text-[var(--accent-teal)]" /> Feedback
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/15 cursor-pointer"
          >
            <LogOut className="h-4 w-4" /> Dil (Log Out)
          </button>
        </div>
      </div>
    </div>
  );
};
