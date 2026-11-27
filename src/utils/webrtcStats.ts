import type { CallQualityMode } from "../types.ts";

export interface VideoBitrateSample {
  currentMaxBitrate: number;
  currentScaleDown: number;
  qualityLimitationReason?: string;
  packetLossRate: number;
  rttMs: number;
  availableOutgoingBitrate?: number;
  isMobile: boolean;
  isScreen: boolean;
  qualityMode?: CallQualityMode;
}

export interface AdaptiveBitrateDecision {
  maxBitrate: number;
  scaleResolutionDownBy: number;
  maxFramerate: number;
  changed: boolean;
  pauseVideoRecommended: boolean;
}

export function isAndroidUserAgent(ua?: string): boolean {
  const source =
    ua ?? (typeof navigator !== "undefined" ? navigator.userAgent || "" : "");
  return /Android/i.test(source);
}

export function isMobileUserAgent(ua?: string): boolean {
  const source =
    ua ?? (typeof navigator !== "undefined" ? navigator.userAgent || "" : "");
  return /Android|iPhone|iPad|iPod/i.test(source);
}

export function getInitialVideoSenderProfile(
  isMobile: boolean,
  isScreen = false,
  qualityMode: CallQualityMode = "auto"
): {
  maxBitrate: number;
  maxFramerate: number;
  scaleResolutionDownBy: number;
} {
  if (qualityMode === "saver") {
    return {
      maxBitrate: 480_000,
      maxFramerate: isScreen ? 15 : 24,
      scaleResolutionDownBy: isScreen ? 1 : 1.5,
    };
  }
  if (isScreen) {
    return {
      maxBitrate: qualityMode === "hd" ? 3_200_000 : 2_200_000,
      maxFramerate: 24,
      scaleResolutionDownBy: 1,
    };
  }
  if (qualityMode === "hd") {
    return {
      maxBitrate: isMobile ? 2_400_000 : 3_800_000,
      maxFramerate: 30,
      scaleResolutionDownBy: 1,
    };
  }
  if (isMobile) {
    return {
      maxBitrate: 1_350_000,
      maxFramerate: 30,
      scaleResolutionDownBy: 1,
    };
  }
  return {
    maxBitrate: 2_200_000,
    maxFramerate: 30,
    scaleResolutionDownBy: 1,
  };
}

/**
 * Reorders RTCRtpCodecCapability list so hardware-accelerated codecs
 * (H.264 Constrained Baseline / H.264 / VP9 / VP8) are preferred on both mobile AND desktop.
 */
export function sortCodecsForHardwareAcceleration<
  T extends { mimeType: string; sdpFmtpLine?: string }
>(codecs: T[], preferHardware = true, isMobile = true): T[] {
  if (!preferHardware || codecs.length <= 1) return codecs;

  const score = (codec: T): number => {
    const mime = (codec.mimeType || "").toLowerCase();
    const fmtp = (codec.sdpFmtpLine || "").toLowerCase();
    if (mime === "video/h264") {
      if (fmtp.includes("profile-level-id=42e0") || fmtp.includes("profile-level-id=4200")) {
        return 0;
      }
      return 1;
    }
    if (!isMobile && mime === "video/vp9") return 2;
    if (mime === "video/vp8") return isMobile ? 2 : 3;
    if (mime === "video/vp9") return 3;
    if (mime === "video/av1") return 4;
    if (mime === "video/rtx" || mime === "video/red" || mime === "video/ulpfec") return 5;
    return 6;
  };

  return [...codecs].sort((a, b) => score(a) - score(b));
}

