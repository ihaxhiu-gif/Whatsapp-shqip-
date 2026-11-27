import { describe, expect, it } from "vitest";
import {
  extractChatLinks,
  extractUrlsFromText,
  getDisappearLabel,
  getMessagePreview,
  matchesSmartSearch,
  normalizeChatSort,
} from "../utils/chatHelpers.ts";
import { offlineTranslateFallback } from "../utils/translate.ts";
import type { ChatMessage, ChatRoom } from "../types.ts";

function makeMsg(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: "m1",
    chatId: "c1",
    senderUsername: "@andi",
    senderName: "Andi",
    type: "text",
    time: "12:00",
    dateLabel: "Sot",
    createdAt: new Date("2026-10-10T12:00:00").getTime(),
    status: "read",
    reactions: [],
    ...overrides,
  };
}

describe("Smart Search, Previews, Disappearing Modes & Translation", () => {
  it("formats all 6 disappearing message timers cleanly", () => {
    expect(getDisappearLabel("never")).toBe("Joaktiv");
    expect(getDisappearLabel("1m")).toBe("1 minutë");
    expect(getDisappearLabel("1h")).toBe("1 orë");
    expect(getDisappearLabel("12h")).toBe("12 orë");
    expect(getDisappearLabel("24h")).toBe("24 orë");
    expect(getDisappearLabel("7d")).toBe("7 ditë");
  });

  it("generates accurate previews for polls, locations, transcripts, view-once, and edits", () => {
    expect(
      getMessagePreview(
        makeMsg({
          type: "poll",
          pollData: { id: "p1", question: "Ku takohemi?", options: [] },
        })
      )
    ).toBe("📊 Sondazh: Ku takohemi?");

    expect(
      getMessagePreview(
        makeMsg({
          type: "location",
          decrypted: { location: { lat: 41.3275, lng: 19.8187, label: "Sheshi Skënderbej" } },
        })
      )
    ).toBe("📍 Sheshi Skënderbej");

    expect(
      getMessagePreview(
        makeMsg({
          type: "voice",
          decrypted: { duration: "0:08", transcript: "Po nisem tani" },
        })
      )
    ).toBe('🎤 "Po nisem tani"');

    expect(
      getMessagePreview(
        makeMsg({
          type: "photo",
          viewOnce: true,
        })
      )
    ).toBe("① Foto (Shiko një herë)");

    expect(
      getMessagePreview(
        makeMsg({
          decrypted: { text: "Teksti i vjetër", editedText: "Teksti i edituar" },
        })
      )
    ).toBe("Teksti i edituar");
  });

  it("filters messages by keyword, sender, and date range using matchesSmartSearch", () => {
    const msg = makeMsg({
      senderUsername: "@elena",
      senderName: "Elena",
      createdAt: new Date("2026-10-15T14:30:00").getTime(),
      decrypted: { text: "Raporti i projektit është gati" },
    });

    expect(matchesSmartSearch(msg, { query: "raporti" })).toBe(true);
    expect(matchesSmartSearch(msg, { query: "raporti", senderUsername: "@elena" })).toBe(true);
    expect(matchesSmartSearch(msg, { query: "raporti", senderUsername: "@andi" })).toBe(false);
    expect(
      matchesSmartSearch(msg, {
        query: "projektit",
        dateFrom: "2026-10-01",
        dateTo: "2026-10-20",
      })
    ).toBe(true);
    expect(
      matchesSmartSearch(msg, {
        query: "projektit",
        dateFrom: "2026-10-16",
      })
    ).toBe(false);
  });

  it("sorts chats descending by lastActivityAt", () => {
    const a = { id: "a", lastActivityAt: 100 } as ChatRoom;
    const b = { id: "b", lastActivityAt: 500 } as ChatRoom;
    const c = { id: "c", lastActivityAt: 250 } as ChatRoom;
    expect(normalizeChatSort([a, b, c]).map((x) => x.id)).toEqual(["b", "c", "a"]);
  });

  it("provides deterministic offline SQ <-> EN phrase translations", () => {
    expect(offlineTranslateFallback("Faleminderit", "en")).toBe("Thank you");
    expect(offlineTranslateFallback("Where are you", "sq")).toBe("Ku je");
  });

  it("extracts and sanitizes shared HTTP/HTTPS links while skipping viewOnce and deleted messages", () => {
    expect(
      extractUrlsFromText(
        "Shiko https://example.com/docs?tab=1 dhe http://www.test.org/info, por jo javascript:alert(1)"
      )
    ).toEqual(["https://example.com/docs?tab=1", "http://www.test.org/info"]);

    const links = extractChatLinks(
      [
        makeMsg({
          id: "l1",
          decrypted: { text: "Dokumentacioni: https://docs.example.com/guide" },
        }),
        makeMsg({
          id: "l2",
          viewOnce: true,
          decrypted: { text: "https://secret-view-once.example.com" },
        }),
        makeMsg({
          id: "l3",
          deletedForEveryone: true,
          decrypted: { text: "https://deleted.example.com" },
        }),
        makeMsg({
          id: "l4",
          isInternalDevNote: true,
          decrypted: { text: "https://internal-dev.example.com" },
        }),
        makeMsg({
          id: "l5",
          decrypted: { text: "Dublikim: https://docs.example.com/guide" },
        }),
      ],
      "@andi",
      false
    );

    expect(links.map((x) => x.url)).toEqual([
      "https://docs.example.com/guide",
      "https://docs.example.com/guide",
    ]);
    expect(links[0].host).toBe("docs.example.com");
  });
});
