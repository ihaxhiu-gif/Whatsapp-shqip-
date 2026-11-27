import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  Ban,
  Bell,
  CalendarClock,
  Camera,
  Check,
  CircleDashed,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  Fingerprint,
  Flag,
  Folder,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  Maximize2,
  MessageCircle,
  MessageSquarePlus,
  Minimize2,
  Music,
  Pause,
  Phone,
  Play,
  QrCode,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  Square,
  Star,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  ChatMessage,
  ChatRoom,
  DirectoryUser,
  DisappearMode,
  FeedbackItem,
  GroupRole,
  ScheduledCallItem,
  StoryItem,
  UserSession,
} from "../types.ts";
import { computeSafetyNumber, computeShortVerificationCode } from "../crypto/e2ee.ts";
import {
  createDefaultGroupRoles,
  hasBitmaskPermission,
  hasGroupPermission,
  PERM_CAN_ADD_MEMBERS,
  PERM_CAN_MANAGE_ROLES,
  PERMISSION_DEFINITIONS,
} from "../utils/permissions.ts";
import { getCachedDecryptedMediaUrl, resolveDecryptedMediaUrl } from "../utils/mediaCache.ts";
import { PWAInstallButton } from "./PWAInstallModal.tsx";
import { RINGTONE_OPTIONS, type RingtoneId } from "../utils/sound.ts";
import { UserAvatar } from "./UserAvatar.tsx";
import { compressAvatarFile } from "../utils/avatarHelper.ts";
import { registerDeviceBiometric } from "../utils/biometrics.ts";
import { extractChatLinks, getMessagePreview } from "../utils/chatHelpers.ts";
import type { RichStoryPayload } from "./WhatsAppTabViews.tsx";

const DISAPPEAR_MODE_OPTIONS: Array<{ id: DisappearMode; label: string }> = [
  { id: "never", label: "Mos u fshi kurrë" },
  { id: "1m", label: "1 minutë" },
  { id: "1h", label: "1 orë" },
  { id: "12h", label: "12 orë" },
  { id: "24h", label: "24 orë" },
  { id: "7d", label: "7 ditë" },
];

const FOLDER_OPTIONS_MODAL: Array<{
  id: "" | "familje" | "pune" | "miq" | "rendesishme";
  label: string;
}> = [
  { id: "", label: "Asnjë dosje" },
  { id: "familje", label: "Familje" },
  { id: "pune", label: "Punë" },
  { id: "miq", label: "Miq" },
  { id: "rendesishme", label: "Të rëndësishme" },
];

/* ---------------- STORIES MODAL ---------------- */
interface StoriesModalProps {
  open: boolean;
  stories: StoryItem[];
  myUsername?: string;
  onClose: () => void;
  onPublishStory: (payload: RichStoryPayload | string) => Promise<void> | void;
  onCommentStory?: (storyId: string, text: string) => Promise<void>;
  onVoteStoryPoll?: (storyId: string, optionId: string) => Promise<void>;
}

