import { $ as __toESM, B as Film, O as Search, S as Smile, U as Download, X as createLucideIcon, Z as require_react, j as Plus, m as X, p as require_jsx_runtime } from "./index-Bt7_W0ZA.js";
import { t as Upload } from "./upload-Cv17cPNi.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Sticker = createLucideIcon("sticker", [
	["path", {
		d: "M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z",
		key: "1wis1t"
	}],
	["path", {
		d: "M14 3v4a2 2 0 0 0 2 2h4",
		key: "36rjfy"
	}],
	["path", {
		d: "M8 13h.01",
		key: "1sbv64"
	}],
	["path", {
		d: "M16 13h.01",
		key: "wip0gl"
	}],
	["path", {
		d: "M10 16s.8 1 2 1c1.3 0 2-1 2-1",
		key: "1vvgv3"
	}]
]);
// src/components/StickerPicker.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var BUILTIN_STICKER_PACKS = [{
	id: "builtin_shqip_vibes",
	name: "Shqip & Shpejt",
	authorUsername: "@system",
	isPublic: true,
	createdAt: 1,
	stickers: [
		{
			id: "shq_1",
			label: "Super!",
			emoji: "🔥"
		},
		{
			id: "shq_2",
			label: "Përshëndetje!",
			emoji: "👋"
		},
		{
			id: "shq_3",
			label: "Flm!",
			emoji: "🙏"
		},
		{
			id: "shq_4",
			label: "Hahaha",
			emoji: "😂"
		},
		{
			id: "shq_5",
			label: "Zemër",
			emoji: "❤️"
		},
		{
			id: "shq_6",
			label: "Bravo!",
			emoji: "👏"
		},
		{
			id: "shq_7",
			label: "Top!",
			emoji: "💯"
		},
		{
			id: "shq_8",
			label: "OK!",
			emoji: "👌"
		},
		{
			id: "shq_9",
			label: "Festë",
			emoji: "🥳"
		},
		{
			id: "shq_10",
			label: "Yll",
			emoji: "🤩"
		},
		{
			id: "shq_11",
			label: "Kafe?",
			emoji: "☕"
		},
		{
			id: "shq_12",
			label: "Shqiponja",
			emoji: "🦅"
		}
	]
}, {
	id: "builtin_reactions",
	name: "Reaksione 3D",
	authorUsername: "@system",
	isPublic: true,
	createdAt: 2,
	stickers: [
		{
			id: "r_1",
			label: "Mendim",
			emoji: "🤔"
		},
		{
			id: "r_2",
			label: "Habitur",
			emoji: "😮"
		},
		{
			id: "r_3",
			label: "Cool",
			emoji: "😎"
		},
		{
			id: "r_4",
			label: "Raketë",
			emoji: "🚀"
		},
		{
			id: "r_5",
			label: "Dashuri",
			emoji: "🥰"
		},
		{
			id: "r_6",
			label: "Lot gëzimi",
			emoji: "🥹"
		},
		{
			id: "r_7",
			label: "Fjetur",
			emoji: "😴"
		},
		{
			id: "r_8",
			label: "Konfeti",
			emoji: "🎉"
		}
	]
}];
var EMOJI_GRID = [
	"😀",
	"😂",
	"🥰",
	"😎",
	"🤩",
	"😭",
	"😡",
	"🤔",
	"👍",
	"👎",
	"👏",
	"🙏",
	"🔥",
	"❤️",
	"🎉",
	"✅",
	"🚀",
	"💻",
	"📱",
	"📷",
	"🎥",
	"🎤",
	"🌟",
	"💬",
	"🦅",
	"☕",
	"🥳",
	"💯",
	"😮",
	"🤝",
	"⚡",
	"🛡️"
];
var StickerCell = (0, import_react.memo)(({ sticker, onPick }) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
	type: "button",
	onClick: () => onPick(sticker),
	className: "flex flex-col items-center justify-center gap-1 rounded-xl border border-[var(--border-color)]/60 bg-[var(--bg-input-muted)] p-2 transition-transform hover:scale-105 hover:bg-[var(--bg-hover)] cursor-pointer",
	children: [sticker.dataUrl ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
		src: sticker.dataUrl,
		alt: sticker.label,
		loading: "lazy",
		decoding: "async",
		className: "h-12 w-12 object-contain"
	}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
		className: "text-3xl leading-none",
		children: sticker.emoji
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
		className: "max-w-full truncate text-[10px] font-semibold text-[var(--text-secondary)]",
		children: sticker.label
	})]
}));
StickerCell.displayName = "StickerCell";
var StickerPicker = ({ open, authToken, packs, onClose, onSelectEmoji, onSendSticker, onSendGif, onImportOrCreatePack }) => {
	const [tab, setTab] = (0, import_react.useState)("stickers");
	const allPacks = (0, import_react.useMemo)(() => [...BUILTIN_STICKER_PACKS, ...packs], [packs]);
	const [selectedPackId, setSelectedPackId] = (0, import_react.useState)(BUILTIN_STICKER_PACKS[0].id);
	const [gifQuery, setGifQuery] = (0, import_react.useState)("");
	const [gifResults, setGifResults] = (0, import_react.useState)([]);
	const [gifLoading, setGifLoading] = (0, import_react.useState)(false);
	const gifFileInputRef = (0, import_react.useRef)(null);
	const [newPackName, setNewPackName] = (0, import_react.useState)("");
	const [draftStickers, setDraftStickers] = (0, import_react.useState)([]);
	const [draftEmoji, setDraftEmoji] = (0, import_react.useState)("🔥");
	const [draftLabel, setDraftLabel] = (0, import_react.useState)("");
	const [saving, setSaving] = (0, import_react.useState)(false);
	const [statusError, setStatusError] = (0, import_react.useState)(null);
	const importInputRef = (0, import_react.useRef)(null);
	const imageInputRef = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		if (!open || tab !== "gif" || !authToken) return;
		let cancelled = false;
		setGifLoading(true);
		const timer = setTimeout(async () => {
			try {
				const res = await fetch(`/api/gifs/search?q=${encodeURIComponent(gifQuery.trim())}`, { headers: { Authorization: `Bearer ${authToken}` } });
				if (!res.ok) return;
				const data = await res.json();
				if (!cancelled) setGifResults(Array.isArray(data.gifs) ? data.gifs : []);
			} catch {} finally {
				if (!cancelled) setGifLoading(false);
			}
		}, 220);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [
		open,
		tab,
		gifQuery,
		authToken
	]);
	const currentPack = (0, import_react.useMemo)(() => allPacks.find((p) => p.id === selectedPackId) || allPacks[0], [allPacks, selectedPackId]);
	if (!open) return null;
	const handleExportPack = (pack) => {
		const json = JSON.stringify({
			name: pack.name,
			stickers: pack.stickers
		}, null, 2);
		const blob = new Blob([json], { type: "application/json" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `${pack.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_stickers.json`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1e3);
	};
	const handleImportJsonFile = async (e) => {
		const file = e.target.files?.[0];
		if (!file) return;
		setStatusError(null);
		try {
			const text = await file.text();
			const parsed = JSON.parse(text);
			if (!parsed?.name || !Array.isArray(parsed.stickers) || parsed.stickers.length === 0) {
				setStatusError("Skedari JSON i paketës nuk është i vlefshëm.");
				return;
			}
			setSaving(true);
			await onImportOrCreatePack({
				name: parsed.name.slice(0, 50),
				stickers: parsed.stickers.slice(0, 40),
				isPublic: true
			});
			setTab("stickers");
		} catch {
			setStatusError("Nuk u lexua skedari JSON i sticker-ave.");
		} finally {
			setSaving(false);
			e.target.value = "";
		}
	};
	const handleAddImageSticker = (e) => {
		const file = e.target.files?.[0];
		if (!file) return;
		if (file.size > 184320) {
			setStatusError("Fotoja e sticker-it duhet të jetë nën 180 KB.");
			return;
		}
		const reader = new FileReader();
		reader.onload = () => {
			if (typeof reader.result === "string") {
				setDraftStickers((prev) => [...prev, {
					id: `cst_${Date.now()}_${prev.length}`,
					label: draftLabel.trim() || file.name.replace(/\.[^.]+$/, "").slice(0, 20),
					dataUrl: reader.result
				}]);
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
				isPublic: true
			});
			setNewPackName("");
			setDraftStickers([]);
			setTab("stickers");
		} finally {
			setSaving(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		onClick: (e) => e.stopPropagation(),
		className: "absolute bottom-[68px] left-3 z-35 w-[min(360px,calc(100%-24px))] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-3 shadow-[var(--shadow-soft)]",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mb-2.5 flex items-center justify-between gap-1 border-b border-[var(--border-color)] pb-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-1 overflow-x-auto",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setTab("stickers"),
							className: `inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-bold cursor-pointer ${tab === "stickers" ? "bg-[var(--accent-green)]/15 text-[var(--accent-teal)]" : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sticker, { className: "h-3.5 w-3.5" }), " Ngjitëse"]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setTab("gif"),
							className: `inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-bold cursor-pointer ${tab === "gif" ? "bg-[var(--accent-green)]/15 text-[var(--accent-teal)]" : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Film, { className: "h-3.5 w-3.5" }), " GIF"]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setTab("emoji"),
							className: `inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-bold cursor-pointer ${tab === "emoji" ? "bg-[var(--accent-green)]/15 text-[var(--accent-teal)]" : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Smile, { className: "h-3.5 w-3.5" }), " Emoji"]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setTab("create"),
							className: `inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-bold cursor-pointer ${tab === "create" ? "bg-[var(--accent-green)]/15 text-[var(--accent-teal)]" : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "h-3.5 w-3.5" }), " Krijo"]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: onClose,
					className: "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-3.5 w-3.5" })
				})]
			}),
			statusError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mb-2 rounded-lg bg-red-600/12 px-2.5 py-1.5 text-[11px] font-semibold text-red-600 dark:text-red-400",
				children: statusError
			}),
			tab === "gif" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-1.5",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "relative flex-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: gifQuery,
								onChange: (e) => setGifQuery(e.target.value),
								placeholder: "Kërko GIF (p.sh. bravo, feste, zemer)...",
								className: "h-9 w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] pl-8 pr-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-teal)]"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => gifFileInputRef.current?.click(),
							title: "Ngarko GIF nga pajisja",
							className: "inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-[var(--accent-teal)] px-2.5 text-[11px] font-bold text-white hover:opacity-95 cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Upload, { className: "h-3.5 w-3.5" }), " Ngarko GIF"]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							ref: gifFileInputRef,
							type: "file",
							accept: "image/gif",
							className: "hidden",
							onChange: (e) => {
								const file = e.target.files?.[0];
								e.target.value = "";
								if (!file) return;
								if (file.size > 8388608) {
									setStatusError("GIF nga pajisja duhet të jetë nën 8 MB.");
									return;
								}
								onSendGif?.({
									gifFile: file,
									title: file.name.replace(/\.gif$/i, "")
								});
								onClose();
							}
						})
					]
				}), gifLoading ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "py-8 text-center text-xs text-[var(--text-muted)]",
					children: "Duke kërkuar GIF..."
				}) : gifResults.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "py-8 text-center text-xs text-[var(--text-muted)]",
					children: "Nuk u gjetën GIF për këtë kërkim."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "grid max-h-56 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5",
					children: gifResults.map((g) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => {
							onSendGif?.({
								gifUrl: g.url,
								title: g.title
							});
							onClose();
						},
						className: "group relative overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] cursor-pointer",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
							src: g.previewUrl || g.url,
							alt: g.title,
							loading: "lazy",
							className: "h-20 w-full object-cover transition-transform group-hover:scale-105"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 text-[9px] font-bold text-white",
							children: "GIF"
						})]
					}, g.id))
				})]
			}),
			tab === "emoji" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid grid-cols-8 gap-1 text-center",
				children: EMOJI_GRID.map((em) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => onSelectEmoji(em),
					className: "rounded-md p-1 text-xl hover:bg-[var(--bg-hover)] cursor-pointer",
					children: em
				}, em))
			}),
			tab === "stickers" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mb-2 flex items-center justify-between gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "flex flex-1 items-center gap-1 overflow-x-auto pb-1",
					children: allPacks.map((pack) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setSelectedPackId(pack.id),
						className: `shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${currentPack.id === pack.id ? "bg-[var(--accent-teal)] text-white" : "bg-[var(--bg-input-muted)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"}`,
						children: pack.name
					}, pack.id))
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					title: "Eksporto paketën (JSON)",
					onClick: () => handleExportPack(currentPack),
					className: "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-input-muted)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "h-3.5 w-3.5" })
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid max-h-56 grid-cols-4 gap-2 overflow-y-auto pr-1",
				children: currentPack.stickers.map((stk) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StickerCell, {
					sticker: stk,
					onPick: (picked) => {
						onSendSticker(currentPack, picked);
						onClose();
					}
				}, stk.id))
			})] }),
			tab === "create" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-2.5 text-xs",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] p-2",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[11px] font-semibold text-[var(--text-secondary)]",
								children: "Importo paketë (.json)"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => importInputRef.current?.click(),
								className: "inline-flex items-center gap-1 rounded-lg bg-[var(--accent-teal)] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Upload, { className: "h-3 w-3" }), " Ngarko JSON"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								ref: importInputRef,
								type: "file",
								accept: "application/json,.json",
								className: "hidden",
								onChange: handleImportJsonFile
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: newPackName,
						onChange: (e) => setNewPackName(e.target.value),
						placeholder: "Emri i paketës së re...",
						className: "w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs outline-none"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex gap-1.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: draftEmoji,
								onChange: (e) => setDraftEmoji(e.target.value),
								placeholder: "Emoji",
								className: "w-14 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2 py-1.5 text-center text-sm outline-none"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: draftLabel,
								onChange: (e) => setDraftLabel(e.target.value),
								placeholder: "Etiketa (p.sh. Bravo)",
								className: "flex-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs outline-none"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => {
									if (!draftEmoji.trim()) return;
									setDraftStickers((prev) => [...prev, {
										id: `cst_${Date.now()}_${prev.length}`,
										emoji: draftEmoji.trim(),
										label: draftLabel.trim() || "Sticker"
									}]);
									setDraftLabel("");
								},
								className: "rounded-lg bg-[var(--bg-input-muted)] px-2.5 font-bold hover:bg-[var(--bg-hover)] cursor-pointer",
								children: "+ Emoji"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => imageInputRef.current?.click(),
								className: "rounded-lg bg-[var(--bg-input-muted)] px-2.5 font-bold hover:bg-[var(--bg-hover)] cursor-pointer",
								children: "+ Foto"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								ref: imageInputRef,
								type: "file",
								accept: "image/png,image/webp,image/jpeg,image/gif",
								className: "hidden",
								onChange: handleAddImageSticker
							})
						]
					}),
					draftStickers.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex flex-wrap gap-1.5 rounded-lg border border-[var(--border-color)] p-1.5 max-h-24 overflow-y-auto",
						children: draftStickers.map((s) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "inline-flex items-center gap-1 rounded bg-[var(--bg-input-muted)] px-2 py-0.5 text-[11px]",
							children: [
								s.emoji || "🖼️",
								" ",
								s.label
							]
						}, s.id))
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						disabled: saving || draftStickers.length === 0 || newPackName.trim().length < 2,
						onClick: handleSaveNewPack,
						className: "w-full rounded-xl bg-[var(--accent-green)] py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer",
						children: saving ? "Duke ruajtur..." : `Ruaj Paketën (${draftStickers.length})`
					})
				]
			})
		]
	});
};
export { StickerPicker };
