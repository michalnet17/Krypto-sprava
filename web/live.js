/* Živé ceny: Binance (jeden dotaz pro všechny mince, 10 s) a CoinGecko (mince a tokeny mimo Binance, 2 min).
   Ceny před 1 h / 24 h / 7 dny: Binance ticker?windowSize=… (1× za minutu), CoinGecko spolu s cenou.
   Když Binance dvakrát po sobě neodpoví, jdou i hlavní mince dočasně z CoinGecko (po 2 min).
   Ceny jsou jen v paměti – do stavu se neukládají, takže nemění historii, daně ani synchronizaci PC ↔ mobil. */
(function (root) {
  'use strict';
  const BIN_MS = 10000, CG_MS = 120000, REF_MS = 60000, REF_OLD = 900000, MAX_WAIT = 600000, BAD_MS = 6 * 3600000;
  const WINS = { h1: '1h', h24: '1d', d7: '7d' };
  const HOSTS = ['https://data-api.binance.vision', 'https://api.binance.com'];
  /* tokeny Cardana, které mají pár i na Binance – podle policy ID, ne podle tickeru (ticker si může dát kdokoli) */
  const BIN_TOKENS = { '0691b2fecca1ac4f53cb6dfb00b7013e561d1f34403b957cbb5af1fa.4e49474854': 'NIGHT' };

  /** o: { http, coins(): [{sym, cg, src}], tokens(): [{key, id}], cgKey(), paused(), onUpdate(), now() } */
  function create(o) {
    const now = o.now || (() => Date.now());
    const L = { px: {}, tok: {}, refs: { px: {}, tok: {} }, okAt: 0, failed: false, backup: false };   // backup = ceny teď jdou ze zálohy (CoinGecko)
    const bad = {};                       // symboly, které Binance nezná -> kdy zjištěno
    let binNext = 0, cgNext = 0, refNext = 0, binWait = BIN_MS, cgWait = CG_MS, refWait = REF_MS, binFail = 0, running = false, timer = null;

    const isBad = s => bad[s] && now() - bad[s] < BAD_MS;
    const down = () => binFail >= 2;   // Binance dvakrát po sobě neodpověděla
    function plan() {
      const bin = {}, cg = {};
      const add = (m, k, t) => (m[k] = m[k] || []).push(t);
      for (const c of o.coins()) {
        const b = c.src !== 'coingecko' && !isBad(c.sym);
        if (b) add(bin, c.sym, ['px', c.sym]);
        if (c.cg && (!b || down())) add(cg, c.cg, ['px', c.sym]);   // záloha: když Binance neodpovídá, i hlavní mince z CoinGecko
      }
      for (const t of o.tokens()) {
        const b = BIN_TOKENS[t.key];
        const viaBin = b && !isBad(b);
        if (viaBin) add(bin, b, ['tok', t.key]);
        if (t.id && (!viaBin || down())) add(cg, t.id, ['tok', t.key]);
      }
      return { bin, cg };
    }
    const put = (targets, usd, at) => { if (!(usd > 0) || !isFinite(usd)) return false; for (const [m, k] of targets) L[m][k] = { usd, at }; return true; };

    const putRef = (targets, w, usd, at) => { if (!(usd > 0) || !isFinite(usd)) return false; for (const [m, k] of targets) (L.refs[m][k] = L.refs[m][k] || {})[w] = { usd, at }; return true; };
    /** cena před 1 h / 24 h / 7 dny (w = h1 | h24 | d7); starší než 15 min už neplatí */
    L.ref = (m, k, w) => { const r = (L.refs[m][k] || {})[w]; return r && now() - r.at < REF_OLD ? r.usd : null; };

    async function binGet(q, path) {
      let r = null;
      for (const h of HOSTS) {
        r = await o.http('GET', `${h}/api/v3/${path || 'ticker/price'}?${q}`, null, {});
        if (r.ok && (r.status < 300 || r.status === 400 || r.status === 429 || r.status === 418)) break;
      }
      return r;
    }
    async function fetchBin(bin) {
      const syms = Object.keys(bin); if (!syms.length) return null;
      const r = await binGet('symbols=' + encodeURIComponent(JSON.stringify(syms.map(s => s + 'USDT'))));
      if (r.ok && r.status < 300) {
        const at = now(); let n = 0;
        for (const x of JSON.parse(r.body)) { const s = String(x.symbol).replace(/USDT$/, ''); if (bin[s] && put(bin[s], +x.price, at)) n++; }
        return n > 0;
      }
      if (!(r.ok && r.status === 400)) return false;
      // jeden neznámý pár shodí celý dotaz -> zjistit který a příště ho vynechat (cena pak jde z CoinGecko)
      let n = 0;
      for (const s of syms) {
        const q = await binGet('symbol=' + s + 'USDT');
        if (q.ok && q.status < 300) { if (put(bin[s], +JSON.parse(q.body).price, now())) n++; }
        else if (q.ok && q.status === 400) { bad[s] = now(); cgNext = 0; }
        else return n > 0;
      }
      return n > 0;
    }
    async function fetchRefs(bin) {
      const syms = Object.keys(bin); if (!syms.length) return null;
      const q = 'symbols=' + encodeURIComponent(JSON.stringify(syms.map(s => s + 'USDT')));
      let okN = 0;
      for (const [w, size] of Object.entries(WINS)) {
        const r = await binGet(`${q}&windowSize=${size}`, 'ticker');
        if (!r.ok || r.status >= 300) return false;
        const at = now();
        for (const x of JSON.parse(r.body)) { const s = String(x.symbol).replace(/USDT$/, ''); if (bin[s] && putRef(bin[s], w, +x.openPrice, at)) okN++; }
      }
      return okN > 0;
    }
    async function fetchCg(cg) {
      const ids = Object.keys(cg).slice(0, 100); if (!ids.length) return null;
      const key = o.cgKey();
      const r = await o.http('GET', `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&per_page=100&price_change_percentage=1h,24h,7d&ids=${ids.map(encodeURIComponent).join(',')}`, null, key ? { 'x-cg-demo-api-key': key } : {});
      if (!r.ok || r.status >= 300) return false;
      const at = now(); let n = 0;
      for (const c of JSON.parse(r.body || '[]')) {
        if (!cg[c.id] || !put(cg[c.id], +c.current_price, at)) continue;
        n++;
        for (const [w, f] of [['h1', '1h'], ['h24', '24h'], ['d7', '7d']]) { const p = c[`price_change_percentage_${f}_in_currency`]; if (p != null && p > -100) putRef(cg[c.id], w, c.current_price / (1 + p / 100), at); }
      }
      return n > 0;
    }
    const safe = async p => { try { return await p; } catch (e) { return false; } };

    async function tick(force) {
      if (running || (o.paused && o.paused())) return;
      running = true;
      try {
        const t = now(); let any = false, tried = false, main = null;   // main = zdroj, podle kterého se ukazuje „živě“ (Binance; bez něj CoinGecko)
        if (force || t >= binNext) {
          const r = await safe(fetchBin(plan().bin));
          if (r !== null) { tried = true; main = r; any = any || r; binWait = r ? BIN_MS : Math.min(MAX_WAIT, binWait * 2); if (r) { binFail = 0; L.backup = false; } else if (++binFail === 2) cgNext = 0; }
          binNext = t + binWait - 1000;   // od začátku dotazu, aby pomalá odpověď nepřeskočila další kolo
          if (r) { L.okAt = now(); L.failed = false; o.onUpdate(true); any = false; }   // cenu ukázat hned, nečekat na starší ceny a CoinGecko
        }
        if (t >= refNext) {
          const r = await safe(fetchRefs(plan().bin));
          if (r !== null) { any = any || r; refWait = r ? REF_MS : Math.min(MAX_WAIT, refWait * 2); }
          refNext = t + refWait - 1000;
        }
        if (t >= cgNext || cgNext === 0) {
          const P = plan(), r = await safe(fetchCg(P.cg));
          if (r !== null) { tried = true; if (!Object.keys(P.bin).length) main = r; else if (r && down()) { main = true; L.backup = true; } any = any || r; cgWait = r ? CG_MS : Math.min(MAX_WAIT, cgWait * 2); }
          cgNext = t + cgWait - 1000;
        }
        L.tried = true;
        if (main === false && L.backup && now() - L.okAt < 3 * CG_MS) main = null;   // Binance pořád nejde, ale záložní ceny jsou čerstvé
        if (main) { L.okAt = now(); L.failed = false; } else if (main === false) L.failed = true;
        if (tried) o.onUpdate(any);
      } finally { running = false; }
    }
    function start() {
      if (timer) return;
      timer = setInterval(() => tick(false), BIN_MS);
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden && now() - L.okAt > BIN_MS - 5000) tick(true); else o.onUpdate(false); });
      return tick(true);
    }
    /** nově vybraná mince: stáhnout cenu i starší ceny hned */
    L.refresh = () => { refNext = 0; cgNext = 0; return tick(true); };
    L.tick = tick; L.start = start; L.plan = plan;
    return L;
  }

  /** přepíše obsah prvku na místě: mění jen texty a atributy, které se liší (zůstane posun, rozbalené části i najetí myší);
      onNum(prvek, 1 | −1) se zavolá u textu, ve kterém číslo vzrostlo / kleslo */
  function patch(a, b, onNum) {
    for (const at of [...a.attributes]) if (!b.hasAttribute(at.name) && at.name !== 'open') a.removeAttribute(at.name);
    for (const at of [...b.attributes]) if (a.getAttribute(at.name) !== at.value && at.name !== 'open') a.setAttribute(at.name, at.value);
    patchKids(a, b, onNum);
  }
  const NUMRE = /([−-]?)(\d[\d\u00a0\u202f ]*(?:,\d+)?)/g, TIME = /\d{1,2}:\d{2}(:\d{2})?/g;
  const nums = t => [...t.replace(TIME, '').matchAll(NUMRE)].map(m => (m[1] ? -1 : 1) * parseFloat(m[2].replace(/[^\d,]/g, '').replace(',', '.')));
  /** kam se číslo pohnulo: 1 / −1 / 0 (stejné, jiný popisek, jen čas, nebo podíl v % – ten se hýbe i kvůli jiným mincím) */
  function moved(x, y) {
    const word = t => t.replace(TIME, '').replace(/[\d\u00a0\u202f ,+−-]/g, '');
    if (word(x) !== word(y) || /^\s*\d[\d,]*\s*%\s*$/.test(y)) return 0;
    const p = nums(x), q = nums(y);
    for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return q[i] > p[i] ? 1 : -1;
    return 0;
  }
  function patchKids(a, b, onNum) {
    const A = [...a.childNodes], B = [...b.childNodes];
    for (let i = 0; i < B.length; i++) {
      const x = A[i], y = B[i];
      if (!x) { a.appendChild(document.importNode(y, true)); continue; }
      if (x.nodeType === 3 && y.nodeType === 3) { if (x.nodeValue !== y.nodeValue) { const d = onNum ? moved(x.nodeValue, y.nodeValue) : 0; x.nodeValue = y.nodeValue; if (d) onNum(a, d); } continue; }
      if (x.nodeType === 1 && y.nodeType === 1) {
        if (x.nodeName === y.nodeName) { patch(x, y, onNum); continue; }
        // logo, které se nenačetlo, už je nahrazené písmenem – nezkoušet ho znovu při každé obnově
        if (y.nodeName === 'IMG' && x.nodeName === 'SPAN' && /\b(ic|tlogo)\b/.test(x.className)) continue;
      }
      a.replaceChild(document.importNode(y, true), x);
    }
    for (let i = B.length; i < A.length; i++) a.removeChild(A[i]);
  }

  const API = { create, patchKids, moved, BIN_TOKENS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.Live = API;
})(typeof window !== 'undefined' ? window : globalThis);
