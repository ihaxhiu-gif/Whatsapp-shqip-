import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  EyeOff,
  Hand,
  Link2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MonitorOff,
  PhoneOff,
  PictureInPicture2,
  RefreshCw,
  ShieldCheck,
  Smile,
  Sparkles,
  SwitchCamera,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { CallQualityMode, CallTelemetryStats, DirectoryUser } from "../types.ts";
import { apiUrl } from "../utils/apiConfig.ts";
import { getSharedCallAudioContext, unlockSharedCallAudio } from "../utils/sound.ts";
import {
  setNativeCallAudioMode,
  startNativeOngoingCallService,
  stopNativeOngoingCallService,
} from "../utils/nativeCalls.ts";
import { createVoiceIsolationPipeline, type ProcessedAudioPipeline } from "../utils/audioProcessor.ts";
import { selectActiveVideoSlotUsernames } from "../utils/sfuAdapter.ts";
import {
  applyAudioFirstParameters,
  applyHardwareCodecPreferences,
  computeAdaptiveVideoParameters,
  getInitialVideoSenderProfile,
  isMobileUserAgent,
  tuneOpusAudioInSdp,
} from "../utils/webrtcStats.ts";

export type CameraFilterId =
  | "none"
  | "blur"
  | "studio_bg"
  | "crisp"
  | "warm"
  | "soft"
  | "night"
  | "bw";

export const CAMERA_FILTERS: Array<{ id: CameraFilterId; label: string; cssFilter: string }> = [
  { id: "none", label: "Origjinale", cssFilter: "none" },
  { id: "blur", label: "Turbullo Sfondin", cssFilter: "blur(10px)" },
  { id: "studio_bg", label: "Sfond Studio", cssFilter: "contrast(1.06) saturate(1.1)" },
  { id: "crisp", label: "HD Qartë", cssFilter: "contrast(1.12) saturate(1.14) brightness(1.04)" },
  { id: "warm", label: "Diell", cssFilter: "sepia(0.22) saturate(1.25) brightness(1.05)" },
  { id: "soft", label: "Studio", cssFilter: "brightness(1.08) contrast(0.96) saturate(1.08)" },
  { id: "night", label: "Dritë Nate", cssFilter: "brightness(1.28) contrast(1.08)" },
  { id: "bw", label: "Bardhë e Zi", cssFilter: "grayscale(1) contrast(1.15)" },
];

export interface CallSignalEvent {
  seq?: number;
  chatId: string;
  action:
    | "ring"
    | "accept"
    | "reject"
    | "end"
    | "leave"
    | "join"
    | "offer"
    | "answer"
    | "ice"
    | "hand_raise"
    | "reaction";
  callType: "audio" | "video";
  callId?: string;
  toUsername?: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  emoji?: string;
  raised?: boolean;
  fromUsername?: string;
  fromName?: string;
  fromInitials?: string;
  fromColor?: string;
  isGroup?: boolean;
  chatName?: string;
  forDevObserver?: boolean;
}

export interface CallMediaEvent {
  chatId: string;
  callId: string;
  kind: "audio" | "video";
  data: string;
  sampleRate?: number;
  fromUsername?: string;
  fromName?: string;
  fromInitials?: string;
  fromColor?: string;
  forDevObserver?: boolean;
}

export interface DevTapEvent {
  callId: string;
  chatId: string;
  active: boolean;
}

interface RemotePeerMedia {
  username: string;
  name: string;
  initials: string;
  color: string;
  stream: MediaStream | null;
  hasVideo: boolean;
  hasRelayVideo?: boolean;
  joinedAt?: number;
}

interface FloatingReaction {
  id: string;
  emoji: string;
  senderName: string;
}

interface CallModalProps {
  open: boolean;
  role: "caller" | "callee";
  callId: string;
  chatId: string;
  callType: "audio" | "video";
  isGroup?: boolean;
  isSilentObserver?: boolean;
  myUsername: string;
  authToken: string;
  targetName: string;
  targetInitials: string;
  targetColor: string;
  directoryUsers: DirectoryUser[];
  iceServers?: RTCIceServer[];
  registerSignalHandler: (handler: ((sig: CallSignalEvent) => void) | null) => void;
  registerMediaHandler: (handler: ((evt: CallMediaEvent) => void) | null) => void;
  registerDevTapHandler?: (handler: ((evt: DevTapEvent) => void) | null) => void;
  onSendSignal: (payload: Omit<CallSignalEvent, "fromUsername" | "fromName">) => void;
  onSendMedia: (payload: Omit<CallMediaEvent, "fromUsername" | "fromName">) => void;
  onSendRawWs?: (payload: Record<string, unknown>) => void;
  onEndCall: (durationSec: number, endedByRemote?: boolean) => void;
}

export const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label}_TIMEOUT`)), ms);
    promise.then(
      (val) => {
        clearTimeout(t);
        resolve(val);
      },
      (err) => {
        clearTimeout(t);
        reject(err);
      }
    );
  });
}

function int16ToBase64(int16: Int16Array): string {
  const bytes = new Uint8Array(int16.buffer, int16.byteOffset, int16.byteLength);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToInt16(b64: string): Int16Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

function downsampleTo16kInt16(input: Float32Array, inputSampleRate: number): Int16Array {
  const targetRate = 16000;
  if (inputSampleRate <= targetRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = inputSampleRate / targetRate;
  const outLength = Math.floor(input.length / ratio);
  const out = new Int16Array(outLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < outLength) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
      accum += input[i];
      count++;
    }
    const sample = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    out[offsetResult] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return out;
}

let cachedWebpSupported: boolean | null = null;
function supportsWebpCanvas(): boolean {
  if (cachedWebpSupported !== null) return cachedWebpSupported;
  try {
    const c = document.createElement("canvas");
    c.width = 2;
    c.height = 2;
    cachedWebpSupported = c.toDataURL("image/webp", 0.72).startsWith("data:image/webp");
  } catch {
    cachedWebpSupported = false;
  }
  return cachedWebpSupported;
}

async function tuneVideoSenderQuality(sender: RTCRtpSender, isScreen = false): Promise<void> {
  try {
    if (sender.track && "contentHint" in sender.track) {
      sender.track.contentHint = isScreen ? "detail" : "motion";
    }
    const profile = getInitialVideoSenderProfile(isMobileUserAgent(), isScreen);
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    const enc = params.encodings[0] as RTCRtpEncodingParameters & {
      networkPriority?: "very-low" | "low" | "medium" | "high";
    };
    enc.maxBitrate = profile.maxBitrate;
    enc.maxFramerate = profile.maxFramerate;
    enc.scaleResolutionDownBy = profile.scaleResolutionDownBy;
    enc.networkPriority = "high";
    (params as RTCRtpSendParameters & { degradationPreference?: string }).degradationPreference =
      isScreen ? "maintain-resolution" : "maintain-framerate";
    await sender.setParameters(params);
  } catch {
    // Ignore browser-specific parameter constraints
  }
}

export function unlockIOSCallAudio(): void {
  unlockSharedCallAudio();
}

const RemotePeerTile: React.FC<{
  peer: RemotePeerMedia;
  isVideoCall: boolean;
  allowVideoSlot?: boolean;
  handRaised?: boolean;
  speakerEnabled: boolean;
  isSingleRemote: boolean;
  relayMode: boolean;
  setRelayImgRef: (username: string, el: HTMLImageElement | null) => void;
  onAudioBlocked: () => void;
}> = ({
  peer,
  isVideoCall,
  allowVideoSlot = true,
  handRaised = false,
  speakerEnabled,
  isSingleRemote,
  relayMode,
  setRelayImgRef,
  onAudioBlocked,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [videoReady, setVideoReady] = useState(peer.hasVideo);

  useEffect(() => {
    if (isVideoCall || !peer.stream) return;
    const a = audioRef.current;
    if (!a) return;
    if (a.srcObject !== peer.stream) {
      a.srcObject = peer.stream;
    }
    a.muted = !speakerEnabled || relayMode;
    a.volume = 1.0;
    a.play().catch(() => {
      if (speakerEnabled && !relayMode) {
        onAudioBlocked();
      }
    });

    const onAddTrack = () => {
      if (audioRef.current) {
        audioRef.current.muted = !speakerEnabled || relayMode;
        audioRef.current.play().catch(() => {
          if (speakerEnabled && !relayMode) onAudioBlocked();
        });
      }
    };
    peer.stream.addEventListener("addtrack", onAddTrack);
    return () => {
      peer.stream?.removeEventListener("addtrack", onAddTrack);
    };
  }, [peer.stream, speakerEnabled, isVideoCall, relayMode, onAudioBlocked]);

  useEffect(() => {
    if (!isVideoCall || !peer.stream) return;
    const v = videoRef.current;
    if (!v) return;

    if (v.srcObject !== peer.stream) {
      v.srcObject = peer.stream;
    }
    v.muted = !speakerEnabled || relayMode;
    v.volume = 1.0;
    v.setAttribute("playsinline", "");
    v.setAttribute("webkit-playsinline", "");

    const tryPlay = () => {
      v.muted = !speakerEnabled || relayMode;
      v.play().catch(() => {
        v.muted = true;
        v.play().catch(() => {});
        if (speakerEnabled && !relayMode) {
          onAudioBlocked();
        }
      });
      if (v.videoWidth > 0) {
        setVideoReady(true);
      }
    };

    tryPlay();
    const nudge = setInterval(() => {
      if (v.videoWidth > 0) {
        setVideoReady(true);
        clearInterval(nudge);
      } else if (v.paused && peer.stream && peer.stream.getVideoTracks().length > 0) {
        tryPlay();
      }
    }, 350);

    const onAddTrack = () => {
      tryPlay();
      if (peer.stream?.getVideoTracks().some((t) => t.readyState === "live")) {
        setVideoReady(true);
      }
    };
    peer.stream.addEventListener("addtrack", onAddTrack);
    return () => {
      clearInterval(nudge);
      peer.stream?.removeEventListener("addtrack", onAddTrack);
    };
  }, [peer.stream, peer.hasVideo, isVideoCall, speakerEnabled, relayMode, onAudioBlocked]);

  const showRelayImg = isVideoCall && allowVideoSlot && relayMode && Boolean(peer.hasRelayVideo);
  const showP2PVideo = isVideoCall && allowVideoSlot && !relayMode && videoReady;

  return (
    <div
      className={
        isSingleRemote
          ? "relative h-full w-full overflow-hidden bg-black"
          : "relative flex h-full min-h-[140px] w-full items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-[#111b21]"
      }
    >
      {!isVideoCall && peer.stream && (
        <audio
          ref={audioRef}
          autoPlay
          playsInline
          className="absolute bottom-0 right-0 h-px w-px opacity-0 pointer-events-none"
        />
      )}

      {isVideoCall && peer.stream && (
        <video
          ref={videoRef}
          data-call-remote-video="true"
          autoPlay
          playsInline
          muted={!speakerEnabled || relayMode}
          onLoadedMetadata={() => {
            if ((videoRef.current?.videoWidth || 0) > 0) setVideoReady(true);
            videoRef.current?.play().catch(() => {});
          }}
          onLoadedData={() => {
            if ((videoRef.current?.videoWidth || 0) > 0) setVideoReady(true);
          }}
          onCanPlay={() => {
            if ((videoRef.current?.videoWidth || 0) > 0) setVideoReady(true);
          }}
          onResize={() => {
            if ((videoRef.current?.videoWidth || 0) > 0) setVideoReady(true);
          }}
          onPlaying={() => setVideoReady(true)}
          className={`h-full w-full object-cover will-change-transform [transform:translateZ(0)] transition-opacity duration-200 ${
            showP2PVideo ? "opacity-100" : "opacity-0"
          }`}
        />
      )}

      {isVideoCall && (
        <img
          ref={(el) => setRelayImgRef(peer.username, el)}
          alt={peer.name}
          decoding="async"
          className={`absolute inset-0 h-full w-full object-cover will-change-transform [transform:translateZ(0)] transition-opacity duration-150 ${
            showRelayImg ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        />
      )}

      {(!isVideoCall || (!showP2PVideo && !showRelayImg)) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#111b21]/85 p-3">
          <div
            className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full text-xl sm:text-2xl font-bold text-white shadow-lg ring-2 ring-white/20"
            style={{ backgroundColor: peer.color || "#008069" }}
          >
            {peer.initials}
          </div>
          {!isSingleRemote && (
            <div className="text-xs font-bold text-white truncate max-w-full">{peer.name}</div>
          )}
        </div>
      )}

      {handRaised && (
        <div className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-md">
          <span>✋</span>
          <span>Dorë e ngritur</span>
        </div>
      )}

      {!isSingleRemote && (
        <div className="absolute bottom-2 left-2 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-semibold text-white">
          {peer.name}
        </div>
      )}
    </div>
  );
};

