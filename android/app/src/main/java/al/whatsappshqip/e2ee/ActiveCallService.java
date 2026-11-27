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
import android.os.IBinder;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

public class ActiveCallService extends Service {

    public static final String CHANNEL_ID = "wa_shqip_active_call_v1";
    public static final int NOTIFICATION_ID = 44029;
    public static final String ACTION_START = "al.whatsappshqip.e2ee.ACTIVE_CALL_START";
    public static final String ACTION_STOP = "al.whatsappshqip.e2ee.ACTIVE_CALL_STOP";

    public static void start(Context context, String callTitle, boolean isVideo) {
        if (context == null) return;
        Intent svc = new Intent(context, ActiveCallService.class);
        svc.setAction(ACTION_START);
        svc.putExtra("callTitle", callTitle != null && !callTitle.isEmpty() ? callTitle : "Thirrje aktive");
        svc.putExtra("isVideo", isVideo);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(svc);
            } else {
                context.startService(svc);
            }
        } catch (Throwable ignored) {}
    }

    public static void stop(Context context) {
        if (context == null) return;
        try {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(NOTIFICATION_ID);
            }
        } catch (Throwable ignored) {}
        try {
            context.stopService(new Intent(context, ActiveCallService.class));
        } catch (Throwable ignored) {}
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopForegroundSafely();
            stopSelf();
            return START_NOT_STICKY;
        }

        ensureChannel(this);
        String callTitle = intent != null ? intent.getStringExtra("callTitle") : null;
        if (callTitle == null || callTitle.isEmpty()) callTitle = "WhatsApp Shqip";
        boolean isVideo = intent != null && intent.getBooleanExtra("isVideo", false);

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pendingOpen = PendingIntent.getActivity(
            this,
            2001,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notif = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(getApplicationInfo().icon)
            .setContentTitle(callTitle)
            .setContentText(isVideo ? "Video Call aktive në vazhdim" : "Thirrje zanore aktive në vazhdim")
            .setOngoing(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(pendingOpen)
            .build();

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                startForeground(
                    NOTIFICATION_ID,
                    notif,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_PHONE_CALL |
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE |
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA
                );
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_PHONE_CALL);
            } else {
                startForeground(NOTIFICATION_ID, notif);
            }
        } catch (Throwable ignored) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(NOTIFICATION_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_PHONE_CALL);
                } else {
                    startForeground(NOTIFICATION_ID, notif);
                }
            } catch (Throwable ignored2) {}
        }

        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        stopForegroundSafely();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void stopForegroundSafely() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForegroundLegacy();
            }
        } catch (Throwable ignored) {}
    }

    @SuppressWarnings("deprecation")
    private void stopForegroundLegacy() {
        stopForeground(true);
    }

    private static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel ch = new NotificationChannel(
            CHANNEL_ID,
            "Thirrje aktive në sfond",
            NotificationManager.IMPORTANCE_LOW
        );
        ch.setDescription("Mban mikrofonin dhe kamerën aktive gjatë thirrjeve në WhatsApp Shqip");
        ch.setSound(null, null);
        ch.enableVibration(false);
        nm.createNotificationChannel(ch);
    }
}
