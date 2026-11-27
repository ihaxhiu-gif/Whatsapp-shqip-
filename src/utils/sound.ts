export type RingtoneId = "classic" | "marimba" | "retro" | "digital" | "gentle";

export interface RingtoneOption {
  id: RingtoneId;
  name: string;
  subtitle: string;
}

export const RINGTONE_STORAGE_KEY = "wa_ringtone_v1";

export const RINGTONE_OPTIONS: RingtoneOption[] = [
  {
    id: "classic",
    name: "Klasike Celulari",
    subtitle: "Zile tradicionale me volum të lartë",
  },
  {
    id: "marimba",
    name: "Melodi Moderne",
    subtitle: "Nota të pastra marimba me ritëm",
  },
  {
    id: "retro",
    name: "Telefon i Vjetër",
    subtitle: "Zile metalike me dy goditje klasike",
  },
  {
    id: "digital",
    name: "Kristal Digjital",
    subtitle: "Tinguj të qartë elektronikë",
  },
  {
    id: "gentle",
    name: "Zile e Qetë",
    subtitle: "Akorde të buta akustike",
  },
];

export function isValidRingtoneId(value: string | null | undefined): value is RingtoneId {
  return (
    value === "classic" ||
    value === "marimba" ||
    value === "retro" ||
    value === "digital" ||
    value === "gentle"
  );
}

export function getSavedRingtoneId(): RingtoneId {
  if (typeof window === "undefined") return "classic";
  try {
    const saved = localStorage.getItem(RINGTONE_STORAGE_KEY);
    return isValidRingtoneId(saved) ? saved : "classic";
  } catch {
    return "classic";
  }
}

export function saveRingtoneId(id: RingtoneId): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(RINGTONE_STORAGE_KEY, id);
  } catch {
    // ignore storage errors
  }
}

let audioCtx: AudioContext | null = null;
let silentElUnlocked = false;
const cachedRingWavUrls: Partial<Record<RingtoneId, string>> = {};
let sharedRingAudioEl: HTMLAudioElement | null = null;
let currentAudioElRingtoneId: RingtoneId | null = null;
let autoUnlockInstalled = false;

