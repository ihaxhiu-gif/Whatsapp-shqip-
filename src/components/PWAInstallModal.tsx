import React, { useState } from "react";
import {
  Download,
  ExternalLink,
  Laptop,
  Share,
  Smartphone,
  WifiOff,
  X,
} from "lucide-react";
import { useOnlineStatus, usePWAInstall } from "../hooks/usePWAInstall.ts";
import type { PlatformKind } from "../hooks/usePWAInstall.ts";

interface PWAInstallButtonProps {
  variant?: "icon" | "full";
  onInstalled?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = "icon",
  onInstalled,
}) => {
  const { isInstallable, isInstalled, platform, isInIframe, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [activeTab, setActiveTab] = useState<PlatformKind>(platform);

  // Suppress when already running in standalone installed mode
  if (isInstalled) {
    return null;
  }

  const handleTriggerInstall = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) {
        onInstalled?.();
        return;
      }
    }
    setActiveTab(platform);
    setShowGuide(true);
  };

  return (
    <>
      {variant === "icon" ? (
        <button
          type="button"
          title="Instalo në Android, iPhone ose PC"
          onClick={handleTriggerInstall}
          className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--accent-teal)] hover:bg-slate-400/15 cursor-pointer"
        >
          <Download className="h-[18px] w-[18px]" />
        </button>
      ) : (
        <button
          type="button"
          onClick={handleTriggerInstall}
          className="inline-flex w-full items-center justify-center gap-2 rounded-[10px] border border-[var(--accent-teal)]/35 bg-[var(--accent-green)]/12 px-3.5 py-2.5 text-xs font-bold text-[var(--accent-teal)] hover:bg-[var(--accent-green)]/20 cursor-pointer"
        >
          <Download className="h-4 w-4 shrink-0" />
          <span>Instalo Aplikacionin (Android · iPhone · PC)</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#0b141a]/70 backdrop-blur-xs p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-[440px] rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)] p-5 text-[var(--text-primary)] shadow-[var(--shadow-soft)] max-h-[88dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <img
                  src="/pwa-192x192.png"
                  alt="WhatsApp Shqip"
                  className="h-8 w-8 rounded-lg"
                />
                <div>
                  <h3 className="text-[16px] font-extrabold leading-tight">
                    Instalo WhatsApp Shqip
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Punon si aplikacion nativ dhe offline
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isInIframe && (
              <div className="mb-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-[var(--text-primary)]">
                <p className="font-semibold mb-2">
                  Shfletuesi kërkon hapjen në një tab të rregullt për instalimin direkt me 1 klikim.
                </p>
                <a
                  href={typeof window !== "undefined" ? window.location.href : "/"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-green)] px-3 py-2 text-xs font-bold text-white hover:opacity-90"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Hap në Shfletues për Instalim
                </a>
              </div>
            )}

            {/* Platform Tabs */}
            <div className="mb-3.5 grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-input-muted)] p-1">
              <button
                type="button"
                onClick={() => setActiveTab("android")}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold cursor-pointer ${
                  activeTab === "android"
                    ? "bg-[var(--bg-panel)] text-[var(--accent-teal)] shadow-xs"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Android
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("ios")}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold cursor-pointer ${
                  activeTab === "ios"
                    ? "bg-[var(--bg-panel)] text-[var(--accent-teal)] shadow-xs"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                iPhone
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("desktop")}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold cursor-pointer ${
                  activeTab === "desktop"
                    ? "bg-[var(--bg-panel)] text-[var(--accent-teal)] shadow-xs"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                <Laptop className="h-3.5 w-3.5" />
                PC / Mac
              </button>
            </div>

            {activeTab === "android" && (
              <div className="space-y-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] p-3.5 text-[13px] leading-relaxed">
                {isInstallable ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await install();
                      if (ok) {
                        setShowGuide(false);
                        onInstalled?.();
                      }
                    }}
                    className="w-full rounded-lg bg-[var(--accent-green)] py-2.5 text-xs font-bold text-white cursor-pointer"
                  >
                    Instalo Tani në Android
                  </button>
                ) : (
                  <>
                    <div>
                      <strong>1.</strong> Hape faqen në <strong>Google Chrome</strong> (ose Edge / Samsung Internet).
                    </div>
                    <div>
                      <strong>2.</strong> Prek menunë <strong>⋮</strong> në cepin lart djathtas.
                    </div>
                    <div>
                      <strong>3.</strong> Zgjidh <strong>&ldquo;Instalo aplikacionin&rdquo;</strong> ose <strong>&ldquo;Shto në ekranin kryesor&rdquo;</strong>.
                    </div>
                  </>
                )}
              </div>
            )}

            {activeTab === "ios" && (
              <div className="space-y-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] p-3.5 text-[13px] leading-relaxed">
                <div className="flex items-start gap-2">
                  <span className="font-bold">1.</span>
                  <span>
                    Hape aplikacionin në <strong>Safari</strong> në iPhone ose iPad.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="font-bold">2.</span>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    Prek butonin <strong>Share</strong> (<Share className="inline h-3.5 w-3.5 text-sky-500" />) në shiritin poshtë.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="font-bold">3.</span>
                  <span>
                    Zgjidh <strong>&ldquo;Add to Home Screen&rdquo; / &ldquo;Shto në ekranin kryesor&rdquo;</strong> dhe prek <strong>Add</strong>.
                  </span>
                </div>
              </div>
            )}

            {activeTab === "desktop" && (
              <div className="space-y-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input-muted)] p-3.5 text-[13px] leading-relaxed">
                {isInstallable ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await install();
                      if (ok) {
                        setShowGuide(false);
                        onInstalled?.();
                      }
                    }}
                    className="w-full rounded-lg bg-[var(--accent-green)] py-2.5 text-xs font-bold text-white cursor-pointer"
                  >
                    Instalo Tani në PC / Mac
                  </button>
                ) : (
                  <>
                    <div>
                      <strong>1.</strong> Hape aplikacionin në <strong>Google Chrome</strong> ose <strong>Microsoft Edge</strong>.
                    </div>
                    <div>
                      <strong>2.</strong> Kliko ikonën e instalimit (<strong>⊕ / kompjuter me shigjetë</strong>) në anën e djathtë të shiritit të adresës (URL), ose hap menunë <strong>⋮ → Cast, save, and share → Install WhatsApp Shqip</strong>.
                    </div>
                    <div>
                      <strong>3.</strong> Aplikacioni do të hapet në dritare të pavarur dhe do të shtohet në Desktop / Start Menu / Dock.
                    </div>
                  </>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-input-muted)] py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              Mbyll
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const PWAUpdateBanner: React.FC = () => {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [applying, setApplying] = useState(false);

  React.useEffect(() => {
    const onUpdate = () => setUpdateAvailable(true);
    window.addEventListener("wa:sw-update-available", onUpdate);
    return () => window.removeEventListener("wa:sw-update-available", onUpdate);
  }, []);

  if (!updateAvailable) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 right-4 z-[88] flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-[#0b141a] px-3.5 py-2.5 text-xs text-white shadow-xl">
      <span className="font-semibold">Version i ri gati</span>
      <button
        type="button"
        disabled={applying}
        onClick={async () => {
          setApplying(true);
          try {
            if (window.__applyPwaUpdate) {
              await window.__applyPwaUpdate();
            } else {
              window.location.reload();
            }
          } catch {
            window.location.reload();
          }
        }}
        className="rounded-lg bg-[var(--accent-green)] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
      >
        {applying ? "Po rifreskohet..." : "Përditëso"}
      </button>
      <button
        type="button"
        onClick={() => setUpdateAvailable(false)}
        className="text-slate-400 hover:text-white cursor-pointer"
        aria-label="Mbyll"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 z-[85] flex items-center gap-2 rounded-full bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Modaliteti Offline · Po përdoren të dhënat e ruajtura</span>
    </div>
  );
};
