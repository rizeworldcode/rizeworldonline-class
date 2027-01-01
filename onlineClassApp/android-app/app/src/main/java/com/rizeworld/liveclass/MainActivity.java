package com.rizeworld.liveclass;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private static final int REQ_PERMISSIONS = 1001;
    private static final int REQ_SCREEN_CAPTURE = 1002;
    private static final int REQ_FILE_CHOOSER = 1003;
    private static final int REQ_OVERLAY_PERMISSION = 1004;

    private static MainActivity currentInstance;
    private WebView webView;
    private MediaProjectionManager projectionManager;
    private Handler mainHandler;
    private ValueCallback<Uri[]> filePathCallback;
    private String pendingServerUrl = "https://backend.rizeworldclasses.in";
    private String pendingRoomId = "SES-LIVE-101";
    private String pendingPresenterId = "";
    private String pendingPresenterName = "";
    private String pendingPresenterRole = "trainer";
    private String pendingAccessToken = "";
    private String pendingStreamToken = "";
    private boolean autoMinimizeOnStart = true;

    @Override
    @SuppressLint({ "SetJavaScriptEnabled", "JavascriptInterface" })
    @SuppressWarnings("deprecation")
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        currentInstance = this;
        mainHandler = new Handler(Looper.getMainLooper());
        projectionManager = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            Window window = getWindow();
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            window.setStatusBarColor(Color.parseColor("#0052D4"));
        }

        requestCameraAndMicPermissions();

        webView = new WebView(this) {
            @Override
            protected void onWindowVisibilityChanged(int visibility) {
                if (ScreenCaptureService.isRunning) {
                    super.onWindowVisibilityChanged(View.VISIBLE);
                } else {
                    super.onWindowVisibilityChanged(visibility);
                }
            }
        };
        webView.setFitsSystemWindows(true);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        webView.clearCache(true);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        // Bind native bridge with explicit instance reference
        webView.addJavascriptInterface(new AndroidNativeBridge(this), "AndroidNative");

        // Handle direct file downloads inside WebView via Android DownloadManager
        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType,
                    long contentLength) {
                String fileName = URLUtil.guessFileName(url, contentDisposition, mimeType);
                enqueueSystemDownload(url, fileName, "RizeWorld Class Notes");
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (request != null && request.getUrl() != null) {
                    return handleAssetRequest(request.getUrl());
                }
                return super.shouldInterceptRequest(view, request);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(android.webkit.ConsoleMessage consoleMessage) {
                android.util.Log.d("WebConsole", consoleMessage.message() + " [" + consoleMessage.sourceId() + ":" + consoleMessage.lineNumber() + "]");
                return true;
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                mainHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                            request.grant(request.getResources());
                        }
                    }
                });
            }

            // Support <input type="file"> inside Android WebView so Trainer can pick
            // PDF/Doc/Image files from phone!
            @Override
            public boolean onShowFileChooser(
                    WebView webView,
                    ValueCallback<Uri[]> filePathCallback,
                    FileChooserParams fileChooserParams) {
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = filePathCallback;

                try {
                    String mime = "*/*";
                    if (fileChooserParams != null && fileChooserParams.getAcceptTypes() != null) {
                        for (String t : fileChooserParams.getAcceptTypes()) {
                            if (t != null && t.toLowerCase().contains("image")) {
                                mime = "image/*";
                                break;
                            }
                        }
                    }
                    Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType(mime);
                    startActivityForResult(Intent.createChooser(intent, "image/*".equals(mime) ? "Select Image" : "Select Class Notes File"), REQ_FILE_CHOOSER);
                    return true;
                } catch (Exception e) {
                    MainActivity.this.filePathCallback = null;
                    return false;
                }
            }
        });

        loadAppContent();
        setContentView(webView);
    }

    private void loadAppContent() {
        try {
            InputStream is = getAssets().open("www/index.html");
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] data = new byte[4096];
            int nRead;
            while ((nRead = is.read(data, 0, data.length)) != -1) {
                buffer.write(data, 0, nRead);
            }
            buffer.flush();
            String html = new String(buffer.toByteArray(), StandardCharsets.UTF_8);
            is.close();
            webView.loadDataWithBaseURL("https://appassets.androidplatform.net/", html, "text/html", "UTF-8", null);
        } catch (Exception e) {
            e.printStackTrace();
            Toast.makeText(this, "Local asset load error: " + e.getMessage(), Toast.LENGTH_LONG).show();
            webView.loadUrl("https://backend.rizeworldclasses.in");
        }
    }

    private WebResourceResponse handleAssetRequest(Uri uri) {
        if (uri == null)
            return null;
        String path = uri.getPath();
        if (path == null)
            return null;

        while (path.startsWith("/")) {
            path = path.substring(1);
        }

        if (path.isEmpty() || path.equals("index.html") || path.endsWith("/index.html")) {
            path = "www/index.html";
        } else if (path.startsWith("android_asset/")) {
            path = path.substring("android_asset/".length());
        } else if (!path.startsWith("www/")) {
            path = "www/" + path;
        }

        try {
            InputStream is = getAssets().open(path);
            String mime = "application/octet-stream";
            if (path.endsWith(".html"))
                mime = "text/html";
            else if (path.endsWith(".js") || path.endsWith(".mjs"))
                mime = "application/javascript";
            else if (path.endsWith(".css"))
                mime = "text/css";
            else if (path.endsWith(".png"))
                mime = "image/png";
            else if (path.endsWith(".jpg") || path.endsWith(".jpeg"))
                mime = "image/jpeg";
            else if (path.endsWith(".svg"))
                mime = "image/svg+xml";
            else if (path.endsWith(".json"))
                mime = "application/json";
            else if (path.endsWith(".woff2"))
                mime = "font/woff2";
            else if (path.endsWith(".woff"))
                mime = "font/woff";
            else if (path.endsWith(".ttf"))
                mime = "font/ttf";

            return new WebResourceResponse(mime, "UTF-8", is);
        } catch (Exception e) {
            return null;
        }
    }

    private void enqueueSystemDownload(final String url, final String fileName, final String title) {
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                try {
                    if (url == null || !url.startsWith("http")) {
                        Toast.makeText(MainActivity.this, "Saved note to device: " + fileName, Toast.LENGTH_LONG)
                                .show();
                        return;
                    }
                    String cleanName = (fileName != null && !fileName.isEmpty()) ? fileName
                            : "RizeWorld_Class_Notes.txt";
                    DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
                    request.setTitle(title != null && !title.isEmpty() ? title : cleanName);
                    request.setDescription("Downloading RizeWorld Institute Class Notes...");
                    request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, cleanName);

                    DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm != null) {
                        dm.enqueue(request);
                        Toast.makeText(
                                MainActivity.this,
                                "Downloading to Device Downloads/" + cleanName,
                                Toast.LENGTH_LONG).show();
                    }
                } catch (Exception e) {
                    try {
                        Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                        startActivity(browserIntent);
                    } catch (Exception ignored) {
                    }
                }
            }
        });
    }

    private void requestCameraAndMicPermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            List<String> needed = new ArrayList<String>();
            if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.CAMERA);
            }
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.RECORD_AUDIO);
            }
            if (!needed.isEmpty()) {
                requestPermissions(needed.toArray(new String[0]), REQ_PERMISSIONS);
            }
        }
    }

    public static class AndroidNativeBridge {
        private final MainActivity activity;

        public AndroidNativeBridge(MainActivity activity) {
            this.activity = activity;
        }

        @JavascriptInterface
        public void ensurePermissions() {
            if (activity == null || activity.mainHandler == null)
                return;
            activity.mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    activity.requestCameraAndMicPermissions();
                }
            });
        }

        @JavascriptInterface
        public void downloadFileToDevice(final String url, final String fileName, final String title) {
            if (activity != null) {
                activity.enqueueSystemDownload(url, fileName, title);
            }
        }

        @JavascriptInterface
        public boolean hasOverlayPermission() {
            if (activity != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                return Settings.canDrawOverlays(activity);
            }
            return true;
        }

        @JavascriptInterface
        public void requestOverlayPermission() {
            if (activity == null || activity.mainHandler == null)
                return;
            activity.mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                            && !Settings.canDrawOverlays(activity)) {
                        try {
                            Intent intent = new Intent(
                                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                    Uri.parse("package:" + activity.getPackageName()));
                            activity.startActivityForResult(intent, REQ_OVERLAY_PERMISSION);
                            Toast.makeText(
                                    activity,
                                    "Allow 'Display over other apps' so Floating Pen works over all apps!",
                                    Toast.LENGTH_LONG).show();
                        } catch (Exception ignored) {
                        }
                    } else {
                        Toast.makeText(
                                activity,
                                "Floating Pen Overlay Permission is Enabled!",
                                Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        @JavascriptInterface
        public void startSystemScreenShareWithUser(final String serverUrl, final String roomId,
                final boolean goHome, final String presenterId, final String presenterName,
                final String presenterRole) {
            startSystemScreenShareWithUser(serverUrl, roomId, goHome, presenterId, presenterName, presenterRole, "", "");
        }

        @JavascriptInterface
        public void startSystemScreenShareWithUser(final String serverUrl, final String roomId,
                final boolean goHome, final String presenterId, final String presenterName,
                final String presenterRole, final String accessToken, final String streamToken) {
            if (activity != null && activity.mainHandler != null) {
                activity.mainHandler.post(new Runnable() {
                    @Override
                    public void run() {
                        activity.pendingPresenterId = presenterId != null ? presenterId : "";
                        activity.pendingPresenterName = presenterName != null ? presenterName : "";
                        activity.pendingPresenterRole = presenterRole != null && !presenterRole.isEmpty() ? presenterRole : "trainer";
                        activity.pendingAccessToken = accessToken != null ? accessToken : "";
                        activity.pendingStreamToken = streamToken != null ? streamToken : "";
                    }
                });
            }
            startSystemScreenShareWithConfig(serverUrl, roomId, goHome);
        }

        @JavascriptInterface
        public void startSystemScreenShareWithConfig(final String serverUrl, final String roomId,
                final boolean goHome) {
            if (activity == null || activity.mainHandler == null)
                return;
            activity.mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    if (serverUrl != null && !serverUrl.isEmpty()) {
                        activity.pendingServerUrl = serverUrl;
                    }
                    if (roomId != null && !roomId.isEmpty()) {
                        activity.pendingRoomId = roomId;
                    }
                    activity.autoMinimizeOnStart = goHome;

                    // Prompt for Overlay Permission if not granted yet
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                            && !Settings.canDrawOverlays(activity)) {
                        try {
                            Intent overlayIntent = new Intent(
                                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                    Uri.parse("package:" + activity.getPackageName()));
                            activity.startActivityForResult(overlayIntent, REQ_OVERLAY_PERMISSION);
                            Toast.makeText(
                                    activity,
                                    "Step 1: Turn ON 'Allow display over other apps' for Floating Pen, then tap Back!",
                                    Toast.LENGTH_LONG).show();
                            return;
                        } catch (Exception ignored) {
                        }
                    }

                    if (ScreenCaptureService.isRunning) {
                        notifyJsScreenShareState(true);
                        if (goHome) {
                            activity.moveTaskToBack(true);
                        }
                        return;
                    }
                    if (activity.projectionManager != null) {
                        Intent captureIntent = activity.projectionManager.createScreenCaptureIntent();
                        activity.startActivityForResult(captureIntent, REQ_SCREEN_CAPTURE);
                    }
                }
            });
        }

        @JavascriptInterface
        public void startSystemScreenShare() {
            if (activity != null) {
                startSystemScreenShareWithConfig(activity.pendingServerUrl, activity.pendingRoomId, true);
            }
        }

        @JavascriptInterface
        public void minimizeToHomeScreen() {
            if (activity == null || activity.mainHandler == null)
                return;
            activity.mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    activity.moveTaskToBack(true);
                }
            });
        }

        @JavascriptInterface
        public void stopSystemScreenShare() {
            if (activity == null || activity.mainHandler == null)
                return;
            activity.mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    Intent stopIntent = new Intent(activity, ScreenCaptureService.class);
                    stopIntent.setAction(ScreenCaptureService.ACTION_STOP);
                    activity.startService(stopIntent);
                }
            });
        }

        @JavascriptInterface
        public boolean isSystemScreenSharing() {
            return ScreenCaptureService.isRunning;
        }

        @JavascriptInterface
        public void notifyTrainerScreenAlert(final String alertType, final String studentName, final String messageText) {
            if (activity == null || !ScreenCaptureService.isRunning) {
                return;
            }
            if (activity.mainHandler == null) return;
            activity.mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent alertIntent = new Intent(activity, ScreenCaptureService.class);
                        alertIntent.setAction(ScreenCaptureService.ACTION_SHOW_ALERT);
                        alertIntent.putExtra("alertType", alertType != null ? alertType : "qa");
                        alertIntent.putExtra("studentName", studentName != null ? studentName : "Student");
                        alertIntent.putExtra("messageText", messageText != null ? messageText : "");
                        activity.startService(alertIntent);
                    } catch (Exception ignored) {
                    }
                }
            });
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode == REQ_FILE_CHOOSER) {
            if (filePathCallback != null) {
                Uri[] results = null;
                if (resultCode == Activity.RESULT_OK && data != null) {
                    String dataString = data.getDataString();
                    if (dataString != null) {
                        results = new Uri[] { Uri.parse(dataString) };
                    }
                }
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
            return;
        }

        if (requestCode == REQ_OVERLAY_PERMISSION) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && Settings.canDrawOverlays(this)) {
                Toast.makeText(this, "Floating Pen Enabled! Starting Screen Share...", Toast.LENGTH_SHORT).show();
                if (projectionManager != null) {
                    Intent captureIntent = projectionManager.createScreenCaptureIntent();
                    startActivityForResult(captureIntent, REQ_SCREEN_CAPTURE);
                }
            }
            return;
        }

        if (requestCode == REQ_SCREEN_CAPTURE) {
            if (resultCode == Activity.RESULT_OK && data != null) {
                Intent serviceIntent = new Intent(this, ScreenCaptureService.class);
                serviceIntent.setAction(ScreenCaptureService.ACTION_START);
                serviceIntent.putExtra("resultCode", resultCode);
                serviceIntent.putExtra("resultData", data);
                serviceIntent.putExtra("serverUrl", pendingServerUrl);
                serviceIntent.putExtra("roomId", pendingRoomId);
                serviceIntent.putExtra("presenterId", pendingPresenterId);
                serviceIntent.putExtra("presenterName", pendingPresenterName);
                serviceIntent.putExtra("presenterRole", pendingPresenterRole);
                serviceIntent.putExtra("accessToken", pendingAccessToken);
                serviceIntent.putExtra("streamToken", pendingStreamToken);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    startForegroundService(serviceIntent);
                } else {
                    startService(serviceIntent);
                }

                if (autoMinimizeOnStart) {
                    mainHandler.postDelayed(new Runnable() {
                        @Override
                        public void run() {
                            moveTaskToBack(true);
                        }
                    }, 600);
                }
            } else {
                notifyJsScreenShareState(false);
            }
        }
    }

    public static void notifyJsScreenShareState(final boolean active) {
        final MainActivity inst = currentInstance;
        if (inst != null && inst.mainHandler != null) {
            inst.mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    if (inst.webView != null) {
                        inst.webView.evaluateJavascript(
                                "window.onNativeScreenShareState && window.onNativeScreenShareState(" + active + ")",
                                null);
                    }
                }
            });
        }
    }

    public static void notifyJsScreenFrame(final String base64Jpeg) {
        final MainActivity inst = currentInstance;
        if (inst != null && inst.mainHandler != null) {
            inst.mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    if (inst.webView != null) {
                        inst.webView.evaluateJavascript(
                                "window.onNativeScreenFrame && window.onNativeScreenFrame('" + base64Jpeg + "')",
                                null);
                    }
                }
            });
        }
    }

    public static void notifyJsMediaAudioActive(final boolean active) {
        final MainActivity inst = currentInstance;
        if (inst != null && inst.mainHandler != null) {
            inst.mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    if (inst.webView != null) {
                        inst.webView.evaluateJavascript(
                                "window.onNativeMediaAudioActive && window.onNativeMediaAudioActive(" + active + ")",
                                null);
                    }
                }
            });
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (ScreenCaptureService.isRunning) {
            notifyJsScreenShareState(true);
            if (ScreenCaptureService.latestBase64Frame != null) {
                notifyJsScreenFrame(ScreenCaptureService.latestBase64Frame);
            }
        }
    }

    @Override
    protected void onDestroy() {
        if (currentInstance == this) {
            currentInstance = null;
        }
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