export function getSharedCallAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx || audioCtx.state === "closed") {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) {
      audioCtx = new Ctor();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function encodeWavFromSamples(sampleRate: number, samples: Float32Array): string {
  const totalSamples = samples.length;
  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, totalSamples * 2, true);

  for (let i = 0; i < totalSamples; i++) {
    const clamped = Math.max(-0.95, Math.min(0.95, samples[i]));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  const blob = new Blob([buffer], { type: "audio/wav" });
  return URL.createObjectURL(blob);
}

function generateRingtoneSamples(id: RingtoneId, sampleRate: number): Float32Array {
  if (id === "marimba") {
    const durationSec = 3.6;
    const total = Math.floor(sampleRate * durationSec);
    const out = new Float32Array(total);
    // Warm modern marimba phrase played twice with clean pause
    const notes = [523.25, 659.25, 783.99, 987.77, 880.0, 698.46, 587.33, 783.99];
    const step = 0.175;
    const phrases = [0.0, 1.55];
    for (const startOffset of phrases) {
      for (let n = 0; n < notes.length; n++) {
        const noteStart = startOffset + n * step;
        const noteFreq = notes[n];
        const i0 = Math.floor(noteStart * sampleRate);
        const len = Math.floor(0.32 * sampleRate);
        for (let k = 0; k < len && i0 + k < total; k++) {
          const lt = k / sampleRate;
          const env = Math.min(1, lt / 0.006) * Math.exp(-10.5 * lt);
          const wave =
            0.72 * Math.sin(2 * Math.PI * noteFreq * lt) +
            0.22 * Math.sin(2 * Math.PI * (noteFreq * 2.0) * lt) * Math.exp(-18 * lt) +
            0.08 * Math.sin(2 * Math.PI * (noteFreq * 3.98) * lt) * Math.exp(-28 * lt);
          out[i0 + k] += wave * env * 0.78;
        }
      }
    }
    return out;
  }

  if (id === "retro") {
    const durationSec = 3.8;
    const total = Math.floor(sampleRate * durationSec);
    const out = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const t = i / sampleRate;
      let win = 0;
      let lt = 0;
      if (t >= 0.0 && t < 0.88) {
        lt = t;
        win = Math.min(1, lt / 0.015) * Math.min(1, (0.88 - lt) / 0.025);
      } else if (t >= 1.15 && t < 2.03) {
        lt = t - 1.15;
        win = Math.min(1, lt / 0.015) * Math.min(1, (0.88 - lt) / 0.025);
      }
      if (win > 0) {
        const clapper = 0.45 + 0.55 * Math.abs(Math.sin(Math.PI * 24 * lt));
        const bell =
          0.45 * Math.sin(2 * Math.PI * 1290 * t) +
          0.35 * Math.sin(2 * Math.PI * 1560 * t) +
          0.2 * Math.sin(2 * Math.PI * 2680 * t);
        out[i] = bell * clapper * win * 0.85;
      }
    }
    return out;
  }

  if (id === "digital") {
    const durationSec = 3.4;
    const total = Math.floor(sampleRate * durationSec);
    const out = new Float32Array(total);
    const chirps = [
      { t: 0.0, f: 880.0, d: 0.14 },
      { t: 0.15, f: 1174.66, d: 0.14 },
      { t: 0.3, f: 1567.98, d: 0.24 },
      { t: 0.82, f: 880.0, d: 0.14 },
      { t: 0.97, f: 1174.66, d: 0.14 },
      { t: 1.12, f: 1567.98, d: 0.34 },
    ];
    for (const c of chirps) {
      const i0 = Math.floor(c.t * sampleRate);
      const len = Math.floor(c.d * sampleRate);
      for (let k = 0; k < len && i0 + k < total; k++) {
        const lt = k / sampleRate;
        const env =
          Math.min(1, lt / 0.008) * Math.min(1, (c.d - lt) / 0.03) * Math.exp(-3.2 * lt);
        const wave =
          0.7 * Math.sin(2 * Math.PI * c.f * lt) +
          0.22 * Math.sin(2 * Math.PI * (c.f * 1.5) * lt) +
          0.08 * Math.sin(2 * Math.PI * (c.f * 2.0) * lt);
        out[i0 + k] += wave * env * 0.82;
      }
    }
    return out;
  }

  if (id === "gentle") {
    const durationSec = 4.0;
    const total = Math.floor(sampleRate * durationSec);
    const out = new Float32Array(total);
    const chords = [
      { t: 0.0, freqs: [523.25, 659.25, 783.99], d: 1.15 },
      { t: 1.25, freqs: [587.33, 783.99, 987.77], d: 1.35 },
    ];
    for (const ch of chords) {
      const i0 = Math.floor(ch.t * sampleRate);
      const len = Math.floor(ch.d * sampleRate);
      for (let k = 0; k < len && i0 + k < total; k++) {
        const lt = k / sampleRate;
        const env = Math.min(1, lt / 0.06) * Math.exp(-2.1 * lt) * Math.min(1, (ch.d - lt) / 0.08);
        let sum = 0;
        for (const f of ch.freqs) {
          sum += Math.sin(2 * Math.PI * f * lt);
        }
        out[i0 + k] += (sum / ch.freqs.length) * env * 0.72;
      }
    }
    return out;
  }

  // Default: "classic" cellular phone ringtone (~3.8s cadence)
  const durationSec = 3.8;
  const total = Math.floor(sampleRate * durationSec);
  const out = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const t = i / sampleRate;
    let activeWin = 0;
    let localT = 0;

    if (t >= 0.0 && t < 1.05) {
      localT = t;
      activeWin = Math.min(1, localT / 0.015) * Math.min(1, (1.05 - localT) / 0.02);
    } else if (t >= 1.33 && t < 2.38) {
      localT = t - 1.33;
      activeWin = Math.min(1, localT / 0.015) * Math.min(1, (1.05 - localT) / 0.02);
    }

    if (activeWin > 0) {
      const trillSwitch = Math.floor(localT * 20) % 2 === 0;
      const f1 = trillSwitch ? 987.77 : 1174.66;
      const f2 = trillSwitch ? 1479.98 : 1760.0;
      const tone =
        0.58 * Math.sin(2 * Math.PI * f1 * t) +
        0.3 * Math.sin(2 * Math.PI * f2 * t) +
        0.12 * Math.sin(2 * Math.PI * (f1 * 2) * t);
      out[i] = tone * 0.88 * activeWin;
    }
  }
  return out;
}

function getRingtoneWavUrl(id: RingtoneId): string {
  const existing = cachedRingWavUrls[id];
  if (existing) return existing;
  const sampleRate = 22050;
  const samples = generateRingtoneSamples(id, sampleRate);
  const url = encodeWavFromSamples(sampleRate, samples);
  cachedRingWavUrls[id] = url;
  return url;
}

function getOrCreateRingAudioElement(id: RingtoneId): HTMLAudioElement | null {
  if (typeof document === "undefined") return null;
  const url = getRingtoneWavUrl(id);
  if (!sharedRingAudioEl) {
    const audio = new Audio(url);
    audio.setAttribute("playsinline", "");
    audio.preload = "auto";
    audio.loop = true;
    audio.volume = 1.0;
    sharedRingAudioEl = audio;
    currentAudioElRingtoneId = id;
  } else if (currentAudioElRingtoneId !== id) {
    sharedRingAudioEl.pause();
    sharedRingAudioEl.src = url;
    sharedRingAudioEl.load();
    currentAudioElRingtoneId = id;
  }
  return sharedRingAudioEl;
}

