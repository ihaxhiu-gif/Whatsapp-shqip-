import React, { useEffect, useState } from "react";
import { Mic, MicOff, Phone, PhoneOff, ShieldCheck, Video, Volume2, Wifi, WifiOff } from "lucide-react";
import { queryMediaPermissionState, type MediaPermissionState } from "../utils/permissions.ts";

export interface IncomingCallOffer {
  chatId: string;
  callId: string;
  callType: "audio" | "video";
  isGroup?: boolean;
  chatName?: string;
  senderName: string;
  senderUsername: string;
  initials: string;
  color: string;
}

interface IncomingCallScreenProps {
  call: IncomingCallOffer | null;
  wsConnected?: boolean;
  ringtoneAudioBlocked?: boolean;
  onUnlockRingtoneAudio?: () => void;
  onAccept: (call: IncomingCallOffer) => void;
  onDecline: (call: IncomingCallOffer) => void;
}

export const IncomingCallScreen: React.FC<IncomingCallScreenProps> = ({
  call,
  wsConnected = true,
  ringtoneAudioBlocked = false,
  onUnlockRingtoneAudio,
  onAccept,
  onDecline,
}) => {
  const [micPerm, setMicPerm] = useState<MediaPermissionState>("prompt");
  const [camPerm, setCamPerm] = useState<MediaPermissionState>("prompt");

  useEffect(() => {
    if (!call) return;
    void queryMediaPermissionState("microphone").then(setMicPerm);
    if (call.callType === "video") {
      void queryMediaPermissionState("camera").then(setCamPerm);
    }
  }, [call]);

  if (!call) return null;

  const headline = call.isGroup && call.chatName ? call.chatName : call.senderName;
  const subline = call.isGroup
    ? `${call.senderName} po të thërret në grup`
    : call.senderUsername || "Thirrje e enkriptuar fund-në-fund";

  const isVideo = call.callType === "video";
  const hasPermBlocked = micPerm === "denied" || (isVideo && camPerm === "denied");
  const micSummary =
    micPerm === "denied"
      ? "Mikrofoni i bllokuar (lejoje pas përgjigjes)"
      : isVideo
      ? camPerm === "denied"
        ? "Kamera e bllokuar · Mikrofoni hapet pas përgjigjes"
        : "Kamera & Mikrofoni gati pas përgjigjes"
      : "Mikrofoni do të hapet pas përgjigjes";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Thirrje hyrëse"
      onPointerDown={() => {
        if (ringtoneAudioBlocked) {
          onUnlockRingtoneAudio?.();
        }
      }}
      className="fixed inset-0 z-[95] flex h-[100dvh] w-screen flex-col justify-between bg-[#0b141a] text-white select-none"
      style={{
        backgroundImage:
          "radial-gradient(circle at 50% 28%, rgba(0, 168, 132, 0.22) 0%, rgba(11, 20, 26, 0.98) 64%)",
      }}
    >
      {/* Top Encryption & Live Connection / Mic Readiness Status */}
      <div className="pt-[max(24px,env(safe-area-inset-top))] px-6 text-center space-y-1.5">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300/90">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>{isVideo ? "Video Call Hyrës · E2EE" : "Thirrje Celulari · E2EE"}</span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11.5px] font-medium text-white/80">
          <span
            className={`inline-flex items-center gap-1 ${
              wsConnected ? "text-emerald-300" : "text-amber-300"
            }`}
          >
            {wsConnected ? (
              <Wifi className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
            )}
            {wsConnected ? "Lidhje e gatshme" : "Duke sinkronizuar lidhjen..."}
          </span>
          <span className="text-white/40">·</span>
          <span
            className={`inline-flex items-center gap-1 ${
              hasPermBlocked ? "text-amber-300" : "text-white/80"
            }`}
          >
            {micPerm === "denied" ? (
              <MicOff className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Mic className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
            )}
            {micSummary}
          </span>
        </div>
      </div>

      {/* Center Caller Identity */}
      <div className="flex flex-col items-center px-6 text-center">
        <div className="relative mb-7 flex items-center justify-center">
          <span className="absolute h-36 w-36 rounded-full border border-emerald-400/25 animate-ping" />
          <span className="absolute h-32 w-32 rounded-full border border-emerald-400/35" />
          <div
            className="relative flex h-24 w-24 items-center justify-center rounded-full text-3xl font-extrabold text-white shadow-2xl ring-2 ring-white/20"
            style={{ backgroundColor: call.color || "#008069" }}
          >
            {call.initials || "U"}
          </div>
        </div>

        <h2 className="max-w-sm truncate text-[26px] font-extrabold tracking-tight text-white">
          {headline}
        </h2>
        <p className="mt-1.5 text-sm font-medium text-white/75">{subline}</p>
        <p className="mt-3 text-xs font-semibold tracking-wide text-emerald-300">
          {isVideo
            ? "Po bie zilja e vazhdueshme për Video Call..."
            : "Po bie zilja e vazhdueshme..."}
        </p>

        {ringtoneAudioBlocked && onUnlockRingtoneAudio && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUnlockRingtoneAudio();
            }}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-amber-500/95 px-5 py-2 text-xs font-bold text-[#0b141a] shadow-lg active:scale-95 cursor-pointer"
          >
            <Volume2 className="h-4 w-4" />
            Prek për të aktivizuar zërin e ziles
          </button>
        )}
      </div>

      {/* Bottom Thumb-Zone Answer / Decline Actions */}
      <div className="px-8 pb-[max(44px,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-xs items-center justify-between gap-8">
          <div className="flex flex-col items-center gap-2.5">
            <button
              type="button"
              onClick={() => onDecline(call)}
              aria-label="Refuzo thirrjen"
              className="flex h-[68px] w-[68px] items-center justify-center rounded-full bg-red-600 text-white shadow-xl transition-transform active:scale-90 hover:bg-red-500 cursor-pointer"
            >
              <PhoneOff className="h-7 w-7" />
            </button>
            <span className="text-xs font-bold text-white/85">Refuzo</span>
          </div>

          <div className="flex flex-col items-center gap-2.5">
            <button
              type="button"
              onClick={() => onAccept(call)}
              aria-label="Përgjigju thirrjes"
              className="flex h-[68px] w-[68px] items-center justify-center rounded-full bg-emerald-500 text-white shadow-xl transition-transform active:scale-90 hover:bg-emerald-400 animate-bounce cursor-pointer"
            >
              {isVideo ? <Video className="h-7 w-7" /> : <Phone className="h-7 w-7" />}
            </button>
            <span className="text-xs font-bold text-emerald-300">Përgjigju</span>
          </div>
        </div>
      </div>
    </div>
  );
};
