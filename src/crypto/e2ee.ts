import type { EncryptedEnvelope, MessagePayloadPlain } from "../types.ts";

const KEYPAIR_STORAGE_PREFIX = "wa_e2ee_keypair_v1_";

export interface StoredKeyPair {
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function getOrCreateIdentityKeyPair(
  username: string,
  deviceId: string,
  overrideKeyPair?: StoredKeyPair
): Promise<StoredKeyPair> {
  const storageKey = `${KEYPAIR_STORAGE_PREFIX}${username}_${deviceId}`;

  if (overrideKeyPair) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(overrideKeyPair));
    } catch {
      // ignore storage limits
    }
    return overrideKeyPair;
  }

  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredKeyPair;
      if (parsed?.publicKeyJwk && parsed?.privateKeyJwk) {
        return parsed;
      }
    }
  } catch {
    // regenerate if corrupted
  }

  const keyPair = await window.crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveKey", "deriveBits"]
  );

  const publicKeyJwk = await window.crypto.subtle.exportKey("jwk", keyPair.publicKey);
  const privateKeyJwk = await window.crypto.subtle.exportKey("jwk", keyPair.privateKey);
  const result: StoredKeyPair = { publicKeyJwk, privateKeyJwk };

  try {
    localStorage.setItem(storageKey, JSON.stringify(result));
  } catch {
    // ignore storage limits
  }

  return result;
}

async function deriveSharedAesKey(
  myPrivateKeyJwk: JsonWebKey,
  peerPublicKeyJwk: JsonWebKey
): Promise<CryptoKey> {
  const privKey = await window.crypto.subtle.importKey(
    "jwk",
    myPrivateKeyJwk,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveKey"]
  );

  const pubKey = await window.crypto.subtle.importKey(
    "jwk",
    peerPublicKeyJwk,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );

  return window.crypto.subtle.deriveKey(
    { name: "ECDH", public: pubKey },
    privKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptPayloadWithKey(
  senderPrivateJwk: JsonWebKey,
  senderPublicJwk: JsonWebKey,
  recipientPublicJwk: JsonWebKey,
  payload: MessagePayloadPlain
): Promise<EncryptedEnvelope> {
  const aesKey = await deriveSharedAesKey(senderPrivateJwk, recipientPublicJwk);
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(payload));

  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    encoded
  );

  return {
    algo: "ECDH-P256-AES-256-GCM",
    ivB64: bytesToBase64(iv),
    cipherTextB64: bytesToBase64(new Uint8Array(cipherBuffer)),
    senderPubJwk: senderPublicJwk,
  };
}

export async function decryptEnvelopeWithKey(
  envelope: EncryptedEnvelope,
  myPrivateJwk: JsonWebKey,
  peerPublicJwk?: JsonWebKey
): Promise<MessagePayloadPlain | null> {
  try {
    const pubToUse = peerPublicJwk || envelope.senderPubJwk;
    const aesKey = await deriveSharedAesKey(myPrivateJwk, pubToUse);
    const iv = base64ToBytes(envelope.ivB64);
    const cipherBytes = base64ToBytes(envelope.cipherTextB64);

    const plainBuffer = await window.crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: iv.buffer.slice(iv.byteOffset, iv.byteOffset + iv.byteLength) as ArrayBuffer,
      },
      aesKey,
      cipherBytes.buffer.slice(
        cipherBytes.byteOffset,
        cipherBytes.byteOffset + cipherBytes.byteLength
      ) as ArrayBuffer
    );

    const json = new TextDecoder().decode(plainBuffer);
    return JSON.parse(json) as MessagePayloadPlain;
  } catch {
    return null;
  }
}

/**
 * Generates a classic WhatsApp-style 60-digit Safety Number (12 groups of 5 digits)
 * from the SHA-256 digest of two sorted ECDH public keys.
 */
export async function computeSafetyNumber(
  pubKeyA?: JsonWebKey | null,
  pubKeyB?: JsonWebKey | null
): Promise<string> {
  if (!pubKeyA || !pubKeyB) {
    return "00000 00000 00000 00000 00000 00000\n00000 00000 00000 00000 00000 00000";
  }
  const canonicalA = `${pubKeyA.x || ""}:${pubKeyA.y || ""}`;
  const canonicalB = `${pubKeyB.x || ""}:${pubKeyB.y || ""}`;
  const sorted = [canonicalA, canonicalB].sort().join("|");
  const digest = await window.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(sorted)
  );
  const bytes = new Uint8Array(digest);
  const groups: string[] = [];
  for (let i = 0; i < 12; i++) {
    const a = bytes[(i * 2) % bytes.length];
    const b = bytes[(i * 2 + 1) % bytes.length];
    const c = bytes[(i * 3) % bytes.length];
    const num = ((a << 16) | (b << 8) | c) % 100000;
    groups.push(String(num).padStart(5, "0"));
  }
  return `${groups.slice(0, 6).join(" ")}\n${groups.slice(6, 12).join(" ")}`;
}

/**
 * Generates a compact verification fingerprint (e.g., "A4F9 · 82C1 · D03B")
 * for quick visual E2EE verification directly inside the chat header.
 */
