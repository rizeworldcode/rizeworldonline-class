package com.rizeworld.liveclass;

import android.app.Activity;
import android.Manifest;
import android.content.pm.PackageManager;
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
import android.graphics.Rect;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioPlaybackCaptureConfiguration;
import android.media.AudioRecord;
import android.media.Image;
import android.media.ImageReader;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.media.ToneGenerator;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.Process;
import android.provider.Settings;
import android.text.TextUtils;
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
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

public class ScreenCaptureService extends Service {
    public static final String ACTION_START = "com.rizeworld.liveclass.ACTION_START_CAPTURE";
    public static final String ACTION_STOP = "com.rizeworld.liveclass.ACTION_STOP_CAPTURE";
    public static final String ACTION_SHOW_ALERT = "com.rizeworld.liveclass.ACTION_SHOW_ALERT";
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

    // Floating Overlay Views for System-Wide Pen Marking & Screen-Share Alerts
    private FullScreenDrawingView drawingOverlayView;
    private LinearLayout floatingToolbarLayout;
    private LinearLayout floatingAlertLayout;
    private final Runnable dismissAlertRunnable = new Runnable() {
        @Override
        public void run() {
            removeFloatingAlertOverlay();
        }
    };
    private WindowManager.LayoutParams drawingParams;
    private WindowManager.LayoutParams toolbarParams;
    private boolean isMarkModeEnabled = false;
    private int currentPenColor = Color.parseColor("#F15A24"); // Rize Orange default
    private boolean isEraserActive = false;

    private String serverUrl = "https://backend.rizeworldclasses.in";
    private String roomId = "SES-LIVE-101";
    private String presenterId = "";
    private String presenterName = "";
    private String presenterRole = "trainer";
    private String accessToken = "";
    private String streamToken = "";
    private long lastFrameTime = 0;
    private long lastJsPreviewTime = 0;
    private final Object frameLock = new Object();
    private byte[] pendingFrameJpeg = null;
    private boolean isFrameUploadLoopRunning = false;
    private long frameSeqCounter = 0L;
    private Bitmap reusableRowBitmap = null;
    private Bitmap reusableCroppedBitmap = null;
    private Canvas reusableCropCanvas = null;
    private final ByteArrayOutputStream frameBaos = new ByteArrayOutputStream(32768);

    // Dual Persistent Binary WebSockets (/native-stream) so large JPEG frames NEVER
    // block 24kHz audio
    private final SecureRandom wsRandom = new SecureRandom();
    private final WsChannel screenWs = new WsChannel("screen", 32768);
    private final WsChannel audioWs = new WsChannel("audio", 65536);

    private class WsChannel {
        final String channelName;
        final int sendBufferBytes;
        final Object connectLock = new Object();
        final Object writeLock = new Object();
        volatile Socket socket = null;
        volatile OutputStream out = null;
        volatile boolean connected = false;
        volatile boolean connecting = false;
        volatile boolean supportsAdpcm = false;
        volatile long lastAttemptAt = 0L;
        volatile long disconnectedSinceAt = System.currentTimeMillis();
        volatile long lastPongAt = 0L;

        WsChannel(String channelName, int sendBufferBytes) {
            this.channelName = channelName;
            this.sendBufferBytes = sendBufferBytes;
        }

        void close() {
            connected = false;
            supportsAdpcm = false;
            if (disconnectedSinceAt == 0L) {
                disconnectedSinceAt = System.currentTimeMillis();
            }
            Socket s = socket;
            socket = null;
            out = null;
            if (s != null) {
                try {
                    s.close();
                } catch (Exception ignored) {
                }
            }
        }

