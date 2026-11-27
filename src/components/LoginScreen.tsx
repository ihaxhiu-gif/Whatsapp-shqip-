import React, { useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MessageCircle,
  ShieldCheck,
  UserPlus,
  LogIn,
} from "lucide-react";
import { PWAInstallButton } from "./PWAInstallModal.tsx";
import { signInWithGoogleForCloudIdentity } from "../lib/firebase.ts";

interface LoginScreenProps {
  deviceId: string;
  loading: boolean;
  error: string | null;
  canRecover?: boolean;
  onLogin: (
    mode: "login" | "register",
    displayName: string,
    username: string,
    password: string,
    recoveryPin?: string,
    firebaseIdToken?: string
  ) => void;
  onClearError: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  deviceId,
  loading,
  error,
  canRecover = false,
  onLogin,
  onClearError,
}) => {
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showRecoveryField, setShowRecoveryField] = useState(false);
  const [recoveryPin, setRecoveryPin] = useState("");
  const [firebaseIdToken, setFirebaseIdToken] = useState<string | undefined>(undefined);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleNote, setGoogleNote] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onLogin(
      authMode,
      authMode === "register" ? displayName : displayName.trim() || username.trim(),
      username,
      password,
      recoveryPin.trim() || undefined,
      firebaseIdToken
    );
  };

  const handleSwitchMode = (nextMode: "login" | "register") => {
    setAuthMode(nextMode);
    if (error) onClearError();
  };

  const handleLinkGoogle = async () => {
    setGoogleBusy(true);
    setGoogleNote(null);
    try {
      const res = await signInWithGoogleForCloudIdentity();
      if (res.ok) {
        setFirebaseIdToken(res.idToken);
        setGoogleEmail(res.email || "Google Account");
        if (!displayName.trim() && res.displayName) {
          setDisplayName(res.displayName);
        }
        if (error) onClearError();
      } else {
        setGoogleNote(res.message);
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b141a]/70 backdrop-blur-xs p-4">
      <div className="w-full max-w-[440px] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-6 text-[var(--text-primary)] shadow-[var(--shadow-soft)] max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent-green)] text-white">
            <MessageCircle className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-[19px] font-extrabold leading-tight">WhatsApp Shqip</h1>
            <p className="text-xs text-[var(--text-muted)]">
              Biseda E2EE · Thirrje HD · Cloud Persistente
            </p>
          </div>
        </div>

        {/* Tabbed Mode Switcher: Hyr / Krijo Llogari */}
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] p-1">
          <button
            type="button"
            onClick={() => handleSwitchMode("login")}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              authMode === "login"
                ? "bg-[var(--bg-panel)] text-[var(--accent-teal)] shadow-xs"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            Hyr
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode("register")}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              authMode === "register"
                ? "bg-[var(--bg-panel)] text-[var(--accent-teal)] shadow-xs"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            Krijo Llogari
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {authMode === "register" && (
            <div>
              <label
                htmlFor="login-name"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
              >
                Emri yt në aplikacion
              </label>
              <input
                id="login-name"
                type="text"
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  if (error) onClearError();
                }}
                placeholder="Shkruaj emrin dhe mbiemrin"
                required
                minLength={2}
                autoComplete="name"
                className="w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-green)]"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="login-username"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              Username (@username)
            </label>
            <input
              id="login-username"
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (error) onClearError();
              }}
              placeholder="p.sh. ardit_k"
              required
              autoComplete="username"
              className="w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-green)]"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              Fjalëkalimi (Password)
            </label>
            <div className="flex items-center rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input)] pr-1 focus-within:border-[var(--accent-green)]">
              <Lock className="ml-3 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) onClearError();
                }}
                placeholder={
                  authMode === "register"
                    ? "Të paktën 4 karaktere"
                    : "Shkruaj fjalëkalimin tënd"
                }
                required
                minLength={4}
                autoComplete={authMode === "register" ? "new-password" : "current-password"}
                className="w-full bg-transparent px-2.5 py-2.5 text-sm text-[var(--text-primary)] outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Fshih fjalëkalimin" : "Shfaq fjalëkalimin"}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-teal)] shrink-0" />
              <span>Çelësat ECDH P-256 ruhen të enkriptuar me fjalëkalimin tënd.</span>
            </div>
          </div>

          {authMode === "login" && (canRecover || showRecoveryField) && (
            <div>
              <label
                htmlFor="login-recovery-pin"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
              >
                Kodi i Rikuperimit (nëse po kalon llogarinë në pajisje të re)
              </label>
              <div className="flex items-center rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input)] px-3 focus-within:border-[var(--accent-green)]">
                <KeyRound className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                <input
                  id="login-recovery-pin"
                  type="password"
                  value={recoveryPin}
                  onChange={(e) => {
                    setRecoveryPin(e.target.value);
                    if (error) onClearError();
                  }}
                  placeholder="Kodi i rikuperimit (opsionale)"
                  className="w-full bg-transparent px-2.5 py-2.5 text-sm text-[var(--text-primary)] outline-none"
                />
              </div>
            </div>
          )}

          {authMode === "login" && !canRecover && !showRecoveryField && (
            <button
              type="button"
              onClick={() => setShowRecoveryField(true)}
              className="text-[11.5px] font-semibold text-[var(--accent-teal)] hover:underline cursor-pointer"
            >
              Po kalon llogarinë nga një pajisje tjetër? Vendos Kodin e Rikuperimit
            </button>
          )}

          {error && (
            <div className="rounded-[9px] bg-red-600/12 px-3 py-2.5 text-[12.5px] font-semibold text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="h-11 w-full rounded-[10px] bg-[var(--accent-green)] px-4 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            {loading
              ? "Duke gjeneruar çelësat E2EE..."
              : authMode === "register"
              ? "Krijo Llogarinë & Hyr"
              : "Hyr në Llogari"}
          </button>

          <button
            type="button"
            disabled={googleBusy || loading}
            onClick={handleLinkGoogle}
            className="w-full flex h-10 items-center justify-center gap-2 rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input)] px-4 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-60 cursor-pointer"
          >
            {googleEmail ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-[var(--accent-green)]" />
                <span>Google i lidhur ({googleEmail})</span>
              </>
            ) : (
              <span>
                {googleBusy ? "Duke lidhur Google..." : "Lidh profilin me Google (Opsionale)"}
              </span>
            )}
          </button>

          {googleNote && (
            <div className="rounded-[9px] border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11.5px] font-medium text-amber-700 dark:text-amber-300">
              {googleNote}
            </div>
          )}
        </form>

        <div className="mt-4 pt-3 border-t border-[var(--border-color)]">
          <div className="text-[11px] text-[var(--text-muted)] font-mono-tabular">
            ID e pajisjes aktuale: {deviceId}
          </div>

          <div className="mt-3">
            <PWAInstallButton variant="full" />
          </div>
        </div>
      </div>
    </div>
  );
};
