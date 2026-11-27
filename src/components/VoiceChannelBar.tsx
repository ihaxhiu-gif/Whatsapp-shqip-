import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Headphones,
  HeadphoneOff,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Plus,
  Radio,
  Volume2,
} from "lucide-react";
import type { UserSession, VoiceChannel, VoiceParticipantState } from "../types.ts";
import { getSharedCallAudioContext, unlockSharedCallAudio } from "../utils/sound.ts";
import { describeMediaPermissionError, queryMediaPermissionState } from "../utils/permissions.ts";

export interface VoiceSignalPayload {
  channelId: string;
  fromUsername: string;
  action: "offer" | "answer" | "ice";
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

export interface VoiceMediaPayload {
  channelId: string;
  kind: "audio" | "video";
  data: string;
  sampleRate?: number;
  fromUsername: string;
}

interface VoiceChannelBarProps {
  chatId: string;
  session: UserSession;
  channels: VoiceChannel[];
  participantsByChannel: Record<string, VoiceParticipantState[]>;
  canManageChannels: boolean;
  canSpeak: boolean;
  wsConnected?: boolean;
  iceServers: RTCIceServer[];
  observeVoiceRequest?: { channelId: string; nonce: number } | null;
  registerVoiceSignalHandler: (handler: ((sig: VoiceSignalPayload) => void) | null) => void;
  registerVoiceMediaHandler: (handler: ((evt: VoiceMediaPayload) => void) | null) => void;
  onSendWs: (payload: Record<string, unknown>) => void;
  onCreateVoiceChannel: (name: string) => Promise<void>;
}

type VoiceConnectionQuality = "good" | "fair" | "poor" | "reconnecting";

const SignalBars: React.FC<{ quality: VoiceConnectionQuality }> = ({ quality }) => {
  const activeCount =
    quality === "good" ? 3 : quality === "fair" ? 2 : quality === "poor" ? 1 : 0;
  const barColor =
    quality === "good"
      ? "bg-emerald-500"
      : quality === "fair"
      ? "bg-amber-500"
      : "bg-red-500";
  return (
    <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
      <span className={`w-[3px] rounded-xs h-1.5 ${activeCount >= 1 ? barColor : "bg-slate-400/40"}`} />
      <span className={`w-[3px] rounded-xs h-2 ${activeCount >= 2 ? barColor : "bg-slate-400/40"}`} />
      <span className={`w-[3px] rounded-xs h-3 ${activeCount >= 3 ? barColor : "bg-slate-400/40"}`} />
    </span>
  );
};

function int16ToBase64(int16: Int16Array): string {
  const bytes = new Uint8Array(int16.buffer, int16.byteOffset, int16.byteLength);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function base64ToInt16(b64: string): Int16Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Int16Array(bytes.buffer);
}

export const VoiceChannelBar: React.FC<VoiceChannelBarProps> = ({
  chatId: _chatId,
  session,
  channels,
  participantsByChannel,
  canManageChannels,
  canSpeak,
  wsConnected = true,
  iceServers,
  observeVoiceRequest = null,
  registerVoiceSignalHandler,
  registerVoiceMediaHandler,
  onSendWs,
  onCreateVoiceChannel,
}) => {
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [muted, setMuted] = useState(!canSpeak);
  const [deafened, setDeafened] = useState(false);
  const [pttMode, setPttMode] = useState(false);
  const [pttPressed, setPttPressed] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [creatingName, setCreatingName] = useState<string | null>(null);
  const [micPermissionNote, setMicPermissionNote] = useState<string | null>(null);
  const [micCaptured, setMicCaptured] = useState(false);
  const [audioContextActive, setAudioContextActive] = useState(true);
  const [connectionQuality, setConnectionQuality] = useState<VoiceConnectionQuality>("good");
  const [remoteScreenImg, setRemoteScreenImg] = useState<{
    username: string;
    dataUrl: string;
  } | null>(null);

  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const audioCleanupRef = useRef<(() => void) | null>(null);
  const screenIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const nextPlayTimeRef = useRef(0);
  const mutedRef = useRef(muted);
  const deafenedRef = useRef(deafened);
  const activeChannelIdRef = useRef(activeChannelId);

  mutedRef.current = !canSpeak || muted || (pttMode && !pttPressed);
  deafenedRef.current = deafened;
  activeChannelIdRef.current = activeChannelId;

  // Evaluate connection quality from WebSocket state, browser online state, and AudioContext health
  useEffect(() => {
    if (!activeChannelId) return;
    const evaluateHealth = () => {
      const online = typeof navigator === "undefined" ? true : navigator.onLine;
      const ctx = getSharedCallAudioContext();
      const audioOk = !ctx || ctx.state === "running";
      setAudioContextActive(audioOk);

      if (!online || !wsConnected) {
        setConnectionQuality("reconnecting");
        return;
      }
      const navConn = (
        navigator as Navigator & {
          connection?: { effectiveType?: string; rtt?: number };
        }
      ).connection;
      if (navConn?.rtt && navConn.rtt > 350) {
        setConnectionQuality("poor");
      } else if (
        (navConn?.rtt && navConn.rtt > 160) ||
        navConn?.effectiveType === "3g" ||
        navConn?.effectiveType === "2g" ||
        !audioOk
      ) {
        setConnectionQuality("fair");
      } else {
        setConnectionQuality("good");
      }
    };
    evaluateHealth();
    const timer = setInterval(evaluateHealth, 3500);
    return () => clearInterval(timer);
  }, [activeChannelId, wsConnected]);

  const leaveVoiceRoom = useCallback(() => {
    const cid = activeChannelIdRef.current;
    if (cid) {
      if (session.isDeveloper) {
        onSendWs({ type: "voice:dev_observe", channelId: cid, observe: false });
      } else {
        onSendWs({ type: "voice:leave", channelId: cid });
      }
    }
    if (audioCleanupRef.current) {
      audioCleanupRef.current();
      audioCleanupRef.current = null;
    }
    if (screenIntervalRef.current) {
      clearInterval(screenIntervalRef.current);
      screenIntervalRef.current = null;
    }
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    for (const pc of peersRef.current.values()) pc.close();
    peersRef.current.clear();
    setActiveChannelId(null);
    setScreenSharing(false);
    setLocalSpeaking(false);
    setMicCaptured(false);
    setMicPermissionNote(null);
    setRemoteScreenImg(null);
  }, [onSendWs, session.isDeveloper]);

  useEffect(() => {
    return () => {
      if (activeChannelIdRef.current) {
        if (session.isDeveloper) {
          onSendWs({
            type: "voice:dev_observe",
            channelId: activeChannelIdRef.current,
            observe: false,
          });
        } else {
          onSendWs({ type: "voice:leave", channelId: activeChannelIdRef.current });
        }
      }
      if (audioCleanupRef.current) audioCleanupRef.current();
      if (screenIntervalRef.current) clearInterval(screenIntervalRef.current);
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      for (const pc of peersRef.current.values()) pc.close();
    };
  }, [onSendWs, session.isDeveloper]);

  // Push-to-Talk Spacebar listener when active in voice room
  useEffect(() => {
    if (!activeChannelId || !pttMode || !canSpeak || session.isDeveloper) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === "Space" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        document.activeElement?.tagName !== "INPUT"
      ) {
        e.preventDefault();
        setPttPressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setPttPressed(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [activeChannelId, pttMode, canSpeak, session.isDeveloper]);

  // Sync mute/deafen/speaking state to server (never emitted for @developer stealth observation)
  useEffect(() => {
    if (!activeChannelId || session.isDeveloper) return;
    const effectiveMuted = !canSpeak || muted || (pttMode && !pttPressed);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !effectiveMuted;
    });
    onSendWs({
      type: "voice:update",
      channelId: activeChannelId,
      muted: effectiveMuted,
      deafened,
      speaking: !effectiveMuted && localSpeaking,
      screenSharing,
    });
  }, [activeChannelId, session.isDeveloper, canSpeak, muted, deafened, pttMode, pttPressed, localSpeaking, screenSharing, onSendWs]);

  // Incoming WebRTC signals for Voice Room
  useEffect(() => {
    if (!activeChannelId || session.isDeveloper) {
      registerVoiceSignalHandler(null);
      return;
    }
    registerVoiceSignalHandler(async (sig) => {
      if (sig.channelId !== activeChannelId) return;
      let pc = peersRef.current.get(sig.fromUsername);
      if (!pc) {
        pc = new RTCPeerConnection({ iceServers });
        peersRef.current.set(sig.fromUsername, pc);
        localStreamRef.current?.getAudioTracks().forEach((t) => {
          if (localStreamRef.current) pc!.addTrack(t, localStreamRef.current);
        });
        pc.onicecandidate = (ev) => {
          if (ev.candidate) {
            onSendWs({
              type: "voice:signal",
              channelId: activeChannelId,
              toUsername: sig.fromUsername,
              action: "ice",
              candidate: ev.candidate.toJSON(),
            });
          }
        };
      }
      try {
        if (sig.action === "offer" && sig.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
          const ans = await pc.createAnswer();
          await pc.setLocalDescription(ans);
          onSendWs({
            type: "voice:signal",
            channelId: activeChannelId,
            toUsername: sig.fromUsername,
            action: "answer",
            sdp: { type: ans.type, sdp: ans.sdp },
          });
        } else if (sig.action === "answer" && sig.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
        } else if (sig.action === "ice" && sig.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(sig.candidate));
        }
      } catch {
        // ignore stale WebRTC negotiation
      }
    });
    return () => registerVoiceSignalHandler(null);
  }, [activeChannelId, iceServers, onSendWs, registerVoiceSignalHandler]);

