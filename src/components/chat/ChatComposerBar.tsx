import React, { Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  BellOff,
  Camera,
  FileAudio,
  FileText,
  Film,
  Image as ImageIcon,
  Images,
  MapPin,
  Mic,
  Paperclip,
  Play,
  Plus,
  Send,
  Smile,
  Square,
  Video,
} from "lucide-react";
import { PollCreatorModal } from "./PollCreatorModal.tsx";
import { InteractiveLocationModal } from "./InteractiveLocationModal.tsx";
import { getChatDraft, saveChatDraft } from "../../utils/chatHelpers.ts";
import type {
  ChatRoom,
  DirectoryUser,
  LocationPayload,
  PollData,
  SocialVideoMeta,
  StickerItem,
  StickerPack,
  UserSession,
  VideoAspectFormat,
} from "../../types.ts";

const LazyCameraCaptureModal = lazy(() =>
  import("../CameraCaptureModal.tsx").then((m) => ({ default: m.CameraCaptureModal }))
);
const LazyStickerPicker = lazy(() =>
  import("../StickerPicker.tsx").then((m) => ({ default: m.StickerPicker }))
);

function createFallbackWavBlob(seconds = 1): Blob {
  const sampleRate = 8000;
  const numSamples = sampleRate * seconds;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);
  return new Blob([buffer], { type: "audio/wav" });
}

interface SpeechRecLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export interface ChatComposerBarProps {
  chat: ChatRoom;
  session: UserSession;
  directoryUsers: DirectoryUser[];
  stickerPacks: StickerPack[];
  replyingTo: { id: string; author: string; text: string } | null;
  devComposerMode: "internal" | "system";
  isSilentMode: boolean;
  composerLocked: boolean;
  focusTrigger: number;
  onClearReply: () => void;
  onChangeDevMode: (m: "internal" | "system") => void;
  onToggleSilentMode: (val: boolean) => void;
  onImportOrCreateStickerPack: (payload: {
    name: string;
    stickers: StickerItem[];
    isPublic?: boolean;
  }) => Promise<void>;
  onSendSticker: (
    pack: StickerPack,
    sticker: StickerItem,
    replyTo: { id: string; author: string; text: string } | null,
    devMode: "internal" | "system",
    silent: boolean
  ) => void;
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
      viewOnce?: boolean;
    }
  ) => void;
  onOpenSocialVideoModal: (initialUrl?: string) => void;
  onTypingChange: (isTyping: boolean) => void;
  onDraftChange?: (chatId: string, draftText: string) => void;
}

