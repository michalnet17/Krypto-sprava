/* Živá ukázka na webu: skutečná appka (stejné soubory jako web/), jen místo serveru na PC má tenhle soubor.
   Portfolio je vymyšlené (ukazka.json), nic se neukládá. Ven jde jen dotaz na veřejné ceny (Binance, CoinGecko). */
(() => {
  const real = window.fetch.bind(window), PRICES = /^https:\/\/(data-api\.binance\.vision|api\.binance\.com|api\.coingecko\.com)\//;
  const J = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
  const say = t => { const e = document.getElementById('status'); if (e) { e.textContent = t; e.className = 'status'; } };
  /** ukázka je uložená k jednomu dni: denní ceny od té doby doplní z Binance, kurz ČNB protáhne posledním známým */
  async function doplnit(P) {
    const D = 864e5, day = t => new Date(t).toISOString().slice(0, 10), last = m => Object.keys(m).sort().pop(), vcera = day(Date.now() - D);
    await Promise.allSettled(Object.entries({ ADA: P.ada_usd, ...P.coins }).map(async ([sym, m]) => {
      const od = last(m); if (!od || od >= vcera) return;
      const r = await real(`https://data-api.binance.vision/api/v3/klines?symbol=${sym}USDT&interval=1d&limit=1000&startTime=${Date.parse(od) + D}`, { signal: AbortSignal.timeout(3000) });
      for (const k of await r.json()) { const d = day(k[0]); if (d <= vcera && +k[4] > 0) m[d] = +k[4]; }
    }));
    for (const m of Object.values(P.cnb)) { const od = last(m); if (od) for (let t = Date.parse(od) + D; t <= Date.now(); t += D) m[day(t)] = m[od]; }
  }
  window.fetch = async (url, o) => {
    const u = String(url), post = o && o.method === 'POST';
    if (!u.startsWith('/api/')) return real(url, o);
    if (u === '/api/state') {
      if (post) return J({ ok: true });
      const s = await (await real('ukazka.json')).json(), now = Date.now(); s.lastSync = s.chain.info.at = s.chain.watch.at = now; for (const c of Object.values(s.coinData)) c.lastSync = now;
      await doplnit(s.prices); return J(s);
    }
    if (u === '/api/ping') return J({ ok: true, version: window.AdaCore.VERSION, selfUpdate: false });
    if (u === '/api/http') {
      const q = JSON.parse(o.body); if (!PRICES.test(q.url)) return J({ ok: false, status: 0, body: 'V ukázce se tahle data nestahují.' });
      try { const r = await real(q.url, { method: 'GET' }); return J({ ok: true, status: r.status, body: await r.text() }); } catch (e) { return J({ ok: false, status: 0, body: String(e.message || e) }); }
    }
    if (u.startsWith('/api/save')) {   // export: soubor si stáhne prohlížeč
      const name = decodeURIComponent((u.match(/name=([^&]+)/) || [])[1] || 'ukazka.csv'), a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([o.body])); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return J({ ok: true, path: name });
    }
    return J({ ok: false }, 404);
  };
  document.addEventListener('click', ev => {
    const t = ev.target.closest && ev.target.closest('#btnSync, #pairOn, #resetChain, #updNow, #btnSaveSync'); if (!t) return;
    ev.stopImmediatePropagation(); ev.preventDefault();
    say(t.id === 'pairOn' ? 'Párování s mobilem jde jen v nainstalované appce.' : 'V ukázce se data nestahují: portfolio je vymyšlené, ceny jsou skutečné.');
  }, true);

  /** přejít na minci a záložku, např. go('ADA', 'dane') */
  const wait = ms => new Promise(r => setTimeout(r, ms)), ready = async () => { for (let i = 0; i < 80 && !document.querySelector('#view > *'); i++) await wait(100); };
  async function go(sym, tab) {
    await ready();
    const side = document.querySelector(`[data-side="${sym}:${tab}"]`), wide = matchMedia('(min-width:1000px)').matches;
    if (wide && side) side.click();
    else {
      const s = document.getElementById('coinSel'); if (wide) { const b = document.querySelector(`[data-side="${sym}:prehled"]`); if (b) b.click(); } else if (s && s.value !== sym) { s.value = sym; s.dispatchEvent(new Event('change', { bubbles: true })); }
      if (tab !== 'prehled') { await wait(350); const b = document.querySelector(`#tabs [data-tab="${tab}"]`); if (b) b.click(); }
    }
    await wait(250);
  }
  async function route(txt) {
    const m = /^#?([A-Z]{2,6})-([a-z]+)(?:-([a-z]+))?$/.exec(txt || ''); if (!m) return;
    await go(m[1], m[2]);
    const e = m[3] && document.getElementById({ graf: 'vh', kalkulacka: 'simCard' }[m[3]] || ''), box = e && (e.closest('.card') || e);
    if (!box) return window.scrollTo(0, 0);
    if (m[3] === 'kalkulacka') { const q = box.querySelector('[data-sim="qty"]'); if (q && !q.value) { q.value = '0,16'; q.dispatchEvent(new Event('input', { bubbles: true })); } }
    let top = 0; for (const x of document.querySelectorAll('header, #tabs')) { const r = x.getBoundingClientRect(); if (r.height && getComputedStyle(x).position === 'sticky') top = Math.max(top, r.height + (parseFloat(getComputedStyle(x).top) || 0)); }
    window.scrollTo(0, box.getBoundingClientRect().top + window.scrollY - top - 12);
  }
  addEventListener('message', ev => { if (ev.data && typeof ev.data.ks === 'string') route(ev.data.ks); });
  addEventListener('hashchange', () => route(location.hash));
  addEventListener('load', () => {
    route(location.hash);
    if (window.parent !== window) return;
    const b = document.createElement('div'); b.className = 'ukz';
    b.innerHTML = '<span><b>Živá ukázka.</b> <i>Portfolio je vymyšlené, nic se neukládá.</i></span><span><a href="../index.html">Zpět<i> na web</i></a><a class="p" href="../index.html#stahnout">Stáhnout<i> appku</i></a></span>';
    document.body.appendChild(b);
  });
  const css = document.createElement('style');
  css.textContent = '*{scrollbar-width:thin;scrollbar-color:#33405F transparent}.ukz{position:fixed;left:0;right:0;bottom:0;z-index:60;display:flex;justify-content:space-between;align-items:center;gap:6px 18px;flex-wrap:wrap;padding:8px 16px;background:#F5A524;color:#1A1405;font-size:14px}.ukz span{display:flex;gap:8px 14px;align-items:center;flex-wrap:wrap}.ukz a{color:#1A1405;font-weight:600;padding:5px 0}.ukz i{font-style:normal}.ukz a.p{background:#1A1405;color:#fff;border-radius:8px;padding:5px 12px;text-decoration:none}body:has(.ukz){padding-bottom:64px}@media(max-width:600px){.ukz{flex-wrap:nowrap}.ukz i{display:none}.ukz span{flex-wrap:nowrap}}';
  document.head.appendChild(css);
})();
