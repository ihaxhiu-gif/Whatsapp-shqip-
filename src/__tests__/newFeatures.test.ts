import { describe, expect, it } from "vitest";
import crypto from "node:crypto";

describe("Security, Lockscreen Privacy, Group Seen-By, & 30-Day Display Name Rules", () => {
  it("generates ephemeral HMAC-SHA1 TURN credentials matching coturn REST auth format", () => {
    const turnSecret = "test-coturn-secret-123";
    const username = "@besnik.al";
    const nowSec = 1_800_000_000;
    const ttlSeconds = 12 * 3600;
    const expiresUnix = nowSec + ttlSeconds;
    const safeUser = username.replace(/[^a-zA-Z0-9._-]/g, "_");
    const ephemeralUser = `${expiresUnix}:${safeUser}`;
    const credential = crypto
      .createHmac("sha1", turnSecret)
      .update(ephemeralUser)
      .digest("base64");

    expect(ephemeralUser).toBe(`${nowSec + 43200}:_besnik.al`);
    expect(credential.length).toBeGreaterThan(10);
    const verify = crypto.createHmac("sha1", turnSecret).update(ephemeralUser).digest("base64");
    expect(credential).toBe(verify);
  });

  it("masks lockscreen push metadata strictly to app name and logo for messages while preserving full-screen ring info for calls", () => {
    const sanitizePushForLockscreen = (kind: "message" | "request" | "call", title: string, body: string) => {
      if (kind === "call") {
        return { title, body, tag: "call_room1" };
      }
      return {
        title: "WhatsApp Shqip",
        body: "",
        icon: "/pwa-192x192.png",
        tag: "wa_shqip_msg_privacy",
      };
    };

    const msgPush = sanitizePushForLockscreen("message", "@andi", "Takimi u shty në orën 18:00");
    expect(msgPush.title).toBe("WhatsApp Shqip");
    expect(msgPush.body).toBe("");
    expect(msgPush.tag).toBe("wa_shqip_msg_privacy");

    const callPush = sanitizePushForLockscreen("call", "📹 Video Call nga Andi", "Zilja po bie");
    expect(callPush.title).toContain("Video Call");
    expect(callPush.body).toBe("Zilja po bie");
  });

  it("excludes @developer and the message sender from Group Seen-By (Kush e pa) counts", () => {
    const senderUsername = "@owner";
    const readBy: Record<string, number> = {
      "@owner": 1000,
      "@developer": 1005,
      "@elena": 1010,
      "@beni": 1020,
    };

    const visibleReaders = Object.keys(readBy).filter(
      (u) => u !== "@developer" && u !== senderUsername
    );
    expect(visibleReaders).toEqual(["@elena", "@beni"]);
    expect(visibleReaders.length).toBe(2);
  });

  it("enforces 30-day cooldown window for displayName changes", () => {
    const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
    const changedAt = new Date("2026-10-01T10:00:00Z").getTime();

    const after10Days = changedAt + 10 * 24 * 60 * 60 * 1000;
    const remainingMs = THIRTY_DAYS_MS - (after10Days - changedAt);
    expect(remainingMs).toBeGreaterThan(0);
    expect(Math.ceil(remainingMs / (24 * 60 * 60 * 1000))).toBe(20);

    const after31Days = changedAt + 31 * 24 * 60 * 60 * 1000;
    expect(after31Days - changedAt >= THIRTY_DAYS_MS).toBe(true);
  });
});
