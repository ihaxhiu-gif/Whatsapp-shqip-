package al.whatsappshqip.e2ee;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.annotation.NonNull;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static volatile boolean screenProtectionEnabled = true;

    public static boolean isScreenProtectionEnabled() {
        return screenProtectionEnabled;
    }

    public static void applyScreenProtection(Activity activity, boolean enabled) {
        screenProtectionEnabled = enabled;
        if (activity == null) return;
        activity.runOnUiThread(() -> {
            if (enabled) {
                activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            } else {
                activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            }
        });
    }

    @SuppressWarnings("deprecation")
    public static void setCallLockScreenMode(Activity activity, boolean enabled) {
        if (activity == null) return;
        activity.runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                activity.setShowWhenLocked(enabled);
                activity.setTurnScreenOn(enabled);
            }
            if (enabled) {
                activity.getWindow().addFlags(
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON |
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
                    WindowManager.LayoutParams.FLAG_ALLOW_LOCK_WHILE_SCREEN_ON
                );
            } else {
                activity.getWindow().clearFlags(
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON |
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
                    WindowManager.LayoutParams.FLAG_ALLOW_LOCK_WHILE_SCREEN_ON
                );
            }
        });
    }

    @SuppressWarnings("deprecation")
    public static void setCallAudioMode(Context ctx, boolean inCall, boolean speakerOn) {
        if (ctx == null) return;
        try {
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            if (inCall) {
                am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    if (speakerOn) {
                        for (AudioDeviceInfo dev : am.getAvailableCommunicationDevices()) {
                            if (dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                                am.setCommunicationDevice(dev);
                                break;
                            }
                        }
                    } else {
                        am.clearCommunicationDevice();
                    }
                } else {
                    am.setSpeakerphoneOn(speakerOn);
                }
            } else {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    am.clearCommunicationDevice();
                } else {
                    am.setSpeakerphoneOn(false);
                }
                am.setMode(AudioManager.MODE_NORMAL);
            }
        } catch (Throwable ignored) {}
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeCallBridgePlugin.class);
        super.onCreate(savedInstanceState);
        configureWebViewForCalls();
        applyScreenProtection(this, screenProtectionEnabled);
        handleCallLaunchIntent(getIntent());
    }

    private void configureWebViewForCalls() {
        try {
            if (this.bridge == null) return;
            WebView webView = this.bridge.getWebView();
            if (webView == null) return;
            webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
            WebSettings settings = webView.getSettings();
            if (settings != null) {
                settings.setMediaPlaybackRequiresUserGesture(false);
                settings.setDomStorageEnabled(true);
            }
        } catch (Throwable ignored) {}
    }

    @Override
    protected void onNewIntent(@NonNull Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleCallLaunchIntent(intent);
    }

    private void handleCallLaunchIntent(Intent intent) {
        if (intent == null) return;
        String callAction = intent.getStringExtra("callAction");
        boolean fromCallScreen = intent.getBooleanExtra("fromCallScreen", false);
        if (fromCallScreen || "answer".equals(callAction)) {
            setCallLockScreenMode(this, true);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                try {
                    KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
                    if (km != null && km.isKeyguardLocked()) {
                        km.requestDismissKeyguard(this, null);
                    }
                } catch (Throwable ignored) {}
            }
        }
        if ("answer".equals(callAction) || "decline".equals(callAction)) {
            CallRingerService.stop(this);
            Intent closeIntent = new Intent(IncomingCallActivity.ACTION_CLOSE_INCOMING_CALL);
            closeIntent.setPackage(getPackageName());
            closeIntent.putExtra("callId", intent.getStringExtra("callId"));
            sendBroadcast(closeIntent);
        }
        NativeCallBridgePlugin.deliverOrQueueFromIntent(intent);
    }
}
