/**
 * Group Call Video Slot Capping + Optional SFU Transport Adapter.
 * In P2P mesh calls with up to 20 users, capping concurrent rendered/active video
 * streams at 6 active speakers while keeping all 20 audio channels open prevents CPU
 * overload and mobile frame drops. When SFU_URL is configured, provides a clean entry point.
 */

export const MAX_P2P_ACTIVE_VIDEO_SLOTS = 6;

export interface GroupCallVideoPeerCandidate {
  username: string;
  hasVideo: boolean;
  isSpeaking?: boolean;
  joinedAt?: number;
}

export function selectActiveVideoSlotUsernames(
  peers: GroupCallVideoPeerCandidate[],
  maxVideoSlots = MAX_P2P_ACTIVE_VIDEO_SLOTS
): Set<string> {
  const limit = Math.max(1, maxVideoSlots);
  const videoCapable = peers.filter((p) => p.hasVideo);
  if (videoCapable.length <= limit) {
    return new Set(videoCapable.map((p) => p.username));
  }

  const prioritized = [...videoCapable].sort((a, b) => {
    const speakDiff = Number(Boolean(b.isSpeaking)) - Number(Boolean(a.isSpeaking));
    if (speakDiff !== 0) return speakDiff;
    return (b.joinedAt || 0) - (a.joinedAt || 0);
  });

  return new Set(prioritized.slice(0, limit).map((p) => p.username));
}

export interface SfuTransportDescriptor {
  mode: "p2p" | "sfu";
  sfuUrl: string | null;
}

export function resolveCallTransportMode(
  sfuUrl: string | null | undefined,
  participantCount: number
): SfuTransportDescriptor {
  const cleanUrl = typeof sfuUrl === "string" && sfuUrl.trim() ? sfuUrl.trim() : null;
  if (cleanUrl && participantCount > 4) {
    return { mode: "sfu", sfuUrl: cleanUrl };
  }
  return { mode: "p2p", sfuUrl: cleanUrl };
}
