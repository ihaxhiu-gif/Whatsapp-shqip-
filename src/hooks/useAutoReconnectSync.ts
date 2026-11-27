import { useEffect, useRef, useState } from "react";

interface UseAutoReconnectSyncOptions {
  token: string | null | undefined;
  wsUrl: string;
  onMessage: (evt: Record<string, unknown>) => void;
  onAuthenticated?: (ws: WebSocket) => void;
  onForegroundResync?: () => void;
}

export function useAutoReconnectSync({
  token,
  wsUrl,
  onMessage,
  onAuthenticated,
  onForegroundResync,
}: UseAutoReconnectSyncOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const retryAttemptRef = useRef(0);

  const onMessageRef = useRef(onMessage);
  const onAuthRef = useRef(onAuthenticated);
  const onResyncRef = useRef(onForegroundResync);
  onMessageRef.current = onMessage;
  onAuthRef.current = onAuthenticated;
  onResyncRef.current = onForegroundResync;

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      onResyncRef.current?.();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!token) {
      setWsConnected(false);
      return;
    }

    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;

    const connect = () => {
      if (disposed) return;
      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          retryAttemptRef.current = 0;
          ws.send(JSON.stringify({ type: "auth", token }));
          if (pingTimer) clearInterval(pingTimer);
          pingTimer = setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: "ping" }));
            }
          }, 20_000);
        };

        ws.onmessage = (event) => {
          try {
            const parsed = JSON.parse(String(event.data || "{}")) as Record<string, unknown>;
            if (parsed.type === "auth:ok") {
              setWsConnected(true);
              onAuthRef.current?.(ws);
              return;
            }
            onMessageRef.current(parsed);
          } catch {
            // ignore malformed packet
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          if (pingTimer) {
            clearInterval(pingTimer);
            pingTimer = null;
          }
          if (!disposed) {
            const delay = Math.min(8000, 1000 * Math.pow(2, retryAttemptRef.current));
            retryAttemptRef.current = Math.min(4, retryAttemptRef.current + 1);
            reconnectTimer = setTimeout(connect, delay);
          }
        };

        ws.onerror = () => {
          // onclose handles reconnect
        };
      } catch {
        if (!disposed) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      }
    };

    connect();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        onResyncRef.current?.();
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
          if (reconnectTimer) clearTimeout(reconnectTimer);
          connect();
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      disposed = true;
      setWsConnected(false);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      try {
        wsRef.current?.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    };
  }, [token, wsUrl]);

  return { wsRef, wsConnected, isOnline };
}
