package cz.adadane.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Widget na plochu: hodnota portfolia, změna za 24 h a ceny až tří mincí. Čísla dodá appka, ceny obnovuje Hlidac. */
public class Widget extends AppWidgetProvider {
    private static final String REFRESH = "cz.adadane.app.WIDGET_REFRESH";
    private static final int[] ROW = {R.id.w_c1, R.id.w_c2, R.id.w_c3}, SYM = {R.id.w_s1, R.id.w_s2, R.id.w_s3}, PRICE = {R.id.w_p1, R.id.w_p2, R.id.w_p3}, CH = {R.id.w_h1, R.id.w_h2, R.id.w_h3};

    private static int[] ids(Context c) {
        try { return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, Widget.class)); } catch (Exception e) { return new int[0]; }
    }

    static int count(Context c) {
        return ids(c).length;
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (REFRESH.equals(i.getAction())) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
            v.setTextViewText(R.id.w_time, "načítám…");
            AppWidgetManager.getInstance(c).partiallyUpdateAppWidget(ids(c), v);
            load(c);
        } else super.onReceive(c, i);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        refresh(c);
        Hlidac.plan(c);
        if (System.currentTimeMillis() - Hlidac.prefs(c).getLong("run", 0) > 10 * 60000L) load(c);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) {
        refresh(c);
    }

    @Override
    public void onDisabled(Context c) {
        Hlidac.plan(c);
    }

    private void load(final Context c) {
        final PendingResult r = goAsync();
        new Thread(() -> {
            try { Hlidac.check(c.getApplicationContext()); } finally { r.finish(); }
        }).start();
    }

    private static String pct(double p) {
        return (p > 0.005 ? "+" : p < -0.005 ? "−" : "") + Hlidac.num(Math.abs(p), Math.abs(p) >= 100 ? 0 : 1) + "\u00a0%";
    }

    static void refresh(Context c) {
        int[] ids = ids(c);
        if (ids.length == 0) return;
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        JSONObject g = Hlidac.cfg(c), px = Hlidac.obj(Hlidac.prefs(c).getString("px", null));
        long bgAt = Hlidac.prefs(c).getLong("at", 0), appAt = g.optLong("at", 0);
        boolean light = g.optBoolean("light"), hide = g.optBoolean("hide") || !g.optBoolean("total", true);
        int fg = light ? 0xFF141A26 : 0xFFE6EBF5, mut = light ? 0xFF3F495C : 0xFFA9B4CC, up = light ? 0xFF15803D : 0xFF22C55E, down = light ? 0xFFDC2626 : 0xFFEF4444;

        // cena mince: novější z appky a z kontroly na pozadí
        double total = g.optDouble("fixed", 0), now = 0, was = 0;
        JSONObject cur = new JSONObject();
        JSONArray coins = g.optJSONArray("coins");
        boolean any = coins != null && coins.length() > 0;
        for (int i = 0; any && i < coins.length(); i++) {
            JSONObject x = coins.optJSONObject(i), p = px.optJSONObject(x.optString("sym"));
            boolean bg = p != null && bgAt > appAt;
            double usd = bg ? p.optDouble("usd", 0) : x.optDouble("usd", 0), open = bg ? p.optDouble("open", 0) : x.optDouble("open", 0), q = x.optDouble("qty", 0);
            total += q * usd;
            if (open > 0 && usd > 0) { now += q * usd; was += q * open; }
            try { cur.put(x.optString("sym"), new JSONObject().put("usd", usd).put("open", open)); } catch (Exception ignored) { }
        }
        for (int id : ids) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
            v.setInt(R.id.w_root, "setBackgroundResource", light ? R.drawable.w_bg_light : R.drawable.w_bg);
            v.setTextColor(R.id.w_name, mut);
            v.setTextColor(R.id.w_time, mut);
            v.setTextColor(R.id.w_total, fg);
            v.setTextViewText(R.id.w_time, any ? new SimpleDateFormat("H:mm", Locale.ROOT).format(new Date(Math.max(bgAt, appAt))) + " ⟳" : "");
            v.setTextViewText(R.id.w_total, !any ? "Otevři appku" : hide ? "••••••" : Hlidac.unit(g, Hlidac.num(total * g.optDouble("mul", 1), 0)));
            double p = was > 0 ? (now - was) / was * 100 : 0;
            v.setTextViewText(R.id.w_chg, was > 0 ? pct(p) + " za 24 h" : any ? "" : "čísla se načtou samy");
            v.setTextColor(R.id.w_chg, was > 0 ? (p > 0.005 ? up : p < -0.005 ? down : mut) : mut);
            JSONArray show = g.optJSONArray("show");
            Bundle o = m.getAppWidgetOptions(id);
            int h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 120), w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250);
            int n = show == null ? 0 : Math.min(w >= 240 ? 3 : 2, show.length());   // na úzkém widgetu se tři ceny vedle sebe nevejdou
            v.setViewVisibility(R.id.w_rows, n > 0 && h >= 100 ? View.VISIBLE : View.GONE);
            for (int k = 0; k < 3; k++) {
                JSONObject x = k < n ? cur.optJSONObject(show.optString(k)) : null;
                double usd = x == null ? 0 : x.optDouble("usd", 0), open = x == null ? 0 : x.optDouble("open", 0), q = open > 0 ? (usd - open) / open * 100 : 0;
                v.setViewVisibility(ROW[k], usd > 0 ? View.VISIBLE : k < n ? View.INVISIBLE : View.GONE);
                if (!(usd > 0)) continue;
                v.setTextViewText(SYM[k], show.optString(k));
                v.setTextColor(SYM[k], mut);
                v.setTextViewText(PRICE[k], Hlidac.price(g, usd, w >= 300));
                v.setTextColor(PRICE[k], fg);
                v.setTextViewText(CH[k], open > 0 ? pct(q) : "");
                v.setTextColor(CH[k], q > 0.005 ? up : q < -0.005 ? down : mut);
            }
            v.setOnClickPendingIntent(R.id.w_root, Hlidac.open(c));
            v.setOnClickPendingIntent(R.id.w_time, PendingIntent.getBroadcast(c, 1, new Intent(c, Widget.class).setAction(REFRESH), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            m.updateAppWidget(id, v);
        }
    }
}