  // Incoming PCM Audio & Screen-Share Frames via Server Relay
  useEffect(() => {
    if (!activeChannelId) {
      registerVoiceMediaHandler(null);
      return;
    }
    registerVoiceMediaHandler((evt) => {
      if (evt.channelId !== activeChannelId) return;
      if (evt.kind === "video") {
        setRemoteScreenImg(evt.data ? { username: evt.fromUsername, dataUrl: evt.data } : null);
        return;
      }
      if (evt.kind === "audio" && !deafenedRef.current && evt.data) {
        const ctx = getSharedCallAudioContext();
        if (!ctx) return;
        try {
          const int16 = base64ToInt16(evt.data);
          const sr = evt.sampleRate || 16000;
          const buf = ctx.createBuffer(1, int16.length, sr);
          const ch = buf.getChannelData(0);
          for (let i = 0; i < int16.length; i++) {
            ch[i] = int16[i] / 0x8000;
          }
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          const now = ctx.currentTime;
          if (nextPlayTimeRef.current < now) nextPlayTimeRef.current = now + 0.03;
          src.start(nextPlayTimeRef.current);
          nextPlayTimeRef.current += buf.duration;
        } catch {
          // ignore malformed audio packet
        }
      }
    });
    return () => registerVoiceMediaHandler(null);
  }, [activeChannelId, registerVoiceMediaHandler]);

