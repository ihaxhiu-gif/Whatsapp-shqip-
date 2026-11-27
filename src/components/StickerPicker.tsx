import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { Download, Film, Plus, Search, Smile, Sticker, Upload, X } from "lucide-react";
import type { StickerItem, StickerPack } from "../types.ts";

export const BUILTIN_STICKER_PACKS: StickerPack[] = [
  {
    id: "builtin_shqip_vibes",
    name: "Shqip & Shpejt",
    authorUsername: "@system",
    isPublic: true,
    createdAt: 1,
    stickers: [
      { id: "shq_1", label: "Super!", emoji: "🔥" },
      { id: "shq_2", label: "Përshëndetje!", emoji: "👋" },
      { id: "shq_3", label: "Flm!", emoji: "🙏" },
      { id: "shq_4", label: "Hahaha", emoji: "😂" },
      { id: "shq_5", label: "Zemër", emoji: "❤️" },
      { id: "shq_6", label: "Bravo!", emoji: "👏" },
      { id: "shq_7", label: "Top!", emoji: "💯" },
      { id: "shq_8", label: "OK!", emoji: "👌" },
      { id: "shq_9", label: "Festë", emoji: "🥳" },
      { id: "shq_10", label: "Yll", emoji: "🤩" },
      { id: "shq_11", label: "Kafe?", emoji: "☕" },
      { id: "shq_12", label: "Shqiponja", emoji: "🦅" },
    ],
  },
  {
    id: "builtin_reactions",
    name: "Reaksione 3D",
    authorUsername: "@system",
    isPublic: true,
    createdAt: 2,
    stickers: [
      { id: "r_1", label: "Mendim", emoji: "🤔" },
      { id: "r_2", label: "Habitur", emoji: "😮" },
      { id: "r_3", label: "Cool", emoji: "😎" },
      { id: "r_4", label: "Raketë", emoji: "🚀" },
      { id: "r_5", label: "Dashuri", emoji: "🥰" },
      { id: "r_6", label: "Lot gëzimi", emoji: "🥹" },
      { id: "r_7", label: "Fjetur", emoji: "😴" },
      { id: "r_8", label: "Konfeti", emoji: "🎉" },
    ],
  },
];

const EMOJI_GRID = [
  "😀", "😂", "🥰", "😎", "🤩", "😭", "😡", "🤔",
  "👍", "👎", "👏", "🙏", "🔥", "❤️", "🎉", "✅",
  "🚀", "💻", "📱", "📷", "🎥", "🎤", "🌟", "💬",
  "🦅", "☕", "🥳", "💯", "😮", "🤝", "⚡", "🛡️",
];

const StickerCell = memo<{
  sticker: StickerItem;
  onPick: (sticker: StickerItem) => void;
}>(({ sticker, onPick }) => (
  <button
    type="button"
    onClick={() => onPick(sticker)}
    className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[var(--border-color)]/60 bg-[var(--bg-input-muted)] p-2 transition-transform hover:scale-105 hover:bg-[var(--bg-hover)] cursor-pointer"
  >
    {sticker.dataUrl ? (
      <img
        src={sticker.dataUrl}
        alt={sticker.label}
        loading="lazy"
        decoding="async"
        className="h-12 w-12 object-contain"
      />
    ) : (
      <span className="text-3xl leading-none">{sticker.emoji}</span>
    )}
    <span className="max-w-full truncate text-[10px] font-semibold text-[var(--text-secondary)]">
      {sticker.label}
    </span>
  </button>
));
StickerCell.displayName = "StickerCell";

interface GifSearchItem {
  id: string;
  title: string;
  url: string;
  previewUrl: string;
}

interface StickerPickerProps {
  open: boolean;
  authToken?: string;
  packs: StickerPack[];
  onClose: () => void;
  onSelectEmoji: (emoji: string) => void;
  onSendSticker: (pack: StickerPack, sticker: StickerItem) => void;
  onSendGif?: (payload: { gifUrl?: string; gifFile?: File; title?: string }) => void;
  onImportOrCreatePack: (payload: {
    name: string;
    stickers: StickerItem[];
    isPublic?: boolean;
  }) => Promise<void>;
}

