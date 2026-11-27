/**
 * Firebase Admin Adapter (Auth ID Token Verification + FCM/APNs Native Push).
 * Cloud SQL PostgreSQL handles all database persistence.
 */
import { initializeApp, getApps, cert, type ServiceAccount } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import firebaseConfig from "../../firebase-applet-config.json" with { type: "json" };

let messagingCredentialConfigured = false;

function tryParseServiceAccountJson(candidate: string): ServiceAccount | null {
  let text = candidate.trim();
  if (!text) return null;
  if (
    (text.startsWith("'") && text.endsWith("'")) ||
    (text.startsWith('"') && text.endsWith('"'))
  ) {
    try {
      const unwrapped = JSON.parse(text);
      if (typeof unwrapped === "string") {
        text = unwrapped.trim();
      } else if (unwrapped && typeof unwrapped === "object") {
        const obj = unwrapped as ServiceAccount & { private_key?: string };
        return obj.private_key ? obj : null;
      }
    } catch {
      text = text.slice(1, -1).trim();
    }
  }
  if (!text.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(text) as ServiceAccount & { private_key?: string };
    if (parsed && typeof parsed === "object" && typeof parsed.private_key === "string") {
      return parsed;
    }
  } catch {
    // ignore invalid JSON syntax
  }
  return null;
}

function parseServiceAccountFromEnv(): ServiceAccount | null {
  const raw = String(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (!raw) return null;

  const direct = tryParseServiceAccountJson(raw);
  if (direct) return direct;

  const compact = raw.replace(/\s+/g, "");
  if (/^[A-Za-z0-9+/=_-]+$/.test(compact) && compact.length >= 16) {
    try {
      const normalized = compact.replace(/-/g, "+").replace(/_/g, "/");
      const decoded = Buffer.from(normalized, "base64").toString("utf8");
      const fromBase64 = tryParseServiceAccountJson(decoded);
      if (fromBase64) return fromBase64;
    } catch {
      // ignore invalid base64
    }
  }

  return null;
}

if (!getApps().length) {
  const serviceAccount = parseServiceAccountFromEnv();
  if (serviceAccount) {
    initializeApp({
      credential: cert(serviceAccount),
      projectId:
        (serviceAccount as { project_id?: string }).project_id || firebaseConfig.projectId,
    });
    messagingCredentialConfigured = true;
  } else {
    initializeApp({
      projectId: firebaseConfig.projectId,
    });
  }
} else {
  messagingCredentialConfigured = Boolean(parseServiceAccountFromEnv());
}

export function isFirebaseMessagingConfigured(): boolean {
  return messagingCredentialConfigured;
}

export const adminAuth = getAuth();
