/* Rozhraní na platformu: PC (lokální server.py) nebo Android (nativní most). */
const Platform = (() => {
  const isAndroid = typeof window.AndroidBridge !== 'undefined';
  let seq = 0; const cbs = {};
  function b64utf8(b) { const bin = atob(b || ''); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new TextDecoder('utf-8').decode(u); }
  window.__nativeCb = (id, ok, status, b64) => { const f = cbs[id]; delete cbs[id]; if (f) f({ ok: !!ok, status: +status, body: b64utf8(b64) }); };

  /* Android appce na pozadí může vypnout internet: dotaz, který kvůli tomu selže, počká na návrat do popředí a zopakuje se */
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => { hiddenAt = Date.now(); });
  const visible = () => new Promise(res => {
    if (!document.hidden) return res();
    const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); res(); } };
    document.addEventListener('visibilitychange', f);
  });
  async function androidHttp(method, url, body, headers) {
    for (let a = 0; ; a++) {
      const t0 = Date.now();
      const r = await new Promise(res => { const id = String(++seq); cbs[id] = res; window.AndroidBridge.http(id, method, url, body == null ? '' : body, JSON.stringify(headers || {})); });
      const cut = document.hidden || hiddenAt >= t0 || (a > 0 && Date.now() - hiddenAt < 15000);   // na pozadí, nebo těsně po návratu (síť naskakuje)
      if (r.ok || r.status !== 0 || a >= 6 || !cut || !/^https:/.test(url)) return r;
      await visible();
      await new Promise(res => setTimeout(res, 700 * (a + 1)));
    }
  }
  async function http(method, url, body, headers) {
    if (isAndroid) return androidHttp(method, url, body, headers);
    const r = await fetch('/api/http', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ method, url, body, headers }) });
    return r.json();
  }
  async function loadState() {
    if (isAndroid) { const s = window.AndroidBridge.loadState(); return s ? JSON.parse(s) : null; }
    const r = await fetch('/api/state'); if (!r.ok) throw new Error('server neodpovídá'); return r.json();
  }
  async function saveState(st) {
    const s = JSON.stringify(st);
    if (isAndroid) { window.AndroidBridge.saveState(s); return; }
    await fetch('/api/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: s });
  }
  async function saveFile(name, mime, content) {
    if (isAndroid) return window.AndroidBridge.saveFile(name, mime, content);
    const r = await fetch('/api/save?name=' + encodeURIComponent(name), { method: 'POST', body: content });
    const j = await r.json();
    return j.path;
  }
  async function ping() {
    if (isAndroid) return { version: null };
    try { const r = await fetch('/api/ping'); return await r.json(); } catch (e) { return null; }
  }
  /** PDF zpráva: PC = nové okno s tiskem („Uložit jako PDF“), Android = systémový tisk */
  function printHtml(html, title) {
    if (isAndroid) {
      if (typeof window.AndroidBridge.printHtml === 'function') { window.AndroidBridge.printHtml(html, title || 'zprava'); return true; }
      window.AndroidBridge.saveFile((title || 'zprava') + '.html', 'text/html', html); return true; // starší APK: aspoň uložit
    }
    const w = window.open('', '_blank'); if (!w) return false;
    w.document.open(); w.document.write(html); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) { /* uživatel vytiskne tlačítkem */ } }, 500);
    return true;
  }
  /** aktualizace přímo v appce: Android = stáhnout APK a nabídnout instalaci, PC = server stáhne zip a restartuje se */
  const canSelfUpdate = async () => isAndroid ? typeof window.AndroidBridge.updateApk === 'function' : !!((await ping()) || {}).selfUpdate;
  function updateApk(url, sha256) {
    return new Promise(res => { const id = String(++seq); cbs[id] = r => { let j = {}; try { j = JSON.parse(r.body || '{}'); } catch (e) { /* prázdné */ } res({ ok: r.ok, step: j.step || 'error', msg: j.msg || '' }); }; window.AndroidBridge.updateApk(id, url, sha256 || ''); });
  }
  /** automatické zálohy na PC (složka data/zalohy); v mobilu nejsou */
  async function backups() { if (isAndroid) return null; try { const r = await fetch('/api/backups'); return r.ok ? await r.json() : null; } catch (e) { return null; } }
  async function backupGet(name) { const r = await fetch('/api/backups/' + encodeURIComponent(name)); if (!r.ok) throw new Error('zálohu nejde načíst'); return r.json(); }
  async function backupNow() { const r = await fetch('/api/backups/now', { method: 'POST' }); if (!r.ok || !(await r.json()).ok) throw new Error('nepodařilo se uložit současný stav'); }
  /** telefon: hlídání na pozadí, widget a zámek appky (starší APK to neumí → null) */
  const A = window.AndroidBridge, phone = isAndroid && typeof A.phoneInfo === 'function' ? {
    info() { try { return JSON.parse(A.phoneInfo() || '{}'); } catch (e) { return {}; } },
    watch(o) { A.setWatch(JSON.stringify(o)); }, askNotify() { A.askNotify(); }, setLock(on) { A.setLock(!!on); }, pinWidget() { A.pinWidget(); }
  } : null;
  async function updatePc() { const r = await fetch('/api/update', { method: 'POST' }); return r.json(); }
  return { isAndroid, name: isAndroid ? 'Android' : 'PC', http, loadState, saveState, saveFile, ping, printHtml, canSelfUpdate, updateApk, updatePc, phone, backups, backupGet, backupNow };
})();