export async function computeShortVerificationCode(
  pubKeyA?: JsonWebKey | null,
  pubKeyB?: JsonWebKey | null,
  contextId?: string
): Promise<{ code: string; shortHex: string }> {
  if (!pubKeyA) {
    return { code: "0000 · 0000 · 0000", shortHex: "E2EE" };
  }
  const canonicalA = `${pubKeyA.x || ""}:${pubKeyA.y || ""}`;
  const canonicalB = pubKeyB ? `${pubKeyB.x || ""}:${pubKeyB.y || ""}` : contextId || "GROUP";
  const sorted = [canonicalA, canonicalB].sort().join("|");
  const digest = await window.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(sorted)
  );
  const hex = Array.from(new Uint8Array(digest))
    .slice(0, 6)
    .map((b) => b.toString(16).toUpperCase().padStart(2, "0"))
    .join("");
  return {
    code: `${hex.slice(0, 4)} · ${hex.slice(4, 8)} · ${hex.slice(8, 12)}`,
    shortHex: hex.slice(0, 8),
  };
}

export async function encryptBinaryMedia(buffer: ArrayBuffer): Promise<{
  cipherBuffer: ArrayBuffer;
  fileKeyB64: string;
  fileIvB64: string;
}> {
  const aesKey = await window.crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
  const rawKey = new Uint8Array(await window.crypto.subtle.exportKey("raw", aesKey));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    buffer
  );
  return {
    cipherBuffer,
    fileKeyB64: bytesToBase64(rawKey),
    fileIvB64: bytesToBase64(iv),
  };
}

export async function decryptBinaryMedia(
  cipherBuffer: ArrayBuffer,
  fileKeyB64: string,
  fileIvB64: string,
  mimeType: string
): Promise<string> {
  const rawKey = base64ToBytes(fileKeyB64);
  const iv = base64ToBytes(fileIvB64);
  const aesKey = await window.crypto.subtle.importKey(
    "raw",
    rawKey.buffer.slice(rawKey.byteOffset, rawKey.byteOffset + rawKey.byteLength) as ArrayBuffer,
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  );
  const plainBuffer = await window.crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: iv.buffer.slice(iv.byteOffset, iv.byteOffset + iv.byteLength) as ArrayBuffer,
    },
    aesKey,
    cipherBuffer
  );
  const blob = new Blob([plainBuffer], { type: mimeType || "application/octet-stream" });
  return URL.createObjectURL(blob);
}

const BACKUP_PBKDF2_ITERATIONS = 600_000;
const LEGACY_BACKUP_PBKDF2_ITERATIONS = 100_000;

async function deriveBackupAesKey(
  username: string,
  secret: string,
  salt: Uint8Array,
  iterations = BACKUP_PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const keyMaterial = await window.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`${username.toLowerCase()}::${secret}`),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );
  return window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength) as ArrayBuffer,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptKeyPairBackup(
  username: string,
  secret: string,
  keyPair: StoredKeyPair
): Promise<string> {
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const aesKey = await deriveBackupAesKey(username, secret, salt, BACKUP_PBKDF2_ITERATIONS);
  const plain = new TextEncoder().encode(JSON.stringify(keyPair));
  const cipher = await window.crypto.subtle.encrypt({ name: "AES-GCM", iv }, aesKey, plain);
  return JSON.stringify({
    v: 2,
    iter: BACKUP_PBKDF2_ITERATIONS,
    s: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipher)),
  });
}

export async function decryptKeyPairBackup(
  username: string,
  secret: string,
  backupJson: string
): Promise<StoredKeyPair | null> {
  try {
    const parsed = JSON.parse(backupJson) as {
      v?: number;
      iter?: number;
      s?: string;
      iv?: string;
      ct?: string;
    };
    if (!parsed?.s || !parsed?.iv || !parsed?.ct) return null;
    const salt = base64ToBytes(parsed.s);
    const iv = base64ToBytes(parsed.iv);
    const ct = base64ToBytes(parsed.ct);
    const primaryIterations =
      typeof parsed.iter === "number" && parsed.iter >= 100_000 && parsed.iter <= 2_000_000
        ? parsed.iter
        : parsed.v && parsed.v >= 2
        ? BACKUP_PBKDF2_ITERATIONS
        : LEGACY_BACKUP_PBKDF2_ITERATIONS;

    const tryDecryptWith = async (iterations: number): Promise<StoredKeyPair | null> => {
      const aesKey = await deriveBackupAesKey(username, secret, salt, iterations);
      const plain = await window.crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: iv.buffer.slice(iv.byteOffset, iv.byteOffset + iv.byteLength) as ArrayBuffer,
        },
        aesKey,
        ct.buffer.slice(ct.byteOffset, ct.byteOffset + ct.byteLength) as ArrayBuffer
      );
      const kp = JSON.parse(new TextDecoder().decode(plain)) as StoredKeyPair;
      return kp?.publicKeyJwk && kp?.privateKeyJwk ? kp : null;
    };

    try {
      const result = await tryDecryptWith(primaryIterations);
      if (result) return result;
    } catch {
      if (primaryIterations !== LEGACY_BACKUP_PBKDF2_ITERATIONS) {
        return await tryDecryptWith(LEGACY_BACKUP_PBKDF2_ITERATIONS);
      }
    }
    return null;
  } catch {
    return null;
  }
}