export function unlockSharedCallAudio(): AudioContext | null {
  const ctx = getSharedCallAudioContext();
  if (ctx) {
    try {
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start(0);
    } catch {
      // ignore autoplay restriction
    }
  }

  if (!silentElUnlocked && typeof document !== "undefined") {
    try {
      const a = new Audio(
        "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA"
      );
      a.setAttribute("playsinline", "");
      a.volume = 0.01;
      void a
        .play()
        .then(() => {
          silentElUnlocked = true;
          const ringEl = getOrCreateRingAudioElement(getSavedRingtoneId());
          if (ringEl && ringEl.paused) {
            ringEl.muted = true;
            void ringEl
              .play()
              .then(() => {
                ringEl.pause();
                ringEl.currentTime = 0;
                ringEl.muted = false;
              })
              .catch(() => {
                ringEl.muted = false;
              });
          }
        })
        .catch(() => {});
    } catch {
      // ignore
    }
  }

  return ctx;
}

export function installAudioAutoUnlock(): () => void {
  if (typeof window === "undefined" || autoUnlockInstalled) {
    return () => {};
  }
  autoUnlockInstalled = true;
  const onGesture = () => {
    unlockSharedCallAudio();
    if (silentElUnlocked) {
      window.removeEventListener("pointerdown", onGesture, true);
      window.removeEventListener("touchstart", onGesture, true);
      window.removeEventListener("keydown", onGesture, true);
      autoUnlockInstalled = false;
    }
  };
  window.addEventListener("pointerdown", onGesture, { capture: true, passive: true });
  window.addEventListener("touchstart", onGesture, { capture: true, passive: true });
  window.addEventListener("keydown", onGesture, { capture: true, passive: true });

  return () => {
    window.removeEventListener("pointerdown", onGesture, true);
    window.removeEventListener("touchstart", onGesture, true);
    window.removeEventListener("keydown", onGesture, true);
    autoUnlockInstalled = false;
  };
}

export function playMessageChime(): void {
  try {
    const ctx = getSharedCallAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  } catch {
    // ignore autoplay restriction
  }
}

export interface RingtoneOptions {
  ringtoneId?: RingtoneId;
  callerName?: string;
  subtitle?: string;
  onAnswer?: () => void;
  onDecline?: () => void;
  onAutoplayBlocked?: (blocked: boolean) => void;
}

