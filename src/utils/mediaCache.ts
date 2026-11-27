import { decryptBinaryMedia } from "../crypto/e2ee.ts";
import { apiUrl } from "./apiConfig.ts";

// Global in-memory cache of decrypted ObjectURLs keyed by mediaId (0ms hit on re-render)
export const decryptedMediaCache = new Map<string, string>();
const inFlightMediaFetches = new Map<string, Promise<string>>();

export function getCachedDecryptedMediaUrl(mediaId?: string | null): string | null {
  if (!mediaId) return null;
  return decryptedMediaCache.get(mediaId) || null;
}

export function evictDecryptedMediaUrl(mediaId?: string | null): void {
  if (!mediaId) return;
  const cached = decryptedMediaCache.get(mediaId);
  decryptedMediaCache.delete(mediaId);
  if (cached && cached.startsWith("blob:")) {
    try {
      URL.revokeObjectURL(cached);
    } catch {
      // ignore
    }
  }
}

export async function resolveDecryptedMediaUrl(
  mediaId: string,
  fileKeyB64: string,
  fileIvB64: string,
  mimeType: string,
  token: string,
  chatId?: string,
  messageId?: string,
  skipCache = false
): Promise<string> {
  if (!skipCache) {
    const cached = decryptedMediaCache.get(mediaId);
    if (cached) return cached;

    const existingPromise = inFlightMediaFetches.get(mediaId);
    if (existingPromise) return existingPromise;
  }

  const query =
    chatId && messageId
      ? `?chatId=${encodeURIComponent(chatId)}&messageId=${encodeURIComponent(messageId)}`
      : "";

  const task = (async () => {
    const resp = await fetch(apiUrl(`/api/media/${encodeURIComponent(mediaId)}${query}`), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: skipCache ? "no-store" : "default",
    });
    if (resp.status === 410) throw new Error("VIEW_ONCE_EXPIRED");
    if (!resp.ok) throw new Error("Media fetch failed");
    const cipherBuf = await resp.arrayBuffer();
    const objUrl = await decryptBinaryMedia(cipherBuf, fileKeyB64, fileIvB64, mimeType);
    if (!skipCache) {
      decryptedMediaCache.set(mediaId, objUrl);
    }
    return objUrl;
  })();

  if (!skipCache) {
    inFlightMediaFetches.set(mediaId, task);
  }
  try {
    return await task;
  } finally {
    if (!skipCache) {
      inFlightMediaFetches.delete(mediaId);
    }
  }
}
