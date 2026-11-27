import { describe, expect, it } from "vitest";
import {
  computeAdaptiveVideoParameters,
  getInitialVideoSenderProfile,
  sortCodecsForHardwareAcceleration,
  tuneOpusAudioInSdp,
} from "../utils/webrtcStats.ts";
import {
  MAX_P2P_ACTIVE_VIDEO_SLOTS,
  resolveCallTransportMode,
  selectActiveVideoSlotUsernames,
} from "../utils/sfuAdapter.ts";

describe("Android, iOS & Desktop WebRTC Video/Audio Optimization", () => {
  it("prioritizes hardware-accelerated H.264 Constrained Baseline and VP8 on mobile, and H.264/VP9 on desktop", () => {
    const codecs = [
      { mimeType: "video/AV1" },
      { mimeType: "video/VP9" },
      { mimeType: "video/VP8" },
      { mimeType: "video/H264", sdpFmtpLine: "level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=640032" },
      { mimeType: "video/H264", sdpFmtpLine: "level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e01f" },
      { mimeType: "video/rtx" },
    ];

    const orderedMobile = sortCodecsForHardwareAcceleration(codecs, true, true);
    expect(orderedMobile.map((c) => `${c.mimeType}:${c.sdpFmtpLine || ""}`)).toEqual([
      "video/H264:level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e01f",
      "video/H264:level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=640032",
      "video/VP8:",
      "video/VP9:",
      "video/AV1:",
      "video/rtx:",
    ]);

    const orderedDesktop = sortCodecsForHardwareAcceleration(codecs, true, false);
    expect(orderedDesktop[2].mimeType).toBe("video/VP9");
  });

  it("provides smooth mobile baseline profile without initial keyframe congestion", () => {
    const mobileCam = getInitialVideoSenderProfile(true, false, "auto");
    expect(mobileCam.maxBitrate).toBe(1_350_000);
    expect(mobileCam.maxFramerate).toBe(30);
    expect(mobileCam.scaleResolutionDownBy).toBe(1);

    const desktopCam = getInitialVideoSenderProfile(false, false, "auto");
    expect(desktopCam.maxBitrate).toBe(2_200_000);

    const saverCam = getInitialVideoSenderProfile(true, false, "saver");
    expect(saverCam.maxBitrate).toBe(480_000);
    expect(saverCam.scaleResolutionDownBy).toBe(1.5);
  });

  it("tunes Opus SDP fmtp with usedtx=1, useinbandfec=1, maxaveragebitrate=36000, stereo=0", () => {
    const rawSdp = [
      "v=0",
      "m=audio 9 UDP/TLS/RTP/SAVPF 111",
      "a=rtpmap:111 opus/48000/2",
      "a=fmtp:111 minptime=10;useinbandfec=1",
    ].join("\r\n");
    const tuned = tuneOpusAudioInSdp(rawSdp);
    expect(tuned).toContain("usedtx=1");
    expect(tuned).toContain("useinbandfec=1");
    expect(tuned).toContain("maxaveragebitrate=36000");
    expect(tuned).toContain("stereo=0");
  });

  it("steps down resolution and bitrate on CPU throttling to keep smooth framerate", () => {
    const decision = computeAdaptiveVideoParameters({
      currentMaxBitrate: 1_600_000,
      currentScaleDown: 1,
      qualityLimitationReason: "cpu",
      packetLossRate: 0.005,
      rttMs: 65,
      isMobile: true,
      isScreen: false,
    });

    expect(decision.changed).toBe(true);
    expect(decision.maxBitrate).toBeLessThan(1_600_000);
    expect(decision.scaleResolutionDownBy).toBe(1.5);
    expect(decision.maxFramerate).toBe(24);
    expect(decision.pauseVideoRecommended).toBe(false);
  });

  it("steps down on packet loss / congestion and recommends pausing video below 160 kbps", () => {
    const moderate = computeAdaptiveVideoParameters({
      currentMaxBitrate: 1_800_000,
      currentScaleDown: 1,
      qualityLimitationReason: "bandwidth",
      packetLossRate: 0.06,
      rttMs: 280,
      availableOutgoingBitrate: 620_000,
      isMobile: true,
      isScreen: false,
    });

    expect(moderate.changed).toBe(true);
    expect(moderate.maxBitrate).toBeLessThanOrEqual(527_000);
    expect(moderate.pauseVideoRecommended).toBe(false);

    const severe = computeAdaptiveVideoParameters({
      currentMaxBitrate: 800_000,
      currentScaleDown: 1,
      qualityLimitationReason: "bandwidth",
      packetLossRate: 0.02,
      rttMs: 200,
      availableOutgoingBitrate: 120_000,
      isMobile: true,
      isScreen: false,
    });
    expect(severe.pauseVideoRecommended).toBe(true);
  });

  it("ramps smoothly up and unlocks 1080p bitrates when link >= 3.8 Mbps", () => {
    const decision = computeAdaptiveVideoParameters({
      currentMaxBitrate: 2_300_000,
      currentScaleDown: 1,
      qualityLimitationReason: "none",
      packetLossRate: 0,
      rttMs: 42,
      availableOutgoingBitrate: 4_500_000,
      isMobile: false,
      isScreen: false,
      qualityMode: "auto",
    });

    expect(decision.changed).toBe(true);
    expect(decision.maxBitrate).toBeGreaterThan(2_300_000);
    expect(decision.scaleResolutionDownBy).toBe(1);
    expect(decision.maxFramerate).toBe(30);
  });

  it("caps P2P group call rendered video slots at 6 active speakers and detects SFU mode", () => {
    expect(MAX_P2P_ACTIVE_VIDEO_SLOTS).toBe(6);
    const peers = Array.from({ length: 12 }, (_, idx) => ({
      username: `@u${idx + 1}`,
      hasVideo: true,
      isSpeaking: idx >= 8,
      joinedAt: 1000 + idx,
    }));
    const activeSlots = selectActiveVideoSlotUsernames(peers);
    expect(activeSlots.size).toBe(6);
    expect(activeSlots.has("@u9")).toBe(true);
    expect(activeSlots.has("@u12")).toBe(true);

    expect(resolveCallTransportMode(undefined, 10)).toEqual({ mode: "p2p", sfuUrl: null });
    expect(resolveCallTransportMode("wss://sfu.example.com", 4)).toEqual({
      mode: "p2p",
      sfuUrl: "wss://sfu.example.com",
    });
    expect(resolveCallTransportMode("wss://sfu.example.com", 8)).toEqual({
      mode: "sfu",
      sfuUrl: "wss://sfu.example.com",
    });
  });
});