        void connectAsync() {
            if (!isRunning)
                return;
            long now = System.currentTimeMillis();
            if (connected || connecting || (now - lastAttemptAt < 1000L)) {
                return;
            }
            synchronized (connectLock) {
                if (connected || connecting || (System.currentTimeMillis() - lastAttemptAt < 1000L)) {
                    return;
                }
                connecting = true;
                lastAttemptAt = System.currentTimeMillis();
            }
            new Thread(new Runnable() {
                @Override
                public void run() {
                    try {
                        String targetBase = (serverUrl != null && !serverUrl.isEmpty())
                                ? serverUrl
                                : "https://backend.rizeworldclasses.in";
                        URI uri = new URI(targetBase);
                        boolean useTls = "https".equalsIgnoreCase(uri.getScheme());
                        String host = uri.getHost();
                        if (host == null || host.isEmpty())
                            return;
                        int port = uri.getPort() > 0 ? uri.getPort() : (useTls ? 443 : 80);
                        String hostHeader = (uri.getPort() > 0 && port != 80 && port != 443)
                                ? (host + ":" + port)
                                : host;

                        Socket sock;
                        if (useTls) {
                            sock = SSLSocketFactory.getDefault().createSocket();
                            sock.connect(new InetSocketAddress(host, port), 3500);
                            ((SSLSocket) sock).startHandshake();
                        } else {
                            sock = new Socket();
                            sock.connect(new InetSocketAddress(host, port), 2500);
                        }
                        sock.setTcpNoDelay(true);
                        try {
                            sock.setSendBufferSize(sendBufferBytes);
                        } catch (Exception ignored) {
                        }
                        sock.setSoTimeout(30000);

                        byte[] nonce = new byte[16];
                        wsRandom.nextBytes(nonce);
                        String wsKey = Base64.encodeToString(nonce, Base64.NO_WRAP);
                        String query = "channel=" + URLEncoder.encode(channelName, "UTF-8")
                                + "&roomId=" + URLEncoder.encode(roomId != null ? roomId : "SES-LIVE-101", "UTF-8")
                                + "&presenterId=" + URLEncoder.encode(presenterId != null ? presenterId : "", "UTF-8")
                                + "&presenterName="
                                + URLEncoder.encode(presenterName != null ? presenterName : "", "UTF-8")
                                + "&presenterRole="
                                + URLEncoder.encode(presenterRole != null ? presenterRole : "trainer", "UTF-8");

                        String authHeaderLine = (streamToken != null && !streamToken.isEmpty())
                                ? ("Authorization: Bearer " + streamToken + "\r\n")
                                : "";
                        String req = "GET /native-stream?" + query + " HTTP/1.1\r\n"
                                + "Host: " + hostHeader + "\r\n"
                                + authHeaderLine
                                + "Upgrade: websocket\r\n"
                                + "Connection: Upgrade\r\n"
                                + "Sec-WebSocket-Key: " + wsKey + "\r\n"
                                + "Sec-WebSocket-Version: 13\r\n\r\n";

                        OutputStream outStream = sock.getOutputStream();
                        outStream.write(req.getBytes(StandardCharsets.US_ASCII));
                        outStream.flush();

                        InputStream in = sock.getInputStream();
                        ByteArrayOutputStream hdrBuf = new ByteArrayOutputStream();
                        int state = 0;
                        int b;
                        while (hdrBuf.size() < 4096 && (b = in.read()) != -1) {
                            hdrBuf.write(b);
                            if ((state == 0 && b == '\r') || (state == 2 && b == '\r'))
                                state++;
                            else if ((state == 1 && b == '\n') || (state == 3 && b == '\n'))
                                state++;
                            else
                                state = (b == '\r') ? 1 : 0;
                            if (state == 4)
                                break;
                        }
                        String statusResp = new String(hdrBuf.toByteArray(), StandardCharsets.US_ASCII);
                        if (!statusResp.startsWith("HTTP/1.1 101") && !statusResp.startsWith("HTTP/1.0 101")) {
                            sock.close();
                            return;
                        }

                        String lowerHdrs = statusResp.toLowerCase();
                        supportsAdpcm = lowerHdrs.contains("x-rize-caps:") && lowerHdrs.contains("adpcm");
                        sock.setSoTimeout(18000);
                        socket = sock;
                        out = outStream;
                        connected = true;
                        disconnectedSinceAt = 0L;
                        lastPongAt = System.currentTimeMillis();
                        android.util.Log.i("RizeScreenShare", "Native WS (" + channelName + ", adpcm=" + supportsAdpcm
                                + ") connected to " + hostHeader);

                        final InputStream wsIn = in;
                        final Socket activeSock = sock;
                        new Thread(new Runnable() {
                            @Override
                            public void run() {
                                try {
                                    while (isRunning && connected && socket == activeSock) {
                                        int h0;
                                        try {
                                            h0 = wsIn.read();
                                        } catch (SocketTimeoutException timeoutEx) {
                                            if (System.currentTimeMillis() - lastPongAt > 42000L) {
                                                break;
                                            }
                                            sendFrame(0x9, new byte[0], 0, 0);
                                            continue;
                                        }
                                        if (h0 < 0)
                                            break;
                                        int h1 = wsIn.read();
                                        if (h1 < 0)
                                            break;
                                        lastPongAt = System.currentTimeMillis();
                                        int op = h0 & 0x0f;
                                        long len = h1 & 0x7f;
                                        if (len == 126) {
                                            int b2 = wsIn.read();
                                            int b3 = wsIn.read();
                                            if (b2 < 0 || b3 < 0)
                                                break;
                                            len = ((b2 & 0xff) << 8) | (b3 & 0xff);
                                        } else if (len == 127) {
                                            len = 0;
                                            for (int k = 0; k < 8; k++) {
                                                int bx = wsIn.read();
                                                if (bx < 0)
                                                    return;
                                                len = (len << 8) | (bx & 0xff);
                                            }
                                        }
                                        byte[] pl = new byte[(int) Math.min(len, 65536)];
                                        int readSoFar = 0;
                                        while (readSoFar < pl.length) {
                                            int r = wsIn.read(pl, readSoFar, pl.length - readSoFar);
                                            if (r < 0)
                                                break;
                                            readSoFar += r;
                                        }
                                        if (op == 0x8)
                                            break;
                                        if (op == 0x9) {
                                            sendFrame(0xA, pl, 0, pl.length);
                                        }
                                    }
                                } catch (Exception ignored) {
                                } finally {
                                    if (socket == activeSock) {
                                        close();
                                    }
                                }
                            }
                        }, "RizeWsReader-" + channelName).start();
                    } catch (Exception e) {
                        android.util.Log.w("RizeScreenShare",
                                "WS (" + channelName + ") fallback to HTTP: " + e.getMessage());
                        close();
                    } finally {
                        connecting = false;
                    }
                }
            }, "RizeWsConnect-" + channelName).start();
        }