export const ChatComposerBar = memo<ChatComposerBarProps>(
  ({
    chat,
    session,
    directoryUsers,
    stickerPacks,
    replyingTo,
    devComposerMode,
    isSilentMode,
    composerLocked,
    focusTrigger,
    onClearReply,
    onChangeDevMode,
    onToggleSilentMode,
    onImportOrCreateStickerPack,
    onSendSticker,
    onSendText,
    onSendPoll,
    onSendLocation,
    onSendGif,
    onSendMediaFile,
    onSendDocOrSimulatedVoice,
    onCaptureForward,
    onOpenSocialVideoModal,
    onTypingChange,
    onDraftChange,
  }) => {
    const [inputText, setInputText] = useState("");
    const [activePopover, setActivePopover] = useState<"emoji" | "attach" | null>(null);
    const [isRecordingVoice, setIsRecordingVoice] = useState(false);
    const [liveTranscript, setLiveTranscript] = useState("");
    const [isViewOnceMode, setIsViewOnceMode] = useState(false);
    const [cameraModalOpen, setCameraModalOpen] = useState(false);
    const [pollModalOpen, setPollModalOpen] = useState(false);
    const [locationModalOpen, setLocationModalOpen] = useState(false);
    const [locationNotice, setLocationNotice] = useState<string | null>(null);
    const [stagedFiles, setStagedFiles] = useState<
      Array<{
        id: string;
        file: File;
        previewUrl: string;
        kind: "photo" | "video" | "voice";
      }>
    >([]);
    const [sendingBatch, setSendingBatch] = useState(false);

    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const speechRecRef = useRef<SpeechRecLike | null>(null);
    const transcriptBufRef = useRef("");
    const voiceChunksRef = useRef<Blob[]>([]);
    const recordStartRef = useRef<number>(0);
    const isViewOnceRef = useRef<boolean>(false);
    isViewOnceRef.current = isViewOnceMode;
    const stagedFilesRef = useRef(stagedFiles);
    stagedFilesRef.current = stagedFiles;

    const clearStagedFiles = useCallback(() => {
      setStagedFiles((prev) => {
        prev.forEach((item) => {
          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        });
        return [];
      });
    }, []);

    useEffect(() => {
      setActivePopover(null);
      setIsViewOnceMode(false);
      setLocationNotice(null);
      clearStagedFiles();
      const restored = getChatDraft(chat.id);
      setInputText(restored);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.style.height = "auto";
          if (restored) {
            textareaRef.current.style.height = `${Math.min(
              textareaRef.current.scrollHeight,
              120
            )}px`;
          }
        }
      });
    }, [chat.id, clearStagedFiles]);

    useEffect(() => {
      if (!activePopover) return;
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") setActivePopover(null);
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }, [activePopover]);

    useEffect(() => {
      return () => {
        stagedFilesRef.current.forEach((item) => {
          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        });
        try {
          speechRecRef.current?.stop();
        } catch {
          // ignore
        }
      };
    }, []);

    useEffect(() => {
      if (focusTrigger > 0) {
        textareaRef.current?.focus();
      }
    }, [focusTrigger]);

    const handleTextChange = (val: string) => {
      setInputText(val);
      saveChatDraft(chat.id, val);
      onDraftChange?.(chat.id, val);
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
        textareaRef.current.style.height = `${Math.min(
          textareaRef.current.scrollHeight,
          120
        )}px`;
      }
      onTypingChange(val.trim().length > 0);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (val.trim().length > 0) {
        typingTimeoutRef.current = setTimeout(() => {
          onTypingChange(false);
        }, 2200);
      }
    };

    const handleSend = async () => {
      if (sendingBatch) return;
      const trimmed = inputText.trim();

      if (stagedFiles.length > 0) {
        const itemsToSend = [...stagedFiles];
        const useViewOnce = isViewOnceRef.current;
        setSendingBatch(true);
        setInputText("");
        saveChatDraft(chat.id, "");
        onDraftChange?.(chat.id, "");
        if (textareaRef.current) textareaRef.current.style.height = "auto";
        clearStagedFiles();
        if (useViewOnce) setIsViewOnceMode(false);
        const currentReply = replyingTo;
        onClearReply();
        setActivePopover(null);
        onTypingChange(false);

        try {
          for (let i = 0; i < itemsToSend.length; i++) {
            const item = itemsToSend[i];
            await onSendMediaFile(
              item.kind,
              item.file,
              {
                fileName: item.file.name,
                caption: i === 0 ? trimmed : "",
                mimeType:
                  item.file.type ||
                  (item.kind === "video"
                    ? "video/mp4"
                    : item.kind === "voice"
                    ? "audio/mpeg"
                    : "image/jpeg"),
                viewOnce: useViewOnce || undefined,
              },
              i === 0 ? currentReply : null,
              devComposerMode,
              isSilentMode
            );
          }
        } finally {
          setSendingBatch(false);
        }
        return;
      }

      if (!trimmed) return;
      const mentionMatches = trimmed.match(/@[a-z0-9._-]+/gi) || [];
      const mentions = Array.from(new Set(mentionMatches.map((m) => m.toLowerCase())));
      onSendText(trimmed, replyingTo, devComposerMode, mentions, isSilentMode);
      setInputText("");
      saveChatDraft(chat.id, "");
      onDraftChange?.(chat.id, "");
      onClearReply();
      setActivePopover(null);
      onTypingChange(false);
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
    };

    const mentionCandidates = useMemo(() => {
      const mentionMatch = inputText.match(/(?:^|\s)@([a-z0-9._-]*)$/i);
      if (!mentionMatch) return [];
      const mentionQuery = mentionMatch[1].toLowerCase();
      return chat.participants
        .filter((p) => p !== session.username && p !== "@developer")
        .map((uname) => {
          const u = directoryUsers.find((d) => d.username === uname);
          return (
            u || {
              username: uname,
              name: uname.slice(1),
              initials: uname.slice(1, 3).toUpperCase(),
              color: "#008069",
              bio: "",
            }
          );
        })
        .filter(
          (u) =>
            u.username.toLowerCase().includes(mentionQuery) ||
            u.name.toLowerCase().includes(mentionQuery)
        );
    }, [chat.participants, inputText, session.username, directoryUsers]);

    const insertMention = (uname: string) => {
      const next = inputText.replace(/@([a-z0-9._-]*)$/i, `${uname} `);
      handleTextChange(next);
      textareaRef.current?.focus();
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (mentionCandidates.length > 0 && (e.key === "Tab" || e.key === "Enter")) {
        e.preventDefault();
        insertMention(mentionCandidates[0].username);
        return;
      }
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        void handleSend();
      }
    };

    const triggerFilePicker = (accept: string) => {
      setActivePopover(null);
      if (!fileInputRef.current) return;
      fileInputRef.current.accept = accept;
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    };

    const classifyFileKind = (file: File): "photo" | "video" | "voice" => {
      const isVideo =
        file.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(file.name);
      const isAudio =
        !isVideo &&
        (file.type.startsWith("audio/") ||
          /\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i.test(file.name));
      return isVideo ? "video" : isAudio ? "voice" : "photo";
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []);
      if (files.length === 0) return;

      if (files.length === 1 && stagedFiles.length === 0) {
        const file = files[0];
        const kind = classifyFileKind(file);
        const caption = inputText.trim();
        if (caption) {
          setInputText("");
          saveChatDraft(chat.id, "");
          onDraftChange?.(chat.id, "");
          if (textareaRef.current) textareaRef.current.style.height = "auto";
        }
        const useViewOnce = isViewOnceRef.current;
        void onSendMediaFile(
          kind,
          file,
          {
            fileName: file.name,
            caption,
            mimeType:
              file.type ||
              (kind === "video" ? "video/mp4" : kind === "voice" ? "audio/mpeg" : "image/jpeg"),
            viewOnce: useViewOnce || undefined,
          },
          replyingTo,
          devComposerMode,
          isSilentMode
        );
        if (useViewOnce) setIsViewOnceMode(false);
        onClearReply();
        return;
      }

      const additions = files.slice(0, Math.max(0, 10 - stagedFiles.length)).map((file, idx) => {
        const kind = classifyFileKind(file);
        return {
          id: `${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
          file,
          previewUrl: kind === "voice" ? "" : URL.createObjectURL(file),
          kind,
        };
      });
      if (additions.length > 0) {
        setStagedFiles((prev) => [...prev, ...additions]);
        textareaRef.current?.focus();
      }
    };

    const startSpeechTranscription = () => {
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecLike;
        webkitSpeechRecognition?: new () => SpeechRecLike;
      };
      const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      transcriptBufRef.current = "";
      setLiveTranscript("");
      if (!SpeechCtor) return;
      try {
        const rec = new SpeechCtor();
        rec.lang = "sq-AL";
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (ev) => {
          const parts: string[] = [];
          for (let i = 0; i < ev.results.length; i++) {
            const txt = ev.results[i]?.[0]?.transcript;
            if (txt) parts.push(txt.trim());
          }
          const combined = parts.join(" ").trim();
          transcriptBufRef.current = combined;
          setLiveTranscript(combined);
        };
        rec.onerror = () => {
          // ignore speech recognition errors quietly
        };
        rec.start();
        speechRecRef.current = rec;
      } catch {
        // unsupported or permission denied
      }
    };

    const stopSpeechTranscription = (): string => {
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
      const finalTxt = transcriptBufRef.current.trim();
      setLiveTranscript("");
      return finalTxt;
    };

    const handleVoiceButtonClick = async () => {
      if (isRecordingVoice) {
        mediaRecorderRef.current?.stop();
        setIsRecordingVoice(false);
        return;
      }

      if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function") {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const recorder = new MediaRecorder(stream);
          voiceChunksRef.current = [];
          recordStartRef.current = Date.now();
          startSpeechTranscription();

          recorder.ondataavailable = (ev) => {
            if (ev.data.size > 0) voiceChunksRef.current.push(ev.data);
          };
          recorder.onstop = () => {
            stream.getTracks().forEach((t) => t.stop());
            const transcript = stopSpeechTranscription();
            const elapsedSec = Math.max(
              1,
              Math.round((Date.now() - recordStartRef.current) / 1000)
            );
            const mins = Math.floor(elapsedSec / 60);
            const secs = String(elapsedSec % 60).padStart(2, "0");
            const dur = `${mins}:${secs}`;
            const blob = new Blob(voiceChunksRef.current, { type: "audio/webm" });
            const useViewOnce = isViewOnceRef.current;
            void onSendMediaFile(
              "voice",
              blob,
              {
                duration: dur,
                transcript: transcript || undefined,
                mimeType: "audio/webm",
                viewOnce: useViewOnce || undefined,
              },
              replyingTo,
              devComposerMode,
              isSilentMode
            );
            if (useViewOnce) setIsViewOnceMode(false);
            onClearReply();
          };
          mediaRecorderRef.current = recorder;
          recorder.start();
          setIsRecordingVoice(true);
          return;
        } catch {
          stopSpeechTranscription();
        }
      }

      const useViewOnce = isViewOnceRef.current;
      if (useViewOnce) {
        const wavBlob = createFallbackWavBlob(2);
        void onSendMediaFile(
          "voice",
          wavBlob,
          { duration: "0:02", mimeType: "audio/wav", viewOnce: true },
          replyingTo,
          devComposerMode,
          isSilentMode
        );
        setIsViewOnceMode(false);
        onClearReply();
        return;
      }

      const secs = 2 + Math.floor(Math.random() * 6);
      onSendDocOrSimulatedVoice(
        "voice",
        { duration: `0:0${secs}` },
        replyingTo,
        devComposerMode,
        isSilentMode
      );
      onClearReply();
    };

    const handleShareLocation = () => {
      setActivePopover(null);
      setLocationNotice(null);
      setLocationModalOpen(true);
    };

    if (composerLocked) return null;

    return (
      <>
        {session.isDeveloper && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-color)] bg-[var(--bg-header)] px-3 py-1.5 text-[11.5px]">
            <span className="font-semibold text-[var(--text-secondary)]">
              Modaliteti (@developer i padukshëm):
            </span>
            <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-panel)] p-0.5 border border-[var(--border-color)]">
              <button
                type="button"
                onClick={() => onChangeDevMode("internal")}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  devComposerMode === "internal"
                    ? "bg-amber-600 text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Shënim i fshehtë
              </button>
              <button
                type="button"
                onClick={() => onChangeDevMode("system")}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  devComposerMode === "system"
                    ? "bg-[var(--accent-teal)] text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Njoftim Sistemi
              </button>
            </div>
          </div>
        )}

        {locationNotice && (
          <div className="flex items-center justify-between gap-2 border-t border-[var(--border-color)] bg-[var(--accent-teal)]/10 px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-teal)]">
            <span>{locationNotice}</span>
            <button
              type="button"
              onClick={() => setLocationNotice(null)}
              className="text-xs font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {isRecordingVoice && (
          <div className="flex items-center justify-between gap-2 border-t border-red-500/25 bg-red-500/10 px-3.5 py-1.5 text-xs text-red-700 dark:text-red-300">
            <span className="font-semibold">
              Regjistrim zanor aktiv{liveTranscript ? ` · "${liveTranscript}"` : "..."}
            </span>
          </div>
        )}

        {replyingTo && (
          <div className="border-t border-[var(--border-color)] bg-[var(--bg-header)] px-3 pt-1.5">
            <div
              className="flex items-center justify-between gap-2.5 rounded-[9px] bg-[var(--bg-panel)] px-3 py-1.5"
              style={{ borderLeft: "4px solid var(--accent-teal)" }}
            >
              <div className="min-w-0 flex-1">
                <div className="text-[11.5px] font-bold text-[var(--accent-teal)]">
                  Përgjigje për {replyingTo.author}
                </div>
                <div className="truncate text-xs text-[var(--text-secondary)]">
                  {replyingTo.text}
                </div>
              </div>
              <button
                type="button"
                onClick={onClearReply}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {activePopover === "emoji" && (
          <Suspense fallback={null}>
            <LazyStickerPicker
              open={true}
              authToken={session.token}
              packs={stickerPacks}
              onClose={() => setActivePopover(null)}
              onSelectEmoji={(em) => {
                handleTextChange(inputText + em);
                textareaRef.current?.focus();
              }}
              onSendSticker={(pack, sticker) => {
                onSendSticker(pack, sticker, replyingTo, devComposerMode, isSilentMode);
                onClearReply();
              }}
              onSendGif={(gifPayload) => {
                onSendGif?.(gifPayload, replyingTo, devComposerMode, isSilentMode);
                onClearReply();
              }}
              onImportOrCreatePack={onImportOrCreateStickerPack}
            />
          </Suspense>
        )}

        {activePopover === "attach" && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setActivePopover(null)}
            />
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-[70px] right-14 sm:right-auto sm:left-[54px] z-35 w-[275px] max-h-[60dvh] overflow-y-auto rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-2 shadow-[var(--shadow-soft)]"
            >
              <button
                type="button"
                onClick={() => {
                  setActivePopover(null);
                  setCameraModalOpen(true);
                }}
                className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Camera className="h-4 w-4 text-[var(--accent-teal)]" /> Kamera HD (Clip Studio)
              </button>
              <button
                type="button"
                onClick={() => {
                  setActivePopover(null);
                  setPollModalOpen(true);
                }}
                className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <BarChart3 className="h-4 w-4 text-amber-500" /> Krijo Sondazh / Votim
              </button>
              <button
                type="button"
                onClick={handleShareLocation}
                className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <MapPin className="h-4 w-4 text-emerald-500" /> Ndaj Vendndodhjen (me leje)
              </button>
              <button
                type="button"
                onClick={() => {
                  setActivePopover(null);
                  onOpenSocialVideoModal();
                }}
                className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Film className="h-4 w-4 text-pink-500" /> Video TikTok / IG / FB
              </button>
              <button
                type="button"
                onClick={() => triggerFilePicker("image/*,video/*")}
                className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Images className="h-4 w-4 text-[var(--accent-teal)]" /> Foto & Video (shumë)
              </button>
              <button
                type="button"
                onClick={() => triggerFilePicker("image/*")}
                className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <ImageIcon className="h-4 w-4 text-sky-500" /> Foto nga pajisja
              </button>
              <button
                type="button"
                onClick={() => triggerFilePicker("video/*")}
                className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Video className="h-4 w-4 text-purple-500" /> Video nga pajisja
              </button>
              <button
                type="button"
                onClick={() => triggerFilePicker("audio/*")}
                className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <FileAudio className="h-4 w-4 text-amber-500" /> Audio nga pajisja
              </button>
              <button
                type="button"
                onClick={() => {
                  setActivePopover(null);
                  onSendDocOrSimulatedVoice(
                    "doc",
                    { fileName: "Specifikimet_WhatsApp_E2EE.pdf" },
                    replyingTo,
                    devComposerMode,
                    isSilentMode
                  );
                  onClearReply();
                }}
                className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <FileText className="h-4 w-4 text-emerald-500" /> Dokument PDF
              </button>

              <div className="my-1 border-t border-[var(--border-color)] sm:hidden" />

              <button
                type="button"
                onClick={() => {
                  setIsViewOnceMode((v) => !v);
                  setActivePopover(null);
                }}
                className={`flex sm:hidden min-h-[42px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[13px] cursor-pointer ${
                  isViewOnceMode
                    ? "bg-[var(--accent-teal)]/15 font-bold text-[var(--accent-teal)]"
                    : "text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full border border-dashed border-current text-[10px] font-extrabold">
                    1
                  </span>
                  <span>Shiko vetëm një herë (1x)</span>
                </span>
                <span className="text-[11px] font-bold">{isViewOnceMode ? "Aktiv" : "Jo"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleSilentMode(!isSilentMode);
                  setActivePopover(null);
                }}
                className={`flex sm:hidden min-h-[42px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[13px] cursor-pointer ${
                  isSilentMode
                    ? "bg-[var(--accent-teal)]/15 font-bold text-[var(--accent-teal)]"
                    : "text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {isSilentMode ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
                  <span>Mesazh pa tingull</span>
                </span>
                <span className="text-[11px] font-bold">{isSilentMode ? "Aktiv" : "Jo"}</span>
              </button>
            </div>
          </>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleFileChange}
        />

        {stagedFiles.length > 0 && (
          <div className="border-t border-[var(--border-color)] bg-[var(--bg-header)] px-3 py-2">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-[var(--text-secondary)]">
              <span className="tabular-nums">
                {stagedFiles.length}{" "}
                {stagedFiles.length === 1 ? "skedar i zgjedhur" : "skedarë të zgjedhur"}
              </span>
              <button
                type="button"
                onClick={clearStagedFiles}
                className="text-red-500 hover:underline cursor-pointer"
              >
                Pastro të gjitha
              </button>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {stagedFiles.map((item) => (
                <div
                  key={item.id}
                  className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[var(--border-color)] bg-black/20"
                >
                  {item.kind === "photo" && item.previewUrl ? (
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="h-full w-full object-cover"
                    />
                  ) : item.kind === "video" && item.previewUrl ? (
                    <>
                      <video
                        src={item.previewUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white">
                        <Play className="h-4 w-4" />
                      </span>
                    </>
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-[var(--accent-teal)]">
                      <FileAudio className="h-6 w-6" />
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label="Hiq skedarin"
                    onClick={() => {
                      setStagedFiles((prev) => {
                        const target = prev.find((x) => x.id === item.id);
                        if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
                        return prev.filter((x) => x.id !== item.id);
                      });
                    }}
                    className="absolute top-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-[10px] font-bold text-white cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              ))}
              {stagedFiles.length < 10 && (
                <button
                  type="button"
                  onClick={() => triggerFilePicker("image/*,video/*")}
                  className="flex h-16 w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[var(--border-color)] bg-[var(--bg-panel)] text-[10.5px] font-bold text-[var(--accent-teal)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Shto</span>
                </button>
              )}
            </div>
          </div>
        )}

        {mentionCandidates.length > 0 && (
          <div className="mx-3 mb-1 max-h-44 overflow-y-auto rounded-xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-1.5 shadow-[var(--shadow-soft)]">
            <div className="px-2 py-1 text-[10.5px] font-bold uppercase text-[var(--text-muted)]">
              Përmend anëtarin (@username)
            </div>
            {mentionCandidates.map((u) => (
              <button
                key={u.username}
                type="button"
                onClick={() => insertMention(u.username)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                  style={{ backgroundColor: u.color || "#008069" }}
                >
                  {u.initials}
                </span>
                <span className="font-bold text-[var(--text-primary)]">{u.name}</span>
                <span className="text-[var(--accent-teal)]">{u.username}</span>
              </button>
            ))}
          </div>
        )}

        <div className="relative flex flex-col bg-[var(--chat-bg)]/95">
          {isSilentMode && (
            <div className="flex items-center justify-between bg-slate-500/15 px-3.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <BellOff className="h-3 w-3 text-[var(--accent-teal)]" />
                Modaliteti i heshtur aktiv — marrësi nuk dëgjon tingull njoftimi
              </span>
              <button
                type="button"
                onClick={() => onToggleSilentMode(false)}
                className="text-[10.5px] font-bold text-[var(--accent-teal)] cursor-pointer"
              >
                Çaktivizo
              </button>
            </div>
          )}

          {isViewOnceMode && (
            <div className="flex items-center justify-between bg-[var(--accent-teal)]/12 px-3.5 py-1 text-[11px] font-semibold text-[var(--accent-teal)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-dashed border-[var(--accent-teal)] text-[10px] font-extrabold">
                  1
                </span>
                Shiko vetëm një herë aktiv — foto, video ose audio tjetër mbyllet pas 1 hapjeje
              </span>
              <button
                type="button"
                onClick={() => setIsViewOnceMode(false)}
                className="text-[10.5px] font-bold underline cursor-pointer"
              >
                Çaktivizo
              </button>
            </div>
          )}

          <div className="flex min-h-[62px] items-end gap-1.5 px-2.5 sm:px-3 pt-1.5 pb-[max(8px,env(safe-area-inset-bottom))]">
            <div className="flex min-h-[44px] min-w-0 flex-1 items-end gap-0.5 rounded-[24px] bg-[var(--bg-panel)] px-1.5 py-1 shadow-xs border border-[var(--border-color)]/70">
              <button
                type="button"
                title="Emoji & Ngjitëse"
                onClick={() => setActivePopover(activePopover === "emoji" ? null : "emoji")}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Smile className="h-5 w-5" />
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                value={inputText}
                onChange={(e) => handleTextChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isRecordingVoice
                    ? "Duke regjistruar me transkriptim..."
                    : isSilentMode
                    ? "Mesazh pa tingull..."
                    : "Mesazh"
                }
                className="max-h-[120px] min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2 text-[15px] sm:text-sm leading-[19px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
              />

              <button
                type="button"
                aria-pressed={isViewOnceMode}
                title={
                  isViewOnceMode
                    ? "Hiq modalitetin Shiko vetëm një herë (1x)"
                    : "Dërgo foto/video/audio Shiko vetëm një herë (1x)"
                }
                onClick={() => setIsViewOnceMode((v) => !v)}
                className={`hidden sm:flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
                  isViewOnceMode
                    ? "bg-[var(--accent-teal)] text-white"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full border-2 text-[11px] font-extrabold leading-none ${
                    isViewOnceMode
                      ? "border-white text-white"
                      : "border-dashed border-current"
                  }`}
                >
                  1
                </span>
              </button>

              <button
                type="button"
                title={isSilentMode ? "Mesazh me zë" : "Dërgo mesazh të heshtur (pa tingull)"}
                onClick={() => onToggleSilentMode(!isSilentMode)}
                className={`hidden sm:flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
                  isSilentMode
                    ? "bg-[var(--accent-teal)]/15 text-[var(--accent-teal)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                {isSilentMode ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
              </button>

              <button
                type="button"
                title="Bashkëngjit media, sondazh ose opsione"
                onClick={() => setActivePopover(activePopover === "attach" ? null : "attach")}
                className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
                  activePopover === "attach"
                    ? "bg-[var(--accent-teal)]/15 text-[var(--accent-teal)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                <Paperclip className="h-5 w-5" />
                {(isViewOnceMode || isSilentMode) && (
                  <span className="sm:hidden absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[var(--accent-green)]" />
                )}
              </button>

              {inputText.trim().length === 0 && (
                <button
                  type="button"
                  title="Kamera HD (Clip Studio)"
                  onClick={() => setCameraModalOpen(true)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Camera className="h-5 w-5" />
                </button>
              )}
            </div>

            {inputText.trim().length > 0 || stagedFiles.length > 0 ? (
              <button
                type="button"
                disabled={sendingBatch}
                title="Dërgo"
                onClick={() => void handleSend()}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent-green)] text-white shadow-sm transition-transform active:scale-95 hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-[18px] w-[18px]" />
              </button>
            ) : (
              <button
                type="button"
                title={isRecordingVoice ? "Ndalo dhe dërgo" : "Mesazh zanor me transkriptim"}
                onClick={handleVoiceButtonClick}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-sm transition-transform active:scale-95 cursor-pointer ${
                  isRecordingVoice
                    ? "bg-red-600 text-white"
                    : "bg-[var(--accent-green)] text-white hover:opacity-95"
                }`}
              >
                {isRecordingVoice ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}
              </button>
            )}
          </div>
        </div>

        <PollCreatorModal
          open={pollModalOpen}
          onClose={() => setPollModalOpen(false)}
          onCreatePoll={(poll) => {
            onSendPoll(poll, replyingTo, devComposerMode, isSilentMode);
            onClearReply();
          }}
        />

        <InteractiveLocationModal
          open={locationModalOpen}
          onClose={() => setLocationModalOpen(false)}
          onSendLocation={(loc) => {
            onSendLocation(loc, replyingTo, devComposerMode, isSilentMode);
            onClearReply();
          }}
        />

        {cameraModalOpen && (
          <Suspense fallback={null}>
            <LazyCameraCaptureModal
              open={true}
              authToken={session.token}
              onClose={() => setCameraModalOpen(false)}
              onCaptureSend={(kind, blob, meta) => {
                const useViewOnce = Boolean(meta.viewOnce || isViewOnceRef.current);
                onSendMediaFile(
                  kind,
                  blob,
                  { ...meta, viewOnce: useViewOnce || undefined },
                  replyingTo,
                  devComposerMode,
                  isSilentMode
                );
                if (useViewOnce) setIsViewOnceMode(false);
                onClearReply();
              }}
              onCaptureForward={(kind, blob, meta) => {
                onCaptureForward(kind, blob, meta);
              }}
              onSocialLinkReady={(meta: SocialVideoMeta) => {
                onOpenSocialVideoModal(meta.originalUrl);
              }}
            />
          </Suspense>
        )}
      </>
    );
  }
);
ChatComposerBar.displayName = "ChatComposerBar";
