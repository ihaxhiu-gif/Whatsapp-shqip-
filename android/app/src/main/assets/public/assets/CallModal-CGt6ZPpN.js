import { $ as __toESM, F as MicOff, H as EyeOff, I as Maximize2, K as CircleAlert, L as Link2, M as PhoneOff, N as Minimize2, P as Mic, S as Smile, X as createLucideIcon, Z as require_react, _ as Video, c as apiUrl, d as unlockSharedCallAudio, g as Volume2, h as VolumeX, k as RefreshCw, m as X, n as startNativeOngoingCallService, p as require_jsx_runtime, q as Check, r as stopNativeOngoingCallService, t as setNativeCallAudioMode, u as getSharedCallAudioContext, v as Users, w as ShieldCheck, y as UserPlus } from "./index-Bt7_W0ZA.js";
import { t as SwitchCamera } from "./switch-camera-9aaV7U62.js";
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Hand = createLucideIcon("hand", [
	["path", {
		d: "M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2",
		key: "1fvzgz"
	}],
	["path", {
		d: "M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2",
		key: "1kc0my"
	}],
	["path", {
		d: "M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8",
		key: "10h0bg"
	}],
	["path", {
		d: "M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15",
		key: "1s1gnw"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var MonitorOff = createLucideIcon("monitor-off", [
	["path", {
		d: "M17 17H4a2 2 0 0 1-2-2V5c0-1.5 1-2 1-2",
		key: "k0q8oc"
	}],
	["path", {
		d: "M22 15V5a2 2 0 0 0-2-2H9",
		key: "cp1ac0"
	}],
	["path", {
		d: "M8 21h8",
		key: "1ev6f3"
	}],
	["path", {
		d: "M12 17v4",
		key: "1riwvh"
	}],
	["path", {
		d: "m2 2 20 20",
		key: "1ooewy"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Monitor = createLucideIcon("monitor", [
	["rect", {
		width: "20",
		height: "14",
		x: "2",
		y: "3",
		rx: "2",
		key: "48i651"
	}],
	["line", {
		x1: "8",
		x2: "16",
		y1: "21",
		y2: "21",
		key: "1svkeh"
	}],
	["line", {
		x1: "12",
		x2: "12",
		y1: "17",
		y2: "21",
		key: "vw1qmm"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var PictureInPicture2 = createLucideIcon("picture-in-picture-2", [["path", {
	d: "M21 9V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10c0 1.1.9 2 2 2h4",
	key: "daa4of"
}], ["rect", {
	width: "10",
	height: "7",
	x: "12",
	y: "13",
	rx: "2",
	key: "1nb8gs"
}]]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Sparkles = createLucideIcon("sparkles", [
	["path", {
		d: "M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z",
		key: "1s2grr"
	}],
	["path", {
		d: "M20 2v4",
		key: "1rf3ol"
	}],
	["path", {
		d: "M22 4h-4",
		key: "gwowj6"
	}],
	["circle", {
		cx: "4",
		cy: "20",
		r: "2",
		key: "6kqj1y"
	}]
]);
/**
* @license lucide-react v0.546.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var VideoOff = createLucideIcon("video-off", [
	["path", {
		d: "M10.66 6H14a2 2 0 0 1 2 2v2.5l5.248-3.062A.5.5 0 0 1 22 7.87v8.196",
		key: "w8jjjt"
	}],
	["path", {
		d: "M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2",
		key: "1xawa7"
	}],
	["path", {
		d: "m2 2 20 20",
		key: "1ooewy"
	}]
]);
// src/utils/audioProcessor.ts
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
function createVoiceIsolationPipeline(rawStream, initiallyEnabled = true) {
	const audioTracks = rawStream.getAudioTracks();
	if (audioTracks.length === 0 || typeof window === "undefined") return {
		outputStream: rawStream,
		setEnabled: () => {},
		dispose: () => {}
	};
	const AudioCtx = window.AudioContext || window.webkitAudioContext;
	if (!AudioCtx) return {
		outputStream: rawStream,
		setEnabled: () => {},
		dispose: () => {}
	};
	try {
		const ctx = new AudioCtx({ latencyHint: "interactive" });
		if (ctx.state === "suspended") ctx.resume().catch(() => {});
		const source = ctx.createMediaStreamSource(new MediaStream([audioTracks[0]]));
		const dest = ctx.createMediaStreamDestination();
		const highpass = ctx.createBiquadFilter();
		highpass.type = "highpass";
		highpass.frequency.value = 95;
		highpass.Q.value = .85;
		const lowpass = ctx.createBiquadFilter();
		lowpass.type = "lowpass";
		lowpass.frequency.value = 6800;
		lowpass.Q.value = .7;
		const presence = ctx.createBiquadFilter();
		presence.type = "peaking";
		presence.frequency.value = 2400;
		presence.Q.value = 1.1;
		presence.gain.value = 2.6;
		const compressor = ctx.createDynamicsCompressor();
		compressor.threshold.value = -26;
		compressor.knee.value = 18;
		compressor.ratio.value = 4.5;
		compressor.attack.value = .004;
		compressor.release.value = .16;
		const wetGain = ctx.createGain();
		const dryGain = ctx.createGain();
		wetGain.gain.value = initiallyEnabled ? 1 : 0;
		dryGain.gain.value = initiallyEnabled ? 0 : 1;
		source.connect(highpass);
		highpass.connect(lowpass);
		lowpass.connect(presence);
		presence.connect(compressor);
		compressor.connect(wetGain);
		wetGain.connect(dest);
		source.connect(dryGain);
		dryGain.connect(dest);
		return {
			outputStream: new MediaStream([...dest.stream.getAudioTracks(), ...rawStream.getVideoTracks()]),
			setEnabled: (enabled) => {
				try {
					const now = ctx.currentTime;
					wetGain.gain.setTargetAtTime(enabled ? 1 : 0, now, .02);
					dryGain.gain.setTargetAtTime(enabled ? 0 : 1, now, .02);
				} catch {}
			},
			dispose: () => {
				try {
					source.disconnect();
					highpass.disconnect();
					lowpass.disconnect();
					presence.disconnect();
					compressor.disconnect();
					wetGain.disconnect();
					dryGain.disconnect();
					ctx.close().catch(() => {});
				} catch {}
			}
		};
	} catch {
		return {
			outputStream: rawStream,
			setEnabled: () => {},
			dispose: () => {}
		};
	}
}
function selectActiveVideoSlotUsernames(peers, maxVideoSlots = 6) {
	const limit = Math.max(1, maxVideoSlots);
	const videoCapable = peers.filter((p) => p.hasVideo);
	if (videoCapable.length <= limit) return new Set(videoCapable.map((p) => p.username));
	const prioritized = [...videoCapable].sort((a, b) => {
		const speakDiff = Number(Boolean(b.isSpeaking)) - Number(Boolean(a.isSpeaking));
		if (speakDiff !== 0) return speakDiff;
		return (b.joinedAt || 0) - (a.joinedAt || 0);
	});
	return new Set(prioritized.slice(0, limit).map((p) => p.username));
}
// src/utils/webrtcStats.ts
function isMobileUserAgent(ua) {
	const source = ua ?? (typeof navigator !== "undefined" ? navigator.userAgent || "" : "");
	return /Android|iPhone|iPad|iPod/i.test(source);
}
function getInitialVideoSenderProfile(isMobile, isScreen = false, qualityMode = "auto") {
	if (qualityMode === "saver") return {
		maxBitrate: 48e4,
		maxFramerate: isScreen ? 15 : 24,
		scaleResolutionDownBy: isScreen ? 1 : 1.5
	};
	if (isScreen) return {
		maxBitrate: qualityMode === "hd" ? 32e5 : 22e5,
		maxFramerate: 24,
		scaleResolutionDownBy: 1
	};
	if (qualityMode === "hd") return {
		maxBitrate: isMobile ? 24e5 : 38e5,
		maxFramerate: 30,
		scaleResolutionDownBy: 1
	};
	if (isMobile) return {
		maxBitrate: 135e4,
		maxFramerate: 30,
		scaleResolutionDownBy: 1
	};
	return {
		maxBitrate: 22e5,
		maxFramerate: 30,
		scaleResolutionDownBy: 1
	};
}
/**
* Reorders RTCRtpCodecCapability list so hardware-accelerated codecs
* (H.264 Constrained Baseline / H.264 / VP9 / VP8) are preferred on both mobile AND desktop.
*/
function sortCodecsForHardwareAcceleration(codecs, preferHardware = true, isMobile = true) {
	if (!preferHardware || codecs.length <= 1) return codecs;
	const score = (codec) => {
		const mime = (codec.mimeType || "").toLowerCase();
		const fmtp = (codec.sdpFmtpLine || "").toLowerCase();
		if (mime === "video/h264") {
			if (fmtp.includes("profile-level-id=42e0") || fmtp.includes("profile-level-id=4200")) return 0;
			return 1;
		}
		if (!isMobile && mime === "video/vp9") return 2;
		if (mime === "video/vp8") return isMobile ? 2 : 3;
		if (mime === "video/vp9") return 3;
		if (mime === "video/av1") return 4;
		if (mime === "video/rtx" || mime === "video/red" || mime === "video/ulpfec") return 5;
		return 6;
	};
	return [...codecs].sort((a, b) => score(a) - score(b));
}
function applyHardwareCodecPreferences(pc, isMobile) {
	try {
		const getCaps = RTCRtpSender.getCapabilities;
		if (typeof getCaps !== "function") return;
		const caps = getCaps("video");
		if (!caps?.codecs || caps.codecs.length === 0) return;
		const ordered = sortCodecsForHardwareAcceleration(caps.codecs, true, isMobile);
		const transceivers = pc.getTransceivers ? pc.getTransceivers() : [];
		for (const transceiver of transceivers) if ((transceiver.receiver?.track?.kind || transceiver.sender?.track?.kind) === "video" && typeof transceiver.setCodecPreferences === "function") transceiver.setCodecPreferences(ordered);
	} catch {}
}
/**
* Enforces Opus voice priority: DTX (silent packet savings), FEC, 36 kbps speech bitrate,
* and 20ms frame pacing inside SDP fmtp attributes.
*/
function tuneOpusAudioInSdp(sdp) {
	if (!sdp || !sdp.includes("opus/48000")) return sdp;
	const lines = sdp.split("\r\n");
	const opusPayloadTypes = /* @__PURE__ */ new Set();
	for (const line of lines) {
		const m = /^a=rtpmap:(\d+)\s+opus\/48000/i.exec(line);
		if (m?.[1]) opusPayloadTypes.add(m[1]);
	}
	if (opusPayloadTypes.size === 0) return sdp;
	const ensureParam = (fmtpBody, key, value) => {
		const re = new RegExp(`(?:^|;)\\s*${key}=[^;]*`, "i");
		if (re.test(fmtpBody)) return fmtpBody.replace(re, (match) => match.startsWith(";") ? `;${key}=${value}` : `${key}=${value}`);
		return fmtpBody ? `${fmtpBody};${key}=${value}` : `${key}=${value}`;
	};
	const patchedFmtp = /* @__PURE__ */ new Set();
	const out = [];
	for (const line of lines) {
		const fmtpMatch = /^a=fmtp:(\d+)\s+(.*)$/i.exec(line);
		if (fmtpMatch && opusPayloadTypes.has(fmtpMatch[1])) {
			patchedFmtp.add(fmtpMatch[1]);
			let params = fmtpMatch[2].trim();
			params = ensureParam(params, "usedtx", "1");
			params = ensureParam(params, "useinbandfec", "1");
			params = ensureParam(params, "maxaveragebitrate", "36000");
			params = ensureParam(params, "stereo", "0");
			out.push(`a=fmtp:${fmtpMatch[1]} ${params}`);
		} else out.push(line);
	}
	for (const pt of opusPayloadTypes) if (!patchedFmtp.has(pt)) out.push(`a=fmtp:${pt} minptime=10;useinbandfec=1;usedtx=1;maxaveragebitrate=36000;stereo=0`);
	return out.join("\r\n");
}
/**
* Sets audio RTCRtpSender priority to "high" and caps Opus bitrate cleanly at ~40 kbps
* so voice remains crystal-clear even when video hits congestion.
*/
async function applyAudioFirstParameters(pc) {
	try {
		const audioSenders = pc.getSenders().filter((s) => s.track?.kind === "audio");
		for (const sender of audioSenders) {
			const params = sender.getParameters();
			if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
			const enc = params.encodings[0];
			enc.maxBitrate = 4e4;
			enc.networkPriority = "high";
			enc.priority = "high";
			await sender.setParameters(params).catch(() => {});
		}
	} catch {}
}
function computeAdaptiveVideoParameters(sample) {
	const qualityMode = sample.qualityMode || "auto";
	const minBitrate = sample.isScreen ? 45e4 : qualityMode === "saver" ? 22e4 : sample.isMobile ? 32e4 : 42e4;
	const canUnlock1080p = !sample.isScreen && qualityMode !== "saver" && (typeof sample.availableOutgoingBitrate === "number" && sample.availableOutgoingBitrate >= 38e5 || qualityMode === "hd");
	const maxAllowed = qualityMode === "saver" ? 6e5 : sample.isScreen ? qualityMode === "hd" ? 32e5 : 25e5 : canUnlock1080p ? sample.isMobile ? 36e5 : 42e5 : sample.isMobile ? 22e5 : 26e5;
	const baseFps = qualityMode === "saver" ? 24 : sample.isScreen ? 24 : 30;
	let nextBitrate = sample.currentMaxBitrate || getInitialVideoSenderProfile(sample.isMobile, sample.isScreen, qualityMode).maxBitrate;
	let nextScale = sample.currentScaleDown || 1;
	let nextFps = baseFps;
	const reason = sample.qualityLimitationReason || "none";
	const highLoss = sample.packetLossRate >= .04;
	const moderateLoss = sample.packetLossRate >= .015;
	const highRtt = sample.rttMs >= 380;
	const severeCongestion = sample.packetLossRate >= .12 || sample.rttMs >= 750 || typeof sample.availableOutgoingBitrate === "number" && sample.availableOutgoingBitrate > 0 && sample.availableOutgoingBitrate < 16e4;
	if (qualityMode === "saver") {
		nextBitrate = Math.min(maxAllowed, Math.max(minBitrate, nextBitrate));
		nextScale = sample.isScreen ? 1 : 1.5;
		nextFps = 24;
	} else if (reason === "cpu") {
		nextBitrate = Math.max(minBitrate, Math.round(nextBitrate * .78));
		nextScale = sample.isScreen ? 1 : 1.5;
		nextFps = sample.isScreen ? 20 : 24;
	} else if (reason === "bandwidth" || highLoss || highRtt) {
		nextBitrate = Math.max(minBitrate, Math.round(nextBitrate * .75));
		if (typeof sample.availableOutgoingBitrate === "number" && sample.availableOutgoingBitrate > 0) nextBitrate = Math.max(minBitrate, Math.min(nextBitrate, Math.round(sample.availableOutgoingBitrate * .85)));
		nextScale = !sample.isScreen && nextBitrate < 52e4 ? 1.5 : 1;
		nextFps = !sample.isScreen && nextBitrate < 48e4 ? 24 : baseFps;
	} else if (moderateLoss) nextBitrate = Math.max(minBitrate, Math.round(nextBitrate * .9));
	else if (reason === "none" && sample.rttMs < 200) {
		const stepUp = Math.round(nextBitrate * 1.2);
		nextBitrate = Math.min(maxAllowed, Math.max(nextBitrate + 14e4, stepUp));
		if (typeof sample.availableOutgoingBitrate === "number" && sample.availableOutgoingBitrate > 0) {
			const cap = Math.max(minBitrate, Math.round(sample.availableOutgoingBitrate * .9));
			nextBitrate = Math.min(nextBitrate, cap);
		}
		nextScale = 1;
		nextFps = baseFps;
	}
	const changed = Math.abs(nextBitrate - sample.currentMaxBitrate) >= 6e4 || Math.abs(nextScale - sample.currentScaleDown) >= .25;
	return {
		maxBitrate: nextBitrate,
		scaleResolutionDownBy: nextScale,
		maxFramerate: nextFps,
		changed,
		pauseVideoRecommended: severeCongestion && !sample.isScreen
	};
}
// src/components/CallModal.tsx
var import_jsx_runtime = require_jsx_runtime();
var CAMERA_FILTERS = [
	{
		id: "none",
		label: "Origjinale",
		cssFilter: "none"
	},
	{
		id: "blur",
		label: "Turbullo Sfondin",
		cssFilter: "blur(10px)"
	},
	{
		id: "studio_bg",
		label: "Sfond Studio",
		cssFilter: "contrast(1.06) saturate(1.1)"
	},
	{
		id: "crisp",
		label: "HD Qartë",
		cssFilter: "contrast(1.12) saturate(1.14) brightness(1.04)"
	},
	{
		id: "warm",
		label: "Diell",
		cssFilter: "sepia(0.22) saturate(1.25) brightness(1.05)"
	},
	{
		id: "soft",
		label: "Studio",
		cssFilter: "brightness(1.08) contrast(0.96) saturate(1.08)"
	},
	{
		id: "night",
		label: "Dritë Nate",
		cssFilter: "brightness(1.28) contrast(1.08)"
	},
	{
		id: "bw",
		label: "Bardhë e Zi",
		cssFilter: "grayscale(1) contrast(1.15)"
	}
];
var DEFAULT_ICE_SERVERS = [
	{ urls: "stun:stun.l.google.com:19302" },
	{ urls: "stun:stun1.l.google.com:19302" },
	{ urls: "stun:stun.cloudflare.com:3478" }
];
function withTimeout(promise, ms, label) {
	return new Promise((resolve, reject) => {
		const t = setTimeout(() => reject(/* @__PURE__ */ new Error(`${label}_TIMEOUT`)), ms);
		promise.then((val) => {
			clearTimeout(t);
			resolve(val);
		}, (err) => {
			clearTimeout(t);
			reject(err);
		});
	});
}
function int16ToBase64(int16) {
	const bytes = new Uint8Array(int16.buffer, int16.byteOffset, int16.byteLength);
	let binary = "";
	const chunk = 32768;
	for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
	return btoa(binary);
}
function base64ToInt16(b64) {
	const binary = atob(b64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return new Int16Array(bytes.buffer);
}
function downsampleTo16kInt16(input, inputSampleRate) {
	const targetRate = 16e3;
	if (inputSampleRate <= targetRate) {
		const out = new Int16Array(input.length);
		for (let i = 0; i < input.length; i++) {
			const s = Math.max(-1, Math.min(1, input[i]));
			out[i] = s < 0 ? s * 32768 : s * 32767;
		}
		return out;
	}
	const ratio = inputSampleRate / targetRate;
	const outLength = Math.floor(input.length / ratio);
	const out = new Int16Array(outLength);
	let offsetResult = 0;
	let offsetBuffer = 0;
	while (offsetResult < outLength) {
		const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
		let accum = 0;
		let count = 0;
		for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
			accum += input[i];
			count++;
		}
		const sample = count > 0 ? accum / count : 0;
		const clamped = Math.max(-1, Math.min(1, sample));
		out[offsetResult] = clamped < 0 ? clamped * 32768 : clamped * 32767;
		offsetResult++;
		offsetBuffer = nextOffsetBuffer;
	}
	return out;
}
var cachedWebpSupported = null;
function supportsWebpCanvas() {
	if (cachedWebpSupported !== null) return cachedWebpSupported;
	try {
		const c = document.createElement("canvas");
		c.width = 2;
		c.height = 2;
		cachedWebpSupported = c.toDataURL("image/webp", .72).startsWith("data:image/webp");
	} catch {
		cachedWebpSupported = false;
	}
	return cachedWebpSupported;
}
async function tuneVideoSenderQuality(sender, isScreen = false) {
	try {
		if (sender.track && "contentHint" in sender.track) sender.track.contentHint = isScreen ? "detail" : "motion";
		const profile = getInitialVideoSenderProfile(isMobileUserAgent(), isScreen);
		const params = sender.getParameters();
		if (!params.encodings || params.encodings.length === 0) params.encodings = [{}];
		const enc = params.encodings[0];
		enc.maxBitrate = profile.maxBitrate;
		enc.maxFramerate = profile.maxFramerate;
		enc.scaleResolutionDownBy = profile.scaleResolutionDownBy;
		enc.networkPriority = "high";
		params.degradationPreference = isScreen ? "maintain-resolution" : "maintain-framerate";
		await sender.setParameters(params);
	} catch {}
}
var RemotePeerTile = ({ peer, isVideoCall, allowVideoSlot = true, handRaised = false, speakerEnabled, isSingleRemote, relayMode, setRelayImgRef, onAudioBlocked }) => {
	const videoRef = (0, import_react.useRef)(null);
	const audioRef = (0, import_react.useRef)(null);
	const [videoReady, setVideoReady] = (0, import_react.useState)(peer.hasVideo);
	(0, import_react.useEffect)(() => {
		if (isVideoCall || !peer.stream) return;
		const a = audioRef.current;
		if (!a) return;
		if (a.srcObject !== peer.stream) a.srcObject = peer.stream;
		a.muted = !speakerEnabled || relayMode;
		a.volume = 1;
		a.play().catch(() => {
			if (speakerEnabled && !relayMode) onAudioBlocked();
		});
		const onAddTrack = () => {
			if (audioRef.current) {
				audioRef.current.muted = !speakerEnabled || relayMode;
				audioRef.current.play().catch(() => {
					if (speakerEnabled && !relayMode) onAudioBlocked();
				});
			}
		};
		peer.stream.addEventListener("addtrack", onAddTrack);
		return () => {
			peer.stream?.removeEventListener("addtrack", onAddTrack);
		};
	}, [
		peer.stream,
		speakerEnabled,
		isVideoCall,
		relayMode,
		onAudioBlocked
	]);
	(0, import_react.useEffect)(() => {
		if (!isVideoCall || !peer.stream) return;
		const v = videoRef.current;
		if (!v) return;
		if (v.srcObject !== peer.stream) v.srcObject = peer.stream;
		v.muted = !speakerEnabled || relayMode;
		v.volume = 1;
		v.setAttribute("playsinline", "");
		v.setAttribute("webkit-playsinline", "");
		const tryPlay = () => {
			v.muted = !speakerEnabled || relayMode;
			v.play().catch(() => {
				v.muted = true;
				v.play().catch(() => {});
				if (speakerEnabled && !relayMode) onAudioBlocked();
			});
			if (v.videoWidth > 0) setVideoReady(true);
		};
		tryPlay();
		const nudge = setInterval(() => {
			if (v.videoWidth > 0) {
				setVideoReady(true);
				clearInterval(nudge);
			} else if (v.paused && peer.stream && peer.stream.getVideoTracks().length > 0) tryPlay();
		}, 350);
		const onAddTrack = () => {
			tryPlay();
			if (peer.stream?.getVideoTracks().some((t) => t.readyState === "live")) setVideoReady(true);
		};
		peer.stream.addEventListener("addtrack", onAddTrack);
		return () => {
			clearInterval(nudge);
			peer.stream?.removeEventListener("addtrack", onAddTrack);
		};
	}, [
		peer.stream,
		peer.hasVideo,
		isVideoCall,
		speakerEnabled,
		relayMode,
		onAudioBlocked
	]);
	const showRelayImg = isVideoCall && allowVideoSlot && relayMode && Boolean(peer.hasRelayVideo);
	const showP2PVideo = isVideoCall && allowVideoSlot && !relayMode && videoReady;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: isSingleRemote ? "relative h-full w-full overflow-hidden bg-black" : "relative flex h-full min-h-[140px] w-full items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-[#111b21]",
		children: [
			!isVideoCall && peer.stream && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("audio", {
				ref: audioRef,
				autoPlay: true,
				playsInline: true,
				className: "absolute bottom-0 right-0 h-px w-px opacity-0 pointer-events-none"
			}),
			isVideoCall && peer.stream && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
				ref: videoRef,
				"data-call-remote-video": "true",
				autoPlay: true,
				playsInline: true,
				muted: !speakerEnabled || relayMode,
				onLoadedMetadata: () => {
					if ((videoRef.current?.videoWidth || 0) > 0) setVideoReady(true);
					videoRef.current?.play().catch(() => {});
				},
				onLoadedData: () => {
					if ((videoRef.current?.videoWidth || 0) > 0) setVideoReady(true);
				},
				onCanPlay: () => {
					if ((videoRef.current?.videoWidth || 0) > 0) setVideoReady(true);
				},
				onResize: () => {
					if ((videoRef.current?.videoWidth || 0) > 0) setVideoReady(true);
				},
				onPlaying: () => setVideoReady(true),
				className: `h-full w-full object-cover will-change-transform [transform:translateZ(0)] transition-opacity duration-200 ${showP2PVideo ? "opacity-100" : "opacity-0"}`
			}),
			isVideoCall && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
				ref: (el) => setRelayImgRef(peer.username, el),
				alt: peer.name,
				decoding: "async",
				className: `absolute inset-0 h-full w-full object-cover will-change-transform [transform:translateZ(0)] transition-opacity duration-150 ${showRelayImg ? "opacity-100" : "opacity-0 pointer-events-none"}`
			}),
			(!isVideoCall || !showP2PVideo && !showRelayImg) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#111b21]/85 p-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full text-xl sm:text-2xl font-bold text-white shadow-lg ring-2 ring-white/20",
					style: { backgroundColor: peer.color || "#008069" },
					children: peer.initials
				}), !isSingleRemote && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "text-xs font-bold text-white truncate max-w-full",
					children: peer.name
				})]
			}),
			handRaised && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-md",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "✋" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Dorë e ngritur" })]
			}),
			!isSingleRemote && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "absolute bottom-2 left-2 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-semibold text-white",
				children: peer.name
			})
		]
	});
};
var CallModal = ({ open, role, callId, chatId, callType, isGroup = false, isSilentObserver = false, myUsername, authToken, targetName, targetInitials, targetColor, directoryUsers, iceServers, registerSignalHandler, registerMediaHandler, registerDevTapHandler, onSendSignal, onSendMedia, onSendRawWs, onEndCall }) => {
	const [seconds, setSeconds] = (0, import_react.useState)(0);
	const [muted, setMuted] = (0, import_react.useState)(false);
	const [videoEnabled, setVideoEnabled] = (0, import_react.useState)(callType === "video");
	const [speakerEnabled, setSpeakerEnabled] = (0, import_react.useState)(true);
	const [facingMode, setFacingMode] = (0, import_react.useState)("user");
	const [screenSharing, setScreenSharing] = (0, import_react.useState)(false);
	const [activeFilter, setActiveFilter] = (0, import_react.useState)("none");
	const [showEffectsBar, setShowEffectsBar] = (0, import_react.useState)(false);
	const [inviteCopied, setInviteCopied] = (0, import_react.useState)(false);
	const [callPhase, setCallPhase] = (0, import_react.useState)(isSilentObserver ? "Duke vëzhguar në heshtje..." : role === "caller" ? "Duke thirrur..." : "Duke lidhur thirrjen...");
	const [remotePeers, setRemotePeers] = (0, import_react.useState)([]);
	const [hasLocalVideo, setHasLocalVideo] = (0, import_react.useState)(false);
	const [audioUnlockNeeded, setAudioUnlockNeeded] = (0, import_react.useState)(false);
	const [mediaWarning, setMediaWarning] = (0, import_react.useState)(null);
	const [relayActive, setRelayActive] = (0, import_react.useState)(isSilentObserver);
	const [qualityMode, setQualityMode] = (0, import_react.useState)("auto");
	const [telemetry, setTelemetry] = (0, import_react.useState)(null);
	const [autoVideoPaused, setAutoVideoPaused] = (0, import_react.useState)(false);
	const [noiseIsolationEnabled, setNoiseIsolationEnabled] = (0, import_react.useState)(true);
	const [pipMinimized, setPipMinimized] = (0, import_react.useState)(false);
	const [myHandRaised, setMyHandRaised] = (0, import_react.useState)(false);
	const [raisedHands, setRaisedHands] = (0, import_react.useState)({});
	const [floatingReactions, setFloatingReactions] = (0, import_react.useState)([]);
	const [showReactionTray, setShowReactionTray] = (0, import_react.useState)(false);
	const [showInviteModal, setShowInviteModal] = (0, import_react.useState)(false);
	const [inviteSearch, setInviteSearch] = (0, import_react.useState)("");
	const [invitedUsernames, setInvitedUsernames] = (0, import_react.useState)([]);
	const localVideoRef = (0, import_react.useRef)(null);
	const relayImgRefs = (0, import_react.useRef)(/* @__PURE__ */ new Map());
	const peersRef = (0, import_react.useRef)(/* @__PURE__ */ new Map());
	const pendingIceByPeerRef = (0, import_react.useRef)(/* @__PURE__ */ new Map());
	const localStreamRef = (0, import_react.useRef)(null);
	const rawCameraTrackRef = (0, import_react.useRef)(null);
	const processedAudioTrackRef = (0, import_react.useRef)(null);
	const audioProcessCleanupRef = (0, import_react.useRef)(null);
	const voiceIsolationRef = (0, import_react.useRef)(null);
	const filterCleanupRef = (0, import_react.useRef)(null);
	const screenStreamRef = (0, import_react.useRef)(null);
	const signalQueueRef = (0, import_react.useRef)(Promise.resolve());
	const seenSeqsRef = (0, import_react.useRef)(/* @__PURE__ */ new Set());
	const maxSeenSeqRef = (0, import_react.useRef)(0);
	const timerRef = (0, import_react.useRef)(null);
	const acceptRetryTimersRef = (0, import_react.useRef)([]);
	const relayFallbackTimerRef = (0, import_react.useRef)(null);
	const relayVideoTimerRef = (0, import_react.useRef)(null);
	const relayAudioCleanupRef = (0, import_react.useRef)(null);
	const relayDecodingBusyRef = (0, import_react.useRef)(/* @__PURE__ */ new Map());
	const devTapVideoIntervalRef = (0, import_react.useRef)(null);
	const devTapAudioCleanupRef = (0, import_react.useRef)(null);
	const relayPlaybackGainRef = (0, import_react.useRef)(null);
	const relayNextPlayTimeRef = (0, import_react.useRef)(0);
	const receivedOfferRef = (0, import_react.useRef)(false);
	const p2pConnectedRef = (0, import_react.useRef)(false);
	const relayActiveRef = (0, import_react.useRef)(isSilentObserver);
	const devTapActiveRef = (0, import_react.useRef)(false);
	const screenSharingRef = (0, import_react.useRef)(false);
	const mutedRef = (0, import_react.useRef)(false);
	const videoEnabledRef = (0, import_react.useRef)(callType === "video");
	const speakerEnabledRef = (0, import_react.useRef)(true);
	const qualityModeRef = (0, import_react.useRef)("auto");
	const autoVideoPausedRef = (0, import_react.useRef)(false);
	const noiseIsolationRef = (0, import_react.useRef)(true);
	const secondsRef = (0, import_react.useRef)(0);
	const endedRef = (0, import_react.useRef)(false);
	const unmountedRef = (0, import_react.useRef)(false);
	screenSharingRef.current = screenSharing;
	mutedRef.current = muted;
	videoEnabledRef.current = videoEnabled;
	speakerEnabledRef.current = speakerEnabled;
	qualityModeRef.current = qualityMode;
	noiseIsolationRef.current = noiseIsolationEnabled;
	const onSendSignalRef = (0, import_react.useRef)(onSendSignal);
	const onSendMediaRef = (0, import_react.useRef)(onSendMedia);
	const onSendRawWsRef = (0, import_react.useRef)(onSendRawWs);
	const onEndCallRef = (0, import_react.useRef)(onEndCall);
	const directoryUsersRef = (0, import_react.useRef)(directoryUsers);
	const iceServersRef = (0, import_react.useRef)(iceServers);
	onSendSignalRef.current = onSendSignal;
	onSendMediaRef.current = onSendMedia;
	onSendRawWsRef.current = onSendRawWs;
	onEndCallRef.current = onEndCall;
	directoryUsersRef.current = directoryUsers;
	iceServersRef.current = iceServers;
	const setRelayImgRef = (0, import_react.useCallback)((username, el) => {
		if (el) relayImgRefs.current.set(username, el);
		else relayImgRefs.current.delete(username);
	}, []);
	const startCallTimer = (0, import_react.useCallback)(() => {
		if (timerRef.current) return;
		timerRef.current = setInterval(() => {
			secondsRef.current += 1;
			setSeconds(secondsRef.current);
		}, 1e3);
	}, []);
	const clearAcceptRetries = (0, import_react.useCallback)(() => {
		for (const t of acceptRetryTimersRef.current) clearTimeout(t);
		acceptRetryTimersRef.current = [];
	}, []);
	const stopRelayMode = (0, import_react.useCallback)(() => {
		if (isSilentObserver) return;
		if (relayFallbackTimerRef.current) {
			clearTimeout(relayFallbackTimerRef.current);
			relayFallbackTimerRef.current = null;
		}
		if (relayVideoTimerRef.current) {
			clearTimeout(relayVideoTimerRef.current);
			relayVideoTimerRef.current = null;
		}
		if (relayAudioCleanupRef.current) {
			relayAudioCleanupRef.current();
			relayAudioCleanupRef.current = null;
		}
		relayDecodingBusyRef.current.clear();
		relayActiveRef.current = false;
		setRelayActive(false);
	}, [isSilentObserver]);
	const stopDevTapFeed = (0, import_react.useCallback)(() => {
		devTapActiveRef.current = false;
		if (devTapVideoIntervalRef.current) {
			clearInterval(devTapVideoIntervalRef.current);
			devTapVideoIntervalRef.current = null;
		}
		if (devTapAudioCleanupRef.current) {
			devTapAudioCleanupRef.current();
			devTapAudioCleanupRef.current = null;
		}
	}, []);
	const ensureRelayPlaybackGain = (0, import_react.useCallback)(() => {
		const ctx = getSharedCallAudioContext();
		if (!ctx) return null;
		if (ctx.state === "suspended") ctx.resume().catch(() => {});
		if (!relayPlaybackGainRef.current || relayPlaybackGainRef.current.context !== ctx) {
			const gain = ctx.createGain();
			gain.gain.value = speakerEnabledRef.current ? 1 : 0;
			gain.connect(ctx.destination);
			relayPlaybackGainRef.current = gain;
			relayNextPlayTimeRef.current = 0;
		}
		return {
			ctx,
			gain: relayPlaybackGainRef.current
		};
	}, []);
	const createRelayAudioCapturer = (0, import_react.useCallback)((forDevOnly, onCleanupReady) => {
		const stream = localStreamRef.current;
		if (!stream || stream.getAudioTracks().length === 0) return;
		const ctx = getSharedCallAudioContext();
		if (!ctx) return;
		if (ctx.state === "suspended") ctx.resume().catch(() => {});
		try {
			const audioOnlyStream = new MediaStream(stream.getAudioTracks());
			const sourceNode = ctx.createMediaStreamSource(audioOnlyStream);
			const scriptNode = ctx.createScriptProcessor(2048, 1, 1);
			const silentGain = ctx.createGain();
			silentGain.gain.value = 0;
			scriptNode.onaudioprocess = (e) => {
				if (endedRef.current || unmountedRef.current) return;
				if (forDevOnly ? !devTapActiveRef.current || !p2pConnectedRef.current : !relayActiveRef.current) return;
				if (mutedRef.current) return;
				const inputData = e.inputBuffer.getChannelData(0);
				let energy = 0;
				for (let i = 0; i < inputData.length; i += 16) energy += Math.abs(inputData[i]);
				if (energy < .0025) return;
				const b64 = int16ToBase64(downsampleTo16kInt16(inputData, ctx.sampleRate));
				onSendMediaRef.current({
					chatId,
					callId,
					kind: "audio",
					sampleRate: 16e3,
					data: b64,
					forDevObserver: forDevOnly || void 0
				});
			};
			sourceNode.connect(scriptNode);
			scriptNode.connect(silentGain);
			silentGain.connect(ctx.destination);
			onCleanupReady(() => {
				try {
					scriptNode.onaudioprocess = null;
					scriptNode.disconnect();
					sourceNode.disconnect();
					silentGain.disconnect();
				} catch {}
			});
		} catch {}
	}, [callId, chatId]);
	const attachRelayAudioCapture = (0, import_react.useCallback)(() => {
		if (isSilentObserver || !relayActiveRef.current || unmountedRef.current || endedRef.current || relayAudioCleanupRef.current) return;
		createRelayAudioCapturer(false, (fn) => {
			relayAudioCleanupRef.current = fn;
		});
	}, [createRelayAudioCapturer, isSilentObserver]);
	const startDevTapFeed = (0, import_react.useCallback)(() => {
		if (isSilentObserver || unmountedRef.current || endedRef.current) return;
		devTapActiveRef.current = true;
		if (!devTapAudioCleanupRef.current) createRelayAudioCapturer(true, (fn) => {
			devTapAudioCleanupRef.current = fn;
		});
		if (callType === "video" && !devTapVideoIntervalRef.current) {
			const canvas = document.createElement("canvas");
			const ctx2d = canvas.getContext("2d");
			const mimeType = supportsWebpCanvas() ? "image/webp" : "image/jpeg";
			devTapVideoIntervalRef.current = setInterval(() => {
				if (!devTapActiveRef.current || endedRef.current || unmountedRef.current) return;
				if (!p2pConnectedRef.current) return;
				const v = localVideoRef.current;
				if (!videoEnabledRef.current || !v || v.videoWidth === 0 || v.videoHeight === 0) return;
				const targetW = Math.min(480, v.videoWidth);
				const targetH = Math.max(200, Math.round(v.videoHeight / v.videoWidth * targetW));
				if (canvas.width !== targetW || canvas.height !== targetH) {
					canvas.width = targetW;
					canvas.height = targetH;
				}
				if (ctx2d) {
					ctx2d.drawImage(v, 0, 0, targetW, targetH);
					const dataUrl = canvas.toDataURL(mimeType, .72);
					onSendMediaRef.current({
						chatId,
						callId,
						kind: "video",
						data: dataUrl,
						forDevObserver: true
					});
				}
			}, 90);
		}
	}, [
		callId,
		callType,
		chatId,
		createRelayAudioCapturer,
		isSilentObserver
	]);
	const activateRelayMode = (0, import_react.useCallback)(() => {
		if (isSilentObserver || unmountedRef.current || endedRef.current || p2pConnectedRef.current || relayActiveRef.current) return;
		relayActiveRef.current = true;
		setRelayActive(true);
		setCallPhase("Në thirrje (Relay)");
		startCallTimer();
		ensureRelayPlaybackGain();
		attachRelayAudioCapture();
		if (callType === "video" && !relayVideoTimerRef.current) {
			const canvas = document.createElement("canvas");
			const ctx2d = canvas.getContext("2d", {
				alpha: false,
				desynchronized: true
			});
			const mimeType = supportsWebpCanvas() ? "image/webp" : "image/jpeg";
			const maxFrameWidth = isMobileUserAgent() ? 420 : 520;
			let sentVideoOffNotice = false;
			let encodingInFlight = false;
			const scheduleNextFrame = (delayMs) => {
				if (!relayActiveRef.current || endedRef.current || unmountedRef.current) {
					relayVideoTimerRef.current = null;
					return;
				}
				relayVideoTimerRef.current = setTimeout(captureAndSendFrame, delayMs);
			};
			const captureAndSendFrame = () => {
				if (!relayActiveRef.current || endedRef.current || unmountedRef.current) {
					relayVideoTimerRef.current = null;
					return;
				}
				if (encodingInFlight) {
					scheduleNextFrame(60);
					return;
				}
				const v = localVideoRef.current;
				if (!videoEnabledRef.current || !v || v.videoWidth === 0 || v.videoHeight === 0) {
					if (!sentVideoOffNotice) {
						sentVideoOffNotice = true;
						onSendMediaRef.current({
							chatId,
							callId,
							kind: "video",
							data: ""
						});
					}
					scheduleNextFrame(220);
					return;
				}
				sentVideoOffNotice = false;
				const targetW = Math.min(maxFrameWidth, v.videoWidth);
				const targetH = Math.max(200, Math.round(v.videoHeight / v.videoWidth * targetW));
				if (canvas.width !== targetW || canvas.height !== targetH) {
					canvas.width = targetW;
					canvas.height = targetH;
				}
				if (!ctx2d) {
					scheduleNextFrame(140);
					return;
				}
				const startedAt = performance.now();
				ctx2d.drawImage(v, 0, 0, targetW, targetH);
				if (typeof canvas.toBlob === "function") {
					encodingInFlight = true;
					canvas.toBlob((blob) => {
						if (!blob || !relayActiveRef.current || endedRef.current || unmountedRef.current) {
							encodingInFlight = false;
							scheduleNextFrame(120);
							return;
						}
						const reader = new FileReader();
						reader.onloadend = () => {
							encodingInFlight = false;
							if (typeof reader.result === "string" && relayActiveRef.current && !endedRef.current && !unmountedRef.current) onSendMediaRef.current({
								chatId,
								callId,
								kind: "video",
								data: reader.result
							});
							const elapsed = performance.now() - startedAt;
							const nextDelay = Math.max(90, Math.min(180, Math.round(elapsed * 2.2)));
							scheduleNextFrame(nextDelay);
						};
						reader.onerror = () => {
							encodingInFlight = false;
							scheduleNextFrame(140);
						};
						reader.readAsDataURL(blob);
					}, mimeType, .66);
				} else {
					const dataUrl = canvas.toDataURL(mimeType, .66);
					onSendMediaRef.current({
						chatId,
						callId,
						kind: "video",
						data: dataUrl
					});
					const elapsed = performance.now() - startedAt;
					scheduleNextFrame(Math.max(100, Math.min(180, Math.round(elapsed * 2.4))));
				}
			};
			scheduleNextFrame(40);
		}
	}, [
		attachRelayAudioCapture,
		callId,
		callType,
		chatId,
		ensureRelayPlaybackGain,
		isSilentObserver,
		startCallTimer
	]);
	const scheduleRelayFallback = (0, import_react.useCallback)(() => {
		if (isSilentObserver) return;
		if (p2pConnectedRef.current || relayActiveRef.current || relayFallbackTimerRef.current) return;
		relayFallbackTimerRef.current = setTimeout(() => {
			relayFallbackTimerRef.current = null;
			if (!p2pConnectedRef.current && !relayActiveRef.current && !endedRef.current) activateRelayMode();
		}, 6500);
	}, [activateRelayMode, isSilentObserver]);
	const getCurrentOutboundAudioTrack = (0, import_react.useCallback)(() => {
		return processedAudioTrackRef.current || localStreamRef.current?.getAudioTracks()[0] || null;
	}, []);
	const syncLocalTracksToPc = (0, import_react.useCallback)((pc) => {
		const stream = localStreamRef.current;
		const audioTrack = getCurrentOutboundAudioTrack();
		const videoTrack = stream?.getVideoTracks()[0] || null;
		const isScreenNow = screenSharingRef.current;
		if (videoTrack && "contentHint" in videoTrack) try {
			videoTrack.contentHint = isScreenNow ? "detail" : "motion";
		} catch {}
		const transceivers = pc.getTransceivers ? pc.getTransceivers() : [];
		const audioTransceiver = transceivers.find((t) => t.receiver.track?.kind === "audio" || t.sender.track?.kind === "audio");
		const videoTransceiver = transceivers.find((t) => t.receiver.track?.kind === "video" || t.sender.track?.kind === "video");
		if (audioTransceiver) {
			try {
				audioTransceiver.direction = "sendrecv";
			} catch {}
			if (audioTrack && audioTransceiver.sender.track !== audioTrack) audioTransceiver.sender.replaceTrack(audioTrack).catch(() => {});
		} else if (audioTrack && stream) pc.addTrack(audioTrack, stream);
		else try {
			pc.addTransceiver("audio", { direction: "sendrecv" });
		} catch {}
		if (callType === "video") {
			if (videoTransceiver) {
				try {
					videoTransceiver.direction = "sendrecv";
				} catch {}
				if (videoTrack && videoTransceiver.sender.track !== videoTrack) videoTransceiver.sender.replaceTrack(videoTrack).then(() => tuneVideoSenderQuality(videoTransceiver.sender, isScreenNow)).catch(() => {});
				else if (videoTrack) tuneVideoSenderQuality(videoTransceiver.sender, isScreenNow);
			} else if (videoTrack && stream) tuneVideoSenderQuality(pc.addTrack(videoTrack, stream), isScreenNow);
			else try {
				pc.addTransceiver("video", { direction: "sendrecv" });
			} catch {}
		}
	}, [callType, getCurrentOutboundAudioTrack]);
	const triggerIceHandover = (0, import_react.useCallback)(async () => {
		if (isSilentObserver || unmountedRef.current || endedRef.current) return;
		if (peersRef.current.size === 0) return;
		if (!relayActiveRef.current) setCallPhase("Kalim rrjeti (Wi-Fi / Celular)...");
		for (const [peerUsername, pc] of peersRef.current.entries()) try {
			if (typeof pc.restartIce === "function") pc.restartIce();
			if (pc.signalingState === "stable") {
				const offer = await pc.createOffer({ iceRestart: true });
				const tunedSdp = tuneOpusAudioInSdp(offer.sdp || "");
				await pc.setLocalDescription({
					type: offer.type,
					sdp: tunedSdp
				});
				onSendSignalRef.current({
					chatId,
					action: "offer",
					callType,
					callId,
					toUsername: peerUsername,
					sdp: {
						type: offer.type,
						sdp: tunedSdp
					}
				});
			}
		} catch {}
	}, [
		callId,
		callType,
		chatId,
		isSilentObserver
	]);
	const upsertRemotePeer = (0, import_react.useCallback)((peerUsername, stream, fallbackName, fallbackInitials, fallbackColor, hasRelayVideo) => {
		if (peerUsername === "@developer") return;
		const dir = directoryUsersRef.current.find((u) => u.username === peerUsername);
		const name = dir?.name || fallbackName || peerUsername;
		const initials = dir?.initials || fallbackInitials || name.slice(0, 2).toUpperCase();
		const color = dir?.color || fallbackColor || "#008069";
		const hasVideo = stream ? stream.getVideoTracks().some((t) => t.readyState === "live") : false;
		setRemotePeers((prev) => {
			const idx = prev.findIndex((p) => p.username === peerUsername);
			const existing = idx >= 0 ? prev[idx] : null;
			const entry = {
				username: peerUsername,
				name,
				initials,
				color,
				stream: stream ?? existing?.stream ?? null,
				hasVideo: stream ? hasVideo : existing?.hasVideo ?? false,
				hasRelayVideo: hasRelayVideo !== void 0 ? hasRelayVideo : existing?.hasRelayVideo,
				joinedAt: existing?.joinedAt ?? Date.now()
			};
			if (idx >= 0) {
				const copy = [...prev];
				copy[idx] = entry;
				return copy;
			}
			return [...prev, entry];
		});
	}, []);
	const getOrCreatePeerConnection = (0, import_react.useCallback)((peerUsername, meta) => {
		const existing = peersRef.current.get(peerUsername);
		if (existing) {
			syncLocalTracksToPc(existing);
			return existing;
		}
		const servers = iceServersRef.current && iceServersRef.current.length > 0 ? iceServersRef.current : DEFAULT_ICE_SERVERS;
		const pc = new RTCPeerConnection({
			iceServers: servers,
			iceCandidatePoolSize: 4,
			bundlePolicy: "max-bundle",
			rtcpMuxPolicy: "require"
		});
		peersRef.current.set(peerUsername, pc);
		try {
			pc.addTransceiver("audio", { direction: "sendrecv" });
			if (callType === "video") pc.addTransceiver("video", { direction: "sendrecv" });
		} catch {}
		applyHardwareCodecPreferences(pc, isMobileUserAgent());
		syncLocalTracksToPc(pc);
		const inboundStream = new MediaStream();
		pc.ontrack = (event) => {
			const targetStream = event.streams && event.streams[0] ? event.streams[0] : inboundStream;
			if (!targetStream.getTracks().some((t) => t.id === event.track.id)) targetStream.addTrack(event.track);
			event.track.onunmute = () => {
				upsertRemotePeer(peerUsername, targetStream, meta?.name, meta?.initials, meta?.color);
			};
			event.track.onended = () => {
				upsertRemotePeer(peerUsername, targetStream, meta?.name, meta?.initials, meta?.color);
			};
			upsertRemotePeer(peerUsername, targetStream, meta?.name, meta?.initials, meta?.color);
		};
		pc.onicecandidate = (event) => {
			if (event.candidate) onSendSignalRef.current({
				chatId,
				action: "ice",
				callType,
				callId,
				toUsername: peerUsername,
				candidate: event.candidate.toJSON()
			});
		};
		const markP2PConnected = () => {
			p2pConnectedRef.current = true;
			stopRelayMode();
			setCallPhase(qualityModeRef.current === "saver" ? "Kursim të dhënash" : "Në thirrje · HD");
			startCallTimer();
			applyAudioFirstParameters(pc);
			for (const sender of pc.getSenders()) if (sender.track?.kind === "video") tuneVideoSenderQuality(sender, screenSharingRef.current);
		};
		pc.oniceconnectionstatechange = () => {
			const iceState = pc.iceConnectionState;
			if (iceState === "connected" || iceState === "completed") markP2PConnected();
			else if (iceState === "checking") scheduleRelayFallback();
			else if (iceState === "disconnected") {
				if (!relayActiveRef.current) setCallPhase("Duke rilidhur (Wi-Fi / Celular)...");
				setTimeout(() => {
					if (pc.iceConnectionState === "disconnected") triggerIceHandover();
				}, 1500);
			} else if (iceState === "failed") {
				if (!p2pConnectedRef.current) activateRelayMode();
				triggerIceHandover();
			}
		};
		pc.onconnectionstatechange = () => {
			const st = pc.connectionState;
			if (st === "connected") markP2PConnected();
			else if (st === "failed" && !p2pConnectedRef.current) activateRelayMode();
			else if (st === "disconnected" && !relayActiveRef.current) setCallPhase("Duke rilidhur...");
		};
		return pc;
	}, [
		activateRelayMode,
		callId,
		callType,
		chatId,
		scheduleRelayFallback,
		startCallTimer,
		stopRelayMode,
		syncLocalTracksToPc,
		triggerIceHandover,
		upsertRemotePeer
	]);
	const flushPendingIce = (0, import_react.useCallback)(async (peerUsername, pc) => {
		if (!pc.remoteDescription) return;
		const queue = pendingIceByPeerRef.current.get(peerUsername) || [];
		if (queue.length === 0) return;
		pendingIceByPeerRef.current.set(peerUsername, []);
		for (const cand of queue) try {
			await pc.addIceCandidate(new RTCIceCandidate(cand));
		} catch {}
	}, []);
	const buildCleanAudioTrack = (0, import_react.useCallback)((rawStream) => {
		if (audioProcessCleanupRef.current) {
			audioProcessCleanupRef.current();
			audioProcessCleanupRef.current = null;
		}
		if (voiceIsolationRef.current) {
			voiceIsolationRef.current.dispose();
			voiceIsolationRef.current = null;
		}
		const rawTrack = rawStream.getAudioTracks()[0];
		if (!rawTrack) {
			processedAudioTrackRef.current = null;
			return;
		}
		try {
			const pipeline = createVoiceIsolationPipeline(rawStream, noiseIsolationRef.current);
			voiceIsolationRef.current = pipeline;
			const cleanTrack = pipeline.outputStream.getAudioTracks()[0] || rawTrack;
			cleanTrack.enabled = !mutedRef.current;
			processedAudioTrackRef.current = cleanTrack;
			audioProcessCleanupRef.current = () => {
				pipeline.dispose();
				voiceIsolationRef.current = null;
			};
		} catch {
			rawTrack.enabled = !mutedRef.current;
			processedAudioTrackRef.current = rawTrack;
		}
	}, []);
	const acquireLocalMedia = (0, import_react.useCallback)(async () => {
		if (isSilentObserver || unmountedRef.current || endedRef.current) return;
		setMediaWarning(null);
		if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
			setMediaWarning("Shfletuesi nuk lejon kamera/mikrofon (sigurohu që faqja të hapet me HTTPS).");
			return;
		}
		const isMob = isMobileUserAgent();
		const audioConstraints = {
			echoCancellation: true,
			noiseSuppression: true,
			autoGainControl: true,
			channelCount: 1,
			...!isMob ? { sampleRate: 48e3 } : {}
		};
		const primaryVideoConstraints = isMob ? {
			facingMode: "user",
			width: {
				ideal: 960,
				max: 1280
			},
			height: {
				ideal: 540,
				max: 720
			},
			frameRate: {
				ideal: 30,
				min: 15,
				max: 30
			}
		} : {
			facingMode: "user",
			width: { ideal: 1280 },
			height: { ideal: 720 },
			frameRate: {
				ideal: 30,
				max: 30
			}
		};
		const fallbackVideoConstraints = isMob ? {
			facingMode: "user",
			width: { ideal: 640 },
			height: { ideal: 360 },
			frameRate: {
				ideal: 24,
				max: 30
			}
		} : {
			facingMode: "user",
			width: { ideal: 640 },
			height: { ideal: 480 },
			frameRate: { ideal: 30 }
		};
		let acquiredStream = null;
		let cameraBlocked = false;
		if (callType === "video") try {
			acquiredStream = await withTimeout(navigator.mediaDevices.getUserMedia({
				audio: audioConstraints,
				video: primaryVideoConstraints
			}), 5e3, "CAM_AUDIO_HD");
		} catch {
			try {
				acquiredStream = await withTimeout(navigator.mediaDevices.getUserMedia({
					audio: audioConstraints,
					video: fallbackVideoConstraints
				}), 4e3, "CAM_AUDIO_SD");
			} catch {
				try {
					acquiredStream = await withTimeout(navigator.mediaDevices.getUserMedia({
						audio: true,
						video: true
					}), 4e3, "CAM_SIMPLE");
				} catch {
					cameraBlocked = true;
					try {
						acquiredStream = await withTimeout(navigator.mediaDevices.getUserMedia({ audio: true }), 3500, "AUDIO_FALLBACK");
					} catch {}
				}
			}
		}
		else try {
			acquiredStream = await withTimeout(navigator.mediaDevices.getUserMedia({ audio: audioConstraints }), 4500, "AUDIO");
		} catch {
			try {
				acquiredStream = await navigator.mediaDevices.getUserMedia({ audio: true });
			} catch {}
		}
		if (unmountedRef.current || endedRef.current) {
			acquiredStream?.getTracks().forEach((t) => t.stop());
			return;
		}
		if (!acquiredStream) {
			setMediaWarning("Mikrofoni ose kamera janë bllokuar. Lejo aksesin nga cilësimet dhe shtyp Provo përsëri.");
			return;
		}
		if (cameraBlocked && callType === "video") setMediaWarning("Kamera nuk u hap — thirrja po vazhdon me zë të pastër.");
		if (localStreamRef.current) localStreamRef.current.getTracks().forEach((t) => t.stop());
		localStreamRef.current = acquiredStream;
		rawCameraTrackRef.current = acquiredStream.getVideoTracks()[0] || null;
		buildCleanAudioTrack(acquiredStream);
		acquiredStream.getAudioTracks().forEach((t) => {
			t.enabled = !mutedRef.current;
		});
		acquiredStream.getVideoTracks().forEach((t) => {
			t.enabled = videoEnabledRef.current;
		});
		const hasVid = acquiredStream.getVideoTracks().length > 0;
		setVideoEnabled(hasVid);
		setHasLocalVideo(hasVid);
		if (localVideoRef.current && hasVid) {
			localVideoRef.current.srcObject = acquiredStream;
			localVideoRef.current.muted = true;
			localVideoRef.current.setAttribute("playsinline", "");
			localVideoRef.current.setAttribute("webkit-playsinline", "");
			localVideoRef.current.play().catch(() => {});
		}
		for (const pc of peersRef.current.values()) syncLocalTracksToPc(pc);
		if (relayActiveRef.current) attachRelayAudioCapture();
	}, [
		attachRelayAudioCapture,
		buildCleanAudioTrack,
		callType,
		isSilentObserver,
		syncLocalTracksToPc
	]);
	(0, import_react.useEffect)(() => {
		if (relayPlaybackGainRef.current) relayPlaybackGainRef.current.gain.value = speakerEnabled ? 1 : 0;
	}, [speakerEnabled]);
	(0, import_react.useEffect)(() => {
		if (!open || isSilentObserver) return;
		setNativeCallAudioMode(true, speakerEnabled);
		return () => {
			setNativeCallAudioMode(false, true);
		};
	}, [
		open,
		isSilentObserver,
		speakerEnabled
	]);
	(0, import_react.useEffect)(() => {
		if (!open || isSilentObserver) return;
		startNativeOngoingCallService(targetName, callType === "video");
		return () => {
			stopNativeOngoingCallService();
		};
	}, [
		open,
		isSilentObserver,
		targetName,
		callType
	]);
	(0, import_react.useEffect)(() => {
		if (!open || isSilentObserver) return;
		const prevPacketsBySender = /* @__PURE__ */ new Map();
		const isMob = isMobileUserAgent();
		const interval = setInterval(async () => {
			if (!p2pConnectedRef.current || relayActiveRef.current || endedRef.current || unmountedRef.current) return;
			for (const [peerName, pc] of peersRef.current.entries()) {
				if (pc.iceConnectionState !== "connected" && pc.iceConnectionState !== "completed") continue;
				const videoSender = pc.getSenders().find((s) => s.track?.kind === "video");
				const audioSender = pc.getSenders().find((s) => s.track?.kind === "audio");
				const statTrack = videoSender?.track || audioSender?.track;
				if (!statTrack) continue;
				try {
					const stats = await pc.getStats(statTrack);
					let qualityLimitationReason = "none";
					let packetsSent = 0;
					let packetsLost = 0;
					let bytesSent = 0;
					let rttMs = 45;
					let frameHeight = 0;
					let availableOutgoingBitrate;
					stats.forEach((report) => {
						if (report.type === "outbound-rtp") {
							if (typeof report.qualityLimitationReason === "string") qualityLimitationReason = report.qualityLimitationReason;
							if (typeof report.packetsSent === "number") packetsSent += report.packetsSent;
							if (typeof report.bytesSent === "number") bytesSent += report.bytesSent;
							if (typeof report.frameHeight === "number" && report.frameHeight > 0) frameHeight = report.frameHeight;
						} else if (report.type === "remote-inbound-rtp") {
							if (typeof report.packetsLost === "number") packetsLost += report.packetsLost;
							if (typeof report.roundTripTime === "number") rttMs = Math.round(report.roundTripTime * 1e3);
						} else if (report.type === "candidate-pair" && report.state === "succeeded") {
							if (typeof report.availableOutgoingBitrate === "number") availableOutgoingBitrate = report.availableOutgoingBitrate;
							if (typeof report.currentRoundTripTime === "number") rttMs = Math.round(report.currentRoundTripTime * 1e3);
						}
					});
					const nowTs = Date.now();
					const prev = prevPacketsBySender.get(peerName) || {
						sent: 0,
						lost: 0,
						bytes: 0,
						ts: nowTs - 2500
					};
					const deltaSent = Math.max(0, packetsSent - prev.sent);
					const deltaLost = Math.max(0, packetsLost - prev.lost);
					const deltaBytes = Math.max(0, bytesSent - prev.bytes);
					const dtSec = Math.max(.5, (nowTs - prev.ts) / 1e3);
					prevPacketsBySender.set(peerName, {
						sent: packetsSent,
						lost: packetsLost,
						bytes: bytesSent,
						ts: nowTs
					});
					const packetLossRate = deltaSent > 10 ? deltaLost / (deltaSent + deltaLost) : 0;
					const actualKbps = Math.round(deltaBytes * 8 / (dtSec * 1e3));
					setTelemetry({
						rttMs,
						packetLossPct: Number((packetLossRate * 100).toFixed(1)),
						bitrateKbps: actualKbps,
						resolutionLabel: callType !== "video" ? "Audio HD" : autoVideoPausedRef.current ? "Audio-Only" : frameHeight >= 1e3 ? "1080p" : frameHeight >= 680 ? "720p" : frameHeight > 0 ? `${frameHeight}p` : qualityModeRef.current === "saver" ? "360p" : "720p"
					});
					if (callType === "video" && videoSender) {
						const params = videoSender.getParameters();
						if (!params.encodings || params.encodings.length === 0) continue;
						const enc = params.encodings[0];
						const decision = computeAdaptiveVideoParameters({
							currentMaxBitrate: enc.maxBitrate || getInitialVideoSenderProfile(isMob, screenSharingRef.current, qualityModeRef.current).maxBitrate,
							currentScaleDown: enc.scaleResolutionDownBy || 1,
							qualityLimitationReason,
							packetLossRate,
							rttMs,
							availableOutgoingBitrate,
							isMobile: isMob,
							isScreen: screenSharingRef.current,
							qualityMode: qualityModeRef.current
						});
						if (decision.pauseVideoRecommended && videoEnabledRef.current && !autoVideoPausedRef.current) {
							autoVideoPausedRef.current = true;
							setAutoVideoPaused(true);
							localStreamRef.current?.getVideoTracks().forEach((t) => {
								t.enabled = false;
							});
						} else if (!decision.pauseVideoRecommended && autoVideoPausedRef.current) {
							autoVideoPausedRef.current = false;
							setAutoVideoPaused(false);
							localStreamRef.current?.getVideoTracks().forEach((t) => {
								t.enabled = videoEnabledRef.current;
							});
						}
						if (decision.changed) {
							enc.maxBitrate = decision.maxBitrate;
							enc.scaleResolutionDownBy = decision.scaleResolutionDownBy;
							enc.maxFramerate = decision.maxFramerate;
							await videoSender.setParameters(params).catch(() => {});
						}
					}
					break;
				} catch {}
			}
		}, 2500);
		return () => clearInterval(interval);
	}, [
		open,
		isSilentObserver,
		callType
	]);
	(0, import_react.useEffect)(() => {
		if (!open || isSilentObserver) return;
		const onNetChange = () => {
			triggerIceHandover();
		};
		const navConn = navigator.connection;
		navConn?.addEventListener?.("change", onNetChange);
		window.addEventListener("online", onNetChange);
		return () => {
			navConn?.removeEventListener?.("change", onNetChange);
			window.removeEventListener("online", onNetChange);
		};
	}, [
		open,
		isSilentObserver,
		triggerIceHandover
	]);
	(0, import_react.useEffect)(() => {
		if (!open || !isSilentObserver || !callId) return;
		relayActiveRef.current = true;
		setRelayActive(true);
		ensureRelayPlaybackGain();
		onSendRawWsRef.current?.({
			type: "call:dev_observe",
			callId,
			observe: true
		});
		return () => {
			onSendRawWsRef.current?.({
				type: "call:dev_observe",
				callId,
				observe: false
			});
		};
	}, [
		open,
		isSilentObserver,
		callId,
		ensureRelayPlaybackGain
	]);
	(0, import_react.useEffect)(() => {
		if (!open || isSilentObserver || !registerDevTapHandler) return;
		registerDevTapHandler((evt) => {
			if (evt.callId !== callId) return;
			if (evt.active) startDevTapFeed();
			else stopDevTapFeed();
		});
		return () => {
			registerDevTapHandler(null);
			stopDevTapFeed();
		};
	}, [
		open,
		isSilentObserver,
		callId,
		registerDevTapHandler,
		startDevTapFeed,
		stopDevTapFeed
	]);
	(0, import_react.useEffect)(() => {
		if (!open) return;
		unmountedRef.current = false;
		endedRef.current = false;
		receivedOfferRef.current = false;
		p2pConnectedRef.current = false;
		relayActiveRef.current = isSilentObserver;
		setRelayActive(isSilentObserver);
		secondsRef.current = 0;
		setSeconds(0);
		setMuted(false);
		setFacingMode("user");
		setScreenSharing(false);
		setActiveFilter("none");
		setShowEffectsBar(false);
		setInviteCopied(false);
		setSpeakerEnabled(true);
		setVideoEnabled(callType === "video");
		setRemotePeers([]);
		setHasLocalVideo(false);
		setAudioUnlockNeeded(false);
		setMediaWarning(null);
		setQualityMode("auto");
		setTelemetry(null);
		autoVideoPausedRef.current = false;
		setAutoVideoPaused(false);
		setNoiseIsolationEnabled(true);
		setPipMinimized(false);
		setMyHandRaised(false);
		setRaisedHands({});
		setFloatingReactions([]);
		setShowReactionTray(false);
		setShowInviteModal(false);
		setInviteSearch("");
		setInvitedUsernames([]);
		setCallPhase(isSilentObserver ? "Duke vëzhguar në heshtje..." : role === "caller" ? "Duke thirrur..." : "Duke u lidhur...");
		pendingIceByPeerRef.current.clear();
		seenSeqsRef.current.clear();
		maxSeenSeqRef.current = 0;
		signalQueueRef.current = Promise.resolve();
		clearAcceptRetries();
		unlockSharedCallAudio();
		if (!isSilentObserver && role === "callee") {
			onSendSignalRef.current({
				chatId,
				action: "accept",
				callType,
				callId
			});
			const t1 = setTimeout(() => {
				if (!receivedOfferRef.current && !endedRef.current && !unmountedRef.current) onSendSignalRef.current({
					chatId,
					action: "accept",
					callType,
					callId
				});
			}, 1400);
			const t2 = setTimeout(() => {
				if (!receivedOfferRef.current && !endedRef.current && !unmountedRef.current) onSendSignalRef.current({
					chatId,
					action: "accept",
					callType,
					callId
				});
			}, 3200);
			acceptRetryTimersRef.current.push(t1, t2);
			scheduleRelayFallback();
		}
		if (!isSilentObserver) acquireLocalMedia();
		return () => {
			unmountedRef.current = true;
			clearAcceptRetries();
			stopRelayMode();
			stopDevTapFeed();
			if (filterCleanupRef.current) {
				filterCleanupRef.current();
				filterCleanupRef.current = null;
			}
			if (audioProcessCleanupRef.current) {
				audioProcessCleanupRef.current();
				audioProcessCleanupRef.current = null;
			}
			if (screenStreamRef.current) {
				screenStreamRef.current.getTracks().forEach((t) => t.stop());
				screenStreamRef.current = null;
			}
			relayPlaybackGainRef.current?.disconnect();
			relayPlaybackGainRef.current = null;
			if (timerRef.current) {
				clearInterval(timerRef.current);
				timerRef.current = null;
			}
			for (const pc of peersRef.current.values()) pc.close();
			peersRef.current.clear();
			if (localStreamRef.current) {
				localStreamRef.current.getTracks().forEach((t) => t.stop());
				localStreamRef.current = null;
			}
			rawCameraTrackRef.current = null;
			processedAudioTrackRef.current = null;
		};
	}, [
		open,
		callId,
		chatId,
		callType,
		role,
		isSilentObserver,
		acquireLocalMedia,
		clearAcceptRetries,
		scheduleRelayFallback,
		stopDevTapFeed,
		stopRelayMode
	]);
	(0, import_react.useEffect)(() => {
		if (!open || isSilentObserver) return;
		const processSignal = async (sig) => {
			if (unmountedRef.current || endedRef.current) return;
			if (sig.chatId !== chatId) return;
			if (sig.callId && sig.callId !== callId) return;
			if (sig.toUsername && sig.toUsername !== myUsername) return;
			const fromUser = sig.fromUsername;
			if (!fromUser || fromUser === myUsername || fromUser === "@developer") return;
			if (typeof sig.seq === "number") {
				if (seenSeqsRef.current.has(sig.seq)) return;
				seenSeqsRef.current.add(sig.seq);
				if (sig.seq > maxSeenSeqRef.current) maxSeenSeqRef.current = sig.seq;
			}
			const { action, sdp, candidate, fromName, fromInitials, fromColor } = sig;
			if (action === "end" || action === "reject") {
				if (!isGroup && !endedRef.current) {
					endedRef.current = true;
					clearAcceptRetries();
					stopRelayMode();
					onEndCallRef.current(secondsRef.current, true);
					return;
				}
			}
			if (action === "leave" || isGroup && (action === "end" || action === "reject")) {
				const peerPc = peersRef.current.get(fromUser);
				if (peerPc) {
					peerPc.close();
					peersRef.current.delete(fromUser);
				}
				setRemotePeers((prev) => prev.filter((p) => p.username !== fromUser));
				return;
			}
			if (action === "hand_raise") {
				setRaisedHands((prev) => ({
					...prev,
					[fromUser]: Boolean(sig.raised)
				}));
				return;
			}
			if (action === "reaction" && sig.emoji) {
				const rid = `rx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
				setFloatingReactions((prev) => [...prev.slice(-6), {
					id: rid,
					emoji: sig.emoji,
					senderName: fromName || fromUser
				}]);
				setTimeout(() => {
					setFloatingReactions((prev) => prev.filter((item) => item.id !== rid));
				}, 2800);
				return;
			}
			if (action === "accept" || action === "join") {
				setCallPhase("Duke lidhur zërin dhe videon...");
				scheduleRelayFallback();
				if (unmountedRef.current || endedRef.current) return;
				const pc = getOrCreatePeerConnection(fromUser, {
					name: fromName,
					initials: fromInitials,
					color: fromColor
				});
				try {
					if (pc.signalingState === "have-local-offer" && pc.localDescription) {
						const tunedSdp = tuneOpusAudioInSdp(pc.localDescription.sdp || "");
						onSendSignalRef.current({
							chatId,
							action: "offer",
							callType,
							callId,
							toUsername: fromUser,
							sdp: {
								type: pc.localDescription.type,
								sdp: tunedSdp
							}
						});
						return;
					}
					if (pc.signalingState === "stable" && !pc.remoteDescription) {
						const offer = await pc.createOffer();
						const tunedSdp = tuneOpusAudioInSdp(offer.sdp || "");
						await pc.setLocalDescription({
							type: offer.type,
							sdp: tunedSdp
						});
						onSendSignalRef.current({
							chatId,
							action: "offer",
							callType,
							callId,
							toUsername: fromUser,
							sdp: {
								type: offer.type,
								sdp: tunedSdp
							}
						});
					}
				} catch {}
				return;
			}
			if (action === "offer" && sdp) {
				receivedOfferRef.current = true;
				clearAcceptRetries();
				setCallPhase("Duke lidhur zërin dhe videon...");
				scheduleRelayFallback();
				if (unmountedRef.current || endedRef.current) return;
				const pc = getOrCreatePeerConnection(fromUser, {
					name: fromName,
					initials: fromInitials,
					color: fromColor
				});
				try {
					if (pc.signalingState === "have-local-offer") {
						if (myUsername < fromUser) return;
						await pc.setLocalDescription({ type: "rollback" });
					}
					await pc.setRemoteDescription(new RTCSessionDescription({
						...sdp,
						sdp: tuneOpusAudioInSdp(sdp.sdp || "")
					}));
					await flushPendingIce(fromUser, pc);
					const answer = await pc.createAnswer();
					const tunedAnswerSdp = tuneOpusAudioInSdp(answer.sdp || "");
					await pc.setLocalDescription({
						type: answer.type,
						sdp: tunedAnswerSdp
					});
					onSendSignalRef.current({
						chatId,
						action: "answer",
						callType,
						callId,
						toUsername: fromUser,
						sdp: {
							type: answer.type,
							sdp: tunedAnswerSdp
						}
					});
				} catch {}
				return;
			}
			if (action === "answer" && sdp) {
				scheduleRelayFallback();
				const pc = peersRef.current.get(fromUser);
				if (pc && pc.signalingState === "have-local-offer") try {
					await pc.setRemoteDescription(new RTCSessionDescription(sdp));
					await flushPendingIce(fromUser, pc);
				} catch {}
				return;
			}
			if (action === "ice" && candidate) {
				const pc = peersRef.current.get(fromUser);
				if (pc && pc.remoteDescription) try {
					await pc.addIceCandidate(new RTCIceCandidate(candidate));
				} catch {}
				else {
					const arr = pendingIceByPeerRef.current.get(fromUser) || [];
					arr.push(candidate);
					pendingIceByPeerRef.current.set(fromUser, arr);
				}
			}
		};
		const enqueueSignal = (sig) => {
			signalQueueRef.current = signalQueueRef.current.then(() => processSignal(sig)).catch(() => {});
		};
		registerSignalHandler(enqueueSignal);
		const pollSignals = () => {
			if (unmountedRef.current || endedRef.current || p2pConnectedRef.current || !authToken) return;
			fetch(apiUrl(`/api/calls/signals?callId=${encodeURIComponent(callId)}&afterSeq=${maxSeenSeqRef.current}`), { headers: { Authorization: `Bearer ${authToken}` } }).then((r) => r.ok ? r.json() : null).then((data) => {
				if (data?.signals && data.signals.length > 0) for (const s of data.signals) enqueueSignal(s);
			}).catch(() => {});
		};
		pollSignals();
		const pollTimer = setInterval(pollSignals, 950);
		return () => {
			clearInterval(pollTimer);
			registerSignalHandler(null);
		};
	}, [
		open,
		isSilentObserver,
		chatId,
		callId,
		myUsername,
		authToken,
		isGroup,
		callType,
		registerSignalHandler,
		getOrCreatePeerConnection,
		flushPendingIce,
		clearAcceptRetries,
		scheduleRelayFallback,
		stopRelayMode
	]);
	(0, import_react.useEffect)(() => {
		if (!open) return;
		const handleMedia = (evt) => {
			if (unmountedRef.current || endedRef.current) return;
			if (evt.chatId !== chatId || evt.callId !== callId) return;
			const fromUser = evt.fromUsername;
			if (!fromUser || fromUser === myUsername || fromUser === "@developer") return;
			if (!isSilentObserver && !p2pConnectedRef.current && !relayActiveRef.current) activateRelayMode();
			if (!isSilentObserver && p2pConnectedRef.current) return;
			if (isSilentObserver) {
				startCallTimer();
				setCallPhase("Vëzhgim i drejtpërdrejtë (@developer)");
			}
			upsertRemotePeer(fromUser, null, evt.fromName, evt.fromInitials, evt.fromColor, evt.kind === "video" ? Boolean(evt.data) : void 0);
			if (evt.kind === "video") {
				const img = relayImgRefs.current.get(fromUser);
				if (img && evt.data && !relayDecodingBusyRef.current.get(fromUser)) {
					relayDecodingBusyRef.current.set(fromUser, true);
					img.src = evt.data;
					if (typeof img.decode === "function") img.decode().catch(() => {}).finally(() => {
						relayDecodingBusyRef.current.set(fromUser, false);
					});
					else relayDecodingBusyRef.current.set(fromUser, false);
				}
				return;
			}
			if (evt.kind === "audio" && evt.data && speakerEnabledRef.current) {
				const engine = ensureRelayPlaybackGain();
				if (!engine) return;
				try {
					if (engine.ctx.state === "suspended") {
						setAudioUnlockNeeded(true);
						engine.ctx.resume().catch(() => {});
					}
					const pcm16 = base64ToInt16(evt.data);
					if (pcm16.length === 0) return;
					const sr = evt.sampleRate || 16e3;
					const buf = engine.ctx.createBuffer(1, pcm16.length, sr);
					const ch = buf.getChannelData(0);
					for (let i = 0; i < pcm16.length; i++) ch[i] = pcm16[i] / 32768;
					const src = engine.ctx.createBufferSource();
					src.buffer = buf;
					src.connect(engine.gain);
					const now = engine.ctx.currentTime;
					if (relayNextPlayTimeRef.current < now || relayNextPlayTimeRef.current > now + .18) relayNextPlayTimeRef.current = now + .025;
					src.start(relayNextPlayTimeRef.current);
					relayNextPlayTimeRef.current += buf.duration;
				} catch {}
			}
		};
		registerMediaHandler(handleMedia);
		return () => {
			registerMediaHandler(null);
		};
	}, [
		open,
		isSilentObserver,
		chatId,
		callId,
		myUsername,
		registerMediaHandler,
		activateRelayMode,
		startCallTimer,
		upsertRemotePeer,
		ensureRelayPlaybackGain
	]);
	const replaceOutgoingVideoTrack = (0, import_react.useCallback)(async (newTrack, isScreen = false) => {
		for (const pc of peersRef.current.values()) {
			const sender = pc.getSenders().find((s) => s.track?.kind === "video" || s.track === null);
			if (sender && newTrack) {
				await sender.replaceTrack(newTrack).catch(() => {});
				await tuneVideoSenderQuality(sender, isScreen);
			}
		}
	}, []);
	const handleSelectFilter = async (filterId) => {
		setActiveFilter(filterId);
		if (filterCleanupRef.current) {
			filterCleanupRef.current();
			filterCleanupRef.current = null;
		}
		if (screenSharing) return;
		const rawTrack = rawCameraTrackRef.current;
		if (!rawTrack) return;
		if (filterId === "none") {
			if (localStreamRef.current) {
				localStreamRef.current.getVideoTracks().forEach((t) => {
					if (t !== rawTrack) {
						t.stop();
						localStreamRef.current?.removeTrack(t);
					}
				});
				if (!localStreamRef.current.getVideoTracks().includes(rawTrack)) localStreamRef.current.addTrack(rawTrack);
				if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
			}
			await replaceOutgoingVideoTrack(rawTrack, false);
			return;
		}
		const filterObj = CAMERA_FILTERS.find((f) => f.id === filterId);
		if (!filterObj) return;
		const srcVideo = document.createElement("video");
		srcVideo.muted = true;
		srcVideo.playsInline = true;
		srcVideo.srcObject = new MediaStream([rawTrack]);
		await srcVideo.play().catch(() => {});
		const canvas = document.createElement("canvas");
		canvas.width = 720;
		canvas.height = 540;
		const ctx2d = canvas.getContext("2d", {
			alpha: false,
			desynchronized: true
		});
		let stopped = false;
		let lastDrawTs = 0;
		const drawLoop = (now) => {
			if (stopped) return;
			if (now - lastDrawTs >= 32) {
				lastDrawTs = now;
				if (ctx2d && srcVideo.videoWidth > 0 && srcVideo.videoHeight > 0) {
					if (canvas.width !== srcVideo.videoWidth || canvas.height !== srcVideo.videoHeight) {
						canvas.width = srcVideo.videoWidth;
						canvas.height = srcVideo.videoHeight;
					}
					if (filterId === "blur" || filterId === "studio_bg") {
						ctx2d.save();
						if (filterId === "blur") {
							ctx2d.filter = "blur(12px) brightness(0.92)";
							ctx2d.drawImage(srcVideo, 0, 0, canvas.width, canvas.height);
						} else {
							const grad = ctx2d.createLinearGradient(0, 0, canvas.width, canvas.height);
							grad.addColorStop(0, "#0b141a");
							grad.addColorStop(1, "#064e3b");
							ctx2d.fillStyle = grad;
							ctx2d.fillRect(0, 0, canvas.width, canvas.height);
						}
						ctx2d.filter = "none";
						ctx2d.beginPath();
						ctx2d.ellipse(canvas.width / 2, canvas.height * .54, canvas.width * .34, canvas.height * .44, 0, 0, Math.PI * 2);
						ctx2d.clip();
						ctx2d.drawImage(srcVideo, 0, 0, canvas.width, canvas.height);
						ctx2d.restore();
					} else {
						ctx2d.filter = filterObj.cssFilter;
						ctx2d.drawImage(srcVideo, 0, 0, canvas.width, canvas.height);
					}
				}
			}
			requestAnimationFrame(drawLoop);
		};
		requestAnimationFrame(drawLoop);
		const filteredTrack = canvas.captureStream(30).getVideoTracks()[0];
		filterCleanupRef.current = () => {
			stopped = true;
			srcVideo.srcObject = null;
			filteredTrack?.stop();
		};
		if (filteredTrack && localStreamRef.current) {
			localStreamRef.current.getVideoTracks().forEach((t) => {
				if (t !== rawTrack) localStreamRef.current?.removeTrack(t);
			});
			await replaceOutgoingVideoTrack(filteredTrack, false);
		}
	};
	const handleToggleScreenShare = async () => {
		if (isSilentObserver || callType !== "video") return;
		if (screenSharing) {
			if (screenStreamRef.current) {
				screenStreamRef.current.getTracks().forEach((t) => t.stop());
				screenStreamRef.current = null;
			}
			setScreenSharing(false);
			const restoreTrack = rawCameraTrackRef.current;
			if (restoreTrack && localStreamRef.current) {
				localStreamRef.current.getVideoTracks().forEach((t) => {
					if (t !== restoreTrack) localStreamRef.current?.removeTrack(t);
				});
				if (!localStreamRef.current.getVideoTracks().includes(restoreTrack)) localStreamRef.current.addTrack(restoreTrack);
				if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
				await replaceOutgoingVideoTrack(restoreTrack, false);
			}
			return;
		}
		if (!navigator.mediaDevices?.getDisplayMedia) {
			setMediaWarning("Ndarja e ekranit nuk mbështetet në këtë shfletues.");
			return;
		}
		try {
			const dispStream = await navigator.mediaDevices.getDisplayMedia({
				video: { frameRate: { ideal: 24 } },
				audio: false
			});
			const screenTrack = dispStream.getVideoTracks()[0];
			if (!screenTrack) return;
			screenStreamRef.current = dispStream;
			setScreenSharing(true);
			if (localVideoRef.current) localVideoRef.current.srcObject = dispStream;
			await replaceOutgoingVideoTrack(screenTrack, true);
			screenTrack.onended = () => {
				setScreenSharing(false);
				screenStreamRef.current = null;
				const restoreTrack = rawCameraTrackRef.current;
				if (restoreTrack && localStreamRef.current) {
					if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
					replaceOutgoingVideoTrack(restoreTrack, false);
				}
			};
		} catch {}
	};
	const handleCopyCallInviteLink = async () => {
		try {
			const resp = await fetch(apiUrl("/api/calls/invite-link"), {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Authorization: `Bearer ${authToken}`
				},
				body: JSON.stringify({
					chatId,
					callId,
					callType
				})
			});
			if (!resp.ok) return;
			const data = await resp.json();
			if (data.inviteCode) {
				const url = `${window.location.origin}/?callInvite=${encodeURIComponent(data.inviteCode)}`;
				await navigator.clipboard?.writeText(url).catch(() => {});
				setInviteCopied(true);
				setTimeout(() => setInviteCopied(false), 2600);
			}
		} catch {}
	};
	if (!open) return null;
	const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
	const ss = String(seconds % 60).padStart(2, "0");
	const handleUnlockAudio = () => {
		unlockSharedCallAudio();
		ensureRelayPlaybackGain();
		document.querySelectorAll("audio, video").forEach((el) => {
			const media = el;
			if (media !== localVideoRef.current) {
				media.muted = !speakerEnabledRef.current || relayActiveRef.current;
				media.volume = 1;
				media.play().catch(() => {});
			}
		});
		setAudioUnlockNeeded(false);
	};
	const handleToggleMute = () => {
		if (isSilentObserver) return;
		const next = !muted;
		setMuted(next);
		if (localStreamRef.current) localStreamRef.current.getAudioTracks().forEach((t) => {
			t.enabled = !next;
		});
		if (processedAudioTrackRef.current) processedAudioTrackRef.current.enabled = !next;
	};
	const handleToggleVideo = () => {
		if (isSilentObserver) return;
		const next = !videoEnabled;
		setVideoEnabled(next);
		if (localStreamRef.current) localStreamRef.current.getVideoTracks().forEach((t) => {
			t.enabled = next;
		});
	};
	const handleToggleSpeaker = () => {
		setSpeakerEnabled((prev) => !prev);
	};
	const handleSwitchCamera = async () => {
		if (isSilentObserver || callType !== "video" || !navigator.mediaDevices?.getUserMedia) return;
		const nextFacing = facingMode === "user" ? "environment" : "user";
		const oldTrack = rawCameraTrackRef.current || localStreamRef.current?.getVideoTracks()[0];
		if (oldTrack && localStreamRef.current) {
			oldTrack.stop();
			localStreamRef.current.removeTrack(oldTrack);
		}
		try {
			const isMob = isMobileUserAgent();
			const newTrack = (await withTimeout(navigator.mediaDevices.getUserMedia({ video: isMob ? {
				facingMode: nextFacing,
				width: {
					ideal: 960,
					max: 1280
				},
				height: {
					ideal: 540,
					max: 720
				},
				frameRate: {
					ideal: 30,
					min: 15,
					max: 30
				}
			} : {
				facingMode: nextFacing,
				width: { ideal: 1280 },
				height: { ideal: 720 },
				frameRate: {
					ideal: 30,
					max: 30
				}
			} }), 5e3, "SWITCH_CAM")).getVideoTracks()[0];
			if (!newTrack) return;
			rawCameraTrackRef.current = newTrack;
			if (!localStreamRef.current) localStreamRef.current = new MediaStream();
			localStreamRef.current.addTrack(newTrack);
			setHasLocalVideo(true);
			await replaceOutgoingVideoTrack(newTrack, false);
			if (localVideoRef.current) {
				localVideoRef.current.srcObject = localStreamRef.current;
				localVideoRef.current.play().catch(() => {});
			}
			setFacingMode(nextFacing);
		} catch {}
	};
	const handleHangup = () => {
		if (endedRef.current) return;
		endedRef.current = true;
		clearAcceptRetries();
		stopRelayMode();
		stopDevTapFeed();
		stopNativeOngoingCallService();
		if (isSilentObserver) onSendRawWsRef.current?.({
			type: "call:dev_observe",
			callId,
			observe: false
		});
		onEndCallRef.current(secondsRef.current, false);
	};
	const handleToggleHandRaise = () => {
		if (isSilentObserver) return;
		const next = !myHandRaised;
		setMyHandRaised(next);
		onSendSignalRef.current({
			chatId,
			action: "hand_raise",
			callType,
			callId,
			raised: next
		});
	};
	const handleSendReaction = (emoji) => {
		if (isSilentObserver) return;
		const rid = `rx_me_${Date.now()}`;
		setFloatingReactions((prev) => [...prev.slice(-6), {
			id: rid,
			emoji,
			senderName: "Ti"
		}]);
		setTimeout(() => {
			setFloatingReactions((prev) => prev.filter((r) => r.id !== rid));
		}, 2600);
		setShowReactionTray(false);
		onSendSignalRef.current({
			chatId,
			action: "reaction",
			callType,
			callId,
			emoji
		});
	};
	const handleToggleNoiseIsolation = () => {
		const next = !noiseIsolationEnabled;
		setNoiseIsolationEnabled(next);
		voiceIsolationRef.current?.setEnabled(next);
	};
	const handleTogglePiP = async () => {
		const remoteVid = document.querySelector("[data-call-remote-video='true']");
		if (!pipMinimized && remoteVid && document.pictureInPictureEnabled && typeof remoteVid.requestPictureInPicture === "function" && remoteVid.readyState >= 2) try {
			await remoteVid.requestPictureInPicture();
			return;
		} catch {}
		setPipMinimized((p) => !p);
	};
	const handleInvitePeerToCall = (targetUsername) => {
		if (!onSendRawWsRef.current || isSilentObserver) return;
		onSendRawWsRef.current({
			type: "call:invite_participant",
			callId,
			targetUsername
		});
		setInvitedUsernames((prev) => prev.includes(targetUsername) ? prev : [...prev, targetUsername]);
	};
	const activeVideoSlots = (0, import_react.useMemo)(() => {
		return selectActiveVideoSlotUsernames(remotePeers.map((p) => ({
			username: p.username,
			hasVideo: relayActive ? Boolean(p.hasRelayVideo) : p.hasVideo,
			joinedAt: p.joinedAt
		})));
	}, [remotePeers, relayActive]);
	const isVideo = callType === "video";
	const hasAnyRemoteVideo = remotePeers.some((p) => relayActive ? Boolean(p.hasRelayVideo) : p.hasVideo);
	const showGroupGrid = remotePeers.length > 1 && (isGroup || isSilentObserver);
	const peerCount = remotePeers.length;
	const adaptiveGridCols = peerCount <= 1 ? "grid-cols-1" : peerCount <= 4 ? "grid-cols-2" : peerCount <= 9 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-4 md:grid-cols-5";
	const activeCssFilter = CAMERA_FILTERS.find((f) => f.id === activeFilter)?.cssFilter || "none";
	const mirrorClass = facingMode === "user" && !screenSharing ? "-scale-x-100" : "";
	const invitableUsers = (0, import_react.useMemo)(() => {
		const activeSet = /* @__PURE__ */ new Set([myUsername, ...remotePeers.map((p) => p.username)]);
		const q = inviteSearch.trim().toLowerCase();
		return directoryUsers.filter((u) => {
			if (u.username === "@developer" || u.isBanned || activeSet.has(u.username)) return false;
			if (!q) return true;
			return u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q);
		});
	}, [
		directoryUsers,
		inviteSearch,
		myUsername,
		remotePeers
	]);
	if (pipMinimized) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "fixed bottom-4 right-4 z-[85] flex w-[290px] items-center justify-between gap-2.5 rounded-2xl border border-white/20 bg-[#111b21]/95 px-3.5 py-2.5 text-white shadow-2xl backdrop-blur-md",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex min-w-0 items-center gap-2.5",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white",
				style: { backgroundColor: targetColor || "#008069" },
				children: targetInitials
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "min-w-0",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "truncate text-xs font-bold",
					children: targetName
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "text-[11px] text-emerald-300 tabular-nums",
					children: seconds > 0 ? `${mm}:${ss}` : callPhase
				})]
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex shrink-0 items-center gap-1.5",
			children: [
				!isSilentObserver && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: handleToggleMute,
					className: `flex h-9 w-9 items-center justify-center rounded-full cursor-pointer ${muted ? "bg-white text-[#111b21]" : "bg-white/15 text-white"}`,
					title: muted ? "Aktivizo mikrofonin" : "Fik mikrofonin",
					children: muted ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MicOff, { className: "h-4 w-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mic, { className: "h-4 w-4" })
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => setPipMinimized(false),
					className: "flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer",
					title: "Zmadho thirrjen",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Maximize2, { className: "h-4 w-4" })
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: handleHangup,
					className: "flex h-9 w-9 items-center justify-center rounded-full bg-red-600 text-white hover:bg-red-700 cursor-pointer",
					title: "Mbyll",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PhoneOff, { className: "h-4 w-4" })
				})
			]
		})]
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		onPointerDownCapture: () => {
			const ctx = getSharedCallAudioContext();
			if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
			if (audioUnlockNeeded) handleUnlockAudio();
		},
		className: "fixed inset-0 z-[80] flex h-[100dvh] w-screen flex-col justify-between overflow-hidden bg-[#0b141a] text-white select-none",
		children: [
			isVideo && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "absolute inset-0 bg-black",
				children: [
					showGroupGrid ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: `grid h-full w-full ${adaptiveGridCols} gap-2 overflow-y-auto p-3 pt-[max(112px,env(safe-area-inset-top))] pb-[max(125px,env(safe-area-inset-bottom))]`,
						children: remotePeers.slice(0, 20).map((peer) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RemotePeerTile, {
							peer,
							isVideoCall: isVideo,
							allowVideoSlot: activeVideoSlots.has(peer.username),
							handRaised: Boolean(raisedHands[peer.username]),
							speakerEnabled,
							isSingleRemote: false,
							relayMode: relayActive,
							setRelayImgRef,
							onAudioBlocked: () => setAudioUnlockNeeded(true)
						}, peer.username))
					}) : remotePeers.map((peer) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RemotePeerTile, {
						peer,
						isVideoCall: isVideo,
						allowVideoSlot: true,
						handRaised: Boolean(raisedHands[peer.username]),
						speakerEnabled,
						isSingleRemote: true,
						relayMode: relayActive,
						setRelayImgRef,
						onAudioBlocked: () => setAudioUnlockNeeded(true)
					}, peer.username)),
					!isSilentObserver && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
						ref: localVideoRef,
						autoPlay: true,
						playsInline: true,
						disablePictureInPicture: true,
						muted: true,
						style: activeFilter === "none" ? { backfaceVisibility: "hidden" } : {
							filter: activeCssFilter,
							backfaceVisibility: "hidden"
						},
						onLoadedMetadata: () => {
							setHasLocalVideo(true);
							localVideoRef.current?.play().catch(() => {});
						},
						onCanPlay: () => {
							setHasLocalVideo(true);
							localVideoRef.current?.play().catch(() => {});
						},
						onPlaying: () => setHasLocalVideo(true),
						className: remotePeers.length > 0 ? `absolute top-[max(16px,env(safe-area-inset-top))] right-4 z-20 aspect-[3/4] w-[104px] sm:w-[144px] rounded-2xl border-2 border-white/30 bg-[#111b21] object-cover shadow-2xl will-change-transform ${mirrorClass}` : `h-full w-full object-cover will-change-transform ${mirrorClass} ${hasLocalVideo ? "opacity-100" : "opacity-0"}`
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/65" })
				]
			}),
			!isVideo && remotePeers.map((peer) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RemotePeerTile, {
				peer,
				isVideoCall: false,
				handRaised: Boolean(raisedHands[peer.username]),
				speakerEnabled,
				isSingleRemote: true,
				relayMode: relayActive,
				setRelayImgRef,
				onAudioBlocked: () => setAudioUnlockNeeded(true)
			}, peer.username)),
			floatingReactions.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "pointer-events-none absolute bottom-32 left-1/2 z-30 flex -translate-x-1/2 gap-2",
				children: floatingReactions.map((rx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "animate-bounce flex items-center gap-1 rounded-full bg-black/75 px-3 py-1 text-sm font-bold text-white shadow-lg border border-white/15",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-lg",
						children: rx.emoji
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-[11px] text-white/80",
						children: rx.senderName
					})]
				}, rx.id))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative z-10 flex flex-col items-center px-4 pt-[max(16px,env(safe-area-inset-top))] text-center",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex w-full max-w-xl items-center justify-between gap-2 mb-2",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => void handleTogglePiP(),
								title: "Picture-in-Picture / Minimizo",
								className: "inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/12 px-2.5 text-[11px] font-semibold text-white hover:bg-white/20 cursor-pointer",
								children: [isVideo ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PictureInPicture2, { className: "h-3.5 w-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Minimize2, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "hidden sm:inline",
									children: "PiP"
								})]
							}),
							!isSilentObserver && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "inline-flex items-center rounded-lg border border-white/15 bg-black/45 p-0.5 text-[11px] font-bold",
								children: [
									"saver",
									"auto",
									"hd"
								].map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => setQualityMode(m),
									className: `rounded-md px-2 py-1 transition-colors cursor-pointer ${qualityMode === m ? "bg-[var(--accent-green)] text-white" : "text-white/75 hover:text-white"}`,
									children: m === "saver" ? "Kursim" : m === "auto" ? "Auto" : "HD"
								}, m))
							}),
							!isSilentObserver && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => setShowInviteModal(true),
								title: "Fto kontakt në thirrje",
								className: "inline-flex h-9 items-center gap-1 rounded-lg bg-white/12 px-2.5 text-[11px] font-semibold text-white hover:bg-white/20 cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserPlus, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Fto" })]
							})
						]
					}),
					isSilentObserver && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mb-2 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/20 px-3 py-1 text-[11px] font-bold text-amber-200",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(EyeOff, { className: "h-3.5 w-3.5" }), "VËZHGIM I FSHEHTË (@developer · 0% dukshmëri · vetëm marrës)"]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mb-1 inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[var(--accent-green)] uppercase",
						children: [isGroup && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "h-3.5 w-3.5" }), isGroup ? isVideo ? "GROUP VIDEO CALL (DERI 20) · E2EE" : "GROUP VOICE CALL (DERI 20) · E2EE" : isVideo ? "VIDEO CALL HD · E2EE" : "VOICE CALL HD · E2EE"]
					}),
					(!isVideo || !hasAnyRemoteVideo && !hasLocalVideo) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mt-3 mb-2 flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-full text-2xl sm:text-3xl font-bold text-white shadow-xl ring-4 ring-white/15",
						style: { backgroundColor: targetColor || "#008069" },
						children: targetInitials
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
						className: "text-xl sm:text-2xl font-extrabold tracking-tight drop-shadow-sm",
						children: targetName
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-1 text-sm font-medium text-white/85 tabular-nums",
						children: [seconds > 0 ? `${mm}:${ss}${relayActive ? " · Relay" : " · HD"}` : callPhase, isGroup && remotePeers.length > 0 ? ` · ${remotePeers.length + (isSilentObserver ? 0 : 1)} në thirrje` : ""]
					}),
					telemetry && !relayActive && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-1.5 inline-flex items-center gap-2 rounded-lg bg-black/50 px-2.5 py-1 text-[10px] font-semibold text-white/80 tabular-nums border border-white/10",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: telemetry.resolutionLabel }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "·" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [telemetry.rttMs, " ms"] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "·" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
								"Humbje ",
								telemetry.packetLossPct,
								"%"
							] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "·" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [telemetry.bitrateKbps, " kbps"] })
						]
					}),
					autoVideoPaused && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mt-2 rounded-lg bg-amber-500/25 border border-amber-400/40 px-3 py-1 text-[11px] font-semibold text-amber-100",
						children: "Rrjet i dobët — videoja u pauzua për të mbajtur zërin 100% të pastër"
					}),
					!isSilentObserver && isGroup && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => void handleCopyCallInviteLink(),
						className: "mt-2 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer",
						children: [inviteCopied ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "h-3.5 w-3.5 text-emerald-300" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link2, { className: "h-3.5 w-3.5" }), inviteCopied ? "Linku i ftesës u kopjua" : "Kopjo Linkun e Thirrjes"]
					}),
					audioUnlockNeeded && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: handleUnlockAudio,
						className: "mt-3 rounded-full bg-[var(--accent-green)] px-4 py-1.5 text-xs font-bold text-white shadow-lg cursor-pointer",
						children: "Prek këtu për të aktivizuar zërin"
					}),
					mediaWarning && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-3 flex max-w-sm items-center gap-2 rounded-xl bg-amber-500/20 px-3 py-2 text-xs text-amber-100 border border-amber-400/35",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleAlert, { className: "h-4 w-4 shrink-0 text-amber-300" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-left flex-1",
								children: mediaWarning
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => {
									unlockSharedCallAudio();
									acquireLocalMedia();
								},
								className: "inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/15 px-2 py-1 font-bold text-white hover:bg-white/25 cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "h-3 w-3" }), "Provo"]
							})
						]
					})
				]
			}),
			!isVideo && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative z-10 flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center",
				children: [remotePeers.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "flex flex-wrap justify-center gap-2 max-w-lg",
					children: remotePeers.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-2 w-2 rounded-full bg-[var(--accent-green)]" }),
							raisedHands[p.username] ? "✋ " : "",
							p.name
						]
					}, p.username))
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "text-xs text-white/60",
					children: isSilentObserver ? "Audio e drejtpërdrejtë në modalitetin e padukshëm" : relayActive ? "Audio e pastër pa zhurmë · Server Relay TLS" : noiseIsolationEnabled ? "Heqje Zhurme Pro aktive · Opus DTX HD" : "Audio HD (WebRTC DTLS-SRTP)"
				})]
			}),
			!isSilentObserver && isVideo && showEffectsBar && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "relative z-20 mx-auto mb-1 flex max-w-[95vw] items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/15 bg-black/75 px-3 py-2 backdrop-blur-md",
				children: CAMERA_FILTERS.map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => void handleSelectFilter(f.id),
					className: `shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${activeFilter === f.id ? "bg-[var(--accent-green)] text-white" : "bg-white/10 text-white/80 hover:bg-white/20"}`,
					children: f.label
				}, f.id))
			}),
			!isSilentObserver && showReactionTray && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "relative z-20 mx-auto mb-1 flex items-center gap-2 rounded-2xl border border-white/15 bg-black/80 px-3.5 py-2 backdrop-blur-md",
				children: [
					"👍",
					"❤️",
					"😂",
					"👏",
					"🔥",
					"🎉"
				].map((emoji) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => handleSendReaction(emoji),
					className: "flex h-10 w-10 items-center justify-center rounded-xl text-xl hover:bg-white/15 cursor-pointer",
					children: emoji
				}, emoji))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative z-20 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5 px-3 pb-[max(24px,env(safe-area-inset-bottom))] pt-2",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: handleToggleSpeaker,
						title: speakerEnabled ? "Zëri aktiv" : "Zëri i fikur",
						className: `flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${speakerEnabled ? "bg-white/18 text-white hover:bg-white/25" : "bg-white text-[#111b21]"}`,
						children: speakerEnabled ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Volume2, { className: "h-5 w-5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(VolumeX, { className: "h-5 w-5" })
					}),
					!isSilentObserver && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: handleToggleNoiseIsolation,
							title: noiseIsolationEnabled ? "Heqje Zhurme Pro: Aktiv" : "Heqje Zhurme Pro: Fikur",
							className: `flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${noiseIsolationEnabled ? "bg-emerald-600/80 text-white hover:bg-emerald-600" : "bg-white/18 text-white hover:bg-white/25"}`,
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-5 w-5" })
						}),
						isVideo && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: handleToggleVideo,
								title: videoEnabled ? "Fik kamerën" : "Ndiz kamerën",
								className: `flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${videoEnabled ? "bg-white/18 text-white hover:bg-white/25" : "bg-white text-[#111b21]"}`,
								children: videoEnabled ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Video, { className: "h-5 w-5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(VideoOff, { className: "h-5 w-5" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: handleSwitchCamera,
								title: "Ndërro kamerën (para/pas)",
								className: "flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-white/18 text-white hover:bg-white/25 cursor-pointer",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SwitchCamera, { className: "h-5 w-5" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setShowEffectsBar((s) => !s),
								title: "Efekte & sfond",
								className: `flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${showEffectsBar || activeFilter !== "none" ? "bg-[var(--accent-teal)] text-white" : "bg-white/18 text-white hover:bg-white/25"}`,
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "h-5 w-5" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => void handleToggleScreenShare(),
								title: screenSharing ? "Ndalo ndarjen e ekranit" : "Ndaj ekranin",
								className: `flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${screenSharing ? "bg-[var(--accent-green)] text-white" : "bg-white/18 text-white hover:bg-white/25"}`,
								children: screenSharing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MonitorOff, { className: "h-5 w-5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Monitor, { className: "h-5 w-5" })
							})
						] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: handleToggleHandRaise,
							title: myHandRaised ? "Ul dorën" : "Ngri dorën",
							className: `flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${myHandRaised ? "bg-amber-500 text-white" : "bg-white/18 text-white hover:bg-white/25"}`,
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Hand, { className: "h-5 w-5" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setShowReactionTray((s) => !s),
							title: "Reagime në thirrje",
							className: `flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${showReactionTray ? "bg-[var(--accent-teal)] text-white" : "bg-white/18 text-white hover:bg-white/25"}`,
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Smile, { className: "h-5 w-5" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: handleToggleMute,
							title: muted ? "Aktivizo mikrofonin" : "Fik mikrofonin",
							className: `flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${muted ? "bg-white text-[#111b21]" : "bg-white/18 text-white hover:bg-white/25"}`,
							children: muted ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MicOff, { className: "h-5 w-5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mic, { className: "h-5 w-5" })
						})
					] }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: handleHangup,
						title: isSilentObserver ? "Dil nga vëzhgimi" : "Mbyll thirrjen",
						className: "flex h-13 w-13 sm:h-14 sm:w-14 items-center justify-center rounded-full bg-red-600 text-white shadow-lg hover:bg-red-700 cursor-pointer",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PhoneOff, { className: "h-6 w-6" })
					})
				]
			}),
			showInviteModal && !isSilentObserver && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#111b21] text-white shadow-2xl",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between border-b border-white/10 px-4 py-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
								className: "text-sm font-bold",
								children: "Fto persona në thirrje"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-[11px] text-white/60",
								children: "Deri në 20 pjesëmarrës aktivë"
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setShowInviteModal(false),
								className: "flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/10 cursor-pointer",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "p-3 border-b border-white/10",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: inviteSearch,
								onChange: (e) => setInviteSearch(e.target.value),
								placeholder: "Kërko kontaktin me emër ose @username...",
								className: "w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white placeholder:text-white/50 outline-none focus:border-[var(--accent-green)]"
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex-1 overflow-y-auto p-2 space-y-1",
							children: invitableUsers.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "py-6 text-center text-xs text-white/50",
								children: "Nuk u gjet asnjë kontakt tjetër."
							}) : invitableUsers.map((u) => {
								const alreadyInvited = invitedUsernames.includes(u.username);
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between rounded-xl px-3 py-2 hover:bg-white/5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex min-w-0 items-center gap-2.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white",
											style: { backgroundColor: u.color || "#008069" },
											children: u.initials
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "truncate text-xs font-bold",
												children: u.name
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "truncate text-[11px] text-white/60",
												children: u.username
											})]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										disabled: alreadyInvited,
										onClick: () => handleInvitePeerToCall(u.username),
										className: `shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${alreadyInvited ? "bg-emerald-600/30 text-emerald-200 cursor-default" : "bg-[var(--accent-green)] text-white hover:opacity-90"}`,
										children: alreadyInvited ? "U ftua" : "Fto"
									})]
								}, u.username);
							})
						})
					]
				})
			})
		]
	});
};
export { CallModal };