  const startLocalMicrophone = async (channelId: string) => {
    if (!canSpeak) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setMuted(true);
      setMicCaptured(false);
      setMicPermissionNote("Mikrofoni nuk mbështetet në këtë shfletues. Po dëgjon në dhomë.");
      return;
    }
    const perm = await queryMediaPermissionState("microphone");
    if (perm === "denied") {
      setMuted(true);
      setMicCaptured(false);
      setMicPermissionNote(
        "Leja për mikrofonin është bllokuar. Hape te shfletuesi dhe kliko 'Provo përsëri' ose dëgjo."
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      localStreamRef.current = stream;
      setMicCaptured(true);
      setMicPermissionNote(null);
      setMuted(false);
      const ctx = getSharedCallAudioContext();
      if (ctx) {
        if (ctx.state === "suspended") {
          void ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        const script = ctx.createScriptProcessor(2048, 1, 1);
        const zeroGain = ctx.createGain();
        zeroGain.gain.value = 0;

        let lastSpeakingTick = 0;
        script.onaudioprocess = (ev) => {
          if (mutedRef.current || activeChannelIdRef.current !== channelId) {
            setLocalSpeaking(false);
            return;
          }
          const data = ev.inputBuffer.getChannelData(0);
          let sum = 0;
          for (let i = 0; i < data.length; i += 8) sum += Math.abs(data[i]);
          const avg = sum / (data.length / 8);
          const isSpeakingNow = avg > 0.015;
          if (isSpeakingNow || Date.now() - lastSpeakingTick > 350) {
            setLocalSpeaking(isSpeakingNow);
            lastSpeakingTick = Date.now();
          }
          if (!isSpeakingNow) return;

          const ratio = ctx.sampleRate / 16000;
          const outLen = Math.floor(data.length / ratio);
          const pcm16 = new Int16Array(outLen);
          for (let i = 0; i < outLen; i++) {
            const s = Math.max(-1, Math.min(1, data[Math.floor(i * ratio)] || 0));
            pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
          }
          onSendWs({
            type: "voice:media",
            channelId,
            kind: "audio",
            sampleRate: 16000,
            data: int16ToBase64(pcm16),
          });
        };

        source.connect(analyser);
        source.connect(script);
        script.connect(zeroGain);
        zeroGain.connect(ctx.destination);
        audioCleanupRef.current = () => {
          try {
            script.onaudioprocess = null;
            script.disconnect();
            source.disconnect();
            analyser.disconnect();
            zeroGain.disconnect();
          } catch {
            // ignore
          }
        };
      }
    } catch (err) {
      setMuted(true);
      setMicCaptured(false);
      setMicPermissionNote(describeMediaPermissionError(err, "audio"));
    }
  };

  const joinVoiceRoom = async (channelId: string) => {
    if (activeChannelId === channelId) {
      leaveVoiceRoom();
      return;
    }
    if (activeChannelId) leaveVoiceRoom();

    unlockSharedCallAudio();
    if (session.isDeveloper) {
      setMuted(true);
      setDeafened(false);
      setMicPermissionNote(null);
      setMicCaptured(false);
      setActiveChannelId(channelId);
      onSendWs({
        type: "voice:dev_observe",
        channelId,
        observe: true,
      });
      return;
    }

    const initialMuted = !canSpeak;
    setMuted(initialMuted);
    setDeafened(false);
    setMicPermissionNote(null);
    setMicCaptured(false);
    setActiveChannelId(channelId);
    onSendWs({
      type: "voice:join",
      channelId,
      muted: initialMuted,
      deafened: false,
      screenSharing: false,
    });

    if (canSpeak) {
      await startLocalMicrophone(channelId);
    }
  };

  // Trigger silent voice observation when opened from Developer Admin Console
  const lastObserveNonceRef = useRef<number>(0);
  useEffect(() => {
    if (
      !session.isDeveloper ||
      !observeVoiceRequest ||
      observeVoiceRequest.nonce === lastObserveNonceRef.current
    ) {
      return;
    }
    if (!channels.some((c) => c.id === observeVoiceRequest.channelId)) return;
    lastObserveNonceRef.current = observeVoiceRequest.nonce;
    if (activeChannelIdRef.current && activeChannelIdRef.current !== observeVoiceRequest.channelId) {
      leaveVoiceRoom();
    }
    if (activeChannelIdRef.current !== observeVoiceRequest.channelId) {
      unlockSharedCallAudio();
      setMuted(true);
      setDeafened(false);
      setMicPermissionNote(null);
      setMicCaptured(false);
      setActiveChannelId(observeVoiceRequest.channelId);
      onSendWs({
        type: "voice:dev_observe",
        channelId: observeVoiceRequest.channelId,
        observe: true,
      });
    }
  }, [observeVoiceRequest, session.isDeveloper, channels, leaveVoiceRoom, onSendWs]);

  const toggleScreenShare = async () => {
    if (!activeChannelId) return;
    if (screenSharing) {
      if (screenIntervalRef.current) {
        clearInterval(screenIntervalRef.current);
        screenIntervalRef.current = null;
      }
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setScreenSharing(false);
      onSendWs({ type: "voice:media", channelId: activeChannelId, kind: "video", data: "" });
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMicPermissionNote("Ndarja e ekranit nuk mbështetet në këtë shfletues.");
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 12, max: 15 } },
        audio: false,
      });
      screenStreamRef.current = displayStream;
      setScreenSharing(true);
      setMicPermissionNote(null);
      const vid = document.createElement("video");
      vid.srcObject = displayStream;
      vid.muted = true;
      await vid.play().catch(() => {});

      const canvas = document.createElement("canvas");
      const ctx2d = canvas.getContext("2d");
      screenIntervalRef.current = setInterval(() => {
        if (!vid.videoWidth || !vid.videoHeight || !activeChannelIdRef.current) return;
        const w = Math.min(720, vid.videoWidth);
        const h = Math.round((vid.videoHeight / vid.videoWidth) * w);
        canvas.width = w;
        canvas.height = h;
        ctx2d?.drawImage(vid, 0, 0, w, h);
        onSendWs({
          type: "voice:media",
          channelId: activeChannelIdRef.current,
          kind: "video",
          data: canvas.toDataURL("image/jpeg", 0.65),
        });
      }, 150);

      displayStream.getVideoTracks()[0].onended = () => {
        if (screenIntervalRef.current) {
          clearInterval(screenIntervalRef.current);
          screenIntervalRef.current = null;
        }
        setScreenSharing(false);
        if (activeChannelIdRef.current) {
          onSendWs({
            type: "voice:media",
            channelId: activeChannelIdRef.current,
            kind: "video",
            data: "",
          });
        }
      };
    } catch (err) {
      setMicPermissionNote(describeMediaPermissionError(err, "screen"));
    }
  };

  if (channels.length === 0 && !canManageChannels) return null;

  const activeParticipants = activeChannelId ? participantsByChannel[activeChannelId] || [] : [];
  const effectiveMuted = !canSpeak || muted || (pttMode && !pttPressed);

  const connectionLabel =
    connectionQuality === "good"
      ? "Lidhur mirë"
      : connectionQuality === "fair"
      ? !audioContextActive
        ? "Prek audio"
        : "Sinjal mesatar"
      : connectionQuality === "poor"
      ? "Sinjal i dobët"
      : "Duke u lidhur...";

  const micStatusLabel = !canSpeak
    ? "Vetëm dëgjues"
    : !micCaptured && !micPermissionNote
    ? "Duke hapur mikrofonin..."
    : effectiveMuted
    ? pttMode
      ? "Push-to-Talk (Space)"
      : "Mikrofoni i heshtur"
    : localSpeaking
    ? "Po flet tani"
    : "Mikrofoni aktiv";

  return (
    <div className="border-b border-[var(--border-color)] bg-[var(--bg-header)]/65 px-3 py-1.5 text-xs">
      {/* Channels Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <span className="inline-flex shrink-0 items-center gap-1 pr-1 text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--accent-teal)]">
          <Volume2 className="h-3.5 w-3.5" /> Kanalet:
        </span>
        {channels.map((vc) => {
          const list = participantsByChannel[vc.id] || [];
          const isJoined = activeChannelId === vc.id;
          return (
            <button
              key={vc.id}
              type="button"
              onClick={() => void joinVoiceRoom(vc.id)}
              className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                isJoined
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "border-[var(--border-color)] bg-[var(--bg-panel)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              <Radio className="h-3 w-3 shrink-0" />
              <span>{vc.name}</span>
              {list.length > 0 && (
                <span className="font-mono-tabular text-[10px] font-bold text-[var(--accent-teal)]">
                  ({list.length})
                </span>
              )}
            </button>
          );
        })}

        {canManageChannels && creatingName === null && (
          <button
            type="button"
            onClick={() => setCreatingName("")}
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-dashed border-[var(--border-color)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3 w-3" /> Dhomë
          </button>
        )}

        {creatingName !== null && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (creatingName.trim().length >= 2) {
                await onCreateVoiceChannel(creatingName.trim());
                setCreatingName(null);
              }
            }}
            className="flex shrink-0 items-center gap-1"
          >
            <input
              type="text"
              value={creatingName}
              onChange={(e) => setCreatingName(e.target.value)}
              placeholder="Emri i dhomës..."
              autoFocus
              className="w-32 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2 py-1 text-[11px] text-[var(--text-primary)] outline-none"
            />
            <button
              type="submit"
              className="min-h-[30px] rounded-lg bg-[var(--accent-green)] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
            >
              OK
            </button>
            <button
              type="button"
              onClick={() => setCreatingName(null)}
              className="min-h-[30px] rounded-lg px-2 py-1 text-[11px] text-[var(--text-muted)] cursor-pointer"
            >
              ✕
            </button>
          </form>
        )}
      </div>

      {/* Active Voice Room Panel */}
      {activeChannelId && (
        <div
          className={`mt-2 rounded-xl border p-2.5 space-y-2 ${
            session.isDeveloper
              ? "border-amber-500/45 bg-amber-500/10"
              : "border-emerald-500/30 bg-emerald-500/8"
          }`}
        >
          {/* Crisp Status Indicator Bar: Connection Quality + Microphone State (or Developer Stealth Bar) */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/20 pb-2 text-[11px]">
            <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <SignalBars quality={connectionQuality} />
              {session.isDeveloper ? (
                <span className="font-bold text-amber-700 dark:text-amber-300">
                  👁️ Vëzhgim i fshehtë @developer · 0% dukshmëri (mikrofoni i bllokuar)
                </span>
              ) : (
                <>
                  <span>{connectionLabel}</span>
                  <span className="text-[var(--text-muted)]">·</span>
                  <span
                    className={`inline-flex items-center gap-1 font-bold ${
                      !effectiveMuted && localSpeaking
                        ? "text-emerald-600 dark:text-emerald-400"
                        : !effectiveMuted
                        ? "text-[var(--accent-teal)]"
                        : "text-red-600 dark:text-red-400"
                    }`}
                  >
                    {effectiveMuted ? (
                      <MicOff className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Mic className="h-3.5 w-3.5 shrink-0" />
                    )}
                    {micStatusLabel}
                  </span>
                </>
              )}
              {deafened && (
                <>
                  <span className="text-[var(--text-muted)]">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                    <HeadphoneOff className="h-3 w-3" /> Audio i mbyllur
                  </span>
                </>
              )}
            </div>

            {!audioContextActive && (
              <button
                type="button"
                onClick={() => {
                  unlockSharedCallAudio();
                  setAudioContextActive(true);
                }}
                className="rounded-md bg-amber-600 px-2 py-0.5 text-[10.5px] font-bold text-white cursor-pointer"
              >
                Aktivo zërin
              </button>
            )}
          </div>

          {micPermissionNote && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
              <span className="inline-flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                {micPermissionNote}
              </span>
              {canSpeak && (
                <button
                  type="button"
                  onClick={() => void startLocalMicrophone(activeChannelId)}
                  className="rounded-md bg-amber-600 px-2 py-0.5 text-[10.5px] font-bold text-white cursor-pointer"
                >
                  Provo përsëri
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {activeParticipants.map((p) => (
                <div
                  key={p.username}
                  className="flex items-center gap-1.5 rounded-full bg-[var(--bg-panel)] px-2 py-1 border border-[var(--border-color)]"
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white transition-all ${
                      p.speaking
                        ? "ring-2 ring-emerald-400 ring-offset-2 ring-offset-[var(--bg-panel)]"
                        : ""
                    }`}
                    style={{ backgroundColor: p.color || "#008069" }}
                  >
                    {p.initials}
                  </span>
                  <span className="max-w-[90px] truncate text-[11px] font-semibold">
                    {p.displayName}
                  </span>
                  {p.muted ? (
                    <MicOff className="h-3 w-3 text-red-500" />
                  ) : (
                    <Mic
                      className={`h-3 w-3 ${
                        p.speaking ? "text-emerald-500" : "text-[var(--text-muted)]"
                      }`}
                    />
                  )}
                  {p.deafened && <HeadphoneOff className="h-3 w-3 text-amber-500" />}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {session.isDeveloper ? (
                <>
                  <button
                    type="button"
                    onClick={() => setDeafened((d) => !d)}
                    title={deafened ? "Hiq Deafen" : "Deafen (mos dëgjo)"}
                    className={`inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold cursor-pointer ${
                      deafened
                        ? "bg-amber-600 text-white"
                        : "bg-[var(--bg-panel)] border border-[var(--border-color)] text-[var(--text-primary)]"
                    }`}
                  >
                    {deafened ? (
                      <HeadphoneOff className="h-3.5 w-3.5" />
                    ) : (
                      <Headphones className="h-3.5 w-3.5" />
                    )}
                    {deafened ? "Deafened" : "Dëgjo"}
                  </button>
                  <button
                    type="button"
                    onClick={leaveVoiceRoom}
                    className="inline-flex h-9 items-center gap-1 rounded-lg bg-red-600 px-2.5 text-[11px] font-bold text-white hover:bg-red-500 cursor-pointer"
                  >
                    <PhoneOff className="h-3.5 w-3.5" /> Ndalo Vëzhgimin
                  </button>
                </>
              ) : (
                <>
                  {canSpeak ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (!micCaptured && !micPermissionNote) return;
                          if (!micCaptured && micPermissionNote) {
                            void startLocalMicrophone(activeChannelId);
                            return;
                          }
                          setMuted((m) => !m);
                        }}
                        title={muted ? "Hiq Mute" : "Mute"}
                        className={`inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold cursor-pointer ${
                          muted
                            ? "bg-red-600 text-white"
                            : "bg-[var(--bg-panel)] border border-[var(--border-color)] text-[var(--text-primary)]"
                        }`}
                      >
                        {muted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                        {muted ? "Mute" : "Mikrofoni"}
                      </button>
                      <button
                        type="button"
                        onPointerDown={() => pttMode && setPttPressed(true)}
                        onPointerUp={() => pttMode && setPttPressed(false)}
                        onPointerLeave={() => pttMode && setPttPressed(false)}
                        onClick={() => {
                          if (!pttMode) setPttMode(true);
                        }}
                        title="Mbaj shtypur Spacebar ose kliko për Push-to-Talk"
                        className={`inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold cursor-pointer ${
                          pttMode
                            ? pttPressed
                              ? "bg-emerald-600 text-white"
                              : "bg-amber-600/20 text-amber-700 dark:text-amber-300 border border-amber-500/40"
                            : "bg-[var(--bg-panel)] border border-[var(--border-color)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {pttMode ? (pttPressed ? "Duke folur..." : "PTT (Space)") : "Push-to-Talk"}
                      </button>
                      {pttMode && (
                        <button
                          type="button"
                          onClick={() => setPttMode(false)}
                          className="text-[10px] font-semibold text-[var(--text-muted)] underline cursor-pointer"
                        >
                          Auto
                        </button>
                      )}
                    </>
                  ) : (
                    <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                      Vetëm dëgjues
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => setDeafened((d) => !d)}
                    title={deafened ? "Hiq Deafen" : "Deafen (mos dëgjo)"}
                    className={`inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold cursor-pointer ${
                      deafened
                        ? "bg-amber-600 text-white"
                        : "bg-[var(--bg-panel)] border border-[var(--border-color)] text-[var(--text-primary)]"
                    }`}
                  >
                    {deafened ? (
                      <HeadphoneOff className="h-3.5 w-3.5" />
                    ) : (
                      <Headphones className="h-3.5 w-3.5" />
                    )}
                    {deafened ? "Deafened" : "Dëgjo"}
                  </button>

                  {typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getDisplayMedia) && (
                    <button
                      type="button"
                      onClick={() => void toggleScreenShare()}
                      className={`inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold cursor-pointer ${
                        screenSharing
                          ? "bg-sky-600 text-white"
                          : "bg-[var(--bg-panel)] border border-[var(--border-color)] text-[var(--text-primary)]"
                      }`}
                    >
                      <MonitorUp className="h-3.5 w-3.5" />
                      {screenSharing ? "Ndalo Ekranin" : "Ndaj Ekranin"}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={leaveVoiceRoom}
                    className="inline-flex h-9 items-center gap-1 rounded-lg bg-red-600 px-2.5 text-[11px] font-bold text-white hover:bg-red-500 cursor-pointer"
                  >
                    <PhoneOff className="h-3.5 w-3.5" /> Dil
                  </button>
                </>
              )}
            </div>
          </div>

          {remoteScreenImg && (
            <div className="relative overflow-hidden rounded-xl border border-white/15 bg-black">
              <div className="bg-black/70 px-2.5 py-1 text-[10.5px] font-bold text-white">
                Ekran i ndarë nga {remoteScreenImg.username}
              </div>
              <img
                src={remoteScreenImg.dataUrl}
                alt="Screen share"
                className="max-h-56 w-full object-contain"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
