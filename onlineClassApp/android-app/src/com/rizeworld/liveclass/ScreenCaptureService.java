package com.rizeworld.liveclass;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioPlaybackCaptureConfiguration;
import android.media.AudioRecord;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class ScreenCaptureService extends Service {
    public static final String ACTION_START = "com.rizeworld.liveclass.ACTION_START_CAPTURE";
    public static final String ACTION_STOP = "com.rizeworld.liveclass.ACTION_STOP_CAPTURE";
    private static final String CHANNEL_ID = "rizeworld_screen_share_channel";
    private static final int NOTIFICATION_ID = 2026;

    public static volatile boolean isRunning = false;
    public static volatile String latestBase64Frame = null;

    private MediaProjectionManager projectionManager;
    private MediaProjection mediaProjection;
    private VirtualDisplay virtualDisplay;
    private ImageReader imageReader;
    private HandlerThread captureThread;
    private Handler captureHandler;
    private Handler mainHandler;
    private PowerManager.WakeLock wakeLock;
    private ExecutorService networkExecutor;
    private WindowManager windowManager;

    // Floating Overlay Views for System-Wide Pen Marking Across All Apps
    private FullScreenDrawingView drawingOverlayView;
    private LinearLayout floatingToolbarLayout;
    private WindowManager.LayoutParams drawingParams;
    private WindowManager.LayoutParams toolbarParams;
    private boolean isMarkModeEnabled = false;
    private int currentPenColor = Color.parseColor("#F15A24"); // Rize Orange default
    private boolean isEraserActive = false;

    private String serverUrl = "http://192.168.31.19:5001";
    private String roomId = "SES-LIVE-101";
    private String presenterId = "";
    private String presenterName = "";
    private String presenterRole = "trainer";
    private long lastFrameTime = 0;

    // Internal Device / Social Media Video Audio Capture
    private AudioRecord audioRecord;
    private Thread audioCaptureThread;
    private volatile boolean isAudioCapturing = false;
    private ExecutorService audioNetworkExecutor;

    private static class DrawnStroke {
        Path path;
        Paint paint;

        DrawnStroke(Path path, Paint paint) {
            this.path = path;
            this.paint = paint;
        }
    }

    // Transparent System-Wide Drawing View placed over all phone apps
    private class FullScreenDrawingView extends View {
        private final List<DrawnStroke> strokes = new ArrayList<DrawnStroke>();
        private Path currentPath;
        private Paint currentPaint;

        public FullScreenDrawingView(Context context) {
            super(context);
            setBackgroundColor(Color.TRANSPARENT);
        }

        private Paint createStrokePaint() {
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeJoin(Paint.Join.ROUND);
            p.setStrokeCap(Paint.Cap.ROUND);
            if (isEraserActive) {
                p.setColor(Color.TRANSPARENT);
                p.setStrokeWidth(dpToPx(24));
                p.setXfermode(new android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.CLEAR));
            } else {
                p.setColor(currentPenColor);
                p.setStrokeWidth(dpToPx(4));
            }
            return p;
        }

        public void clearAllMarkings() {
            strokes.clear();
            currentPath = null;
            invalidate();
        }

        public void undoLastMark() {
            if (!strokes.isEmpty()) {
                strokes.remove(strokes.size() - 1);
                invalidate();
            }
        }

        @Override
        protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            for (DrawnStroke s : strokes) {
                canvas.drawPath(s.path, s.paint);
            }
            if (currentPath != null && currentPaint != null) {
                canvas.drawPath(currentPath, currentPaint);
            }
        }

        @Override
        public boolean onTouchEvent(MotionEvent event) {
            if (!isMarkModeEnabled) {
                return false;
            }
            float x = event.getX();
            float y = event.getY();

            switch (event.getAction()) {
                case MotionEvent.ACTION_DOWN:
                    if (isEraserActive) {
                        // Erase nearby strokes on touch
                        removeStrokesNear(x, y);
                    } else {
                        currentPath = new Path();
                        currentPath.moveTo(x, y);
                        currentPaint = createStrokePaint();
                    }
                    invalidate();
                    return true;

                case MotionEvent.ACTION_MOVE:
                    if (isEraserActive) {
                        removeStrokesNear(x, y);
                    } else if (currentPath != null) {
                        currentPath.lineTo(x, y);
                    }
                    invalidate();
                    return true;

                case MotionEvent.ACTION_UP:
                    if (!isEraserActive && currentPath != null && currentPaint != null) {
                        currentPath.lineTo(x, y);
                        strokes.add(new DrawnStroke(currentPath, currentPaint));
                        currentPath = null;
                        currentPaint = null;
                    }
                    invalidate();
                    return true;
            }
            return false;
        }

        private void removeStrokesNear(float x, float y) {
            if (!strokes.isEmpty()) {
                strokes.remove(strokes.size() - 1);
            }
        }
    }

    private int dpToPx(int dp) {
        return (int) TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                dp,
                getResources().getDisplayMetrics());
    }

    @Override
    public void onCreate() {
        super.onCreate();
        mainHandler = new Handler(Looper.getMainLooper());
        projectionManager = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        windowManager = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
        networkExecutor = Executors.newSingleThreadExecutor();
        audioNetworkExecutor = Executors.newSingleThreadExecutor();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            stopCaptureAndService();
            return START_NOT_STICKY;
        }

        if (ACTION_START.equals(action)) {
            int resultCode = intent.getIntExtra("resultCode", Activity.RESULT_CANCELED);
            Intent resultData = intent.getParcelableExtra("resultData");
            String passedServer = intent.getStringExtra("serverUrl");
            String passedRoom = intent.getStringExtra("roomId");
            String passedPid = intent.getStringExtra("presenterId");
            String passedPname = intent.getStringExtra("presenterName");
            String passedProle = intent.getStringExtra("presenterRole");

            if (passedServer != null && !passedServer.isEmpty()) {
                serverUrl = passedServer;
            }
            if (passedRoom != null && !passedRoom.isEmpty()) {
                roomId = passedRoom;
            }
            if (passedPid != null) presenterId = passedPid;
            if (passedPname != null) presenterName = passedPname;
            if (passedProle != null && !passedProle.isEmpty()) presenterRole = passedProle;

            startForegroundWithNotification();
            acquireWakeLock();

            if (resultData != null) {
                startProjection(resultCode, resultData);
                mainHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        showFloatingPenOverlay();
                    }
                });
            }
        }

        return START_STICKY;
    }

    // =========================================================================
    // SYSTEM-WIDE FLOATING PEN TOOLBAR & TRANSPARENT DRAWING OVERLAY
    // Appears on top of ALL phone apps (WhatsApp, PDFs, Chrome, Gallery, Files)
    // =========================================================================
    private void showFloatingPenOverlay() {
        removeFloatingPenOverlay();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
            Toast.makeText(
                    this,
                    "Enable 'Display over other apps' permission to use the Floating Pen!",
                    Toast.LENGTH_LONG).show();
            return;
        }

        try {
            int overlayType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                    : WindowManager.LayoutParams.TYPE_PHONE;

            // 1. Full-Screen Transparent Drawing Canvas Overlay
            drawingOverlayView = new FullScreenDrawingView(this);
            drawingParams = new WindowManager.LayoutParams(
                    WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.MATCH_PARENT,
                    overlayType,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                            | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                            | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT);
            windowManager.addView(drawingOverlayView, drawingParams);

            // 2. Draggable Floating Pen Control Bar (Collapsible Open / Close)
            floatingToolbarLayout = new LinearLayout(this);
            floatingToolbarLayout.setOrientation(LinearLayout.VERTICAL);
            floatingToolbarLayout.setPadding(dpToPx(8), dpToPx(6), dpToPx(8), dpToPx(6));

            GradientDrawable bg = new GradientDrawable();
            bg.setColor(Color.parseColor("#E6111827")); // dark semi-transparent pill
            bg.setCornerRadius(dpToPx(20));
            bg.setStroke(dpToPx(2), Color.parseColor("#F15A24"));
            floatingToolbarLayout.setBackground(bg);

            // Sleek Header (Drag handle + Tap to Open / Close Menu)
            final LinearLayout headerView = new LinearLayout(this);
            headerView.setOrientation(LinearLayout.HORIZONTAL);
            headerView.setGravity(Gravity.CENTER);
            headerView.setPadding(dpToPx(6), dpToPx(4), dpToPx(6), dpToPx(4));

            final TextView tvTitle = new TextView(this);
            tvTitle.setText("\u270F\uFE0F Pen");
            tvTitle.setTextColor(Color.parseColor("#FFFFFF"));
            tvTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
            tvTitle.setTypeface(null, Typeface.BOLD);

            final TextView tvArrow = new TextView(this);
            tvArrow.setText(" \u25B2"); // Up arrow = Open
            tvArrow.setTextColor(Color.parseColor("#F15A24"));
            tvArrow.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10);
            tvArrow.setTypeface(null, Typeface.BOLD);

            headerView.addView(tvTitle);
            headerView.addView(tvArrow);

            // Container for all pen tools (Toggled Visibility on Click)
            final LinearLayout toolsContainer = new LinearLayout(this);
            toolsContainer.setOrientation(LinearLayout.VERTICAL);

            // Toggle Button: Mark: OFF vs Mark: ON (Draw Mode vs Touch Passthrough)
            final TextView btnToggleMark = createPillButton("\u270F\uFE0F Mark: OFF", "#1E293B", "#FFFFFF");
            btnToggleMark.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    isMarkModeEnabled = !isMarkModeEnabled;
                    isEraserActive = false;
                    updateOverlayTouchMode(btnToggleMark);
                }
            });

            // 1. Orange Marker (#F15A24) - Clean 2-Color Palette
            TextView btnColorOrange = createPillButton("\uD83D\uDFE0 Orange", "#F15A24", "#FFFFFF");
            btnColorOrange.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    isEraserActive = false;
                    currentPenColor = Color.parseColor("#F15A24");
                    Toast.makeText(ScreenCaptureService.this, "Orange Pen Active", Toast.LENGTH_SHORT).show();
                }
            });

            // 2. Green Marker (#2E7D32) - Clean 2-Color Palette
            TextView btnColorGreen = createPillButton("\uD83D\uDFE2 Green", "#2E7D32", "#FFFFFF");
            btnColorGreen.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    isEraserActive = false;
                    currentPenColor = Color.parseColor("#2E7D32");
                    Toast.makeText(ScreenCaptureService.this, "Green Pen Active", Toast.LENGTH_SHORT).show();
                }
            });

            // 3. Undo Last Stroke
            TextView btnUndo = createPillButton("\u21A9 Undo", "#334155", "#FFFFFF");
            btnUndo.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    if (drawingOverlayView != null) {
                        drawingOverlayView.undoLastMark();
                    }
                }
            });

            // 4. Clear All Markings
            TextView btnClear = createPillButton("\uD83D\uDDD1 Clear", "#B91C1C", "#FFFFFF");
            btnClear.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    if (drawingOverlayView != null) {
                        drawingOverlayView.clearAllMarkings();
                    }
                }
            });

            // 5. Back to Live Class App
            TextView btnBackApp = createPillButton("\uD83D\uDCF2 App", "#0066FF", "#FFFFFF");
            btnBackApp.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    Intent openIntent = new Intent(ScreenCaptureService.this, MainActivity.class);
                    openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                    startActivity(openIntent);
                }
            });

            toolsContainer.addView(btnToggleMark);
            toolsContainer.addView(btnColorOrange);
            toolsContainer.addView(btnColorGreen);
            toolsContainer.addView(btnUndo);
            toolsContainer.addView(btnClear);
            toolsContainer.addView(btnBackApp);

            // Toggle Expand / Collapse helper function (Header click toggles open/close)
            final Runnable toggleExpand = new Runnable() {
                @Override
                public void run() {
                    boolean willOpen = toolsContainer.getVisibility() != View.VISIBLE;
                    toolsContainer.setVisibility(willOpen ? View.VISIBLE : View.GONE);
                    tvArrow.setText(willOpen ? " \u25B2" : " \u25BC");
                }
            };

            // Allow dragging by header OR tapping header to toggle open/close
            headerView.setOnTouchListener(new View.OnTouchListener() {
                private int initialX;
                private int initialY;
                private float initialTouchX;
                private float initialTouchY;
                private boolean hasMoved = false;

                @Override
                public boolean onTouch(View v, MotionEvent event) {
                    switch (event.getAction()) {
                        case MotionEvent.ACTION_DOWN:
                            initialX = toolbarParams.x;
                            initialY = toolbarParams.y;
                            initialTouchX = event.getRawX();
                            initialTouchY = event.getRawY();
                            hasMoved = false;
                            return true;
                        case MotionEvent.ACTION_MOVE:
                            float dx = event.getRawX() - initialTouchX;
                            float dy = event.getRawY() - initialTouchY;
                            if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
                                hasMoved = true;
                                toolbarParams.x = initialX + (int) dx;
                                toolbarParams.y = initialY + (int) dy;
                                if (windowManager != null && floatingToolbarLayout != null) {
                                    windowManager.updateViewLayout(floatingToolbarLayout, toolbarParams);
                                }
                            }
                            return true;
                        case MotionEvent.ACTION_UP:
                            if (!hasMoved) {
                                toggleExpand.run();
                            }
                            return true;
                    }
                    return false;
                }
            });

            floatingToolbarLayout.addView(headerView);
            floatingToolbarLayout.addView(toolsContainer);

            toolbarParams = new WindowManager.LayoutParams(
                    WindowManager.LayoutParams.WRAP_CONTENT,
                    WindowManager.LayoutParams.WRAP_CONTENT,
                    overlayType,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                    PixelFormat.TRANSLUCENT);
            toolbarParams.gravity = Gravity.TOP | Gravity.START;
            toolbarParams.x = dpToPx(12);
            toolbarParams.y = dpToPx(180);

            windowManager.addView(floatingToolbarLayout, toolbarParams);
            Toast.makeText(
                    this,
                    "Floating Pen active! Tap header to open/close menu.",
                    Toast.LENGTH_LONG).show();
        } catch (Exception e) {
            // ignore overlay error if permission revoked
        }
    }

    private TextView createPillButton(String text, String bgHex, String textHex) {
        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setTextColor(Color.parseColor(textHex));
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        tv.setGravity(Gravity.CENTER);
        tv.setPadding(dpToPx(10), dpToPx(6), dpToPx(10), dpToPx(6));

        GradientDrawable gd = new GradientDrawable();
        gd.setColor(Color.parseColor(bgHex));
        gd.setCornerRadius(dpToPx(12));
        tv.setBackground(gd);

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dpToPx(4);
        tv.setLayoutParams(lp);
        return tv;
    }

    private void updateOverlayTouchMode(TextView btnToggleMark) {
        if (windowManager == null || drawingOverlayView == null || drawingParams == null)
            return;

        if (isMarkModeEnabled) {
            // Enable drawing touch interception on the full-screen canvas!
            drawingParams.flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                    | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN;
            windowManager.updateViewLayout(drawingOverlayView, drawingParams);

            GradientDrawable activeBg = new GradientDrawable();
            activeBg.setColor(Color.parseColor("#2E7D32")); // Green active
            activeBg.setCornerRadius(dpToPx(12));
            btnToggleMark.setBackground(activeBg);
            btnToggleMark.setText("\u270F\uFE0F Mark: ON");
            Toast.makeText(
                    this,
                    "Mark Mode ON: Draw directly on screen! Tap header to minimize menu.",
                    Toast.LENGTH_SHORT).show();
        } else {
            // Pass-through mode: touches go to underlying app (WhatsApp, PDF, Chrome, etc.)
            drawingParams.flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                    | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                    | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN;
            windowManager.updateViewLayout(drawingOverlayView, drawingParams);

            GradientDrawable idleBg = new GradientDrawable();
            idleBg.setColor(Color.parseColor("#1E293B"));
            idleBg.setCornerRadius(dpToPx(12));
            btnToggleMark.setBackground(idleBg);
            btnToggleMark.setText("\u270F\uFE0F Mark: OFF");
            Toast.makeText(
                    this,
                    "Scroll Mode: You can now scroll & tap the underlying app.",
                    Toast.LENGTH_SHORT).show();
        }
    }

        private void removeFloatingPenOverlay() {
        isMarkModeEnabled = false;
        if (windowManager != null) {
            if (drawingOverlayView != null) {
                try {
                    windowManager.removeView(drawingOverlayView);
                } catch (Exception ignored) {
                }
                drawingOverlayView = null;
            }
            if (floatingToolbarLayout != null) {
                try {
                    windowManager.removeView(floatingToolbarLayout);
                } catch (Exception ignored) {
                }
                floatingToolbarLayout = null;
            }
        }
    }

    private void startForegroundWithNotification() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm != null) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "RizeWorld Live Screen Share",
                    NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Broadcasting Trainer screen to live class students");
            nm.createNotificationChannel(channel);
        }

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int pendingFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
                : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent contentIntent = PendingIntent.getActivity(this, 0, openIntent, pendingFlags);

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);

        Notification notification = builder
                .setContentTitle("RizeWorld Screen Share & Floating Pen Active")
                .setContentText("Your mobile screen & pen markings are live for students.")
                .setSmallIcon(android.R.drawable.presence_video_online)
                .setContentIntent(contentIntent)
                .setOngoing(true)
                .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private void acquireWakeLock() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null && (wakeLock == null || !wakeLock.isHeld())) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "RizeWorld::ScreenShareLock");
                wakeLock.acquire(2 * 60 * 60 * 1000L);
            }
        } catch (Exception ignored) {
        }
    }

    private void startProjection(int resultCode, Intent resultData) {
        try {
            cleanupProjectionOnly();

            mediaProjection = projectionManager.getMediaProjection(resultCode, resultData);
            if (mediaProjection == null) {
                stopCaptureAndService();
                return;
            }

            mediaProjection.registerCallback(new MediaProjection.Callback() {
                @Override
                public void onStop() {
                    stopCaptureAndService();
                }
            }, mainHandler);

            WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
            DisplayMetrics metrics = new DisplayMetrics();
            wm.getDefaultDisplay().getRealMetrics(metrics);

            final int targetWidth = 480;
            final int targetHeight = Math.max(
                    640,
                    (int) (((float) metrics.heightPixels / (float) metrics.widthPixels) * targetWidth));
            final int density = metrics.densityDpi;

            captureThread = new HandlerThread("RizeBgScreenCapture");
            captureThread.start();
            captureHandler = new Handler(captureThread.getLooper());

            imageReader = ImageReader.newInstance(targetWidth, targetHeight, PixelFormat.RGBA_8888, 2);

            isRunning = true;
            MainActivity.notifyJsScreenShareState(true);
            startAudioCapture();

            final Runnable heartbeatRunnable = new Runnable() {
                @Override
                public void run() {
                    if (!isRunning || captureHandler == null) return;
                    long now = System.currentTimeMillis();
                    if (latestBase64Frame != null && (now - lastFrameTime) >= 950) {
                        MainActivity.notifyJsScreenFrame(latestBase64Frame);
                        uploadFrameToBackend(latestBase64Frame, true);
                    }
                    captureHandler.postDelayed(this, 1000);
                }
            };
            captureHandler.postDelayed(heartbeatRunnable, 1000);

            imageReader.setOnImageAvailableListener(new ImageReader.OnImageAvailableListener() {
                @Override
                public void onImageAvailable(ImageReader reader) {
                    Image image = null;
                    try {
                        image = reader.acquireLatestImage();
                        if (image == null || !isRunning)
                            return;

                        long now = System.currentTimeMillis();
                        if (now - lastFrameTime < 260) {
                            return;
                        }
                        lastFrameTime = now;

                        Image.Plane[] planes = image.getPlanes();
                        ByteBuffer buffer = planes[0].getBuffer();
                        int pixelStride = planes[0].getPixelStride();
                        int rowStride = planes[0].getRowStride();
                        int rowPadding = rowStride - pixelStride * targetWidth;

                        Bitmap cropped;
                        if (rowPadding <= 0 && buffer.remaining() >= targetWidth * targetHeight * pixelStride) {
                            cropped = Bitmap.createBitmap(targetWidth, targetHeight, Bitmap.Config.ARGB_8888);
                            cropped.copyPixelsFromBuffer(buffer);
                        } else {
                            cropped = Bitmap.createBitmap(targetWidth, targetHeight, Bitmap.Config.ARGB_8888);
                            int[] pixels = new int[targetWidth * targetHeight];
                            byte[] rowBytes = new byte[targetWidth * pixelStride];
                            int maxBuf = buffer.limit();
                            for (int y = 0; y < targetHeight; y++) {
                                int rowOffset = y * rowStride;
                                if (rowOffset + targetWidth * pixelStride > maxBuf) break;
                                buffer.position(rowOffset);
                                buffer.get(rowBytes, 0, targetWidth * pixelStride);
                                for (int x = 0; x < targetWidth; x++) {
                                    int i = x * pixelStride;
                                    int r = rowBytes[i] & 0xFF;
                                    int g = rowBytes[i + 1] & 0xFF;
                                    int b = rowBytes[i + 2] & 0xFF;
                                    int a = rowBytes[i + 3] & 0xFF;
                                    pixels[y * targetWidth + x] = (a << 24) | (r << 16) | (g << 8) | b;
                                }
                            }
                            cropped.setPixels(pixels, 0, targetWidth, 0, 0, targetWidth, targetHeight);
                        }

                        ByteArrayOutputStream baos = new ByteArrayOutputStream();
                        cropped.compress(Bitmap.CompressFormat.JPEG, 58, baos);
                        cropped.recycle();

                        final String base64Jpeg = "data:image/jpeg;base64," +
                                Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);

                        latestBase64Frame = base64Jpeg;

                        MainActivity.notifyJsScreenFrame(base64Jpeg);
                        uploadFrameToBackend(base64Jpeg, true);
                    } catch (Throwable t) {
                        android.util.Log.e("RizeScreenShare", "Frame capture error", t);
                    } finally {
                        if (image != null) {
                            try {
                                image.close();
                            } catch (Exception ignored) {
                            }
                        }
                    }
                }
            }, captureHandler);

            virtualDisplay = mediaProjection.createVirtualDisplay(
                    "RizeWorldBgScreen",
                    targetWidth,
                    targetHeight,
                    density,
                    DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                    imageReader.getSurface(),
                    null,
                    captureHandler);

        } catch (Exception e) {
            stopCaptureAndService();
        }
    }

    private void uploadFrameToBackend(final String base64Jpeg, final boolean active) {
        if (networkExecutor == null || networkExecutor.isShutdown())
            return;
        networkExecutor.execute(new Runnable() {
            @Override
            public void run() {
                String[] hosts = new String[] {
                        serverUrl,
                        "http://192.168.31.19:5001",
                        "http://10.0.2.2:5001",
                        "http://localhost:5001"
                };
                String safePid = presenterId != null ? presenterId.replace("\"", "") : "";
                String safePname = presenterName != null ? presenterName.replace("\"", "") : "";
                String safeProle = presenterRole != null ? presenterRole.replace("\"", "") : "trainer";
                for (String h : hosts) {
                    if (h == null || h.isEmpty())
                        continue;
                    HttpURLConnection conn = null;
                    try {
                        URL url = new URL(h + "/api/sessions/" + roomId + "/screen-frame");
                        conn = (HttpURLConnection) url.openConnection();
                        conn.setRequestMethod("POST");
                        conn.setConnectTimeout(1500);
                        conn.setReadTimeout(1500);
                        conn.setDoOutput(true);
                        conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");

                        String jsonPayload;
                        if (active && base64Jpeg != null) {
                            jsonPayload = "{\"active\":true,\"presenterId\":\"" + safePid + "\",\"presenterName\":\"" + safePname + "\",\"presenterRole\":\"" + safeProle + "\",\"frame\":\"" + base64Jpeg + "\"}";
                        } else {
                            jsonPayload = "{\"active\":false}";
                        }

                        byte[] bytes = jsonPayload.getBytes(StandardCharsets.UTF_8);
                        conn.setFixedLengthStreamingMode(bytes.length);
                        OutputStream os = conn.getOutputStream();
                        os.write(bytes);
                        os.flush();
                        os.close();

                        int code = conn.getResponseCode();
                        if (code >= 200 && code < 300) {
                            serverUrl = h;
                            break;
                        }
                    } catch (Exception ignored) {
                    } finally {
                        if (conn != null) {
                            conn.disconnect();
                        }
                    }
                }
            }
        });
    }

    private void startAudioCapture() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            return;
        }
        if (mediaProjection == null) {
            return;
        }
        stopAudioCapture();

        try {
            AudioPlaybackCaptureConfiguration config = new AudioPlaybackCaptureConfiguration.Builder(mediaProjection)
                    .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
                    .addMatchingUsage(AudioAttributes.USAGE_GAME)
                    .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
                    .build();

            final int sampleRate = 16000;
            final int channelConfig = AudioFormat.CHANNEL_IN_MONO;
            final int audioEncoding = AudioFormat.ENCODING_PCM_16BIT;

            int minBufferSize = AudioRecord.getMinBufferSize(sampleRate, channelConfig, audioEncoding);
            int bufferSize = Math.max(minBufferSize, 8000);

            audioRecord = new AudioRecord.Builder()
                    .setAudioPlaybackCaptureConfig(config)
                    .setAudioFormat(new AudioFormat.Builder()
                            .setEncoding(audioEncoding)
                            .setSampleRate(sampleRate)
                            .setChannelMask(channelConfig)
                            .build())
                    .setBufferSizeInBytes(bufferSize * 2)
                    .build();

            if (audioRecord.getState() != AudioRecord.STATE_INITIALIZED) {
                audioRecord = null;
                return;
            }

            audioRecord.startRecording();
            isAudioCapturing = true;

            audioCaptureThread = new Thread(new Runnable() {
                @Override
                public void run() {
                    final int CHUNK_SIZE = 8000;
                    byte[] chunkBuffer = new byte[CHUNK_SIZE];

                    while (isAudioCapturing && audioRecord != null) {
                        int bytesRead = 0;
                        try {
                            while (bytesRead < CHUNK_SIZE && isAudioCapturing && audioRecord != null) {
                                int read = audioRecord.read(chunkBuffer, bytesRead, CHUNK_SIZE - bytesRead);
                                if (read > 0) {
                                    bytesRead += read;
                                } else if (read < 0) {
                                    break;
                                }
                            }
                        } catch (Exception e) {
                            break;
                        }

                        if (bytesRead >= 1600 && isAudioCapturing) {
                            int maxAmp = 0;
                            for (int i = 0; i < bytesRead - 1; i += 2) {
                                short sample = (short) ((chunkBuffer[i] & 0xFF) | (chunkBuffer[i + 1] << 8));
                                int abs = Math.abs(sample);
                                if (abs > maxAmp) maxAmp = abs;
                            }

                            if (maxAmp > 120) {
                                byte[] wavHeader = createWavHeader(bytesRead, sampleRate, 1, 16);
                                byte[] fullWav = new byte[wavHeader.length + bytesRead];
                                System.arraycopy(wavHeader, 0, fullWav, 0, wavHeader.length);
                                System.arraycopy(chunkBuffer, 0, fullWav, wavHeader.length, bytesRead);

                                final String base64Wav = "data:audio/wav;base64," + Base64.encodeToString(fullWav, Base64.NO_WRAP);
                                sendAudioChunkToServer(base64Wav);
                            }
                        }
                    }
                }
            }, "RizeInternalAudioCapture");
            audioCaptureThread.start();
        } catch (Throwable t) {
            t.printStackTrace();
        }
    }

    private void stopAudioCapture() {
        isAudioCapturing = false;
        if (audioCaptureThread != null) {
            try {
                audioCaptureThread.interrupt();
            } catch (Exception ignored) {
            }
            audioCaptureThread = null;
        }
        if (audioRecord != null) {
            try {
                if (audioRecord.getState() == AudioRecord.STATE_INITIALIZED) {
                    audioRecord.stop();
                }
                audioRecord.release();
            } catch (Exception ignored) {
            }
            audioRecord = null;
        }
    }

    private byte[] createWavHeader(int pcmDataLength, int sampleRate, int channels, int bitsPerSample) {
        int byteRate = sampleRate * channels * (bitsPerSample / 8);
        int blockAlign = channels * (bitsPerSample / 8);
        int totalDataLen = pcmDataLength + 36;

        byte[] header = new byte[44];
        header[0] = 'R'; header[1] = 'I'; header[2] = 'F'; header[3] = 'F';
        header[4] = (byte) (totalDataLen & 0xff);
        header[5] = (byte) ((totalDataLen >> 8) & 0xff);
        header[6] = (byte) ((totalDataLen >> 16) & 0xff);
        header[7] = (byte) ((totalDataLen >> 24) & 0xff);
        header[8] = 'W'; header[9] = 'A'; header[10] = 'V'; header[11] = 'E';

        header[12] = 'f'; header[13] = 'm'; header[14] = 't'; header[15] = ' ';
        header[16] = 16; header[17] = 0; header[18] = 0; header[19] = 0;
        header[20] = 1; header[21] = 0;
        header[22] = (byte) channels; header[23] = 0;
        header[24] = (byte) (sampleRate & 0xff);
        header[25] = (byte) ((sampleRate >> 8) & 0xff);
        header[26] = (byte) ((sampleRate >> 16) & 0xff);
        header[27] = (byte) ((sampleRate >> 24) & 0xff);
        header[28] = (byte) (byteRate & 0xff);
        header[29] = (byte) ((byteRate >> 8) & 0xff);
        header[30] = (byte) ((byteRate >> 16) & 0xff);
        header[31] = (byte) ((byteRate >> 24) & 0xff);
        header[32] = (byte) blockAlign; header[33] = 0;
        header[34] = (byte) bitsPerSample; header[35] = 0;

        header[36] = 'd'; header[37] = 'a'; header[38] = 't'; header[39] = 'a';
        header[40] = (byte) (pcmDataLength & 0xff);
        header[41] = (byte) ((pcmDataLength >> 8) & 0xff);
        header[42] = (byte) ((pcmDataLength >> 16) & 0xff);
        header[43] = (byte) ((pcmDataLength >> 24) & 0xff);
        return header;
    }

    private void sendAudioChunkToServer(final String base64Audio) {
        if (audioNetworkExecutor == null || audioNetworkExecutor.isShutdown()) {
            return;
        }
        audioNetworkExecutor.execute(new Runnable() {
            @Override
            public void run() {
                String[] hosts = new String[] {
                        serverUrl,
                        "http://192.168.31.19:5001",
                        "http://10.0.2.2:5001",
                        "http://localhost:5001"
                };
                for (String h : hosts) {
                    if (h == null || h.isEmpty()) continue;
                    HttpURLConnection conn = null;
                    try {
                        URL url = new URL(h + "/api/sessions/" + roomId + "/audio-chunk");
                        conn = (HttpURLConnection) url.openConnection();
                        conn.setRequestMethod("POST");
                        conn.setConnectTimeout(800);
                        conn.setReadTimeout(800);
                        conn.setDoOutput(true);
                        conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");

                        String json = "{\"audio\":\"" + base64Audio + "\",\"senderId\":\"RW-MEDIA-AUDIO\"}";
                        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
                        conn.setFixedLengthStreamingMode(bytes.length);

                        OutputStream os = conn.getOutputStream();
                        os.write(bytes);
                        os.flush();
                        os.close();

                        int code = conn.getResponseCode();
                        if (code >= 200 && code < 300) {
                            break;
                        }
                    } catch (Exception ignored) {
                    } finally {
                        if (conn != null) {
                            conn.disconnect();
                        }
                    }
                }
            }
        });
    }

    private void cleanupProjectionOnly() {
        stopAudioCapture();
        if (virtualDisplay != null) {
            try {
                virtualDisplay.release();
            } catch (Exception ignored) {
            }
            virtualDisplay = null;
        }
        if (imageReader != null) {
            try {
                imageReader.close();
            } catch (Exception ignored) {
            }
            imageReader = null;
        }
        if (mediaProjection != null) {
            try {
                mediaProjection.stop();
            } catch (Exception ignored) {
            }
            mediaProjection = null;
        }
        if (captureThread != null) {
            try {
                captureThread.quitSafely();
            } catch (Exception ignored) {
            }
            captureThread = null;
        }
    }

    private void stopCaptureAndService() {
        isRunning = false;
        latestBase64Frame = null;
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                removeFloatingPenOverlay();
            }
        });
        cleanupProjectionOnly();
        uploadFrameToBackend(null, false);
        MainActivity.notifyJsScreenShareState(false);

        if (wakeLock != null && wakeLock.isHeld()) {
            try { wakeLock.release(); } catch (Exception ignored) {}
        }
        stopForeground(true);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        stopCaptureAndService();
        if (networkExecutor != null) {
            networkExecutor.shutdownNow();
        }
        if (audioNetworkExecutor != null) {
            audioNetworkExecutor.shutdownNow();
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
