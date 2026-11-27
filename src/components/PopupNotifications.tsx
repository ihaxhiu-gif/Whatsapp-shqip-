import React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell, Phone, PhoneOff, Video, X } from "lucide-react";
import type { PopupNotification } from "../types.ts";

interface PopupNotificationsProps {
  notifications: PopupNotification[];
  onDismiss: (id: string) => void;
  onOpenChat: (chatId: string, notifId: string) => void;
  onAcceptCall?: (notif: PopupNotification) => void;
  onDeclineCall?: (notif: PopupNotification) => void;
}

export const PopupNotifications: React.FC<PopupNotificationsProps> = ({
  notifications,
  onDismiss,
  onOpenChat,
  onAcceptCall,
  onDeclineCall,
}) => {
  return (
    <div className="pointer-events-none fixed top-[max(12px,env(safe-area-inset-top))] left-3 right-3 sm:left-auto z-[90] flex sm:w-[360px] flex-col gap-2.5">
      <AnimatePresence initial={false}>
        {notifications.map((n) => (
          <motion.div
            key={n.id}
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40, scale: 0.95 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto rounded-2xl border border-[var(--border-color)] bg-[var(--bg-panel)]/95 backdrop-blur-md p-3.5 shadow-[var(--shadow-soft)]"
          >
            <div className="flex items-start gap-3">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                style={{ backgroundColor: n.color || "#008069" }}
              >
                {n.initials || "U"}
              </div>

              <div
                className={`min-w-0 flex-1 ${n.chatId && n.kind !== "call" ? "cursor-pointer" : ""}`}
                onClick={() => {
                  if (n.chatId && n.kind !== "call") {
                    onOpenChat(n.chatId, n.id);
                  }
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13.5px] font-bold text-[var(--text-primary)]">
                    {n.title}
                  </span>
                  <span className="shrink-0 text-[10.5px] text-[var(--text-muted)] tabular-nums">
                    {n.time}
                  </span>
                </div>

                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-teal)]">
                  <Bell className="h-3 w-3 shrink-0" />
                  <span className="truncate">{n.senderUsername}</span>
                </div>

                <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-[var(--text-secondary)]">
                  {n.body}
                </p>

                {n.kind === "call" && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onAcceptCall?.(n)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-green)] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 cursor-pointer"
                    >
                      {n.callType === "video" ? (
                        <Video className="h-3.5 w-3.5" />
                      ) : (
                        <Phone className="h-3.5 w-3.5" />
                      )}
                      Përgjigju
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeclineCall?.(n)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
                    >
                      <PhoneOff className="h-3.5 w-3.5" />
                      Refuzo
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                aria-label="Mbyll njoftimin"
                onClick={() => onDismiss(n.id)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
