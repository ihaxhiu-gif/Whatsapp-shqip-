/**
 * Firebase Client Identity Adapter (Strictly Google Sign-In Only).
 * Primary app persistence and real-time storage run on Cloud SQL PostgreSQL;
 * Firestore is intentionally not initialized or used in this application.
 */
import { initializeApp, getApps } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, type Auth } from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";

let cachedAuth: Auth | null = null;
const googleAuthProvider = new GoogleAuthProvider();

function getClientAuth(): Auth | null {
  if (cachedAuth) return cachedAuth;
  try {
    if (!firebaseConfig?.apiKey || !firebaseConfig?.projectId) {
      return null;
    }
    const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    cachedAuth = getAuth(app);
    return cachedAuth;
  } catch {
    return null;
  }
}

export type GoogleSignInResult =
  | {
      ok: true;
      uid: string;
      email: string;
      displayName: string;
      idToken: string;
    }
  | {
      ok: false;
      reason: "unavailable" | "cancelled" | "popup_blocked" | "network" | "unknown";
      message: string;
    };

export async function signInWithGoogleForCloudIdentity(): Promise<GoogleSignInResult> {
  const auth = getClientAuth();
  if (!auth) {
    return {
      ok: false,
      reason: "unavailable",
      message:
        "Hyrja me Google nuk është e konfiguruar ose e disponueshme. Vazhdo me username dhe fjalëkalim.",
    };
  }
  try {
    const result = await signInWithPopup(auth, googleAuthProvider);
    const user = result.user;
    if (!user) {
      return {
        ok: false,
        reason: "cancelled",
        message: "Lidhja me Google u anulua. Mund të hysh normalisht me username dhe fjalëkalim.",
      };
    }
    const idToken = await user.getIdToken();
    return {
      ok: true,
      uid: user.uid,
      email: user.email || "",
      displayName: user.displayName || "",
      idToken,
    };
  } catch (err: unknown) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      return {
        ok: false,
        reason: "cancelled",
        message: "Dritarja e Google u mbyll. Mund të vazhdosh me username dhe fjalëkalim.",
      };
    }
    if (code === "auth/popup-blocked") {
      return {
        ok: false,
        reason: "popup_blocked",
        message:
          "Shfletuesi bllokoi dritaren e Google. Lejo pop-ups ose hyr direkt me username dhe fjalëkalim.",
      };
    }
    if (code === "auth/network-request-failed") {
      return {
        ok: false,
        reason: "network",
        message: "Nuk ka lidhje interneti për verifikimin Google. Provo përsëri.",
      };
    }
    return {
      ok: false,
      reason: "unknown",
      message: "Lidhja me Google nuk u krye. Vazhdo me username dhe fjalëkalim.",
    };
  }
}
