package cz.adadane.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Hlídání při zavřené appce: upozornění na cenu, časový test a čísla pro widget.
 * Co hlídat, připraví appka (hlidac.json v soukromé složce). Ven jde jen dotaz na ceny mincí, nikdy adresy ani množství.
 */
public class Hlidac extends JobService {
    private static final int JOB = 71;
    private static final String CH_PRICE = "cena", CH_TEST = "test";
    static final String PREF = "hlidac";

    @Override
    public boolean onStartJob(final JobParameters p) {
        new Thread(() -> {
            try { check(getApplicationContext()); } finally { jobFinished(p, false); }
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) {
        return false;   // další kolo přijde samo
    }

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREF, MODE_PRIVATE);
    }

    /* ---------- co hlídat (hlidac.json) ---------- */
    private static File file(Context c) {
        return new File(c.getFilesDir(), "hlidac.json");
    }

    static JSONObject cfg(Context c) {
        try {
            File f = file(c);
            if (f.exists()) try (InputStream in = new FileInputStream(f)) { return new JSONObject(readAll(in)); }
        } catch (Exception ignored) { }
        return new JSONObject();
    }

    static synchronized void save(Context c, String json) throws Exception {
        new JSONObject(json);   // jen platný JSON
        File t = new File(c.getFilesDir(), "hlidac.json.tmp");
        try (FileOutputStream o = new FileOutputStream(t)) { o.write(json.getBytes(StandardCharsets.UTF_8)); }
        if (!t.renameTo(file(c))) throw new Exception("uložení selhalo");
    }

    private static int len(JSONObject g, String k) {
        JSONArray a = g.optJSONArray(k);
        return a == null ? 0 : a.length();
    }

    /** naplánuje pravidelnou kontrolu (asi po půlhodině), nebo ji zruší, když není co hlídat */
    static void plan(Context c) {
        JobScheduler js = c.getSystemService(JobScheduler.class);
        if (js == null) return;
        JSONObject g = cfg(c);
        if (len(g, "alerts") == 0 && len(g, "test") == 0 && Widget.count(c) == 0) {
            js.cancel(JOB);
            return;
        }
        if (js.getPendingJob(JOB) != null) return;
        try {
            js.schedule(new JobInfo.Builder(JOB, new ComponentName(c, Hlidac.class))
                    .setPeriodic(30 * 60000L, 10 * 60000L)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPersisted(true)
                    .build());
        } catch (Exception e) {   // hlídání nesmí shodit appku ani widget; chybu ukáže Nastavení
            prefs(c).edit().putString("err", "hlídání nejde naplánovat: " + e.getMessage()).apply();
        }
    }

    /* ---------- jedna kontrola ---------- */
    static synchronized void check(Context c) {
        SharedPreferences sp = prefs(c);
        String err = "";
        try {
            JSONObject g = cfg(c);
            JSONArray coins = g.optJSONArray("coins");
            if (coins != null && (len(g, "alerts") > 0 || Widget.count(c) > 0)) {
                JSONObject px = prices(coins);
                if (px.length() > 0) {
                    sp.edit().putString("px", px.toString()).putLong("at", System.currentTimeMillis()).apply();
                    priceAlerts(c, g, px);
                } else err = "ceny se nepodařilo načíst";
            }
            tests(c, g);
        } catch (Exception e) {
            err = String.valueOf(e);
        }
        sp.edit().putString("err", err).putLong("run", System.currentTimeMillis()).apply();
        Widget.refresh(c);
    }

    /** aktuální ceny a ceny před 24 h v USD: Binance, co tam není (nebo neodpoví), z CoinGecko */
    private static JSONObject prices(JSONArray coins) throws Exception {
        JSONObject out = new JSONObject();
        Map<String, String> pair = new HashMap<>(), cg = new HashMap<>();
        for (int i = 0; i < coins.length(); i++) {
            JSONObject x = coins.getJSONObject(i);
            if (x.optString("pair").matches("[A-Z0-9]{5,20}")) pair.put(x.optString("pair"), x.optString("sym"));
        }
        if (!pair.isEmpty()) {
            String q = URLEncoder.encode("[\"" + String.join("\",\"", pair.keySet()) + "\"]", "UTF-8");
            for (String h : new String[]{"https://data-api.binance.vision", "https://api.binance.com"}) {
                String r = get(h + "/api/v3/ticker/24hr?type=MINI&symbols=" + q);
                if (r == null || !r.startsWith("[")) continue;
                JSONArray a = new JSONArray(r);
                for (int i = 0; i < a.length(); i++) {
                    JSONObject x = a.getJSONObject(i);
                    double last = x.optDouble("lastPrice"), open = x.optDouble("openPrice");
                    String s = pair.get(x.optString("symbol"));
                    if (s != null && last > 0) out.put(s, new JSONObject().put("usd", last).put("open", open > 0 ? open : last));
                }
                break;
            }
        }
        for (int i = 0; i < coins.length(); i++) {
            JSONObject x = coins.getJSONObject(i);
            String id = x.optString("cg");
            if (!out.has(x.optString("sym")) && id.matches("[a-z0-9._-]{1,80}")) cg.put(id, x.optString("sym"));
        }
        if (!cg.isEmpty()) {
            String r = get("https://api.coingecko.com/api/v3/simple/price?vs_currencies=usd&include_24hr_change=true&ids=" + URLEncoder.encode(String.join(",", cg.keySet()), "UTF-8"));
            if (r != null && r.startsWith("{")) {
                JSONObject a = new JSONObject(r);
                for (Map.Entry<String, String> e : cg.entrySet()) {
                    JSONObject x = a.optJSONObject(e.getKey());
                    double last = x == null ? 0 : x.optDouble("usd"), ch = x == null ? 0 : x.optDouble("usd_24h_change", 0);
                    if (last > 0) out.put(e.getValue(), new JSONObject().put("usd", last).put("open", ch > -100 ? last / (1 + ch / 100) : last));
                }
            }
        }
        return out;
    }

