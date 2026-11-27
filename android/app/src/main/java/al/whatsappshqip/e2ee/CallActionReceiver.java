package al.whatsappshqip.e2ee;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import com.getcapacitor.JSObject;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

public class CallActionReceiver extends BroadcastReceiver {

    public static final String ACTION_ANSWER = "al.whatsappshqip.e2ee.ACTION_ANSWER";
    public static final String ACTION_DECLINE = "al.whatsappshqip.e2ee.ACTION_DECLINE";
    private static final String DEFAULT_DECLINE_URL =
        "https://ais-pre-ktt6avz7xnqqh2xu33kcba-84403499208.europe-west2.run.app/api/calls/decline-push";
    private static final ExecutorService NETWORK_EXECUTOR = Executors.newSingleThreadExecutor();

    public static Intent buildActionIntent(
        Context context,
        String action,
        String callId,
        String chatId,
        String callType,
        String callerName,
        String callerInitials,
        String callerColor,
        String declineToken,
        String declineUrl
    ) {
        Intent intent = new Intent(context, CallActionReceiver.class);
        intent.setAction(action);
        intent.putExtra("callId", callId);
        intent.putExtra("chatId", chatId);
        intent.putExtra("callType", callType);
        intent.putExtra("callerName", callerName);
        intent.putExtra("callerInitials", callerInitials);
        intent.putExtra("callerColor", callerColor);
        intent.putExtra("declineToken", declineToken);
        intent.putExtra("declineUrl", declineUrl);
        return intent;
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        String callId = nonNull(intent.getStringExtra("callId"));
        String chatId = nonNull(intent.getStringExtra("chatId"));
        String callType = "video".equals(intent.getStringExtra("callType")) ? "video" : "audio";
        String callerName = nonNull(intent.getStringExtra("callerName"));
        String callerInitials = nonNull(intent.getStringExtra("callerInitials"));
        String callerColor = nonNull(intent.getStringExtra("callerColor"));
        String declineToken = nonNull(intent.getStringExtra("declineToken"));
        String declineUrl = nonNull(intent.getStringExtra("declineUrl"));

        CallRingerService.stop(context);

        Intent closeIntent = new Intent(IncomingCallActivity.ACTION_CLOSE_INCOMING_CALL);
        closeIntent.setPackage(context.getPackageName());
        closeIntent.putExtra("callId", callId);
        context.sendBroadcast(closeIntent);

        if (ACTION_DECLINE.equals(action)) {
            if (!callId.isEmpty() && !chatId.isEmpty()) {
                JSObject payload = new JSObject();
                payload.put("chatId", chatId);
                payload.put("callId", callId);
                payload.put("callType", callType);
                payload.put("callAction", "decline");
                if (!callerName.isEmpty()) payload.put("senderName", callerName);
                NativeCallBridgePlugin.deliverCallAction(payload);
            }

            if (!callId.isEmpty() && !chatId.isEmpty() && !declineToken.isEmpty()) {
                final PendingResult pendingResult = goAsync();
                final String targetUrl =
                    declineUrl.startsWith("https://") ? declineUrl : DEFAULT_DECLINE_URL;
                NETWORK_EXECUTOR.execute(() -> {
                    try {
                        sendDeclineHttpRequest(targetUrl, callId, chatId, declineToken);
                    } finally {
                        pendingResult.finish();
                    }
                });
            }
        } else if (ACTION_ANSWER.equals(action)) {
            Intent mainIntent = new Intent(context, MainActivity.class);
            mainIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK |
                Intent.FLAG_ACTIVITY_CLEAR_TOP |
                Intent.FLAG_ACTIVITY_SINGLE_TOP
            );
            mainIntent.putExtra("callId", callId);
            mainIntent.putExtra("chatId", chatId);
            mainIntent.putExtra("callType", callType);
            mainIntent.putExtra("callAction", "answer");
            mainIntent.putExtra("callerName", callerName);
            mainIntent.putExtra("callerInitials", callerInitials);
            mainIntent.putExtra("callerColor", callerColor);
            mainIntent.putExtra("fromCallScreen", true);
            try {
                context.startActivity(mainIntent);
            } catch (Throwable ignored) {}
        }
    }

    private static void sendDeclineHttpRequest(
        String urlStr,
        String callId,
        String chatId,
        String declineToken
    ) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");

            JSONObject body = new JSONObject();
            body.put("callId", callId);
            body.put("chatId", chatId);
            body.put("declineToken", declineToken);

            byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
            conn.setFixedLengthStreamingMode(bytes.length);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
            }
            conn.getResponseCode();
        } catch (Throwable ignored) {
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private static String nonNull(String val) {
        return val != null ? val : "";
    }
}
