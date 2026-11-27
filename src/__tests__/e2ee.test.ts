import { beforeAll, describe, expect, it } from "vitest";
import { webcrypto } from "node:crypto";
import {
  computeSafetyNumber,
  computeShortVerificationCode,
  decryptBinaryMedia,
  decryptEnvelopeWithKey,
  decryptKeyPairBackup,
  encryptBinaryMedia,
  encryptKeyPairBackup,
  encryptPayloadWithKey,
  getOrCreateIdentityKeyPair,
} from "../crypto/e2ee.ts";

beforeAll(() => {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };

  Object.defineProperty(globalThis, "localStorage", {
    value: mockLocalStorage,
    configurable: true,
  });

  if (typeof globalThis.window === "undefined") {
    Object.defineProperty(globalThis, "window", {
      value: {
        crypto: webcrypto,
        isSecureContext: true,
        localStorage: mockLocalStorage,
      },
      configurable: true,
    });
  } else if (!globalThis.window.crypto?.subtle) {
    Object.defineProperty(globalThis.window, "crypto", {
      value: webcrypto,
      configurable: true,
    });
  }

  if (!URL.createObjectURL) {
    URL.createObjectURL = () => "blob:mock-media-url";
  }
});

describe("E2EE Cryptography (ECDH P-256 + AES-256-GCM)", () => {
  it("encrypts and decrypts payloads between two users and rejects wrong keys", async () => {
    const alice = await getOrCreateIdentityKeyPair("@alice", "DEV-A");
    const bob = await getOrCreateIdentityKeyPair("@bob", "DEV-B");
    const eve = await getOrCreateIdentityKeyPair("@eve", "DEV-E");

    const envelope = await encryptPayloadWithKey(
      alice.privateKeyJwk,
      alice.publicKeyJwk,
      bob.publicKeyJwk,
      { text: "Përshëndetje Bob! Ky është mesazh sekret." }
    );

    expect(envelope.algo).toBe("ECDH-P256-AES-256-GCM");
    expect(envelope.cipherTextB64.length).toBeGreaterThan(10);

    const decryptedForBob = await decryptEnvelopeWithKey(
      envelope,
      bob.privateKeyJwk,
      alice.publicKeyJwk
    );
    expect(decryptedForBob?.text).toBe("Përshëndetje Bob! Ky është mesazh sekret.");

    const decryptedForEve = await decryptEnvelopeWithKey(
      envelope,
      eve.privateKeyJwk,
      alice.publicKeyJwk
    );
    expect(decryptedForEve).toBeNull();
  });

  it("computes symmetric 60-digit safety numbers and short fingerprints", async () => {
    const alice = await getOrCreateIdentityKeyPair("@alice_safety", "DEV-1");
    const bob = await getOrCreateIdentityKeyPair("@bob_safety", "DEV-2");

    const safetyAB = await computeSafetyNumber(alice.publicKeyJwk, bob.publicKeyJwk);
    const safetyBA = await computeSafetyNumber(bob.publicKeyJwk, alice.publicKeyJwk);
    expect(safetyAB).toBe(safetyBA);
    expect(safetyAB.replace(/\s+/g, "")).toHaveLength(60);

    const codeAB = await computeShortVerificationCode(alice.publicKeyJwk, bob.publicKeyJwk);
    const codeBA = await computeShortVerificationCode(bob.publicKeyJwk, alice.publicKeyJwk);
    expect(codeAB.code).toBe(codeBA.code);
    expect(codeAB.shortHex).toHaveLength(8);
  });

  it("encrypts binary media buffers and decrypts back with matching key/iv", async () => {
    const raw = new Uint8Array([10, 20, 30, 40, 50, 99]).buffer;
    const { cipherBuffer, fileKeyB64, fileIvB64 } = await encryptBinaryMedia(raw);
    expect(cipherBuffer.byteLength).toBeGreaterThan(raw.byteLength);

    const objectUrl = await decryptBinaryMedia(
      cipherBuffer,
      fileKeyB64,
      fileIvB64,
      "image/png"
    );
    expect(objectUrl).toMatch(/^blob:/);
  });

  it("creates and restores PBKDF2-protected keypair backups", async () => {
    const alice = await getOrCreateIdentityKeyPair("@alice_bak", "DEV-BAK");
    const backup = await encryptKeyPairBackup("@alice_bak", "PinSekret123", alice);
    const parsed = JSON.parse(backup) as { v: number; iter: number };
    expect(parsed.v).toBe(2);
    expect(parsed.iter).toBe(600_000);

    const restored = await decryptKeyPairBackup("@alice_bak", "PinSekret123", backup);
    expect(restored?.publicKeyJwk).toEqual(alice.publicKeyJwk);
    expect(restored?.privateKeyJwk).toEqual(alice.privateKeyJwk);

    const wrongPin = await decryptKeyPairBackup("@alice_bak", "Gabim999", backup);
    expect(wrongPin).toBeNull();
  });
});