        boolean sendFrame(int opcode, byte[] payload, int offset, int length) {
            if (!connected || out == null)
                return false;
            try {
                int hdrLen;
                if (length <= 125)
                    hdrLen = 2;
                else if (length <= 65535)
                    hdrLen = 4;
                else
                    hdrLen = 10;

                byte[] frame = new byte[hdrLen + 4 + length];
                frame[0] = (byte) (0x80 | (opcode & 0x0f));
                if (length <= 125) {
                    frame[1] = (byte) (0x80 | length);
                } else if (length <= 65535) {
                    frame[1] = (byte) (0x80 | 126);
                    frame[2] = (byte) ((length >> 8) & 0xff);
                    frame[3] = (byte) (length & 0xff);
                } else {
                    frame[1] = (byte) (0x80 | 127);
                    long lLen = length;
                    for (int i = 0; i < 8; i++) {
                        frame[2 + i] = (byte) ((lLen >>> (56 - i * 8)) & 0xff);
                    }
                }

                byte[] mask = new byte[4];
                wsRandom.nextBytes(mask);
                int maskPos = hdrLen;
                frame[maskPos] = mask[0];
                frame[maskPos + 1] = mask[1];
                frame[maskPos + 2] = mask[2];
                frame[maskPos + 3] = mask[3];

                int bodyPos = maskPos + 4;
                for (int i = 0; i < length; i++) {
                    frame[bodyPos + i] = (byte) (payload[offset + i] ^ mask[i & 3]);
                }

                synchronized (writeLock) {
                    if (!connected || out == null)
                        return false;
                    out.write(frame);
                    out.flush();
                }
                return true;
            } catch (Exception e) {
                close();
                return false;
            }
        }
    }

