package cz.adadane.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.ContentValues;
import android.Manifest;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.drawable.GradientDrawable;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.SystemClock;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private static final int REQ_FILE = 11;
    private static final int REQ_CAM = 12;
    private static final int REQ_NOTIF = 13;
    private static final int REQ_AUTH = 14;
    /** zámek se znovu zapne po minutě mimo appku */
    private static final long LOCK_AFTER = 60000;
    /** aktualizace: APK jen z vydání tohoto repa na GitHubu */
    private static final String UPDATE_PREFIX = "https://github.com/michalnet17/krypto-sprava/releases/download/";
    private static final String ACTION_INSTALL = "cz.adadane.app.INSTALL_STATUS";
    private PermissionRequest camReq; // čeká na povolení kamery (skenování QR z PC)
    private static final Set<String> ALLOWED = new HashSet<>(Arrays.asList(
            "api.koios.rest", "data-api.binance.vision", "api.binance.com", "www.cnb.cz", "api.coingecko.com", "mempool.space", "eth.blockscout.com", "api.mainnet.solana.com", "api.mainnet-beta.solana.com", "blockstream.info", "api.github.com", "raw.githubusercontent.com", "lite-api.jup.ag"));

    private WebView web;
    private FrameLayout root;
    private WebView printView; // drží se, dokud tisk neskončí
    private ValueCallback<Uri[]> fileCb;
    private SharedPreferences prefs; // jen pro tenhle telefon (nesynchronizuje se s PC)
    private View lockView;
    private boolean locked, autoAsk, asking;
    private long leftAt, notifAt;
    private Runnable authOk, authNo;
    private final ExecutorService pool = Executors.newFixedThreadPool(3);
    private final ExecutorService livePool = Executors.newSingleThreadExecutor(); // živé ceny – nečekají ve frontě za stahováním adres

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences("telefon", MODE_PRIVATE);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0b0f19"));
        // jen zkušební sestavení (debug): umožní testu v emulátoru číst obsah appky
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);

        // Android 15: obsah jde pod systémové lišty -> odsadit
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
            } else {
                v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        // vzhled jako běžná appka: bez přiblížení prsty a bez zvětšení písma ze systému (rozbíjelo rozložení)
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        web.setBackgroundColor(Color.parseColor("#0f1420"));
        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest req) {
                boolean video = false;
                for (String r : req.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) video = true;
                if (!video) { req.deny(); return; }
                runOnUiThread(() -> {
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        req.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                    } else {
                        if (camReq != null) camReq.deny();
                        camReq = req;
                        requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAM);
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent it = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                it.addCategory(Intent.CATEGORY_OPENABLE);
                it.setType("*/*");
                it.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(it, REQ_FILE);
                } catch (Exception e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }
        });
        web.loadUrl("file:///android_asset/web/index.html");
        recents();
        if (prefs.getBoolean("lock", false)) lockNow();
        handleInstall(getIntent());
    }

    /* ---------- zámek appky (otisk, obličej nebo PIN telefonu) ---------- */
    @Override
    protected void onStart() {
        super.onStart();
        if (!locked && leftAt > 0 && prefs.getBoolean("lock", false) && SystemClock.elapsedRealtime() - leftAt > LOCK_AFTER) lockNow();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (locked && autoAsk && !asking) { autoAsk = false; unlock(); }
    }

    @Override
    protected void onStop() {
        super.onStop();
        leftAt = SystemClock.elapsedRealtime();
        if (locked && !asking) autoAsk = true;   // po návratu se zase zeptat samo
    }

    /** se zapnutým zámkem se v přehledu posledních appek neukáže náhled (Android 13+) */
    private void recents() {
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(!prefs.getBoolean("lock", false));
    }

    private void lockNow() {
        locked = true;
        autoAsk = true;
        boolean light = prefs.getBoolean("light", false);
        float d = getResources().getDisplayMetrics().density;
        if (lockView != null) root.removeView(lockView);
        LinearLayout b = new LinearLayout(this);
        b.setOrientation(LinearLayout.VERTICAL);
        b.setGravity(Gravity.CENTER);
        b.setClickable(true);   // dotyky nepustit do appky pod zámkem
        b.setFocusable(true);
        b.setBackgroundColor(Color.parseColor(light ? "#f3f5f9" : "#0f1420"));
        ImageView ic = new ImageView(this);
        ic.setImageResource(R.mipmap.ic_launcher);
        b.addView(ic, new LinearLayout.LayoutParams((int) (72 * d), (int) (72 * d)));
        TextView t = new TextView(this);
        t.setText("Krypto správa je zamčená");
        t.setTextSize(17);
        t.setTextColor(Color.parseColor(light ? "#141a26" : "#e6ebf5"));
        t.setPadding(0, (int) (16 * d), 0, (int) (20 * d));
        b.addView(t, new LinearLayout.LayoutParams(-2, -2));
        Button u = new Button(this);
        u.setText("Odemknout");
        u.setAllCaps(false);
        u.setTextSize(16);
        u.setTextColor(Color.WHITE);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#2563eb"));
        bg.setCornerRadius(12 * d);
        u.setBackground(bg);
        u.setPadding((int) (28 * d), 0, (int) (28 * d), 0);
        u.setOnClickListener(v -> { if (!asking) unlock(); });
        b.addView(u, new LinearLayout.LayoutParams(-2, (int) (48 * d)));
        lockView = b;
        root.addView(b, new FrameLayout.LayoutParams(-1, -1));
        web.clearFocus();
        web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
    }

    private void unlock() {
        auth("Odemknout Krypto správu", () -> {
            locked = false;
            if (lockView != null) root.removeView(lockView);
            lockView = null;
            web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
        }, () -> { });
    }

    /** ověření přes systém: appka se otisk ani PIN nedozví, jen výsledek */
    @SuppressWarnings("deprecation")
    private void auth(String title, Runnable ok, Runnable no) {
        KeyguardManager km = getSystemService(KeyguardManager.class);
        if (km == null || !km.isDeviceSecure()) {   // telefon už nemá zámek obrazovky → není čím ověřit
            prefs.edit().putBoolean("lock", false).apply();
            recents();
            ok.run();
            phoneEvent("Telefon nemá nastavený zámek obrazovky, zámek appky je proto vypnutý.");
            return;
        }
        asking = true;
        authOk = ok;
        authNo = no;
        if (Build.VERSION.SDK_INT >= 29) {
            BiometricPrompt.Builder b = new BiometricPrompt.Builder(this).setTitle(title);
            if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
            else b.setDeviceCredentialAllowed(true);
            b.build().authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { authDone(true); }

                @Override
                public void onAuthenticationError(int code, CharSequence msg) { authDone(false); }
            });
        } else {
            Intent it = km.createConfirmDeviceCredentialIntent(title, null);
            if (it == null) authDone(true);
            else startActivityForResult(it, REQ_AUTH);
        }
    }

    private void authDone(boolean yes) {
        asking = false;
        Runnable r = yes ? authOk : authNo;
        authOk = authNo = null;
        if (r != null) r.run();
    }

    /** změna v telefonu (povolení, zámek, widget) → Nastavení v appce se překreslí */
    private void phoneEvent(String msg) {
        String js = "window.__phone&&window.__phone(" + JSONObject.quote(msg == null ? "" : msg) + ")";
        web.post(() -> web.evaluateJavascript(js, null));
    }

    private boolean canPin() {
        AppWidgetManager m = getSystemService(AppWidgetManager.class);
        return m != null && m.isRequestPinAppWidgetSupported();
    }

    private void openNotifSettings() {
        try { startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())); } catch (Exception ignored) { }
    }

    @Override
    protected void onNewIntent(Intent it) {
        super.onNewIntent(it);
        handleInstall(it);
    }

    /** výsledek instalace aktualizace (PackageInstaller): potvrzení uživatelem / chyba */
    @SuppressWarnings("deprecation")
    private void handleInstall(Intent it) {
        if (it == null || !ACTION_INSTALL.equals(it.getAction())) return;
        int st = it.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent c = it.getParcelableExtra(Intent.EXTRA_INTENT);
            if (c != null) {
                try { startActivity(c); } catch (Exception e) { updEvent("error", String.valueOf(e)); }
            }
        } else if (st == PackageInstaller.STATUS_SUCCESS) {
            updEvent("done", "");
        } else {
            updEvent(st == PackageInstaller.STATUS_FAILURE_ABORTED ? "aborted" : "error", String.valueOf(it.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)));
        }
    }

    private void updEvent(String kind, String msg) {
        if (web == null) return;
        String js = "window.__updEvent&&window.__updEvent(" + JSONObject.quote(kind) + "," + JSONObject.quote(msg == null ? "" : msg) + ")";
        web.post(() -> web.evaluateJavascript(js, null));
    }

    private static String hex(byte[] b) {
        StringBuilder sb = new StringBuilder();
        for (byte x : b) sb.append(String.format(Locale.ROOT, "%02x", x));
        return sb.toString();
    }

    private static int sigFlags() {
        return Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }

    /** SHA-256 otisky podpisových certifikátů balíčku */
    @SuppressWarnings("deprecation")
    private static Set<String> certs(PackageInfo pi) throws Exception {
        Set<String> out = new HashSet<>();
        Signature[] sigs = null;
        if (Build.VERSION.SDK_INT >= 28 && pi.signingInfo != null) {
            sigs = pi.signingInfo.hasMultipleSigners() ? pi.signingInfo.getApkContentsSigners() : pi.signingInfo.getSigningCertificateHistory();
        }
        if (sigs == null) sigs = pi.signatures;
        if (sigs != null) for (Signature g : sigs) out.add(hex(MessageDigest.getInstance("SHA-256").digest(g.toByteArray())));
        return out;
    }

    @SuppressWarnings("deprecation")
    private static long vcode(PackageInfo pi) {
        return Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
    }

    private void cbJson(String id, boolean ok, String step, String msg) {
        try {
            JSONObject o = new JSONObject();
            o.put("step", step);
            o.put("msg", msg == null ? "" : msg);
            callback(id, ok, ok ? 200 : 0, o.toString());
        } catch (Exception e) {
            callback(id, false, 0, "{}");
        }
    }

    /** stáhne APK, ověří SHA-256, balíček, verzi a podpis a předá ho systémové instalaci */
    private void doUpdateApk(String id, String url, String sha256) {
        HttpURLConnection c = null;
        File f = null;
        try {
            if (url == null || !url.toLowerCase(Locale.ROOT).startsWith(UPDATE_PREFIX) || !url.toLowerCase(Locale.ROOT).endsWith(".apk")) {
                cbJson(id, false, "error", "neplatná adresa ke stažení");
                return;
            }
            String want = sha256 == null ? "" : sha256.toLowerCase(Locale.ROOT).replace("sha256:", "");
            if (!want.matches("[0-9a-f]{64}")) {
                cbJson(id, false, "error", "chybí otisk SHA-256 z GitHubu");
                return;
            }
            if (!getPackageManager().canRequestPackageInstalls()) {
                runOnUiThread(() -> {
                    try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); }
                    catch (Exception ignored) { }
                });
                cbJson(id, false, "perm", "");
                return;
            }
            File dir = new File(getCacheDir(), "update");
            dir.mkdirs();
            f = new File(dir, "update.apk");
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setInstanceFollowRedirects(true);
            c.setConnectTimeout(20000);
            c.setReadTimeout(60000);
            c.setRequestProperty("User-Agent", "krypto-sprava-android");
            c.setRequestProperty("Accept", "application/octet-stream");
            int code = c.getResponseCode();
            if (code != 200) {
                cbJson(id, false, "error", "stažení selhalo (HTTP " + code + ")");
                return;
            }
            long len = c.getContentLengthLong(), got = 0;
            int lastPct = -1;
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (InputStream in = c.getInputStream(); FileOutputStream fo = new FileOutputStream(f)) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) {
                    fo.write(buf, 0, n);
                    md.update(buf, 0, n);
                    got += n;
                    if (got > 200L * 1024 * 1024) throw new Exception("soubor je příliš velký");
                    int pct = len > 0 ? (int) (got * 100 / len) : -1;
                    if (pct >= 0 && pct / 10 != lastPct / 10) {
                        lastPct = pct;
                        final String js = "window.__updProgress&&window.__updProgress(" + pct + ")";
                        web.post(() -> web.evaluateJavascript(js, null));
                    }
                }
            }
            if (!hex(md.digest()).equals(want)) {
                f.delete();
                cbJson(id, false, "error", "otisk SHA-256 staženého souboru nesedí – nic se neinstaluje");
                return;
            }
            PackageManager pm = getPackageManager();
            PackageInfo arc = pm.getPackageArchiveInfo(f.getPath(), sigFlags());
            PackageInfo me = pm.getPackageInfo(getPackageName(), sigFlags());
            if (arc == null || !getPackageName().equals(arc.packageName)) {
                f.delete();
                cbJson(id, false, "error", "stažený soubor není Krypto správa");
                return;
            }
            if (vcode(arc) <= vcode(me)) {
                f.delete();
                cbJson(id, false, "error", "stažená verze není novější než nainstalovaná");
                return;
            }
            Set<String> a = certs(arc), b = certs(me);
            if (!a.isEmpty() && !a.equals(b)) {
                f.delete();
                cbJson(id, false, "error", "podpis staženého APK nesedí s nainstalovanou appkou – neinstaluji");
                return;
            }
            PackageInstaller pi = pm.getPackageInstaller();
            PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            sp.setAppPackageName(getPackageName());
            int sid = pi.createSession(sp);
            try (PackageInstaller.Session s = pi.openSession(sid)) {
                try (InputStream in = new FileInputStream(f); OutputStream out = s.openWrite("base.apk", 0, f.length())) {
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    s.fsync(out);
                }
                Intent cb = new Intent(this, MainActivity.class).setAction(ACTION_INSTALL);
                int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                s.commit(PendingIntent.getActivity(this, sid, cb, fl).getIntentSender());
            }
            cbJson(id, true, "install", "");
        } catch (Exception e) {
            cbJson(id, false, "error", String.valueOf(e));
        } finally {
            if (c != null) c.disconnect();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_AUTH) {
            authDone(resultCode == RESULT_OK);
            return;
        }
        if (requestCode == REQ_FILE && fileCb != null) {
            Uri[] res = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    res = new Uri[n];
                    for (int i = 0; i < n; i++) res[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    res = new Uri[]{data.getData()};
                }
            }
            fileCb.onReceiveValue(res);
            fileCb = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        if (requestCode == REQ_NOTIF) {
            boolean ok = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            // odmítnuto bez dotazu = Android už se podruhé ptát nesmí → otevřít nastavení telefonu
            if (!ok && SystemClock.elapsedRealtime() - notifAt < 400) openNotifSettings();
            phoneEvent("");
            return;
        }
        if (requestCode == REQ_CAM && camReq != null) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED)
                camReq.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else camReq.deny();
            camReq = null;
            return;
        }
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
    }

    /** synchronizace s PC: jen http na soukromou IPv4 adresu domácí sítě a jen cesty /sync/ */
    private static boolean isLanSync(URL u) {
        if (!"http".equals(u.getProtocol()) || u.getPath() == null || !u.getPath().startsWith("/sync/")) return false;
        String[] p = u.getHost().split("\\.");
        if (p.length != 4) return false;
        int[] a = new int[4];
        try { for (int i = 0; i < 4; i++) { a[i] = Integer.parseInt(p[i]); if (a[i] < 0 || a[i] > 255) return false; } }
        catch (NumberFormatException e) { return false; }
        return a[0] == 10 || (a[0] == 172 && a[1] >= 16 && a[1] <= 31) || (a[0] == 192 && a[1] == 168);
    }

    @Override
    public void onBackPressed() {
        if (locked) moveTaskToBack(true);
        else if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    private void callback(String id, boolean ok, int status, String body) {
        String b64 = Base64.encodeToString((body == null ? "" : body).getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP);
        String js = "window.__nativeCb(" + JSONObject.quote(id) + "," + ok + "," + status + ",'" + b64 + "')";
        web.post(() -> web.evaluateJavascript(js, null));
    }

    private static byte[] readAll(InputStream in) throws Exception {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
        in.close();
        return bo.toByteArray();
    }

    private File stateFile() {
        return new File(getFilesDir(), "state.json");
    }

    class Bridge {
        /** světlý / tmavý režim: barva pozadí a systémové lišty */
        @JavascriptInterface
        public void setTheme(final String t) {
            runOnUiThread(() -> {
                boolean light = "light".equals(t);
                prefs.edit().putBoolean("light", light).apply();
                int c = Color.parseColor(light ? "#ffffff" : "#0b0f19");
                root.setBackgroundColor(c);
                web.setBackgroundColor(Color.parseColor(light ? "#f3f5f9" : "#0f1420"));
                getWindow().setStatusBarColor(c);
                getWindow().setNavigationBarColor(c);
                View d = getWindow().getDecorView();
                int f = d.getSystemUiVisibility();
                f = light ? (f | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR)
                          : (f & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR & ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
                d.setSystemUiVisibility(f);
            });
        }

        @JavascriptInterface
        public void http(final String id, final String method, final String url, final String body, final String headersJson) {
            (url != null && url.contains("/api/v3/ticker") ? livePool : pool).submit(() -> {
                HttpURLConnection c = null;
                try {
                    URL u = new URL(url);
                    boolean lan = isLanSync(u);
                    if (!lan && (!"https".equals(u.getProtocol()) || !ALLOWED.contains(u.getHost()))) {
                        callback(id, false, 403, "host neni povolen: " + u.getHost());
                        return;
                    }
                    c = (HttpURLConnection) u.openConnection();
                    c.setConnectTimeout(lan ? 2500 : 20000);
                    c.setReadTimeout(lan ? 30000 : 60000);
                    c.setRequestMethod(method);
                    c.setRequestProperty("User-Agent", "ada-dane-android/0.1");
                    c.setRequestProperty("Accept", "application/json, text/plain, */*");
                    if (headersJson != null && !headersJson.isEmpty()) {
                        JSONObject h = new JSONObject(headersJson);
                        Iterator<String> it = h.keys();
                        while (it.hasNext()) {
                            String k = it.next();
                            c.setRequestProperty(k, h.getString(k));
                        }
                    }
                    if (body != null && !body.isEmpty() && !"GET".equals(method)) {
                        c.setDoOutput(true);
                        OutputStream os = c.getOutputStream();
                        os.write(body.getBytes(StandardCharsets.UTF_8));
                        os.close();
                    }
                    int code = c.getResponseCode();
                    InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                    byte[] raw = in == null ? new byte[0] : readAll(in);
                    String ctype = String.valueOf(c.getContentType()).toLowerCase();
                    Charset cs = StandardCharsets.UTF_8;
                    if (u.getHost().endsWith("cnb.cz") && !ctype.contains("utf")) cs = Charset.forName("windows-1250");
                    callback(id, code < 400, code, new String(raw, cs));
                } catch (Exception e) {
                    callback(id, false, 0, String.valueOf(e));
                } finally {
                    if (c != null) c.disconnect();
                }
            });
        }

        @JavascriptInterface
        public String loadState() {
            try {
                File f = stateFile();
                if (!f.exists()) return "";
                return new String(readAll(new FileInputStream(f)), StandardCharsets.UTF_8);
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void saveState(String json) {
            try {
                File f = stateFile();
                File tmp = new File(getFilesDir(), "state.json.tmp");
                FileOutputStream fo = new FileOutputStream(tmp);
                fo.write(json.getBytes(StandardCharsets.UTF_8));
                fo.close();
                if (f.exists()) {
                    File bak = new File(getFilesDir(), "state.json.bak");
                    if (bak.exists()) bak.delete();
                    f.renameTo(bak);
                }
                tmp.renameTo(f);
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public String saveFile(String name, String mime, String content) {
            byte[] data = content.getBytes(StandardCharsets.UTF_8);
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.DISPLAY_NAME, name);
                    v.put(MediaStore.Downloads.MIME_TYPE, mime);
                    v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Krypto-sprava");
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    OutputStream os = getContentResolver().openOutputStream(uri);
                    os.write(data);
                    os.close();
                    return "Stažené soubory/Krypto-sprava/" + name;
                } else {
                    File dir = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "Krypto-sprava");
                    dir.mkdirs();
                    File f = new File(dir, name);
                    FileOutputStream fo = new FileOutputStream(f);
                    fo.write(data);
                    fo.close();
                    return f.getAbsolutePath();
                }
            } catch (Exception e) {
                return "CHYBA: " + e.getMessage();
            }
        }

        /** co hlídat na pozadí a co ukázat ve widgetu (připraví web/app.js) */
        @JavascriptInterface
        public void setWatch(final String json) {
            pool.submit(() -> {
                try {
                    Hlidac.save(MainActivity.this, json);
                    Hlidac.plan(MainActivity.this);
                    Widget.refresh(MainActivity.this);
                } catch (Exception ignored) { }
            });
        }

        /** stav telefonu pro Nastavení: povolená upozornění, která už cinkla, zámek a widget */
        @JavascriptInterface
        public String phoneInfo() {
            try {
                KeyguardManager km = getSystemService(KeyguardManager.class);
                SharedPreferences h = Hlidac.prefs(MainActivity.this);
                return new JSONObject().put("notif", Hlidac.allowed(MainActivity.this)).put("fired", Hlidac.obj(h.getString("fired", null)))
                        .put("run", h.getLong("run", 0)).put("err", h.getString("err", ""))
                        .put("lock", prefs.getBoolean("lock", false)).put("secure", km != null && km.isDeviceSecure())
                        .put("widget", Widget.count(MainActivity.this)).put("canPin", canPin()).toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public void askNotify() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    notifAt = SystemClock.elapsedRealtime();
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF);
                } else openNotifSettings();
            });
        }

        @JavascriptInterface
        public void setLock(final boolean on) {
            runOnUiThread(() -> auth(on ? "Zapnout zámek appky" : "Vypnout zámek appky", () -> {
                KeyguardManager km = getSystemService(KeyguardManager.class);
                prefs.edit().putBoolean("lock", on && km != null && km.isDeviceSecure()).apply();
                recents();
                phoneEvent("");
            }, () -> phoneEvent("")));
        }

        @JavascriptInterface
        public void pinWidget() {
            runOnUiThread(() -> {
                if (canPin()) getSystemService(AppWidgetManager.class).requestPinAppWidget(new ComponentName(MainActivity.this, Widget.class), null, null);
            });
        }

        /** aktualizace appky z GitHub vydání (ověření SHA-256 a podpisu, instalaci potvrdí uživatel) */
        @JavascriptInterface
        public void updateApk(final String id, final String url, final String sha256) {
            pool.submit(() -> doUpdateApk(id, url, sha256));
        }

        /** PDF zpráva: vykreslí HTML do skrytého WebView a otevře systémový tisk (volba „Uložit jako PDF“). */
        @JavascriptInterface
        public void printHtml(final String html, final String title) {
            runOnUiThread(() -> {
                final WebView pv = new WebView(MainActivity.this);
                printView = pv;
                pv.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                        PrintDocumentAdapter ad = view.createPrintDocumentAdapter(title);
                        pm.print(title, ad, new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
                    }
                });
                pv.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
            });
        }
    }
}
