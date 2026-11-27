import { $ as __toESM, B as Film, D as Send, L as Link2, O as Search, T as Share2, Z as require_react, a as detectSocialVideoPlatform, i as buildLocalSocialVideoFallback, m as X, o as getPlatformBadgeInfo, p as require_jsx_runtime, q as Check, s as resolveSocialVideoMeta, v as Users } from "./index-Bt7_W0ZA.js";
import { t as LoaderCircle } from "./loader-circle-CNYCDLLs.js";
// src/components/ForwardModal.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var ForwardModal = ({ open, chats, myUsername, previewText, onClose, onForwardToChats }) => {
	const [query, setQuery] = (0, import_react.useState)("");
	const [selectedIds, setSelectedIds] = (0, import_react.useState)([]);
	const [sending, setSending] = (0, import_react.useState)(false);
	const eligibleChats = (0, import_react.useMemo)(() => {
		const q = query.trim().toLowerCase();
		return chats.filter((c) => {
			if (c.participants.includes("@developer") && myUsername !== "@developer") return false;
			if (!c.isGroup && c.requestStatus && c.requestStatus !== "accepted") return false;
			if (!q) return true;
			return c.name.toLowerCase().includes(q) || c.username.toLowerCase().includes(q);
		});
	}, [
		chats,
		myUsername,
		query
	]);
	if (!open) return null;
	const toggleChat = (id) => {
		setSelectedIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
	};
	const handleConfirm = async () => {
		if (selectedIds.length === 0 || sending) return;
		setSending(true);
		try {
			await onForwardToChats(selectedIds);
			setSelectedIds([]);
			setQuery("");
			onClose();
		} finally {
			setSending(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "fixed inset-0 z-[72] flex items-center justify-center bg-[#0b141a]/65 backdrop-blur-xs p-4",
		onClick: onClose,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "w-full max-w-[440px] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-5 text-[var(--text-primary)] shadow-[var(--shadow-soft)] max-h-[86dvh] flex flex-col",
			onClick: (e) => e.stopPropagation(),
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mb-3 flex items-center justify-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Share2, { className: "h-5 w-5 text-[var(--accent-teal)]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "text-[17px] font-extrabold",
							children: "Përcill (Forward)"
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: onClose,
						className: "flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mb-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] px-3 py-2 text-xs text-[var(--text-secondary)] truncate",
					children: previewText
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mb-2.5 flex items-center gap-2 rounded-[10px] bg-[var(--bg-input-muted)] px-3 py-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "h-4 w-4 text-[var(--text-muted)] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: query,
						onChange: (e) => setQuery(e.target.value),
						placeholder: "Kërko bisedë, temë ose grup...",
						className: "w-full bg-transparent text-xs text-[var(--text-primary)] outline-none"
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "flex-1 overflow-y-auto space-y-1.5 rounded-xl border border-[var(--border-color)] p-2 min-h-[180px] max-h-[42dvh]",
					children: eligibleChats.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "py-8 text-center text-xs text-[var(--text-muted)]",
						children: "Nuk u gjet asnjë bisedë ose grup i gatshëm."
					}) : eligibleChats.map((c) => {
						const picked = selectedIds.includes(c.id);
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => toggleChat(c.id),
							className: `flex w-full min-h-[44px] items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${picked ? "bg-[var(--accent-green)]/12" : "hover:bg-[var(--bg-hover)]"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex min-w-0 items-center gap-2.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white",
									style: { backgroundColor: c.color || "#008069" },
									children: c.isGroup ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "h-4 w-4" }) : c.initials
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "truncate text-xs font-bold",
										children: c.name
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "truncate text-[11px] text-[var(--text-muted)]",
										children: c.parentChatId ? `#${c.name} (Temë)` : c.isGroup ? "Grup E2EE" : c.username
									})]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${picked ? "border-[var(--accent-green)] bg-[var(--accent-green)] text-white" : "border-[var(--border-color)]"}`,
								children: picked && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "h-3 w-3" })
							})]
						}, c.id);
					})
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					disabled: selectedIds.length === 0 || sending,
					onClick: handleConfirm,
					className: "mt-3.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-green)] px-4 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer",
					children: [
						sending ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "h-4 w-4" }),
						"Dërgo te ",
						selectedIds.length > 0 ? `${selectedIds.length} biseda` : "të zgjedhurit"
					]
				})
			]
		})
	});
};
var SocialVideoModal = ({ open, authToken, chats, activeChatId, myUsername, initialUrl = "", onClose, onSendSocialVideo }) => {
	const [urlInput, setUrlInput] = (0, import_react.useState)(initialUrl);
	const [caption, setCaption] = (0, import_react.useState)("");
	const [resolving, setResolving] = (0, import_react.useState)(false);
	const [resolvedMeta, setResolvedMeta] = (0, import_react.useState)(() => initialUrl ? buildLocalSocialVideoFallback(initialUrl) : null);
	const [error, setError] = (0, import_react.useState)(null);
	const [selectedIds, setSelectedIds] = (0, import_react.useState)(() => activeChatId ? [activeChatId] : []);
	const [sending, setSending] = (0, import_react.useState)(false);
	import_react.useEffect(() => {
		if (open) {
			if (initialUrl) {
				setUrlInput(initialUrl);
				setResolvedMeta(buildLocalSocialVideoFallback(initialUrl));
			}
			if (activeChatId) setSelectedIds((prev) => prev.length > 0 ? prev : [activeChatId]);
		}
	}, [
		open,
		initialUrl,
		activeChatId
	]);
	if (!open) return null;
	const eligibleChats = chats.filter((c) => (myUsername === "@developer" || !c.participants.includes("@developer")) && (c.isGroup || !c.requestStatus || c.requestStatus === "accepted"));
	const handleResolve = async () => {
		const trimmed = urlInput.trim();
		if (!trimmed) return;
		if (!detectSocialVideoPlatform(trimmed)) {
			setError("Vendos një link të vlefshëm nga TikTok, Instagram, Facebook, YouTube ose X.");
			return;
		}
		setError(null);
		setResolving(true);
		try {
			const meta = await resolveSocialVideoMeta(trimmed, authToken);
			setResolvedMeta(meta);
		} finally {
			setResolving(false);
		}
	};
	const toggleChat = (id) => {
		setSelectedIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
	};
	const handleSend = async () => {
		if (selectedIds.length === 0 || sending) return;
		const trimmed = urlInput.trim();
		let meta = resolvedMeta;
		if (!meta && trimmed) meta = await resolveSocialVideoMeta(trimmed, authToken);
		if (!meta) {
			setError("Vendos një link video nga TikTok, Instagram, Facebook, YouTube ose X.");
			return;
		}
		setSending(true);
		try {
			await onSendSocialVideo(selectedIds, "text", {
				text: caption.trim() || meta.title || meta.originalUrl,
				caption: caption.trim() || void 0,
				socialVideo: meta
			});
			setUrlInput("");
			setCaption("");
			setResolvedMeta(null);
			setError(null);
			onClose();
		} finally {
			setSending(false);
		}
	};
	const badge = resolvedMeta ? getPlatformBadgeInfo(resolvedMeta.platform) : null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "fixed inset-0 z-[72] flex items-center justify-center bg-[#0b141a]/65 backdrop-blur-xs p-4",
		onClick: onClose,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "w-full max-w-[460px] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-5 text-[var(--text-primary)] shadow-[var(--shadow-soft)] max-h-[88dvh] overflow-y-auto",
			onClick: (e) => e.stopPropagation(),
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mb-3 flex items-center justify-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Film, { className: "h-5 w-5 text-[var(--accent-teal)]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "text-[17px] font-extrabold",
							children: "Përcill Video Sociale"
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: onClose,
						className: "flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "mb-3 text-xs text-[var(--text-secondary)]",
					children: [
						"Ngjit linkun e videos nga ",
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "TikTok" }),
						", ",
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "Instagram Reels" }),
						",",
						" ",
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "Facebook" }),
						", ",
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "YouTube" }),
						" ose ",
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "X" }),
						" dhe përcille direkt në biseda apo grupe."
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-1 items-center gap-2 rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link2, { className: "h-4 w-4 text-[var(--text-muted)] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "url",
							value: urlInput,
							onChange: (e) => {
								setUrlInput(e.target.value);
								setError(null);
							},
							placeholder: "https://www.tiktok.com/... ose instagram.com/reel/...",
							className: "w-full bg-transparent text-xs text-[var(--text-primary)] outline-none"
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						disabled: resolving || !urlInput.trim(),
						onClick: handleResolve,
						className: "h-10 shrink-0 rounded-[10px] bg-[var(--accent-teal)] px-3.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer",
						children: resolving ? "..." : "Kontrollo"
					})]
				}),
				error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mt-2 rounded-lg bg-red-600/12 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400",
					children: error
				}),
				resolvedMeta && badge && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-3 overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)]",
					children: [resolvedMeta.thumbnailUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
						src: resolvedMeta.thumbnailUrl,
						alt: resolvedMeta.title || "Video preview",
						className: "max-h-40 w-full object-cover"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "rounded px-2 py-0.5 text-[10px] font-bold",
								style: {
									backgroundColor: badge.bg,
									color: badge.text
								},
								children: badge.label
							}), resolvedMeta.author && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-[11px] font-semibold text-[var(--text-muted)]",
								children: ["@", resolvedMeta.author.replace(/^@/, "")]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-1 text-xs font-bold line-clamp-2",
							children: resolvedMeta.title || resolvedMeta.originalUrl
						})]
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
					type: "text",
					value: caption,
					onChange: (e) => setCaption(e.target.value),
					placeholder: "Shto koment (opsionale)...",
					className: "mt-3 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-green)]"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mb-1.5 text-xs font-bold text-[var(--text-secondary)]",
						children: [
							"Dërgo në (",
							selectedIds.length,
							" të zgjedhur):"
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "max-h-40 space-y-1 overflow-y-auto rounded-xl border border-[var(--border-color)] p-2",
						children: eligibleChats.map((c) => {
							const picked = selectedIds.includes(c.id);
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => toggleChat(c.id),
								className: `flex w-full min-h-[40px] items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs cursor-pointer ${picked ? "bg-[var(--accent-green)]/12" : "hover:bg-[var(--bg-hover)]"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "truncate font-semibold",
									children: c.parentChatId ? `${c.username}` : c.name
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${picked ? "border-[var(--accent-green)] bg-[var(--accent-green)] text-white" : "border-[var(--border-color)]"}`,
									children: picked && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "h-2.5 w-2.5" })
								})]
							}, c.id);
						})
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					disabled: !urlInput.trim() || selectedIds.length === 0 || sending,
					onClick: handleSend,
					className: "mt-3.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-green)] px-4 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "h-4 w-4" }), sending ? "Duke dërguar..." : "Përcill Videon (E2EE)"]
				})
			]
		})
	});
};
export { ForwardModal, SocialVideoModal };
