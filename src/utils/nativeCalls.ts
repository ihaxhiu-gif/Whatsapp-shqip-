import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { apiUrl } from "./apiConfig.ts";

export interface NativeCallActionPayload {
  chatId: string;
  callId: string;
  callType: "audio" | "video";
  callAction: "answer" | "decline" | "open";
  senderName?: string;
  senderInitials?: string;
  senderColor?: string;
}

export interface FullScreenIntentPermissionStatus {
  granted: boolean;
  needsPermission: boolean;
  androidSdk: number;
}

interface NativeCallBridgePlugin {
  stopRinging(): Promise<void>;
  getPendingCallAction(): Promise<{ pending?: NativeCallActionPayload | null }>;
  getPendingOpenChat(): Promise<{ chatId?: string | null }>;
  getVoipToken(): Promise<{ token?: string | null; bundleId?: string | null }>;
  setScreenProtection(options: { enabled: boolean }): Promise<void>;
  setCallLockScreenMode(options: { enabled: boolean }): Promise<void>;
  setCallAudioMode(options: { inCall: boolean; speaker?: boolean }): Promise<void>;
  startOngoingCallService(options: { title: string; isVideo: boolean }): Promise<void>;
  stopOngoingCallService(): Promise<void>;
  checkFullScreenIntentPermission(): Promise<FullScreenIntentPermissionStatus>;
  requestFullScreenIntentPermission(): Promise<void>;
  addListener(
    eventName: "incomingCallAction",
    listenerFunc: (data: NativeCallActionPayload) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "openChatAction",
    listenerFunc: (data: { chatId: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "voipTokenUpdated",
    listenerFunc: (data: { token: string; bundleId?: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "screenshotAttempted",
    listenerFunc: () => void
  ): Promise<PluginListenerHandle>;
}

const NativeCallBridge = registerPlugin<NativeCallBridgePlugin>("NativeCallBridge");

export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getCapacitorPlatform(): string {
  try {
    return Capacitor.getPlatform();
  } catch {
    return "web";
  }
}

export function stopNativeIncomingRinging(): void {
  if (!isCapacitorNative()) return;
  NativeCallBridge.stopRinging().catch(() => {});
}

export function setNativeScreenProtection(enabled: boolean): void {
  if (!isCapacitorNative()) return;
  NativeCallBridge.setScreenProtection({ enabled }).catch(() => {});
}

export function setNativeCallLockScreenMode(enabled: boolean): void {
  if (!isCapacitorNative()) return;
  NativeCallBridge.setCallLockScreenMode({ enabled }).catch(() => {});
}

export function setNativeCallAudioMode(inCall: boolean, speaker = true): void {
  if (!isCapacitorNative()) return;
  NativeCallBridge.setCallAudioMode({ inCall, speaker }).catch(() => {});
}

export function startNativeOngoingCallService(title: string, isVideo: boolean): void {
  if (!isCapacitorNative()) return;
  NativeCallBridge.startOngoingCallService({ title, isVideo }).catch(() => {});
}

export function stopNativeOngoingCallService(): void {
  if (!isCapacitorNative()) return;
  NativeCallBridge.stopOngoingCallService().catch(() => {});
}

export async function checkNativeFullScreenIntentPermission(): Promise<FullScreenIntentPermissionStatus> {
  if (!isCapacitorNative() || getCapacitorPlatform() !== "android") {
    return { granted: true, needsPermission: false, androidSdk: 0 };
  }
  try {
    return await NativeCallBridge.checkFullScreenIntentPermission();
  } catch {
    return { granted: true, needsPermission: false, androidSdk: 0 };
  }
}

export async function requestNativeFullScreenIntentPermission(): Promise<void> {
  if (!isCapacitorNative() || getCapacitorPlatform() !== "android") return;
  try {
    await NativeCallBridge.requestFullScreenIntentPermission();
  } catch {
    // ignore
  }
}

export async function requestNativePushOnboarding(): Promise<"granted" | "denied" | "prompt"> {
  if (!isCapacitorNative()) return "granted";
  try {
    const status = await PushNotifications.checkPermissions();
    let receive = status.receive;
    if (receive === "prompt" || receive === "prompt-with-rationale") {
      const requested = await PushNotifications.requestPermissions();
      receive = requested.receive;
    }
    if (receive === "granted") {
      await PushNotifications.register();
      return "granted";
    }
    return receive === "denied" ? "denied" : "prompt";
  } catch {
    return "prompt";
  }
}

export function subscribeNativeScreenshotAttempt(onAttempt: () => void): () => void {
  if (!isCapacitorNative()) return () => {};
  let disposed = false;
  let handle: PluginListenerHandle | null = null;
  NativeCallBridge.addListener("screenshotAttempted", () => {
    if (!disposed) onAttempt();
  })
    .then((h) => {
      if (disposed) {
        void h.remove().catch(() => {});
      } else {
        handle = h;
      }
    })
    .catch(() => {});

  return () => {
    disposed = true;
    if (handle) {
      void handle.remove().catch(() => {});
    }
  };
}

async function registerNativeTokenWithServer(
  authToken: string,
  deviceToken: string,
  platform: "android_fcm" | "ios_apns" | "ios_voip",
  bundleId?: string
): Promise<boolean> {
  if (!authToken || !deviceToken) return false;
  try {
    const resp = await fetch(apiUrl("/api/push/native/register"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        token: deviceToken,
        platform,
        ...(bundleId ? { bundleId } : {}),
      }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export function initNativeCallBridge(opts: {
  authToken: string;
  onCallAction: (payload: NativeCallActionPayload) => void;
  onOpenChat?: (chatId: string) => void;
  onNativeRegistered?: () => void;
}): () => void {
  if (!isCapacitorNative() || !opts.authToken) {
    return () => {};
  }

  let disposed = false;
  const handles: PluginListenerHandle[] = [];
  const platform = getCapacitorPlatform();
  const seenCallEvents = new Map<string, number>();

  const forwardCallData = (raw: Partial<NativeCallActionPayload> | null | undefined) => {
    if (!raw || !raw.chatId || !raw.callId) return;
    const action: "answer" | "decline" | "open" =
      raw.callAction === "answer" || raw.callAction === "decline"
        ? raw.callAction
        : "open";
    const callId = String(raw.callId);
    const dedupeKey = `${callId}:${action}`;
    const now = Date.now();
    const prevTs = seenCallEvents.get(dedupeKey) || 0;
    if (now - prevTs < 15000) return;
    seenCallEvents.set(dedupeKey, now);
    if (seenCallEvents.size > 40) {
      for (const [k, ts] of seenCallEvents.entries()) {
        if (now - ts > 30000) seenCallEvents.delete(k);
      }
    }

    opts.onCallAction({
      chatId: String(raw.chatId),
      callId,
      callType: raw.callType === "video" ? "video" : "audio",
      callAction: action,
      senderName: raw.senderName ? String(raw.senderName) : undefined,
      senderInitials: raw.senderInitials ? String(raw.senderInitials) : undefined,
      senderColor: raw.senderColor ? String(raw.senderColor) : undefined,
    });
  };

  (async () => {
    try {
      const regHandle = await PushNotifications.addListener("registration", async (token) => {
        if (disposed || !token?.value) return;
        const plat = platform === "ios" ? "ios_apns" : "android_fcm";
        const ok = await registerNativeTokenWithServer(opts.authToken, token.value, plat);
        if (ok && !disposed) opts.onNativeRegistered?.();
      });
      handles.push(regHandle);

      const errHandle = await PushNotifications.addListener("registrationError", () => {
        // Handled silently; web/ws/voip fallbacks remain active
      });
      handles.push(errHandle);

      const actionHandle = await PushNotifications.addListener(
        "pushNotificationActionPerformed",
        (notification) => {
          if (disposed) return;
          const data = notification?.notification?.data as Record<string, unknown> | undefined;
          if (!data || !data.chatId) return;
          if (!data.callId) {
            opts.onOpenChat?.(String(data.chatId));
            return;
          }
          const actId = notification.actionId;
          forwardCallData({
            chatId: String(data.chatId),
            callId: String(data.callId),
            callType: data.callType === "video" ? "video" : "audio",
            callAction:
              actId === "answer" ? "answer" : actId === "decline" ? "decline" : "open",
            senderName: data.callerName ? String(data.callerName) : undefined,
            senderInitials: data.callerInitials ? String(data.callerInitials) : undefined,
            senderColor: data.callerColor ? String(data.callerColor) : undefined,
          });
        }
      );
      handles.push(actionHandle);

      const bridgeHandle = await NativeCallBridge.addListener("incomingCallAction", (data) => {
        if (disposed) return;
        forwardCallData(data);
      });
      handles.push(bridgeHandle);

      const openChatHandle = await NativeCallBridge.addListener("openChatAction", (data) => {
        if (disposed || !data?.chatId) return;
        opts.onOpenChat?.(String(data.chatId));
      });
      handles.push(openChatHandle);

      const voipHandle = await NativeCallBridge.addListener("voipTokenUpdated", async (data) => {
        if (disposed || !data?.token) return;
        const ok = await registerNativeTokenWithServer(
          opts.authToken,
          String(data.token),
          "ios_voip",
          data.bundleId ? String(data.bundleId) : undefined
        );
        if (ok && !disposed) opts.onNativeRegistered?.();
      });
      handles.push(voipHandle);

      try {
        const pendingRes = await NativeCallBridge.getPendingCallAction();
        if (!disposed && pendingRes?.pending) {
          forwardCallData(pendingRes.pending);
        }
      } catch {
        // Optional when native layer is not compiled yet
      }

      try {
        const pendingChat = await NativeCallBridge.getPendingOpenChat();
        if (!disposed && pendingChat?.chatId) {
          opts.onOpenChat?.(String(pendingChat.chatId));
        }
      } catch {
        // ignore
      }

      if (platform === "ios") {
        try {
          const voipInfo = await NativeCallBridge.getVoipToken();
          if (!disposed && voipInfo?.token) {
            const ok = await registerNativeTokenWithServer(
              opts.authToken,
              String(voipInfo.token),
              "ios_voip",
              voipInfo.bundleId ? String(voipInfo.bundleId) : undefined
            );
            if (ok && !disposed) opts.onNativeRegistered?.();
          }
        } catch {
          // ignore
        }
      }

      const permStatus = await PushNotifications.checkPermissions();
      let finalReceive = permStatus.receive;
      if (finalReceive === "prompt" || finalReceive === "prompt-with-rationale") {
        const requested = await PushNotifications.requestPermissions();
        finalReceive = requested.receive;
      }
      if (finalReceive === "granted" && !disposed) {
        await PushNotifications.register();
      }
    } catch {
      // Safe no-op when native plugin is unavailable
    }
  })();

  return () => {
    disposed = true;
    for (const h of handles) {
      void h.remove().catch(() => {});
    }
  };
}