export function playCallRingtone(opts?: RingtoneOptions): () => void {
  let active = true;
  let vibTimer: ReturnType<typeof setInterval> | null = null;
  let fallbackTimer: ReturnType<typeof setInterval> | null = null;
  let wakeLockSentinel: { release: () => Promise<void> } | null = null;

  const chosenId: RingtoneId = opts?.ringtoneId || getSavedRingtoneId();

  const startWebAudioFallback = () => {
    if (!active || fallbackTimer) return;
    const playBurst = () => {
      if (!active) return;
      try {
        const ctx = getSharedCallAudioContext();
        if (!ctx) {
          opts?.onAutoplayBlocked?.(true);
          return;
        }
        if (ctx.state === "suspended") {
          opts?.onAutoplayBlocked?.(true);
        }
        const base = ctx.currentTime;
        if (chosenId === "marimba") {
          const notes = [523.25, 659.25, 783.99, 987.77, 880, 698.46, 587.33, 783.99];
          notes.forEach((f, idx) => {
            const t0 = base + idx * 0.175;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(f, t0);
            gain.gain.setValueAtTime(0.001, t0);
            gain.gain.exponentialRampToValueAtTime(0.32, t0 + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t0);
            osc.stop(t0 + 0.3);
          });
          return;
        }
        if (chosenId === "digital") {
          [880, 1174.66, 1567.98].forEach((f, idx) => {
            const t0 = base + idx * 0.15;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(f, t0);
            gain.gain.setValueAtTime(0.001, t0);
            gain.gain.exponentialRampToValueAtTime(0.32, t0 + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t0);
            osc.stop(t0 + 0.2);
          });
          return;
        }
        if (chosenId === "gentle") {
          [523.25, 659.25, 783.99].forEach((f) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(f, base);
            gain.gain.setValueAtTime(0.001, base);
            gain.gain.exponentialRampToValueAtTime(0.16, base + 0.06);
            gain.gain.exponentialRampToValueAtTime(0.001, base + 1.1);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(base);
            osc.stop(base + 1.15);
          });
          return;
        }
        // classic or retro trill burst
        const offsets = [0, 1.33];
        for (const off of offsets) {
          for (let step = 0; step < 20; step++) {
            const t0 = base + off + step * 0.05;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "triangle";
            const freqA = chosenId === "retro" ? 1290 : 987.77;
            const freqB = chosenId === "retro" ? 1560 : 1174.66;
            osc.frequency.setValueAtTime(step % 2 === 0 ? freqA : freqB, t0);
            gain.gain.setValueAtTime(0.001, t0);
            gain.gain.exponentialRampToValueAtTime(0.36, t0 + 0.008);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.048);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t0);
            osc.stop(t0 + 0.05);
          }
        }
      } catch {
        opts?.onAutoplayBlocked?.(true);
      }
    };
    playBurst();
    fallbackTimer = setInterval(playBurst, 3800);
  };

  // Primary loud cellular ringtone via HTML5 <audio loop>
  const ringEl = getOrCreateRingAudioElement(chosenId);
  if (ringEl) {
    try {
      ringEl.muted = false;
      ringEl.volume = 1.0;
      ringEl.loop = true;
      ringEl.currentTime = 0;
      const playPromise = ringEl.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            opts?.onAutoplayBlocked?.(false);
          })
          .catch(() => {
            opts?.onAutoplayBlocked?.(true);
            startWebAudioFallback();
          });
      }
    } catch {
      opts?.onAutoplayBlocked?.(true);
      startWebAudioFallback();
    }
  } else {
    startWebAudioFallback();
  }

  // Continuous cellular vibration loop
  const runVibrate = () => {
    if (!active) return;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate([800, 260, 800, 1400]);
      }
    } catch {
      // ignore vibration restriction
    }
  };
  runVibrate();
  vibTimer = setInterval(runVibrate, 3600);

  // Keep phone screen awake while ringing if app is foregrounded
  try {
    const wl = (
      navigator as unknown as {
        wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
      }
    )?.wakeLock;
    if (wl && typeof wl.request === "function") {
      void wl
        .request("screen")
        .then((sentinel) => {
          if (active) {
            wakeLockSentinel = sentinel;
          } else {
            void sentinel.release().catch(() => {});
          }
        })
        .catch(() => {});
    }
  } catch {
    // ignore wakeLock unsupported
  }

  // Lock-Screen / MediaSession Caller Display & Answer/Decline Hardware Controls
  try {
    if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
      const ms = navigator.mediaSession;
      if (typeof MediaMetadata !== "undefined") {
        ms.metadata = new MediaMetadata({
          title: opts?.callerName || "Thirrje hyrëse",
          artist: opts?.subtitle || "Zile celulari · WhatsApp Shqip E2EE",
          album: "WhatsApp Shqip E2EE",
          artwork: [
            { src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
            { src: "/pwa-512x512.png", sizes: "512x512", type: "image/png" },
          ],
        });
      }
      ms.playbackState = "playing";
      ms.setActionHandler("play", opts?.onAnswer ? () => opts.onAnswer?.() : null);
      ms.setActionHandler("nexttrack", opts?.onAnswer ? () => opts.onAnswer?.() : null);
      ms.setActionHandler("pause", opts?.onDecline ? () => opts.onDecline?.() : null);
      ms.setActionHandler("stop", opts?.onDecline ? () => opts.onDecline?.() : null);
      ms.setActionHandler("previoustrack", opts?.onDecline ? () => opts.onDecline?.() : null);
    }
  } catch {
    // ignore MediaSession errors
  }

  return () => {
    active = false;
    if (vibTimer) clearInterval(vibTimer);
    if (fallbackTimer) clearInterval(fallbackTimer);
    if (ringEl) {
      try {
        ringEl.pause();
        ringEl.currentTime = 0;
      } catch {
        // ignore
      }
    }
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(0);
      }
    } catch {
      // ignore
    }
    if (wakeLockSentinel) {
      void wakeLockSentinel.release().catch(() => {});
      wakeLockSentinel = null;
    }
    try {
      if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
        const ms = navigator.mediaSession;
        ms.playbackState = "none";
        ms.metadata = null;
        ms.setActionHandler("play", null);
        ms.setActionHandler("nexttrack", null);
        ms.setActionHandler("pause", null);
        ms.setActionHandler("stop", null);
        ms.setActionHandler("previoustrack", null);
      }
    } catch {
      // ignore
    }
  };
}

export function previewRingtone(
  ringtoneId: RingtoneId,
  onEnded?: () => void,
  durationMs = 3800
): () => void {
  unlockSharedCallAudio();
  const option = RINGTONE_OPTIONS.find((o) => o.id === ringtoneId);
  const stop = playCallRingtone({
    ringtoneId,
    callerName: option?.name || "Zilja e zgjedhur",
    subtitle: "WhatsApp Shqip E2EE · Parapamje zileje",
  });
  const t = setTimeout(() => {
    stop();
    onEnded?.();
  }, durationMs);
  return () => {
    clearTimeout(t);
    stop();
  };
}
