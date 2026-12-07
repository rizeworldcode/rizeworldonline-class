package com.rizeworld.liveclass;

import android.Manifest;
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
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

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
    private String pendingServerUrl = "http://192.168.31.23:5001";
    private String pendingRoomId = "SES-LIVE-101";
    private boolean autoMinimizeOnStart = true;

    @Override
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
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        webView.addJavascriptInterface(new AndroidNativeBridge(), "AndroidNative");

        // Handle direct file downloads inside WebView via Android DownloadManager
        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {
                String fileName = URLUtil.guessFileName(url, contentDisposition, mimeType);
                enqueueSystemDownload(url, fileName, "RizeWorld Class Notes");
            }
        });

        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient() {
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

            // Support <input type="file"> inside Android WebView so Trainer can pick PDF/Doc/Image files from phone!
            @Override
            public boolean onShowFileChooser(
                WebView webView,
                ValueCallback<Uri[]> filePathCallback,
                FileChooserParams fileChooserParams
            ) {
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = filePathCallback;

                try {
                    Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    startActivityForResult(Intent.createChooser(intent, "Select Class Notes File"), REQ_FILE_CHOOSER);
                    return true;
                } catch (Exception e) {
                    MainActivity.this.filePathCallback = null;
                    return false;
                }
            }
        });

        webView.loadUrl("file:///android_asset/www/index.html");
        setContentView(webView);
    }

    private void enqueueSystemDownload(final String url, final String fileName, final String title) {
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                try {
                    if (url == null || !url.startsWith("http")) {
                        Toast.makeText(MainActivity.this, "Saved note to device: " + fileName, Toast.LENGTH_LONG).show();
                        return;
                    }
                    String cleanName = (fileName != null && !fileName.isEmpty()) ? fileName : "RizeWorld_Class_Notes.txt";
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
                            "⬇ Downloading to Device Downloads/" + cleanName,
                            Toast.LENGTH_LONG
                        ).show();
                    }
                } catch (Exception e) {
                    try {
                        Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                        startActivity(browserIntent);
                    } catch (Exception ignored) {}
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

    public class AndroidNativeBridge {
        @JavascriptInterface
        public void ensurePermissions() {
            mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    requestCameraAndMicPermissions();
                }
            });
        }

        @JavascriptInterface
        public void downloadFileToDevice(final String url, final String fileName, final String title) {
            enqueueSystemDownload(url, fileName, title);
        }

        @JavascriptInterface
        public boolean hasOverlayPermission() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                return Settings.canDrawOverlays(MainActivity.this);
            }
            return true;
        }

        @JavascriptInterface
        public void requestOverlayPermission() {
            mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(MainActivity.this)) {
                        try {
                            Intent intent = new Intent(
                                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                Uri.parse("package:" + getPackageName())
                            );
                            startActivityForResult(intent, REQ_OVERLAY_PERMISSION);
                            Toast.makeText(
                                MainActivity.this,
                                "Allow 'Display over other apps' so Floating Pen works over all apps!",
                                Toast.LENGTH_LONG
                            ).show();
                        } catch (Exception ignored) {}
                    } else {
                        Toast.makeText(
                            MainActivity.this,
                            "✓ Floating Pen Overlay Permission is Enabled!",
                            Toast.LENGTH_SHORT
                        ).show();
                    }
                }
            });
        }

        @JavascriptInterface
        public void startSystemScreenShareWithConfig(final String serverUrl, final String roomId, final boolean goHome) {
            mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    if (serverUrl != null && !serverUrl.isEmpty()) {
                        pendingServerUrl = serverUrl;
                    }
                    if (roomId != null && !roomId.isEmpty()) {
                        pendingRoomId = roomId;
                    }
                    autoMinimizeOnStart = goHome;

                    // Prompt for Overlay Permission if not granted yet so Floating Pen can appear over other apps
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(MainActivity.this)) {
                        try {
                            Intent overlayIntent = new Intent(
                                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                Uri.parse("package:" + getPackageName())
                            );
                            startActivityForResult(overlayIntent, REQ_OVERLAY_PERMISSION);
                            Toast.makeText(
                                MainActivity.this,
                                "Step 1: Turn ON 'Allow display over other apps' for Floating Pen, then tap Back!",
                                Toast.LENGTH_LONG
                            ).show();
                            return;
                        } catch (Exception ignored) {}
                    }

                    if (ScreenCaptureService.isRunning) {
                        notifyJsScreenShareState(true);
                        if (goHome) {
                            moveTaskToBack(true);
                        }
                        return;
                    }
                    if (projectionManager != null) {
                        Intent captureIntent = projectionManager.createScreenCaptureIntent();
                        startActivityForResult(captureIntent, REQ_SCREEN_CAPTURE);
                    }
                }
            });
        }

        @JavascriptInterface
        public void startSystemScreenShare() {
            startSystemScreenShareWithConfig(pendingServerUrl, pendingRoomId, true);
        }

        @JavascriptInterface
        public void minimizeToHomeScreen() {
            mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    moveTaskToBack(true);
                }
            });
        }

        @JavascriptInterface
        public void stopSystemScreenShare() {
            mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    Intent stopIntent = new Intent(MainActivity.this, ScreenCaptureService.class);
                    stopIntent.setAction(ScreenCaptureService.ACTION_STOP);
                    startService(stopIntent);
                }
            });
        }

        @JavascriptInterface
        public boolean isSystemScreenSharing() {
            return ScreenCaptureService.isRunning;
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
                        results = new Uri[]{Uri.parse(dataString)};
                    }
                }
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
            return;
        }

        if (requestCode == REQ_OVERLAY_PERMISSION) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && Settings.canDrawOverlays(this)) {
                Toast.makeText(this, "✓ Floating Pen Enabled! Starting Screen Share...", Toast.LENGTH_SHORT).show();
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
                            null
                        );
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
                            null
                        );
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
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
