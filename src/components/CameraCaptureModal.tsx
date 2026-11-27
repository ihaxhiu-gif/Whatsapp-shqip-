import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  Crop,
  Film,
  Link2,
  Loader2,
  RefreshCw,
  Scissors,
  Send,
  Share2,
  Square,
  SwitchCamera,
  Video,
  X,
} from "lucide-react";
import type { SocialVideoMeta, VideoAspectFormat } from "../types.ts";
import {
  detectSocialVideoPlatform,
  getPlatformBadgeInfo,
  resolveSocialVideoMeta,
} from "../utils/socialVideo.ts";
import { describeMediaPermissionError } from "../utils/permissions.ts";

interface CapturedMediaMeta {
  fileName: string;
  caption?: string;
  duration?: string;
  mimeType: string;
  aspectFormat?: VideoAspectFormat;
  clipTitle?: string;
  viewOnce?: boolean;
}

interface CameraCaptureModalProps {
  open: boolean;
  authToken?: string;
  onClose: () => void;
  onCaptureSend: (kind: "photo" | "video", blob: Blob, meta: CapturedMediaMeta) => void;
  onCaptureForward?: (kind: "photo" | "video", blob: Blob, meta: CapturedMediaMeta) => void;
  onSocialLinkReady?: (
    meta: SocialVideoMeta,
    clipTitle?: string,
    aspectFormat?: VideoAspectFormat
  ) => void;
}

const ASPECT_OPTIONS: Array<{ id: VideoAspectFormat; label: string }> = [
  { id: "original", label: "Origjinal" },
  { id: "9:16", label: "9:16 Vertikal" },
  { id: "1:1", label: "1:1 Katror" },
  { id: "16:9", label: "16:9 Peizazh" },
];

function pickSupportedVideoMimeType(): string {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) {
    return "";
  }
  const candidates = [
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "";
}

function computeCropRect(
  srcW: number,
  srcH: number,
  aspect: VideoAspectFormat
): { sx: number; sy: number; sw: number; sh: number; outW: number; outH: number } {
  if (aspect === "original" || !srcW || !srcH) {
    return { sx: 0, sy: 0, sw: srcW, sh: srcH, outW: srcW, outH: srcH };
  }
  const targetRatio = aspect === "9:16" ? 9 / 16 : aspect === "1:1" ? 1 : 16 / 9;
  const srcRatio = srcW / srcH;
  let sw = srcW;
  let sh = srcH;
  let sx = 0;
  let sy = 0;
  if (srcRatio > targetRatio) {
    sw = Math.round(srcH * targetRatio);
    sx = Math.round((srcW - sw) / 2);
  } else {
    sh = Math.round(srcW / targetRatio);
    sy = Math.round((srcH - sh) / 2);
  }
  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const outW = Math.max(2, Math.round((sw * scale) / 2) * 2);
  const outH = Math.max(2, Math.round((sh * scale) / 2) * 2);
  return { sx, sy, sw, sh, outW, outH };
}

