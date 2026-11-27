package al.whatsappshqip.e2ee;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

public final class CallRingerHelper {

    private static MediaPlayer mediaPlayer;
    private static Vibrator vibrator;
    private static PowerManager.WakeLock wakeLock;
    private static volatile boolean isRinging = false;
    private static final long[] VIBRATION_PATTERN = new long[] { 0, 800, 450, 800, 700 };

    private CallRingerHelper() {}

    public static synchronized void ensureRinging(Context context) {
        if (!isRinging) {
            startRinging(context);
        }
    }

    @SuppressWarnings("deprecation")
    public static void wakeScreenBriefly(Context context) {
        try {
            PowerManager pm = (PowerManager) context.getApplicationContext().getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                PowerManager.WakeLock screenLock = pm.newWakeLock(
                    PowerManager.SCREEN_BRIGHT_WAKE_LOCK |
                    PowerManager.ACQUIRE_CAUSES_WAKEUP |
                    PowerManager.ON_AFTER_RELEASE,
                    "al.whatsappshqip.e2ee:WakeScreen"
                );
                screenLock.setReferenceCounted(false);
                screenLock.acquire(6_000L);
            }
        } catch (Throwable ignored) {}
    }

    public static synchronized void startRinging(Context context) {
        stopRinging();
        isRinging = true;
        Context appContext = context.getApplicationContext();

        wakeScreenBriefly(appContext);

        try {
            PowerManager pm = (PowerManager) appContext.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "al.whatsappshqip.e2ee:IncomingCall");
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire(45_000L);
            }
        } catch (Throwable ignored) {}

        try {
            Uri ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            if (ringtoneUri == null) {
                ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            }
            if (ringtoneUri == null) {
                ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            }

            if (ringtoneUri != null) {
                MediaPlayer player = new MediaPlayer();
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
                player.setAudioAttributes(attrs);
                player.setDataSource(appContext, ringtoneUri);
                player.setLooping(true);
                player.setOnPreparedListener(MediaPlayer::start);
                player.setOnErrorListener((mp, what, extra) -> true);
                player.prepareAsync();
                mediaPlayer = player;
            }
        } catch (Throwable ignored) {}

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) appContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) {
                    vibrator = vm.getDefaultVibrator();
                }
            } else {
                vibrator = getLegacyVibrator(appContext);
            }

            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    VibrationEffect effect = VibrationEffect.createWaveform(VIBRATION_PATTERN, 0);
                    AudioAttributes vibAttrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build();
                    vibrateWithAttrs(vibrator, effect, vibAttrs);
                } else {
                    vibrateLegacy(vibrator, VIBRATION_PATTERN);
                }
            }
        } catch (Throwable ignored) {}
    }

    public static synchronized void stopRinging() {
        isRinging = false;
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
            } catch (Throwable ignored) {}
            try {
                mediaPlayer.reset();
                mediaPlayer.release();
            } catch (Throwable ignored) {}
            mediaPlayer = null;
        }

        if (vibrator != null) {
            try {
                vibrator.cancel();
            } catch (Throwable ignored) {}
            vibrator = null;
        }

        if (wakeLock != null) {
            try {
                if (wakeLock.isHeld()) {
                    wakeLock.release();
                }
            } catch (Throwable ignored) {}
            wakeLock = null;
        }
    }

    @SuppressWarnings("deprecation")
    private static Vibrator getLegacyVibrator(Context context) {
        return (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
    }

    @SuppressWarnings("deprecation")
    private static void vibrateLegacy(Vibrator vib, long[] pattern) {
        vib.vibrate(pattern, 0);
    }

    @SuppressWarnings("deprecation")
    private static void vibrateWithAttrs(Vibrator vib, VibrationEffect effect, AudioAttributes attrs) {
        vib.vibrate(effect, attrs);
    }
}
