// Platform Biometric Authentication (Face ID / Touch ID on Apple, Fingerprint on Android, Windows Hello)
// via standard WebAuthn Platform Authenticator with structured Albanian errors and instant PIN fallback.

export type BiometricErrorReason =
  | "unsupported"
  | "cancelled"
  | "not_allowed"
  | "security_error"
  | "invalid_state"
  | "unknown";

export type BiometricRegisterResult =
  | { ok: true; credentialId: string }
  | { ok: false; reason: BiometricErrorReason; message: string };

export type BiometricVerifyResult =
  | { ok: true }
  | { ok: false; reason: BiometricErrorReason; message: string };

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(b64u: string): Uint8Array {
  const b64 = b64u.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64u.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function classifyBiometricException(err: unknown, mode: "register" | "verify"): {
  reason: BiometricErrorReason;
  message: string;
} {
  const name =
    typeof err === "object" && err !== null && "name" in err
      ? String((err as { name?: unknown }).name)
      : "";

  if (name === "NotAllowedError" || name === "AbortError") {
    return {
      reason: "cancelled",
      message:
        mode === "verify"
          ? "Verifikimi me Face ID / Gjurmë Gishti u anulua ose skadoi. Shkruaj PIN-in më poshtë për të hyrë."
          : "Aktivizimi i Face ID / Gjurmës së Gishtit u anulua. Mund të përdorësh PIN-in pa problem.",
    };
  }
  if (name === "NotSupportedError") {
    return {
      reason: "unsupported",
      message:
        "Kjo pajisje ose shfletues nuk mbështet Face ID / Gjurmë Gishti. Përdor PIN-in 4-8 shifror.",
    };
  }
  if (name === "SecurityError") {
    return {
      reason: "security_error",
      message:
        "Biometria kërkon lidhje të sigurt HTTPS ose dritare të drejtpërdrejtë. Përdor PIN-in për të hyrë.",
    };
  }
  if (name === "InvalidStateError") {
    return {
      reason: "invalid_state",
      message:
        "Kredenciali biometrik nuk përputhet në këtë pajisje. Hyr me PIN dhe lidh biometrinë përsëri.",
    };
  }
  return {
    reason: "unknown",
    message:
      mode === "verify"
        ? "Biometria nuk u verifikua dot në këtë shfletues. Shkruaj PIN-in më poshtë."
        : "Biometria nuk u aktivizua dot në këtë pajisje. PIN-i mbetet aktiv dhe i sigurt.",
  };
}

export async function isPlatformBiometricsSupported(): Promise<boolean> {
  if (
    typeof window === "undefined" ||
    !window.isSecureContext ||
    !window.PublicKeyCredential ||
    typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== "function"
  ) {
    return false;
  }
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerDeviceBiometricDetailed(
  username: string,
  displayName: string
): Promise<BiometricRegisterResult> {
  if (!(await isPlatformBiometricsSupported()) || !navigator.credentials?.create) {
    return {
      ok: false,
      reason: "unsupported",
      message:
        "Face ID / Gjurma e Gishtit nuk mbështetet në këtë shfletues ose pajisje. PIN-i funksionon normalisht.",
    };
  }
  try {
    const challenge = window.crypto.getRandomValues(new Uint8Array(32));
    const userId = new TextEncoder().encode(username);
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: "WhatsApp Shqip E2EE",
          id: window.location.hostname,
        },
        user: {
          id: userId,
          name: username,
          displayName: displayName || username,
        },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 }, // ES256
          { type: "public-key", alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "preferred",
        },
        timeout: 45000,
      },
    })) as PublicKeyCredential | null;

    if (!cred?.rawId) {
      return {
        ok: false,
        reason: "cancelled",
        message: "Nuk u zgjodh asnjë biometri. Mund të përdorësh PIN-in.",
      };
    }
    return { ok: true, credentialId: bytesToBase64Url(new Uint8Array(cred.rawId)) };
  } catch (err) {
    const classified = classifyBiometricException(err, "register");
    return { ok: false, reason: classified.reason, message: classified.message };
  }
}

export async function verifyDeviceBiometricDetailed(
  credentialId: string
): Promise<BiometricVerifyResult> {
  if (!credentialId || !navigator.credentials?.get || !(await isPlatformBiometricsSupported())) {
    return {
      ok: false,
      reason: "unsupported",
      message:
        "Biometria nuk është e disponueshme në këtë shfletues. Shkruaj PIN-in më poshtë.",
    };
  }
  try {
    const challenge = window.crypto.getRandomValues(new Uint8Array(32));
    const rawId = base64UrlToBytes(credentialId);
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: window.location.hostname,
        allowCredentials: [
          {
            type: "public-key",
            id: rawId.buffer.slice(rawId.byteOffset, rawId.byteOffset + rawId.byteLength) as ArrayBuffer,
            transports: ["internal"],
          },
        ],
        userVerification: "required",
        timeout: 45000,
      },
    });
    if (!assertion) {
      return {
        ok: false,
        reason: "cancelled",
        message: "Verifikimi biometrik u anulua. Shkruaj PIN-in më poshtë.",
      };
    }
    return { ok: true };
  } catch (err) {
    const classified = classifyBiometricException(err, "verify");
    return { ok: false, reason: classified.reason, message: classified.message };
  }
}

export async function registerDeviceBiometric(
  username: string,
  displayName: string
): Promise<string | null> {
  const res = await registerDeviceBiometricDetailed(username, displayName);
  return res.ok ? res.credentialId : null;
}

export async function verifyDeviceBiometric(credentialId: string): Promise<boolean> {
  const res = await verifyDeviceBiometricDetailed(credentialId);
  return res.ok;
}