export function applyHardwareCodecPreferences(pc: RTCPeerConnection, isMobile: boolean): void {
  try {
    const getCaps = RTCRtpSender.getCapabilities;
    if (typeof getCaps !== "function") return;
    const caps = getCaps("video");
    if (!caps?.codecs || caps.codecs.length === 0) return;
    const ordered = sortCodecsForHardwareAcceleration(caps.codecs, true, isMobile);
    const transceivers = pc.getTransceivers ? pc.getTransceivers() : [];
    for (const transceiver of transceivers) {
      const kind = transceiver.receiver?.track?.kind || transceiver.sender?.track?.kind;
      if (kind === "video" && typeof transceiver.setCodecPreferences === "function") {
        transceiver.setCodecPreferences(ordered);
      }
    }
  } catch {
    // Ignore unsupported codec preference APIs on older WebViews
  }
}

/**
 * Enforces Opus voice priority: DTX (silent packet savings), FEC, 36 kbps speech bitrate,
 * and 20ms frame pacing inside SDP fmtp attributes.
 */
export function tuneOpusAudioInSdp(sdp: string): string {
  if (!sdp || !sdp.includes("opus/48000")) return sdp;
  const lines = sdp.split("\r\n");
  const opusPayloadTypes = new Set<string>();
  for (const line of lines) {
    const m = /^a=rtpmap:(\d+)\s+opus\/48000/i.exec(line);
    if (m?.[1]) opusPayloadTypes.add(m[1]);
  }
  if (opusPayloadTypes.size === 0) return sdp;

  const ensureParam = (fmtpBody: string, key: string, value: string): string => {
    const re = new RegExp(`(?:^|;)\\s*${key}=[^;]*`, "i");
    if (re.test(fmtpBody)) {
      return fmtpBody.replace(re, (match) =>
        match.startsWith(";") ? `;${key}=${value}` : `${key}=${value}`
      );
    }
    return fmtpBody ? `${fmtpBody};${key}=${value}` : `${key}=${value}`;
  };

  const patchedFmtp = new Set<string>();
  const out: string[] = [];
  for (const line of lines) {
    const fmtpMatch = /^a=fmtp:(\d+)\s+(.*)$/i.exec(line);
    if (fmtpMatch && opusPayloadTypes.has(fmtpMatch[1])) {
      patchedFmtp.add(fmtpMatch[1]);
      let params = fmtpMatch[2].trim();
      params = ensureParam(params, "usedtx", "1");
      params = ensureParam(params, "useinbandfec", "1");
      params = ensureParam(params, "maxaveragebitrate", "36000");
      params = ensureParam(params, "stereo", "0");
      out.push(`a=fmtp:${fmtpMatch[1]} ${params}`);
    } else {
      out.push(line);
    }
  }

  for (const pt of opusPayloadTypes) {
    if (!patchedFmtp.has(pt)) {
      out.push(`a=fmtp:${pt} minptime=10;useinbandfec=1;usedtx=1;maxaveragebitrate=36000;stereo=0`);
    }
  }

  return out.join("\r\n");
}

/**
 * Sets audio RTCRtpSender priority to "high" and caps Opus bitrate cleanly at ~40 kbps
 * so voice remains crystal-clear even when video hits congestion.
 */
export async function applyAudioFirstParameters(pc: RTCPeerConnection): Promise<void> {
  try {
    const audioSenders = pc.getSenders().filter((s) => s.track?.kind === "audio");
    for (const sender of audioSenders) {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      const enc = params.encodings[0] as RTCRtpEncodingParameters & {
        networkPriority?: "very-low" | "low" | "medium" | "high";
        priority?: "very-low" | "low" | "medium" | "high";
      };
      enc.maxBitrate = 40_000;
      enc.networkPriority = "high";
      enc.priority = "high";
      await sender.setParameters(params).catch(() => {});
    }
  } catch {
    // Ignore unsupported sender audio parameters
  }
}

