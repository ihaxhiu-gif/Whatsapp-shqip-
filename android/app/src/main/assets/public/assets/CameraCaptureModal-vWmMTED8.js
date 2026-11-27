import { $ as __toESM, B as Film, D as Send, J as Camera, L as Link2, T as Share2, X as createLucideIcon, Z as require_react, _ as Video, a as detectSocialVideoPlatform, k as RefreshCw, l as describeMediaPermissionError, m as X, o as getPlatformBadgeInfo, p as require_jsx_runtime, q as Check, s as resolveSocialVideoMeta, x as Square } from "./index-Bt7_W0ZA.js";
import { t as LoaderCircle } from "./loader-circle-CNYCDLLs.js";
import { t as SwitchCamera } from "./switch-camera-9aaV7U62.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Crop = createLucideIcon("crop", [["path", {
	d: "M6 2v14a2 2 0 0 0 2 2h14",
	key: "ron5a4"
}], ["path", {
	d: "M18 22V8a2 2 0 0 0-2-2H2",
	key: "7s9ehn"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Scissors = createLucideIcon("scissors", [
	["circle", {
		cx: "6",
		cy: "6",
		r: "3",
		key: "1lh9wr"
	}],
	["path", {
		d: "M8.12 8.12 12 12",
		key: "1alkpv"
	}],
	["path", {
		d: "M20 4 8.12 15.88",
		key: "xgtan2"
	}],
	["circle", {
		cx: "6",
		cy: "18",
		r: "3",
		key: "fqmcym"
	}],
	["path", {
		d: "M14.8 14.8 20 20",
		key: "ptml3r"
	}]
]);
// src/components/CameraCaptureModal.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var ASPECT_OPTIONS = [
	{
		id: "original",
		label: "Origjinal"
	},
	{
		id: "9:16",
		label: "9:16 Vertikal"
	},
	{
		id: "1:1",
		label: "1:1 Katror"
	},
	{
		id: "16:9",
		label: "16:9 Peizazh"
	}
];
function pickSupportedVideoMimeType() {
	if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) return "";
	for (const mime of [
		"video/mp4;codecs=avc1,mp4a.40.2",
		"video/mp4",
		"video/webm;codecs=vp9,opus",
		"video/webm;codecs=vp8,opus",
		"video/webm"
	]) if (MediaRecorder.isTypeSupported(mime)) return mime;
	return "";
}
function computeCropRect(srcW, srcH, aspect) {
	if (aspect === "original" || !srcW || !srcH) return {
		sx: 0,
		sy: 0,
		sw: srcW,
		sh: srcH,
		outW: srcW,
		outH: srcH
	};
	const targetRatio = aspect === "9:16" ? 9 / 16 : aspect === "1:1" ? 1 : 16 / 9;
	const srcRatio = srcW / srcH;
	let sw = srcW;
	let sh = srcH;
	let sx = 0;
	let sy = 0;
	if (srcRatio > targetRatio) {
		sw = Math.round(srcH * targetRatio);
		sx = Math.round((srcW - sw) / 2);
	} else {
		sh = Math.round(srcW / targetRatio);
		sy = Math.round((srcH - sh) / 2);
	}
	const scale = Math.min(1, 960 / Math.max(sw, sh));
	const outW = Math.max(2, Math.round(sw * scale / 2) * 2);
	const outH = Math.max(2, Math.round(sh * scale / 2) * 2);
	return {
		sx,
		sy,
		sw,
		sh,
		outW,
		outH
	};
}
function formatSec(sec) {
	const s = Math.max(0, Math.round(sec));
	return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
var CameraCaptureModal = ({ open, authToken = "", onClose, onCaptureSend, onCaptureForward, onSocialLinkReady }) => {
	const [mode, setMode] = (0, import_react.useState)("photo");
	const [facingMode, setFacingMode] = (0, import_react.useState)("environment");
	const [cameraReady, setCameraReady] = (0, import_react.useState)(false);
	const [cameraError, setCameraError] = (0, import_react.useState)(null);
	const [isRecording, setIsRecording] = (0, import_react.useState)(false);
	const [recordSeconds, setRecordSeconds] = (0, import_react.useState)(0);
	const [caption, setCaption] = (0, import_react.useState)("");
	const [clipTitle, setClipTitle] = (0, import_react.useState)("");
	const [aspectFormat, setAspectFormat] = (0, import_react.useState)("original");
	const [videoDurationSec, setVideoDurationSec] = (0, import_react.useState)(0);
	const [trimStart, setTrimStart] = (0, import_react.useState)(0);
	const [trimEnd, setTrimEnd] = (0, import_react.useState)(0);
	const [processingClip, setProcessingClip] = (0, import_react.useState)(false);
	const [viewOnce, setViewOnce] = (0, import_react.useState)(false);
	const [socialUrl, setSocialUrl] = (0, import_react.useState)("");
	const [socialMeta, setSocialMeta] = (0, import_react.useState)(null);
	const [socialBusy, setSocialBusy] = (0, import_react.useState)(false);
	const [socialErr, setSocialErr] = (0, import_react.useState)(null);
	const [captured, setCaptured] = (0, import_react.useState)(null);
	const previewVideoRef = (0, import_react.useRef)(null);
	const reviewVideoRef = (0, import_react.useRef)(null);
	const streamRef = (0, import_react.useRef)(null);
	const recorderRef = (0, import_react.useRef)(null);
	const chunksRef = (0, import_react.useRef)([]);
	const recordTimerRef = (0, import_react.useRef)(null);
	const recordSecRef = (0, import_react.useRef)(0);
	const mountedRef = (0, import_react.useRef)(true);
	const stopActiveStream = (0, import_react.useCallback)(() => {
		if (recordTimerRef.current) {
			clearInterval(recordTimerRef.current);
			recordTimerRef.current = null;
		}
		if (recorderRef.current && recorderRef.current.state !== "inactive") try {
			recorderRef.current.stop();
		} catch {}
		recorderRef.current = null;
		if (streamRef.current) {
			streamRef.current.getTracks().forEach((t) => t.stop());
			streamRef.current = null;
		}
		setIsRecording(false);
		setCameraReady(false);
	}, []);
	const startCamera = (0, import_react.useCallback)(async (targetFacing, captureMode) => {
		stopActiveStream();
		if (captureMode === "social") return;
		setCameraError(null);
		if (!navigator.mediaDevices?.getUserMedia) {
			setCameraError("Kamera nuk mbështetet ose faqja nuk është me HTTPS.");
			return;
		}
		const needAudio = captureMode === "video";
		const constraintSets = [
			{
				audio: needAudio ? {
					echoCancellation: true,
					noiseSuppression: true,
					autoGainControl: true
				} : false,
				video: {
					facingMode: targetFacing,
					width: { ideal: 1280 },
					height: { ideal: 720 },
					frameRate: {
						ideal: 30,
						max: 30
					}
				}
			},
			{
				audio: needAudio,
				video: {
					facingMode: targetFacing,
					width: { ideal: 640 },
					height: { ideal: 480 },
					frameRate: { ideal: 30 }
				}
			},
			{
				audio: needAudio,
				video: true
			}
		];
		let acquired = null;
		let lastErr = null;
		for (const constraints of constraintSets) try {
			acquired = await navigator.mediaDevices.getUserMedia(constraints);
			break;
		} catch (err) {
			lastErr = err;
		}
		if (!mountedRef.current || !open) {
			acquired?.getTracks().forEach((t) => t.stop());
			return;
		}
		if (!acquired) {
			setCameraError(describeMediaPermissionError(lastErr, captureMode === "video" ? "video" : "camera"));
			return;
		}
		streamRef.current = acquired;
		if (previewVideoRef.current) {
			previewVideoRef.current.srcObject = acquired;
			previewVideoRef.current.muted = true;
			previewVideoRef.current.setAttribute("playsinline", "");
			previewVideoRef.current.setAttribute("webkit-playsinline", "");
			previewVideoRef.current.play().catch(() => {});
		}
		setCameraReady(true);
	}, [open, stopActiveStream]);
	(0, import_react.useEffect)(() => {
		if (!open) return;
		const onVisibility = () => {
			if (document.visibilityState === "hidden" && !isRecording) stopActiveStream();
			else if (document.visibilityState === "visible" && !captured && mode !== "social" && !streamRef.current) startCamera(facingMode, mode);
		};
		document.addEventListener("visibilitychange", onVisibility);
		return () => document.removeEventListener("visibilitychange", onVisibility);
	}, [
		open,
		isRecording,
		captured,
		mode,
		facingMode,
		startCamera,
		stopActiveStream
	]);
	(0, import_react.useEffect)(() => {
		mountedRef.current = true;
		if (!open) {
			stopActiveStream();
			if (captured?.previewUrl) URL.revokeObjectURL(captured.previewUrl);
			setCaptured(null);
			setCaption("");
			setClipTitle("");
			setAspectFormat("original");
			setVideoDurationSec(0);
			setTrimStart(0);
			setTrimEnd(0);
			setSocialUrl("");
			setSocialMeta(null);
			setSocialErr(null);
			return;
		}
		if (!captured) startCamera(facingMode, mode);
		return () => {
			mountedRef.current = false;
			stopActiveStream();
		};
	}, [
		open,
		facingMode,
		mode
	]);
	(0, import_react.useEffect)(() => {
		return () => {
			if (captured?.previewUrl) URL.revokeObjectURL(captured.previewUrl);
		};
	}, [captured?.previewUrl]);
	if (!open) return null;
	const handleCapturePhoto = () => {
		const v = previewVideoRef.current;
		if (!v || v.videoWidth === 0 || v.videoHeight === 0) return;
		const scale = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
		const targetW = Math.max(2, Math.round(v.videoWidth * scale));
		const targetH = Math.max(2, Math.round(v.videoHeight * scale));
		const canvas = document.createElement("canvas");
		canvas.width = targetW;
		canvas.height = targetH;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		if (facingMode === "user") {
			ctx.translate(canvas.width, 0);
			ctx.scale(-1, 1);
		}
		ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
		canvas.toBlob((blob) => {
			if (!blob) return;
			const previewUrl = URL.createObjectURL(blob);
			stopActiveStream();
			setCaptured({
				kind: "photo",
				blob,
				previewUrl,
				mimeType: "image/jpeg"
			});
		}, "image/jpeg", .9);
	};
	const handleToggleVideoRecord = () => {
		if (isRecording) {
			if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
			if (recordTimerRef.current) {
				clearInterval(recordTimerRef.current);
				recordTimerRef.current = null;
			}
			setIsRecording(false);
			return;
		}
		const stream = streamRef.current;
		if (!stream || typeof MediaRecorder === "undefined") return;
		const mimeType = pickSupportedVideoMimeType();
		chunksRef.current = [];
		recordSecRef.current = 0;
		setRecordSeconds(0);
		try {
			const options = {
				videoBitsPerSecond: 25e5,
				...mimeType ? { mimeType } : {}
			};
			const recorder = new MediaRecorder(stream, options);
			const finalMime = recorder.mimeType || mimeType || "video/webm";
			recorder.ondataavailable = (ev) => {
				if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
			};
			recorder.onstop = () => {
				const totalSec = Math.max(1, recordSecRef.current);
				const blob = new Blob(chunksRef.current, { type: finalMime });
				if (blob.size === 0) return;
				const previewUrl = URL.createObjectURL(blob);
				stopActiveStream();
				setVideoDurationSec(totalSec);
				setTrimStart(0);
				setTrimEnd(totalSec);
				setCaptured({
					kind: "video",
					blob,
					previewUrl,
					mimeType: finalMime,
					duration: formatSec(totalSec)
				});
			};
			recorderRef.current = recorder;
			recorder.start(250);
			setIsRecording(true);
			recordTimerRef.current = setInterval(() => {
				recordSecRef.current += 1;
				setRecordSeconds(recordSecRef.current);
			}, 1e3);
		} catch {
			setCameraError("Regjistrimi i videos nuk u nis në këtë pajisje.");
		}
	};
	const handleRetake = () => {
		if (captured?.previewUrl) URL.revokeObjectURL(captured.previewUrl);
		setCaptured(null);
		setCaption("");
		setClipTitle("");
		setAspectFormat("original");
		setVideoDurationSec(0);
		setTrimStart(0);
		setTrimEnd(0);
		startCamera(facingMode, mode);
	};
	const buildPreparedClip = async () => {
		if (!captured) throw new Error("No media");
		if (captured.kind === "photo") {
			if (aspectFormat === "original") return {
				blob: captured.blob,
				mimeType: captured.mimeType
			};
			const img = new Image();
			img.src = captured.previewUrl;
			await new Promise((res, rej) => {
				img.onload = () => res();
				img.onerror = () => rej();
			});
			const rect = computeCropRect(img.naturalWidth, img.naturalHeight, aspectFormat);
			const canvas = document.createElement("canvas");
			canvas.width = rect.outW;
			canvas.height = rect.outH;
			const ctx = canvas.getContext("2d");
			if (!ctx) return {
				blob: captured.blob,
				mimeType: captured.mimeType
			};
			ctx.drawImage(img, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, rect.outW, rect.outH);
			return {
				blob: await new Promise((res) => canvas.toBlob(res, "image/jpeg", .92)) || captured.blob,
				mimeType: "image/jpeg"
			};
		}
		const dur = Math.max(1, videoDurationSec);
		if (!(trimStart > .25 || trimEnd < dur - .25) && !(aspectFormat !== "original")) return {
			blob: captured.blob,
			mimeType: captured.mimeType,
			duration: captured.duration
		};
		try {
			const vid = document.createElement("video");
			vid.src = captured.previewUrl;
			vid.playsInline = true;
			vid.muted = true;
			await new Promise((res) => {
				vid.onloadedmetadata = () => res();
			});
			const rect = computeCropRect(vid.videoWidth || 1280, vid.videoHeight || 720, aspectFormat);
			const canvas = document.createElement("canvas");
			canvas.width = rect.outW;
			canvas.height = rect.outH;
			const ctx = canvas.getContext("2d");
			if (!ctx || typeof canvas.captureStream !== "function" || typeof MediaRecorder === "undefined") return {
				blob: captured.blob,
				mimeType: captured.mimeType,
				duration: formatSec(Math.max(1, trimEnd - trimStart))
			};
			const canvasStream = canvas.captureStream(30);
			const vCap = vid.captureStream?.();
			if (vCap) vCap.getAudioTracks().forEach((t) => canvasStream.addTrack(t));
			const outMime = pickSupportedVideoMimeType() || "video/webm";
			const rec = new MediaRecorder(canvasStream, {
				videoBitsPerSecond: 25e5,
				...outMime ? { mimeType: outMime } : {}
			});
			const recChunks = [];
			rec.ondataavailable = (ev) => {
				if (ev.data && ev.data.size > 0) recChunks.push(ev.data);
			};
			vid.currentTime = Math.max(0, trimStart);
			await new Promise((res) => {
				vid.onseeked = () => res();
			});
			const donePromise = new Promise((res) => {
				rec.onstop = () => {
					res(new Blob(recChunks, { type: rec.mimeType || outMime }));
				};
			});
			rec.start(200);
			await vid.play().catch(() => {});
			const endAt = Math.min(dur, Math.max(trimStart + .5, trimEnd));
			await new Promise((res) => {
				const pump = () => {
					if (vid.ended || vid.currentTime >= endAt || !mountedRef.current) {
						vid.pause();
						if (rec.state !== "inactive") rec.stop();
						res();
						return;
					}
					ctx.drawImage(vid, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, rect.outW, rect.outH);
					requestAnimationFrame(pump);
				};
				requestAnimationFrame(pump);
			});
			const trimmedBlob = await donePromise;
			if (trimmedBlob.size > 0) return {
				blob: trimmedBlob,
				mimeType: rec.mimeType || outMime,
				duration: formatSec(Math.max(1, endAt - trimStart))
			};
		} catch {}
		return {
			blob: captured.blob,
			mimeType: captured.mimeType,
			duration: captured.duration
		};
	};
	const handleDispatch = async (forwardMode) => {
		if (!captured || processingClip) return;
		setProcessingClip(true);
		try {
			const prepared = await buildPreparedClip();
			const ext = captured.kind === "photo" ? "jpg" : prepared.mimeType.includes("mp4") ? "mp4" : "webm";
			const meta = {
				fileName: captured.kind === "photo" ? `foto_${Date.now()}.${ext}` : `klip_${Date.now()}.${ext}`,
				caption: caption.trim() || void 0,
				duration: prepared.duration || captured.duration,
				mimeType: prepared.mimeType,
				aspectFormat: aspectFormat !== "original" ? aspectFormat : void 0,
				clipTitle: clipTitle.trim() || void 0,
				viewOnce: !forwardMode && viewOnce ? true : void 0
			};
			if (forwardMode && onCaptureForward) onCaptureForward(captured.kind, prepared.blob, meta);
			else onCaptureSend(captured.kind, prepared.blob, meta);
			if (captured.previewUrl) URL.revokeObjectURL(captured.previewUrl);
			setCaptured(null);
			setCaption("");
			setClipTitle("");
			setViewOnce(false);
			onClose();
		} finally {
			setProcessingClip(false);
		}
	};
	const handleResolveSocial = async () => {
		const trimmed = socialUrl.trim();
		if (!trimmed) return;
		if (!detectSocialVideoPlatform(trimmed)) {
			setSocialErr("Vendos një link të vlefshëm nga TikTok, Instagram, Facebook, YouTube ose X.");
			return;
		}
		setSocialErr(null);
		setSocialBusy(true);
		try {
			const meta = await resolveSocialVideoMeta(trimmed, authToken);
			setSocialMeta(meta);
		} finally {
			setSocialBusy(false);
		}
	};
	const mm = String(Math.floor(recordSeconds / 60)).padStart(2, "0");
	const ss = String(recordSeconds % 60).padStart(2, "0");
	const aspectFrameClass = aspectFormat === "9:16" ? "aspect-[9/16] max-h-full max-w-[300px]" : aspectFormat === "1:1" ? "aspect-square max-h-full max-w-[340px]" : aspectFormat === "16:9" ? "aspect-video max-h-full w-full max-w-[560px]" : "h-full w-full";
	const socialBadge = socialMeta ? getPlatformBadgeInfo(socialMeta.platform) : null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "fixed inset-0 z-[85] flex h-[100dvh] w-screen flex-col justify-between bg-black text-white select-none",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative z-20 flex items-center justify-between px-4 pt-[max(16px,env(safe-area-inset-top))] pb-3 bg-gradient-to-b from-black/75 to-transparent",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: onClose,
						title: "Mbyll",
						className: "flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-5 w-5" })
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-center",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xs font-bold tracking-wide text-white/95",
							children: captured ? captured.kind === "photo" ? "Parapërgatitje Fotoje" : "Parapërgatitje Klipi HD" : mode === "social" ? "Përgatit Video Sociale" : mode === "photo" ? "Kamera HD · 720p" : isRecording ? `Duke regjistruar · ${mm}:${ss}` : "Video HD · 720p 30fps"
						})
					}),
					!captured && !isRecording && mode !== "social" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setFacingMode((prev) => prev === "user" ? "environment" : "user"),
						title: "Ndërro kamerën",
						className: "flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SwitchCamera, { className: "h-5 w-5" })
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-11 w-11" })
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "relative flex-1 overflow-hidden bg-black flex items-center justify-center px-3",
				children: captured ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: `relative flex items-center justify-center overflow-hidden rounded-xl border border-white/20 bg-black ${aspectFrameClass}`,
					children: captured.kind === "photo" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
						src: captured.previewUrl,
						alt: "Foto e shkrepur",
						className: "h-full w-full object-cover"
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
						ref: reviewVideoRef,
						src: captured.previewUrl,
						controls: true,
						playsInline: true,
						autoPlay: true,
						onLoadedMetadata: (e) => {
							const d = Math.round(e.currentTarget.duration || 0);
							if (Number.isFinite(d) && d > 0) {
								setVideoDurationSec(d);
								setTrimStart(0);
								setTrimEnd(d);
							}
						},
						onTimeUpdate: (e) => {
							if (trimEnd > trimStart && e.currentTarget.currentTime > trimEnd) e.currentTarget.currentTime = trimStart;
						},
						className: "h-full w-full object-cover"
					})
				}) : mode === "social" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-md rounded-2xl border border-white/15 bg-[#111b21] p-5 space-y-3.5",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 text-sm font-bold",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Film, { className: "h-4 w-4 text-emerald-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Importo Video nga TikTok / Instagram / FB" })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-1 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link2, { className: "h-4 w-4 text-white/60 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "url",
									value: socialUrl,
									onChange: (e) => {
										setSocialUrl(e.target.value);
										setSocialErr(null);
									},
									placeholder: "https://www.tiktok.com/...",
									className: "w-full bg-transparent text-xs text-white outline-none"
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: socialBusy || !socialUrl.trim(),
								onClick: () => void handleResolveSocial(),
								className: "rounded-xl bg-[var(--accent-teal)] px-3.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50",
								children: socialBusy ? "..." : "Kontrollo"
							})]
						}),
						socialErr && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "rounded-lg bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-300",
							children: socialErr
						}),
						socialMeta && socialBadge && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "overflow-hidden rounded-xl border border-white/15 bg-black/40",
							children: [socialMeta.thumbnailUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
								src: socialMeta.thumbnailUrl,
								alt: socialMeta.title || "Video",
								className: "max-h-36 w-full object-cover"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-3 text-xs",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "inline-block rounded px-2 py-0.5 text-[10px] font-bold",
									style: {
										backgroundColor: socialBadge.bg,
										color: socialBadge.text
									},
									children: socialBadge.label
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "mt-1 font-bold line-clamp-2",
									children: socialMeta.title || socialMeta.originalUrl
								})]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: clipTitle,
							onChange: (e) => setClipTitle(e.target.value),
							placeholder: "Etiketa / titulli i shpejtë (opsionale)...",
							className: "w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white outline-none"
						}),
						onSocialLinkReady && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: !socialMeta,
							onClick: () => {
								if (!socialMeta) return;
								onSocialLinkReady(socialMeta, clipTitle.trim() || void 0, aspectFormat !== "original" ? aspectFormat : void 0);
								onClose();
							},
							className: "flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-green)] text-xs font-bold text-white disabled:opacity-45 cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Share2, { className: "h-4 w-4" }), "Përcill në biseda ose grupe"]
						})
					]
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
					ref: previewVideoRef,
					autoPlay: true,
					playsInline: true,
					muted: true,
					className: `h-full w-full object-cover ${facingMode === "user" ? "-scale-x-100" : ""} ${cameraReady ? "opacity-100" : "opacity-0"}`
				}), cameraError && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "absolute inset-x-6 rounded-2xl border border-white/15 bg-[#111b21]/90 p-5 text-center space-y-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-sm text-white/90",
						children: cameraError
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => void startCamera(facingMode, mode),
						className: "inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--accent-green)] px-5 text-sm font-bold text-white cursor-pointer",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "h-4 w-4" }), "Provo përsëri"]
					})]
				})] })
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "relative z-20 bg-gradient-to-t from-black/90 via-black/75 to-transparent px-4 pt-4 pb-[max(24px,env(safe-area-inset-bottom))]",
				children: captured ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mx-auto flex max-w-lg flex-col gap-2.5",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-1.5 overflow-x-auto pb-0.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-white/75",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Crop, { className: "h-3.5 w-3.5" }), " Formati:"]
							}), ASPECT_OPTIONS.map((opt) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setAspectFormat(opt.id),
								className: `shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${aspectFormat === opt.id ? "bg-[var(--accent-teal)] text-white" : "bg-white/12 text-white/80 hover:bg-white/20"}`,
								children: opt.label
							}, opt.id))]
						}),
						captured.kind === "video" && videoDurationSec > 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl border border-white/15 bg-white/8 px-3 py-2 space-y-1.5 text-[11px]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between font-bold text-white/85",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "inline-flex items-center gap-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Scissors, { className: "h-3.5 w-3.5 text-emerald-400" }), " Shkurto videon (Trim)"]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "font-mono-tabular text-emerald-300",
									children: [
										formatSec(trimStart),
										" – ",
										formatSec(trimEnd),
										" (",
										formatSec(Math.max(1, trimEnd - trimStart)),
										")"
									]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-2 gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "flex flex-col gap-0.5 text-[10px] text-white/70",
									children: [
										"Fillimi (",
										formatSec(trimStart),
										")",
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "range",
											min: 0,
											max: Math.max(0, trimEnd - 1),
											step: 1,
											value: trimStart,
											onChange: (e) => {
												const v = Number(e.target.value);
												setTrimStart(v);
												if (reviewVideoRef.current) reviewVideoRef.current.currentTime = v;
											},
											className: "accent-emerald-400"
										})
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "flex flex-col gap-0.5 text-[10px] text-white/70",
									children: [
										"Fundi (",
										formatSec(trimEnd),
										")",
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "range",
											min: Math.min(videoDurationSec, trimStart + 1),
											max: videoDurationSec,
											step: 1,
											value: trimEnd,
											onChange: (e) => setTrimEnd(Number(e.target.value)),
											className: "accent-emerald-400"
										})
									]
								})]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-1 sm:grid-cols-2 gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: clipTitle,
								onChange: (e) => setClipTitle(e.target.value),
								placeholder: "Etiketa / titulli i klipit...",
								className: "w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/55 outline-none focus:border-[var(--accent-green)]"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: caption,
								onChange: (e) => setCaption(e.target.value),
								placeholder: "Përshkrimi (opsionale)...",
								className: "w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/55 outline-none focus:border-[var(--accent-green)]"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: processingClip,
									onClick: handleRetake,
									className: "flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20 cursor-pointer disabled:opacity-50",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "h-3.5 w-3.5" }), "Përsërit"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: processingClip,
									onClick: () => setViewOnce((v) => !v),
									title: "Shiko vetëm një herë (1x)",
									className: `flex h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${viewOnce ? "border-emerald-400 bg-emerald-500 text-white" : "border-white/25 bg-white/10 text-white/85 hover:bg-white/20"}`,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "flex h-5 w-5 items-center justify-center rounded-full border border-current text-[11px] font-extrabold",
										children: "1"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: viewOnce ? "1x Aktiv" : "Një herë" })]
								}),
								onCaptureForward && !viewOnce && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: processingClip,
									onClick: () => void handleDispatch(true),
									className: "flex h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer disabled:opacity-50",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Share2, { className: "h-3.5 w-3.5" }), "Përcill"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: processingClip,
									onClick: () => void handleDispatch(false),
									className: "flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-green)] px-4 text-xs font-bold text-white shadow-lg hover:opacity-95 cursor-pointer disabled:opacity-50",
									children: [processingClip ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "h-4 w-4" }), processingClip ? "Duke përgatitur..." : viewOnce ? "Dërgo 1x" : "Dërgo HD"]
								})
							]
						})
					]
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mx-auto flex max-w-sm flex-col items-center gap-4",
					children: [!isRecording && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-1 rounded-xl bg-white/12 p-1",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => setMode("photo"),
								className: `flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-colors cursor-pointer ${mode === "photo" ? "bg-white text-[#111b21]" : "text-white/80 hover:text-white"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Camera, { className: "h-3.5 w-3.5" }), "Foto"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => setMode("video"),
								className: `flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-colors cursor-pointer ${mode === "video" ? "bg-white text-[#111b21]" : "text-white/80 hover:text-white"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Video, { className: "h-3.5 w-3.5" }), "Video"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => setMode("social"),
								className: `flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-colors cursor-pointer ${mode === "social" ? "bg-white text-[#111b21]" : "text-white/80 hover:text-white"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Film, { className: "h-3.5 w-3.5" }), "Link Social"]
							})
						]
					}), mode !== "social" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						disabled: !cameraReady,
						onClick: mode === "photo" ? handleCapturePhoto : handleToggleVideoRecord,
						title: mode === "photo" ? "Shkrep foto HD" : isRecording ? "Ndalo regjistrimin" : "Fillo regjistrimin 720p",
						className: `flex h-18 w-18 items-center justify-center rounded-full border-4 border-white transition-transform active:scale-95 disabled:opacity-45 cursor-pointer ${isRecording ? "bg-red-600/30" : "bg-white/20"}`,
						children: mode === "photo" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "h-14 w-14 rounded-full bg-white flex items-center justify-center text-[#111b21]",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "h-6 w-6 opacity-0" })
						}) : isRecording ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Square, { className: "h-7 w-7 fill-red-500 text-red-500" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-13 w-13 rounded-full bg-red-600" })
					})]
				})
			})
		]
	});
};
export { CameraCaptureModal };