export const StoriesModal: React.FC<StoriesModalProps> = ({
  open,
  stories,
  myUsername = "",
  onClose,
  onPublishStory,
  onCommentStory,
  onVoteStoryPoll,
}) => {
  const [text, setText] = useState("");
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  if (!open) return null;

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onPublishStory({ text: text.trim(), mediaType: "text" });
    setText("");
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0b141a]/65 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-5 text-[var(--text-primary)] shadow-[var(--shadow-soft)] max-h-[85dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[17px] font-extrabold">Statuset (24h)</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-3.5 flex flex-col gap-2.5">
          {stories.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Nuk ka statuse ende.</p>
          ) : (
            stories.map((st) => {
              const totalVotes = st.pollData
                ? st.pollData.options.reduce((a, o) => a + o.votes.length, 0)
                : 0;
              return (
                <div
                  key={st.id}
                  className="rounded-[12px] border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-3 py-2.5 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <UserAvatar
                      name={st.author}
                      initials={st.author.slice(0, 2).toUpperCase()}
                      color="#008069"
                      avatarUrl={st.avatarUrl}
                      size="xs"
                    />
                    <div className="text-xs font-bold text-[var(--accent-teal)]">
                      {st.author}{" "}
                      <span className="font-normal text-[var(--text-muted)]">· {st.time}</span>
                    </div>
                  </div>
                  {st.mediaType === "photo" && st.mediaUrl && (
                    <img src={st.mediaUrl} alt={st.author} className="max-h-52 w-full rounded-lg object-cover" />
                  )}
                  {st.mediaType === "video" && st.mediaUrl && (
                    <video src={st.mediaUrl} controls playsInline className="max-h-52 w-full rounded-lg bg-black" />
                  )}
                  {st.mediaType === "music" && st.musicTitle && (
                    <div className="flex items-center gap-2 rounded-lg bg-[#008069] px-2.5 py-2 text-xs font-bold text-white">
                      <Music className="h-4 w-4 shrink-0" />
                      <span className="truncate">{st.musicTitle}{st.musicArtist ? ` · ${st.musicArtist}` : ""}</span>
                    </div>
                  )}
                  {st.text && <div className="text-[13.5px]">{st.text}</div>}
                  {st.pollData && (
                    <div className="space-y-1">
                      <div className="text-xs font-bold">{st.pollData.question}</div>
                      {st.pollData.options.map((opt) => {
                        const pct = totalVotes > 0 ? Math.round((opt.votes.length / totalVotes) * 100) : 0;
                        const voted = myUsername ? opt.votes.includes(myUsername) : false;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => void onVoteStoryPoll?.(st.id, opt.id)}
                            className={`flex w-full items-center justify-between rounded-md border px-2 py-1 text-xs cursor-pointer ${
                              voted ? "border-[var(--accent-green)] bg-[var(--accent-green)]/15 font-bold" : "border-[var(--border-color)]"
                            }`}
                          >
                            <span>{opt.text}</span>
                            <span className="tabular-nums">{pct}%</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {(st.comments || []).length > 0 && (
                    <div className="space-y-1 border-t border-[var(--border-color)]/60 pt-1.5 text-[11px]">
                      {(st.comments || []).map((c) => (
                        <div key={c.id}>
                          <strong>{c.displayName}:</strong> {c.text}
                        </div>
                      ))}
                    </div>
                  )}
                  {onCommentStory && (
                    <div className="flex gap-1.5 pt-1">
                      <input
                        type="text"
                        value={commentInputs[st.id] || ""}
                        onChange={(e) =>
                          setCommentInputs((p) => ({ ...p, [st.id]: e.target.value }))
                        }
                        placeholder="Komento..."
                        className="flex-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2.5 py-1 text-xs outline-none"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const v = (commentInputs[st.id] || "").trim();
                          if (!v) return;
                          await onCommentStory(st.id, v);
                          setCommentInputs((p) => ({ ...p, [st.id]: "" }));
                        }}
                        className="rounded-lg bg-[var(--accent-teal)] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                      >
                        Dërgo
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={handlePublish} className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Shkruaj një status të ri..."
            className="flex-1 rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-green)]"
          />
          <button
            type="submit"
            className="rounded-[10px] bg-[var(--accent-green)] px-4 text-sm font-bold text-white hover:opacity-90 cursor-pointer"
          >
            Posto
          </button>
        </form>
      </div>
    </div>
  );
};

/* ---------------- CREATE GROUP MODAL ---------------- */
interface CreateGroupModalProps {
  open: boolean;
  myUsername: string;
  chats: ChatRoom[];
  directoryUsers: DirectoryUser[];
  onClose: () => void;
  onCreateGroup: (name: string, members: string[], disappearMode: DisappearMode) => Promise<void>;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  open,
  myUsername,
  chats,
  directoryUsers,
  onClose,
  onCreateGroup,
}) => {
  const [groupName, setGroupName] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [disappearMode, setDisappearMode] = useState<DisappearMode>("never");
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const acceptedDmPeerSet = new Set<string>();
  for (const c of chats) {
    if (!c.isGroup && (!c.requestStatus || c.requestStatus === "accepted")) {
      for (const p of c.participants) {
        if (p !== myUsername && p !== "@developer") {
          acceptedDmPeerSet.add(p);
        }
      }
    }
  }

  const candidates = directoryUsers.filter((u) => {
    if (u.username === "@developer" || u.username === myUsername || u.isBanned) return false;
    if (!acceptedDmPeerSet.has(u.username)) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q);
  });

  const toggleMember = (uname: string) => {
    setSelected((prev) =>
      prev.includes(uname) ? prev.filter((x) => x !== uname) : [...prev, uname]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (groupName.trim().length < 2 || selected.length === 0) return;
    setSubmitting(true);
    try {
      await onCreateGroup(groupName.trim(), selected, disappearMode);
      setGroupName("");
      setQuery("");
      setSelected([]);
      setDisappearMode("never");
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0b141a]/65 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-5 text-[var(--text-primary)] shadow-[var(--shadow-soft)] max-h-[88dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[var(--accent-teal)]" />
            <h3 className="text-[17px] font-extrabold">Krijo Grup të Ri E2EE</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Emri i grupit (krijohet me Tema & Dhoma Zëri)
            </label>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="p.sh. Ekipi i Projektit"
              required
              className="w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-green)]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Fshirja automatike e mesazheve të grupit
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {DISAPPEAR_MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDisappearMode(opt.id)}
                  className={`rounded-xl border px-2 py-2 text-xs font-bold cursor-pointer ${
                    disappearMode === opt.id
                      ? "border-[var(--accent-green)] bg-[var(--accent-green)]/12 text-[var(--accent-teal)]"
                      : "border-[var(--border-color)] bg-[var(--bg-input-muted)] text-[var(--text-secondary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Zgjidh anëtarët ({selected.length} të zgjedhur)
            </label>
            <div className="mb-2 flex items-center gap-2 rounded-[10px] bg-[var(--bg-input-muted)] px-3 py-1.5">
              <Search className="h-4 w-4 text-[var(--text-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Kërko përdorues..."
                className="w-full bg-transparent text-xs text-[var(--text-primary)] outline-none"
              />
            </div>
            <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-[var(--border-color)] p-2">
              {candidates.length === 0 ? (
                <div className="py-4 px-2 text-center text-xs text-[var(--text-muted)]">
                  Mund të shtosh në grup vetëm kontakte me të cilët ke bisedë aktive të pranuar.
                </div>
              ) : (
                candidates.map((u) => {
                  const isPicked = selected.includes(u.username);
                  return (
                    <button
                      key={u.username}
                      type="button"
                      onClick={() => toggleMember(u.username)}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                        isPicked ? "bg-[var(--accent-green)]/12" : "hover:bg-[var(--bg-hover)]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                          style={{ backgroundColor: u.color || "#008069" }}
                        >
                          {u.initials}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold">{u.name}</div>
                          <div className="truncate text-[11px] text-[var(--text-muted)]">
                            {u.username}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                          isPicked
                            ? "border-[var(--accent-green)] bg-[var(--accent-green)] text-white"
                            : "border-[var(--border-color)]"
                        }`}
                      >
                        {isPicked && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || groupName.trim().length < 2 || selected.length === 0}
            className="w-full rounded-xl bg-[var(--accent-green)] px-4 py-2.5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "Duke krijuar grupin..." : "Krijo Grupin"}
          </button>
        </form>
      </div>
    </div>
  );
};

/* ---------------- NEW CHAT REQUEST MODAL (PICK 12H VS NEVER) ---------------- */
interface NewChatRequestModalProps {
  targetUser: DirectoryUser | null;
  onClose: () => void;
  onConfirm: (user: DirectoryUser, disappearMode: DisappearMode) => Promise<void>;
}

export const NewChatRequestModal: React.FC<NewChatRequestModalProps> = ({
  targetUser,
  onClose,
  onConfirm,
}) => {
  const [disappearMode, setDisappearMode] = useState<DisappearMode>("never");
  const [sending, setSending] = useState(false);

  if (!targetUser) return null;

  const handleSendReq = async () => {
    setSending(true);
    try {
      await onConfirm(targetUser, disappearMode);
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-[#0b141a]/65 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[420px] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-5 text-[var(--text-primary)] shadow-[var(--shadow-soft)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[16px] font-extrabold">Dërgo Kërkesë Bisede</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-3.5 flex items-center gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] p-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
            style={{ backgroundColor: targetUser.color || "#008069" }}
          >
            {targetUser.initials}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold">{targetUser.name}</div>
            <div className="truncate text-xs text-[var(--accent-teal)]">{targetUser.username}</div>
          </div>
        </div>

        <p className="mb-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          Personi tjetër do të marrë një kërkesë dhe mund të zgjedhë nëse të pranon apo të refuzon
          bisedën me ty.
        </p>

        <div className="mb-4">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)]">
            <Clock className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
            Sa kohë të ruhen mesazhet në këtë bisedë?
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {DISAPPEAR_MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDisappearMode(opt.id)}
                className={`rounded-xl border px-2 py-2 text-xs font-bold cursor-pointer ${
                  disappearMode === opt.id
                    ? "border-[var(--accent-green)] bg-[var(--accent-green)]/12 text-[var(--accent-teal)]"
                    : "border-[var(--border-color)] bg-[var(--bg-input-muted)] text-[var(--text-secondary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-3 py-2 text-xs font-bold cursor-pointer"
          >
            Anulo
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={handleSendReq}
            className="flex-1 rounded-xl bg-[var(--accent-green)] px-3 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {sending ? "Duke dërguar..." : "Dërgo Kërkesë"}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------------- FEEDBACK MODAL ---------------- */
interface FeedbackModalProps {
  open: boolean;
  isDeveloper: boolean;
  feedbacks: FeedbackItem[];
  onClose: () => void;
  onSubmitFeedback: (category: FeedbackItem["category"], message: string) => Promise<void>;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  open,
  isDeveloper,
  feedbacks,
  onClose,
  onSubmitFeedback,
}) => {
  const [category, setCategory] = useState<FeedbackItem["category"]>("Sugjerim");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 3) return;
    setSending(true);
    try {
      await onSubmitFeedback(category, message.trim());
      setMessage("");
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-[#0b141a]/65 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-5 text-[var(--text-primary)] shadow-[var(--shadow-soft)] max-h-[88dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="h-5 w-5 text-[var(--accent-teal)]" />
            <h3 className="text-[17px] font-extrabold">
              {isDeveloper ? "Feedback-et e Përdoruesve (DEV)" : "Dërgo Feedback"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isDeveloper && (
          <div className="mb-4 max-h-60 space-y-2 overflow-y-auto rounded-xl border border-amber-600/30 bg-amber-500/8 p-3">
            {feedbacks.length === 0 ? (
              <div className="text-xs text-[var(--text-muted)]">Ende nuk ka feedback nga përdoruesit.</div>
            ) : (
              feedbacks.map((fb) => (
                <div
                  key={fb.id}
                  className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-panel)] p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[var(--accent-teal)]">
                      {fb.displayName} ({fb.username})
                    </span>
                    <span className="rounded bg-[var(--bg-input-muted)] px-1.5 py-0.5 text-[10px] font-semibold">
                      {fb.category} · {fb.time}
                    </span>
                  </div>
                  <p className="mt-1 text-[var(--text-primary)]">{fb.message}</p>
                </div>
              ))
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
              Kategoria
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(["Sugjerim", "Problem", "Përmirësim"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-xl border px-2 py-2 text-xs font-bold cursor-pointer ${
                    category === cat
                      ? "border-[var(--accent-green)] bg-[var(--accent-green)]/12 text-[var(--accent-teal)]"
                      : "border-[var(--border-color)] bg-[var(--bg-input-muted)] text-[var(--text-secondary)]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              Mesazhi yt
            </label>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Shkruaj mendimin, problemin ose sugjerimin tënd..."
              required
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)] p-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-green)]"
            />
          </div>

          <button
            type="submit"
            disabled={sending || message.trim().length < 3}
            className="w-full rounded-xl bg-[var(--accent-green)] px-4 py-2.5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {sending ? "Duke dërguar..." : "Dërgo Feedback"}
          </button>
        </form>
      </div>
    </div>
  );
};

/* ---------------- PROFILE & DEVICE MODAL ---------------- */
interface ProfileModalProps {
  open: boolean;
  session: UserSession;
  soundEnabled: boolean;
  selectedRingtone: RingtoneId;
  browserNotifPermission: NotificationPermission | "unsupported";
  pushSubscribed: boolean;
  pushDeviceCounts?: { webDevices: number; nativeDevices: number };
  isIOS: boolean;
  isStandalone: boolean;
  deviceRegistry?: Record<string, string>;
  directoryUsers: DirectoryUser[];
  onClose: () => void;
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onSelectRingtone: (id: RingtoneId) => void;
  onPreviewRingtone: (id: RingtoneId, onEnded?: () => void) => () => void;
  onRequestBrowserNotif: () => void;
  onTriggerRingCheck?: () => Promise<void>;
  fullScreenIntentStatus?: { granted: boolean; needsPermission: boolean; androidSdk: number } | null;
  onRequestFullScreenIntent?: () => Promise<void>;
  onOpenStories: () => void;
  onOpenFeedback: () => void;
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
  onDevBanUser: (username: string, reason: string) => Promise<void>;
  onDevUnbanUser: (username: string) => Promise<void>;
  onDevResetDevice: (username: string) => Promise<void>;
  onLogout: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  session,
  soundEnabled,
  selectedRingtone,
  browserNotifPermission,
  pushSubscribed,
  pushDeviceCounts,
  isIOS,
  isStandalone,
  deviceRegistry,
  directoryUsers,
  onClose,
  onToggleTheme,
  onToggleSound,
  onSelectRingtone,
  onPreviewRingtone,
  onRequestBrowserNotif,
  onTriggerRingCheck,
  fullScreenIntentStatus,
  onRequestFullScreenIntent,
  onOpenStories,
  onOpenFeedback,
  onOpenVaultSetup,
  onSaveRecoveryBackup,
  onUpdateAvatar,
  onUpdatePreferences,
  onSaveAppLock,
  onOpenQRInvite,
  onOpenDevConsole,
  onDevBanUser,
  onDevUnbanUser,
  onDevResetDevice,
  onLogout,
}) => {
  const [recoveryPinInput, setRecoveryPinInput] = useState("");
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [ringCheckBusy, setRingCheckBusy] = useState(false);
  const [banTarget, setBanTarget] = useState<string | null>(null);
  const [banReason, setBanReason] = useState("");
  const [devBusyUser, setDevBusyUser] = useState<string | null>(null);
  const [previewingId, setPreviewingId] = useState<RingtoneId | null>(null);
  const stopRingPreviewRef = React.useRef<(() => void) | null>(null);

  const [avatarBusy, setAvatarBusy] = useState(false);
  const [displayNameDraft, setDisplayNameDraft] = useState(session.displayName);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameFeedback, setNameFeedback] = useState<{ ok: boolean; text: string } | null>(null);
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
    setDisplayNameDraft(session.displayName);
    setNameFeedback(null);
  }, [session.displayName, open]);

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
    if (!open && stopRingPreviewRef.current) {
      stopRingPreviewRef.current();
      stopRingPreviewRef.current = null;
      setPreviewingId(null);
    }
    return () => {
      if (stopRingPreviewRef.current) {
        stopRingPreviewRef.current();
        stopRingPreviewRef.current = null;
      }
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0b141a]/65 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[480px] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-5 text-[var(--text-primary)] shadow-[var(--shadow-soft)] max-h-[88dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3.5 flex items-center justify-between">
          <h3 className="text-[17px] font-extrabold">Profili & Pajisja</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-3.5 flex items-center gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] p-3.5 text-[12.5px]">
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
                title="Ngarko foto profili"
                className="absolute -bottom-1 -right-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[var(--accent-green)] text-white shadow-sm"
              >
                <Camera className="h-3 w-3" />
                <input
                  type="file"
                  accept="image/*"
                  disabled={avatarBusy}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    setAvatarBusy(true);
                    try {
                      const d = await compressAvatarFile(file, 256);
                      await onUpdateAvatar(d);
                    } finally {
                      setAvatarBusy(false);
                    }
                  }}
                  className="hidden"
                />
              </label>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="truncate font-bold text-sm">
              {session.displayName} ({session.username})
            </div>
            <div className="text-[11.5px] text-[var(--text-muted)]">
              Device ID: <span className="font-mono-tabular">{session.deviceId}</span>
            </div>
            <div className="text-[11.5px] text-[var(--text-muted)]">
              Enkriptimi: ECDH P-256 + AES-256-GCM
            </div>
            {!session.isDeveloper && session.avatarUrl && onUpdateAvatar && (
              <button
                type="button"
                disabled={avatarBusy}
                onClick={() => void onUpdateAvatar(null)}
                className="text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
              >
                Hiq foton e profilit
              </button>
            )}
          </div>
        </div>

        {!session.isDeveloper && onUpdatePreferences && (() => {
          const nextAllowedAt =
            session.nextDisplayNameChangeAt ??
            (session.displayNameChangedAt
              ? session.displayNameChangedAt + 30 * 24 * 60 * 60 * 1000
              : null);
          const remainingMs = nextAllowedAt ? nextAllowedAt - Date.now() : 0;
          const cooldownDays =
            remainingMs > 0 ? Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000))) : 0;
          const trimmedDraft = displayNameDraft.trim();
          const canSaveName =
            cooldownDays === 0 &&
            !nameBusy &&
            trimmedDraft.length >= 2 &&
            trimmedDraft !== session.displayName;
          return (
            <div className="mb-3 rounded-xl border border-[var(--border-color)] px-3 py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                  <Edit3 className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
                  Emri në Aplikacion
                </span>
                <span className="text-[10.5px] font-semibold text-[var(--text-muted)]">
                  {cooldownDays > 0 ? `Pas ${cooldownDays} ditësh` : "1 herë në 30 ditë"}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={displayNameDraft}
                  maxLength={60}
                  disabled={cooldownDays > 0 || nameBusy}
                  onChange={(e) => setDisplayNameDraft(e.target.value)}
                  placeholder="Emri yt i shfaqur..."
                  className="flex-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs outline-none disabled:opacity-60"
                />
                <button
                  type="button"
                  disabled={!canSaveName}
                  onClick={async () => {
                    if (!canSaveName) return;
                    setNameBusy(true);
                    setNameFeedback(null);
                    try {
                      const res = await onUpdatePreferences({ displayName: trimmedDraft });
                      if (res && res.ok === false) {
                        setNameFeedback({
                          ok: false,
                          text: res.error || "Ndryshimi i emrit nuk u lejua.",
                        });
                      } else {
                        setNameFeedback({
                          ok: true,
                          text: "Emri u ndryshua me sukses! Ndryshimi tjetër mund të bëhet pas 30 ditësh.",
                        });
                      }
                    } finally {
                      setNameBusy(false);
                    }
                  }}
                  className="rounded-lg bg-[var(--accent-teal)] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-45 cursor-pointer"
                >
                  {nameBusy ? "..." : "Ruaj Emrin"}
                </button>
              </div>
              {cooldownDays > 0 && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  Mund ta ndryshosh emrin përsëri pas {cooldownDays} ditësh.
                </p>
              )}
              {nameFeedback && (
                <p
                  className={`text-[11px] font-semibold ${
                    nameFeedback.ok
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-red-600 dark:text-red-400"
                  }`}
                >
                  {nameFeedback.text}
                </p>
              )}
            </div>
          );
        })()}

        {session.isDeveloper && onOpenDevConsole && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenDevConsole();
            }}
            className="mb-3.5 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-amber-700 cursor-pointer"
          >
            <Shield className="h-4 w-4" /> Hap Panelin e Plotë Admin (DEV)
          </button>
        )}

        {!session.isDeveloper && onOpenQRInvite && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenQRInvite();
            }}
            className="mb-3 flex w-full items-center justify-between rounded-xl border border-[var(--border-color)] px-3 py-2.5 text-xs font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <QrCode className="h-4 w-4 text-[var(--accent-teal)]" /> Ftesa me QR Code & Link
            </span>
            <span className="font-bold text-[var(--accent-teal)]">Hap</span>
          </button>
        )}

        {!session.isDeveloper && onSaveAppLock && (
          <div className="mb-3 rounded-xl border border-[var(--border-color)] px-3 py-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold">
                <Fingerprint className="h-4 w-4 text-[var(--accent-teal)]" />
                Kyçja e Aplikacionit (Face ID / Gjurmë / PIN)
              </span>
              <input
                type="checkbox"
                checked={appLockEnabled}
                onChange={(e) => setAppLockEnabled(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-green)] cursor-pointer"
              />
            </div>
            {appLockEnabled && (
              <div className="space-y-2 border-t border-[var(--border-color)]/60 pt-2">
                <div className="grid grid-cols-3 gap-1">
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
                      className={`rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer ${
                        appLockMode === m.id
                          ? "border-[var(--accent-green)] bg-[var(--accent-green)]/12 text-[var(--accent-teal)]"
                          : "border-[var(--border-color)] bg-[var(--bg-input-muted)]"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <label className="flex items-center justify-between text-[11.5px] text-[var(--text-secondary)]">
                  <span>Kërko kyçje në çdo hapje të app-it</span>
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
                    placeholder="PIN (4–8 shifra)"
                    className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs outline-none"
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
                      className="flex-1 rounded-lg border border-[var(--accent-teal)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--accent-teal)] cursor-pointer"
                    >
                      Regjistro Biometri
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={appLockBusy}
                    onClick={async () => {
                      setAppLockBusy(true);
                      try {
                        const ok = await onSaveAppLock({
                          enabled: true,
                          pin: appLockPin || undefined,
                          mode: appLockMode,
                          onEveryOpen: appLockOnEveryOpen,
                        });
                        if (ok) setAppLockPin("");
                      } finally {
                        setAppLockBusy(false);
                      }
                    }}
                    className="flex-1 rounded-lg bg-[var(--accent-green)] px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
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
                onClick={() =>
                  void onSaveAppLock({
                    enabled: false,
                    mode: appLockMode,
                    onEveryOpen: appLockOnEveryOpen,
                  })
                }
                className="w-full rounded-lg bg-rose-600/15 py-1.5 text-[11px] font-bold text-rose-600 cursor-pointer"
              >
                Çaktivizo Kyçjen
              </button>
            )}
          </div>
        )}

        {!session.isDeveloper && onUpdatePreferences && (
          <div className="mb-3 rounded-xl border border-[var(--border-color)] px-3 py-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold">
                <MessageCircle className="h-4 w-4 text-[var(--accent-teal)]" />
                Përgjigje automatike Offline
              </span>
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
                placeholder="Mesazhi automatik kur je jashtë linje..."
                className="flex-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs outline-none"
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
                className="rounded-lg bg-[var(--accent-teal)] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                {prefBusy ? "..." : "Ruaj"}
              </button>
            </div>
          </div>
        )}

        <div className="mb-4 space-y-2">
          <div className="flex items-center justify-between rounded-xl border border-[var(--border-color)] px-3 py-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold">
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-[var(--accent-teal)]" />
              ) : (
                <VolumeX className="h-4 w-4 text-[var(--text-muted)]" />
              )}
              <span>Tingulli i njoftimeve & zilja</span>
            </div>
            <button
              type="button"
              onClick={onToggleSound}
              className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              {soundEnabled ? "Aktiv" : "Pa zë"}
            </button>
          </div>

          <div className="rounded-xl border border-[var(--border-color)] overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-[var(--bg-input-muted)]/60 border-b border-[var(--border-color)]">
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
                      className="flex min-h-[38px] flex-1 items-center gap-2.5 text-left cursor-pointer"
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
                      aria-label={isPlaying ? `Ndalo ${opt.name}` : `Dëgjo ${opt.name}`}
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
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

          {!session.isDeveloper && (
            <div className="flex items-center justify-between rounded-xl border border-[var(--border-color)] px-3 py-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold">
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
                onClick={() => {
                  onClose();
                  onOpenVaultSetup();
                }}
                className="shrink-0 rounded-lg bg-[var(--accent-teal)] px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
              >
                {session.hasVaultPin ? "Menaxho" : "Konfiguro"}
              </button>
            </div>
          )}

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
              className="rounded-xl border border-[var(--border-color)] px-3 py-2.5 space-y-2"
            >
              <div className="flex items-center gap-2 text-xs font-semibold">
                <KeyRound className="h-4 w-4 text-[var(--accent-teal)] shrink-0" />
                <span>Backup i Çelësave E2EE (për pajisje të re / republish)</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={recoveryPinInput}
                  onChange={(e) => setRecoveryPinInput(e.target.value)}
                  placeholder="Kodi i rikuperimit (min 4 karaktere)"
                  minLength={4}
                  className="flex-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs outline-none"
                />
                <button
                  type="submit"
                  disabled={recoveryBusy || recoveryPinInput.trim().length < 4}
                  className="rounded-lg bg-[var(--accent-green)] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                >
                  {recoveryBusy ? "..." : "Ruaj"}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-[var(--border-color)] px-3 py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Bell className="h-4 w-4 text-[var(--accent-teal)] shrink-0" />
                <span>Thirrje & Mesazhe kur telefoni është i kyçur</span>
              </div>
              {isIOS && !isStandalone && (pushDeviceCounts?.nativeDevices || 0) === 0 ? (
                <span className="shrink-0 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                  Shto në Home Screen
                </span>
              ) : (browserNotifPermission === "granted" && pushSubscribed) ||
                (pushDeviceCounts?.nativeDevices || 0) > 0 ? (
                <span className="shrink-0 text-xs font-bold text-[var(--accent-green)]">
                  Aktiv & Gati ✓
                </span>
              ) : browserNotifPermission === "denied" ? (
                <span className="shrink-0 text-[11px] font-semibold text-red-500">
                  E bllokuar
                </span>
              ) : browserNotifPermission === "unsupported" ? (
                <span className="shrink-0 text-xs text-[var(--text-muted)]">Nuk suportohet</span>
              ) : (
                <button
                  type="button"
                  onClick={onRequestBrowserNotif}
                  className="shrink-0 rounded-lg bg-[var(--accent-teal)] px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
                >
                  {browserNotifPermission === "granted" ? "Sinkronizo Push" : "Aktivizo"}
                </button>
              )}
            </div>

            {!session.isDeveloper && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-color)]/60">
                <span className="text-[11px] text-[var(--text-muted)]">
                  Pajisje:{" "}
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
                  className="w-full min-h-[34px] rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700 cursor-pointer"
                >
                  Lejo zilen Full-Screen në Lock Screen (Android 14+)
                </button>
              </div>
            )}

            {isIOS && !isStandalone && (
              <p className="text-[11px] leading-snug text-[var(--text-secondary)]">
                Në iPhone, njoftimet në sfond punojnë pasi ta shtosh në ekran: shtyp{" "}
                <strong>Share (↑) → Add to Home Screen</strong>, hape nga ikona dhe kliko{" "}
                <strong>Aktivizo</strong>.
              </p>
            )}

            {isIOS && (
              <p className="text-[11px] leading-snug text-[var(--text-muted)]">
                Shënim për iPhone: Për zilen me volum të lartë dhe thirrjet kur ekrani është i kyçur, sigurohu që butoni anësor i zërit (Silent Switch) mos të jetë në Silent dhe aplikacioni të jetë hapur nga Home Screen.
              </p>
            )}
          </div>
        </div>

        {session.isDeveloper && (
          <div className="mb-4 rounded-xl border border-amber-600/30 bg-amber-500/8 p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-400">
              <Shield className="h-3.5 w-3.5" />
              Menaxhimi i Përdoruesve, Ban & Pajisjeve (DEV)
            </div>
            <div className="max-h-60 space-y-2 overflow-y-auto text-[11.5px]">
              {directoryUsers.length === 0 ? (
                <div className="text-[var(--text-muted)]">Ende nuk është lidhur asnjë përdorues.</div>
              ) : (
                directoryUsers.map((u) => {
                  const devId = deviceRegistry?.[u.username] || u.deviceId || "Pa pajisje";
                  const busy = devBusyUser === u.username;
                  return (
                    <div
                      key={u.username}
                      className="rounded-lg border border-amber-600/20 bg-[var(--bg-panel)] p-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-bold">
                            {u.name} ({u.username})
                          </span>
                          {u.isBanned && (
                            <span className="ml-1.5 rounded bg-red-600/15 px-1.5 py-0.5 text-[10px] font-bold text-red-600">
                              BANNED
                            </span>
                          )}
                          <div className="truncate font-mono-tabular text-[10.5px] text-[var(--text-muted)]">
                            {devId}
                            {u.banReason ? ` · Arsyeja: ${u.banReason}` : ""}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {devId !== "Pa pajisje" && (
                            <button
                              type="button"
                              disabled={busy}
                              title="Reset Pajisje"
                              onClick={async () => {
                                setDevBusyUser(u.username);
                                try {
                                  await onDevResetDevice(u.username);
                                } finally {
                                  setDevBusyUser(null);
                                }
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-2 text-[10.5px] font-semibold hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" /> Reset
                            </button>
                          )}
                          {u.isBanned ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setDevBusyUser(u.username);
                                try {
                                  await onDevUnbanUser(u.username);
                                } finally {
                                  setDevBusyUser(null);
                                }
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-600 px-2 text-[10.5px] font-bold text-white hover:bg-emerald-500 cursor-pointer disabled:opacity-50"
                            >
                              Hiq Ban
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setBanTarget(banTarget === u.username ? null : u.username);
                                setBanReason("");
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-md bg-red-600 px-2 text-[10.5px] font-bold text-white hover:bg-red-500 cursor-pointer disabled:opacity-50"
                            >
                              <Ban className="h-3 w-3" /> Ban
                            </button>
                          )}
                        </div>
                      </div>

                      {banTarget === u.username && !u.isBanned && (
                        <div className="flex gap-1.5 pt-1">
                          <input
                            type="text"
                            value={banReason}
                            onChange={(e) => setBanReason(e.target.value)}
                            placeholder="Arsyeja e bllokimit..."
                            className="flex-1 rounded-md border border-[var(--border-color)] bg-[var(--bg-input)] px-2 py-1 text-[11px] outline-none"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setDevBusyUser(u.username);
                              try {
                                await onDevBanUser(u.username, banReason.trim());
                                setBanTarget(null);
                                setBanReason("");
                              } finally {
                                setDevBusyUser(null);
                              }
                            }}
                            className="rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                          >
                            Konfirmo Ban
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        <div className="mb-3">
          <PWAInstallButton variant="full" />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="rounded-[9px] border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            🌓 Ndrysho Temën
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenStories();
            }}
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <CircleDashed className="h-3.5 w-3.5" /> Statuset (24h)
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFeedback();
            }}
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" /> Feedback
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/15 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" /> Dil (Log Out)
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------------- GALLERY THUMBNAIL ITEM ---------------- */
interface GalleryMediaTileProps {
  msg: ChatMessage;
  token: string;
  allowUnrestricted: boolean;
  onOpenMedia?: (payload: ViewerMediaPayload) => void;
}

const GalleryMediaTile: React.FC<GalleryMediaTileProps> = ({
  msg,
  token,
  allowUnrestricted,
  onOpenMedia,
}) => {
  const plain = msg.decrypted || msg.localPlaintext || {};
  const directUrl = plain.mediaUrl || null;
  const mediaId = plain.mediaId;
  const [url, setUrl] = useState<string | null>(
    () => directUrl || getCachedDecryptedMediaUrl(mediaId)
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (directUrl) {
      setUrl(directUrl);
      return;
    }
    if (!mediaId || !plain.fileKeyB64 || !plain.fileIvB64) return;
    const cached = getCachedDecryptedMediaUrl(mediaId);
    if (cached) {
      setUrl(cached);
      return;
    }
    let cancelled = false;
    resolveDecryptedMediaUrl(
      mediaId,
      plain.fileKeyB64,
      plain.fileIvB64,
      plain.mimeType || (msg.type === "video" ? "video/mp4" : "image/jpeg"),
      token,
      msg.chatId,
      msg.id
    )
      .then((resolved) => {
        if (!cancelled) setUrl(resolved);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [directUrl, mediaId, plain.fileKeyB64, plain.fileIvB64, plain.mimeType, token, msg.chatId, msg.id, msg.type]);

  const title = plain.clipTitle || plain.fileName || (msg.type === "video" ? "Video" : "Foto");

  return (
    <button
      type="button"
      disabled={!url}
      onClick={() => {
        if (!url || !onOpenMedia) return;
        onOpenMedia({
          kind: msg.type === "video" ? "video" : "photo",
          url,
          title,
          caption: plain.caption,
          senderName: msg.senderName,
          time: msg.time,
          allowUnrestricted,
        });
      }}
      className="group relative aspect-square w-full overflow-hidden rounded-lg border border-[var(--border-color)] bg-black/15 dark:bg-black/40 cursor-pointer disabled:cursor-default"
    >
      {url ? (
        msg.type === "video" ? (
          <>
            <video
              src={url}
              muted
              playsInline
              preload="metadata"
              className="h-full w-full object-cover"
            />
            <span className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors group-hover:bg-black/35">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white">
                <Play className="h-4 w-4 ml-0.5" />
              </span>
            </span>
            {plain.duration && (
              <span className="absolute right-1.5 bottom-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                {plain.duration}
              </span>
            )}
          </>
        ) : (
          <img
            src={url}
            alt={title}
            loading="lazy"
            decoding="async"
            draggable={allowUnrestricted}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          />
        )
      ) : (
        <span className="flex h-full w-full items-center justify-center text-[10.5px] text-[var(--text-muted)]">
          {failed ? "—" : "..."}
        </span>
      )}
    </button>
  );
};

/* ---------------- CHAT INFO, ROLES, GALLERY & E2EE VERIFICATION MODAL ---------------- */
interface ChatInfoModalProps {
  open: boolean;
  chat: ChatRoom | null;
  rootGroupChat?: ChatRoom | null;
  session: UserSession;
  directoryUsers: DirectoryUser[];
  allChats?: ChatRoom[];
  initialTab?: "details" | "members" | "media" | "files";
  openAddMembersInitially?: boolean;
  isHiddenInVault?: boolean;
  onToggleHideChat?: (chatId: string) => Promise<void>;
  onUpdateGroupRoles?: (
    groupId: string,
    roles: GroupRole[],
    memberRoles: Record<string, string>
  ) => Promise<void>;
  onAddGroupMembers?: (groupId: string, members: string[]) => Promise<void>;
  onAssignChatFolder?: (
    chatId: string,
    folder: "" | "familje" | "pune" | "miq" | "rendesishme"
  ) => void;
  onOpenQRInviteForGroup?: (groupId: string, groupName: string) => void;
  onReportChatOrUser?: (payload: {
    targetUsername: string;
    chatId?: string;
    reason: string;
    details: string;
  }) => Promise<void>;
  onLeaveGroup?: (groupId: string) => Promise<void>;
  onRemoveGroupMember?: (groupId: string, username: string) => Promise<void>;
  onDevBanUser?: (username: string, reason: string) => Promise<void>;
  onDevUnbanUser?: (username: string) => Promise<void>;
  onUpdateDisappearMode: (chatId: string, mode: DisappearMode) => Promise<void>;
  onClearChatForMe: (chatId: string) => Promise<void>;
  onOpenMedia?: (payload: ViewerMediaPayload) => void;
  onRenameGroup?: (groupId: string, newName: string) => Promise<{ ok: boolean; error?: string }>;
  scheduledCalls?: ScheduledCallItem[];
  onCreateScheduledCall?: (payload: {
    chatId: string;
    title: string;
    callType: "audio" | "video";
    scheduledFor: number;
  }) => Promise<{ ok: boolean; shareUrl?: string; error?: string }>;
  onDeleteScheduledCall?: (id: string) => Promise<void>;
  onJoinScheduledCall?: (sc: ScheduledCallItem) => void;
  onClose: () => void;
}

export const ChatInfoModal: React.FC<ChatInfoModalProps> = ({
  open,
  chat,
  rootGroupChat,
  session,
  directoryUsers,
  initialTab = "details",
  openAddMembersInitially = false,
  isHiddenInVault = false,
  onToggleHideChat,
  onUpdateGroupRoles,
  onAddGroupMembers,
  onAssignChatFolder,
  onOpenQRInviteForGroup,
  onReportChatOrUser,
  onLeaveGroup,
  onRemoveGroupMember,
  onDevBanUser,
  onDevUnbanUser,
  onUpdateDisappearMode,
  onClearChatForMe,
  onOpenMedia,
  onRenameGroup,
  scheduledCalls = [],
  onCreateScheduledCall,
  onDeleteScheduledCall,
  onJoinScheduledCall,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<"details" | "members" | "media" | "files">("details");
  const [mediaFilter, setMediaFilter] = useState<"all" | "photo" | "video">("all");
  const [filesSubFilter, setFilesSubFilter] = useState<"all" | "docs" | "links">("all");
  const [safetyNumber, setSafetyNumber] = useState<string>("Duke llogaritur...");
  const [shortCode, setShortCode] = useState<string>("•••• · •••• · ••••");
  const [editRoles, setEditRoles] = useState<GroupRole[]>([]);
  const [editMemberRoles, setEditMemberRoles] = useState<Record<string, string>>({});
  const [savingRoles, setSavingRoles] = useState(false);
  const [leavingGroup, setLeavingGroup] = useState(false);
  const [removingMember, setRemovingMember] = useState<string | null>(null);
  const [addMembersOpen, setAddMembersOpen] = useState(false);
  const [addMemberQuery, setAddMemberQuery] = useState("");
  const [memberSearchQuery, setMemberSearchQuery] = useState("");
  const [showPermissionsMatrix, setShowPermissionsMatrix] = useState(false);
  const [pickedNewMembers, setPickedNewMembers] = useState<string[]>([]);
  const [addingMembers, setAddingMembers] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("Spam / Shqetësim");
  const [reportDetails, setReportDetails] = useState("");
  const [reportSent, setReportSent] = useState(false);
  const [renamingGroup, setRenamingGroup] = useState(false);
  const [groupNameDraft, setGroupNameDraft] = useState("");
  const [renameBusy, setRenameBusy] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [copiedScheduleId, setCopiedScheduleId] = useState<string | null>(null);

  const effectiveGroup = rootGroupChat || chat;

  useEffect(() => {
    if (!open || !chat) return;
    const targetInitialTab =
      initialTab === "members" && !effectiveGroup?.isGroup ? "details" : initialTab;
    setActiveTab(targetInitialTab);
    setMediaFilter("all");
    setFilesSubFilter("all");
    setAddMemberQuery("");
    setMemberSearchQuery("");
    setPickedNewMembers([]);
    setShowPermissionsMatrix(false);
    setAddMembersOpen(Boolean(openAddMembersInitially && effectiveGroup?.isGroup));
    setRenamingGroup(false);
    setRenameError(null);
    setGroupNameDraft(effectiveGroup?.name || chat.name || "");

    const peerUsername =
      chat.participants.find((p) => p !== session.username) || chat.participants[0];
    const peer = directoryUsers.find((u) => u.username === peerUsername);
    computeSafetyNumber(session.publicKeyJwk, peer?.publicKeyJwk)
      .then(setSafetyNumber)
      .catch(() => setSafetyNumber("E2EE Aktiv"));
    computeShortVerificationCode(
      session.publicKeyJwk,
      chat.isGroup ? null : peer?.publicKeyJwk,
      chat.parentChatId || chat.id
    )
      .then((res) => setShortCode(res.code))
      .catch(() => setShortCode("E2EE · AKTIV"));

    if (effectiveGroup?.isGroup) {
      setEditRoles(
        effectiveGroup.roles && effectiveGroup.roles.length > 0
          ? effectiveGroup.roles.map((r) => ({ ...r }))
          : createDefaultGroupRoles()
      );
      setEditMemberRoles({ ...(effectiveGroup.memberRoles || {}) });
    }
  }, [open, chat, effectiveGroup, session, directoryUsers, initialTab, openAddMembersInitially]);

  const galleryItems = React.useMemo(() => {
    if (!chat) return [];
    const nowTs = Date.now();
    return [...(chat.messages || [])]
      .reverse()
      .filter((m) => {
        const plain = m.decrypted || m.localPlaintext;
        const isViewOnce = Boolean(m.viewOnce || plain?.viewOnce);
        if (isViewOnce) return false;
        if (m.deletedForEveryone) return false;
        if (!session.isDeveloper) {
          if (m.deletedForUsers && m.deletedForUsers[session.username]) return false;
          if (m.isInternalDevNote) return false;
          if (m.expiresAt && nowTs >= m.expiresAt) return false;
        }
        return m.type === "photo" || m.type === "video";
      });
  }, [chat, session.isDeveloper, session.username]);

  const docItems = React.useMemo(() => {
    if (!chat) return [];
    const nowTs = Date.now();
    return [...(chat.messages || [])]
      .reverse()
      .filter((m) => {
        const plain = m.decrypted || m.localPlaintext;
        const isViewOnce = Boolean(m.viewOnce || plain?.viewOnce);
        if (isViewOnce || m.deletedForEveryone) return false;
        if (!session.isDeveloper) {
          if (m.deletedForUsers && m.deletedForUsers[session.username]) return false;
          if (m.isInternalDevNote) return false;
          if (m.expiresAt && nowTs >= m.expiresAt) return false;
        }
        return m.type === "doc";
      });
  }, [chat, session.isDeveloper, session.username]);

  const extractedLinks = React.useMemo(() => {
    if (!chat) return [];
    return extractChatLinks(chat.messages || [], session.username, session.isDeveloper);
  }, [chat, session.username, session.isDeveloper]);

  const filteredGalleryItems = React.useMemo(() => {
    if (mediaFilter === "all") return galleryItems;
    return galleryItems.filter((m) => m.type === mediaFilter);
  }, [galleryItems, mediaFilter]);

  const addableCandidates = React.useMemo(() => {
    if (!effectiveGroup?.isGroup) return [];
    const q = addMemberQuery.trim().toLowerCase();
    const qClean = q.replace(/^@+/, "");
    return directoryUsers.filter((u) => {
      if (u.username === "@developer" || u.username === session.username || u.isBanned) {
        return false;
      }
      if (effectiveGroup.participants.includes(u.username)) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(qClean) ||
        (u.bio || "").toLowerCase().includes(q)
      );
    });
  }, [effectiveGroup, directoryUsers, session.username, addMemberQuery]);

  const starredMsgs = React.useMemo(
    () =>
      (chat?.messages || []).filter(
        (m) => !m.deletedForEveryone && m.starredBy?.[session.username]
      ),
    [chat?.messages, session.username]
  );

  // All hooks above this line!
  if (!open || !chat) return null;

  const currentMode: DisappearMode = chat.disappearMode || "never";
  const canManageRoles =
    Boolean(effectiveGroup?.isGroup) &&
    hasGroupPermission(effectiveGroup, session.username, PERM_CAN_MANAGE_ROLES, session.isDeveloper);
  const canAddGroupMembers =
    Boolean(effectiveGroup?.isGroup) &&
    (session.isDeveloper ||
      effectiveGroup?.createdBy === session.username ||
      effectiveGroup?.memberRoles?.[session.username] === "admin" ||
      hasGroupPermission(effectiveGroup, session.username, PERM_CAN_ADD_MEMBERS, session.isDeveloper) ||
      canManageRoles);

  const peerUsername = !chat.isGroup
    ? chat.participants.find((p) => p !== session.username && p !== "@developer") || ""
    : "";
  const peerUser = peerUsername
    ? directoryUsers.find((u) => u.username === peerUsername)
    : undefined;

  const directoryByUsername = new Map<string, DirectoryUser>();
  for (const u of directoryUsers) directoryByUsername.set(u.username, u);

  const memberFilterClean = memberSearchQuery.trim().toLowerCase().replace(/^@+/, "");
  const visibleGroupMembers = (effectiveGroup?.participants || [])
    .filter((p) => p !== "@developer")
    .filter((p) => {
      if (!memberFilterClean) return true;
      const u = directoryByUsername.get(p);
      return (
        p.toLowerCase().includes(memberFilterClean) ||
        (u?.name || "").toLowerCase().includes(memberFilterClean)
      );
    });

  const toggleRolePermission = (roleId: string, bit: number) => {
    if (!canManageRoles || roleId === "admin") return;
    setEditRoles((prev) =>
      prev.map((r) =>
        r.id === roleId ? { ...r, permissions: r.permissions ^ bit } : r
      )
    );
  };

  const tabsList: Array<{ id: "details" | "members" | "media" | "files"; label: string }> =
    effectiveGroup?.isGroup
      ? [
          { id: "details", label: "Detaje" },
          { id: "members", label: `Anëtarët (${effectiveGroup.participants.filter((p) => p !== "@developer").length})` },
          { id: "media", label: `Media (${galleryItems.length})` },
          { id: "files", label: `Skedarë (${docItems.length + extractedLinks.length})` },
        ]
      : [
          { id: "details", label: "Detaje" },
          { id: "media", label: `Media (${galleryItems.length})` },
          { id: "files", label: `Skedarë (${docItems.length + extractedLinks.length})` },
        ];

  const canRenameGroup =
    Boolean(effectiveGroup?.isGroup && onRenameGroup) &&
    (session.isDeveloper ||
      effectiveGroup?.createdBy === session.username ||
      effectiveGroup?.memberRoles?.[session.username] === "admin" ||
      canManageRoles);

  const chatScheduledCalls = scheduledCalls.filter(
    (sc) => sc.chatId === chat.id || sc.chatId === effectiveGroup?.id
  );

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0b141a]/65 backdrop-blur-xs p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[520px] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-4 sm:p-5 text-[var(--text-primary)] shadow-[var(--shadow-soft)] max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            {renamingGroup && effectiveGroup?.isGroup && onRenameGroup ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const nextName = groupNameDraft.trim();
                  if (nextName.length < 2) {
                    setRenameError("Emri i grupit duhet të ketë të paktën 2 shkronja.");
                    return;
                  }
                  setRenameBusy(true);
                  setRenameError(null);
                  try {
                    const res = await onRenameGroup(effectiveGroup.id, nextName);
                    if (res.ok) {
                      setRenamingGroup(false);
                    } else {
                      setRenameError(res.error || "Ndryshimi i emrit dështoi.");
                    }
                  } finally {
                    setRenameBusy(false);
                  }
                }}
                className="flex flex-wrap items-center gap-1.5"
              >
                <input
                  type="text"
                  value={groupNameDraft}
                  maxLength={60}
                  autoFocus
                  onChange={(e) => setGroupNameDraft(e.target.value)}
                  className="h-9 min-w-[160px] flex-1 rounded-lg border border-[var(--accent-teal)] bg-[var(--bg-input)] px-2.5 text-sm font-bold text-[var(--text-primary)] outline-none"
                />
                <button
                  type="submit"
                  disabled={renameBusy}
                  className="h-9 rounded-lg bg-[var(--accent-green)] px-3 text-xs font-bold text-white cursor-pointer"
                >
                  {renameBusy ? "..." : "Ruaj"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRenamingGroup(false);
                    setRenameError(null);
                    setGroupNameDraft(effectiveGroup.name);
                  }}
                  className="h-9 rounded-lg border border-[var(--border-color)] px-2.5 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
                >
                  Anulo
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-1.5">
                <h3 className="truncate text-[17px] font-extrabold">
                  {effectiveGroup?.name || chat.name}
                </h3>
                {canRenameGroup && (
                  <button
                    type="button"
                    title="Ndrysho emrin e grupit"
                    onClick={() => {
                      setGroupNameDraft(effectiveGroup?.name || chat.name);
                      setRenameError(null);
                      setRenamingGroup(true);
                    }}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--accent-teal)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
            {renameError && (
              <p className="mt-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
                {renameError}
              </p>
            )}
            <p className="truncate text-xs text-[var(--text-muted)]">
              {chat.isGroup
                ? `${effectiveGroup?.participants.filter((p) => p !== "@developer").length || chat.participants.length} anëtarë · Grup E2EE`
                : peerUsername || "Bisedë direkte E2EE"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Mbyll"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Structured Tabs */}
        <div className="mb-4 flex items-center gap-1 overflow-x-auto border-b border-[var(--border-color)] no-scrollbar">
          {tabsList.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[42px] shrink-0 border-b-2 px-3 text-xs font-bold transition-colors whitespace-nowrap tabular-nums cursor-pointer ${
                activeTab === t.id
                  ? "border-[var(--accent-teal)] text-[var(--accent-teal)]"
                  : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === "media" && (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {(
                [
                  { id: "all", label: "Të gjitha", Icon: null },
                  { id: "photo", label: "Foto", Icon: ImageIcon },
                  { id: "video", label: "Video", Icon: Film },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = mediaFilter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMediaFilter(id)}
                    className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold whitespace-nowrap cursor-pointer ${
                      active
                        ? "border-[var(--accent-teal)] bg-[var(--accent-teal)]/12 text-[var(--accent-teal)]"
                        : "border-[var(--border-color)] bg-[var(--bg-input-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {Icon && <Icon className="h-3.5 w-3.5" />}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {filteredGalleryItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-color)] bg-[var(--bg-input-muted)]/60 px-4 py-10 text-center">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  Nuk ka foto ose video të ruajtura në këtë bisedë.
                </p>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Skedarët &ldquo;Shiko vetëm një herë (1x)&rdquo; nuk ruhen kurrë në galeri.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {filteredGalleryItems.map((m) => (
                  <GalleryMediaTile
                    key={m.id}
                    msg={m}
                    token={session.token}
                    allowUnrestricted={session.isDeveloper}
                    onOpenMedia={onOpenMedia}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "files" && (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {(
                [
                  { id: "all", label: `Të gjitha (${docItems.length + extractedLinks.length})` },
                  { id: "docs", label: `Dokumente (${docItems.length})` },
                  { id: "links", label: `Linke (${extractedLinks.length})` },
                ] as const
              ).map(({ id, label }) => {
                const active = filesSubFilter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFilesSubFilter(id)}
                    className={`inline-flex min-h-[38px] shrink-0 items-center rounded-lg border px-3 text-xs font-bold whitespace-nowrap tabular-nums cursor-pointer ${
                      active
                        ? "border-[var(--accent-teal)] bg-[var(--accent-teal)]/12 text-[var(--accent-teal)]"
                        : "border-[var(--border-color)] bg-[var(--bg-input-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {docItems.length === 0 && extractedLinks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-color)] bg-[var(--bg-input-muted)]/60 px-4 py-10 text-center">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  Nuk ka skedarë ose linke të ndara në këtë bisedë.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {(filesSubFilter === "all" || filesSubFilter === "docs") && docItems.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                      Dokumente ({docItems.length})
                    </div>
                    {docItems.map((m) => {
                      const p = m.decrypted || m.localPlaintext || {};
                      return (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-3 py-2.5 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-teal)]/12 text-[var(--accent-teal)]">
                              <FileText className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="truncate font-bold">
                                {p.fileName || "Dokument.pdf"}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                                {m.senderName} · {m.dateLabel || "Sot"} {m.time}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {(filesSubFilter === "all" || filesSubFilter === "links") && extractedLinks.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                      Linke të ndara ({extractedLinks.length})
                    </div>
                    {extractedLinks.map((lnk, idx) => (
                      <a
                        key={`${lnk.msgId}_${idx}`}
                        href={lnk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-3 py-2.5 text-xs hover:bg-[var(--bg-hover)] transition-colors"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-green)]/12 text-[var(--accent-teal)]">
                            <Link2 className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate font-bold text-[var(--accent-teal)]">
                              {lnk.host}
                            </div>
                            <div className="truncate text-[11px] text-[var(--text-secondary)]">
                              {lnk.url}
                            </div>
                            <div className="text-[10.5px] text-[var(--text-muted)] tabular-nums">
                              {lnk.senderName} · {lnk.dateLabel} {lnk.time}
                            </div>
                          </div>
                        </div>
                        <ExternalLink className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === "members" && effectiveGroup?.isGroup && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--accent-teal)]">
                <Users className="h-4 w-4" />
                <span>
                  Anëtarët ({effectiveGroup.participants.filter((p) => p !== "@developer").length})
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {onOpenQRInviteForGroup && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenQRInviteForGroup(effectiveGroup.id, effectiveGroup.name);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-2.5 text-xs font-bold text-[var(--accent-teal)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5" /> Ftesë QR
                  </button>
                )}
                {canAddGroupMembers && onAddGroupMembers && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddMembersOpen((v) => !v);
                      setPickedNewMembers([]);
                      setAddMemberQuery("");
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[var(--accent-green)] px-3 text-xs font-bold text-white hover:opacity-95 cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {addMembersOpen ? "Mbyll zgjedhjen" : "Shto anëtar"}
                  </button>
                )}
              </div>
            </div>

            {addMembersOpen && canAddGroupMembers && onAddGroupMembers && (
              <div className="rounded-xl border border-[var(--accent-green)]/40 bg-[var(--bg-input-muted)] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    Kërko globalisht përdorues për t'i shtuar
                  </span>
                  {pickedNewMembers.length > 0 && (
                    <span className="text-[11px] font-bold text-[var(--accent-teal)] tabular-nums">
                      {pickedNewMembers.length} të zgjedhur
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2.5 py-2">
                  <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    autoFocus
                    value={addMemberQuery}
                    onChange={(e) => setAddMemberQuery(e.target.value)}
                    placeholder="Kërko sipas emrit ose @username..."
                    className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
                  />
                  {addMemberQuery && (
                    <button
                      type="button"
                      onClick={() => setAddMemberQuery("")}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {addableCandidates.length === 0 ? (
                  <div className="py-3 text-center text-[11.5px] text-[var(--text-muted)]">
                    {addMemberQuery.trim()
                      ? "Nuk u gjet asnjë përdorues me këtë kërkim që nuk është ende në grup."
                      : "Të gjithë përdoruesit e regjistruar janë tashmë në këtë grup."}
                  </div>
                ) : (
                  <>
                    <div className="max-h-48 space-y-1 overflow-y-auto pr-0.5">
                      {addableCandidates.map((u) => {
                        const picked = pickedNewMembers.includes(u.username);
                        return (
                          <button
                            key={u.username}
                            type="button"
                            onClick={() =>
                              setPickedNewMembers((prev) =>
                                prev.includes(u.username)
                                  ? prev.filter((x) => x !== u.username)
                                  : [...prev, u.username]
                              )
                            }
                            className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                              picked
                                ? "bg-[var(--accent-green)]/15 font-bold"
                                : "bg-[var(--bg-panel)] hover:bg-[var(--bg-hover)]"
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <UserAvatar
                                name={u.name}
                                initials={u.initials}
                                color={u.color}
                                avatarUrl={u.avatarUrl}
                                size="sm"
                              />
                              <span className="min-w-0">
                                <span className="block truncate font-semibold text-[var(--text-primary)]">
                                  {u.name}
                                </span>
                                <span className="block truncate text-[11px] text-[var(--accent-teal)]">
                                  {u.username}
                                </span>
                              </span>
                            </span>
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                picked
                                  ? "border-[var(--accent-green)] bg-[var(--accent-green)] text-white"
                                  : "border-[var(--border-color)]"
                              }`}
                            >
                              {picked && <Check className="h-3 w-3" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={addingMembers || pickedNewMembers.length === 0}
                        onClick={async () => {
                          setAddingMembers(true);
                          try {
                            await onAddGroupMembers(effectiveGroup.id, pickedNewMembers);
                            setPickedNewMembers([]);
                            setAddMemberQuery("");
                            setAddMembersOpen(false);
                          } finally {
                            setAddingMembers(false);
                          }
                        }}
                        className="flex-1 min-h-[40px] rounded-lg bg-[var(--accent-green)] py-2 text-xs font-bold text-white disabled:opacity-45 cursor-pointer"
                      >
                        {addingMembers
                          ? "Duke shtuar..."
                          : `Shto në grup (${pickedNewMembers.length})`}
                      </button>
                      {onOpenQRInviteForGroup && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenQRInviteForGroup(effectiveGroup.id, effectiveGroup.name);
                          }}
                          className="min-h-[40px] rounded-lg border border-[var(--border-color)] bg-[var(--bg-panel)] px-3 text-xs font-bold text-[var(--accent-teal)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          Ftesë Link
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Instant Filter inside Current Members */}
            <div className="flex items-center gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-2.5 py-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              <input
                type="text"
                value={memberSearchQuery}
                onChange={(e) => setMemberSearchQuery(e.target.value)}
                placeholder="Filtro anëtarët e grupit..."
                className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
              />
              {memberSearchQuery && (
                <button
                  type="button"
                  onClick={() => setMemberSearchQuery("")}
                  className="text-[var(--text-muted)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
              {visibleGroupMembers.map((p) => {
                const userObj = directoryByUsername.get(p);
                const currentRoleId =
                  editMemberRoles[p] || (effectiveGroup.createdBy === p ? "admin" : "member");
                const roleObj = editRoles.find((r) => r.id === currentRoleId);
                const canKickThisMember =
                  Boolean(onRemoveGroupMember) &&
                  (session.isDeveloper ||
                    effectiveGroup.createdBy === session.username ||
                    effectiveGroup.memberRoles?.[session.username] === "admin" ||
                    canManageRoles) &&
                  p !== session.username &&
                  (session.isDeveloper || p !== effectiveGroup.createdBy);
                return (
                  <div
                    key={p}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)]/60 px-2.5 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <UserAvatar
                        name={userObj?.name || p}
                        initials={userObj?.initials || p.slice(1, 3).toUpperCase()}
                        color={userObj?.color || "#008069"}
                        avatarUrl={userObj?.avatarUrl}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[var(--text-primary)]">
                          {userObj?.name || p}
                        </div>
                        <div className="truncate text-[10.5px] text-[var(--text-muted)]">{p}</div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {canManageRoles ? (
                        <select
                          value={currentRoleId}
                          disabled={effectiveGroup.createdBy === p}
                          onChange={(e) =>
                            setEditMemberRoles((prev) => ({
                              ...prev,
                              [p]: e.target.value,
                            }))
                          }
                          className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2 py-1 text-[11px] font-bold text-[var(--text-primary)] outline-none"
                        >
                          {editRoles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span
                          className="rounded-md px-2 py-0.5 text-[10.5px] font-bold text-white"
                          style={{ backgroundColor: roleObj?.color || "#64748b" }}
                        >
                          {roleObj?.name || "Anëtar"}
                        </span>
                      )}
                      {canKickThisMember && onRemoveGroupMember && (
                        <button
                          type="button"
                          disabled={removingMember === p}
                          onClick={async () => {
                            setRemovingMember(p);
                            try {
                              await onRemoveGroupMember(effectiveGroup.id, p);
                            } finally {
                              setRemovingMember(null);
                            }
                          }}
                          className="min-h-[32px] rounded-lg bg-red-600/15 px-2.5 text-[11px] font-bold text-red-600 dark:text-red-400 hover:bg-red-600/25 disabled:opacity-50 cursor-pointer"
                        >
                          {removingMember === p ? "..." : "Hiq"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {(effectiveGroup.pendingInviteUsers || []).map((inv) => {
                const canCancelInvite =
                  Boolean(onRemoveGroupMember) &&
                  (session.isDeveloper ||
                    effectiveGroup.createdBy === session.username ||
                    effectiveGroup.memberRoles?.[session.username] === "admin" ||
                    canManageRoles);
                return (
                  <div
                    key={`pending_${inv}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-2.5 py-2 text-xs"
                  >
                    <span className="truncate font-semibold text-[var(--text-secondary)]">
                      {inv}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                        Në pritje
                      </span>
                      {canCancelInvite && onRemoveGroupMember && (
                        <button
                          type="button"
                          disabled={removingMember === inv}
                          onClick={async () => {
                            setRemovingMember(inv);
                            try {
                              await onRemoveGroupMember(effectiveGroup.id, inv);
                            } finally {
                              setRemovingMember(null);
                            }
                          }}
                          className="min-h-[32px] rounded-lg bg-red-600/15 px-2.5 text-[11px] font-bold text-red-600 dark:text-red-400 hover:bg-red-600/25 disabled:opacity-50 cursor-pointer"
                        >
                          {removingMember === inv ? "..." : "Hiq"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Granular Role Permissions Matrix */}
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)]/60 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowPermissionsMatrix((v) => !v)}
                  className="text-left text-xs font-bold text-[var(--accent-teal)] hover:underline cursor-pointer"
                >
                  {showPermissionsMatrix
                    ? "Fshih Lejet sipas Rolit ▴"
                    : "Menaxho Lejet sipas Rolit ▾"}
                </button>
                {canManageRoles && onUpdateGroupRoles && (
                  <button
                    type="button"
                    disabled={savingRoles}
                    onClick={async () => {
                      setSavingRoles(true);
                      try {
                        await onUpdateGroupRoles(effectiveGroup.id, editRoles, editMemberRoles);
                      } finally {
                        setSavingRoles(false);
                      }
                    }}
                    className="min-h-[36px] rounded-lg bg-[var(--accent-green)] px-3 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {savingRoles ? "Duke ruajtur..." : "Ruaj Rolet"}
                  </button>
                )}
              </div>

              {showPermissionsMatrix && (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {editRoles.map((role) => (
                    <div
                      key={role.id}
                      className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-panel)] p-2.5 text-[11px]"
                    >
                      <div className="mb-1.5 flex items-center justify-between">
                        <span
                          className="rounded-md px-2 py-0.5 text-[10.5px] font-bold text-white"
                          style={{ backgroundColor: role.color || "#64748b" }}
                        >
                          {role.name}
                        </span>
                        {role.id === "admin" && (
                          <span className="text-[10px] text-[var(--text-muted)]">Të gjitha lejet</span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 gap-1.5">
                        {PERMISSION_DEFINITIONS.map((perm) => {
                          const checked = hasBitmaskPermission(role.permissions, perm.bit);
                          return (
                            <label
                              key={perm.key}
                              className={`flex items-center justify-between gap-2 text-[11px] ${
                                canManageRoles && role.id !== "admin"
                                  ? "cursor-pointer text-[var(--text-primary)]"
                                  : "text-[var(--text-muted)]"
                              }`}
                            >
                              <span>{perm.label}</span>
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!canManageRoles || role.id === "admin"}
                                onChange={() => toggleRolePermission(role.id, perm.bit)}
                                className="h-4 w-4 accent-[var(--accent-teal)]"
                              />
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {!session.isDeveloper &&
              onLeaveGroup &&
              (effectiveGroup.participants.includes(session.username) ||
                (effectiveGroup.pendingInviteUsers || []).includes(session.username)) && (
                <button
                  type="button"
                  disabled={leavingGroup}
                  onClick={async () => {
                    setLeavingGroup(true);
                    try {
                      await onLeaveGroup(effectiveGroup.id);
                      onClose();
                    } finally {
                      setLeavingGroup(false);
                    }
                  }}
                  className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/15 disabled:opacity-50 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {leavingGroup ? "Duke dalë nga grupi..." : "Dil nga grupi"}
                </button>
              )}
          </div>
        )}

        {activeTab === "details" && (
          <>
            <div className="space-y-1.5 text-[13px] text-[var(--text-secondary)]">
              <div>
                <strong>Emri:</strong> {effectiveGroup?.name || chat.name}
              </div>
              <div>
                <strong>Detaje:</strong> {chat.username || "—"}
              </div>
              <div>
                <strong>Lloji:</strong>{" "}
                {chat.isGroup ? "Grup E2EE me Tema & Role" : "Bisedë direkte E2EE"}
              </div>
              <div>
                <strong>Mesazhe:</strong> {chat.messages.length}
              </div>
            </div>

            {/* Short + Full E2EE Security Fingerprint */}
            <div className="mt-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] p-3.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--accent-teal)]">
                  <ShieldCheck className="h-4 w-4" />
                  Verifikimi i Sigurisë E2EE
                </span>
                <span className="rounded-md bg-emerald-600/15 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 font-mono-tabular">
                  {shortCode}
                </span>
              </div>
              <pre className="mt-2 whitespace-pre-wrap text-center text-xs leading-relaxed text-[var(--text-primary)] font-mono-tabular">
                {safetyNumber}
              </pre>
              <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                Krahaso kodin e shkurtër ose numrin e sigurisë me kontaktin tënd për të konfirmuar
                enkriptimin fund-në-fund (ECDH P-256 + AES-256-GCM).
              </p>
            </div>

            {/* Hidden Vault Toggle */}
            {!session.isDeveloper && onToggleHideChat && (
              <button
                type="button"
                onClick={async () => {
                  await onToggleHideChat(chat.parentChatId || chat.id);
                  onClose();
                }}
                className="mt-3.5 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                {isHiddenInVault ? (
                  <>
                    <Unlock className="h-4 w-4 text-[var(--accent-teal)]" /> Hiq nga Bisedat e Fshehura
                  </>
                ) : (
                  <>
                    <EyeOff className="h-4 w-4 text-[var(--accent-teal)]" /> Fshih në Kasafortë (PIN / Biometri)
                  </>
                )}
              </button>
            )}

            {/* Scheduled Calls for this Chat / Group */}
            {(chatScheduledCalls.length > 0 || onCreateScheduledCall) && (
              <div className="mt-3.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--accent-teal)]">
                    <CalendarClock className="h-4 w-4" />
                    Thirrje të Planifikuara ({chatScheduledCalls.length})
                  </span>
                </div>
                {chatScheduledCalls.length === 0 ? (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Asnjë thirrje e planifikuar me link për këtë bisedë.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {chatScheduledCalls.map((sc) => {
                      const shareUrl = `${window.location.origin}/?scheduledCall=${encodeURIComponent(sc.code)}`;
                      return (
                        <div
                          key={sc.id}
                          className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-panel)] p-2.5 text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold truncate">{sc.title}</span>
                            <span className="rounded bg-[var(--accent-teal)]/15 px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-teal)]">
                              {sc.callType === "video" ? "Video" : "Audio"}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {new Date(sc.scheduledFor).toLocaleString("sq-AL")} · Kodi:{" "}
                            <span className="font-mono font-bold">{sc.code}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {onJoinScheduledCall && !session.isDeveloper && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onJoinScheduledCall(sc);
                                }}
                                className="rounded-md bg-[var(--accent-green)] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                              >
                                Hyr Tani
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(shareUrl).catch(() => {});
                                setCopiedScheduleId(sc.id);
                                setTimeout(() => setCopiedScheduleId(null), 2000);
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                            >
                              <Copy className="h-3 w-3" />
                              {copiedScheduleId === sc.id ? "U kopjua!" : "Kopjo Linkun"}
                            </button>
                            {onDeleteScheduledCall &&
                              (session.isDeveloper || sc.createdBy === session.username) && (
                                <button
                                  type="button"
                                  onClick={() => void onDeleteScheduledCall(sc.id)}
                                  className="rounded-md bg-rose-600/15 px-2.5 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-400 cursor-pointer"
                                >
                                  Anulo
                                </button>
                              )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Starred Messages in this Chat */}
            {starredMsgs.length > 0 && (
              <div className="mt-3.5 rounded-xl border border-amber-500/30 bg-amber-500/8 p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  Mesazhe të Preferuara ({starredMsgs.length})
                </div>
                <div className="max-h-32 space-y-1 overflow-y-auto text-[11.5px]">
                  {starredMsgs.slice(-6).reverse().map((m) => (
                    <div
                      key={`star_${m.id}`}
                      className="rounded-lg bg-[var(--bg-panel)] px-2.5 py-1.5 border border-[var(--border-color)]"
                    >
                      <span className="font-bold">{m.senderName}:</span>{" "}
                      <span>{getMessagePreview(m)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Chat Folder Selector */}
            {!session.isDeveloper && onAssignChatFolder && (
              <div className="mt-3.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] p-3">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--accent-teal)]">
                  <Folder className="h-3.5 w-3.5" /> Dosja e bisedës
                </div>
                <select
                  value={(session.chatFolders || {})[chat.parentChatId || chat.id] || ""}
                  onChange={(e) =>
                    onAssignChatFolder(
                      chat.parentChatId || chat.id,
                      e.target.value as "" | "familje" | "pune" | "miq" | "rendesishme"
                    )
                  }
                  className="w-full min-h-[40px] rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] outline-none"
                >
                  {FOLDER_OPTIONS_MODAL.map((opt) => (
                    <option key={opt.id || "none"} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Disappearing Message Timer Selector (6 modes) */}
            <div className="mt-3.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] p-3">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[var(--accent-teal)]">
                <Clock className="h-4 w-4" /> Fshirja Automatike e Mesazheve
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {DISAPPEAR_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateDisappearMode(chat.id, opt.id)}
                    className={`min-h-[38px] rounded-lg border px-2 py-1.5 text-xs font-bold cursor-pointer ${
                      currentMode === opt.id
                        ? "border-[var(--accent-green)] bg-[var(--accent-green)]/15 text-[var(--accent-teal)]"
                        : "border-[var(--border-color)] bg-[var(--bg-panel)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick DEV Ban in DM */}
            {session.isDeveloper && peerUser && (onDevBanUser || onDevUnbanUser) && (
              <div className="mt-3.5 rounded-xl border border-amber-600/30 bg-amber-500/8 p-3 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-700 dark:text-amber-400">
                  {peerUser.isBanned ? `${peerUser.username} është BANNED` : `Kontroll DEV: ${peerUser.username}`}
                </span>
                {peerUser.isBanned && onDevUnbanUser ? (
                  <button
                    type="button"
                    onClick={() => void onDevUnbanUser(peerUser.username)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    Hiq Ban
                  </button>
                ) : (
                  onDevBanUser && (
                    <button
                      type="button"
                      onClick={() => void onDevBanUser(peerUser.username, "Bllokuar nga administratori")}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      <Ban className="h-3.5 w-3.5" /> Blloko (Ban)
                    </button>
                  )
                )}
              </div>
            )}

            {/* Report User / Group */}
            {!session.isDeveloper && onReportChatOrUser && (
              <div className="mt-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setReportOpen((v) => !v);
                    setReportSent(false);
                  }}
                  className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-300 cursor-pointer"
                >
                  <Flag className="h-3.5 w-3.5" /> Raporto {chat.isGroup ? "Grupin" : peerUsername || "Përdoruesin"}
                </button>
                {reportOpen && (
                  <div className="mt-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] p-3 space-y-2">
                    <select
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      className="w-full min-h-[38px] rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none"
                    >
                      <option value="Spam / Shqetësim">Spam / Shqetësim</option>
                      <option value="Përmbajtje e papërshtatshme">Përmbajtje e papërshtatshme</option>
                      <option value="Mashtrim / Imitim">Mashtrim / Imitim</option>
                    </select>
                    <input
                      type="text"
                      value={reportDetails}
                      onChange={(e) => setReportDetails(e.target.value)}
                      placeholder="Detaje shtesë..."
                      className="w-full min-h-[38px] rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await onReportChatOrUser({
                          targetUsername: peerUsername || chat.name,
                          chatId: chat.id,
                          reason: reportReason,
                          details: reportDetails.trim(),
                        });
                        setReportSent(true);
                        setReportDetails("");
                      }}
                      className="min-h-[38px] w-full rounded-lg bg-amber-600 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      {reportSent ? "Raportimi u dërgua ✓" : "Dërgo Raportimin"}
                    </button>
                  </div>
                )}
              </div>
            )}

            {!session.isDeveloper && (
              <button
                type="button"
                onClick={async () => {
                  await onClearChatForMe(chat.id);
                  onClose();
                }}
                className="mt-3.5 flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/15 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" /> Fshi bisedën nga pajisja ime
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};

/* ---------------- FULL-SCREEN MEDIA LIGHTBOX MODAL ---------------- */
export interface ViewerMediaPayload {
  kind: "photo" | "video" | "audio";
  url: string;
  title: string;
  viewOnce?: boolean;
  caption?: string;
  senderName?: string;
  time?: string;
  allowUnrestricted?: boolean;
  onViewedCleanup?: () => void;
}

interface MediaViewerModalProps {
  media: ViewerMediaPayload | null;
  onClose: () => void;
}

const VIDEO_SPEED_OPTIONS = [1, 1.25, 1.5, 2] as const;

function formatMediaTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export const MediaViewerModal: React.FC<MediaViewerModalProps> = ({ media, onClose }) => {
  const [chromeVisible, setChromeVisible] = useState(true);
  const [zoomScale, setZoomScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [swipeY, setSwipeY] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);

  // Video state
  const [videoPlaying, setVideoPlaying] = useState(true);
  const [videoMuted, setVideoMuted] = useState(false);
  const [videoSpeed, setVideoSpeed] = useState<number>(1);
  const [videoCurrent, setVideoCurrent] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [isOsFullscreen, setIsOsFullscreen] = useState(false);

  // Audio state
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioCurrent, setAudioCurrent] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);

  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const cleanupCalledRef = React.useRef(false);

  // Pointer tracking for pinch-zoom, pan & vertical swipe-to-dismiss
  const activePointersRef = React.useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = React.useRef<{ dist: number; scale: number } | null>(null);
  const dragStartRef = React.useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
    moved: boolean;
    mode: "pan" | "swipe" | null;
  } | null>(null);
  const lastTapRef = React.useRef<number>(0);

  const handleClose = React.useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.src = "";
    }
    if (media?.onViewedCleanup && !cleanupCalledRef.current) {
      cleanupCalledRef.current = true;
      media.onViewedCleanup();
    }
    setAudioPlaying(false);
    setAudioProgress(0);
    setSwipeY(0);
    setZoomScale(1);
    setPan({ x: 0, y: 0 });
    onClose();
  }, [media, onClose]);

  useEffect(() => {
    cleanupCalledRef.current = false;
    setChromeVisible(true);
    setZoomScale(1);
    setPan({ x: 0, y: 0 });
    setSwipeY(0);
    setIsSwiping(false);
    setVideoPlaying(true);
    setVideoMuted(false);
    setVideoSpeed(1);
    setVideoCurrent(0);
    setVideoDuration(0);
    setAudioPlaying(false);
    setAudioProgress(0);
    setAudioCurrent(0);
    setAudioDuration(0);
    activePointersRef.current.clear();
    pinchStartRef.current = null;
    dragStartRef.current = null;
  }, [media?.url]);

  useEffect(() => {
    if (!media) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
      } else if (e.key === " " && media.kind === "video" && videoRef.current) {
        e.preventDefault();
        if (videoRef.current.paused) {
          videoRef.current.play().catch(() => {});
        } else {
          videoRef.current.pause();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [media, handleClose]);

  useEffect(() => {
    const onFsChange = () => {
      setIsOsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = videoSpeed;
    }
  }, [videoSpeed]);

  useEffect(() => {
    if (!media || media.kind !== "audio") return;
    const audio = new Audio(media.url);
    audioRef.current = audio;
    const onTimeUpdate = () => {
      setAudioCurrent(audio.currentTime || 0);
      if (audio.duration && Number.isFinite(audio.duration)) {
        setAudioDuration(audio.duration);
        setAudioProgress(Math.min(100, Math.round((audio.currentTime / audio.duration) * 100)));
      }
    };
    const onLoadedMeta = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        setAudioDuration(audio.duration);
      }
    };
    const onPlay = () => setAudioPlaying(true);
    const onPause = () => setAudioPlaying(false);
    const onEnded = () => {
      setAudioPlaying(false);
      setAudioProgress(100);
      if (media.viewOnce) {
        setTimeout(() => handleClose(), 450);
      }
    };
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onLoadedMeta);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.play().catch(() => {});

    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onLoadedMeta);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.pause();
      audio.src = "";
    };
  }, [media, handleClose]);

  if (!media) return null;

  const setZoomClamped = (nextScale: number) => {
    const clamped = Math.max(1, Math.min(4, Number(nextScale.toFixed(2))));
    setZoomScale(clamped);
    if (clamped <= 1.01) {
      setZoomScale(1);
      setPan({ x: 0, y: 0 });
    }
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button > 0) return;
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (media.kind === "photo" && activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRef.current = { dist: Math.max(1, dist), scale: zoomScale };
      dragStartRef.current = null;
      return;
    }

    if (activePointersRef.current.size === 1) {
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        panX: pan.x,
        panY: pan.y,
        moved: false,
        mode: media.kind === "photo" && zoomScale > 1.03 ? "pan" : "swipe",
      };
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (media.kind === "photo" && activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const next = pinchStartRef.current.scale * (dist / pinchStartRef.current.dist);
      setZoomClamped(next);
      return;
    }

    const drag = dragStartRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      drag.moved = true;
    }

    if (drag.mode === "pan" && zoomScale > 1.03) {
      const maxOffsetX = ((zoomScale - 1) * window.innerWidth) / 2 + 80;
      const maxOffsetY = ((zoomScale - 1) * window.innerHeight) / 2 + 80;
      setPan({
        x: Math.max(-maxOffsetX, Math.min(maxOffsetX, drag.panX + dx)),
        y: Math.max(-maxOffsetY, Math.min(maxOffsetY, drag.panY + dy)),
      });
    } else if (drag.mode === "swipe") {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) * 1.1) {
        setIsSwiping(true);
        setSwipeY(dy);
      }
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }

    const drag = dragStartRef.current;
    dragStartRef.current = null;

    if (isSwiping) {
      setIsSwiping(false);
      if (Math.abs(swipeY) > 105) {
        handleClose();
        return;
      }
      setSwipeY(0);
      return;
    }

    // Handle clean tap or double-tap (no significant drag movement)
    if (drag && !drag.moved && activePointersRef.current.size === 0) {
      if (media.kind === "photo") {
        const now = Date.now();
        if (now - lastTapRef.current < 270) {
          lastTapRef.current = 0;
          setZoomClamped(zoomScale > 1.05 ? 1 : 2.5);
        } else {
          lastTapRef.current = now;
          setChromeVisible((v) => !v);
        }
      } else if (media.kind === "video") {
        setChromeVisible((v) => !v);
      }
    }
  };

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (media.kind !== "photo") return;
    if (Math.abs(e.deltaY) < 1) return;
    const factor = e.deltaY < 0 ? 1.14 : 0.88;
    setZoomClamped(zoomScale * factor);
  };

  const backdropAlpha = Math.max(0.28, 1 - Math.abs(swipeY) / 380);
  const subMeta = [media.senderName, media.time].filter(Boolean).join(" · ");

  return (
    <div
      ref={containerRef}
      style={{ backgroundColor: `rgba(0, 0, 0, ${backdropAlpha})` }}
      className="fixed inset-0 z-[80] flex h-dvh w-screen flex-col overflow-hidden text-white select-none touch-none"
      onContextMenu={(e) => {
        if (!media.allowUnrestricted) e.preventDefault();
      }}
    >
      {/* Top Translucent Overlay Header */}
      <div
        className={`pointer-events-auto absolute top-0 right-0 left-0 z-30 flex items-center justify-between gap-2 bg-gradient-to-b from-black/80 via-black/45 to-transparent px-3 pt-[max(10px,env(safe-area-inset-top))] pb-6 transition-opacity duration-200 ${
          chromeVisible ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={handleClose}
            aria-label="Mbyll"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold leading-tight text-white">
              {media.title}
            </div>
            {media.viewOnce ? (
              <div className="truncate text-[11px] font-semibold text-emerald-300">
                Shiko vetëm një herë · Mbyllja e fshin menjëherë
              </div>
            ) : subMeta ? (
              <div className="truncate text-[11.5px] font-medium text-white/75 tabular-nums">
                {subMeta}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {media.kind === "photo" && (
            <div className="hidden sm:flex items-center gap-1 mr-1">
              <button
                type="button"
                title="Zvogëlo"
                onClick={() => setZoomClamped(zoomScale - 0.5)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                title="Rivendos zmadhimin"
                onClick={() => setZoomClamped(1)}
                className="flex h-10 min-w-[44px] items-center justify-center rounded-full bg-white/10 px-2 text-xs font-bold text-white tabular-nums hover:bg-white/20 cursor-pointer"
              >
                {zoomScale.toFixed(1)}x
              </button>
              <button
                type="button"
                title="Zmadho"
                onClick={() => setZoomClamped(zoomScale + 0.5)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={handleClose}
            aria-label="Mbyll pamjen"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Edge-to-Edge Interactive Stage */}
      <div
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
        onWheel={handleStageWheel}
        style={{
          transform: `translate3d(0, ${swipeY}px, 0)`,
          transition: isSwiping ? "none" : "transform 220ms cubic-bezier(0.16, 1, 0.3, 1)",
        }}
        className="relative flex flex-1 items-center justify-center overflow-hidden"
      >
        {media.kind === "video" ? (
          <video
            ref={videoRef}
            src={media.url}
            autoPlay
            playsInline
            muted={videoMuted}
            controlsList={!media.allowUnrestricted ? "nodownload noplaybackrate" : undefined}
            disablePictureInPicture={!media.allowUnrestricted}
            onContextMenu={(e) => {
              if (!media.allowUnrestricted) e.preventDefault();
            }}
            onPlay={() => setVideoPlaying(true)}
            onPause={() => setVideoPlaying(false)}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              v.playbackRate = videoSpeed;
              setVideoDuration(Number.isFinite(v.duration) ? v.duration : 0);
            }}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              setVideoCurrent(v.currentTime || 0);
              if (Number.isFinite(v.duration) && v.duration > 0) {
                setVideoDuration(v.duration);
              }
            }}
            onEnded={() => {
              setVideoPlaying(false);
              if (media.viewOnce) {
                setTimeout(() => handleClose(), 400);
              }
            }}
            className="h-full w-full max-h-dvh max-w-full bg-black object-contain"
          />
        ) : media.kind === "audio" ? (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="mx-4 flex w-full max-w-[360px] flex-col items-center gap-4 rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => {
                const a = audioRef.current;
                if (!a) return;
                if (a.paused) {
                  a.play().catch(() => {});
                } else {
                  a.pause();
                }
              }}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--accent-green)] text-white shadow-lg cursor-pointer"
            >
              {audioPlaying ? <Pause className="h-7 w-7" /> : <Play className="h-7 w-7 ml-0.5" />}
            </button>
            <div className="w-full space-y-1.5">
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full bg-[var(--accent-green)] transition-all"
                  style={{ width: `${audioProgress}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs font-medium text-white/80 tabular-nums">
                <span>{formatMediaTime(audioCurrent)}</span>
                <span>{audioDuration > 0 ? formatMediaTime(audioDuration) : audioPlaying ? "Duke luajtur..." : "Prek për të dëgjuar"}</span>
              </div>
            </div>
          </div>
        ) : (
          <img
            src={media.url}
            alt={media.title}
            draggable={Boolean(media.allowUnrestricted)}
            onContextMenu={(e) => {
              if (!media.allowUnrestricted) e.preventDefault();
            }}
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoomScale})`,
              transition:
                activePointersRef.current.size > 0
                  ? "none"
                  : "transform 180ms cubic-bezier(0.16, 1, 0.3, 1)",
            }}
            className="h-full w-full max-h-dvh max-w-full object-contain pointer-events-none select-none will-change-transform"
          />
        )}
      </div>

      {/* Bottom Translucent Gradient Scrim (Caption + Custom Video Controls) */}
      {(media.caption || media.kind === "video") && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`pointer-events-auto absolute right-0 bottom-0 left-0 z-30 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-4 pt-10 pb-[max(14px,env(safe-area-inset-bottom))] transition-opacity duration-200 ${
            chromeVisible ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          {media.caption && (
            <div className="mx-auto mb-3 max-w-2xl text-center text-[13.5px] leading-snug text-white">
              {media.caption}
            </div>
          )}

          {media.kind === "video" && (
            <div className="mx-auto max-w-3xl space-y-2">
              <div className="flex items-center gap-2.5 text-[11px] font-semibold text-white/85 tabular-nums">
                <span className="w-9 text-right">{formatMediaTime(videoCurrent)}</span>
                <input
                  type="range"
                  min={0}
                  max={videoDuration || 100}
                  step={0.1}
                  value={Math.min(videoCurrent, videoDuration || 100)}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    if (videoRef.current && Number.isFinite(next)) {
                      videoRef.current.currentTime = next;
                      setVideoCurrent(next);
                    }
                  }}
                  className="h-1.5 flex-1 cursor-pointer accent-[var(--accent-green)]"
                />
                <span className="w-9">{formatMediaTime(videoDuration)}</span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={videoPlaying ? "Ndalo" : "Luaj"}
                    onClick={() => {
                      const v = videoRef.current;
                      if (!v) return;
                      if (v.paused) {
                        v.play().catch(() => {});
                      } else {
                        v.pause();
                      }
                    }}
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/20 cursor-pointer"
                  >
                    {videoPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 ml-0.5" />}
                  </button>

                  <button
                    type="button"
                    aria-label={videoMuted ? "Aktivizo zërin" : "Hiq zërin"}
                    onClick={() => setVideoMuted((m) => !m)}
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/20 cursor-pointer"
                  >
                    {videoMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                  </button>
                </div>

                {/* Speed Controls (1x, 1.25x, 1.5x, 2x) + Native Fullscreen */}
                <div className="flex items-center gap-1">
                  {VIDEO_SPEED_OPTIONS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setVideoSpeed(spd)}
                      className={`h-9 min-w-[38px] rounded-lg px-2 text-xs font-bold tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                        videoSpeed === spd
                          ? "bg-[var(--accent-green)] text-white"
                          : "bg-white/12 text-white/85 hover:bg-white/20"
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}

                  <button
                    type="button"
                    aria-label="Ekran i plotë i pajisjes"
                    onClick={() => {
                      if (document.fullscreenElement) {
                        document.exitFullscreen().catch(() => {});
                      } else if (containerRef.current?.requestFullscreen) {
                        containerRef.current.requestFullscreen().catch(() => {});
                      }
                    }}
                    className="ml-1 flex h-11 w-11 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/20 cursor-pointer"
                  >
                    {isOsFullscreen ? (
                      <Minimize2 className="h-4 w-4" />
                    ) : (
                      <Maximize2 className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* ---------------- GROUP MESSAGE "SEEN BY" MODAL ---------------- */
interface GroupSeenByModalProps {
  open: boolean;
  message: ChatMessage | null;
  chat: ChatRoom | null;
  directoryUsers: DirectoryUser[];
  onClose: () => void;
}

export const GroupSeenByModal: React.FC<GroupSeenByModalProps> = ({
  open,
  message,
  chat,
  directoryUsers,
  onClose,
}) => {
  if (!open || !message || !chat) return null;

  const userMap = new Map<string, DirectoryUser>();
  for (const u of directoryUsers) userMap.set(u.username, u);

  const readMap = message.readBy || {};
  const seenEntries = Object.entries(readMap)
    .filter(([u]) => u !== "@developer" && u !== message.senderUsername)
    .sort((a, b) => b[1] - a[1]);

  const unseenMembers = (chat.participants || []).filter(
    (u) => u !== "@developer" && u !== message.senderUsername && !readMap[u]
  );

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-4 shadow-2xl space-y-3.5 max-h-[82dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-2.5">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-teal)]/15 text-[var(--accent-teal)]">
              <Eye className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                Kush e pa mesazhin
              </h3>
              <p className="text-[11px] text-[var(--text-muted)] truncate max-w-[260px]">
                {getMessagePreview(message)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--accent-teal)]">
            Lexuar nga ({seenEntries.length})
          </div>
          {seenEntries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-color)] p-3 text-center text-xs text-[var(--text-muted)]">
              Ende nuk e ka lexuar asnjë anëtar tjetër.
            </div>
          ) : (
            <div className="space-y-1.5">
              {seenEntries.map(([uname, ts]) => {
                const u = userMap.get(uname);
                return (
                  <div
                    key={uname}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <UserAvatar
                        name={u?.name || uname}
                        initials={u?.initials || uname.slice(1, 3).toUpperCase()}
                        color={u?.color || "#008069"}
                        avatarUrl={u?.avatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-bold text-[var(--text-primary)]">
                          {u?.name || uname}
                        </div>
                        <div className="truncate text-[11px] text-[var(--text-muted)]">{uname}</div>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] font-semibold text-[var(--accent-teal)] tabular-nums">
                      {new Date(ts).toLocaleTimeString("sq-AL", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {unseenMembers.length > 0 && (
          <div className="space-y-2 border-t border-[var(--border-color)] pt-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Ende në pritje ({unseenMembers.length})
            </div>
            <div className="space-y-1.5">
              {unseenMembers.map((uname) => {
                const u = userMap.get(uname);
                return (
                  <div
                    key={`unseen_${uname}`}
                    className="flex items-center gap-2.5 rounded-xl border border-[var(--border-color)]/60 px-3 py-2 text-xs opacity-75"
                  >
                    <UserAvatar
                      name={u?.name || uname}
                      initials={u?.initials || uname.slice(1, 3).toUpperCase()}
                      color={u?.color || "#64748b"}
                      avatarUrl={u?.avatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[var(--text-primary)]">
                        {u?.name || uname}
                      </div>
                      <div className="truncate text-[11px] text-[var(--text-muted)]">{uname}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------------- SCHEDULE CALL LINK MODAL ---------------- */
interface ScheduleCallModalProps {
  open: boolean;
  chat: ChatRoom | null;
  onClose: () => void;
  onCreateScheduledCall: (payload: {
    chatId: string;
    title: string;
    callType: "audio" | "video";
    scheduledFor: number;
  }) => Promise<{ ok: boolean; shareUrl?: string; error?: string }>;
}

export const ScheduleCallModal: React.FC<ScheduleCallModalProps> = ({
  open,
  chat,
  onClose,
  onCreateScheduledCall,
}) => {
  const defaultLocalIso = React.useMemo(() => {
    const dt = new Date(Date.now() + 60 * 60_000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(
      dt.getHours()
    )}:${pad(dt.getMinutes())}`;
  }, []);

  const [title, setTitle] = useState("Takim Video WhatsApp Shqip");
  const [callType, setCallType] = useState<"audio" | "video">("video");
  const [dateTimeLocal, setDateTimeLocal] = useState(defaultLocalIso);
  const [saving, setSaving] = useState(false);
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCreatedUrl(null);
    setErrorMsg(null);
    setCopied(false);
    setTitle(chat ? `Thirrje · ${chat.name}` : "Thirrje e Planifikuar");
  }, [open, chat]);

  if (!open || !chat) return null;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-4 sm:p-5 shadow-2xl space-y-3.5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent-teal)]/15 text-[var(--accent-teal)]">
              <CalendarClock className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                Planifiko Thirrje me Link
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">{chat.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {createdUrl ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200">
              Thirrja u planifikua dhe u ruajt! Ndaje këtë link me pjesëmarrësit:
            </div>
            <div className="break-all rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-3 py-2 text-xs font-mono">
              {createdUrl}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(createdUrl).catch(() => {});
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="flex-1 h-11 rounded-xl bg-[var(--accent-green)] text-xs font-bold text-white cursor-pointer"
              >
                {copied ? "U kopjua!" : "Kopjo Linkun"}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="h-11 rounded-xl border border-[var(--border-color)] px-4 text-xs font-semibold cursor-pointer"
              >
                Mbyll
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ts = new Date(dateTimeLocal).getTime();
              if (!Number.isFinite(ts) || ts < Date.now() - 60_000) {
                setErrorMsg("Zgjidh një datë dhe orë të vlefshme.");
                return;
              }
              setSaving(true);
              setErrorMsg(null);
              try {
                const res = await onCreateScheduledCall({
                  chatId: chat.parentChatId || chat.id,
                  title: title.trim() || "Thirrje e Planifikuar",
                  callType,
                  scheduledFor: ts,
                });
                if (res.ok && res.shareUrl) {
                  setCreatedUrl(res.shareUrl);
                } else {
                  setErrorMsg(res.error || "Planifikimi dështoi.");
                }
              } finally {
                setSaving(false);
              }
            }}
            className="space-y-3"
          >
            <input
              type="text"
              value={title}
              maxLength={80}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Titulli i takimit..."
              className="h-11 w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)] px-3 text-xs outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCallType("video")}
                className={`h-11 rounded-xl border text-xs font-bold cursor-pointer ${
                  callType === "video"
                    ? "border-[var(--accent-teal)] bg-[var(--accent-teal)]/12 text-[var(--accent-teal)]"
                    : "border-[var(--border-color)] bg-[var(--bg-input-muted)]"
                }`}
              >
                Video Call
              </button>
              <button
                type="button"
                onClick={() => setCallType("audio")}
                className={`h-11 rounded-xl border text-xs font-bold cursor-pointer ${
                  callType === "audio"
                    ? "border-[var(--accent-teal)] bg-[var(--accent-teal)]/12 text-[var(--accent-teal)]"
                    : "border-[var(--border-color)] bg-[var(--bg-input-muted)]"
                }`}
              >
                Voice Call
              </button>
            </div>
            <input
              type="datetime-local"
              value={dateTimeLocal}
              onChange={(e) => setDateTimeLocal(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)] px-3 text-xs outline-none"
            />
            {errorMsg && (
              <p className="text-xs font-semibold text-red-600 dark:text-red-400">{errorMsg}</p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="h-11 w-full rounded-xl bg-[var(--accent-green)] text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Duke krijuar linkun..." : "Krijo Linkun e Thirrjes"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};