    /** upozornění na cenu: každé cinkne jednou, pak čeká, až ho v appce znovu zapneš */
    private static void priceAlerts(Context c, JSONObject g, JSONObject px) throws Exception {
        JSONArray a = g.optJSONArray("alerts");
        if (a == null || !allowed(c)) return;
        SharedPreferences sp = prefs(c);
        JSONObject fired = obj(sp.getString("fired", null));
        for (int i = 0; i < a.length(); i++) {
            JSONObject x = a.getJSONObject(i), p = px.optJSONObject(x.optString("sym"));
            String id = x.optString("id");
            double lim = x.optDouble("usd"), now = p == null ? 0 : p.optDouble("usd");
            if (id.isEmpty() || fired.has(id) || !(lim > 0) || !(now > 0)) continue;
            if (x.optBoolean("up") ? now < lim : now > lim) continue;
            say(c, CH_PRICE, id, x.optString("title"), "Teď " + price(g, now, true) + ".", null);
            fired.put(id, System.currentTimeMillis());
        }
        // staré záznamy (přes 90 dní) uklidit
        long old = System.currentTimeMillis() - 90L * 86400000L;
        for (Iterator<String> it = fired.keys(); it.hasNext(); ) if (fired.optLong(it.next()) < old) it.remove();
        sp.edit().putString("fired", fired.toString()).apply();
    }

    /** další mince přešly přes 3 roky: ozve se ten den, ale ne v noci */
    private static void tests(Context c, JSONObject g) throws Exception {
        JSONArray a = g.optJSONArray("test");
        int h = LocalTime.now().getHour();
        if (a == null || a.length() == 0 || h < 8 || h > 21 || !allowed(c)) return;
        SharedPreferences sp = prefs(c);
        Set<String> done = new HashSet<>(sp.getStringSet("done", new HashSet<>())), keep = new HashSet<>();
        String today = LocalDate.now().toString();
        for (int i = 0; i < a.length(); i++) {
            JSONObject x = a.getJSONObject(i);
            String id = x.optString("id"), day = x.optString("day");
            if (day.length() != 10 || day.compareTo(today) > 0) continue;
            if (!done.contains(id)) say(c, CH_TEST, id, x.optString("title"), x.optString("text"), "Další mince jsou přes 3 roky.");
            keep.add(id);
        }
        sp.edit().putStringSet("done", keep).apply();
    }

    static boolean allowed(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        return nm != null && nm.areNotificationsEnabled();
    }

    /** pub = co smí být vidět na zamčené obrazovce, když text prozrazuje množství */
    private static void say(Context c, String ch, String id, String title, String text, String pub) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CH_PRICE, "Cena mince", NotificationManager.IMPORTANCE_HIGH));
        nm.createNotificationChannel(new NotificationChannel(CH_TEST, "Časový test 3 roky", NotificationManager.IMPORTANCE_DEFAULT));
        Notification.Builder b = new Notification.Builder(c, ch).setSmallIcon(R.drawable.ic_stat).setColor(0xFF3B82F6)
                .setContentTitle(title).setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text))
                .setContentIntent(open(c)).setAutoCancel(true).setShowWhen(true);
        if (pub != null) b.setVisibility(Notification.VISIBILITY_PRIVATE)
                .setPublicVersion(new Notification.Builder(c, ch).setSmallIcon(R.drawable.ic_stat).setColor(0xFF3B82F6).setContentTitle("Krypto správa").setContentText(pub).build());
        else b.setVisibility(Notification.VISIBILITY_PUBLIC);
        nm.notify(ch + ":" + id, 1, b.build());
    }

    static PendingIntent open(Context c) {
        Intent it = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, 0, it, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /* ---------- čísla ve zvolené měně ---------- */
    static String num(double v, int dec) {
        NumberFormat f = NumberFormat.getNumberInstance(new Locale("cs", "CZ"));
        f.setMinimumFractionDigits(dec);
        f.setMaximumFractionDigits(dec);
        return f.format(v);
    }

    static String unit(JSONObject g, String n) {
        String u = g.optString("unit", "$");
        return "$".equals(u) ? "$" + n : n + "\u00a0" + u;
    }

    static String price(JSONObject g, double usd, boolean withUnit) {
        double v = usd * g.optDouble("mul", 1);
        String n = num(v, v >= 1000 ? 0 : v >= 1 ? 2 : v >= 0.01 ? 4 : 6);
        return withUnit ? unit(g, n) : n;
    }

    static JSONObject obj(String s) {
        try { return s == null || s.isEmpty() ? new JSONObject() : new JSONObject(s); } catch (Exception e) { return new JSONObject(); }
    }

    private static String get(String url) {
        HttpURLConnection h = null;
        try {
            h = (HttpURLConnection) new URL(url).openConnection();
            h.setConnectTimeout(6000);
            h.setReadTimeout(8000);
            h.setRequestProperty("User-Agent", "krypto-sprava-android");
            h.setRequestProperty("Accept", "application/json");
            if (h.getResponseCode() != 200) return null;
            try (InputStream in = h.getInputStream()) { return readAll(in); }
        } catch (Exception e) {
            return null;
        } finally {
            if (h != null) h.disconnect();
        }
    }

    private static String readAll(InputStream in) throws Exception {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
        return new String(bo.toByteArray(), StandardCharsets.UTF_8);
    }
}
