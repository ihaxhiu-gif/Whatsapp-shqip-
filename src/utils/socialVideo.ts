import type { SocialVideoMeta, SocialVideoPlatform } from "../types.ts";
import { apiUrl } from "./apiConfig.ts";

const URL_REGEX = /(https?:\/\/[^\s<>"{}|\\^`[\]]+)/i;

export function extractFirstUrl(text: string): string | null {
  const match = text.match(URL_REGEX);
  return match ? match[1].replace(/[),.!?;:]+$/, "") : null;
}

export function detectSocialVideoPlatform(rawUrl: string): SocialVideoPlatform | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (host.includes("tiktok.com")) return "tiktok";
    if (host.includes("instagram.com") || host.includes("ddinstagram.com")) return "instagram";
    if (host.includes("facebook.com") || host === "fb.watch" || host.endsWith(".fb.watch")) {
      return "facebook";
    }
    if (host.includes("youtube.com") || host === "youtu.be") return "youtube";
    if (host === "x.com" || host === "twitter.com" || host.endsWith(".twitter.com")) return "x";
    return null;
  } catch {
    return null;
  }
}

export function buildLocalSocialVideoFallback(rawUrl: string): SocialVideoMeta | null {
  const platform = detectSocialVideoPlatform(rawUrl);
  if (!platform) return null;

  let embedUrl: string | undefined;
  let title = "Video e shpërndarë";
  try {
    const parsed = new URL(rawUrl);
    if (platform === "tiktok") {
      title = "Video nga TikTok";
      const match = parsed.pathname.match(/\/video\/(\d+)/);
      if (match?.[1]) {
        embedUrl = `https://www.tiktok.com/embed/v2/${match[1]}`;
      }
    } else if (platform === "instagram") {
      title = "Reel / Video nga Instagram";
      const match = parsed.pathname.match(/\/(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/);
      if (match?.[2]) {
        embedUrl = `https://www.instagram.com/${match[1] === "reels" ? "reel" : match[1]}/${match[2]}/embed`;
      }
    } else if (platform === "facebook") {
      title = "Video / Reel nga Facebook";
      embedUrl = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
        rawUrl
      )}&show_text=false&width=360`;
    } else if (platform === "youtube") {
      title = "Video nga YouTube";
      let vid = "";
      if (parsed.hostname === "youtu.be") {
        vid = parsed.pathname.slice(1).split("/")[0] || "";
      } else if (parsed.pathname.startsWith("/shorts/")) {
        vid = parsed.pathname.split("/")[2] || "";
      } else {
        vid = parsed.searchParams.get("v") || "";
      }
      if (/^[A-Za-z0-9_-]{6,20}$/.test(vid)) {
        embedUrl = `https://www.youtube.com/embed/${vid}`;
      }
    } else if (platform === "x") {
      title = "Video nga X (Twitter)";
    }
  } catch {
    // ignore
  }

  return {
    platform,
    originalUrl: rawUrl,
    resolvedUrl: rawUrl,
    embedUrl,
    title,
  };
}

export async function resolveSocialVideoMeta(
  rawUrl: string,
  token: string
): Promise<SocialVideoMeta | null> {
  const fallback = buildLocalSocialVideoFallback(rawUrl);
  if (!fallback || !token) return fallback;
  try {
    const resp = await fetch(apiUrl("/api/social-video/resolve"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ url: rawUrl }),
    });
    if (!resp.ok) return fallback;
    const data = (await resp.json()) as { video?: SocialVideoMeta };
    return data.video || fallback;
  } catch {
    return fallback;
  }
}

export function getPlatformBadgeInfo(platform: SocialVideoPlatform): {
  label: string;
  bg: string;
  text: string;
} {
  switch (platform) {
    case "tiktok":
      return { label: "TikTok", bg: "#111827", text: "#2dd4bf" };
    case "instagram":
      return { label: "Instagram", bg: "#be185d", text: "#ffffff" };
    case "facebook":
      return { label: "Facebook", bg: "#1d4ed8", text: "#ffffff" };
    case "youtube":
      return { label: "YouTube", bg: "#dc2626", text: "#ffffff" };
    case "x":
      return { label: "X / Twitter", bg: "#0f172a", text: "#f8fafc" };
    default:
      return { label: "Video", bg: "#008069", text: "#ffffff" };
  }
}
