export type TargetTranslationLang = "sq" | "en" | "it" | "de" | "fr" | "es" | "tr";

export const TRANSLATION_LANGUAGES: Array<{ code: TargetTranslationLang; label: string }> = [
  { code: "sq", label: "Shqip" },
  { code: "en", label: "Anglisht" },
  { code: "it", label: "Italisht" },
  { code: "de", label: "Gjermanisht" },
  { code: "fr", label: "Frëngjisht" },
  { code: "es", label: "Spanjisht" },
  { code: "tr", label: "Turqisht" },
];

const SQ_TO_EN_PHRASES: Record<string, string> = {
  "pershendetje": "hello",
  "përshëndetje": "hello",
  "si je": "how are you",
  "mire": "good",
  "mirë": "good",
  "faleminderit": "thank you",
  "ju lutem": "please",
  "po": "yes",
  "jo": "no",
  "mirupafshim": "goodbye",
  "shihemi me vone": "see you later",
  "shihemi më vonë": "see you later",
  "te dua": "i love you",
  "të dua": "i love you",
  "ku je": "where are you",
  "jam ne pune": "i am at work",
  "jam në punë": "i am at work",
  "jam ne shtepi": "i am at home",
  "jam në shtëpi": "i am at home",
  "cfare po ben": "what are you doing",
  "çfarë po bën": "what are you doing",
  "me telefono": "call me",
  "më telefono": "call me",
  "ok": "ok",
};

const EN_TO_SQ_PHRASES: Record<string, string> = Object.fromEntries(
  Object.entries(SQ_TO_EN_PHRASES).map(([sq, en]) => [en, sq])
);

export function offlineTranslateFallback(text: string, targetLang: TargetTranslationLang): string {
  const normalized = text.trim().toLowerCase();
  if (!normalized) return text;
  if (targetLang === "en" && SQ_TO_EN_PHRASES[normalized]) {
    const res = SQ_TO_EN_PHRASES[normalized];
    return res.charAt(0).toUpperCase() + res.slice(1);
  }
  if (targetLang === "sq" && EN_TO_SQ_PHRASES[normalized]) {
    const res = EN_TO_SQ_PHRASES[normalized];
    return res.charAt(0).toUpperCase() + res.slice(1);
  }
  const dict = targetLang === "en" ? SQ_TO_EN_PHRASES : EN_TO_SQ_PHRASES;
  const words = text.split(/\s+/);
  let replaced = false;
  const out = words.map((w) => {
    const clean = w.toLowerCase().replace(/[.,!?]/g, "");
    const punct = w.match(/[.,!?]+$/)?.[0] || "";
    if (dict[clean]) {
      replaced = true;
      return dict[clean] + punct;
    }
    return w;
  });
  return replaced ? out.join(" ") : text;
}

export async function translateMessageText(
  text: string,
  targetLang: TargetTranslationLang,
  token: string,
  apiBase = ""
): Promise<{ translatedText: string; detectedLang?: string; engine: "cloud" | "fallback" }> {
  const clean = text.trim();
  if (!clean) return { translatedText: text, engine: "fallback" };

  try {
    const resp = await fetch(`${apiBase}/api/translate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ text: clean, targetLang }),
    });
    if (resp.ok) {
      const data = (await resp.json()) as {
        translatedText?: string;
        detectedLang?: string;
        engine?: "cloud" | "fallback";
      };
      if (data.translatedText && data.engine === "cloud") {
        return {
          translatedText: data.translatedText,
          detectedLang: data.detectedLang,
          engine: "cloud",
        };
      }
    }
  } catch {
    // Offline fallback below
  }
  return {
    translatedText: offlineTranslateFallback(clean, targetLang),
    engine: "fallback",
  };
}