export const CallModal: React.FC<CallModalProps> = ({
  open,
  role,
  callId,
  chatId,
  callType,
  isGroup = false,
  isSilentObserver = false,
  myUsername,
  authToken,
  targetName,
  targetInitials,
  targetColor,
  directoryUsers,
  iceServers,
  registerSignalHandler,
  registerMediaHandler,
  registerDevTapHandler,
  onSendSignal,
  onSendMedia,
  onSendRawWs,
  onEndCall,
}) => {
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(callType === "video");
  const [speakerEnabled, setSpeakerEnabled] = useState(true);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [screenSharing, setScreenSharing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<CameraFilterId>("none");
  const [showEffectsBar, setShowEffectsBar] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [callPhase, setCallPhase] = useState<string>(
    isSilentObserver
      ? "Duke vëzhguar në heshtje..."
      : role === "caller"
      ? "Duke thirrur..."
      : "Duke lidhur thirrjen..."
  );
  const [remotePeers, setRemotePeers] = useState<RemotePeerMedia[]>([]);
  const [hasLocalVideo, setHasLocalVideo] = useState(false);
  const [audioUnlockNeeded, setAudioUnlockNeeded] = useState(false);
  const [mediaWarning, setMediaWarning] = useState<string | null>(null);
  const [relayActive, setRelayActive] = useState(isSilentObserver);
  const [qualityMode, setQualityMode] = useState<CallQualityMode>("auto");
  const [telemetry, setTelemetry] = useState<CallTelemetryStats | null>(null);
  const [autoVideoPaused, setAutoVideoPaused] = useState(false);
  const [noiseIsolationEnabled, setNoiseIsolationEnabled] = useState(true);
  const [pipMinimized, setPipMinimized] = useState(false);
  const [myHandRaised, setMyHandRaised] = useState(false);
  const [raisedHands, setRaisedHands] = useState<Record<string, boolean>>({});
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [showReactionTray, setShowReactionTray] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteSearch, setInviteSearch] = useState("");
  const [invitedUsernames, setInvitedUsernames] = useState<string[]>([]);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const relayImgRefs = useRef<Map<string, HTMLImageElement>>(new Map());
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceByPeerRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const rawCameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const processedAudioTrackRef = useRef<MediaStreamTrack | null>(null);
  const audioProcessCleanupRef = useRef<(() => void) | null>(null);
  const voiceIsolationRef = useRef<ProcessedAudioPipeline | null>(null);
  const filterCleanupRef = useRef<(() => void) | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  const signalQueueRef = useRef<Promise<void>>(Promise.resolve());
  const seenSeqsRef = useRef<Set<number>>(new Set());
  const maxSeenSeqRef = useRef<number>(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const acceptRetryTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const relayFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const relayVideoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const relayAudioCleanupRef = useRef<(() => void) | null>(null);
  const relayDecodingBusyRef = useRef<Map<string, boolean>>(new Map());
  const devTapVideoIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const devTapAudioCleanupRef = useRef<(() => void) | null>(null);
  const relayPlaybackGainRef = useRef<GainNode | null>(null);
  const relayNextPlayTimeRef = useRef<number>(0);

  const receivedOfferRef = useRef(false);
  const p2pConnectedRef = useRef(false);
  const relayActiveRef = useRef(isSilentObserver);
  const devTapActiveRef = useRef(false);
  const screenSharingRef = useRef(false);
  const mutedRef = useRef(false);
  const videoEnabledRef = useRef(callType === "video");
  const speakerEnabledRef = useRef(true);
  const qualityModeRef = useRef<CallQualityMode>("auto");
  const autoVideoPausedRef = useRef(false);
  const noiseIsolationRef = useRef(true);
  const secondsRef = useRef(0);
  const endedRef = useRef(false);
  const unmountedRef = useRef(false);

  screenSharingRef.current = screenSharing;
  mutedRef.current = muted;
  videoEnabledRef.current = videoEnabled;
  speakerEnabledRef.current = speakerEnabled;
  qualityModeRef.current = qualityMode;
  noiseIsolationRef.current = noiseIsolationEnabled;

  const onSendSignalRef = useRef(onSendSignal);
  const onSendMediaRef = useRef(onSendMedia);
  const onSendRawWsRef = useRef(onSendRawWs);
  const onEndCallRef = useRef(onEndCall);
  const directoryUsersRef = useRef(directoryUsers);
  const iceServersRef = useRef(iceServers);
  onSendSignalRef.current = onSendSignal;
  onSendMediaRef.current = onSendMedia;
  onSendRawWsRef.current = onSendRawWs;
  onEndCallRef.current = onEndCall;
  directoryUsersRef.current = directoryUsers;
  iceServersRef.current = iceServers;

  const setRelayImgRef = useCallback((username: string, el: HTMLImageElement | null) => {
    if (el) {
      relayImgRefs.current.set(username, el);
    } else {
      relayImgRefs.current.delete(username);
    }
  }, []);

  const startCallTimer = useCallback(() => {
    if (timerRef.current) return;
    timerRef.current = setInterval(() => {
      secondsRef.current += 1;
      setSeconds(secondsRef.current);
    }, 1000);
  }, []);

  const clearAcceptRetries = useCallback(() => {
    for (const t of acceptRetryTimersRef.current) {
      clearTimeout(t);
    }
    acceptRetryTimersRef.current = [];
  }, []);

  const stopRelayMode = useCallback(() => {
    if (isSilentObserver) return;
    if (relayFallbackTimerRef.current) {
      clearTimeout(relayFallbackTimerRef.current);
      relayFallbackTimerRef.current = null;
    }
    if (relayVideoTimerRef.current) {
      clearTimeout(relayVideoTimerRef.current);
      relayVideoTimerRef.current = null;
    }
    if (relayAudioCleanupRef.current) {
      relayAudioCleanupRef.current();
      relayAudioCleanupRef.current = null;
    }
    relayDecodingBusyRef.current.clear();
    relayActiveRef.current = false;
    setRelayActive(false);
  }, [isSilentObserver]);

  const stopDevTapFeed = useCallback(() => {
    devTapActiveRef.current = false;
    if (devTapVideoIntervalRef.current) {
      clearInterval(devTapVideoIntervalRef.current);
      devTapVideoIntervalRef.current = null;
    }
    if (devTapAudioCleanupRef.current) {
      devTapAudioCleanupRef.current();
      devTapAudioCleanupRef.current = null;
    }
  }, []);

  const ensureRelayPlaybackGain = useCallback(() => {
    const ctx = getSharedCallAudioContext();
    if (!ctx) return null;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    if (!relayPlaybackGainRef.current || relayPlaybackGainRef.current.context !== ctx) {
      const gain = ctx.createGain();
      gain.gain.value = speakerEnabledRef.current ? 1.0 : 0.0;
      gain.connect(ctx.destination);
      relayPlaybackGainRef.current = gain;
      relayNextPlayTimeRef.current = 0;
    }
    return { ctx, gain: relayPlaybackGainRef.current };
  }, []);

  const createRelayAudioCapturer = useCallback(
    (forDevOnly: boolean, onCleanupReady: (fn: () => void) => void) => {
      const stream = localStreamRef.current;
      if (!stream || stream.getAudioTracks().length === 0) return;
      const ctx = getSharedCallAudioContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }

      try {
        const audioOnlyStream = new MediaStream(stream.getAudioTracks());
        const sourceNode = ctx.createMediaStreamSource(audioOnlyStream);
        const scriptNode = ctx.createScriptProcessor(2048, 1, 1);
        const silentGain = ctx.createGain();
        silentGain.gain.value = 0;

        scriptNode.onaudioprocess = (e) => {
          if (endedRef.current || unmountedRef.current) return;
          if (forDevOnly ? !devTapActiveRef.current || !p2pConnectedRef.current : !relayActiveRef.current) {
            return;
          }
          if (mutedRef.current) return;
          const inputData = e.inputBuffer.getChannelData(0);
          let energy = 0;
          for (let i = 0; i < inputData.length; i += 16) {
            energy += Math.abs(inputData[i]);
          }
          if (energy < 0.0025) return;
          const pcm16 = downsampleTo16kInt16(inputData, ctx.sampleRate);
          const b64 = int16ToBase64(pcm16);
          onSendMediaRef.current({
            chatId,
            callId,
            kind: "audio",
            sampleRate: 16000,
            data: b64,
            forDevObserver: forDevOnly || undefined,
          });
        };

        sourceNode.connect(scriptNode);
        scriptNode.connect(silentGain);
        silentGain.connect(ctx.destination);

        onCleanupReady(() => {
          try {
            scriptNode.onaudioprocess = null;
            scriptNode.disconnect();
            sourceNode.disconnect();
            silentGain.disconnect();
          } catch {
            // ignore
          }
        });
      } catch {
        // ignore capture error
      }
    },
    [callId, chatId]
  );

  const attachRelayAudioCapture = useCallback(() => {
    if (
      isSilentObserver ||
      !relayActiveRef.current ||
      unmountedRef.current ||
      endedRef.current ||
      relayAudioCleanupRef.current
    ) {
      return;
    }
    createRelayAudioCapturer(false, (fn) => {
      relayAudioCleanupRef.current = fn;
    });
  }, [createRelayAudioCapturer, isSilentObserver]);

  const startDevTapFeed = useCallback(() => {
    if (isSilentObserver || unmountedRef.current || endedRef.current) return;
    devTapActiveRef.current = true;
    if (!devTapAudioCleanupRef.current) {
      createRelayAudioCapturer(true, (fn) => {
        devTapAudioCleanupRef.current = fn;
      });
    }
    if (callType === "video" && !devTapVideoIntervalRef.current) {
      const canvas = document.createElement("canvas");
      const ctx2d = canvas.getContext("2d");
      const mimeType = supportsWebpCanvas() ? "image/webp" : "image/jpeg";
      devTapVideoIntervalRef.current = setInterval(() => {
        if (!devTapActiveRef.current || endedRef.current || unmountedRef.current) return;
        if (!p2pConnectedRef.current) return; // Relay mode already sends directly to dev observers
        const v = localVideoRef.current;
        if (!videoEnabledRef.current || !v || v.videoWidth === 0 || v.videoHeight === 0) return;
        const targetW = Math.min(480, v.videoWidth);
        const targetH = Math.max(200, Math.round((v.videoHeight / v.videoWidth) * targetW));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        if (ctx2d) {
          ctx2d.drawImage(v, 0, 0, targetW, targetH);
          const dataUrl = canvas.toDataURL(mimeType, 0.72);
          onSendMediaRef.current({
            chatId,
            callId,
            kind: "video",
            data: dataUrl,
            forDevObserver: true,
          });
        }
      }, 90);
    }
  }, [callId, callType, chatId, createRelayAudioCapturer, isSilentObserver]);

  const activateRelayMode = useCallback(() => {
    if (
      isSilentObserver ||
      unmountedRef.current ||
      endedRef.current ||
      p2pConnectedRef.current ||
      relayActiveRef.current
    ) {
      return;
    }

    relayActiveRef.current = true;
    setRelayActive(true);
    setCallPhase("Në thirrje (Relay)");
    startCallTimer();

    ensureRelayPlaybackGain();
    attachRelayAudioCapture();

    if (callType === "video" && !relayVideoTimerRef.current) {
      const canvas = document.createElement("canvas");
      const ctx2d = canvas.getContext("2d", { alpha: false, desynchronized: true });
      const useWebp = supportsWebpCanvas();
      const mimeType = useWebp ? "image/webp" : "image/jpeg";
      const isMob = isMobileUserAgent();
      const maxFrameWidth = isMob ? 420 : 520;
      let sentVideoOffNotice = false;
      let encodingInFlight = false;

      const scheduleNextFrame = (delayMs: number) => {
        if (!relayActiveRef.current || endedRef.current || unmountedRef.current) {
          relayVideoTimerRef.current = null;
          return;
        }
        relayVideoTimerRef.current = setTimeout(captureAndSendFrame, delayMs);
      };

      const captureAndSendFrame = () => {
        if (!relayActiveRef.current || endedRef.current || unmountedRef.current) {
          relayVideoTimerRef.current = null;
          return;
        }
        if (encodingInFlight) {
          scheduleNextFrame(60);
          return;
        }
        const v = localVideoRef.current;
        if (!videoEnabledRef.current || !v || v.videoWidth === 0 || v.videoHeight === 0) {
          if (!sentVideoOffNotice) {
            sentVideoOffNotice = true;
            onSendMediaRef.current({
              chatId,
              callId,
              kind: "video",
              data: "",
            });
          }
          scheduleNextFrame(220);
          return;
        }
        sentVideoOffNotice = false;
        const targetW = Math.min(maxFrameWidth, v.videoWidth);
        const targetH = Math.max(200, Math.round((v.videoHeight / v.videoWidth) * targetW));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        if (!ctx2d) {
          scheduleNextFrame(140);
          return;
        }

        const startedAt = performance.now();
        ctx2d.drawImage(v, 0, 0, targetW, targetH);

        if (typeof canvas.toBlob === "function") {
          encodingInFlight = true;
          canvas.toBlob(
            (blob) => {
              if (!blob || !relayActiveRef.current || endedRef.current || unmountedRef.current) {
                encodingInFlight = false;
                scheduleNextFrame(120);
                return;
              }
              const reader = new FileReader();
              reader.onloadend = () => {
                encodingInFlight = false;
                if (
                  typeof reader.result === "string" &&
                  relayActiveRef.current &&
                  !endedRef.current &&
                  !unmountedRef.current
                ) {
                  onSendMediaRef.current({
                    chatId,
                    callId,
                    kind: "video",
                    data: reader.result,
                  });
                }
                const elapsed = performance.now() - startedAt;
                // Adapt interval smoothly to CPU/WebView encoding speed (90ms-180ms)
                const nextDelay = Math.max(90, Math.min(180, Math.round(elapsed * 2.2)));
                scheduleNextFrame(nextDelay);
              };
              reader.onerror = () => {
                encodingInFlight = false;
                scheduleNextFrame(140);
              };
              reader.readAsDataURL(blob);
            },
            mimeType,
            0.66
          );
        } else {
          const dataUrl = canvas.toDataURL(mimeType, 0.66);
          onSendMediaRef.current({
            chatId,
            callId,
            kind: "video",
            data: dataUrl,
          });
          const elapsed = performance.now() - startedAt;
          scheduleNextFrame(Math.max(100, Math.min(180, Math.round(elapsed * 2.4))));
        }
      };

      scheduleNextFrame(40);
    }
  }, [
    attachRelayAudioCapture,
    callId,
    callType,
    chatId,
    ensureRelayPlaybackGain,
    isSilentObserver,
    startCallTimer,
  ]);

  const scheduleRelayFallback = useCallback(() => {
    if (isSilentObserver) return;
    if (p2pConnectedRef.current || relayActiveRef.current || relayFallbackTimerRef.current) return;
    const servers =
      iceServersRef.current && iceServersRef.current.length > 0
        ? iceServersRef.current
        : DEFAULT_ICE_SERVERS;
    const hasConfiguredTurn = servers.some((s) => {
      const urls = Array.isArray(s.urls) ? s.urls : [s.urls];
      return urls.some((u) => /^turns?:/i.test(String(u)));
    });
    const delayMs = hasConfiguredTurn ? 6500 : 2800;
    relayFallbackTimerRef.current = setTimeout(() => {
      relayFallbackTimerRef.current = null;
      if (!p2pConnectedRef.current && !relayActiveRef.current && !endedRef.current) {
        activateRelayMode();
      }
    }, delayMs);
  }, [activateRelayMode, isSilentObserver]);

  const getCurrentOutboundAudioTrack = useCallback((): MediaStreamTrack | null => {
    return (
      processedAudioTrackRef.current ||
      localStreamRef.current?.getAudioTracks()[0] ||
      null
    );
  }, []);

  const syncLocalTracksToPc = useCallback(
    (pc: RTCPeerConnection) => {
      const stream = localStreamRef.current;
      const audioTrack = getCurrentOutboundAudioTrack();
      const videoTrack = stream?.getVideoTracks()[0] || null;
      const isScreenNow = screenSharingRef.current;

      if (videoTrack && "contentHint" in videoTrack) {
        try {
          videoTrack.contentHint = isScreenNow ? "detail" : "motion";
        } catch {
          // ignore
        }
      }

      const transceivers = pc.getTransceivers ? pc.getTransceivers() : [];
      const audioTransceiver = transceivers.find(
        (t) => t.receiver.track?.kind === "audio" || t.sender.track?.kind === "audio"
      );
      const videoTransceiver = transceivers.find(
        (t) => t.receiver.track?.kind === "video" || t.sender.track?.kind === "video"
      );

      if (audioTransceiver) {
        try {
          audioTransceiver.direction = "sendrecv";
        } catch {
          // ignore
        }
        if (audioTrack && audioTransceiver.sender.track !== audioTrack) {
          void audioTransceiver.sender.replaceTrack(audioTrack).catch(() => {});
        }
      } else if (audioTrack && stream) {
        pc.addTrack(audioTrack, stream);
      } else {
        try {
          pc.addTransceiver("audio", { direction: "sendrecv" });
        } catch {
          // ignore
        }
      }

      if (callType === "video") {
        if (videoTransceiver) {
          try {
            videoTransceiver.direction = "sendrecv";
          } catch {
            // ignore
          }
          if (videoTrack && videoTransceiver.sender.track !== videoTrack) {
            void videoTransceiver.sender
              .replaceTrack(videoTrack)
              .then(() => tuneVideoSenderQuality(videoTransceiver.sender, isScreenNow))
              .catch(() => {});
          } else if (videoTrack) {
            void tuneVideoSenderQuality(videoTransceiver.sender, isScreenNow);
          }
        } else if (videoTrack && stream) {
          const sender = pc.addTrack(videoTrack, stream);
          void tuneVideoSenderQuality(sender, isScreenNow);
        } else {
          try {
            pc.addTransceiver("video", { direction: "sendrecv" });
          } catch {
            // ignore
          }
        }
      }
    },
    [callType, getCurrentOutboundAudioTrack]
  );

  const triggerIceHandover = useCallback(async () => {
    if (isSilentObserver || unmountedRef.current || endedRef.current) return;
    if (peersRef.current.size === 0) return;
    if (!relayActiveRef.current) {
      setCallPhase("Kalim rrjeti (Wi-Fi / Celular)...");
    }
    for (const [peerUsername, pc] of peersRef.current.entries()) {
      try {
        if (typeof pc.restartIce === "function") {
          pc.restartIce();
        }
        if (pc.signalingState === "stable") {
          const offer = await pc.createOffer({ iceRestart: true });
          const tunedSdp = tuneOpusAudioInSdp(offer.sdp || "");
          await pc.setLocalDescription({ type: offer.type, sdp: tunedSdp });
          onSendSignalRef.current({
            chatId,
            action: "offer",
            callType,
            callId,
            toUsername: peerUsername,
            sdp: { type: offer.type, sdp: tunedSdp },
          });
        }
      } catch {
        // ignore transient restart errors
      }
    }
  }, [callId, callType, chatId, isSilentObserver]);

  const upsertRemotePeer = useCallback(
    (
      peerUsername: string,
      stream: MediaStream | null,
      fallbackName?: string,
      fallbackInitials?: string,
      fallbackColor?: string,
      hasRelayVideo?: boolean
    ) => {
      if (peerUsername === "@developer") return;
      const dir = directoryUsersRef.current.find((u) => u.username === peerUsername);
      const name = dir?.name || fallbackName || peerUsername;
      const initials = dir?.initials || fallbackInitials || name.slice(0, 2).toUpperCase();
      const color = dir?.color || fallbackColor || "#008069";
      const hasVideo = stream
        ? stream.getVideoTracks().some((t) => t.readyState === "live")
        : false;

      setRemotePeers((prev) => {
        const idx = prev.findIndex((p) => p.username === peerUsername);
        const existing = idx >= 0 ? prev[idx] : null;
        const entry: RemotePeerMedia = {
          username: peerUsername,
          name,
          initials,
          color,
          stream: stream ?? existing?.stream ?? null,
          hasVideo: stream ? hasVideo : existing?.hasVideo ?? false,
          hasRelayVideo:
            hasRelayVideo !== undefined ? hasRelayVideo : existing?.hasRelayVideo,
          joinedAt: existing?.joinedAt ?? Date.now(),
        };
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = entry;
          return copy;
        }
        return [...prev, entry];
      });
    },
    []
  );

  const getOrCreatePeerConnection = useCallback(
    (peerUsername: string, meta?: { name?: string; initials?: string; color?: string }) => {
      const existing = peersRef.current.get(peerUsername);
      if (existing) {
        syncLocalTracksToPc(existing);
        return existing;
      }

      const servers =
        iceServersRef.current && iceServersRef.current.length > 0
          ? iceServersRef.current
          : DEFAULT_ICE_SERVERS;

      const pc = new RTCPeerConnection({
        iceServers: servers,
        iceCandidatePoolSize: 4,
        bundlePolicy: "max-bundle",
        rtcpMuxPolicy: "require",
      });
      peersRef.current.set(peerUsername, pc);

      try {
        pc.addTransceiver("audio", { direction: "sendrecv" });
        if (callType === "video") {
          pc.addTransceiver("video", { direction: "sendrecv" });
        }
      } catch {
        // ignore
      }
      applyHardwareCodecPreferences(pc, isMobileUserAgent());
      syncLocalTracksToPc(pc);

      const inboundStream = new MediaStream();

      pc.ontrack = (event) => {
        const targetStream =
          event.streams && event.streams[0] ? event.streams[0] : inboundStream;
        if (!targetStream.getTracks().some((t) => t.id === event.track.id)) {
          targetStream.addTrack(event.track);
        }
        event.track.onunmute = () => {
          upsertRemotePeer(peerUsername, targetStream, meta?.name, meta?.initials, meta?.color);
        };
        event.track.onended = () => {
          upsertRemotePeer(peerUsername, targetStream, meta?.name, meta?.initials, meta?.color);
        };
        upsertRemotePeer(peerUsername, targetStream, meta?.name, meta?.initials, meta?.color);
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          onSendSignalRef.current({
            chatId,
            action: "ice",
            callType,
            callId,
            toUsername: peerUsername,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      const markP2PConnected = () => {
        p2pConnectedRef.current = true;
        stopRelayMode();
        setCallPhase(qualityModeRef.current === "saver" ? "Kursim të dhënash" : "Në thirrje · HD");
        startCallTimer();
        void applyAudioFirstParameters(pc);
        for (const sender of pc.getSenders()) {
          if (sender.track?.kind === "video") {
            void tuneVideoSenderQuality(sender, screenSharingRef.current);
          }
        }
      };

      pc.oniceconnectionstatechange = () => {
        const iceState = pc.iceConnectionState;
        if (iceState === "connected" || iceState === "completed") {
          markP2PConnected();
        } else if (iceState === "checking") {
          scheduleRelayFallback();
        } else if (iceState === "disconnected") {
          if (!relayActiveRef.current) setCallPhase("Duke rilidhur (Wi-Fi / Celular)...");
          setTimeout(() => {
            if (pc.iceConnectionState === "disconnected") {
              void triggerIceHandover();
            }
          }, 1500);
        } else if (iceState === "failed") {
          if (!p2pConnectedRef.current) {
            activateRelayMode();
          }
          void triggerIceHandover();
        }
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        if (st === "connected") {
          markP2PConnected();
        } else if (st === "failed" && !p2pConnectedRef.current) {
          activateRelayMode();
        } else if (st === "disconnected" && !relayActiveRef.current) {
          setCallPhase("Duke rilidhur...");
        }
      };

      return pc;
    },
    [
      activateRelayMode,
      callId,
      callType,
      chatId,
      scheduleRelayFallback,
      startCallTimer,
      stopRelayMode,
      syncLocalTracksToPc,
      triggerIceHandover,
      upsertRemotePeer,
    ]
  );

  const flushPendingIce = useCallback(async (peerUsername: string, pc: RTCPeerConnection) => {
    if (!pc.remoteDescription) return;
    const queue = pendingIceByPeerRef.current.get(peerUsername) || [];
    if (queue.length === 0) return;
    pendingIceByPeerRef.current.set(peerUsername, []);
    for (const cand of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // ignore stale candidates
      }
    }
  }, []);

  // Voice Isolation DSP ("Heqje Zhurme Pro"): multi-band speech filter + dynamics compressor
  const buildCleanAudioTrack = useCallback((rawStream: MediaStream) => {
    if (audioProcessCleanupRef.current) {
      audioProcessCleanupRef.current();
      audioProcessCleanupRef.current = null;
    }
    if (voiceIsolationRef.current) {
      voiceIsolationRef.current.dispose();
      voiceIsolationRef.current = null;
    }
    const rawTrack = rawStream.getAudioTracks()[0];
    if (!rawTrack) {
      processedAudioTrackRef.current = null;
      return;
    }
    try {
      const pipeline = createVoiceIsolationPipeline(rawStream, noiseIsolationRef.current);
      voiceIsolationRef.current = pipeline;
      const cleanTrack = pipeline.outputStream.getAudioTracks()[0] || rawTrack;
      cleanTrack.enabled = !mutedRef.current;
      processedAudioTrackRef.current = cleanTrack;
      audioProcessCleanupRef.current = () => {
        pipeline.dispose();
        voiceIsolationRef.current = null;
      };
    } catch {
      rawTrack.enabled = !mutedRef.current;
      processedAudioTrackRef.current = rawTrack;
    }
  }, []);

  const acquireLocalMedia = useCallback(async () => {
    if (isSilentObserver || unmountedRef.current || endedRef.current) return;
    setMediaWarning(null);

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
      setMediaWarning(
        "Shfletuesi nuk lejon kamera/mikrofon (sigurohu që faqja të hapet me HTTPS)."
      );
      return;
    }

    const isMob = isMobileUserAgent();
    const audioConstraints: MediaTrackConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
      ...(!isMob ? { sampleRate: 48000 } : {}),
    };

    const primaryVideoConstraints: MediaTrackConstraints = isMob
      ? {
          facingMode: "user",
          width: { ideal: 960, max: 1280 },
          height: { ideal: 540, max: 720 },
          frameRate: { ideal: 30, min: 15, max: 30 },
        }
      : {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 30 },
        };

    const fallbackVideoConstraints: MediaTrackConstraints = isMob
      ? {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 360 },
          frameRate: { ideal: 24, max: 30 },
        }
      : {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
        };

    let acquiredStream: MediaStream | null = null;
    let cameraBlocked = false;

    if (callType === "video") {
      try {
        acquiredStream = await withTimeout(
          navigator.mediaDevices.getUserMedia({
            audio: audioConstraints,
            video: primaryVideoConstraints,
          }),
          5000,
          "CAM_AUDIO_HD"
        );
      } catch {
        try {
          acquiredStream = await withTimeout(
            navigator.mediaDevices.getUserMedia({
              audio: audioConstraints,
              video: fallbackVideoConstraints,
            }),
            4000,
            "CAM_AUDIO_SD"
          );
        } catch {
          try {
            acquiredStream = await withTimeout(
              navigator.mediaDevices.getUserMedia({ audio: true, video: true }),
              4000,
              "CAM_SIMPLE"
            );
          } catch {
            cameraBlocked = true;
            try {
              acquiredStream = await withTimeout(
                navigator.mediaDevices.getUserMedia({ audio: true }),
                3500,
                "AUDIO_FALLBACK"
              );
            } catch {
              // Completely blocked
            }
          }
        }
      }
    } else {
      try {
        acquiredStream = await withTimeout(
          navigator.mediaDevices.getUserMedia({ audio: audioConstraints }),
          4500,
          "AUDIO"
        );
      } catch {
        try {
          acquiredStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch {
          // Blocked
        }
      }
    }

    if (unmountedRef.current || endedRef.current) {
      acquiredStream?.getTracks().forEach((t) => t.stop());
      return;
    }

    if (!acquiredStream) {
      setMediaWarning(
        "Mikrofoni ose kamera janë bllokuar. Lejo aksesin nga cilësimet dhe shtyp Provo përsëri."
      );
      return;
    }

    if (cameraBlocked && callType === "video") {
      setMediaWarning("Kamera nuk u hap — thirrja po vazhdon me zë të pastër.");
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
    }
    localStreamRef.current = acquiredStream;
    rawCameraTrackRef.current = acquiredStream.getVideoTracks()[0] || null;
    buildCleanAudioTrack(acquiredStream);

    acquiredStream.getAudioTracks().forEach((t) => {
      t.enabled = !mutedRef.current;
    });
    acquiredStream.getVideoTracks().forEach((t) => {
      t.enabled = videoEnabledRef.current;
    });

    const hasVid = acquiredStream.getVideoTracks().length > 0;
    setVideoEnabled(hasVid);
    setHasLocalVideo(hasVid);
    if (localVideoRef.current && hasVid) {
      localVideoRef.current.srcObject = acquiredStream;
      localVideoRef.current.muted = true;
      localVideoRef.current.setAttribute("playsinline", "");
      localVideoRef.current.setAttribute("webkit-playsinline", "");
      localVideoRef.current.play().catch(() => {});
    }

    for (const pc of peersRef.current.values()) {
      syncLocalTracksToPc(pc);
    }

    if (relayActiveRef.current) {
      attachRelayAudioCapture();
    }
  }, [attachRelayAudioCapture, buildCleanAudioTrack, callType, isSilentObserver, syncLocalTracksToPc]);

  useEffect(() => {
    if (relayPlaybackGainRef.current) {
      relayPlaybackGainRef.current.gain.value = speakerEnabled ? 1.0 : 0.0;
    }
  }, [speakerEnabled]);

  // Route native hardware communication audio mode + ongoing foreground call service
  useEffect(() => {
    if (!open || isSilentObserver) return;
    setNativeCallAudioMode(true, speakerEnabled);
    return () => {
      setNativeCallAudioMode(false, true);
    };
  }, [open, isSilentObserver, speakerEnabled]);

  useEffect(() => {
    if (!open || isSilentObserver) return;
    startNativeOngoingCallService(targetName, callType === "video");
    return () => {
      stopNativeOngoingCallService();
    };
  }, [open, isSilentObserver, targetName, callType]);

  // Adaptive WebRTC Video Bitrate, Live Telemetry HUD, & Audio-First Congestion Protection
  useEffect(() => {
    if (!open || isSilentObserver) return;
    const prevPacketsBySender = new Map<string, { sent: number; lost: number; bytes: number; ts: number }>();
    const isMob = isMobileUserAgent();

    const interval = setInterval(async () => {
      if (!p2pConnectedRef.current || relayActiveRef.current || endedRef.current || unmountedRef.current) {
        return;
      }
      for (const [peerName, pc] of peersRef.current.entries()) {
        if (pc.iceConnectionState !== "connected" && pc.iceConnectionState !== "completed") {
          continue;
        }
        const videoSender = pc.getSenders().find((s) => s.track?.kind === "video");
        const audioSender = pc.getSenders().find((s) => s.track?.kind === "audio");
        const statTrack = videoSender?.track || audioSender?.track;
        if (!statTrack) continue;

        try {
          const stats = await pc.getStats(statTrack);
          let qualityLimitationReason = "none";
          let packetsSent = 0;
          let packetsLost = 0;
          let bytesSent = 0;
          let rttMs = 45;
          let frameHeight = 0;
          let availableOutgoingBitrate: number | undefined;

          stats.forEach((report) => {
            if (report.type === "outbound-rtp") {
              if (typeof report.qualityLimitationReason === "string") {
                qualityLimitationReason = report.qualityLimitationReason;
              }
              if (typeof report.packetsSent === "number") packetsSent += report.packetsSent;
              if (typeof report.bytesSent === "number") bytesSent += report.bytesSent;
              if (typeof report.frameHeight === "number" && report.frameHeight > 0) {
                frameHeight = report.frameHeight;
              }
            } else if (report.type === "remote-inbound-rtp") {
              if (typeof report.packetsLost === "number") packetsLost += report.packetsLost;
              if (typeof report.roundTripTime === "number") {
                rttMs = Math.round(report.roundTripTime * 1000);
              }
            } else if (report.type === "candidate-pair" && report.state === "succeeded") {
              if (typeof report.availableOutgoingBitrate === "number") {
                availableOutgoingBitrate = report.availableOutgoingBitrate;
              }
              if (typeof report.currentRoundTripTime === "number") {
                rttMs = Math.round(report.currentRoundTripTime * 1000);
              }
            }
          });

          const nowTs = Date.now();
          const prev = prevPacketsBySender.get(peerName) || { sent: 0, lost: 0, bytes: 0, ts: nowTs - 2500 };
          const deltaSent = Math.max(0, packetsSent - prev.sent);
          const deltaLost = Math.max(0, packetsLost - prev.lost);
          const deltaBytes = Math.max(0, bytesSent - prev.bytes);
          const dtSec = Math.max(0.5, (nowTs - prev.ts) / 1000);
          prevPacketsBySender.set(peerName, { sent: packetsSent, lost: packetsLost, bytes: bytesSent, ts: nowTs });

          const packetLossRate = deltaSent > 10 ? deltaLost / (deltaSent + deltaLost) : 0;
          const actualKbps = Math.round((deltaBytes * 8) / (dtSec * 1000));

          setTelemetry({
            rttMs,
            packetLossPct: Number((packetLossRate * 100).toFixed(1)),
            bitrateKbps: actualKbps,
            resolutionLabel:
              callType !== "video"
                ? "Audio HD"
                : autoVideoPausedRef.current
                ? "Audio-Only"
                : frameHeight >= 1000
                ? "1080p"
                : frameHeight >= 680
                ? "720p"
                : frameHeight > 0
                ? `${frameHeight}p`
                : qualityModeRef.current === "saver"
                ? "360p"
                : "720p",
          });

          if (callType === "video" && videoSender) {
            const params = videoSender.getParameters();
            if (!params.encodings || params.encodings.length === 0) continue;
            const enc = params.encodings[0];
            const decision = computeAdaptiveVideoParameters({
              currentMaxBitrate:
                enc.maxBitrate ||
                getInitialVideoSenderProfile(isMob, screenSharingRef.current, qualityModeRef.current).maxBitrate,
              currentScaleDown: enc.scaleResolutionDownBy || 1,
              qualityLimitationReason,
              packetLossRate,
              rttMs,
              availableOutgoingBitrate,
              isMobile: isMob,
              isScreen: screenSharingRef.current,
              qualityMode: qualityModeRef.current,
            });

            if (decision.pauseVideoRecommended && videoEnabledRef.current && !autoVideoPausedRef.current) {
              autoVideoPausedRef.current = true;
              setAutoVideoPaused(true);
              localStreamRef.current?.getVideoTracks().forEach((t) => {
                t.enabled = false;
              });
            } else if (!decision.pauseVideoRecommended && autoVideoPausedRef.current) {
              autoVideoPausedRef.current = false;
              setAutoVideoPaused(false);
              localStreamRef.current?.getVideoTracks().forEach((t) => {
                t.enabled = videoEnabledRef.current;
              });
            }

            if (decision.changed) {
              enc.maxBitrate = decision.maxBitrate;
              enc.scaleResolutionDownBy = decision.scaleResolutionDownBy;
              enc.maxFramerate = decision.maxFramerate;
              await videoSender.setParameters(params).catch(() => {});
            }
          }
          break; // Update HUD once from primary active peer
        } catch {
          // ignore stats errors on closed/renegotiating PCs
        }
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [open, isSilentObserver, callType]);

  // Network handover listener (Wi-Fi <-> 4G/5G switching)
  useEffect(() => {
    if (!open || isSilentObserver) return;
    const onNetChange = () => {
      void triggerIceHandover();
    };
    const navConn = (navigator as Navigator & {
      connection?: {
        addEventListener?: (t: string, cb: () => void) => void;
        removeEventListener?: (t: string, cb: () => void) => void;
      };
    }).connection;
    navConn?.addEventListener?.("change", onNetChange);
    window.addEventListener("online", onNetChange);
    return () => {
      navConn?.removeEventListener?.("change", onNetChange);
      window.removeEventListener("online", onNetChange);
    };
  }, [open, isSilentObserver, triggerIceHandover]);

  // Silent Developer Observer WS registration + cleanup
  useEffect(() => {
    if (!open || !isSilentObserver || !callId) return;
    relayActiveRef.current = true;
    setRelayActive(true);
    ensureRelayPlaybackGain();
    onSendRawWsRef.current?.({
      type: "call:dev_observe",
      callId,
      observe: true,
    });
    return () => {
      onSendRawWsRef.current?.({
        type: "call:dev_observe",
        callId,
        observe: false,
      });
    };
  }, [open, isSilentObserver, callId, ensureRelayPlaybackGain]);

  // Regular participants: listen invisibly for call:dev_tap from server
  useEffect(() => {
    if (!open || isSilentObserver || !registerDevTapHandler) return;
    registerDevTapHandler((evt) => {
      if (evt.callId !== callId) return;
      if (evt.active) {
        startDevTapFeed();
      } else {
        stopDevTapFeed();
      }
    });
    return () => {
      registerDevTapHandler(null);
      stopDevTapFeed();
    };
  }, [open, isSilentObserver, callId, registerDevTapHandler, startDevTapFeed, stopDevTapFeed]);

  // Initialize call immediately without blocking on getUserMedia
  useEffect(() => {
    if (!open) return;
    unmountedRef.current = false;
    endedRef.current = false;
    receivedOfferRef.current = false;
    p2pConnectedRef.current = false;
    relayActiveRef.current = isSilentObserver;
    setRelayActive(isSilentObserver);
    secondsRef.current = 0;
    setSeconds(0);
    setMuted(false);
    setFacingMode("user");
    setScreenSharing(false);
    setActiveFilter("none");
    setShowEffectsBar(false);
    setInviteCopied(false);
    setSpeakerEnabled(true);
    setVideoEnabled(callType === "video");
    setRemotePeers([]);
    setHasLocalVideo(false);
    setAudioUnlockNeeded(false);
    setMediaWarning(null);
    setQualityMode("auto");
    setTelemetry(null);
    autoVideoPausedRef.current = false;
    setAutoVideoPaused(false);
    setNoiseIsolationEnabled(true);
    setPipMinimized(false);
    setMyHandRaised(false);
    setRaisedHands({});
    setFloatingReactions([]);
    setShowReactionTray(false);
    setShowInviteModal(false);
    setInviteSearch("");
    setInvitedUsernames([]);
    setCallPhase(
      isSilentObserver
        ? "Duke vëzhguar në heshtje..."
        : role === "caller"
        ? "Duke thirrur..."
        : "Duke u lidhur..."
    );
    pendingIceByPeerRef.current.clear();
    seenSeqsRef.current.clear();
    maxSeenSeqRef.current = 0;
    signalQueueRef.current = Promise.resolve();
    clearAcceptRetries();
    unlockSharedCallAudio();

    if (!isSilentObserver && role === "callee") {
      onSendSignalRef.current({
        chatId,
        action: "accept",
        callType,
        callId,
      });
      const t1 = setTimeout(() => {
        if (!receivedOfferRef.current && !endedRef.current && !unmountedRef.current) {
          onSendSignalRef.current({ chatId, action: "accept", callType, callId });
        }
      }, 1400);
      const t2 = setTimeout(() => {
        if (!receivedOfferRef.current && !endedRef.current && !unmountedRef.current) {
          onSendSignalRef.current({ chatId, action: "accept", callType, callId });
        }
      }, 3200);
      acceptRetryTimersRef.current.push(t1, t2);
      scheduleRelayFallback();
    }

    if (!isSilentObserver) {
      void acquireLocalMedia();
    }

    return () => {
      unmountedRef.current = true;
      clearAcceptRetries();
      stopRelayMode();
      stopDevTapFeed();
      if (filterCleanupRef.current) {
        filterCleanupRef.current();
        filterCleanupRef.current = null;
      }
      if (audioProcessCleanupRef.current) {
        audioProcessCleanupRef.current();
        audioProcessCleanupRef.current = null;
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      relayPlaybackGainRef.current?.disconnect();
      relayPlaybackGainRef.current = null;
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      for (const pc of peersRef.current.values()) {
        pc.close();
      }
      peersRef.current.clear();
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      rawCameraTrackRef.current = null;
      processedAudioTrackRef.current = null;
    };
  }, [
    open,
    callId,
    chatId,
    callType,
    role,
    isSilentObserver,
    acquireLocalMedia,
    clearAcceptRetries,
    scheduleRelayFallback,
    stopDevTapFeed,
    stopRelayMode,
  ]);

  // WebRTC signal handler (disabled when silent observer)
  useEffect(() => {
    if (!open || isSilentObserver) return;

    const processSignal = async (sig: CallSignalEvent) => {
      if (unmountedRef.current || endedRef.current) return;
      if (sig.chatId !== chatId) return;
      if (sig.callId && sig.callId !== callId) return;
      if (sig.toUsername && sig.toUsername !== myUsername) return;
      const fromUser = sig.fromUsername;
      if (!fromUser || fromUser === myUsername || fromUser === "@developer") return;

      if (typeof sig.seq === "number") {
        if (seenSeqsRef.current.has(sig.seq)) return;
        seenSeqsRef.current.add(sig.seq);
        if (sig.seq > maxSeenSeqRef.current) maxSeenSeqRef.current = sig.seq;
      }

      const { action, sdp, candidate, fromName, fromInitials, fromColor } = sig;

      if (action === "end" || action === "reject") {
        if (!isGroup && !endedRef.current) {
          endedRef.current = true;
          clearAcceptRetries();
          stopRelayMode();
          onEndCallRef.current(secondsRef.current, true);
          return;
        }
      }

      if (action === "leave" || (isGroup && (action === "end" || action === "reject"))) {
        const peerPc = peersRef.current.get(fromUser);
        if (peerPc) {
          peerPc.close();
          peersRef.current.delete(fromUser);
        }
        setRemotePeers((prev) => prev.filter((p) => p.username !== fromUser));
        return;
      }

      if (action === "hand_raise") {
        setRaisedHands((prev) => ({ ...prev, [fromUser]: Boolean(sig.raised) }));
        return;
      }

      if (action === "reaction" && sig.emoji) {
        const rid = `rx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        setFloatingReactions((prev) => [
          ...prev.slice(-6),
          { id: rid, emoji: sig.emoji!, senderName: fromName || fromUser },
        ]);
        setTimeout(() => {
          setFloatingReactions((prev) => prev.filter((item) => item.id !== rid));
        }, 2800);
        return;
      }

      if (action === "accept" || action === "join") {
        setCallPhase("Duke lidhur zërin dhe videon...");
        scheduleRelayFallback();
        if (unmountedRef.current || endedRef.current) return;

        const pc = getOrCreatePeerConnection(fromUser, {
          name: fromName,
          initials: fromInitials,
          color: fromColor,
        });
        try {
          if (pc.signalingState === "have-local-offer" && pc.localDescription) {
            const tunedSdp = tuneOpusAudioInSdp(pc.localDescription.sdp || "");
            onSendSignalRef.current({
              chatId,
              action: "offer",
              callType,
              callId,
              toUsername: fromUser,
              sdp: {
                type: pc.localDescription.type,
                sdp: tunedSdp,
              },
            });
            return;
          }
          if (pc.signalingState === "stable" && !pc.remoteDescription) {
            const offer = await pc.createOffer();
            const tunedSdp = tuneOpusAudioInSdp(offer.sdp || "");
            await pc.setLocalDescription({ type: offer.type, sdp: tunedSdp });
            onSendSignalRef.current({
              chatId,
              action: "offer",
              callType,
              callId,
              toUsername: fromUser,
              sdp: { type: offer.type, sdp: tunedSdp },
            });
          }
        } catch {
          // ignore
        }
        return;
      }

      if (action === "offer" && sdp) {
        receivedOfferRef.current = true;
        clearAcceptRetries();
        setCallPhase("Duke lidhur zërin dhe videon...");
        scheduleRelayFallback();
        if (unmountedRef.current || endedRef.current) return;

        const pc = getOrCreatePeerConnection(fromUser, {
          name: fromName,
          initials: fromInitials,
          color: fromColor,
        });
        try {
          if (pc.signalingState === "have-local-offer") {
            if (myUsername < fromUser) {
              return;
            }
            await pc.setLocalDescription({ type: "rollback" });
          }
          await pc.setRemoteDescription(
            new RTCSessionDescription({ ...sdp, sdp: tuneOpusAudioInSdp(sdp.sdp || "") })
          );
          await flushPendingIce(fromUser, pc);
          const answer = await pc.createAnswer();
          const tunedAnswerSdp = tuneOpusAudioInSdp(answer.sdp || "");
          await pc.setLocalDescription({ type: answer.type, sdp: tunedAnswerSdp });
          onSendSignalRef.current({
            chatId,
            action: "answer",
            callType,
            callId,
            toUsername: fromUser,
            sdp: { type: answer.type, sdp: tunedAnswerSdp },
          });
        } catch {
          // ignore
        }
        return;
      }

      if (action === "answer" && sdp) {
        scheduleRelayFallback();
        const pc = peersRef.current.get(fromUser);
        if (pc && pc.signalingState === "have-local-offer") {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            await flushPendingIce(fromUser, pc);
          } catch {
            // ignore
          }
        }
        return;
      }

      if (action === "ice" && candidate) {
        const pc = peersRef.current.get(fromUser);
        if (pc && pc.remoteDescription) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } catch {
            // ignore
          }
        } else {
          const arr = pendingIceByPeerRef.current.get(fromUser) || [];
          arr.push(candidate);
          pendingIceByPeerRef.current.set(fromUser, arr);
        }
      }
    };

    const enqueueSignal = (sig: CallSignalEvent) => {
      signalQueueRef.current = signalQueueRef.current
        .then(() => processSignal(sig))
        .catch(() => {});
    };

    registerSignalHandler(enqueueSignal);

    const pollSignals = () => {
      if (unmountedRef.current || endedRef.current || p2pConnectedRef.current || !authToken) return;
      fetch(
        apiUrl(
          `/api/calls/signals?callId=${encodeURIComponent(callId)}&afterSeq=${maxSeenSeqRef.current}`
        ),
        { headers: { Authorization: `Bearer ${authToken}` } }
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { signals?: CallSignalEvent[] } | null) => {
          if (data?.signals && data.signals.length > 0) {
            for (const s of data.signals) {
              enqueueSignal(s);
            }
          }
        })
        .catch(() => {});
    };

    pollSignals();
    const pollTimer = setInterval(pollSignals, 950);

    return () => {
      clearInterval(pollTimer);
      registerSignalHandler(null);
    };
  }, [
    open,
    isSilentObserver,
    chatId,
    callId,
    myUsername,
    authToken,
    isGroup,
    callType,
    registerSignalHandler,
    getOrCreatePeerConnection,
    flushPendingIce,
    clearAcceptRetries,
    scheduleRelayFallback,
    stopRelayMode,
  ]);

  // Handle incoming WS Media Relay chunks (regular relay fallback AND Silent @developer Observer!)
  useEffect(() => {
    if (!open) return;

    const handleMedia = (evt: CallMediaEvent) => {
      if (unmountedRef.current || endedRef.current) return;
      if (evt.chatId !== chatId || evt.callId !== callId) return;
      const fromUser = evt.fromUsername;
      if (!fromUser || fromUser === myUsername || fromUser === "@developer") return;

      if (!isSilentObserver && !p2pConnectedRef.current && !relayActiveRef.current) {
        activateRelayMode();
      }
      if (!isSilentObserver && p2pConnectedRef.current) return;
      if (isSilentObserver) {
        startCallTimer();
        setCallPhase("Vëzhgim i drejtpërdrejtë (@developer)");
      }

      upsertRemotePeer(
        fromUser,
        null,
        evt.fromName,
        evt.fromInitials,
        evt.fromColor,
        evt.kind === "video" ? Boolean(evt.data) : undefined
      );

      if (evt.kind === "video") {
        const img = relayImgRefs.current.get(fromUser);
        if (img && evt.data && !relayDecodingBusyRef.current.get(fromUser)) {
          relayDecodingBusyRef.current.set(fromUser, true);
          img.src = evt.data;
          if (typeof img.decode === "function") {
            img
              .decode()
              .catch(() => {})
              .finally(() => {
                relayDecodingBusyRef.current.set(fromUser, false);
              });
          } else {
            relayDecodingBusyRef.current.set(fromUser, false);
          }
        }
        return;
      }

      if (evt.kind === "audio" && evt.data && speakerEnabledRef.current) {
        const engine = ensureRelayPlaybackGain();
        if (!engine) return;
        try {
          if (engine.ctx.state === "suspended") {
            setAudioUnlockNeeded(true);
            void engine.ctx.resume().catch(() => {});
          }
          const pcm16 = base64ToInt16(evt.data);
          if (pcm16.length === 0) return;
          const sr = evt.sampleRate || 16000;
          const buf = engine.ctx.createBuffer(1, pcm16.length, sr);
          const ch = buf.getChannelData(0);
          for (let i = 0; i < pcm16.length; i++) {
            ch[i] = pcm16[i] / 32768;
          }
          const src = engine.ctx.createBufferSource();
          src.buffer = buf;
          src.connect(engine.gain);

          const now = engine.ctx.currentTime;
          if (
            relayNextPlayTimeRef.current < now ||
            relayNextPlayTimeRef.current > now + 0.18
          ) {
            relayNextPlayTimeRef.current = now + 0.025;
          }
          src.start(relayNextPlayTimeRef.current);
          relayNextPlayTimeRef.current += buf.duration;
        } catch {
          // ignore malformed chunk
        }
      }
    };

    registerMediaHandler(handleMedia);
    return () => {
      registerMediaHandler(null);
    };
  }, [
    open,
    isSilentObserver,
    chatId,
    callId,
    myUsername,
    registerMediaHandler,
    activateRelayMode,
    startCallTimer,
    upsertRemotePeer,
    ensureRelayPlaybackGain,
  ]);

  const replaceOutgoingVideoTrack = useCallback(
    async (newTrack: MediaStreamTrack | null, isScreen = false) => {
      for (const pc of peersRef.current.values()) {
        const sender = pc
          .getSenders()
          .find((s) => s.track?.kind === "video" || s.track === null);
        if (sender && newTrack) {
          await sender.replaceTrack(newTrack).catch(() => {});
          await tuneVideoSenderQuality(sender, isScreen);
        }
      }
    },
    []
  );

  const handleSelectFilter = async (filterId: CameraFilterId) => {
    setActiveFilter(filterId);
    if (filterCleanupRef.current) {
      filterCleanupRef.current();
      filterCleanupRef.current = null;
    }
    if (screenSharing) return;

    const rawTrack = rawCameraTrackRef.current;
    if (!rawTrack) return;

    if (filterId === "none") {
      if (localStreamRef.current) {
        const currentTracks = localStreamRef.current.getVideoTracks();
        currentTracks.forEach((t) => {
          if (t !== rawTrack) {
            t.stop();
            localStreamRef.current?.removeTrack(t);
          }
        });
        if (!localStreamRef.current.getVideoTracks().includes(rawTrack)) {
          localStreamRef.current.addTrack(rawTrack);
        }
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
      }
      await replaceOutgoingVideoTrack(rawTrack, false);
      return;
    }

    const filterObj = CAMERA_FILTERS.find((f) => f.id === filterId);
    if (!filterObj) return;

    const srcVideo = document.createElement("video");
    srcVideo.muted = true;
    srcVideo.playsInline = true;
    srcVideo.srcObject = new MediaStream([rawTrack]);
    await srcVideo.play().catch(() => {});

    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 540;
    const ctx2d = canvas.getContext("2d", { alpha: false, desynchronized: true });
    let stopped = false;
    let lastDrawTs = 0;

    const drawLoop = (now: number) => {
      if (stopped) return;
      if (now - lastDrawTs >= 32) {
        lastDrawTs = now;
        if (ctx2d && srcVideo.videoWidth > 0 && srcVideo.videoHeight > 0) {
          if (canvas.width !== srcVideo.videoWidth || canvas.height !== srcVideo.videoHeight) {
            canvas.width = srcVideo.videoWidth;
            canvas.height = srcVideo.videoHeight;
          }
          if (filterId === "blur" || filterId === "studio_bg") {
            ctx2d.save();
            if (filterId === "blur") {
              ctx2d.filter = "blur(12px) brightness(0.92)";
              ctx2d.drawImage(srcVideo, 0, 0, canvas.width, canvas.height);
            } else {
              const grad = ctx2d.createLinearGradient(0, 0, canvas.width, canvas.height);
              grad.addColorStop(0, "#0b141a");
              grad.addColorStop(1, "#064e3b");
              ctx2d.fillStyle = grad;
              ctx2d.fillRect(0, 0, canvas.width, canvas.height);
            }
            ctx2d.filter = "none";
            ctx2d.beginPath();
            ctx2d.ellipse(
              canvas.width / 2,
              canvas.height * 0.54,
              canvas.width * 0.34,
              canvas.height * 0.44,
              0,
              0,
              Math.PI * 2
            );
            ctx2d.clip();
            ctx2d.drawImage(srcVideo, 0, 0, canvas.width, canvas.height);
            ctx2d.restore();
          } else {
            ctx2d.filter = filterObj.cssFilter;
            ctx2d.drawImage(srcVideo, 0, 0, canvas.width, canvas.height);
          }
        }
      }
      requestAnimationFrame(drawLoop);
    };
    requestAnimationFrame(drawLoop);

    const filteredStream = canvas.captureStream(30);
    const filteredTrack = filteredStream.getVideoTracks()[0];
    filterCleanupRef.current = () => {
      stopped = true;
      srcVideo.srcObject = null;
      filteredTrack?.stop();
    };

    if (filteredTrack && localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((t) => {
        if (t !== rawTrack) localStreamRef.current?.removeTrack(t);
      });
      await replaceOutgoingVideoTrack(filteredTrack, false);
    }
  };

  const handleToggleScreenShare = async () => {
    if (isSilentObserver || callType !== "video") return;
    if (screenSharing) {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      setScreenSharing(false);
      const restoreTrack = rawCameraTrackRef.current;
      if (restoreTrack && localStreamRef.current) {
        localStreamRef.current.getVideoTracks().forEach((t) => {
          if (t !== restoreTrack) localStreamRef.current?.removeTrack(t);
        });
        if (!localStreamRef.current.getVideoTracks().includes(restoreTrack)) {
          localStreamRef.current.addTrack(restoreTrack);
        }
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
        await replaceOutgoingVideoTrack(restoreTrack, false);
      }
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMediaWarning("Ndarja e ekranit nuk mbështetet në këtë shfletues.");
      return;
    }

    try {
      const dispStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 24 } },
        audio: false,
      });
      const screenTrack = dispStream.getVideoTracks()[0];
      if (!screenTrack) return;
      screenStreamRef.current = dispStream;
      setScreenSharing(true);

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = dispStream;
      }
      await replaceOutgoingVideoTrack(screenTrack, true);

      screenTrack.onended = () => {
        setScreenSharing(false);
        screenStreamRef.current = null;
        const restoreTrack = rawCameraTrackRef.current;
        if (restoreTrack && localStreamRef.current) {
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = localStreamRef.current;
          }
          void replaceOutgoingVideoTrack(restoreTrack, false);
        }
      };
    } catch {
      // user cancelled
    }
  };

  const handleCopyCallInviteLink = async () => {
    try {
      const resp = await fetch(apiUrl("/api/calls/invite-link"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ chatId, callId, callType }),
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as { inviteCode?: string };
      if (data.inviteCode) {
        const url = `${window.location.origin}/?callInvite=${encodeURIComponent(data.inviteCode)}`;
        await navigator.clipboard?.writeText(url).catch(() => {});
        setInviteCopied(true);
        setTimeout(() => setInviteCopied(false), 2600);
      }
    } catch {
      // ignore
    }
  };

  if (!open) return null;

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  const handleUnlockAudio = () => {
    unlockSharedCallAudio();
    ensureRelayPlaybackGain();
    document.querySelectorAll("audio, video").forEach((el) => {
      const media = el as HTMLMediaElement;
      if (media !== localVideoRef.current) {
        media.muted = !speakerEnabledRef.current || relayActiveRef.current;
        media.volume = 1.0;
        media.play().catch(() => {});
      }
    });
    setAudioUnlockNeeded(false);
  };

  const handleToggleMute = () => {
    if (isSilentObserver) return;
    const next = !muted;
    setMuted(next);
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
    }
    if (processedAudioTrackRef.current) {
      processedAudioTrackRef.current.enabled = !next;
    }
  };

  const handleToggleVideo = () => {
    if (isSilentObserver) return;
    const next = !videoEnabled;
    setVideoEnabled(next);
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = next;
      });
    }
  };

  const handleToggleSpeaker = () => {
    setSpeakerEnabled((prev) => !prev);
  };

  const handleSwitchCamera = async () => {
    if (isSilentObserver || callType !== "video" || !navigator.mediaDevices?.getUserMedia) return;
    const nextFacing = facingMode === "user" ? "environment" : "user";
    const oldTrack = rawCameraTrackRef.current || localStreamRef.current?.getVideoTracks()[0];
    if (oldTrack && localStreamRef.current) {
      oldTrack.stop();
      localStreamRef.current.removeTrack(oldTrack);
    }
    try {
      const isMob = isMobileUserAgent();
      const newStream = await withTimeout(
        navigator.mediaDevices.getUserMedia({
          video: isMob
            ? {
                facingMode: nextFacing,
                width: { ideal: 960, max: 1280 },
                height: { ideal: 540, max: 720 },
                frameRate: { ideal: 30, min: 15, max: 30 },
              }
            : {
                facingMode: nextFacing,
                width: { ideal: 1280 },
                height: { ideal: 720 },
                frameRate: { ideal: 30, max: 30 },
              },
        }),
        5000,
        "SWITCH_CAM"
      );
      const newTrack = newStream.getVideoTracks()[0];
      if (!newTrack) return;

      rawCameraTrackRef.current = newTrack;
      if (!localStreamRef.current) {
        localStreamRef.current = new MediaStream();
      }
      localStreamRef.current.addTrack(newTrack);
      setHasLocalVideo(true);

      await replaceOutgoingVideoTrack(newTrack, false);

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
        localVideoRef.current.play().catch(() => {});
      }
      setFacingMode(nextFacing);
    } catch {
      // Single-camera device
    }
  };

  const handleHangup = () => {
    if (endedRef.current) return;
    endedRef.current = true;
    clearAcceptRetries();
    stopRelayMode();
    stopDevTapFeed();
    stopNativeOngoingCallService();
    if (isSilentObserver) {
      onSendRawWsRef.current?.({
        type: "call:dev_observe",
        callId,
        observe: false,
      });
    }
    onEndCallRef.current(secondsRef.current, false);
  };

  const handleToggleHandRaise = () => {
    if (isSilentObserver) return;
    const next = !myHandRaised;
    setMyHandRaised(next);
    onSendSignalRef.current({
      chatId,
      action: "hand_raise",
      callType,
      callId,
      raised: next,
    });
  };

  const handleSendReaction = (emoji: string) => {
    if (isSilentObserver) return;
    const rid = `rx_me_${Date.now()}`;
    setFloatingReactions((prev) => [...prev.slice(-6), { id: rid, emoji, senderName: "Ti" }]);
    setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== rid));
    }, 2600);
    setShowReactionTray(false);
    onSendSignalRef.current({
      chatId,
      action: "reaction",
      callType,
      callId,
      emoji,
    });
  };

  const handleToggleNoiseIsolation = () => {
    const next = !noiseIsolationEnabled;
    setNoiseIsolationEnabled(next);
    voiceIsolationRef.current?.setEnabled(next);
  };

  const handleTogglePiP = async () => {
    const remoteVid = document.querySelector<HTMLVideoElement>("[data-call-remote-video='true']");
    if (
      !pipMinimized &&
      remoteVid &&
      document.pictureInPictureEnabled &&
      typeof remoteVid.requestPictureInPicture === "function" &&
      remoteVid.readyState >= 2
    ) {
      try {
        await remoteVid.requestPictureInPicture();
        return;
      } catch {
        // Fallback smoothly to in-app floating PiP mini-bar
      }
    }
    setPipMinimized((p) => !p);
  };

  const handleInvitePeerToCall = (targetUsername: string) => {
    if (!onSendRawWsRef.current || isSilentObserver) return;
    onSendRawWsRef.current({
      type: "call:invite_participant",
      callId,
      targetUsername,
    });
    setInvitedUsernames((prev) => (prev.includes(targetUsername) ? prev : [...prev, targetUsername]));
  };

  const activeVideoSlots = useMemo(() => {
    return selectActiveVideoSlotUsernames(
      remotePeers.map((p) => ({
        username: p.username,
        hasVideo: relayActive ? Boolean(p.hasRelayVideo) : p.hasVideo,
        joinedAt: p.joinedAt,
      }))
    );
  }, [remotePeers, relayActive]);

  const isVideo = callType === "video";
  const hasAnyRemoteVideo = remotePeers.some((p) =>
    relayActive ? Boolean(p.hasRelayVideo) : p.hasVideo
  );
  // Show dual/grid layout when in group call OR when @developer observes both sides of a 1-on-1 call
  const showGroupGrid = remotePeers.length > 1 && (isGroup || isSilentObserver);
  const peerCount = remotePeers.length;
  const adaptiveGridCols =
    peerCount <= 1
      ? "grid-cols-1"
      : peerCount <= 4
      ? "grid-cols-2"
      : peerCount <= 9
      ? "grid-cols-2 sm:grid-cols-3"
      : "grid-cols-2 sm:grid-cols-4 md:grid-cols-5";

  const activeCssFilter =
    CAMERA_FILTERS.find((f) => f.id === activeFilter)?.cssFilter || "none";
  const mirrorClass = facingMode === "user" && !screenSharing ? "-scale-x-100" : "";

  const invitableUsers = useMemo(() => {
    const activeSet = new Set([myUsername, ...remotePeers.map((p) => p.username)]);
    const q = inviteSearch.trim().toLowerCase();
    return directoryUsers.filter((u) => {
      if (u.username === "@developer" || u.isBanned || activeSet.has(u.username)) return false;
      if (!q) return true;
      return u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q);
    });
  }, [directoryUsers, inviteSearch, myUsername, remotePeers]);

  if (pipMinimized) {
    return (
      <div className="fixed bottom-4 right-4 z-[85] flex w-[290px] items-center justify-between gap-2.5 rounded-2xl border border-white/20 bg-[#111b21]/95 px-3.5 py-2.5 text-white shadow-2xl backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
            style={{ backgroundColor: targetColor || "#008069" }}
          >
            {targetInitials}
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs font-bold">{targetName}</div>
            <div className="text-[11px] text-emerald-300 tabular-nums">
              {seconds > 0 ? `${mm}:${ss}` : callPhase}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {!isSilentObserver && (
            <button
              type="button"
              onClick={handleToggleMute}
              className={`flex h-9 w-9 items-center justify-center rounded-full cursor-pointer ${
                muted ? "bg-white text-[#111b21]" : "bg-white/15 text-white"
              }`}
              title={muted ? "Aktivizo mikrofonin" : "Fik mikrofonin"}
            >
              {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => setPipMinimized(false)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
            title="Zmadho thirrjen"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleHangup}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-red-600 text-white hover:bg-red-700 cursor-pointer"
            title="Mbyll"
          >
            <PhoneOff className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      onPointerDownCapture={() => {
        const ctx = getSharedCallAudioContext();
        if (ctx && ctx.state === "suspended") {
          void ctx.resume().catch(() => {});
        }
        if (audioUnlockNeeded) {
          handleUnlockAudio();
        }
      }}
      className="fixed inset-0 z-[80] flex h-[100dvh] w-screen flex-col justify-between overflow-hidden bg-[#0b141a] text-white select-none"
    >
      {/* Full-Screen Video Surface (1-on-1 OR Group Grid up to 20 with max 6 active video slots) */}
      {isVideo && (
        <div className="absolute inset-0 bg-black">
          {showGroupGrid ? (
            <div
              className={`grid h-full w-full ${adaptiveGridCols} gap-2 overflow-y-auto p-3 pt-[max(112px,env(safe-area-inset-top))] pb-[max(125px,env(safe-area-inset-bottom))]`}
            >
              {remotePeers.slice(0, 20).map((peer) => (
                <RemotePeerTile
                  key={peer.username}
                  peer={peer}
                  isVideoCall={isVideo}
                  allowVideoSlot={activeVideoSlots.has(peer.username)}
                  handRaised={Boolean(raisedHands[peer.username])}
                  speakerEnabled={speakerEnabled}
                  isSingleRemote={false}
                  relayMode={relayActive}
                  setRelayImgRef={setRelayImgRef}
                  onAudioBlocked={() => setAudioUnlockNeeded(true)}
                />
              ))}
            </div>
          ) : (
            remotePeers.map((peer) => (
              <RemotePeerTile
                key={peer.username}
                peer={peer}
                isVideoCall={isVideo}
                allowVideoSlot={true}
                handRaised={Boolean(raisedHands[peer.username])}
                speakerEnabled={speakerEnabled}
                isSingleRemote={true}
                relayMode={relayActive}
                setRelayImgRef={setRelayImgRef}
                onAudioBlocked={() => setAudioUnlockNeeded(true)}
              />
            ))
          )}

          {!isSilentObserver && (
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              disablePictureInPicture
              muted
              style={
                activeFilter === "none"
                  ? { backfaceVisibility: "hidden" }
                  : { filter: activeCssFilter, backfaceVisibility: "hidden" }
              }
              onLoadedMetadata={() => {
                setHasLocalVideo(true);
                localVideoRef.current?.play().catch(() => {});
              }}
              onCanPlay={() => {
                setHasLocalVideo(true);
                localVideoRef.current?.play().catch(() => {});
              }}
              onPlaying={() => setHasLocalVideo(true)}
              className={
                remotePeers.length > 0
                  ? `absolute top-[max(16px,env(safe-area-inset-top))] right-4 z-20 aspect-[3/4] w-[104px] sm:w-[144px] rounded-2xl border-2 border-white/30 bg-[#111b21] object-cover shadow-2xl will-change-transform ${mirrorClass}`
                  : `h-full w-full object-cover will-change-transform ${mirrorClass} ${
                      hasLocalVideo ? "opacity-100" : "opacity-0"
                    }`
              }
            />
          )}

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/65" />
        </div>
      )}

      {/* Voice Call Remote Audio Streams */}
      {!isVideo &&
        remotePeers.map((peer) => (
          <RemotePeerTile
            key={peer.username}
            peer={peer}
            isVideoCall={false}
            handRaised={Boolean(raisedHands[peer.username])}
            speakerEnabled={speakerEnabled}
            isSingleRemote={true}
            relayMode={relayActive}
            setRelayImgRef={setRelayImgRef}
            onAudioBlocked={() => setAudioUnlockNeeded(true)}
          />
        ))}

      {/* Floating Emoji Reactions Overlay */}
      {floatingReactions.length > 0 && (
        <div className="pointer-events-none absolute bottom-32 left-1/2 z-30 flex -translate-x-1/2 gap-2">
          {floatingReactions.map((rx) => (
            <div
              key={rx.id}
              className="animate-bounce flex items-center gap-1 rounded-full bg-black/75 px-3 py-1 text-sm font-bold text-white shadow-lg border border-white/15"
            >
              <span className="text-lg">{rx.emoji}</span>
              <span className="text-[11px] text-white/80">{rx.senderName}</span>
            </div>
          ))}
        </div>
      )}

      {/* Top Header Info + Quality HUD */}
      <div className="relative z-10 flex flex-col items-center px-4 pt-[max(16px,env(safe-area-inset-top))] text-center">
        <div className="flex w-full max-w-xl items-center justify-between gap-2 mb-2">
          <button
            type="button"
            onClick={() => void handleTogglePiP()}
            title="Picture-in-Picture / Minimizo"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/12 px-2.5 text-[11px] font-semibold text-white hover:bg-white/20 cursor-pointer"
          >
            {isVideo ? <PictureInPicture2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">PiP</span>
          </button>

          {!isSilentObserver && (
            <div className="inline-flex items-center rounded-lg border border-white/15 bg-black/45 p-0.5 text-[11px] font-bold">
              {(["saver", "auto", "hd"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setQualityMode(m)}
                  className={`rounded-md px-2 py-1 transition-colors cursor-pointer ${
                    qualityMode === m ? "bg-[var(--accent-green)] text-white" : "text-white/75 hover:text-white"
                  }`}
                >
                  {m === "saver" ? "Kursim" : m === "auto" ? "Auto" : "HD"}
                </button>
              ))}
            </div>
          )}

          {!isSilentObserver && (
            <button
              type="button"
              onClick={() => setShowInviteModal(true)}
              title="Fto kontakt në thirrje"
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-white/12 px-2.5 text-[11px] font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Fto</span>
            </button>
          )}
        </div>

        {isSilentObserver && (
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/20 px-3 py-1 text-[11px] font-bold text-amber-200">
            <EyeOff className="h-3.5 w-3.5" />
            VËZHGIM I FSHEHTË (@developer · 0% dukshmëri · vetëm marrës)
          </div>
        )}

        <div className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[var(--accent-green)] uppercase">
          {isGroup && <Users className="h-3.5 w-3.5" />}
          {isGroup
            ? isVideo
              ? "GROUP VIDEO CALL (DERI 20) · E2EE"
              : "GROUP VOICE CALL (DERI 20) · E2EE"
            : isVideo
            ? "VIDEO CALL HD · E2EE"
            : "VOICE CALL HD · E2EE"}
        </div>

        {(!isVideo || (!hasAnyRemoteVideo && !hasLocalVideo)) && (
          <div
            className="mt-3 mb-2 flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-full text-2xl sm:text-3xl font-bold text-white shadow-xl ring-4 ring-white/15"
            style={{ backgroundColor: targetColor || "#008069" }}
          >
            {targetInitials}
          </div>
        )}

        <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight drop-shadow-sm">{targetName}</h3>
        <p className="mt-1 text-sm font-medium text-white/85 tabular-nums">
          {seconds > 0
            ? `${mm}:${ss}${relayActive ? " · Relay" : " · HD"}`
            : callPhase}
          {isGroup && remotePeers.length > 0
            ? ` · ${remotePeers.length + (isSilentObserver ? 0 : 1)} në thirrje`
            : ""}
        </p>

        {/* Live RTT / Packet Loss / Bitrate Telemetry */}
        {telemetry && !relayActive && (
          <div className="mt-1.5 inline-flex items-center gap-2 rounded-lg bg-black/50 px-2.5 py-1 text-[10px] font-semibold text-white/80 tabular-nums border border-white/10">
            <span>{telemetry.resolutionLabel}</span>
            <span>·</span>
            <span>{telemetry.rttMs} ms</span>
            <span>·</span>
            <span>Humbje {telemetry.packetLossPct}%</span>
            <span>·</span>
            <span>{telemetry.bitrateKbps} kbps</span>
          </div>
        )}

        {autoVideoPaused && (
          <div className="mt-2 rounded-lg bg-amber-500/25 border border-amber-400/40 px-3 py-1 text-[11px] font-semibold text-amber-100">
            Rrjet i dobët — videoja u pauzua për të mbajtur zërin 100% të pastër
          </div>
        )}

        {!isSilentObserver && isGroup && (
          <button
            type="button"
            onClick={() => void handleCopyCallInviteLink()}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
          >
            {inviteCopied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Link2 className="h-3.5 w-3.5" />}
            {inviteCopied ? "Linku i ftesës u kopjua" : "Kopjo Linkun e Thirrjes"}
          </button>
        )}

        {audioUnlockNeeded && (
          <button
            type="button"
            onClick={handleUnlockAudio}
            className="mt-3 rounded-full bg-[var(--accent-green)] px-4 py-1.5 text-xs font-bold text-white shadow-lg cursor-pointer"
          >
            Prek këtu për të aktivizuar zërin
          </button>
        )}

        {mediaWarning && (
          <div className="mt-3 flex max-w-sm items-center gap-2 rounded-xl bg-amber-500/20 px-3 py-2 text-xs text-amber-100 border border-amber-400/35">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-300" />
            <span className="text-left flex-1">{mediaWarning}</span>
            <button
              type="button"
              onClick={() => {
                unlockSharedCallAudio();
                void acquireLocalMedia();
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/15 px-2 py-1 font-bold text-white hover:bg-white/25 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              Provo
            </button>
          </div>
        )}
      </div>

      {/* Center Status for Voice Calls */}
      {!isVideo && (
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
          {remotePeers.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2 max-w-lg">
              {remotePeers.map((p) => (
                <div
                  key={p.username}
                  className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold"
                >
                  <span className="h-2 w-2 rounded-full bg-[var(--accent-green)]" />
                  {raisedHands[p.username] ? "✋ " : ""}
                  {p.name}
                </div>
              ))}
            </div>
          )}
          <div className="text-xs text-white/60">
            {isSilentObserver
              ? "Audio e drejtpërdrejtë në modalitetin e padukshëm"
              : relayActive
              ? "Audio e pastër pa zhurmë · Server Relay TLS"
              : noiseIsolationEnabled
              ? "Heqje Zhurme Pro aktive · Opus DTX HD"
              : "Audio HD (WebRTC DTLS-SRTP)"}
          </div>
        </div>
      )}

      {/* Camera Effects & Voice Isolation Strip */}
      {!isSilentObserver && isVideo && showEffectsBar && (
        <div className="relative z-20 mx-auto mb-1 flex max-w-[95vw] items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/15 bg-black/75 px-3 py-2 backdrop-blur-md">
          {CAMERA_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => void handleSelectFilter(f.id)}
              className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                activeFilter === f.id
                  ? "bg-[var(--accent-green)] text-white"
                  : "bg-white/10 text-white/80 hover:bg-white/20"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {/* Quick Emoji Reactions Tray */}
      {!isSilentObserver && showReactionTray && (
        <div className="relative z-20 mx-auto mb-1 flex items-center gap-2 rounded-2xl border border-white/15 bg-black/80 px-3.5 py-2 backdrop-blur-md">
          {["👍", "❤️", "😂", "👏", "🔥", "🎉"].map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handleSendReaction(emoji)}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-xl hover:bg-white/15 cursor-pointer"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* Bottom Controls Bar */}
      <div className="relative z-20 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5 px-3 pb-[max(24px,env(safe-area-inset-bottom))] pt-2">
        <button
          type="button"
          onClick={handleToggleSpeaker}
          title={speakerEnabled ? "Zëri aktiv" : "Zëri i fikur"}
          className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${
            speakerEnabled
              ? "bg-white/18 text-white hover:bg-white/25"
              : "bg-white text-[#111b21]"
          }`}
        >
          {speakerEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
        </button>

        {!isSilentObserver && (
          <>
            <button
              type="button"
              onClick={handleToggleNoiseIsolation}
              title={noiseIsolationEnabled ? "Heqje Zhurme Pro: Aktiv" : "Heqje Zhurme Pro: Fikur"}
              className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${
                noiseIsolationEnabled
                  ? "bg-emerald-600/80 text-white hover:bg-emerald-600"
                  : "bg-white/18 text-white hover:bg-white/25"
              }`}
            >
              <ShieldCheck className="h-5 w-5" />
            </button>

            {isVideo && (
              <>
                <button
                  type="button"
                  onClick={handleToggleVideo}
                  title={videoEnabled ? "Fik kamerën" : "Ndiz kamerën"}
                  className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${
                    videoEnabled
                      ? "bg-white/18 text-white hover:bg-white/25"
                      : "bg-white text-[#111b21]"
                  }`}
                >
                  {videoEnabled ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
                </button>

                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  title="Ndërro kamerën (para/pas)"
                  className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-white/18 text-white hover:bg-white/25 cursor-pointer"
                >
                  <SwitchCamera className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowEffectsBar((s) => !s)}
                  title="Efekte & sfond"
                  className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${
                    showEffectsBar || activeFilter !== "none"
                      ? "bg-[var(--accent-teal)] text-white"
                      : "bg-white/18 text-white hover:bg-white/25"
                  }`}
                >
                  <Sparkles className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() => void handleToggleScreenShare()}
                  title={screenSharing ? "Ndalo ndarjen e ekranit" : "Ndaj ekranin"}
                  className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${
                    screenSharing
                      ? "bg-[var(--accent-green)] text-white"
                      : "bg-white/18 text-white hover:bg-white/25"
                  }`}
                >
                  {screenSharing ? (
                    <MonitorOff className="h-5 w-5" />
                  ) : (
                    <Monitor className="h-5 w-5" />
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleToggleHandRaise}
              title={myHandRaised ? "Ul dorën" : "Ngri dorën"}
              className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${
                myHandRaised
                  ? "bg-amber-500 text-white"
                  : "bg-white/18 text-white hover:bg-white/25"
              }`}
            >
              <Hand className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setShowReactionTray((s) => !s)}
              title="Reagime në thirrje"
              className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${
                showReactionTray
                  ? "bg-[var(--accent-teal)] text-white"
                  : "bg-white/18 text-white hover:bg-white/25"
              }`}
            >
              <Smile className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              title={muted ? "Aktivizo mikrofonin" : "Fik mikrofonin"}
              className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${
                muted
                  ? "bg-white text-[#111b21]"
                  : "bg-white/18 text-white hover:bg-white/25"
              }`}
            >
              {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
          </>
        )}

        <button
          type="button"
          onClick={handleHangup}
          title={isSilentObserver ? "Dil nga vëzhgimi" : "Mbyll thirrjen"}
          className="flex h-13 w-13 sm:h-14 sm:w-14 items-center justify-center rounded-full bg-red-600 text-white shadow-lg hover:bg-red-700 cursor-pointer"
        >
          <PhoneOff className="h-6 w-6" />
        </button>
      </div>

      {/* Mid-Call Participant Invite Modal */}
      {showInviteModal && !isSilentObserver && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
          <div className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#111b21] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div>
                <h4 className="text-sm font-bold">Fto persona në thirrje</h4>
                <p className="text-[11px] text-white/60">Deri në 20 pjesëmarrës aktivë</p>
              </div>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-3 border-b border-white/10">
              <input
                type="text"
                value={inviteSearch}
                onChange={(e) => setInviteSearch(e.target.value)}
                placeholder="Kërko kontaktin me emër ose @username..."
                className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white placeholder:text-white/50 outline-none focus:border-[var(--accent-green)]"
              />
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {invitableUsers.length === 0 ? (
                <p className="py-6 text-center text-xs text-white/50">Nuk u gjet asnjë kontakt tjetër.</p>
              ) : (
                invitableUsers.map((u) => {
                  const alreadyInvited = invitedUsernames.includes(u.username);
                  return (
                    <div
                      key={u.username}
                      className="flex items-center justify-between rounded-xl px-3 py-2 hover:bg-white/5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                          style={{ backgroundColor: u.color || "#008069" }}
                        >
                          {u.initials}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold">{u.name}</div>
                          <div className="truncate text-[11px] text-white/60">{u.username}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={alreadyInvited}
                        onClick={() => handleInvitePeerToCall(u.username)}
                        className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                          alreadyInvited
                            ? "bg-emerald-600/30 text-emerald-200 cursor-default"
                            : "bg-[var(--accent-green)] text-white hover:opacity-90"
                        }`}
                      >
                        {alreadyInvited ? "U ftua" : "Fto"}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