    // Internal Device / Social Media Video Audio Capture
    private AudioRecord audioRecord;
    private Thread audioCaptureThread;
    private volatile boolean isAudioCapturing = false;
    private ExecutorService audioNetworkExecutor;
    private long audioSeqCounter = 0L;
    private volatile boolean mediaAudioWasActive = false;
    private final Map<String, Long> unreachableHostUntil = new ConcurrentHashMap<String, Long>();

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
        System.setProperty("http.keepAlive", "true");
        System.setProperty("http.maxConnections", "8");
        mainHandler = new Handler(Looper.getMainLooper());
        projectionManager = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        windowManager = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
        networkExecutor = Executors.newSingleThreadExecutor();
        audioNetworkExecutor = new ThreadPoolExecutor(
                1,
                1,
                0L,
                TimeUnit.MILLISECONDS,
                new ArrayBlockingQueue<Runnable>(32),
                new ThreadPoolExecutor.DiscardOldestPolicy());
    }

    @SuppressWarnings("deprecation")
    private Intent extractResultDataLegacy(Intent intent) {
        return intent.getParcelableExtra("resultData");
    }

    private Intent extractResultData(Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableExtra("resultData", Intent.class);
        }
        return extractResultDataLegacy(intent);
    }

    @SuppressWarnings("deprecation")
    private int getLegacyOverlayType() {
        return WindowManager.LayoutParams.TYPE_PHONE;
    }

    private int getOverlayWindowType() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : getLegacyOverlayType();
    }

    @SuppressWarnings("deprecation")
    private Notification.Builder createLegacyNotificationBuilder() {
        return new Notification.Builder(this);
    }

    private Notification.Builder createNotificationBuilder() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : createLegacyNotificationBuilder();
    }

    @SuppressWarnings("deprecation")
    private int[] getScreenSizeAndDensityLegacy(WindowManager wm) {
        DisplayMetrics metrics = new DisplayMetrics();
        wm.getDefaultDisplay().getRealMetrics(metrics);
        return new int[] { metrics.widthPixels, metrics.heightPixels, metrics.densityDpi };
    }

    private int[] getScreenSizeAndDensity(WindowManager wm) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Rect bounds = wm.getCurrentWindowMetrics().getBounds();
            int density = getResources().getConfiguration().densityDpi;
            return new int[] { Math.max(1, bounds.width()), Math.max(1, bounds.height()), density };
        }
        return getScreenSizeAndDensityLegacy(wm);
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

        if (ACTION_SHOW_ALERT.equals(action)) {
            final String alertType = intent.getStringExtra("alertType");
            final String studentName = intent.getStringExtra("studentName");
            final String messageText = intent.getStringExtra("messageText");
            showTrainerOverlayAlert(alertType, studentName, messageText);
            return START_STICKY;
        }

        if (ACTION_START.equals(action)) {
            int resultCode = intent.getIntExtra("resultCode", Activity.RESULT_CANCELED);
            Intent resultData = extractResultData(intent);
            String passedServer = intent.getStringExtra("serverUrl");
            String passedRoom = intent.getStringExtra("roomId");
            String passedPresenterId = intent.getStringExtra("presenterId");
            String passedPresenterName = intent.getStringExtra("presenterName");
            String passedPresenterRole = intent.getStringExtra("presenterRole");
            String passedAccessToken = intent.getStringExtra("accessToken");
            String passedStreamToken = intent.getStringExtra("streamToken");
            if (passedAccessToken != null)
                accessToken = passedAccessToken;
            if (passedStreamToken != null)
                streamToken = passedStreamToken;

            if (passedServer != null && !passedServer.isEmpty()
                    && !passedServer.contains("localhost") && !passedServer.contains("127.0.0.1")) {
                serverUrl = passedServer;
            } else {
                serverUrl = "https://backend.rizeworldclasses.in";
            }
            if (passedRoom != null && !passedRoom.isEmpty()) {
                roomId = passedRoom;
            }
            if (passedPresenterId != null)
                presenterId = passedPresenterId;
            if (passedPresenterName != null)
                presenterName = passedPresenterName;
            if (passedPresenterRole != null && !passedPresenterRole.isEmpty())
                presenterRole = passedPresenterRole;
            resolveHealthyServerAsync();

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
            int overlayType = getOverlayWindowType();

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

    private void playNativeNotificationSound(final String alertType) {
        try {
            Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            if (uri != null) {
                Ringtone ringtone = RingtoneManager.getRingtone(getApplicationContext(), uri);
                if (ringtone != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        ringtone.setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build());
                    }
                    ringtone.play();
                    return;
                }
            }
        } catch (Exception ignored) {
        }
        try {
            int tone = "join".equals(alertType) ? ToneGenerator.TONE_PROP_ACK : ToneGenerator.TONE_PROP_BEEP2;
            ToneGenerator tg = new ToneGenerator(AudioManager.STREAM_NOTIFICATION, 90);
            tg.startTone(tone, 260);
        } catch (Exception ignored) {
        }
    }

    private void removeFloatingAlertOverlay() {
        if (mainHandler != null) {
            mainHandler.removeCallbacks(dismissAlertRunnable);
        }
        if (windowManager != null && floatingAlertLayout != null) {
            try {
                windowManager.removeView(floatingAlertLayout);
            } catch (Exception ignored) {
            }
            floatingAlertLayout = null;
        }
    }

    private void showTrainerOverlayAlert(final String rawType, final String rawName, final String rawMsg) {
        final String alertType = "join".equalsIgnoreCase(rawType) ? "join" : "qa";
        final String studentName = (rawName != null && !rawName.trim().isEmpty()) ? rawName.trim() : "Student";
        final String msgText = (rawMsg != null && !rawMsg.trim().isEmpty())
                ? rawMsg.trim()
                : ("join".equals(alertType) ? "Wants to join the live class" : "Sent a message");

        playNativeNotificationSound(alertType);

        if (mainHandler == null) return;
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                removeFloatingAlertOverlay();
                if (windowManager == null) return;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(ScreenCaptureService.this)) {
                    return;
                }
                try {
                    boolean isJoin = "join".equals(alertType);
                    LinearLayout card = new LinearLayout(ScreenCaptureService.this);
                    card.setOrientation(LinearLayout.HORIZONTAL);
                    card.setGravity(Gravity.CENTER_VERTICAL);
                    card.setPadding(dpToPx(14), dpToPx(10), dpToPx(14), dpToPx(10));

                    GradientDrawable cardBg = new GradientDrawable();
                    cardBg.setColor(Color.parseColor("#F21E293B"));
                    cardBg.setCornerRadius(dpToPx(16));
                    cardBg.setStroke(dpToPx(1), Color.parseColor(isJoin ? "#60A5FA" : "#FBBF24"));
                    card.setBackground(cardBg);

                    TextView avatar = new TextView(ScreenCaptureService.this);
                    avatar.setText(studentName.substring(0, 1).toUpperCase());
                    avatar.setTextColor(Color.WHITE);
                    avatar.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
                    avatar.setTypeface(null, Typeface.BOLD);
                    avatar.setGravity(Gravity.CENTER);
                    GradientDrawable avBg = new GradientDrawable();
                    avBg.setShape(GradientDrawable.OVAL);
                    avBg.setColor(Color.parseColor(isJoin ? "#2563EB" : "#D97706"));
                    avatar.setBackground(avBg);
                    LinearLayout.LayoutParams avLp = new LinearLayout.LayoutParams(dpToPx(34), dpToPx(34));
                    avLp.rightMargin = dpToPx(10);
                    card.addView(avatar, avLp);

                    LinearLayout textCol = new LinearLayout(ScreenCaptureService.this);
                    textCol.setOrientation(LinearLayout.VERTICAL);

                    TextView tvTitle = new TextView(ScreenCaptureService.this);
                    tvTitle.setText(studentName + (isJoin ? "  •  Join Request" : "  •  Ask Trainer"));
                    tvTitle.setTextColor(Color.parseColor(isJoin ? "#93C5FD" : "#FCD34D"));
                    tvTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
                    tvTitle.setTypeface(null, Typeface.BOLD);
                    tvTitle.setSingleLine(true);
                    tvTitle.setEllipsize(TextUtils.TruncateAt.END);
                    textCol.addView(tvTitle);

                    TextView tvBody = new TextView(ScreenCaptureService.this);
                    tvBody.setText(msgText);
                    tvBody.setTextColor(Color.WHITE);
                    tvBody.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
                    tvBody.setMaxLines(2);
                    tvBody.setEllipsize(TextUtils.TruncateAt.END);
                    textCol.addView(tvBody);

                    LinearLayout.LayoutParams colLp = new LinearLayout.LayoutParams(
                            0,
                            LinearLayout.LayoutParams.WRAP_CONTENT,
                            1f);
                    colLp.rightMargin = dpToPx(8);
                    card.addView(textCol, colLp);

                    TextView btnOpen = new TextView(ScreenCaptureService.this);
                    btnOpen.setText("Open");
                    btnOpen.setTextColor(Color.parseColor("#0F172A"));
                    btnOpen.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
                    btnOpen.setTypeface(null, Typeface.BOLD);
                    btnOpen.setPadding(dpToPx(10), dpToPx(5), dpToPx(10), dpToPx(5));
                    GradientDrawable openBg = new GradientDrawable();
                    openBg.setColor(Color.parseColor(isJoin ? "#93C5FD" : "#FCD34D"));
                    openBg.setCornerRadius(dpToPx(12));
                    btnOpen.setBackground(openBg);
                    card.addView(btnOpen);

                    card.setOnClickListener(new View.OnClickListener() {
                        @Override
                        public void onClick(View v) {
                            removeFloatingAlertOverlay();
                            try {
                                Intent openApp = new Intent(ScreenCaptureService.this, MainActivity.class);
                                openApp.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                                startActivity(openApp);
                            } catch (Exception ignored) {
                            }
                        }
                    });

                    DisplayMetrics dm = getResources().getDisplayMetrics();
                    int cardWidth = Math.min(dpToPx(380), (int) (dm.widthPixels * 0.92f));
                    WindowManager.LayoutParams alertParams = new WindowManager.LayoutParams(
                            cardWidth,
                            WindowManager.LayoutParams.WRAP_CONTENT,
                            getOverlayWindowType(),
                            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                            PixelFormat.TRANSLUCENT);
                    alertParams.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
                    alertParams.y = dpToPx(28);

                    floatingAlertLayout = card;
                    windowManager.addView(floatingAlertLayout, alertParams);
                    mainHandler.postDelayed(dismissAlertRunnable, 4500L);
                } catch (Exception ignored) {
                    floatingAlertLayout = null;
                }
            }
        });
    }

    private void removeFloatingPenOverlay() {
        removeFloatingAlertOverlay();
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

        Notification.Builder builder = createNotificationBuilder();

        Notification notification = builder
                .setContentTitle("RizeWorld Screen Share & Floating Pen Active")
                .setContentText("Your mobile screen & pen markings are live for students.")
                .setSmallIcon(android.R.drawable.presence_video_online)
                .setContentIntent(contentIntent)
                .setOngoing(true)
                .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            int fgsType = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION;
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                fgsType |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
            }
            startForeground(NOTIFICATION_ID, notification, fgsType);
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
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
            int[] screenInfo = getScreenSizeAndDensity(wm);
            int screenW = screenInfo[0];
            int screenH = screenInfo[1];

            final int targetWidth = screenW > screenH ? 640 : 360;
            final int targetHeight = Math.max(
                    320,
                    (int) (((float) screenH / (float) screenW) * targetWidth));
            final int density = screenInfo[2];

            captureThread = new HandlerThread("RizeBgScreenCapture");
            captureThread.start();
            captureHandler = new Handler(captureThread.getLooper());

            hasLoggedFirstUpload = false;
            lastFrameTime = 0;
            lastJsPreviewTime = 0;
            frameSeqCounter = 0L;
            synchronized (frameLock) {
                pendingFrameJpeg = null;
                isFrameUploadLoopRunning = false;
            }
            isRunning = true;
            screenWs.connectAsync();
            audioWs.connectAsync();

            imageReader = ImageReader.newInstance(targetWidth, targetHeight, PixelFormat.RGBA_8888, 3);
            imageReader.setOnImageAvailableListener(new ImageReader.OnImageAvailableListener() {
                private boolean loggedCapture = false;

                @Override
                public void onImageAvailable(ImageReader reader) {
                    Image image = null;
                    try {
                        image = reader.acquireLatestImage();
                        if (image == null || !isRunning)
                            return;

                        if (!loggedCapture) {
                            loggedCapture = true;
                            android.util.Log.i("RizeScreenShare",
                                    "First ImageReader frame acquired: " + targetWidth + "x" + targetHeight);
                        }

                        long now = System.currentTimeMillis();
                        if (now - lastFrameTime < 80) {
                            return;
                        }
                        synchronized (frameLock) {
                            if (isFrameUploadLoopRunning && pendingFrameJpeg != null && (now - lastFrameTime < 160)) {
                                return;
                            }
                        }
                        lastFrameTime = now;

                        Image.Plane[] planes = image.getPlanes();
                        ByteBuffer buffer = planes[0].getBuffer();
                        int pixelStride = planes[0].getPixelStride();
                        int rowStride = planes[0].getRowStride();
                        int rowPadding = rowStride - pixelStride * targetWidth;
                        int rowBitmapWidth = targetWidth + rowPadding / pixelStride;

                        if (reusableRowBitmap == null
                                || reusableRowBitmap.getWidth() != rowBitmapWidth
                                || reusableRowBitmap.getHeight() != targetHeight) {
                            if (reusableRowBitmap != null && !reusableRowBitmap.isRecycled()) {
                                reusableRowBitmap.recycle();
                            }
                            reusableRowBitmap = Bitmap.createBitmap(
                                    rowBitmapWidth,
                                    targetHeight,
                                    Bitmap.Config.ARGB_8888);
                        }
                        reusableRowBitmap.copyPixelsFromBuffer(buffer);

                        final Bitmap bitmapToCompress;
                        if (rowPadding == 0) {
                            bitmapToCompress = reusableRowBitmap;
                        } else {
                            if (reusableCroppedBitmap == null
                                    || reusableCroppedBitmap.getWidth() != targetWidth
                                    || reusableCroppedBitmap.getHeight() != targetHeight) {
                                if (reusableCroppedBitmap != null && !reusableCroppedBitmap.isRecycled()) {
                                    reusableCroppedBitmap.recycle();
                                }
                                reusableCroppedBitmap = Bitmap.createBitmap(
                                        targetWidth,
                                        targetHeight,
                                        Bitmap.Config.ARGB_8888);
                                reusableCropCanvas = new Canvas(reusableCroppedBitmap);
                            }
                            Rect srcRect = new Rect(0, 0, targetWidth, targetHeight);
                            reusableCropCanvas.drawBitmap(reusableRowBitmap, srcRect, srcRect, null);
                            bitmapToCompress = reusableCroppedBitmap;
                        }

                        frameBaos.reset();
                        bitmapToCompress.compress(Bitmap.CompressFormat.JPEG, 35, frameBaos);

                        final byte[] jpegBytes = frameBaos.toByteArray();
                        if (now - lastJsPreviewTime >= 500 || latestBase64Frame == null) {
                            lastJsPreviewTime = now;
                            final String base64Jpeg = "data:image/jpeg;base64," +
                                    Base64.encodeToString(jpegBytes, Base64.NO_WRAP);
                            latestBase64Frame = base64Jpeg;
                            MainActivity.notifyJsScreenFrame(base64Jpeg);
                        }
                        uploadFrameBytesToBackend(jpegBytes, true);
                    } catch (Exception e) {
                        android.util.Log.e("RizeScreenShare", "Frame capture error: " + e.getMessage(), e);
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

            MainActivity.notifyJsScreenShareState(true);
            startAudioCapture();

        } catch (Exception e) {
            android.util.Log.e("RizeScreenShare", "startProjection failed: " + e.getMessage(), e);
            stopCaptureAndService();
        }
    }

    private boolean hasLoggedFirstUpload = false;

    private void drainStreamQuietly(InputStream is) {
        if (is == null)
            return;
        try {
            byte[] buf = new byte[256];
            while (is.read(buf) != -1) {
                // Fully drain response body so HTTP keep-alive TLS socket is reused
            }
        } catch (Exception ignored) {
        } finally {
            try {
                is.close();
            } catch (Exception ignored) {
            }
        }
    }

    private List<String> buildOrderedHosts(String preferred) {
        List<String> list = new ArrayList<String>();
        String[] raw = new String[] {
                preferred,
                "https://backend.rizeworldclasses.in",
                "http://192.168.31.223:5001",
                "http://10.0.2.2:5001"
        };
        for (String h : raw) {
            if (h == null || h.isEmpty() || h.contains("localhost") || h.contains("127.0.0.1")) {
                continue;
            }
            if (!list.contains(h)) {
                list.add(h);
            }
        }
        return list;
    }

    private boolean isLocalDevHost(String h) {
        return h != null && (h.contains("192.168.") || h.contains("10.0.2.2"));
    }

    private boolean postJsonWithKeepAlive(String endpointPath, String jsonPayload, int connectTimeoutMs,
            int readTimeoutMs, boolean logUpload) {
        return postJsonWithKeepAlive(endpointPath, jsonPayload, connectTimeoutMs, readTimeoutMs, logUpload, false);
    }

    private boolean postJsonWithKeepAlive(String endpointPath, String jsonPayload, int connectTimeoutMs,
            int readTimeoutMs, boolean logUpload, boolean activeServerOnly) {
        List<String> hosts;
        if (activeServerOnly && serverUrl != null && !serverUrl.isEmpty()) {
            hosts = new ArrayList<String>(1);
            hosts.add(serverUrl);
        } else {
            hosts = buildOrderedHosts(serverUrl);
        }
        long now = System.currentTimeMillis();
        byte[] bytes = jsonPayload.getBytes(StandardCharsets.UTF_8);

        for (String h : hosts) {
            // Never block main cloud/active backend; only skip unreachable local dev IPs
            // temporarily
            if (isLocalDevHost(h)) {
                Long blockedUntil = unreachableHostUntil.get(h);
                if (blockedUntil != null && blockedUntil > now) {
                    continue;
                }
            }
            HttpURLConnection conn = null;
            try {
                URL url = URI.create(h + endpointPath).toURL();
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(connectTimeoutMs);
                conn.setReadTimeout(readTimeoutMs);
                conn.setDoOutput(true);
                conn.setRequestProperty("Connection", "Keep-Alive");
                conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                if (accessToken != null && !accessToken.isEmpty()) {
                    conn.setRequestProperty("Authorization", "Bearer " + accessToken);
                }
                conn.setFixedLengthStreamingMode(bytes.length);

                OutputStream os = conn.getOutputStream();
                os.write(bytes);
                os.flush();
                os.close();

                int code = conn.getResponseCode();
                if (code >= 200 && code < 300) {
                    drainStreamQuietly(conn.getInputStream());
                    unreachableHostUntil.remove(h);
                    serverUrl = h;
                    if (logUpload && !hasLoggedFirstUpload) {
                        hasLoggedFirstUpload = true;
                        android.util.Log.i("RizeScreenShare", "First screen frame uploaded OK to " + h);
                    }
                    conn = null; // Leave open in HTTP keep-alive connection pool
                    return true;
                } else {
                    drainStreamQuietly(conn.getErrorStream());
                }
            } catch (Exception e) {
                if (isLocalDevHost(h)) {
                    unreachableHostUntil.put(h, System.currentTimeMillis() + 20000L);
                }
                if (logUpload) {
                    android.util.Log.w("RizeScreenShare", "Upload failed to " + h + ": " + e.getMessage());
                }
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        }
        return false;
    }

    private void resolveHealthyServerAsync() {
        final List<String> candidates = buildOrderedHosts(serverUrl);
        new Thread(new Runnable() {
            @Override
            public void run() {
                for (String candidate : candidates) {
                    HttpURLConnection conn = null;
                    try {
                        URL url = URI.create(candidate + "/api/health").toURL();
                        conn = (HttpURLConnection) url.openConnection();
                        conn.setRequestMethod("GET");
                        conn.setConnectTimeout(1500);
                        conn.setReadTimeout(1500);
                        conn.setRequestProperty("Connection", "Keep-Alive");
                        int code = conn.getResponseCode();
                        if (code >= 200 && code < 300) {
                            drainStreamQuietly(conn.getInputStream());
                            serverUrl = candidate;
                            unreachableHostUntil.remove(candidate);
                            android.util.Log.i("RizeScreenShare", "Healthy backend selected: " + candidate);
                            conn = null;
                            return;
                        } else {
                            drainStreamQuietly(conn.getErrorStream());
                        }
                    } catch (Exception ignored) {
                        if (isLocalDevHost(candidate)) {
                            unreachableHostUntil.put(candidate, System.currentTimeMillis() + 20000L);
                        }
                    } finally {
                        if (conn != null)
                            conn.disconnect();
                    }
                }
            }
        }, "RizeHealthProbe").start();
    }

    private void sendStopFrameSignalAsync() {
        final String targetRoom = roomId;
        byte[] stopPkt = new byte[] { 0x03 };
        if (screenWs.connected) {
            screenWs.sendFrame(0x2, stopPkt, 0, stopPkt.length);
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                postJsonWithKeepAlive("/api/sessions/" + targetRoom + "/screen-frame", "{\"active\":false}", 2000, 2000,
                        false);
            }
        }, "RizeStopFrame").start();
    }

    private void uploadFrameBytesToBackend(final byte[] jpegBytes, final boolean active) {
        if (!active || jpegBytes == null) {
            synchronized (frameLock) {
                pendingFrameJpeg = null;
            }
            sendStopFrameSignalAsync();
            return;
        }
        if (networkExecutor == null || networkExecutor.isShutdown())
            return;

        synchronized (frameLock) {
            pendingFrameJpeg = jpegBytes;
            if (isFrameUploadLoopRunning) {
                return;
            }
            isFrameUploadLoopRunning = true;
        }

        networkExecutor.execute(new Runnable() {
            @Override
            public void run() {
                while (isRunning) {
                    final byte[] frameToSend;
                    synchronized (frameLock) {
                        frameToSend = pendingFrameJpeg;
                        pendingFrameJpeg = null;
                        if (frameToSend == null) {
                            isFrameUploadLoopRunning = false;
                            return;
                        }
                    }
                    long seq = ++frameSeqCounter;
                    if (!screenWs.connected) {
                        screenWs.connectAsync();
                    }
                    boolean sentViaWs = false;
                    if (screenWs.connected) {
                        byte[] pkt = new byte[5 + frameToSend.length];
                        pkt[0] = 0x01;
                        pkt[1] = (byte) ((seq >>> 24) & 0xff);
                        pkt[2] = (byte) ((seq >>> 16) & 0xff);
                        pkt[3] = (byte) ((seq >>> 8) & 0xff);
                        pkt[4] = (byte) (seq & 0xff);
                        System.arraycopy(frameToSend, 0, pkt, 5, frameToSend.length);
                        sentViaWs = screenWs.sendFrame(0x2, pkt, 0, pkt.length);
                        if (sentViaWs && !hasLoggedFirstUpload) {
                            hasLoggedFirstUpload = true;
                            android.util.Log.i("RizeScreenShare", "First binary WS (screen) frame streamed!");
                        }
                    }
                    if (!sentViaWs) {
                        String b64 = "data:image/jpeg;base64," + Base64.encodeToString(frameToSend, Base64.NO_WRAP);
                        String jsonPayload = "{\"active\":true,\"seq\":" + seq + ",\"frame\":\"" + b64 + "\"}";
                        postJsonWithKeepAlive("/api/sessions/" + roomId + "/screen-frame", jsonPayload, 2000, 2000,
                                true);
                    }
                }
                synchronized (frameLock) {
                    isFrameUploadLoopRunning = false;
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
                    .excludeUid(Process.myUid())
                    .build();

            final int sampleRate = 24000;
            final int channelConfig = AudioFormat.CHANNEL_IN_MONO;
            final int audioEncoding = AudioFormat.ENCODING_PCM_16BIT;

            int minBufferSize = AudioRecord.getMinBufferSize(sampleRate, channelConfig, audioEncoding);
            int bufferSize = Math.max(minBufferSize, 12000);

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
            audioSeqCounter = 0L;
            isAudioCapturing = true;

            audioCaptureThread = new Thread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO);
                    } catch (Throwable ignored) {
                    }
                    final int CHUNK_SIZE = 3840; // 80ms @ 24kHz 16-bit mono for smooth reel & music audio
                    byte[] chunkBuffer = new byte[CHUNK_SIZE];
                    int silentHoldChunks = 0;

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
                                if (abs > maxAmp)
                                    maxAmp = abs;
                            }

                            if (maxAmp > 22) {
                                silentHoldChunks = 14; // ~1.1s holdover so soft music/lyrics never cut
                            } else if (silentHoldChunks > 0) {
                                silentHoldChunks--;
                            }

                            boolean shouldSend = (maxAmp > 22) || (silentHoldChunks > 0);
                            boolean activeForEchoGuard = (maxAmp > 40) || (silentHoldChunks > 4);

                            if (activeForEchoGuard != mediaAudioWasActive) {
                                mediaAudioWasActive = activeForEchoGuard;
                                MainActivity.notifyJsMediaAudioActive(activeForEchoGuard);
                            }

                            if (shouldSend) {
                                final long seq = ++audioSeqCounter;
                                final byte[] pcmCopy = Arrays.copyOf(chunkBuffer, bytesRead);
                                sendAudioPcmToServer(pcmCopy, seq, System.currentTimeMillis());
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
        if (mediaAudioWasActive) {
            mediaAudioWasActive = false;
            MainActivity.notifyJsMediaAudioActive(false);
        }
        if (audioNetworkExecutor instanceof ThreadPoolExecutor) {
            try {
                ((ThreadPoolExecutor) audioNetworkExecutor).getQueue().clear();
            } catch (Exception ignored) {
            }
        }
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

    private static final int[] IMA_INDEX_TABLE = {
            -1, -1, -1, -1, 2, 4, 6, 8,
            -1, -1, -1, -1, 2, 4, 6, 8
    };

    private static final int[] IMA_STEP_TABLE = {
            7, 8, 9, 10, 11, 12, 13, 14, 16, 17,
            19, 21, 23, 25, 28, 31, 34, 37, 41, 45,
            50, 55, 60, 66, 73, 80, 88, 97, 107, 118,
            130, 143, 157, 173, 190, 209, 230, 253, 279, 307,
            337, 371, 408, 449, 494, 544, 598, 658, 724, 796,
            876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066,
            2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358,
            5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899,
            15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767
    };

    private int adpcmStepIndex = 0;

    // 4:1 IMA-ADPCM compression (3840B 24kHz PCM -> 964B = single TCP packet, 96
    // kbps)
    private byte[] encodeImaAdpcm(byte[] pcmBytes) {
        int numSamples = pcmBytes.length / 2;
        if (numSamples < 2)
            return null;
        int remaining = numSamples - 1;
        int packedBytes = (remaining + 1) >>> 1;
        byte[] out = new byte[4 + packedBytes];

        int predictor = (short) ((pcmBytes[0] & 0xff) | (pcmBytes[1] << 8));
        int stepIndex = Math.max(0, Math.min(88, adpcmStepIndex));
        out[0] = (byte) (predictor & 0xff);
        out[1] = (byte) ((predictor >> 8) & 0xff);
        out[2] = (byte) stepIndex;
        out[3] = (byte) (remaining & 1);

        int outPos = 4;
        for (int i = 1; i < numSamples; i++) {
            int sample = (short) ((pcmBytes[i * 2] & 0xff) | (pcmBytes[i * 2 + 1] << 8));
            int step = IMA_STEP_TABLE[stepIndex];
            int diff = sample - predictor;
            int nibble = 0;
            if (diff < 0) {
                nibble = 8;
                diff = -diff;
            }
            int delta = step >> 3;
            if (diff >= step) {
                nibble |= 4;
                diff -= step;
                delta += step;
            }
            step >>= 1;
            if (diff >= step) {
                nibble |= 2;
                diff -= step;
                delta += step;
            }
            step >>= 1;
            if (diff >= step) {
                nibble |= 1;
                delta += step;
            }
            predictor = (nibble & 8) != 0 ? (predictor - delta) : (predictor + delta);
            if (predictor > 32767)
                predictor = 32767;
            else if (predictor < -32768)
                predictor = -32768;

            stepIndex += IMA_INDEX_TABLE[nibble];
            if (stepIndex < 0)
                stepIndex = 0;
            else if (stepIndex > 88)
                stepIndex = 88;

            int j = i - 1;
            if ((j & 1) == 0) {
                out[outPos] = (byte) (nibble & 0x0f);
            } else {
                out[outPos] |= (byte) ((nibble & 0x0f) << 4);
                outPos++;
            }
        }
        adpcmStepIndex = stepIndex;
        return out;
    }

    private void sendAudioPcmToServer(final byte[] pcmBytes, final long seq, final long capturedAtMs) {
        if (audioNetworkExecutor == null || audioNetworkExecutor.isShutdown() || pcmBytes == null) {
            return;
        }
        audioNetworkExecutor.execute(new Runnable() {
            @Override
            public void run() {
                if (System.currentTimeMillis() - capturedAtMs > 550L) {
                    return;
                }
                if (!audioWs.connected) {
                    audioWs.connectAsync();
                }
                boolean sentViaWs = false;
                if (audioWs.connected) {
                    final int sr = 24000;
                    byte[] payloadBody = pcmBytes;
                    byte msgType = 0x02;
                    if (audioWs.supportsAdpcm) {
                        byte[] adpcm = encodeImaAdpcm(pcmBytes);
                        if (adpcm != null) {
                            payloadBody = adpcm;
                            msgType = 0x04;
                        }
                    }
                    byte[] pkt = new byte[9 + payloadBody.length];
                    pkt[0] = msgType;
                    pkt[1] = (byte) ((seq >>> 24) & 0xff);
                    pkt[2] = (byte) ((seq >>> 16) & 0xff);
                    pkt[3] = (byte) ((seq >>> 8) & 0xff);
                    pkt[4] = (byte) (seq & 0xff);
                    pkt[5] = (byte) ((sr >>> 24) & 0xff);
                    pkt[6] = (byte) ((sr >>> 16) & 0xff);
                    pkt[7] = (byte) ((sr >>> 8) & 0xff);
                    pkt[8] = (byte) (sr & 0xff);
                    System.arraycopy(payloadBody, 0, pkt, 9, payloadBody.length);
                    sentViaWs = audioWs.sendFrame(0x2, pkt, 0, pkt.length);
                }
                if (!sentViaWs && audioWs.disconnectedSinceAt > 0L
                        && (System.currentTimeMillis() - audioWs.disconnectedSinceAt) > 1200L) {
                    String base64Pcm = Base64.encodeToString(pcmBytes, Base64.NO_WRAP);
                    String json = "{\"pcmBase64\":\"" + base64Pcm + "\",\"sr\":24000,\"seq\":" + seq
                            + ",\"senderId\":\"RW-MEDIA-AUDIO\"}";
                    postJsonWithKeepAlive("/api/sessions/" + roomId + "/audio-chunk", json, 900, 900, false, true);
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
        if (reusableCroppedBitmap != null && !reusableCroppedBitmap.isRecycled()) {
            reusableCroppedBitmap.recycle();
        }
        reusableCroppedBitmap = null;
        reusableCropCanvas = null;
        if (reusableRowBitmap != null && !reusableRowBitmap.isRecycled()) {
            reusableRowBitmap.recycle();
        }
        reusableRowBitmap = null;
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
        uploadFrameBytesToBackend(null, false);
        screenWs.close();
        audioWs.close();
        MainActivity.notifyJsScreenShareState(false);

        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {
            }
        }
        stopForeground(STOP_FOREGROUND_REMOVE);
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
