import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Fingerprint, KeyRound, Lock, ShieldCheck, Unlock, X } from "lucide-react";
import {
  isPlatformBiometricsSupported,
  registerDeviceBiometricDetailed,
  verifyDeviceBiometricDetailed,
} from "../utils/biometrics.ts";

interface HiddenVaultModalProps {
  open: boolean;
  mode: "unlock" | "setup";
  username: string;
  displayName: string;
  hasVaultPin: boolean;
  webauthnCredentialId: string | null;
  onClose: () => void;
  onSetupPin: (pin: string, currentPin?: string, webauthnCredentialId?: string) => Promise<boolean>;
  onVerifyPin: (pin: string) => Promise<boolean>;
  onUnlocked: () => void;
  onRegisterBiometric: (credentialId: string | null) => Promise<void>;
}

export const HiddenVaultModal: React.FC<HiddenVaultModalProps> = ({
  open,
  mode,
  username,
  displayName,
  hasVaultPin,
  webauthnCredentialId,
  onClose,
  onSetupPin,
  onVerifyPin,
  onUnlocked,
  onRegisterBiometric,
}) => {
  const [pin, setPin] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bioFallbackNote, setBioFallbackNote] = useState<string | null>(null);
  const [bioSupported, setBioSupported] = useState(false);
  const pinInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setPin("");
    setCurrentPin("");
    setConfirmPin("");
    setError(null);
    setBioFallbackNote(null);
    void isPlatformBiometricsSupported().then((supported) => {
      setBioSupported(supported);
      if (!supported && webauthnCredentialId) {
        setBioFallbackNote(
          "Face ID / Gjurma e Gishtit nuk mbështetet në këtë shfletues. Shkruaj PIN-in për të hapur bisedat."
        );
      }
    });
  }, [open, webauthnCredentialId]);

  if (!open) return null;

  const isSetup = mode === "setup" || !hasVaultPin;

  const focusPinFallback = () => {
    setTimeout(() => {
      pinInputRef.current?.focus();
    }, 50);
  };

  const handleBiometricUnlock = async () => {
    if (!webauthnCredentialId) return;
    setBusy(true);
    setError(null);
    setBioFallbackNote(null);
    try {
      const res = await verifyDeviceBiometricDetailed(webauthnCredentialId);
      if (res.ok) {
        onUnlocked();
        onClose();
      } else {
        setBioFallbackNote(res.message);
        focusPinFallback();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{4,8}$/.test(pin.trim())) {
      setError("PIN-i duhet të ketë 4 deri në 8 shifra (p.sh. 1234).");
      return;
    }

    setBusy(true);
    try {
      if (isSetup) {
        if (pin.trim() !== confirmPin.trim()) {
          setError("PIN-et nuk përputhen.");
          return;
        }
        const ok = await onSetupPin(pin.trim(), currentPin.trim() || undefined);
        if (!ok) {
          setError("Nuk u ruajt PIN-i (kontrollo PIN-in aktual nëse ke pasur një).");
          return;
        }
        onUnlocked();
        onClose();
      } else {
        const ok = await onVerifyPin(pin.trim());
        if (!ok) {
          setError("PIN-i nuk është i saktë. Provo përsëri.");
          focusPinFallback();
          return;
        }
        onUnlocked();
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEnableBiometrics = async () => {
    setBusy(true);
    setError(null);
    setBioFallbackNote(null);
    try {
      const res = await registerDeviceBiometricDetailed(username, displayName);
      if (!res.ok) {
        setBioFallbackNote(res.message);
        return;
      }
      await onRegisterBiometric(res.credentialId);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-[#0b141a]/70 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[400px] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-5 text-[var(--text-primary)] shadow-[var(--shadow-soft)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-[var(--accent-teal)]" />
            <h3 className="text-[17px] font-extrabold">
              {isSetup ? "Vendos PIN për Bisedat e Fshehura" : "Hap Bisedat e Fshehura"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Mbyll"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          Bisedat e fshehura largohen plotësisht nga lista kryesore dhe njoftimet e tyre nuk shfaqin
          tekstin apo dërguesin.
        </p>

        {!isSetup && webauthnCredentialId && bioSupported && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleBiometricUnlock()}
            className="mb-3.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--accent-teal)]/40 bg-[var(--accent-teal)]/10 text-xs font-bold text-[var(--accent-teal)] hover:bg-[var(--accent-teal)]/15 cursor-pointer"
          >
            <Fingerprint className="h-4 w-4" />
            Hap me Face ID / Gjurmë Gishti
          </button>
        )}

        {bioFallbackNote && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{bioFallbackNote}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {isSetup && hasVaultPin && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                PIN-i aktual
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value)}
                placeholder="PIN aktual"
                className="w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2.5 text-sm font-mono-tabular outline-none focus:border-[var(--accent-green)]"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              {isSetup ? "PIN i ri (4-8 shifra)" : "Shkruaj PIN-in (4-8 shifra)"}
            </label>
            <div className="flex items-center gap-2 rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2.5 focus-within:border-[var(--accent-green)]">
              <KeyRound className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
              <input
                ref={pinInputRef}
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value.replace(/\D/g, ""));
                  setError(null);
                }}
                placeholder="••••"
                required
                className="w-full bg-transparent text-sm tracking-[0.25em] font-mono-tabular outline-none"
              />
            </div>
          </div>

          {isSetup && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                Konfirmo PIN-in
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ""))}
                placeholder="••••"
                required
                className="w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2.5 text-sm tracking-[0.25em] font-mono-tabular outline-none focus:border-[var(--accent-green)]"
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-red-600/12 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-green)] text-sm font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {isSetup ? <ShieldCheck className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
            {busy ? "Duke verifikuar..." : isSetup ? "Ruaj PIN-in & Hap" : "Hap Kasafortën"}
          </button>
        </form>

        {hasVaultPin && !webauthnCredentialId && (
          bioSupported ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEnableBiometrics()}
              className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Fingerprint className="h-4 w-4 text-[var(--accent-teal)]" />
              Lidh Face ID / Gjurmën e Gishtit për herën tjetër
            </button>
          ) : (
            <p className="mt-3 text-center text-[11px] text-[var(--text-muted)]">
              Biometria nuk mbështetet në këtë shfletues — hyrja me PIN mbetet gjithmonë aktive.
            </p>
          )
        )}
      </div>
    </div>
  );
};
