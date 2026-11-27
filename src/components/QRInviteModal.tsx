import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Link2, QrCode, Users, X } from "lucide-react";
import { apiUrl } from "../utils/apiConfig";
import type { ChatRoom, UserSession } from "../types";

interface QRInviteModalProps {
  open: boolean;
  onClose: () => void;
  session: UserSession;
  kind?: "user" | "group" | "call";
  targetId?: string;
  targetTitle?: string;
  callType?: "audio" | "video";
  onRedeemedChat?: (chat: ChatRoom) => void;
  onRedeemedCall?: (call: {
    callId: string;
    chatId: string;
    callType: "audio" | "video";
    fromUsername: string;
    fromName: string;
    fromInitials: string;
    fromColor: string;
    isGroup: boolean;
    chatName: string;
  }) => void;
}

export const QRInviteModal: React.FC<QRInviteModalProps> = ({
  open,
  onClose,
  session,
  kind = "user",
  targetId,
  targetTitle,
  callType,
  onRedeemedChat,
  onRedeemedCall,
}) => {
  const [tab, setTab] = useState<"share" | "redeem">("share");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [redeemInput, setRedeemInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab("share");
    setFeedback(null);
    setCopied(false);
    let cancelled = false;

    const loadInvite = async () => {
      setLoading(true);
      try {
        const resp = await fetch(apiUrl("/api/invites/create"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({
            kind,
            targetId: targetId || session.username,
            callType,
          }),
        });
        const data = (await resp.json()) as {
          code?: string;
          shareUrl?: string;
          error?: string;
        };
        if (!resp.ok || !data.code || !data.shareUrl) {
          throw new Error(data.error || "Gjenerimi i kodit QR dështoi.");
        }
        if (cancelled) return;
        setInviteCode(data.code);
        setShareUrl(data.shareUrl);
        const pngUrl = await QRCode.toDataURL(data.shareUrl, {
          width: 240,
          margin: 2,
          color: { dark: "#0f172a", light: "#ffffff" },
        });
        if (!cancelled) setQrDataUrl(pngUrl);
      } catch (err) {
        if (!cancelled) {
          setFeedback({
            ok: false,
            text: err instanceof Error ? err.message : "Gabim gjatë gjenerimit të QR Code.",
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadInvite();
    return () => {
      cancelled = true;
    };
  }, [open, kind, targetId, callType, session.token, session.username]);

  if (!open) return null;

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = redeemInput.trim();
    if (!raw) return;
    setLoading(true);
    setFeedback(null);
    try {
      const resp = await fetch(apiUrl("/api/invites/redeem"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ code: raw }),
      });
      const data = (await resp.json()) as {
        kind?: "user" | "group" | "call";
        chat?: ChatRoom;
        call?: {
          callId: string;
          chatId: string;
          callType: "audio" | "video";
          fromUsername: string;
          fromName: string;
          fromInitials: string;
          fromColor: string;
          isGroup: boolean;
          chatName: string;
        };
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || "Kodi nuk u gjet.");
      }
      if (data.chat && onRedeemedChat) {
        onRedeemedChat(data.chat);
        onClose();
        return;
      }
      if (data.call && onRedeemedCall) {
        onRedeemedCall(data.call);
        onClose();
        return;
      }
      setFeedback({ ok: true, text: "Ftesa u pranua me sukses!" });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Verifikimi i ftesës dështoi.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#111b21] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-[#008069] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <QrCode className="w-5 h-5" />
            <div>
              <h3 className="font-semibold text-base leading-tight">Ftesë me QR Code</h3>
              <p className="text-xs text-emerald-100">
                {targetTitle || (kind === "group" ? "Fto anëtarë në grup" : session.username)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/15 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setTab("share")}
            className={`flex-1 py-2.5 text-sm font-medium transition cursor-pointer ${
              tab === "share"
                ? "text-emerald-700 dark:text-emerald-400 border-b-2 border-emerald-600"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            Kodi im QR
          </button>
          <button
            type="button"
            onClick={() => setTab("redeem")}
            className={`flex-1 py-2.5 text-sm font-medium transition cursor-pointer ${
              tab === "redeem"
                ? "text-emerald-700 dark:text-emerald-400 border-b-2 border-emerald-600"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            Bashkohu me Kod / Link
          </button>
        </div>

        <div className="p-5">
          {tab === "share" ? (
            <div className="flex flex-col items-center text-center">
              {loading && !qrDataUrl ? (
                <div className="w-56 h-56 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse flex items-center justify-center text-xs text-slate-500">
                  Duke gjeneruar QR...
                </div>
              ) : qrDataUrl ? (
                <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-sm">
                  <img src={qrDataUrl} alt="QR Invite" className="w-52 h-52 object-contain" />
                </div>
              ) : null}

              {inviteCode && (
                <div className="mt-4 w-full">
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                    Kodi i ftesës
                  </p>
                  <div className="font-mono text-lg font-bold tracking-widest text-slate-900 dark:text-slate-100 tabular-nums">
                    {inviteCode}
                  </div>
                </div>
              )}

              {shareUrl && (
                <div className="mt-4 w-full flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="flex-1 text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#202c33] text-slate-700 dark:text-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "U kopjua" : "Kopjo"}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={(e) => void handleRedeem(e)} className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Vendos kodin e ftesës ose linkun që ke marrë nga kontakti apo grupi për t'u bashkuar menjëherë.
              </p>
              <div className="relative">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={redeemInput}
                  onChange={(e) => setRedeemInput(e.target.value)}
                  placeholder="Shkruaj kodin (p.sh. A1B2C3D4) ose linkun..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#202c33] text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
                />
              </div>
              <button
                type="submit"
                disabled={loading || !redeemInput.trim()}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Users className="w-4 h-4" />
                {loading ? "Duke verifikuar..." : "Prano Ftesën"}
              </button>
            </form>
          )}

          {feedback && (
            <p
              className={`mt-3 text-xs text-center font-medium ${
                feedback.ok ? "text-emerald-600" : "text-rose-500"
              }`}
            >
              {feedback.text}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
