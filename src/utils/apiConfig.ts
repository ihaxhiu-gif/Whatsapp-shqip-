import { Capacitor } from "@capacitor/core";

export const DEFAULT_NATIVE_API_ORIGIN =
  "https://ais-pre-ktt6avz7xnqqh2xu33kcba-84403499208.europe-west2.run.app";

export function isNativeShell(): boolean {
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {
    // ignore
  }
  if (typeof window === "undefined") return false;
  return window.location.protocol === "capacitor:";
}

export function getApiOrigin(): string {
  if (!isNativeShell()) {
    return "";
  }

  return DEFAULT_NATIVE_API_ORIGIN;
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const origin = getApiOrigin();
  return origin ? `${origin}${normalizedPath}` : normalizedPath;
}

export function wsUrl(path = "/ws"): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const origin = getApiOrigin();
  if (origin) {
    try {
      const parsed = new URL(origin);
      const wsProto = parsed.protocol === "http:" ? "ws:" : "wss:";
      return `${wsProto}//${parsed.host}${normalizedPath}`;
    } catch {
      // fall through
    }
  }
  const proto =
    typeof window !== "undefined" && window.location.protocol === "https:" ? "wss:" : "ws:";
  const host = typeof window !== "undefined" ? window.location.host : "localhost:3000";
  return `${proto}//${host}${normalizedPath}`;
}
