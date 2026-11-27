package al.whatsappshqip.e2ee;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "NativeCallBridge")
public class NativeCallBridgePlugin extends Plugin {

    private static NativeCallBridgePlugin activeInstance;
    private static JSObject pendingCallAction;
    private static String pendingOpenChatId;

    @Override
    public void load() {
        activeInstance = this;
        Activity activity = getActivity();
        if (activity != null) {
            MainActivity.applyScreenProtection(activity, MainActivity.isScreenProtectionEnabled());
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void setScreenProtection(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", true);
        MainActivity.applyScreenProtection(getActivity(), enabled);
        call.resolve();
    }

    @PluginMethod
    public void setCallLockScreenMode(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", false);
        MainActivity.setCallLockScreenMode(getActivity(), enabled);
        call.resolve();
    }

    @PluginMethod
    public void setCallAudioMode(PluginCall call) {
        boolean inCall = call.getBoolean("inCall", false);
        boolean speaker = call.getBoolean("speaker", true);
        MainActivity.setCallAudioMode(getContext(), inCall, speaker);
        call.resolve();
    }

    @PluginMethod
    public void startOngoingCallService(PluginCall call) {
        String title = call.getString("title", "WhatsApp Shqip");
        boolean isVideo = call.getBoolean("isVideo", false);
        ActiveCallService.start(getContext(), title, isVideo);
        call.resolve();
    }

    @PluginMethod
    public void stopOngoingCallService(PluginCall call) {
        ActiveCallService.stop(getContext());
        call.resolve();
    }

    @PluginMethod
    public void stopRinging(PluginCall call) {
        CallRingerService.stop(getContext());
        try {
            Intent closeIntent = new Intent(IncomingCallActivity.ACTION_CLOSE_INCOMING_CALL);
            closeIntent.setPackage(getContext().getPackageName());
            getContext().sendBroadcast(closeIntent);
        } catch (Throwable ignored) {}

        call.resolve();
    }

    @PluginMethod
    public void getPendingCallAction(PluginCall call) {
        JSObject pending;
        synchronized (NativeCallBridgePlugin.class) {
            pending = pendingCallAction;
            pendingCallAction = null;
        }
        JSObject result = new JSObject();
        result.put("pending", pending);
        call.resolve(result);
    }

    @PluginMethod
    public void getPendingOpenChat(PluginCall call) {
        String chatId;
        synchronized (NativeCallBridgePlugin.class) {
            chatId = pendingOpenChatId;
            pendingOpenChatId = null;
        }
        JSObject result = new JSObject();
        if (chatId != null && !chatId.isEmpty()) {
            result.put("chatId", chatId);
        }
        call.resolve(result);
    }

    @PluginMethod
    public void getVoipToken(PluginCall call) {
        JSObject result = new JSObject();
        result.put("token", null);
        call.resolve(result);
    }

    @PluginMethod
    public void checkFullScreenIntentPermission(PluginCall call) {
        boolean granted = true;
        if (Build.VERSION.SDK_INT >= 34) {
            NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                granted = nm.canUseFullScreenIntent();
            }
        }
        JSObject result = new JSObject();
        result.put("granted", granted);
        result.put("needsPermission", Build.VERSION.SDK_INT >= 34 && !granted);
        result.put("androidSdk", Build.VERSION.SDK_INT);
        call.resolve(result);
    }

    @PluginMethod
    public void requestFullScreenIntentPermission(PluginCall call) {
        Activity activity = getActivity();
        Context ctx = activity != null ? activity : getContext();
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= 34) {
                intent = new Intent(
                    Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                    Uri.parse("package:" + ctx.getPackageName())
                );
            } else {
                intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
            }
            if (activity == null) {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            }
            ctx.startActivity(intent);
        } catch (Throwable ignored) {
            try {
                Intent fallback = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
                if (activity == null) {
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                }
                ctx.startActivity(fallback);
            } catch (Throwable ignored2) {}
        }
        call.resolve();
    }

    public static synchronized void deliverCallAction(JSObject payload) {
        if (payload == null) return;
        if (activeInstance != null && activeInstance.getBridge() != null && activeInstance.hasListeners("incomingCallAction")) {
            activeInstance.notifyListeners("incomingCallAction", payload, true);
        } else {
            pendingCallAction = payload;
        }
    }

    public static synchronized void deliverOpenChat(String chatId) {
        if (chatId == null || chatId.isEmpty()) return;
        if (activeInstance != null && activeInstance.getBridge() != null && activeInstance.hasListeners("openChatAction")) {
            JSObject obj = new JSObject();
            obj.put("chatId", chatId);
            activeInstance.notifyListeners("openChatAction", obj, true);
        } else {
            pendingOpenChatId = chatId;
        }
    }

    public static void deliverOrQueueFromIntent(Intent intent) {
        if (intent == null) return;

        String openChatId = intent.getStringExtra("openChatId");
        if (openChatId != null && !openChatId.isEmpty()) {
            intent.removeExtra("openChatId");
            deliverOpenChat(openChatId);
        }

        String callId = intent.getStringExtra("callId");
        String chatId = intent.getStringExtra("chatId");
        if (callId == null || callId.isEmpty() || chatId == null || chatId.isEmpty()) {
            return;
        }

        String rawAction = intent.getStringExtra("callAction");
        String callAction = ("answer".equals(rawAction) || "decline".equals(rawAction)) ? rawAction : "open";
        String callType = "video".equals(intent.getStringExtra("callType")) ? "video" : "audio";

        JSObject payload = new JSObject();
        payload.put("chatId", chatId);
        payload.put("callId", callId);
        payload.put("callType", callType);
        payload.put("callAction", callAction);

        String senderName = intent.getStringExtra("callerName");
        String senderInitials = intent.getStringExtra("callerInitials");
        String senderColor = intent.getStringExtra("callerColor");
        if (senderName != null && !senderName.isEmpty()) payload.put("senderName", senderName);
        if (senderInitials != null && !senderInitials.isEmpty()) payload.put("senderInitials", senderInitials);
        if (senderColor != null && !senderColor.isEmpty()) payload.put("senderColor", senderColor);

        intent.removeExtra("callId");
        intent.removeExtra("chatId");
        intent.removeExtra("callAction");
        intent.removeExtra("callType");
        intent.removeExtra("fromCallScreen");

        deliverCallAction(payload);
    }
}
