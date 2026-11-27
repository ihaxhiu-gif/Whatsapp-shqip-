import React, { useEffect, useState } from "react";
import { Fingerprint, Lock, ShieldCheck, Delete, LogOut } from "lucide-react";
import { verifyDeviceBiometricDetailed } from "../utils/biometrics";
import { apiUrl } from "../utils/apiConfig";
import type { UserSession } from "../types";
import { UserAvatar } from "./UserAvatar";

interface AppLockOverlayProps {
  session: UserSession;
  onUnlock: () => void;
  onLogout: () => void;
}

export const AppLockOverlay: React.FC<AppLockOverlayProps> = ({
  session,
  onUnlock,
  onLogout,
}) => {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const canUseBiometric =
    Boolean(session.webauthnCredentialId) &&
    (session.appLockMode === "biometric" || session.appLockMode === "both" || !session.appLockMode);

  const handleBiometric = async () => {
    if (!session.webauthnCredentialId) return;
    setError("");
    setBusy(true);
    try {
      const res = await verifyDeviceBiometricDetailed(session.webauthnCredentialId);
      if (res.ok) {
        onUnlock();
        return;
      }
      setError(res.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (canUseBiometric) {
      void handleBiometric();
    }
  }, []);

  const verifyPin = async (candidate: string) => {
    if (candidate.length < 4 || busy) return;
    setBusy(true);
    setError("");
    try {
      const resp = await fetch(apiUrl("/api/security/verify-app-lock"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ pin: candidate }),
      });
      if (resp.ok) {
        setPin("");
        onUnlock();
        return;
      }
      const json = (await resp.json().catch(() => null)) as { error?: string } | null;
      setError(json?.error || "PIN-i i pasaktë.");
      setPin("");
    } catch {
      setError("Nuk u lidh me serverin për verifikim.");
    } finally {
      setBusy(false);
    }
  };

  const pushDigit = (d: string) => {
    if (busy || pin.length >= 8) return;
    const next = pin + d;
    setPin(next);
    setError("");
  };

  return (
    <div className="fixed inset-0 z-[120] bg-[#0b141a]/96 backdrop-blur-md flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-sm bg-white dark:bg-[#111b21] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6 text-center">
        <div className="flex flex-col items-center">
          <div className="relative mb-3">
            <UserAvatar
              name={session.displayName}
              initials={session.initials}
              color="#008069"
              avatarUrl={session.avatarUrl}
              size="lg"
            />
            <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow">
              <Lock className="w-3.5 h-3.5" />
            </span>
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Aplikacioni i Kyçur
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {session.displayName} ({session.username})
          </p>
        </div>

        <div className="mt-5 mb-3">
          <div className="flex items-center justify-center gap-2 min-h-[36px]">
            {Array.from({ length: Math.max(4, pin.length || 4) }).map((_, idx) => (
              <span
                key={idx}
                className={`w-3.5 h-3.5 rounded-full border transition ${
                  idx < pin.length
                    ? "bg-emerald-600 border-emerald-600 scale-105"
                    : "border-slate-300 dark:border-slate-600 bg-transparent"
                }`}
              />
            ))}
          </div>
          {error && <p className="text-xs text-rose-500 font-medium mt-2">{error}</p>}
        </div>

        <div className="grid grid-cols-3 gap-2.5 max-w-[260px] mx-auto mt-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => pushDigit(d)}
              className="h-12 rounded-xl bg-slate-100 dark:bg-[#202c33] hover:bg-slate-200 dark:hover:bg-[#2a3942] text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums transition cursor-pointer"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            disabled={!canUseBiometric || busy}
            onClick={() => void handleBiometric()}
            title="Face ID / Gjurmë Gishti"
            className="h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center disabled:opacity-35 transition cursor-pointer"
          >
            <Fingerprint className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => pushDigit("0")}
            className="h-12 rounded-xl bg-slate-100 dark:bg-[#202c33] hover:bg-slate-200 dark:hover:bg-[#2a3942] text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums transition cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => setPin((p) => p.slice(0, -1))}
            title="Fshi shifrën"
            className="h-12 rounded-xl bg-slate-100 dark:bg-[#202c33] hover:bg-slate-200 dark:hover:bg-[#2a3942] text-slate-700 dark:text-slate-300 flex items-center justify-center transition cursor-pointer"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            disabled={pin.length < 4 || busy}
            onClick={() => void verifyPin(pin)}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            {busy ? "Duke verifikuar..." : "Hape Aplikacionin"}
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="text-xs text-slate-500 hover:text-rose-500 flex items-center justify-center gap-1.5 py-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Dil nga llogaria
          </button>
        </div>
      </div>
    </div>
  );
};