function formatSec(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  open,
  authToken = "",
  onClose,
  onCaptureSend,
  onCaptureForward,
  onSocialLinkReady,
}) => {
  const [mode, setMode] = useState<"photo" | "video" | "social">("photo");
  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  // Clip prep state
  const [caption, setCaption] = useState("");
  const [clipTitle, setClipTitle] = useState("");
  const [aspectFormat, setAspectFormat] = useState<VideoAspectFormat>("original");
  const [videoDurationSec, setVideoDurationSec] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [processingClip, setProcessingClip] = useState(false);
  const [viewOnce, setViewOnce] = useState(false);

  // Social clip prep link mode
  const [socialUrl, setSocialUrl] = useState("");
  const [socialMeta, setSocialMeta] = useState<SocialVideoMeta | null>(null);
  const [socialBusy, setSocialBusy] = useState(false);
  const [socialErr, setSocialErr] = useState<string | null>(null);

  const [captured, setCaptured] = useState<{
    kind: "photo" | "video";
    blob: Blob;
    previewUrl: string;
    mimeType: string;
    duration?: string;
  } | null>(null);

  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const reviewVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordSecRef = useRef(0);
  const mountedRef = useRef(true);

  const stopActiveStream = useCallback(() => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsRecording(false);
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(
    async (targetFacing: "user" | "environment", captureMode: "photo" | "video" | "social") => {
      stopActiveStream();
      if (captureMode === "social") return;
      setCameraError(null);

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Kamera nuk mbështetet ose faqja nuk është me HTTPS.");
        return;
      }

      const needAudio = captureMode === "video";
      const constraintSets: MediaStreamConstraints[] = [
        {
          audio: needAudio
            ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
            : false,
          video: {
            facingMode: targetFacing,
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30, max: 30 },
          },
        },
        {
          audio: needAudio,
          video: {
            facingMode: targetFacing,
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 30 },
          },
        },
        {
          audio: needAudio,
          video: true,
        },
      ];

      let acquired: MediaStream | null = null;
      let lastErr: unknown = null;
      for (const constraints of constraintSets) {
        try {
          acquired = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (!mountedRef.current || !open) {
        acquired?.getTracks().forEach((t) => t.stop());
        return;
      }

      if (!acquired) {
        setCameraError(describeMediaPermissionError(lastErr, captureMode === "video" ? "video" : "camera"));
        return;
      }

      streamRef.current = acquired;
      if (previewVideoRef.current) {
        previewVideoRef.current.srcObject = acquired;
        previewVideoRef.current.muted = true;
        previewVideoRef.current.setAttribute("playsinline", "");
        previewVideoRef.current.setAttribute("webkit-playsinline", "");
        previewVideoRef.current.play().catch(() => {});
      }
      setCameraReady(true);
    },
    [open, stopActiveStream]
  );

  // Release hardware camera if the user switches apps/locks screen while not recording
  useEffect(() => {
    if (!open) return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden" && !isRecording) {
        stopActiveStream();
      } else if (document.visibilityState === "visible" && !captured && mode !== "social" && !streamRef.current) {
        void startCamera(facingMode, mode);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [open, isRecording, captured, mode, facingMode, startCamera, stopActiveStream]);

  useEffect(() => {
    mountedRef.current = true;
    if (!open) {
      stopActiveStream();
      if (captured?.previewUrl) {
        URL.revokeObjectURL(captured.previewUrl);
      }
      setCaptured(null);
      setCaption("");
      setClipTitle("");
      setAspectFormat("original");
      setVideoDurationSec(0);
      setTrimStart(0);
      setTrimEnd(0);
      setSocialUrl("");
      setSocialMeta(null);
      setSocialErr(null);
      return;
    }
    if (!captured) {
      void startCamera(facingMode, mode);
    }
    return () => {
      mountedRef.current = false;
      stopActiveStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, facingMode, mode]);

  useEffect(() => {
    return () => {
      if (captured?.previewUrl) {
        URL.revokeObjectURL(captured.previewUrl);
      }
    };
  }, [captured?.previewUrl]);

  if (!open) return null;

  const handleCapturePhoto = () => {
    const v = previewVideoRef.current;
    if (!v || v.videoWidth === 0 || v.videoHeight === 0) return;

    const maxSide = 1280;
    const scale = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
    const targetW = Math.max(2, Math.round(v.videoWidth * scale));
    const targetH = Math.max(2, Math.round(v.videoHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (facingMode === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const previewUrl = URL.createObjectURL(blob);
        stopActiveStream();
        setCaptured({
          kind: "photo",
          blob,
          previewUrl,
          mimeType: "image/jpeg",
        });
      },
      "image/jpeg",
      0.9
    );
  };

  const handleToggleVideoRecord = () => {
    if (isRecording) {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      setIsRecording(false);
      return;
    }

    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === "undefined") return;

    const mimeType = pickSupportedVideoMimeType();
    chunksRef.current = [];
    recordSecRef.current = 0;
    setRecordSeconds(0);

    try {
      const options: MediaRecorderOptions = {
        videoBitsPerSecond: 2_500_000,
        ...(mimeType ? { mimeType } : {}),
      };
      const recorder = new MediaRecorder(stream, options);
      const finalMime = recorder.mimeType || mimeType || "video/webm";

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const totalSec = Math.max(1, recordSecRef.current);
        const blob = new Blob(chunksRef.current, { type: finalMime });
        if (blob.size === 0) return;
        const previewUrl = URL.createObjectURL(blob);
        stopActiveStream();
        setVideoDurationSec(totalSec);
        setTrimStart(0);
        setTrimEnd(totalSec);
        setCaptured({
          kind: "video",
          blob,
          previewUrl,
          mimeType: finalMime,
          duration: formatSec(totalSec),
        });
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      recordTimerRef.current = setInterval(() => {
        recordSecRef.current += 1;
        setRecordSeconds(recordSecRef.current);
      }, 1000);
    } catch {
      setCameraError("Regjistrimi i videos nuk u nis në këtë pajisje.");
    }
  };

  const handleRetake = () => {
    if (captured?.previewUrl) {
      URL.revokeObjectURL(captured.previewUrl);
    }
    setCaptured(null);
    setCaption("");
    setClipTitle("");
    setAspectFormat("original");
    setVideoDurationSec(0);
    setTrimStart(0);
    setTrimEnd(0);
    void startCamera(facingMode, mode);
  };

  const buildPreparedClip = async (): Promise<{
    blob: Blob;
    mimeType: string;
    duration?: string;
  }> => {
    if (!captured) {
      throw new Error("No media");
    }

    if (captured.kind === "photo") {
      if (aspectFormat === "original") {
        return { blob: captured.blob, mimeType: captured.mimeType };
      }
      const img = new Image();
      img.src = captured.previewUrl;
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej();
      });
      const rect = computeCropRect(img.naturalWidth, img.naturalHeight, aspectFormat);
      const canvas = document.createElement("canvas");
      canvas.width = rect.outW;
      canvas.height = rect.outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return { blob: captured.blob, mimeType: captured.mimeType };
      ctx.drawImage(img, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, rect.outW, rect.outH);
      const croppedBlob = await new Promise<Blob | null>((res) =>
        canvas.toBlob(res, "image/jpeg", 0.92)
      );
      return {
        blob: croppedBlob || captured.blob,
        mimeType: "image/jpeg",
      };
    }

    const dur = Math.max(1, videoDurationSec);
    const isTrimmed = trimStart > 0.25 || trimEnd < dur - 0.25;
    const isCropped = aspectFormat !== "original";
    if (!isTrimmed && !isCropped) {
      return {
        blob: captured.blob,
        mimeType: captured.mimeType,
        duration: captured.duration,
      };
    }

    // Client-side Canvas trim + aspect crop when requested
    try {
      const vid = document.createElement("video");
      vid.src = captured.previewUrl;
      vid.playsInline = true;
      vid.muted = true;
      await new Promise<void>((res) => {
        vid.onloadedmetadata = () => res();
      });
      const rect = computeCropRect(vid.videoWidth || 1280, vid.videoHeight || 720, aspectFormat);
      const canvas = document.createElement("canvas");
      canvas.width = rect.outW;
      canvas.height = rect.outH;
      const ctx = canvas.getContext("2d");
      if (!ctx || typeof canvas.captureStream !== "function" || typeof MediaRecorder === "undefined") {
        return {
          blob: captured.blob,
          mimeType: captured.mimeType,
          duration: formatSec(Math.max(1, trimEnd - trimStart)),
        };
      }

      const canvasStream = canvas.captureStream(30);
      const vCap = (
        vid as HTMLVideoElement & { captureStream?: () => MediaStream }
      ).captureStream?.();
      if (vCap) {
        vCap.getAudioTracks().forEach((t) => canvasStream.addTrack(t));
      }

      const outMime = pickSupportedVideoMimeType() || "video/webm";
      const rec = new MediaRecorder(canvasStream, {
        videoBitsPerSecond: 2_500_000,
        ...(outMime ? { mimeType: outMime } : {}),
      });
      const recChunks: Blob[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recChunks.push(ev.data);
      };

      vid.currentTime = Math.max(0, trimStart);
      await new Promise<void>((res) => {
        vid.onseeked = () => res();
      });

      const donePromise = new Promise<Blob>((res) => {
        rec.onstop = () => {
          res(new Blob(recChunks, { type: rec.mimeType || outMime }));
        };
      });

      rec.start(200);
      await vid.play().catch(() => {});

      const endAt = Math.min(dur, Math.max(trimStart + 0.5, trimEnd));
      await new Promise<void>((res) => {
        const pump = () => {
          if (vid.ended || vid.currentTime >= endAt || !mountedRef.current) {
            vid.pause();
            if (rec.state !== "inactive") rec.stop();
            res();
            return;
          }
          ctx.drawImage(vid, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, rect.outW, rect.outH);
          requestAnimationFrame(pump);
        };
        requestAnimationFrame(pump);
      });

      const trimmedBlob = await donePromise;
      if (trimmedBlob.size > 0) {
        return {
          blob: trimmedBlob,
          mimeType: rec.mimeType || outMime,
          duration: formatSec(Math.max(1, endAt - trimStart)),
        };
      }
    } catch {
      // Fallback safely to original blob
    }

    return {
      blob: captured.blob,
      mimeType: captured.mimeType,
      duration: captured.duration,
    };
  };

  const handleDispatch = async (forwardMode: boolean) => {
    if (!captured || processingClip) return;
    setProcessingClip(true);
    try {
      const prepared = await buildPreparedClip();
      const ext =
        captured.kind === "photo"
          ? "jpg"
          : prepared.mimeType.includes("mp4")
          ? "mp4"
          : "webm";
      const fileName =
        captured.kind === "photo" ? `foto_${Date.now()}.${ext}` : `klip_${Date.now()}.${ext}`;
      const meta: CapturedMediaMeta = {
        fileName,
        caption: caption.trim() || undefined,
        duration: prepared.duration || captured.duration,
        mimeType: prepared.mimeType,
        aspectFormat: aspectFormat !== "original" ? aspectFormat : undefined,
        clipTitle: clipTitle.trim() || undefined,
        viewOnce: !forwardMode && viewOnce ? true : undefined,
      };

      if (forwardMode && onCaptureForward) {
        onCaptureForward(captured.kind, prepared.blob, meta);
      } else {
        onCaptureSend(captured.kind, prepared.blob, meta);
      }
      if (captured.previewUrl) URL.revokeObjectURL(captured.previewUrl);
      setCaptured(null);
      setCaption("");
      setClipTitle("");
      setViewOnce(false);
      onClose();
    } finally {
      setProcessingClip(false);
    }
  };

  const handleResolveSocial = async () => {
    const trimmed = socialUrl.trim();
    if (!trimmed) return;
    if (!detectSocialVideoPlatform(trimmed)) {
      setSocialErr("Vendos një link të vlefshëm nga TikTok, Instagram, Facebook, YouTube ose X.");
      return;
    }
    setSocialErr(null);
    setSocialBusy(true);
    try {
      const meta = await resolveSocialVideoMeta(trimmed, authToken);
      setSocialMeta(meta);
    } finally {
      setSocialBusy(false);
    }
  };

  const mm = String(Math.floor(recordSeconds / 60)).padStart(2, "0");
  const ss = String(recordSeconds % 60).padStart(2, "0");
  const aspectFrameClass =
    aspectFormat === "9:16"
      ? "aspect-[9/16] max-h-full max-w-[300px]"
      : aspectFormat === "1:1"
      ? "aspect-square max-h-full max-w-[340px]"
      : aspectFormat === "16:9"
      ? "aspect-video max-h-full w-full max-w-[560px]"
      : "h-full w-full";

  const socialBadge = socialMeta ? getPlatformBadgeInfo(socialMeta.platform) : null;

  return (
    <div className="fixed inset-0 z-[85] flex h-[100dvh] w-screen flex-col justify-between bg-black text-white select-none">
      {/* Top Bar */}
      <div className="relative z-20 flex items-center justify-between px-4 pt-[max(16px,env(safe-area-inset-top))] pb-3 bg-gradient-to-b from-black/75 to-transparent">
        <button
          type="button"
          onClick={onClose}
          title="Mbyll"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="text-center">
          <div className="text-xs font-bold tracking-wide text-white/95">
            {captured
              ? captured.kind === "photo"
                ? "Parapërgatitje Fotoje"
                : "Parapërgatitje Klipi HD"
              : mode === "social"
              ? "Përgatit Video Sociale"
              : mode === "photo"
              ? "Kamera HD · 720p"
              : isRecording
              ? `Duke regjistruar · ${mm}:${ss}`
              : "Video HD · 720p 30fps"}
          </div>
        </div>

        {!captured && !isRecording && mode !== "social" ? (
          <button
            type="button"
            onClick={() =>
              setFacingMode((prev) => (prev === "user" ? "environment" : "user"))
            }
            title="Ndërro kamerën"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <SwitchCamera className="h-5 w-5" />
          </button>
        ) : (
          <div className="h-11 w-11" />
        )}
      </div>

      {/* Main Content Area */}
      <div className="relative flex-1 overflow-hidden bg-black flex items-center justify-center px-3">
        {captured ? (
          <div className={`relative flex items-center justify-center overflow-hidden rounded-xl border border-white/20 bg-black ${aspectFrameClass}`}>
            {captured.kind === "photo" ? (
              <img
                src={captured.previewUrl}
                alt="Foto e shkrepur"
                className="h-full w-full object-cover"
              />
            ) : (
              <video
                ref={reviewVideoRef}
                src={captured.previewUrl}
                controls
                playsInline
                autoPlay
                onLoadedMetadata={(e) => {
                  const d = Math.round(e.currentTarget.duration || 0);
                  if (Number.isFinite(d) && d > 0) {
                    setVideoDurationSec(d);
                    setTrimStart(0);
                    setTrimEnd(d);
                  }
                }}
                onTimeUpdate={(e) => {
                  if (trimEnd > trimStart && e.currentTarget.currentTime > trimEnd) {
                    e.currentTarget.currentTime = trimStart;
                  }
                }}
                className="h-full w-full object-cover"
              />
            )}
          </div>
        ) : mode === "social" ? (
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#111b21] p-5 space-y-3.5">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Film className="h-4 w-4 text-emerald-400" />
              <span>Importo Video nga TikTok / Instagram / FB</span>
            </div>
            <div className="flex gap-2">
              <div className="flex flex-1 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2">
                <Link2 className="h-4 w-4 text-white/60 shrink-0" />
                <input
                  type="url"
                  value={socialUrl}
                  onChange={(e) => {
                    setSocialUrl(e.target.value);
                    setSocialErr(null);
                  }}
                  placeholder="https://www.tiktok.com/..."
                  className="w-full bg-transparent text-xs text-white outline-none"
                />
              </div>
              <button
                type="button"
                disabled={socialBusy || !socialUrl.trim()}
                onClick={() => void handleResolveSocial()}
                className="rounded-xl bg-[var(--accent-teal)] px-3.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {socialBusy ? "..." : "Kontrollo"}
              </button>
            </div>
            {socialErr && (
              <div className="rounded-lg bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-300">
                {socialErr}
              </div>
            )}
            {socialMeta && socialBadge && (
              <div className="overflow-hidden rounded-xl border border-white/15 bg-black/40">
                {socialMeta.thumbnailUrl && (
                  <img
                    src={socialMeta.thumbnailUrl}
                    alt={socialMeta.title || "Video"}
                    className="max-h-36 w-full object-cover"
                  />
                )}
                <div className="p-3 text-xs">
                  <span
                    className="inline-block rounded px-2 py-0.5 text-[10px] font-bold"
                    style={{ backgroundColor: socialBadge.bg, color: socialBadge.text }}
                  >
                    {socialBadge.label}
                  </span>
                  <div className="mt-1 font-bold line-clamp-2">
                    {socialMeta.title || socialMeta.originalUrl}
                  </div>
                </div>
              </div>
            )}
            <input
              type="text"
              value={clipTitle}
              onChange={(e) => setClipTitle(e.target.value)}
              placeholder="Etiketa / titulli i shpejtë (opsionale)..."
              className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white outline-none"
            />
            {onSocialLinkReady && (
              <button
                type="button"
                disabled={!socialMeta}
                onClick={() => {
                  if (!socialMeta) return;
                  onSocialLinkReady(
                    socialMeta,
                    clipTitle.trim() || undefined,
                    aspectFormat !== "original" ? aspectFormat : undefined
                  );
                  onClose();
                }}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-green)] text-xs font-bold text-white disabled:opacity-45 cursor-pointer"
              >
                <Share2 className="h-4 w-4" />
                Përcill në biseda ose grupe
              </button>
            )}
          </div>
        ) : (
          <>
            <video
              ref={previewVideoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${
                facingMode === "user" ? "-scale-x-100" : ""
              } ${cameraReady ? "opacity-100" : "opacity-0"}`}
            />
            {cameraError && (
              <div className="absolute inset-x-6 rounded-2xl border border-white/15 bg-[#111b21]/90 p-5 text-center space-y-3">
                <p className="text-sm text-white/90">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode, mode)}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--accent-green)] px-5 text-sm font-bold text-white cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" />
                  Provo përsëri
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom Thumb-Zone Controls */}
      <div className="relative z-20 bg-gradient-to-t from-black/90 via-black/75 to-transparent px-4 pt-4 pb-[max(24px,env(safe-area-inset-bottom))]">
        {captured ? (
          <div className="mx-auto flex max-w-lg flex-col gap-2.5">
            {/* Aspect Ratio Selector */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-white/75">
                <Crop className="h-3.5 w-3.5" /> Formati:
              </span>
              {ASPECT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAspectFormat(opt.id)}
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    aspectFormat === opt.id
                      ? "bg-[var(--accent-teal)] text-white"
                      : "bg-white/12 text-white/80 hover:bg-white/20"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Video Trim Sliders */}
            {captured.kind === "video" && videoDurationSec > 1 && (
              <div className="rounded-xl border border-white/15 bg-white/8 px-3 py-2 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between font-bold text-white/85">
                  <span className="inline-flex items-center gap-1">
                    <Scissors className="h-3.5 w-3.5 text-emerald-400" /> Shkurto videon (Trim)
                  </span>
                  <span className="font-mono-tabular text-emerald-300">
                    {formatSec(trimStart)} – {formatSec(trimEnd)} ({formatSec(Math.max(1, trimEnd - trimStart))})
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-0.5 text-[10px] text-white/70">
                    Fillimi ({formatSec(trimStart)})
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0, trimEnd - 1)}
                      step={1}
                      value={trimStart}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setTrimStart(v);
                        if (reviewVideoRef.current) reviewVideoRef.current.currentTime = v;
                      }}
                      className="accent-emerald-400"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5 text-[10px] text-white/70">
                    Fundi ({formatSec(trimEnd)})
                    <input
                      type="range"
                      min={Math.min(videoDurationSec, trimStart + 1)}
                      max={videoDurationSec}
                      step={1}
                      value={trimEnd}
                      onChange={(e) => setTrimEnd(Number(e.target.value))}
                      className="accent-emerald-400"
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={clipTitle}
                onChange={(e) => setClipTitle(e.target.value)}
                placeholder="Etiketa / titulli i klipit..."
                className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/55 outline-none focus:border-[var(--accent-green)]"
              />
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Përshkrimi (opsionale)..."
                className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/55 outline-none focus:border-[var(--accent-green)]"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={processingClip}
                onClick={handleRetake}
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Përsërit
              </button>
              <button
                type="button"
                disabled={processingClip}
                onClick={() => setViewOnce((v) => !v)}
                title="Shiko vetëm një herë (1x)"
                className={`flex h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                  viewOnce
                    ? "border-emerald-400 bg-emerald-500 text-white"
                    : "border-white/25 bg-white/10 text-white/85 hover:bg-white/20"
                }`}
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full border border-current text-[11px] font-extrabold">
                  1
                </span>
                <span>{viewOnce ? "1x Aktiv" : "Një herë"}</span>
              </button>
              {onCaptureForward && !viewOnce && (
                <button
                  type="button"
                  disabled={processingClip}
                  onClick={() => void handleDispatch(true)}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer disabled:opacity-50"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Përcill
                </button>
              )}
              <button
                type="button"
                disabled={processingClip}
                onClick={() => void handleDispatch(false)}
                className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-green)] px-4 text-xs font-bold text-white shadow-lg hover:opacity-95 cursor-pointer disabled:opacity-50"
              >
                {processingClip ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {processingClip ? "Duke përgatitur..." : viewOnce ? "Dërgo 1x" : "Dërgo HD"}
              </button>
            </div>
          </div>
        ) : (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-4">
            {!isRecording && (
              <div className="flex items-center gap-1 rounded-xl bg-white/12 p-1">
                <button
                  type="button"
                  onClick={() => setMode("photo")}
                  className={`flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-colors cursor-pointer ${
                    mode === "photo"
                      ? "bg-white text-[#111b21]"
                      : "text-white/80 hover:text-white"
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" />
                  Foto
                </button>
                <button
                  type="button"
                  onClick={() => setMode("video")}
                  className={`flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-colors cursor-pointer ${
                    mode === "video"
                      ? "bg-white text-[#111b21]"
                      : "text-white/80 hover:text-white"
                  }`}
                >
                  <Video className="h-3.5 w-3.5" />
                  Video
                </button>
                <button
                  type="button"
                  onClick={() => setMode("social")}
                  className={`flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-colors cursor-pointer ${
                    mode === "social"
                      ? "bg-white text-[#111b21]"
                      : "text-white/80 hover:text-white"
                  }`}
                >
                  <Film className="h-3.5 w-3.5" />
                  Link Social
                </button>
              </div>
            )}

            {mode !== "social" && (
              <button
                type="button"
                disabled={!cameraReady}
                onClick={mode === "photo" ? handleCapturePhoto : handleToggleVideoRecord}
                title={
                  mode === "photo"
                    ? "Shkrep foto HD"
                    : isRecording
                    ? "Ndalo regjistrimin"
                    : "Fillo regjistrimin 720p"
                }
                className={`flex h-18 w-18 items-center justify-center rounded-full border-4 border-white transition-transform active:scale-95 disabled:opacity-45 cursor-pointer ${
                  isRecording ? "bg-red-600/30" : "bg-white/20"
                }`}
              >
                {mode === "photo" ? (
                  <span className="h-14 w-14 rounded-full bg-white flex items-center justify-center text-[#111b21]">
                    <Check className="h-6 w-6 opacity-0" />
                  </span>
                ) : isRecording ? (
                  <Square className="h-7 w-7 fill-red-500 text-red-500" />
                ) : (
                  <span className="h-13 w-13 rounded-full bg-red-600" />
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