export function computeAdaptiveVideoParameters(
  sample: VideoBitrateSample
): AdaptiveBitrateDecision {
  const qualityMode = sample.qualityMode || "auto";
  const minBitrate = sample.isScreen
    ? 450_000
    : qualityMode === "saver"
    ? 220_000
    : sample.isMobile
    ? 320_000
    : 420_000;

  // Allow up to 4.2 Mbps (1080p) only when network reports ample outgoing bitrate or user forces HD
  const canUnlock1080p =
    !sample.isScreen &&
    qualityMode !== "saver" &&
    ((typeof sample.availableOutgoingBitrate === "number" &&
      sample.availableOutgoingBitrate >= 3_800_000) ||
      qualityMode === "hd");

  const maxAllowed =
    qualityMode === "saver"
      ? 600_000
      : sample.isScreen
      ? qualityMode === "hd"
        ? 3_200_000
        : 2_500_000
      : canUnlock1080p
      ? sample.isMobile
        ? 3_600_000
        : 4_200_000
      : sample.isMobile
      ? 2_200_000
      : 2_600_000;

  const baseFps = qualityMode === "saver" ? 24 : sample.isScreen ? 24 : 30;

  let nextBitrate =
    sample.currentMaxBitrate ||
    getInitialVideoSenderProfile(sample.isMobile, sample.isScreen, qualityMode).maxBitrate;
  let nextScale = sample.currentScaleDown || 1;
  let nextFps = baseFps;

  const reason = sample.qualityLimitationReason || "none";
  const highLoss = sample.packetLossRate >= 0.04;
  const moderateLoss = sample.packetLossRate >= 0.015;
  const highRtt = sample.rttMs >= 380;

  const severeCongestion =
    sample.packetLossRate >= 0.12 ||
    sample.rttMs >= 750 ||
    (typeof sample.availableOutgoingBitrate === "number" &&
      sample.availableOutgoingBitrate > 0 &&
      sample.availableOutgoingBitrate < 160_000);

  if (qualityMode === "saver") {
    nextBitrate = Math.min(maxAllowed, Math.max(minBitrate, nextBitrate));
    nextScale = sample.isScreen ? 1 : 1.5;
    nextFps = 24;
  } else if (reason === "cpu") {
    nextBitrate = Math.max(minBitrate, Math.round(nextBitrate * 0.78));
    nextScale = sample.isScreen ? 1 : 1.5;
    nextFps = sample.isScreen ? 20 : 24;
  } else if (reason === "bandwidth" || highLoss || highRtt) {
    nextBitrate = Math.max(minBitrate, Math.round(nextBitrate * 0.75));
    if (
      typeof sample.availableOutgoingBitrate === "number" &&
      sample.availableOutgoingBitrate > 0
    ) {
      nextBitrate = Math.max(
        minBitrate,
        Math.min(nextBitrate, Math.round(sample.availableOutgoingBitrate * 0.85))
      );
    }
    nextScale = !sample.isScreen && nextBitrate < 520_000 ? 1.5 : 1;
    nextFps = !sample.isScreen && nextBitrate < 480_000 ? 24 : baseFps;
  } else if (moderateLoss) {
    nextBitrate = Math.max(minBitrate, Math.round(nextBitrate * 0.9));
  } else if (reason === "none" && sample.rttMs < 200) {
    const stepUp = Math.round(nextBitrate * 1.2);
    nextBitrate = Math.min(maxAllowed, Math.max(nextBitrate + 140_000, stepUp));
    if (
      typeof sample.availableOutgoingBitrate === "number" &&
      sample.availableOutgoingBitrate > 0
    ) {
      const cap = Math.max(minBitrate, Math.round(sample.availableOutgoingBitrate * 0.9));
      nextBitrate = Math.min(nextBitrate, cap);
    }
    nextScale = 1;
    nextFps = baseFps;
  }

  const changed =
    Math.abs(nextBitrate - sample.currentMaxBitrate) >= 60_000 ||
    Math.abs(nextScale - sample.currentScaleDown) >= 0.25;

  return {
    maxBitrate: nextBitrate,
    scaleResolutionDownBy: nextScale,
    maxFramerate: nextFps,
    changed,
    pauseVideoRecommended: severeCongestion && !sample.isScreen,
  };
}