export const StickerPicker: React.FC<StickerPickerProps> = ({
  open,
  authToken,
  packs,
  onClose,
  onSelectEmoji,
  onSendSticker,
  onSendGif,
  onImportOrCreatePack,
}) => {
  const [tab, setTab] = useState<"emoji" | "gif" | "stickers" | "create">("stickers");
  const allPacks = useMemo(() => [...BUILTIN_STICKER_PACKS, ...packs], [packs]);
  const [selectedPackId, setSelectedPackId] = useState<string>(BUILTIN_STICKER_PACKS[0].id);

  // GIF search & device upload state
  const [gifQuery, setGifQuery] = useState("");
  const [gifResults, setGifResults] = useState<GifSearchItem[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const gifFileInputRef = useRef<HTMLInputElement>(null);

  // Custom pack creator state
  const [newPackName, setNewPackName] = useState("");
  const [draftStickers, setDraftStickers] = useState<StickerItem[]>([]);
  const [draftEmoji, setDraftEmoji] = useState("🔥");
  const [draftLabel, setDraftLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || tab !== "gif" || !authToken) return;
    let cancelled = false;
    setGifLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/gifs/search?q=${encodeURIComponent(gifQuery.trim())}`,
          {
            headers: { Authorization: `Bearer ${authToken}` },
          }
        );
        if (!res.ok) return;
        const data = (await res.json()) as { gifs?: GifSearchItem[] };
        if (!cancelled) {
          setGifResults(Array.isArray(data.gifs) ? data.gifs : []);
        }
      } catch {
        // ignore network hiccup
      } finally {
        if (!cancelled) setGifLoading(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, tab, gifQuery, authToken]);

  const currentPack = useMemo(
    () => allPacks.find((p) => p.id === selectedPackId) || allPacks[0],
    [allPacks, selectedPackId]
  );

  if (!open) return null;

  const handleExportPack = (pack: StickerPack) => {
    const json = JSON.stringify(
      {
        name: pack.name,
        stickers: pack.stickers,
      },
      null,
      2
    );
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${pack.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_stickers.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { name?: string; stickers?: StickerItem[] };
      if (!parsed?.name || !Array.isArray(parsed.stickers) || parsed.stickers.length === 0) {
        setStatusError("Skedari JSON i paketës nuk është i vlefshëm.");
        return;
      }
      setSaving(true);
      await onImportOrCreatePack({
        name: parsed.name.slice(0, 50),
        stickers: parsed.stickers.slice(0, 40),
        isPublic: true,
      });
      setTab("stickers");
    } catch {
      setStatusError("Nuk u lexua skedari JSON i sticker-ave.");
    } finally {
      setSaving(false);
      e.target.value = "";
    }
  };

  const handleAddImageSticker = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 180 * 1024) {
      setStatusError("Fotoja e sticker-it duhet të jetë nën 180 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setDraftStickers((prev) => [
          ...prev,
          {
            id: `cst_${Date.now()}_${prev.length}`,
            label: draftLabel.trim() || file.name.replace(/\.[^.]+$/, "").slice(0, 20),
            dataUrl: reader.result as string,
          },
        ]);
        setDraftLabel("");
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSaveNewPack = async () => {
    if (newPackName.trim().length < 2 || draftStickers.length === 0) {
      setStatusError("Vendos emrin e paketës dhe shto të paktën 1 sticker.");
      return;
    }
    setSaving(true);
    setStatusError(null);
    try {
      await onImportOrCreatePack({
        name: newPackName.trim(),
        stickers: draftStickers,
        isPublic: true,
      });
      setNewPackName("");
      setDraftStickers([]);
      setTab("stickers");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="absolute bottom-[68px] left-3 z-35 w-[min(360px,calc(100%-24px))] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-3 shadow-[var(--shadow-soft)]"
    >
      {/* Top Tabs */}
      <div className="mb-2.5 flex items-center justify-between gap-1 border-b border-[var(--border-color)] pb-2">
        <div className="flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab("stickers")}
            className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-bold cursor-pointer ${
              tab === "stickers"
                ? "bg-[var(--accent-green)]/15 text-[var(--accent-teal)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <Sticker className="h-3.5 w-3.5" /> Ngjitëse
          </button>
          <button
            type="button"
            onClick={() => setTab("gif")}
            className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-bold cursor-pointer ${
              tab === "gif"
                ? "bg-[var(--accent-green)]/15 text-[var(--accent-teal)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <Film className="h-3.5 w-3.5" /> GIF
          </button>
          <button
            type="button"
            onClick={() => setTab("emoji")}
            className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-bold cursor-pointer ${
              tab === "emoji"
                ? "bg-[var(--accent-green)]/15 text-[var(--accent-teal)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <Smile className="h-3.5 w-3.5" /> Emoji
          </button>
          <button
            type="button"
            onClick={() => setTab("create")}
            className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-bold cursor-pointer ${
              tab === "create"
                ? "bg-[var(--accent-green)]/15 text-[var(--accent-teal)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <Plus className="h-3.5 w-3.5" /> Krijo
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {statusError && (
        <div className="mb-2 rounded-lg bg-red-600/12 px-2.5 py-1.5 text-[11px] font-semibold text-red-600 dark:text-red-400">
          {statusError}
        </div>
      )}

      {tab === "gif" && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                value={gifQuery}
                onChange={(e) => setGifQuery(e.target.value)}
                placeholder="Kërko GIF (p.sh. bravo, feste, zemer)..."
                className="h-9 w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] pl-8 pr-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-teal)]"
              />
            </div>
            <button
              type="button"
              onClick={() => gifFileInputRef.current?.click()}
              title="Ngarko GIF nga pajisja"
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-[var(--accent-teal)] px-2.5 text-[11px] font-bold text-white hover:opacity-95 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" /> Ngarko GIF
            </button>
            <input
              ref={gifFileInputRef}
              type="file"
              accept="image/gif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                if (file.size > 8 * 1024 * 1024) {
                  setStatusError("GIF nga pajisja duhet të jetë nën 8 MB.");
                  return;
                }
                onSendGif?.({ gifFile: file, title: file.name.replace(/\.gif$/i, "") });
                onClose();
              }}
            />
          </div>

          {gifLoading ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">
              Duke kërkuar GIF...
            </div>
          ) : gifResults.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">
              Nuk u gjetën GIF për këtë kërkim.
            </div>
          ) : (
            <div className="grid max-h-56 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5">
              {gifResults.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    onSendGif?.({ gifUrl: g.url, title: g.title });
                    onClose();
                  }}
                  className="group relative overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] cursor-pointer"
                >
                  <img
                    src={g.previewUrl || g.url}
                    alt={g.title}
                    loading="lazy"
                    className="h-20 w-full object-cover transition-transform group-hover:scale-105"
                  />
                  <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 text-[9px] font-bold text-white">
                    GIF
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "emoji" && (
        <div className="grid grid-cols-8 gap-1 text-center">
          {EMOJI_GRID.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => onSelectEmoji(em)}
              className="rounded-md p-1 text-xl hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {tab === "stickers" && (
        <div>
          {/* Pack selector + Export */}
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex flex-1 items-center gap-1 overflow-x-auto pb-1">
              {allPacks.map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => setSelectedPackId(pack.id)}
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    currentPack.id === pack.id
                      ? "bg-[var(--accent-teal)] text-white"
                      : "bg-[var(--bg-input-muted)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  {pack.name}
                </button>
              ))}
            </div>
            <button
              type="button"
              title="Eksporto paketën (JSON)"
              onClick={() => handleExportPack(currentPack)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-input-muted)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Stickers grid */}
          <div className="grid max-h-56 grid-cols-4 gap-2 overflow-y-auto pr-1">
            {currentPack.stickers.map((stk) => (
              <StickerCell
                key={stk.id}
                sticker={stk}
                onPick={(picked) => {
                  onSendSticker(currentPack, picked);
                  onClose();
                }}
              />
            ))}
          </div>
        </div>
      )}

      {tab === "create" && (
        <div className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] p-2">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              Importo paketë (.json)
            </span>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-teal)] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
            >
              <Upload className="h-3 w-3" /> Ngarko JSON
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportJsonFile}
            />
          </div>

          <input
            type="text"
            value={newPackName}
            onChange={(e) => setNewPackName(e.target.value)}
            placeholder="Emri i paketës së re..."
            className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs outline-none"
          />

          <div className="flex gap-1.5">
            <input
              type="text"
              value={draftEmoji}
              onChange={(e) => setDraftEmoji(e.target.value)}
              placeholder="Emoji"
              className="w-14 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2 py-1.5 text-center text-sm outline-none"
            />
            <input
              type="text"
              value={draftLabel}
              onChange={(e) => setDraftLabel(e.target.value)}
              placeholder="Etiketa (p.sh. Bravo)"
              className="flex-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (!draftEmoji.trim()) return;
                setDraftStickers((prev) => [
                  ...prev,
                  {
                    id: `cst_${Date.now()}_${prev.length}`,
                    emoji: draftEmoji.trim(),
                    label: draftLabel.trim() || "Sticker",
                  },
                ]);
                setDraftLabel("");
              }}
              className="rounded-lg bg-[var(--bg-input-muted)] px-2.5 font-bold hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              + Emoji
            </button>
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="rounded-lg bg-[var(--bg-input-muted)] px-2.5 font-bold hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              + Foto
            </button>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/png,image/webp,image/jpeg,image/gif"
              className="hidden"
              onChange={handleAddImageSticker}
            />
          </div>

          {draftStickers.length > 0 && (
            <div className="flex flex-wrap gap-1.5 rounded-lg border border-[var(--border-color)] p-1.5 max-h-24 overflow-y-auto">
              {draftStickers.map((s) => (
                <span
                  key={s.id}
                  className="inline-flex items-center gap-1 rounded bg-[var(--bg-input-muted)] px-2 py-0.5 text-[11px]"
                >
                  {s.emoji || "🖼️"} {s.label}
                </span>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={saving || draftStickers.length === 0 || newPackName.trim().length < 2}
            onClick={handleSaveNewPack}
            className="w-full rounded-xl bg-[var(--accent-green)] py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {saving ? "Duke ruajtur..." : `Ruaj Paketën (${draftStickers.length})`}
          </button>
        </div>
      )}
    </div>
  );
};
