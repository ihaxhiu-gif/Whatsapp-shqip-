package al.whatsappshqip.e2ee;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

public class CallFirebaseMessagingService extends FirebaseMessagingService {

    public static final String CALL_CHANNEL_ID = "wa_shqip_incoming_calls_v3";
    public static final String MSG_CHANNEL_ID = "wa_shqip_messages_v1";
    public static final String SILENT_MSG_CHANNEL_ID = "wa_shqip_messages_silent_v1";
    public static final int INCOMING_CALL_NOTIFICATION_ID = 44019;

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        try {
            PushNotificationsPlugin.onNewToken(token);
        } catch (Throwable ignored) {}
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        Map<String, String> data = remoteMessage.getData();
        String type = data.get("type");

        if ("incoming_call".equals(type)) {
            handleIncomingCall(data);
            return;
        }

        if ("call_ended".equals(type)) {
            handleCallEnded(data);
            return;
        }

        if ("new_message".equals(type) || "chat_request".equals(type) || "group_invite".equals(type)) {
            handleIncomingMessageNotification(data);
            try {
                PushNotificationsPlugin.sendRemoteMessage(remoteMessage);
            } catch (Throwable ignored) {}
            return;
        }

        try {
            PushNotificationsPlugin.sendRemoteMessage(remoteMessage);
        } catch (Throwable ignored) {}
    }

    private void handleIncomingCall(Map<String, String> data) {
        String callId = nonNull(data.get("callId"));
        String chatId = nonNull(data.get("chatId"));
        String callType = "video".equals(data.get("callType")) ? "video" : "audio";
        String callerName = nonNull(data.get("callerName"));
        String callerInitials = nonNull(data.get("callerInitials"));
        String callerColor = nonNull(data.get("callerColor"));
        String declineToken = nonNull(data.get("declineToken"));
        String declineUrl = nonNull(data.get("declineUrl"));
        String isGroup = nonNull(data.get("isGroup"));
        String chatName = nonNull(data.get("chatName"));

        CallRingerHelper.wakeScreenBriefly(this);

        Intent fullScreenIntent = new Intent(this, IncomingCallActivity.class);
        fullScreenIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_SINGLE_TOP |
            Intent.FLAG_ACTIVITY_CLEAR_TOP |
            Intent.FLAG_ACTIVITY_NO_USER_ACTION
        );
        fullScreenIntent.putExtra("callId", callId);
        fullScreenIntent.putExtra("chatId", chatId);
        fullScreenIntent.putExtra("callType", callType);
        fullScreenIntent.putExtra("callerName", callerName);
        fullScreenIntent.putExtra("callerInitials", callerInitials);
        fullScreenIntent.putExtra("callerColor", callerColor);
        fullScreenIntent.putExtra("declineToken", declineToken);
        fullScreenIntent.putExtra("declineUrl", declineUrl);
        fullScreenIntent.putExtra("isGroup", isGroup);
        fullScreenIntent.putExtra("chatName", chatName);

        CallRingerService.startForIncomingCall(this, fullScreenIntent);

        try {
            startActivity(fullScreenIntent);
        } catch (Throwable ignored) {}
    }

    private void handleCallEnded(Map<String, String> data) {
        CallRingerService.stop(this);

        Intent closeIntent = new Intent(IncomingCallActivity.ACTION_CLOSE_INCOMING_CALL);
        closeIntent.setPackage(getPackageName());
        closeIntent.putExtra("callId", nonNull(data.get("callId")));
        sendBroadcast(closeIntent);
    }

    private void handleIncomingMessageNotification(Map<String, String> data) {
        String chatId = nonNull(data.get("chatId"));
        boolean isSilent = "1".equals(data.get("silent"));

        ensureMessageChannels();

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_CLEAR_TOP |
            Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        if (!chatId.isEmpty()) {
            openIntent.putExtra("openChatId", chatId);
        }

        int notifId = 50001;
        PendingIntent contentPendingIntent = PendingIntent.getActivity(
            this,
            notifId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String channelId = isSilent ? SILENT_MSG_CHANNEL_ID : MSG_CHANNEL_ID;
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, channelId)
            .setSmallIcon(getApplicationInfo().icon)
            .setContentTitle("WhatsApp Shqip")
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(isSilent ? NotificationCompat.PRIORITY_LOW : NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(contentPendingIntent);

        if (!isSilent) {
            builder.setDefaults(NotificationCompat.DEFAULT_SOUND | NotificationCompat.DEFAULT_VIBRATE);
        } else {
            builder.setSilent(true);
        }

        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(notifId, builder.build());
        }
    }

    private void ensureMessageChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (nm.getNotificationChannel(MSG_CHANNEL_ID) == null) {
            NotificationChannel ch = new NotificationChannel(
                MSG_CHANNEL_ID,
                "Mesazhe & Ftesa në Kohë Reale",
                NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription("Njoftime të menjëhershme në Lock Screen për mesazhe dhe ftesa");
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[] { 0, 180, 80, 180 });
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), attrs);
            nm.createNotificationChannel(ch);
        }

        if (nm.getNotificationChannel(SILENT_MSG_CHANNEL_ID) == null) {
            NotificationChannel silentCh = new NotificationChannel(
                SILENT_MSG_CHANNEL_ID,
                "Mesazhe të heshtura",
                NotificationManager.IMPORTANCE_LOW
            );
            silentCh.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            silentCh.setSound(null, null);
            silentCh.enableVibration(false);
            nm.createNotificationChannel(silentCh);
        }
    }

    private static String nonNull(String val) {
        return val != null ? val : "";
    }
}
