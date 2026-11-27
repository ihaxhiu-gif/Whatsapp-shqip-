package al.whatsappshqip.e2ee;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;

public class CallRingerService extends Service {

    public static final String ACTION_START = "al.whatsappshqip.e2ee.CALL_RINGER_START";
    public static final String ACTION_STOP = "al.whatsappshqip.e2ee.CALL_RINGER_STOP";
    private static final long MAX_RING_DURATION_MS = 45_000L;

    private final Handler timeoutHandler = new Handler(Looper.getMainLooper());
    private final Runnable timeoutRunnable = this::stopRingerService;
    private String activeCallId = "";

    public static void startForIncomingCall(Context context, Intent sourceExtras) {
        Intent svc = new Intent(context, CallRingerService.class);
        svc.setAction(ACTION_START);
        if (sourceExtras != null) {
            svc.putExtras(sourceExtras);
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(svc);
            } else {
                context.startService(svc);
            }
        } catch (Throwable t) {
            // Fallback when OEM / Android 14+ restricts background foregroundService start
            CallRingerHelper.startRinging(context);
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                Notification notif = buildIncomingCallNotification(context, svc);
                nm.notify(CallFirebaseMessagingService.INCOMING_CALL_NOTIFICATION_ID, notif);
            }
        }
    }

    public static void stop(Context context) {
        CallRingerHelper.stopRinging();
        try {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(CallFirebaseMessagingService.INCOMING_CALL_NOTIFICATION_ID);
            }
        } catch (Throwable ignored) {}
        try {
            context.stopService(new Intent(context, CallRingerService.class));
        } catch (Throwable ignored) {}
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopRingerService();
            return START_NOT_STICKY;
        }

        activeCallId = intent != null ? nonNull(intent.getStringExtra("callId")) : "";
        ensureIncomingCallChannel(this);
        CallRingerHelper.ensureRinging(this);

        Notification notification = buildIncomingCallNotification(this, intent);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    CallFirebaseMessagingService.INCOMING_CALL_NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_PHONE_CALL
                );
            } else {
                startForeground(CallFirebaseMessagingService.INCOMING_CALL_NOTIFICATION_ID, notification);
            }
        } catch (Throwable t) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.notify(CallFirebaseMessagingService.INCOMING_CALL_NOTIFICATION_ID, notification);
            }
        }

        timeoutHandler.removeCallbacks(timeoutRunnable);
        timeoutHandler.postDelayed(timeoutRunnable, MAX_RING_DURATION_MS);

        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        timeoutHandler.removeCallbacks(timeoutRunnable);
        CallRingerHelper.stopRinging();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void stopRingerService() {
        timeoutHandler.removeCallbacks(timeoutRunnable);
        CallRingerHelper.stopRinging();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForegroundLegacy();
            }
        } catch (Throwable ignored) {}
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(CallFirebaseMessagingService.INCOMING_CALL_NOTIFICATION_ID);
            }
        } catch (Throwable ignored) {}
        if (!activeCallId.isEmpty()) {
            Intent closeIntent = new Intent(IncomingCallActivity.ACTION_CLOSE_INCOMING_CALL);
            closeIntent.setPackage(getPackageName());
            closeIntent.putExtra("callId", activeCallId);
            sendBroadcast(closeIntent);
        }
        stopSelf();
    }

    @SuppressWarnings("deprecation")
    private void stopForegroundLegacy() {
        stopForeground(true);
    }

    public static void ensureIncomingCallChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        try {
            nm.deleteNotificationChannel("wa_shqip_incoming_calls_v2");
        } catch (Throwable ignored) {}

        if (nm.getNotificationChannel(CallFirebaseMessagingService.CALL_CHANNEL_ID) != null) return;

        NotificationChannel channel = new NotificationChannel(
            CallFirebaseMessagingService.CALL_CHANNEL_ID,
            "Thirrje në hyrje (Full-Screen)",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Zile e vazhdueshme dhe ekran i plotë për thirrjet audio/video");
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        channel.setBypassDnd(true);
        // Channel stays silent because CallRingerHelper manages continuous ringtone + vibration cleanly
        channel.setSound(null, null);
        channel.enableVibration(false);
        nm.createNotificationChannel(channel);
    }

    public static Notification buildIncomingCallNotification(Context context, @Nullable Intent extrasSource) {
        ensureIncomingCallChannel(context);

        String callId = extrasSource != null ? nonNull(extrasSource.getStringExtra("callId")) : "";
        String chatId = extrasSource != null ? nonNull(extrasSource.getStringExtra("chatId")) : "";
        String callType = extrasSource != null && "video".equals(extrasSource.getStringExtra("callType"))
            ? "video"
            : "audio";
        String callerName = extrasSource != null ? nonNull(extrasSource.getStringExtra("callerName")) : "";
        String callerInitials = extrasSource != null ? nonNull(extrasSource.getStringExtra("callerInitials")) : "";
        String callerColor = extrasSource != null ? nonNull(extrasSource.getStringExtra("callerColor")) : "";
        String declineToken = extrasSource != null ? nonNull(extrasSource.getStringExtra("declineToken")) : "";
        String declineUrl = extrasSource != null ? nonNull(extrasSource.getStringExtra("declineUrl")) : "";
        String isGroup = extrasSource != null ? nonNull(extrasSource.getStringExtra("isGroup")) : "";
        String chatName = extrasSource != null ? nonNull(extrasSource.getStringExtra("chatName")) : "";

        Intent fullScreenIntent = new Intent(context, IncomingCallActivity.class);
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

        PendingIntent fullScreenPendingIntent = PendingIntent.getActivity(
            context,
            1001,
            fullScreenIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent answerBroadcast = CallActionReceiver.buildActionIntent(
            context,
            CallActionReceiver.ACTION_ANSWER,
            callId,
            chatId,
            callType,
            callerName,
            callerInitials,
            callerColor,
            declineToken,
            declineUrl
        );
        answerBroadcast.setPackage(context.getPackageName());

        PendingIntent answerPendingIntent = PendingIntent.getBroadcast(
            context,
            1002,
            answerBroadcast,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent declineBroadcast = CallActionReceiver.buildActionIntent(
            context,
            CallActionReceiver.ACTION_DECLINE,
            callId,
            chatId,
            callType,
            callerName,
            callerInitials,
            callerColor,
            declineToken,
            declineUrl
        );
        declineBroadcast.setPackage(context.getPackageName());

        PendingIntent declinePendingIntent = PendingIntent.getBroadcast(
            context,
            1003,
            declineBroadcast,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String displayTitle = !callerName.isEmpty() ? callerName : "Thirrje hyrëse";
        String bodyText = "video".equals(callType)
            ? "Video Call në WhatsApp Shqip · Po bie zilja"
            : "Thirrje zanore në WhatsApp Shqip · Po bie zilja";

        Person callerPerson = new Person.Builder()
            .setName(displayTitle)
            .setImportant(true)
            .build();

        NotificationCompat.Builder builder = new NotificationCompat.Builder(
            context,
            CallFirebaseMessagingService.CALL_CHANNEL_ID
        )
            .setSmallIcon(context.getApplicationInfo().icon)
            .setContentTitle(displayTitle)
            .setContentText(bodyText)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setSilent(true)
            .setTimeoutAfter(MAX_RING_DURATION_MS)
            .setFullScreenIntent(fullScreenPendingIntent, true)
            .setContentIntent(fullScreenPendingIntent)
            .setStyle(
                NotificationCompat.CallStyle.forIncomingCall(
                    callerPerson,
                    declinePendingIntent,
                    answerPendingIntent
                )
            );

        return builder.build();
    }

    private static String nonNull(String val) {
        return val != null ? val : "";
    }
}
