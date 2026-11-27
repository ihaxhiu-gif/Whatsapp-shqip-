package al.whatsappshqip.e2ee;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import android.widget.ImageButton;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;

public class IncomingCallActivity extends AppCompatActivity {

    public static final String ACTION_CLOSE_INCOMING_CALL = "al.whatsappshqip.e2ee.ACTION_CLOSE_INCOMING_CALL";

    private String callId = "";
    private String chatId = "";
    private String callType = "audio";
    private String callerName = "";
    private String callerInitials = "U";
    private String callerColor = "#008069";
    private String declineToken = "";
    private String declineUrl = "";
    private boolean isGroup = false;
    private String chatName = "";

    private final BroadcastReceiver closeReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null) return;
            String targetCallId = intent.getStringExtra("callId");
            if (targetCallId == null || targetCallId.isEmpty() || targetCallId.equals(callId)) {
                CallRingerHelper.stopRinging();
                finishSafely();
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON |
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
            WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
            WindowManager.LayoutParams.FLAG_ALLOW_LOCK_WHILE_SCREEN_ON
        );
        if (MainActivity.isScreenProtectionEnabled()) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }

        setContentView(R.layout.activity_incoming_call);
        extractIntentData(getIntent());
        bindViews();
        CallRingerHelper.ensureRinging(this);

        IntentFilter filter = new IntentFilter(ACTION_CLOSE_INCOMING_CALL);
        ContextCompat.registerReceiver(this, closeReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        extractIntentData(intent);
        bindViews();
        CallRingerHelper.ensureRinging(this);
    }

    @Override
    protected void onDestroy() {
        try {
            unregisterReceiver(closeReceiver);
        } catch (Throwable ignored) {}
        super.onDestroy();
    }

    private void extractIntentData(Intent intent) {
        if (intent == null) return;
        callId = nonNull(intent.getStringExtra("callId"));
        chatId = nonNull(intent.getStringExtra("chatId"));
        callType = "video".equals(intent.getStringExtra("callType")) ? "video" : "audio";
        callerName = nonNull(intent.getStringExtra("callerName"));
        String initials = intent.getStringExtra("callerInitials");
        callerInitials = (initials != null && !initials.isEmpty()) ? initials : "U";
        String color = intent.getStringExtra("callerColor");
        callerColor = (color != null && !color.isEmpty()) ? color : "#008069";
        declineToken = nonNull(intent.getStringExtra("declineToken"));
        declineUrl = nonNull(intent.getStringExtra("declineUrl"));
        isGroup = "1".equals(intent.getStringExtra("isGroup"));
        chatName = nonNull(intent.getStringExtra("chatName"));
    }

    private void bindViews() {
        TextView tvBadge = findViewById(R.id.tvCallBadge);
        TextView tvInitials = findViewById(R.id.tvCallerInitials);
        TextView tvCallerName = findViewById(R.id.tvCallerName);
        TextView tvCallSubtitle = findViewById(R.id.tvCallSubtitle);
        ImageButton btnDecline = findViewById(R.id.btnDeclineCall);
        ImageButton btnAnswer = findViewById(R.id.btnAnswerCall);

        String badgeLabel = "video".equals(callType) ? "Video Call · E2EE" : "Thirrje Celulari · E2EE";
        if (isGroup && !chatName.isEmpty()) {
            badgeLabel = badgeLabel + " · " + chatName;
        }
        tvBadge.setText(badgeLabel);
        tvInitials.setText(callerInitials);
        tvCallerName.setText(!callerName.isEmpty() ? callerName : "Thirrje hyrëse");
        tvCallSubtitle.setText(
            "video".equals(callType)
                ? "Thirrje video hyrëse · Po bie zilja..."
                : "Thirrje zanore hyrëse · Po bie zilja..."
        );

        try {
            if (tvInitials.getBackground() instanceof GradientDrawable) {
                GradientDrawable bg = (GradientDrawable) tvInitials.getBackground().mutate();
                bg.setColor(Color.parseColor(callerColor));
            }
        } catch (Throwable ignored) {}

        btnDecline.setOnClickListener(v -> {
            Intent declineIntent = CallActionReceiver.buildActionIntent(
                this,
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
            declineIntent.setPackage(getPackageName());
            sendBroadcast(declineIntent);
            CallRingerService.stop(this);
            finishSafely();
        });

        btnAnswer.setOnClickListener(v -> {
            CallRingerService.stop(this);

            Intent mainIntent = new Intent(this, MainActivity.class);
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
            startActivity(mainIntent);
            finishSafely();
        });
    }

    private void finishSafely() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            finishAndRemoveTask();
        } else {
            finish();
        }
    }

    private static String nonNull(String val) {
        return val != null ? val : "";
    }
}
