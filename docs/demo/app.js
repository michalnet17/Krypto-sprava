/* Krypto správa – UI */
(() => {
  const C = window.AdaCore;
  const $ = s => document.querySelector(s);
  /* mince: ADA má plnou podporu (Koios), BTC/ETH/SOL blockchain podle adres, ostatní jen z exportů burz */
  const COINS = {
    ADA: { cg: 'cardano', name: 'Cardano', sy: '₳', dp: 2, minAmt: 1, gapTol: 1, chain: 'ada', ex: { tx: 'https://cardanoscan.io/transaction/', addr: 'https://cardanoscan.io/address/' } },
    BTC: { cg: 'bitcoin', name: 'Bitcoin', sy: 'BTC', dp: 8, minAmt: 0.00001, gapTol: 0.00002, chain: 'btc', ex: { tx: 'https://mempool.space/tx/', addr: 'https://mempool.space/address/' } },
    ETH: { cg: 'ethereum', name: 'Ethereum', sy: 'ETH', dp: 6, minAmt: 0.0001, gapTol: 0.0005, chain: 'eth', ex: { tx: 'https://etherscan.io/tx/', addr: 'https://etherscan.io/address/' } },
    SOL: { cg: 'solana', name: 'Solana', sy: 'SOL', dp: 4, minAmt: 0.001, gapTol: 0.005, chain: 'sol', ex: { tx: 'https://solscan.io/tx/', addr: 'https://solscan.io/account/' } },
    XRP: { cg: 'ripple', name: 'XRP', sy: 'XRP', dp: 2, minAmt: 0.1, gapTol: 0.5 }, BNB: { cg: 'binancecoin', name: 'BNB', sy: 'BNB', dp: 4, minAmt: 0.001, gapTol: 0.005 },
    DOGE: { cg: 'dogecoin', name: 'Dogecoin', sy: 'DOGE', dp: 2, minAmt: 1, gapTol: 2 }, TRX: { cg: 'tron', name: 'TRON', sy: 'TRX', dp: 2, minAmt: 1, gapTol: 2 },
    LINK: { cg: 'chainlink', name: 'Chainlink', sy: 'LINK', dp: 4, minAmt: 0.01, gapTol: 0.05 }, XLM: { cg: 'stellar', name: 'Stellar', sy: 'XLM', dp: 2, minAmt: 1, gapTol: 2 },
    LTC: { cg: 'litecoin', name: 'Litecoin', sy: 'LTC', dp: 4, minAmt: 0.001, gapTol: 0.005 }
  };
  const BUILTIN = new Set(Object.keys(COINS));
  /** vlastní mince z Nastavení (state.settings.customCoins) -> COINS */
  function applyCustomCoins() {
    const list = (state && state.settings && state.settings.customCoins) || [];
    for (const k of Object.keys(COINS)) if (!BUILTIN.has(k) && !list.some(c => c.sym === k)) delete COINS[k];
    for (const c of list) if (c && c.sym && !BUILTIN.has(c.sym)) { const dp = c.dp != null ? c.dp : 4; COINS[c.sym] = { name: c.name || c.sym, sy: c.sym, dp, minAmt: Math.pow(10, -dp) * 10, gapTol: Math.pow(10, -dp) * 50, custom: true, cg: c.cg, img: /^https:\/\/(coin-images|assets)\.coingecko\.com\//.test(c.img || '') ? c.img : '' }; }
  }
  const ICON = { ADA: '₳', BTC: '₿', ETH: 'Ξ', SOL: '◎', XRP: '✕', BNB: '◆', DOGE: 'Ð', TRX: '◈', LINK: '⬡', XLM: '✦', LTC: 'Ł' };
  let SYM = 'ADA', SY = '₳', DP = 2;
  const isADA = () => SYM === 'ADA';
  const COIN = () => COINS[SYM] || { sy: SYM, dp: 4, minAmt: 0, gapTol: 0.001 };
  /** data jiné mince než ADA (ADA má data v kořeni stavu kvůli zpětné kompatibilitě) */
  const CD = (sym = SYM) => { state.coinData = state.coinData || {}; return state.coinData[sym] = state.coinData[sym] || { settings: { sources: [] }, overrides: {}, chain: null, lastSync: null }; };
  const OVR = () => isADA() ? state.overrides : CD().overrides;
  const N = (x, d) => C.fmtN(x, d == null ? DP : d);
  const K = x => x == null ? '–' : C.fmtN(x, 0) + ' Kč';
  const U = x => x == null ? '–' : '$' + C.fmtN(x, 2);
  const E = x => x == null ? '–' : C.fmtN(x, 2) + ' €';
  const CURS = ['CZK', 'EUR', 'USD'], CURL = { CZK: 'Kč', EUR: '€', USD: '$' };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CUR = () => (state && state.settings.currency) || 'CZK';
  /** částka v USD -> zobrazení ve zvolené měně */
  const RATES = () => { const s = (R && R.summary) || (ALL && ALL.R.ADA && ALL.R.ADA.summary) || {}; return { usd: s.usdCzk, eur: s.eurCzk }; };
  const MU = usd => {
    if (usd == null || !isFinite(usd)) return '–'; if (CUR() === 'USD') return U(usd);
    const r = RATES(); if (!r.usd) return '–';
    return CUR() === 'EUR' ? (r.eur ? E(usd * r.usd / r.eur) : '–') : K(usd * r.usd);
  };
  /** množství ADA -> hodnota ve zvolené měně */
  /** jednotková cena (může být i zlomek haléře/centu) */
  const pDec = v => v >= 100 ? 2 : v >= 1 ? 3 : v >= 0.01 ? 4 : 6;   // desetinná místa podle velikosti ceny
  const PUS = usd => usd == null || !isFinite(usd) ? '–' : '$' + C.fmtN(usd, pDec(usd));
  const PU = usd => {
    if (usd == null || !isFinite(usd)) return '–';
    const cur = CUR(), r = RATES();
    const v = cur === 'USD' ? usd : !r.usd ? null : cur === 'EUR' ? (r.eur ? usd * r.usd / r.eur : null) : usd * r.usd; if (v == null) return '–';
    const d = pDec(v);
    return cur === 'USD' ? '$' + C.fmtN(v, d) : C.fmtN(v, d) + (cur === 'EUR' ? ' €' : ' Kč');
  };
  const MA = ada => (R && R.summary.priceUsd != null) ? MU(ada * R.summary.priceUsd) : '–';
  const D = ms => C.dayKey(ms).split('-').reverse().join('.');
  const DK = dk => dk ? dk.split('-').reverse().join('.') : '–';

  const KIND = { incoming: 'příchozí (původ neznámý)', buy: 'nákup', sell: 'prodej', fee: 'poplatek', income: 'příjem', reward: 'staking', refund: 'vratka', transfer: 'převod', gift: 'ztráta/dar', gone: 'odešlo (nevrátilo se)' };
  const FLOW = { withdraw: 'výběr z burzy', deposit: 'vklad na burzu', chain_in: 'příchozí', chain_out: 'odchozí' };

  let state = null, R = null, tab = 'prehled', busy = false, PR = null, phoneSyncQueued = false;
  const ui = { year: 'all', onlyTodo: false, q: '', sim: {} };

  function defState() {
    return { v: 1, settings: { stakeAddresses: [], koiosToken: '', stakingTaxedOnReceipt: true, includeExemptInLimit: true, limitCzk: 100000, otherCryptoIncome: {} }, imports: [], overrides: {}, chain: null, prices: null, lastSync: null, coin: 'ADA', coinData: {} };
  }
  async function save() { try { await Platform.saveState(state); if (PR) PR.onSaved().catch(e => log('Synchronizace: ' + e.message)); } catch (e) { status('Uložení selhalo: ' + e.message, true); } }
  const logBuf = []; let lastError = null;
  const HOST_FOR = [['koios.rest', 'data ADA'], ['mempool.space', 'data BTC'], ['blockstream.info', 'data BTC'], ['blockscout.com', 'data ETH'], ['solana.com', 'data SOL'], ['cnb.cz', 'kurz koruny'], ['binance.vision', 'ceny'], ['binance.com', 'ceny'], ['coingecko.com', 'ceny']];
  let hiddenAt = 0;   // kdy byla appka naposledy na pozadí
  document.addEventListener('visibilitychange', () => {
    hiddenAt = Date.now();
    if (busy && Platform.isAndroid) log(document.hidden ? 'Appka je na pozadí – když telefon vypne internet, aktualizace počká' : 'Appka je zpět – aktualizace pokračuje');
  });
  /** technickou chybu sítě přeloží do češtiny (mobil bez internetu, zablokované DNS) */
  function netHint(t) {
    if (/UnknownHost|Unable to resolve host|ERR_NAME_NOT_RESOLVED|No address associated/i.test(t)) {
      const h = (/resolve host "?([\w.-]+\w)/i.exec(t) || [])[1] || '', what = (HOST_FOR.find(x => h.endsWith(x[0])) || [])[1];
      if (Platform.isAndroid && (document.hidden || Date.now() - hiddenAt < 60000)) return 'Aktualizace se nedokončila – appka byla na pozadí a telefon jí nejspíš vypnul internet. Nech ji otevřenou a spusť aktualizaci znovu.';
      if (LV && LV.okAt && !LV.failed && Date.now() - LV.okAt < 60000) return `Internet jede, ale nenašel se server ${h || 's daty'}${what ? ` (${what})` : ''}. Zkus aktualizaci za chvíli znovu.` + (Platform.isAndroid ? ' Když se to opakuje: v telefonu Nastavení → Připojení → Soukromé DNS = Automaticky.' : ' Když se to opakuje, zkontroluj blokátor reklam / firewall.');
      return 'Zařízení se nemůže připojit k internetu (nenajde server). Zkontroluj připojení' + (Platform.isAndroid ? ', v telefonu Nastavení → Aplikace → Krypto správa → Mobilní data (povolit Wi-Fi i data) a Nastavení → Připojení → Soukromé DNS = Automaticky.' : ' a případný blokátor reklam / firewall.');
    }
    if (/SocketTimeout|timed out|ConnectException|Failed to connect/i.test(t)) return 'Server neodpovídá – zkus to za chvíli znovu, případně zkontroluj připojení.';
    return '';
  }
  function status(t, bad) {
    const s = $('#status'), h = bad && t ? netHint(t) : '';
    s.textContent = h ? h : t; s.classList.toggle('hidden', !t); s.style.color = bad ? 'var(--badtxt)' : '';
    if (h) s.title = t;
    if (bad && t && $('#log').textContent) { const b = document.createElement('button'); b.className = 'btn sec small logbtn'; b.id = 'toggleLog'; b.textContent = 'Záznam'; s.appendChild(b); }
    if (bad && t) {
      lastError = { t, at: new Date().toISOString() };
      if (REPO) { const b = document.createElement('button'); b.className = 'btn sec small'; b.id = 'reportBug'; b.textContent = 'Nahlásit chybu'; b.style.marginLeft = '10px'; s.appendChild(b); }
    }
  }
  function log(t) {
    const line = new Date().toLocaleTimeString('cs-CZ') + '  ' + t;
    logBuf.push(line); if (logBuf.length > 60) logBuf.shift();
    const l = $('#log'); l.classList.remove('hidden'); l.textContent += line + '\n'; l.scrollTop = 1e9;
  }
  window.addEventListener('error', e => { lastError = { t: 'JS: ' + (e.message || e) + (e.filename ? ` (${String(e.filename).split('/').pop()}:${e.lineno})` : ''), at: new Date().toISOString() }; });
  window.addEventListener('unhandledrejection', e => { lastError = { t: 'JS: ' + ((e.reason && e.reason.message) || e.reason), at: new Date().toISOString() }; });
  /** zamaskuje adresy, xpub, hashe a klíče – do veřejného hlášení nesmí nic osobního */
  function scrub(txt) {
    return String(txt || '')
      .replace(/\b(addr1|stake1|addr_test1|stake_test1)[0-9a-z]{20,}/g, '$1…')
      .replace(/\b([xyzt]pub)[1-9A-HJ-NP-Za-km-z]{60,}/g, '$1…')
      .replace(/\b(bc1|tb1)[0-9a-z]{20,}/gi, '$1…')
      .replace(/\b0x[0-9a-fA-F]{40,64}\b/g, '0x…')
      .replace(/\b[0-9a-fA-F]{40,}\b/g, '[hash]')
      .replace(/\b[1-9A-HJ-NP-Za-km-z]{25,}\b/g, m => /\d/.test(m) && /[a-z]/.test(m) && /[A-Z]/.test(m) ? m.slice(0, 4) + '…' : m)
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[e-mail]');
  }
  function bugReportUrl() {
    const ua = navigator.userAgent;
    const os = Platform.isAndroid ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'jiný';
    const coins = ALL ? ALL.syms.join(', ') : SYM;
    const err = lastError ? `${lastError.t}  (${lastError.at.slice(0, 16).replace('T', ' ')} UTC)` : '';
    let lg = logBuf.slice(-25).join('\n');
    const q = p => encodeURIComponent(scrub(p));
    let url = `https://github.com/${REPO}/issues/new?template=chyba.yml&title=${encodeURIComponent('[chyba] ')}&verze=${q(C.VERSION)}&system=${q(os + (Platform.isAndroid ? '' : ' · ' + (ua.match(/(Firefox|Edg|Chrome|Safari)\/[\d.]+/) || [''])[0]))}&mince=${q(coins)}&chyba=${q(err)}`;
    while (lg && (url + '&log=' + q(lg)).length > 7500) lg = lg.split('\n').slice(1).join('\n');
    return url + (lg ? '&log=' + q(lg) : '');
  }
  function openExternal(url) { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); }

  /** události z exportů burz pro danou minci (ADA uložené rovnou, ostatní z uloženého textu exportu) */
  const _impCache = {};
  function importEventsFor(sym) {
    if (sym === 'ADA') return C.mergeImports(state.imports || []);
    const key = sym + '|' + (state.imports || []).map(i => i.hash).join(',');
    if (_impCache[sym] && _impCache[sym].key === key) return _impCache[sym].res;
    const imps = (state.imports || []).filter(i => i.text).map(i => C.importFile(i.fileName, i.text, sym));
    const res = C.mergeImports(imps);
    _impCache[sym] = { key, res };
    return res;
  }
  const _fileCache = {};
  /** výsledek importu jednoho souboru pro danou minci (ADA uložené, ostatní z textu) */
  function impFor(im, sym) {
    if (sym === 'ADA') return im;
    if (!im.text) return null;
    const k = im.hash + '|' + sym;
    return _fileCache[k] || (_fileCache[k] = C.importFile(im.fileName, im.text, sym));
  }
  /** účty z exportu Ledger Live (sloupec Account xpub = xpub u BTC, adresa u ETH/SOL) */
  function ledgerAccounts(sym) {
    const out = {};
    for (const im of state.imports || []) {
      if (im.format !== 'ledgerlive' || !im.text) continue;
      const P = C.parseCSV(im.text), H = P.header.map(h => h.toLowerCase());
      const iT = H.indexOf('currency ticker'), iX = H.indexOf('account xpub'), iN = H.indexOf('account name');
      if (iT < 0 || iX < 0) continue;
      for (const r of P.rows) if ((r[iT] || '').toUpperCase() === sym && r[iX]) out[r[iX].trim()] = { key: r[iX].trim(), name: r[iN] || sym };
    }
    return Object.values(out).filter(x => sym !== 'ETH' || /^0x[0-9a-fA-F]{40}$/.test(x.key));
  }
  function chainFor(sym) {
    if (sym === 'ADA') return { chain: state.chain || {}, outDest: state.outDest || {}, bal: state.chain && state.chain.info ? state.chain.info.total : null };
    const cd = CD(sym), red = cd.chain && Chains.REDUCE[sym] ? Chains.REDUCE[sym](cd.chain) : { chain: { txs: {}, rewards: [] }, outDest: {} };
    return { chain: red.chain, outDest: red.outDest, custodial: red.custodial || [], bal: cd.chain && cd.chain.balance != null ? cd.chain.balance + (red.balAdj || 0) : null };
  }
  /* ---------- živé ceny (web/live.js) ---------- */
  let LV = null;
  /** živá cena mince; po ruční aktualizaci neplatí, pokud je starší než ta aktualizace */
  function livePx(sym) {
    const p = LV && LV.px[sym]; if (!p) return null;
    const cd = (state.coinData || {})[sym], syncAt = Math.max(state.lastSync || 0, (cd && cd.lastSync) || 0);
    return p.at >= syncAt - 120000 ? p : null;
  }
  const HM = t => new Date(t).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
  /** kdy platí zobrazená cena: „živě 22:41“ / den poslední denní ceny */
  const PDAY = s => s.liveAt ? 'živě ' + HM(s.liveAt) : DK(s.lastPriceDay);
  /** změna hodnoty za 1 h / 24 h / 7 dní: dnešní množství × (cena teď − cena tehdy); sym = null → všechny mince a tokeny */
  const tokPart = t => ({ name: t.sym, qty: t.qty, usd: t.usd, ref: w => LV && t.net === 'ADA' ? LV.ref('tok', t.id.slice(4), w) : null });
  function changes(sym) {
    const parts = [];
    if (sym && sym.net) parts.push(tokPart(sym));   // jeden token (řádek z netTokens)
    else for (const x of sym ? [sym] : ALL.syms) {
      const r = ALL.R[x]; if (!r) continue; const p = livePx(x), qty = holdings(x, r.summary);
      if (qty > 1e-9 && r.summary.priceUsd != null) parts.push({ name: x, qty, usd: r.summary.priceUsd, ref: w => p && LV.ref('px', x, w) });
    }
    if (!sym) for (const t of netTokens()) if (!t.hidden && t.val) parts.push(tokPart(t));
    const out = {}, miss = new Set();
    for (const w of ['h1', 'h24', 'd7']) {
      let a = 0, b = 0;
      for (const x of parts) { const r = x.ref(w); if (r == null) miss.add(x.name); else { a += x.qty * x.usd; b += x.qty * r; } }
      out[w] = b > 0 ? { usd: a - b, pct: (a - b) / b * 100 } : null;
    }
    return { out, miss: Object.values(out).some(Boolean) ? [...miss] : [], any: parts.length > 0 };
  }
  const PCT2 = x => SG(x, v => C.fmtN(v, v < 10 ? 2 : 1) + ' %');
  const CHG_TIP = 'Dnešní množství × změna ceny. Nákupy, prodeje a pohyb kurzu dolaru v tom období se nepočítají.';
  /** tři buňky tabulky 1 h | 24 h | 7 dní; x = mince, řádek tokenu, nebo null = celkem */
  function changeCells(x) {
    const c = changes(x), tip = c.miss.length && !x ? ` Bez: ${c.miss.join(', ')} (chybí starší cena).` : '';
    return ['h1', 'h24', 'd7'].map(w => { const v = c.out[w]; return `<td class="n" title="${esc(CHG_TIP + tip)}">${v ? `<b class="${CLS(v.usd)}">${PCT2(v.pct)}</b><br><span class="small ${CLS(v.usd)}">${SG(v.usd, MU)}</span>` : '<span class="mut">–</span>'}</td>`; }).join('');
  }
  /** totéž na jeden řádek do mobilní karty */
  function changeLine(x) {
    const c = changes(x); if (!Object.values(c.out).some(Boolean)) return '';
    return `<div class="mc-chg small">${[['h1', '1 h'], ['h24', '24 h'], ['d7', '7 dní']].map(([w, l]) => { const v = c.out[w]; return `<div><span class="mut">${l}</span> ${v ? `<b class="${CLS(v.usd)}">${PCT2(v.pct)}</b><div class="${CLS(v.usd)}">${SG(v.usd, MU)}</div>` : '–'}</div>`; }).join('')}</div>`;
  }
  function changeCard(sym) {
    const c = changes(sym); if (!c.any) return '';
    const cell = (w, lbl) => { const x = c.out[w];
      return `<div><div class="chg-l">${lbl}</div>${x ? `<div class="chg-v ${CLS(x.usd)}">${SG(x.usd, MU)}</div><div class="small ${CLS(x.usd)}">${PCT2(x.pct)}</div>` : `<div class="chg-v mut">–</div><div class="small mut">${!LV || !LV.tried ? 'načítám…' : LV.failed ? 'bez připojení' : 'není k dispozici'}</div>`}</div>`; };
    return `<div class="card chg" title="${CHG_TIP}">${cell('h1', 'Za 1 hodinu')}${cell('h24', 'Za 24 hodin')}${cell('d7', 'Za 7 dní')}${c.miss.length ? `<div class="small mut chg-m">Bez: ${esc(c.miss.slice(0, 6).join(', '))}${c.miss.length > 6 ? ' a další' : ''} (chybí starší cena)</div>` : ''}</div>`;
  }
  /* ---------- řádek s cenami podle vlastního výběru (settings.priceTiles; každé zařízení má svůj) ---------- */
  /** co jde vybrat: všechny mince v appce a tokeny na ADA peněženkách, které mají cenu */
  function tileOptions() {
    const out = Object.keys(COINS).filter(x => !isRemoved(x)).map(sym => ({ key: sym, sym, name: COINS[sym].name || sym, ic: coinIc(sym) }));
    for (const t of adaTokens().list) if (t.p.usd != null) out.push({ key: 'ADA:' + t.f.key, sym: t.name, name: t.full || t.name, tok: t.f.key, usd: t.p.usd, ic: t.p.image ? `<img class="ic cimg" src="${esc(t.p.image)}" alt="" width="22" height="22" referrerpolicy="no-referrer" data-txt="${esc(t.name.slice(0, 2))}" onerror="logoFail(this)">` : `<span class="ic" style="background:#64748b">${esc(t.name.slice(0, 1))}</span>` });
    return out;
  }
  /** výchozí výběr = mince, které něco mají */
  const tileKeys = () => state.settings.priceTiles || ALL.syms.filter(x => holdings(x, ALL.R[x].summary) > 1e-9);
  function tilePrice(o) {
    if (o.tok) return o.usd;
    const r = ALL.R[o.sym]; if (r && r.summary.priceUsd != null) return r.summary.priceUsd;
    const p = livePx(o.sym); if (p) return p.usd;
    const P = state.prices || {}, m = o.sym === 'ADA' ? P.ada_usd : (P.coins || {})[o.sym], d = m && Object.keys(m).sort().pop(); return d ? m[d] : null;
  }
  function priceTiles() {
    const opts = tileOptions(), keys = tileKeys(), by = Object.fromEntries(opts.map(o => [o.key, o])), sel = keys.map(k => by[k]).filter(Boolean);
    const tile = (o, i) => {
      const usd = tilePrice(o), ch = w => { const r = LV && LV.ref(o.tok ? 'tok' : 'px', o.tok || o.sym, w); return r && usd != null ? (usd - r) / r * 100 : null; };
      const f = x => x == null ? '–' : PCT2(x), h = ch('h24');
      return `<div class="card kpi pt${ui.pt ? ' edit' : ''}" data-pk="${esc(o.key)}" title="${esc(`${o.name} · 1 h ${f(ch('h1'))} · 24 h ${f(h)} · 7 dní ${f(ch('d7'))}${sel.length > 1 ? '\nPořadí změníš přetažením' : ''}`)}"><h3>${o.ic}<span>${esc(o.sym)}</span>${ui.pt && sel.length > 1 ? `<span class="pt-mv"><button class="btn sec small" data-pmove="-1" data-k="${esc(o.key)}" aria-label="${esc(o.sym)} posunout dopředu"${i ? '' : ' disabled'}>◀</button><button class="btn sec small" data-pmove="1" data-k="${esc(o.key)}" aria-label="${esc(o.sym)} posunout dozadu"${i < sel.length - 1 ? '' : ' disabled'}>▶</button></span>` : ''}</h3><div class="v">${PU(usd)}</div><div class="s"><b class="${h == null ? 'mut' : CLS(h)}">${f(h)}</b> za 24 h</div></div>`;
    };
    const pick = !ui.pt ? '' : `<div class="pt-pick"><div class="small mut">Klikni na mince, které chceš v řádku vidět. Pořadí změníš přetažením okénka (v mobilu ho podrž) nebo šipkami.</div><div class="ct-chips">${opts.map(o => `<button class="btn sec small${keys.includes(o.key) ? ' on' : ''}" data-ptile="${esc(o.key)}" aria-pressed="${keys.includes(o.key)}">${esc(o.sym)}</button>`).join('')}<button class="btn sec small" data-side="addcoin">＋ jiná mince</button></div></div>`;
    return `<div class="pt-sec nomask"><div class="pt-h"><h3>Ceny</h3><button class="btn sec small" id="ptEdit">${ui.pt ? 'Hotovo' : 'Vybrat'}</button></div>${pick}${sel.length ? `<div class="grid pt-row">${sel.map(tile).join('')}</div>` : ui.pt ? '' : '<div class="small mut">Nic není vybrané.</div>'}</div>`;
  }
  /* pořadí okének s cenami: přetažení myší hned, prstem po podržení (krátký tah dál posouvá stránku); po „Vybrat“ i prstem hned */
  let drag = null;
  const HOLD_MS = 350;
  const shownTiles = () => [...document.querySelectorAll('.pt-row .pt')].map(e => e.dataset.pk);
  async function saveTiles(ks) { state.settings.priceTiles = ks.concat(tileKeys().filter(k => !ks.includes(k))); await save(); render(); }
  const calm = () => !!(CALM && CALM.matches);
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest && e.target.closest('.pt-row .pt'); if (drag || !el || e.button || e.target.closest('button')) return;
    const d = drag = { el, id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, on: false, touch: e.pointerType !== 'mouse', hold: e.pointerType !== 'mouse' && !ui.pt };
    if (d.hold) d.timer = setTimeout(() => { if (drag === d && !d.on) lift(d); }, HOLD_MS);
  });
  document.addEventListener('pointermove', e => {
    const d = drag; if (!d || d.done || e.pointerId !== d.id) return;
    d.x = e.clientX; d.y = e.clientY;
    if (d.on || Math.hypot(d.x - d.sx, d.y - d.sy) < (d.hold ? 10 : 6)) return;
    if (d.hold) { clearTimeout(d.timer); drag = null; return; }   // pohyb před podržením = posouvání stránky
    lift(d);
  });
  // po zvednutí prstem se stránka nesmí posouvat; dlouhé podržení nesmí otevřít nabídku
  document.addEventListener('touchmove', e => { if (drag && drag.on && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', e => { if (drag && drag.touch && e.target.closest && e.target.closest('.pt-row .pt')) e.preventDefault(); });
  /** zvednutí: celý rámeček letí za myší/prstem, na místě zůstane prázdný obrys */
  function lift(d) {
    if (!d.el.isConnected) { drag = null; return; }   // stránka se mezitím překreslila
    const r = d.el.getBoundingClientRect(), g = d.ghost = d.el.cloneNode(true);
    d.on = true; d.dx = d.sx - r.left; d.dy = d.sy - r.top; d.px = r.left; d.py = r.top; d.rot = 0; d.up = 0;
    g.removeAttribute('data-pk'); g.classList.add('pt-ghost'); g.setAttribute('aria-hidden', 'true');
    Object.assign(g.style, { width: r.width + 'px', height: r.height + 'px', transformOrigin: `${d.dx}px ${d.dy}px` });
    document.body.appendChild(g); d.el.classList.add('hole'); document.documentElement.classList.add('dragging');
    try { d.el.setPointerCapture(d.id); } catch (x) { /* nic */ }
    const frame = () => { if (!d.on || d.done) return; dragFrame(d); requestAnimationFrame(frame); };
    frame();
  }
  /** jeden snímek tažení: rámeček plynule dobíhá myš a naklání se podle rychlosti; ostatní se rozestoupí */
  function dragFrame(d) {
    const tx = d.x - d.dx, ty = d.y - d.dy, k = calm() ? 1 : .32, vx = (tx - d.px) * k;
    d.px += vx; d.py += (ty - d.py) * k; d.up += (1 - d.up) * .25;
    const want = calm() ? 0 : Math.max(-9, Math.min(9, vx * .55)); d.rot += (want - d.rot) * .18;
    d.ghost.style.transform = `translate(${d.px}px, ${d.py}px) rotate(${d.rot.toFixed(2)}deg) scale(${(1 + .05 * d.up).toFixed(3)})`;
    const row = d.el.parentNode; if (!row) return;
    const R0 = row.getBoundingClientRect(), ox = R0.left - row.offsetLeft, oy = R0.top - row.offsetTop, all = [...row.children];
    const to = all.find(c => c !== d.el && d.x >= ox + c.offsetLeft && d.x <= ox + c.offsetLeft + c.offsetWidth && d.y >= oy + c.offsetTop && d.y <= oy + c.offsetTop + c.offsetHeight);
    if (!to) return;
    const was = all.map(c => { const q = c.getBoundingClientRect(); return [c, q.left, q.top]; });
    row.insertBefore(d.el, all.indexOf(d.el) < all.indexOf(to) ? to.nextSibling : to);
    if (calm() || !to.animate) return;
    for (const [c, l, t] of was) {
      for (const an of c.getAnimations()) if (an.id === 'pt-move') an.cancel();
      const q = c.getBoundingClientRect(); if (Math.abs(q.left - l) + Math.abs(q.top - t) < 1) continue;
      c.animate([{ transform: `translate(${l - q.left}px, ${t - q.top}px)` }, { transform: 'none' }], { id: 'pt-move', duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  }
  const dragEnd = ok => e => {
    const d = drag; if (!d || d.done || e.pointerId !== d.id) return;
    clearTimeout(d.timer);
    if (!d.on) { drag = null; return; }
    d.done = true; const r = d.el.getBoundingClientRect(), ks = shownTiles(), ms = calm() || !d.ghost.animate ? 0 : 220;
    // položení: rámeček dosedne na své místo
    if (ms) d.ghost.animate([{ transform: d.ghost.style.transform }, { transform: `translate(${r.left}px, ${r.top}px) rotate(0deg) scale(1)` }], { duration: ms, easing: 'cubic-bezier(.3,1.3,.5,1)', fill: 'forwards' });
    setTimeout(() => { drag = null; d.ghost.remove(); document.documentElement.classList.remove('dragging'); d.el.classList.remove('hole'); if (ok) saveTiles(ks); else render(); }, ms);
  };
  document.addEventListener('pointerup', dragEnd(true)); document.addEventListener('pointercancel', dragEnd(false));
  const CALM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  /** krátké probliknutí změněného čísla: zeleně nahoru, červeně dolů */
  function blink(el, dir) {
    if (!el.animate || el.namespaceURI !== 'http://www.w3.org/1999/xhtml' || (CALM && CALM.matches)) return;
    const c = dir > 0 ? '34,197,94' : '239,68,68', at = o => ({ backgroundColor: `rgba(${c},${o})`, borderRadius: '4px' });
    el.animate([at(.3), at(0)], { duration: 1300, easing: 'ease-out' });
  }
  function setHTML(el, html, quiet) {
    const t = document.createElement('template'), blip = quiet ? null : blink; t.innerHTML = html;
    if (hideAmt) { const box = document.createElement('template').content.ownerDocument.createElement(el.tagName); box.id = el.id; box.appendChild(t.content); maskAmounts(box); Live.patchKids(el, box, blip); }
    else Live.patchKids(el, t.content, blip);
  }
  function renderLiveBadge() {
    const el = $('#livePx'); if (!el) return;
    const on = !!(LV && LV.okAt && !LV.failed && !LV.backup && Date.now() - LV.okAt < 45000);
    el.classList.toggle('hidden', !(LV && LV.okAt)); el.classList.toggle('on', on);
    if (LV && LV.okAt) { el.textContent = (on ? 'živě ' : 'cena z ') + new Date(LV.okAt).toLocaleTimeString('cs-CZ'); el.title = on ? 'Ceny mincí se obnovují samy každých 10 s (kurz Kč podle ČNB je denní)' : LV.backup ? 'Binance teď neodpovídá – ceny jsou z CoinGecko a obnovují se po 2 minutách' : 'Živé ceny se teď nedaří načíst – platí poslední známá cena'; }
  }
  /** překreslí čísla na místě (i během aktualizace dat); ne při psaní do políčka nebo označeném textu */
  function liveRender(changed) {
    renderLiveBadge();
    if (changed && ALL && Date.now() - watchAt > 60000) pushWatch(500);
    if (!changed || !ALL || drag) return;
    const dot = $('#livePx');   // tečka pípne při každém načtení, i když se cena nehnula
    if (dot.animate && !(CALM && CALM.matches)) { try { dot.animate([{ boxShadow: '0 0 0 0 rgba(34,197,94,.7)' }, { boxShadow: '0 0 0 7px rgba(34,197,94,0)' }], { duration: 900, easing: 'ease-out', pseudoElement: '::before' }); } catch (e) { /* starší WebView */ } }
    if (R && C.dayKey(Date.now()) === R.today) {   // stačí přepočítat podle ceny; celý výpočet jen po půlnoci
      for (const r of new Set([R, ...Object.values(ALL.R)])) C.reprice(r.summary, livePx(r.sym), r.settings);
    } else recompute();
    renderSide(true);
    const v = $('#view'), a = document.activeElement, sel = window.getSelection && window.getSelection();
    const typing = a && v.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.nodeName);
    const marked = sel && !sel.isCollapsed && sel.anchorNode && v.contains(sel.anchorNode);
    if (tab === 'nastaveni' || typing || marked) return;
    setHTML(v, viewFn()());
  }

  const pricesFor = sym => sym === 'ADA' ? (state.prices || {}) : { ada_usd: (state.prices && state.prices.coins && state.prices.coins[sym]) || {}, cnb: (state.prices || {}).cnb || {} };
  function computeCoin(sym, otherIncome) {
    const c = COINS[sym] || {}, merged = importEventsFor(sym), chn = chainFor(sym), prices = pricesFor(sym);
    const settings = Object.assign({}, state.settings, { otherCryptoIncome: otherIncome || state.settings.otherCryptoIncome || {} });
    const res = C.compute({
      importEvents: merged.events, chain: chn.chain, prices, settings, overrides: sym === 'ADA' ? state.overrides : CD(sym).overrides,
      discoveredNet: sym === 'ADA' ? (state.discoveredNet || {}) : {}, outDest: chn.outDest,
      balances: { chainTotal: chn.bal }, live: livePx(sym), sym, dp: c.dp != null ? c.dp : 4, minAmt: c.minAmt != null ? c.minAmt : 0, gapTol: c.gapTol != null ? c.gapTol : 0.001
    });
    res.duplicates = merged.duplicates;
    res.custodial = chn.custodial || [];
    if (res.custodial.length) res.warnings.unshift({ type: 'custodial', text: `Adresa ${res.custodial.map(a => a.slice(0, 10) + '…').join(', ')} vypadá jako vkladová adresa burzy (burza z ní prostředky hned přesouvá spolu s cizími) – nepočítá se jako tvoje peněženka. Odeber ji v Nastavení.` });
    return res;
  }
  /** mince, které mají nějaká data (exporty, adresy) */
  /** mince odstraněná uživatelem (bez nově zadaných adres se vůbec nepočítá) */
  function isRemoved(sym) {
    if (!(state.settings.removedCoins || []).includes(sym)) return false;
    if (sym === 'ADA') return !(state.settings.stakeAddresses || []).length;
    const cd = (state.coinData || {})[sym]; return !(cd && (cd.settings.sources || []).length);
  }
  function coinsWithData() {
    return Object.keys(COINS).filter(sym => {
      if (isRemoved(sym)) return false;
      if (sym === 'ADA') return true;
      const cd = (state.coinData || {})[sym];
      if (cd && ((cd.settings.sources || []).length || cd.chain)) return true;
      return importEventsFor(sym).events.length > 0;
    });
  }
  let ALL = null;
  function recompute() {
    // 1) každá mince zvlášť, 2) limit 100 000 Kč je společný -> příjmy ostatních mincí se přičtou
    const syms = coinsWithData(), own = {};
    for (const sym of syms) own[sym] = computeCoin(sym, state.settings.otherCryptoIncome || {});
    const manual = state.settings.otherCryptoIncome || {};
    const withOthers = sym => {
      const o = Object.assign({}, manual);
      for (const x of syms) if (x !== sym) for (const y of Object.values(own[x].years)) { const base = y.limitIncome; if (base) o[y.year] = (+(o[y.year] || 0)) + base; }
      return o;
    };
    ALL = { syms, R: {} };
    for (const sym of syms) ALL.R[sym] = computeCoin(sym, withOthers(sym));
    R = ALL.R[SYM === 'ALL' ? 'ADA' : SYM] || computeCoin(SYM === 'ALL' ? 'ADA' : SYM, withOthers(SYM));
  }


  /* ---------- Kontrola podpisů ADA / SOL (opakované nonce, studie prosinec 2026) ---------- */
  function sigCard(sym, compact) {
    const ch = sym === 'ADA' ? state.chain : ((state.coinData || {})[sym] || {}).chain;
    const has = sym === 'ADA' ? (state.settings.stakeAddresses || []).length : ((((state.coinData || {})[sym] || {}).settings || {}).sources || []).length;
    if (!has || !ch) return '';
    const sig = ch.sig, hits = (sig && sig.hits) || [], n = (sig && sig.n) || 0, checked = !!(sig && sig.at);
    if (compact) return hits.length ? `<div class="warnbox" style="border-left-color:var(--bad)"><b>Kontrola podpisů ${esc(sym)}:</b> ⚠ nalezeno opakované nonce (${hits.length}×) – klíč mohl uniknout. Postup: mince <b>${esc(sym)}</b> → Přehled.</div>` : '';
    const st = hits.length ? ['bad', 'ohroženo', `⚠ Tvůj klíč podepsal ${hits.length === 1 ? 'dvě různé transakce' : hits.length + '× dvojici různých transakcí'} stejným nonce. Z takové dvojice podpisů se dá spočítat privátní klíč – peněženku ber jako prozrazenou.`]
      : checked ? ['ok', 'v pořádku', `✔ Zkontrolováno ${n} podpisů tvých klíčů – žádné opakované nonce.`]
      : ['warn', 'čeká', 'Podpisy se zkontrolují při příštím Aktualizovat.'];
    const tbl = hits.length ? `<table class="small"><tr><th>Klíč</th><th>Transakce 1</th><th>Transakce 2</th><th>Kdy</th></tr>${hits.map(x => `<tr><td class="mono">${esc(x.key.slice(0, 12))}…</td><td class="mono">${esc(x.tx1)}…</td><td class="mono">${esc(x.tx2)}…</td><td>${x.t ? D(x.t > 1e12 ? x.t : x.t * 1000) : '–'}</td></tr>`).join('')}</table>` : '';
    const move = `<ol class="small">
      <li>Založ <b>novou peněženku s novým seedem</b> (ne jen nový účet ve stejné peněžence – z uniklého klíče se může dopočítat i zbytek účtu).</li>
      <li>${sym === 'ADA' ? 'Ve staré peněžence nejdřív vyber staking odměny, pak pošli' : 'Pošli'} malou testovací částku, ověř adresu a přesuň všechno (${sym === 'ADA' ? 'ADA, tokeny, NFT' : 'SOL, tokeny, NFT'}).${sym === 'ADA' ? ' Na nové peněžence znovu deleguj na pool.' : ' Stake účty nejdřív deaktivuj a vyber.'}</li>
      <li>Podle transakcí výše zjisti v exploreru, z jakého programu podpisy šly, a ten přestaň používat (vlastní skripty a boty hlavně).</li>
      <li>Novou adresu přidej sem do Nastavení. Přesun mezi vlastními peněženkami není prodej – nedaní se a časový test běží dál (výpisy a TXID si schovej).</li></ol>`;
    return `<div class="card"><h3>Kontrola podpisů (opakované nonce) <span class="pill ${st[0]}">${st[1]}</span></h3>
      <div class="${st[0]}"><b>${esc(st[2])}</b></div>${tbl}
      ${hits.length ? move : ''}
      <details class="small"><summary>Co se kontroluje</summary><p>Studie z prosince 2026 našla asi 410 000 privátních klíčů (hlavně Cardano a Solana, u Bitcoinu Taproot), které prozradily vadné podpisy: stejné nebo předvídatelné jednorázové číslo (nonce) při podepisování. Chyba je v softwaru peněženek, ne v blockchainu.</p>
      <p>Appka stáhne podpisy tvých odchozích transakcí a hlídá, jestli tvůj klíč nepoužil stejné nonce dvakrát – přesně tím způsobem se klíče získávaly. Peněženky podle standardu Ed25519 (RFC 8032) počítají nonce z klíče a zprávy, takže se opakovat nemá. Riziko je hlavně u vlastních skriptů a botů.</p>
      <p class="mut">Předvídatelné nonce u adresy s jediným podpisem zvenku poznat nejde. Není to finanční rada.</p></details></div>`;
  }

  /* ---------- Hlídač stakingu: pool a hlasovací zástupce (DRep) ---------- */
  /** nálezy k jedné stake adrese: [úroveň bad|warn|info, text] */
  function stakeFinds(b, w) {
    const f = [], p = b.pool ? w.pools[b.pool] : null, d = b.drep && w.dreps[b.drep], none = b.drep === '', gone = d && d.status && d.status !== 'registered';
    if (none || gone) f.push([b.rewards > 0 ? 'bad' : 'warn', `${gone ? `Zástupce ${d.name ? '„' + d.name + '“ ' : ''}se odhlásil` : 'Peněženka nemá platného zástupce'} – odměny teď nejdou vybrat.`]);
    else if (d && !d.active) f.push(['info', 'Zástupce už dlouho nehlasoval, takže se tvůj hlas nepočítá. Odměny vybrat jdou.']);
    if (!b.pool) f.push(['warn', 'Není delegováno na žádný pool (nebo tvůj pool skončil) – nové odměny nechodí.']);
    else if (p) {
      if (p.status === 'retired' || p.status === 'unregistered') f.push(['bad', 'Pool skončil – nové odměny nechodí, vyber si jiný.']);
      else if (p.status === 'retiring' && p.retiring != null) f.push(['warn', `Pool končí v epoše ${p.retiring} (${D(C.epochStart(p.retiring))}) – do té doby si vyber jiný.`]);
      if (p.pledge > 0 && p.livePledge != null && p.livePledge < p.pledge) f.push(['bad', 'Provozovatel poolu nemá slíbený vklad (pledge) – v takové epoše pool nevyplácí odměny.']);
      if (p.sat > 100) f.push(['warn', `Pool je přeplněný (${C.fmtN(p.sat, 0)} %) – odměny jsou nižší.`]);
    }
    return f;
  }
  function stakeCard(compact) {
    const ch = state.chain || {}, per = (ch.info && ch.info.perStake) || {}, w = ch.watch, L = (state.settings.stakeAddresses || []).filter(s => per[s]);
    if (!L.length) return '';
    if (!w) return compact ? '' : '<div class="card"><h3>Hlídač stakingu <span class="pill warn">čeká</span></h3><div class="small">Pool a zástupce se zkontrolují při příštím Aktualizovat.</div></div>';
    const rows = L.map(s => ({ s, b: per[s], f: stakeFinds(per[s], w) })), all = [].concat(...rows.map(r => r.f)), lv = all.some(x => x[0] === 'bad') ? 'bad' : all.some(x => x[0] === 'warn') ? 'warn' : 'ok';
    const noRep = all.some(x => /zástupce/i.test(x[1]) && x[0] !== 'info');
    if (compact) return lv === 'bad' ? `<div class="warnbox" style="border-left-color:var(--bad)"><b>Staking ADA:</b> ⚠ ${esc(all.find(x => x[0] === 'bad')[1])} Podrobnosti a postup: mince <b>ADA</b> → Přehled.</div>` : '';
    const poolTxt = b => { const p = w.pools[b.pool]; if (!b.pool) return '<span class="mut">žádný</span>'; if (!p) return esc(b.pool.slice(0, 14)) + '…'; return `<b>${esc(p.ticker || p.name || b.pool.slice(0, 14) + '…')}</b>${p.ticker && p.name ? ` <span class="mut">${esc(p.name)}</span>` : ''}${p.sat != null ? ` · naplněný z ${C.fmtN(p.sat, 0)} %` : ''}`; };
    const repTxt = b => { if (b.drep == null) return '<span class="mut">nezjištěno</span>'; if (b.drep === '') return '<span class="mut">žádný</span>'; if (/^drep_always_abstain/.test(b.drep)) return '<b>Vždy se zdržet</b>'; if (/^drep_always/.test(b.drep)) return '<b>Vždy nedůvěra</b>'; const d = w.dreps[b.drep]; return `<b>${esc((d && d.name) || b.drep.slice(0, 14) + '…')}</b>`; };
    const cl = { bad: 'bad', warn: 'warn', info: 'mut' };
    return `<div class="card"><h3>Hlídač stakingu <span class="pill ${lv}">${{ bad: 'vyřeš', warn: 'pozor', ok: 'v pořádku' }[lv]}</span></h3>
      ${rows.map(({ s, b, f }) => `<div class="stk"><div class="mc-r small"><span class="mono">${esc(s.slice(0, 12))}…${esc(s.slice(-6))}</span><span>k výběru <b>${N(b.rewards)} ${SY}</b></span></div>
        <div class="small">Pool: ${poolTxt(b)}</div><div class="small">Zástupce: ${repTxt(b)}</div>
        ${f.map(x => `<div class="small ${cl[x[0]]}">${x[0] === 'info' ? 'ℹ' : '⚠'} ${esc(x[1])}</div>`).join('') || `<div class="small ok">✔ ${b.drep == null ? 'Pool je v pořádku.' : 'Pool i zástupce jsou v pořádku, odměny jdou vybrat.'}</div>`}</div>`).join('')}
      ${noRep ? '<p class="small"><b>Co s tím:</b> v peněžence otevři <b>Governance</b> (hlasování) a zvol jiného zástupce. Když nechceš řešit hlasování, vyber <b>Always Abstain</b> (vždy se zdržet). Odměny nepropadnou, jen čekají. EMURGO a Yoroi se jako zástupci odhlásili 21. 12. 2026.</p>' : ''}
      <details class="small"><summary>Co se hlídá</summary><p>Zástupce (DRep) hlasuje o Cardanu tvým jménem. Bez platného zástupce síť nedovolí vybrat odměny ze stakingu, samotný staking běží dál. U poolu se hlídá, jestli nekončí, není přeplněný a jestli má provozovatel slíbený vklad.</p><p class="mut">Stav k ${new Date(w.at).toLocaleString('cs-CZ')}, zdroj Koios.</p></details></div>`;
  }

  /* ---------- Kontrola chyby Ledger Taproot (bc1p) ---------- */
  const TR_OTHER = 'Kaspa, Qtum, Acre, Babylon Vault, Core, Hashi, Solar (podle podpory Ledgeru i Decred)';
  function taprootCard(compact) {
    const cd = (state.coinData || {}).BTC;
    if (!cd || !(cd.settings.sources || []).length || !cd.chain || !cd.chain.addrs) return '';
    const T = Chains.taprootCheck(cd.chain), B = x => C.fmtN(x / 1e8, 8) + ' BTC', DT = t => t ? D(t * 1000) : '–';
    const hasX = (cd.settings.sources || []).some(x => /^[xyz]pub/i.test(x));
    const scanned = Object.values(cd.chain.addrs).some(v => v.type === 'p2tr');
    if (compact && (T.status === 'none' || T.status === 'recv')) return '';
    const st = {
      none: ['ok', '✔ Žádná Taproot adresa (bc1p) – chyba Ledgeru se tvých BTC netýká.'],
      recv: ['ok', `✔ Taproot adresy máš (${T.addrs.length}), ale nikdy se z nich neposílalo – samotný příjem je bezpečný.`],
      risk: ['bad', `⚠ Taproot účet je OHROŽENÝ: z bc1p adres se posílalo (${T.inputs}× podepsaný vstup${T.oldSpends ? ', z toho ' + T.oldSpends + '× před opravou 12. 11. 2026' : ''}) a je na nich ${B(T.bal)}.`],
      empty: ['warn', `ℹ Z Taproot adres se posílalo (${T.inputs}× podepsaný vstup), teď jsou prázdné. Už na ně nic neposílej.`],
      drained: ['bad', `⚠ Taproot adresy byly ${DT(T.drain && T.drain.t)} vyprázdněny na cizí adresu (${B(T.drain ? T.drain.sats : 0)}). Pokud jsi to neposílal ty, mohlo jít o zneužití chyby.`]
    }[T.status];
    if (compact) return `<div class="warnbox" style="border-left-color:var(--${st[0]})"><b>Ledger Taproot:</b> ${esc(st[1])} Podrobnosti a postup: mince <b>BTC</b> → Přehled.</div>`;
    const tbl = T.addrs.length ? `<table class="small"><tr><th>Adresa</th><th class="n">Podepsané vstupy</th><th>Poslední odeslání</th><th class="n">Zůstatek</th></tr>${T.addrs.map(p => `<tr><td class="mono">${esc(p.addr.slice(0, 10))}…${esc(p.addr.slice(-6))}</td><td class="n ${p.inputs >= Chains.TR_MANY ? 'bad' : ''}">${p.inputs}</td><td>${DT(p.last)}</td><td class="n">${p.bal ? B(p.bal) : '0'}</td></tr>`).join('')}</table>` : '';
    const upd = `<li>V <b>Ledger Live → My Ledger</b> aktualizuj firmware (Nano S Plus 1.7.2, Nano X 2.8.2, Flex 1.7.2, Nano Gen5 1.2.2 nebo novější) a aplikaci <b>Bitcoin na 2.6.0 nebo novější</b>. Aktualizace jen přes Ledger Live – odkazy z e-mailů a SMS jsou podvod.</li>`;
    const move = `<ol>${upd}
      <li>Do té doby z Taproot účtu nic neposílej (každý další podpis zvyšuje riziko).</li>
      <li>V Ledger Live: <b>Účty → Přidat účet → Bitcoin</b>, typ <b>Native SegWit</b> (adresy bc1q). Je ze stejného seedu – seed je v pořádku, nový nepotřebuješ.</li>
      <li>V Taproot účtu: <b>Odeslat → Max</b> na adresu nového bc1q účtu. Adresu vždy porovnej na displeji Ledgeru.</li>
      <li>Máš-li na bc1p <b>Ordinals / Runes</b>, neposílej Max z Ledger Live (smazal by je) – přesuň je peněženkou, která je umí (např. Xverse s Ledgerem).</li>
      <li>xpub nového účtu přidej sem do <b>Nastavení</b> a dej <b>Aktualizovat</b>. Přesun mezi vlastními účty není prodej – nedaní se a časový test běží dál od původního nákupu (výpisy a TXID si schovej).</li>
      <li>Taproot účet pak už nepoužívej, ani pro příjem. Na originálním Nano S (bez opravy) Taproot vůbec nepoužívej.</li></ol>`;
    const guide = {
      none: `<p class="small">Chyba se týká jen Taproot adres (bc1p) – tvoje adresy jsou jiného typu (bc1q / 1… / 3…). Seed zůstává bezpečný. I tak doporučeno:</p><ol class="small">${upd}</ol>`,
      recv: `<p class="small">Riziko vzniká až podpisem (odesláním) se starou appkou. Před prvním odesláním z bc1p:</p><ol class="small">${upd}</ol><p class="small">Po aktualizaci je podepisování bezpečné. Kdo chce mít klid, přesune i tak na Native SegWit (postup níže).</p><details class="small"><summary>Postup přesunu</summary>${move}</details>`,
      risk: `<p class="small"><b>Ledger doporučuje: kdo z Taproot adresy posílal starší Bitcoin appkou (před 2.6.0), ať bere celý účet jako ohrožený a peníze přesune.</b> Nejvíc ohrožené jsou adresy s mnoha podpisy (u vybraných adres bylo 55 a víc).</p><div class="small">${move}</div>`,
      empty: `<p class="small">Účet je prázdný, nic se nemusí přesouvat. Na bc1p adresy už nic neposílej a příjem si nastav na Native SegWit (bc1q).</p><ol class="small">${upd}</ol>`,
      drained: `<ol class="small"><li>V Ledger Live ověř, jestli tu transakci (${esc(T.drain ? T.drain.tx.slice(0, 12) : '')}…) neposílal ty.</li>
        <li>Pokud ne: hned aktualizuj (níže) a <b>přesuň BTC i z ostatních bc1p účtů</b>. Ostatní typy adres a seed podle dosavadních zpráv napadené nejsou.</li>
        <li>Kontaktuj podporu Ledgeru jen přes support.ledger.com. Nikomu nedávej seed – „pomocníci s vrácením peněz“ jsou podvodníci.</li>
        <li>Krádež můžeš oznámit Policii ČR; přilož TXID a výpis z Ledger Live.</li></ol><div class="small">${move}</div>`
    }[T.status];
    return `<div class="card"><h3>Kontrola chyby Ledger Taproot <span class="pill ${st[0]}">${{ none: 'v pořádku', recv: 'bez rizika', risk: 'ohroženo', empty: 'prázdné', drained: 'vybráno' }[T.status]}</span></h3>
      <div class="${st[0]}"><b>${esc(st[1])}</b></div>
      ${!hasX ? '<div class="small mut">Kontrolují se zadané adresy. Taproot účet z Ledgeru přidej jako xpub (Ledger Live → účet → Upravit účet → Rozšířený veřejný klíč).</div>' : !scanned ? '<div class="small warn">Taproot adresy z xpub ještě nebyly prověřené – klikni <b>Aktualizovat</b>.</div>' : ''}
      ${tbl}${guide}
      <details class="small"><summary>Co se stalo a další mince</summary><p>Starší Bitcoin appka v Ledgeru (před verzí 2.6.0 z 12. 11. 2026) při podpisu Taproot transakcí používala slabou náhodnou hodnotu. Z dostatku podpisů jedné bc1p adresy se dá spočítat její privátní klíč. Ledger to potvrdil 11. 12. 2026. Týká se jen adres, ze kterých se posílalo; seed a ostatní typy adres podle Ledgeru postižené nejsou.</p>
      <p>Stejnou chybu Ledger opravil i v aplikacích: ${TR_OTHER}. Ty Krypto správa nesleduje – pokud je máš a posílal jsi z nich, aktualizuj a přesuň je na nový účet. ETH, SOL, ADA, DOGE, LTC ani BNB na seznamu nejsou.</p>
      <p class="mut">Kontrola počítá z dat poslední aktualizace a neví, jakou verzí appky se podepisovalo. Není to finanční rada.</p></details></div>`;
  }

  /* ---------- 0.5.0: PC levé menu, skrytí částek, časový test ---------- */
  const PCW = () => window.matchMedia && window.matchMedia('(min-width:1000px)').matches;
  const CCOL = { ADA: '#3b82f6', BTC: '#f59e0b', ETH: '#8b5cf6', SOL: '#14b8a6', XRP: '#64748b', BNB: '#ca8a04', DOGE: '#a16207', TRX: '#ef4444', LINK: '#2563eb', XLM: '#64748b', LTC: '#737373' };
  const COIN_SVG = ['ADA', 'BTC', 'ETH', 'SOL', 'XRP', 'BNB', 'DOGE', 'TRX', 'LINK', 'XLM', 'LTC'];
  const coinIc = sym => COIN_SVG.includes(sym) ? `<img class="ic cimg" src="coins/${sym.toLowerCase()}.svg" alt="" width="22" height="22">` : (COINS[sym] || {}).img ? `<img class="ic cimg" src="${esc(COINS[sym].img)}" alt="" width="22" height="22" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'ic',textContent:'${esc(sym.slice(0, 1))}',style:'background:#64748b'}))">` : `<span class="ic" style="background:${CCOL[sym] || '#64748b'}">${esc(ICON[sym] || sym.slice(0, 1))}</span>`;
  let hideAmt = false; try { hideAmt = localStorage.getItem('ks-hide') === '1'; } catch (e) { /* nic */ }
  function coinValUsd(sym) { const r = ALL && ALL.R[sym]; if (!r) return null; const s = r.summary; return s.priceUsd != null ? holdings(sym, s) * s.priceUsd : null; }
  function renderSide(inPlace) {
    const el = $('#side'); if (!el) return;
    const allMode = SYM === 'ALL', on = (sym, tb) => (sym === 'ALL' ? allMode : SYM === sym) && (!tb || tb === tab) ? ' on' : '';
    const hid = state.settings.hiddenCoins || [];
    const have = ALL.syms.filter(sym => !hid.includes(sym) && (sym === 'ADA' ? holdings('ADA', ALL.R.ADA.summary) > 1e-9 || (state.settings.stakeAddresses || []).length : true));
    const rest = Object.keys(COINS).filter(x => !have.includes(x));
    const near = ALL.syms.reduce((a, sym) => a + (ALL.R[sym].lots || []).filter(l => !l.exempt && l.daysToExempt <= 90).length, 0);
    const hasRw = ALL.R.ADA && ALL.R.ADA.events.some(e => e.rk === 'reward');
    const html = `<div class="side-b"><img src="logo.svg" alt=""> Krypto správa</div>
      <button class="side-i${allMode && tab === 'prehled' ? ' on' : ''}" data-side="ALL:prehled"><span class="l">Celkový přehled</span></button>
      <div class="side-h">Mince</div>
      ${have.map(sym => { const v = coinValUsd(sym), nm = esc((COINS[sym] || {}).name || sym); return `<div class="side-row"><button class="side-i${on(sym)}" data-side="${esc(sym)}:prehled">${coinIc(sym)}<span class="l">${nm}</span><span class="v">${v != null && v > 0.005 ? MU(v) : ''}</span></button><button class="side-x" data-hidecoin="${esc(sym)}" title="Skrýt z menu (data zůstanou)" aria-label="Skrýt ${nm} z menu">✕</button></div>`; }).join('')}
      ${rest.length ? `<details${rest.includes(SYM) ? ' open' : ''}><summary class="side-i"><span class="ic" style="background:var(--line);color:var(--fg)">+</span><span class="l">Další mince</span></summary>
        ${rest.map(sym => { const nm = esc((COINS[sym] || {}).name || sym), rm = isRemoved(sym), h = hid.includes(sym) || rm; return `<div class="side-row"><button class="side-i${on(sym)}" data-side="${esc(sym)}:prehled">${coinIc(sym)}<span class="l">${nm}</span><span class="v">${rm ? 'odstraněná' : h ? 'skrytá' : 'bez dat'}</span></button>${h ? `<button class="side-x" data-showcoin="${esc(sym)}" title="Vrátit do menu" aria-label="Vrátit ${nm} do menu">↺</button>` : ''}</div>`; }).join('')}</details>` : ''}
      <button class="side-i" data-side="addcoin"><span class="ic" style="background:none;color:var(--mut)">＋</span><span class="l" style="color:var(--mut)">Přidat minci</span></button>
      <div class="side-h">Nástroje</div>
      <button class="side-i${allMode && tab === 'casovy' ? ' on' : ''}" data-side="ALL:casovy"><span class="l">Časový test</span>${near ? `<span class="bd">${near} do 90 dní</span>` : ''}</button>
      ${hasRw ? `<button class="side-i${on('ADA', 'odmeny')}" data-side="ADA:odmeny"><span class="l">Staking a odměny</span></button>` : ''}
      <button class="side-i" data-side="export"><span class="l">Export a tisk</span></button>
      <div class="side-h">Systém</div>
      <button class="side-i${allMode && tab === 'nastaveni' ? ' on' : ''}" data-side="ALL:nastaveni"><span class="l">Nastavení a párování</span></button>
      <button class="side-i don" data-side="donate"><span class="l">♥ Podpořit</span></button>
      <div class="side-f">v${esc(C.VERSION || '')}${hideAmt ? ' · částky skryté' : ''}</div>`;
    if (inPlace) setHTML(el, html); else el.innerHTML = html;
  }
  /* skrytí částek: přepíše jen zobrazený text (data ani export se nemění) */
  const mkUnit = () => '(?:Kč|€|\\$|' + Object.keys(COINS).concat(Object.keys(ICON)).filter((x, i, a) => a.indexOf(x) === i).join('|') + '|' + Object.values(ICON).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')';
  const NUM = '[−+\\-]?\\d[\\d\\u00a0\\u202f ]*(?:,\\d+)?';
  let reKey = '', RE_MONEY = null;
  const reMoney = () => { const k = Object.keys(COINS).join(); if (k !== reKey) { reKey = k; RE_MONEY = new RegExp('(\\$\\s?\\d[\\d\\u00a0\\u202f ]*(?:,\\d+)?)|(' + NUM + ')(\\s?' + mkUnit() + ')(?![A-Za-zÀ-ž])', 'g'); } return RE_MONEY; };
  const RE_PURE = /^\s*[−+\-]?\d[\d   ]*(?:,\d+)?\s*$/;
  function maskAmounts(root) {
    if (!root) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
    while (w.nextNode()) list.push(w.currentNode);
    for (const n of list) {
      const p = n.parentElement; if (!p || p.closest('script,style,textarea,h3,.nomask')) continue;
      let t = n.nodeValue, o = t;
      if (!/\d/.test(t)) continue;
      t = t.replace(reMoney(), (m, usd, num, unit) => usd ? '$ ••••••' : '••••••\u00a0' + unit.trim());
      if (t === o && RE_PURE.test(t) && p.closest('.amt, td.n, .kpi .v, .mc-h, svg, .v, .ct-row .n')) t = t.replace(/[−+\-]?\d[\d   ]*(?:,\d+)?/, '••••••');
      if (t !== o) n.nodeValue = t;
    }
  }

  function vCasovy() {
    const f = ui.ctF || 'ALL', showDone = !!ui.ctDone, YR = 3 * 365.25;
    const items = [];
    for (const sym of ALL.syms) {
      const r = ALL.R[sym], c = COINS[sym] || {}, p = r.summary.priceCzk;
      const g = {};
      for (const l of r.lots || []) {
        if (!(l.ada > 1e-9)) continue;
        const rw = l.kind === 'reward', k = `${sym}|${rw ? 'r' : 'b'}|${l.exempt ? 'done' : l.exemptFrom.slice(0, 7)}${l.exempt && !rw ? '|' + l.day.slice(0, 4) : ''}`;
        const o = g[k] = g[k] || { sym, rw, exempt: l.exempt, n: 0, qty: 0, d0: l.day, d1: l.day, from: l.exemptFrom, days: l.daysToExempt, held: l.heldDays, dp: c.dp || 4 };
        o.n++; o.qty += l.ada; if (l.day < o.d0) o.d0 = l.day; if (l.day > o.d1) o.d1 = l.day;
        if (l.exemptFrom < o.from) { o.from = l.exemptFrom; o.days = l.daysToExempt; o.held = l.heldDays; }
      }
      for (const o of Object.values(g)) { o.val = p != null ? o.qty * p : null; items.push(o); }
    }
    const sel = items.filter(o => f === 'ALL' || o.sym === f);
    const done = sel.filter(o => o.exempt).sort((a, b) => a.from < b.from ? -1 : 1), open = sel.filter(o => !o.exempt).sort((a, b) => a.from < b.from ? -1 : 1);
    const sum = arr => arr.reduce((a, o) => a + (o.val || 0), 0), cnt = arr => arr.reduce((a, o) => a + o.n, 0);
    const vDone = sum(done), vOpen = sum(open), pDone = vDone + vOpen > 0 ? vDone / (vDone + vOpen) * 100 : 0;
    const pl = n => n === 1 ? 'položka' : n >= 2 && n <= 4 ? 'položky' : 'položek';
    const col = pc => pc >= 90 ? '#84cc16' : pc >= 70 ? '#eab308' : pc >= 40 ? '#f97316' : '#ef4444';
    const left = d => d <= 60 ? `Zbývá ${d} d` : d < 365 ? `Zbývá ${Math.round(d / 30.44)} měs.` : `Zbývá ${C.fmtN(d / 365.25, 1)} roku`;
    const what = o => `${o.n > 1 ? `${o.n} ${o.rw ? (o.n <= 4 ? 'odměny' : 'odměn') : (o.n <= 4 ? 'nákupy' : 'nákupů')} · ` : o.rw ? 'odměna · ' : ''}${C.fmtN(o.qty, o.dp)} ${esc(o.sym)}`;
    const when = o => o.d0 === o.d1 ? DK(o.d0) : `${DK(o.d0)} – ${DK(o.d1)}`;
    const row = o => { const pc = o.exempt ? 100 : Math.min(99, o.held / YR * 100), cl = o.exempt ? 'var(--ok)' : col(pc);
      return `<div class="ct-row">${coinIc(o.sym)}<div><b>${what(o)}</b> <span class="small mut">nabyto ${when(o)}</span></div><div class="n">${o.val != null ? MK(o.val) : '–'}</div><div class="n ${o.exempt ? 'mut' : ''}">${o.exempt ? (o.n > 1 ? 'nejpozději ' : '') + DK(o.from) : 'od ' + DK(o.from)}</div>
        <div class="ct-pr" style="color:${cl}">${o.exempt ? 'Splněno' : left(o.days)}<div class="tr"><div style="width:${pc.toFixed(0)}%;background:${cl}"></div></div></div></div>`; };
    const nx = open[0];
    const syms = ALL.syms.filter(sym => items.some(o => o.sym === sym));
    return `<div class="card"><div class="ct-sum">
        <div><h3>Splněno</h3><div class="kpi"><div class="v ok">${MK(vDone)}</div><div class="s">${cnt(done)} ${pl(cnt(done))} drženo přes 3 roky</div></div></div>
        <div><h3>Ještě nesplněno</h3><div class="kpi"><div class="v warn">${MK(vOpen)}</div><div class="s">${cnt(open)} ${pl(cnt(open))}</div></div></div>
        <div><h3>Hodnota nad 3 roky</h3><div class="kpi"><div class="v">${C.fmtN(pDone, 0)} %</div><div class="s">osvobozeno časovým testem</div></div></div>
        <div><h3>Nejbližší splnění</h3><div class="kpi"><div class="v">${nx ? DK(nx.from) : '–'}</div><div class="s">${nx ? `${C.fmtN(nx.qty, nx.dp)} ${esc(nx.sym)} · za ${nx.days} dní` : 'vše splněno'}</div></div></div>
      </div><div class="ct-split"><div style="flex:${pDone.toFixed(1)};background:var(--ok)"></div><div style="flex:${(100 - pDone).toFixed(1)};background:var(--warn);opacity:.6"></div></div></div>
      <div class="ct-chips">${['ALL', ...syms].map(x => `<button class="btn sec small${x === f ? ' on' : ''}" data-ctf="${esc(x)}">${x === 'ALL' ? 'Všechny mince' : esc(x)}</button>`).join('')}</div>
      <div class="card"><div class="ct-h ok">● SPLNĚNO · ${cnt(done)} ${pl(cnt(done))} <button class="btn sec small" id="ctDone" style="margin-left:8px">${showDone ? 'sbalit' : 'ukázat'}</button></div>
        ${showDone ? done.map(row).join('') || '<div class="small mut">Zatím nic.</div>' : ''}
        <div class="ct-today"><div></div><span>DNES – ${D(Date.now())}</span><div></div></div>
        <div class="ct-h warn">● NADCHÁZEJÍCÍ · ${cnt(open)} ${pl(cnt(open))}</div>
        ${open.map(row).join('') || '<div class="small mut">Všechno je přes 3 roky – osvobozeno.</div>'}</div>
      <p class="small mut">Podle otevřených lotů (FIFO) – co by se prodalo první, je nahoře. Staking odměny se počítají od data připsání a jsou sloučené po měsících. Hodnota podle aktuální ceny.</p>`;
  }

  /* ---------- Přehled ---------- */
  function vPrehled() {
    const s = R.summary, y = R.years[s.year] || {};
    const rewTot = Object.values(R.years).reduce((a, o) => ({ n: a.n + o.rewardsCount, ada: a.ada + o.rewardsAda, czk: a.czk + o.rewardsCzk, usd: a.usd + o.rewardsUsd, eur: a.eur + (o.rewardsEur || 0) }), { n: 0, ada: 0, czk: 0, usd: 0, eur: 0 });
    const usedPct = Math.min(100, s.usedLimit / R.settings.limitCzk * 100);
    let h = '';
    if (isADA() && !state.settings.stakeAddresses.length && !state.imports.length) h += `<div class="warnbox">Začni v <b>Nastavení</b>: zadej stake adresu (stake1…) a nahraj exporty z burz. Pak klikni <b>Aktualizovat</b>.</div>`;
    const kpis = `<div class="grid">
      <div class="card kpi"><h3>Celkem ${SYM}</h3><div class="v">${N(s.total)} ${SY}</div><div class="s">${MA(s.total)}</div><div class="s">cena ${PUS(s.priceUsd)} / ${s.priceCzk != null ? N(s.priceCzk, 2) + ' Kč' : '–'} (${PDAY(s)})</div></div>
      <div class="card kpi"><h3>Drženo déle než 3 roky</h3><div class="v ok">${N(s.oldAda)} ${SY}</div><div class="s">osvobozeno časovým testem · ${MA(s.oldAda)}</div></div>
      <div class="card kpi"><h3>Drženo kratší dobu</h3><div class="v warn">${N(s.youngAda)} ${SY}</div><div class="s">${MA(s.youngAda)} · průměrná doba držení všeho ${N(s.avgHeldDays / 365.25, 1)} roku</div></div>
      ${(() => { const g = sinceStart(SYM); if (!g || g.gain == null || (g.inv < 0.5 && g.proceeds < 0.5 && !g.value)) return '';
        return `<div class="card kpi"><h3>Zisk od začátku</h3><div class="v ${CLS(g.gain)}">${g.pct != null ? PCT(g.pct) : SG(g.gain, MK)}</div>
          <div class="s">${g.pct != null ? SG(g.gain, MK) + (netTxt(g) ? ' · ' : '') : ''}${netTxt(g)}</div><div class="s" title="${esc(sinceTip(g))}">nákupy ${MK(g.buys)}${g.proceeds > 0.5 ? ' − prodeje ' + MK(g.proceeds) : ''} · dnes ${MK(g.value)}${rewTot.n ? ' · staking zdarma' : ''}</div>${estTxt(g) ? `<div class="s mut">${estTxt(g)} (cena v den příchodu, do vkladu se nepočítá)${incLists().left.length ? ' <button class="btn sec small" id="goInc">projít</button>' : ''}</div>` : ''}${g.noPrice ? `<div class="s warn">${g.noPrice}× nákup bez ceny – dej Aktualizovat</div>` : ''}${g.pct == null && g.buys < 0.5 ? '<div class="s mut">bez nákupů – % nejde spočítat</div>' : ''}</div>`; })()}
      ${rewTot.n ? '' : '<!--'}<div class="card kpi"><h3>Staking celkem</h3><div class="v">${N(rewTot.ada)} ${SY}</div><div class="s">${rewTot.n} odměn · ${CUR() === 'USD' ? U(rewTot.usd) : CUR() === 'EUR' ? E(rewTot.eur) : K(rewTot.czk)} (v den připsání)</div></div>${rewTot.n ? '' : '-->'}
    </div>`;
    // pořadí: nejdřív čísla a koláče, pak podrobnosti; bezpečnostní karta jde úplně nahoru jen při nálezu
    const secs = SYM === 'BTC' ? [taprootCard(false)] : SYM === 'ADA' ? [stakeCard(false), sigCard(SYM, false)] : SYM === 'SOL' ? [sigCard(SYM, false)] : [], isBad = x => /class="pill bad"/.test(x);
    h += secs.filter(isBad).join('') + kpis + changeCard(SYM) + histCard(0) + chartsCard([SYM]);
    // informativní upozornění k pohybům patří do záložky Pohyby; na Přehledu jen když evidence nesedí
    h += R.warnings.filter(w => w.type !== 'wallet' && (!INFO_W.has(w.type) || !evOk())).map(w => `<div class="warnbox">⚠ ${esc(w.text)}</div>`).join('');
    // nalezené peněženky: na Přehledu jen když evidence nesedí (jinak jen v Pohybech)
    if (!evOk() && discList().length) h += `<div class="warnbox">⚠ Nalezeno ${discList().length} dalších peněženek, kam šly výběry z burz – může to vysvětlovat rozdíl. Podrobnosti v záložce <b>Pohyby</b>.</div>`;
    h += vPortfolio(s) + secs.filter(x => !isBad(x)).join('');
    h += `<div class="card"><h3>Rok ${s.year}: kolik můžeš prodat bez daně</h3>
      <div class="row2">Příjmy z prodejů krypta letos (pro limit): <b>${K(s.usedLimit)}</b> z ${K(R.settings.limitCzk)}</div>
      <div class="bar"><div style="width:${usedPct}%;background:${usedPct >= 100 ? 'var(--bad)' : 'var(--acc)'}"></div></div>
      <table><tr><td>${SYM} starší 3 let (osvobozeno vždy)</td><td class="n ok">${N(s.oldAda)} ${SY}</td><td class="n">${K(s.oldValue)}</td></tr>
      <tr><td>Mladší ${SYM}, které se ještě vejdou do limitu ${K(R.settings.limitCzk)}</td><td class="n warn">${N(s.youngSellable)} ${SY}</td><td class="n">${K(s.priceCzk != null ? s.youngSellable * s.priceCzk : null)}</td></tr>
      <tr><td>Zbývá do limitu (hodnotový test, bez ohledu na stáří)</td><td class="n">${N(s.limitAda)} ${SY}</td><td class="n">${K(s.remaining)}</td></tr>
      <tr><td><b>Celkem letos bez daně</b></td><td class="n"><b>${N(s.freeTotal)} ${SY}</b></td><td class="n"><b>${K(s.priceCzk != null ? s.freeTotal * s.priceCzk : null)}</b></td></tr></table>
      <p class="small mut">Prodej jde metodou FIFO – nejdřív se prodávají nejstarší ${SYM}. ${R.settings.includeExemptInLimit ? 'Do limitu 100 000 Kč se započítávají i prodeje starších ADA (opatrnější varianta, lze změnit v Nastavení).' : 'Prodeje starších ADA se do limitu nezapočítávají (lze změnit v Nastavení).'} Limit je hrubý příjem ze všech kryptoměn za rok – prodeje jiných mincí zadej v záložce Daně. Při překročení limitu se daní celý příjem z mladších ADA, ne jen část nad limit.</p>
    </div>`;
    h += simCard();
    const um = Object.entries(s.unlock).sort();
    let cum = s.oldAda;
    h += `<div class="card"><h3>Kdy se další ${SYM} dostanou přes 3 roky</h3>${um.length ? `<div class="tw" style="max-height:320px"><table><tr><th>Měsíc</th><th class="n">Uvolní se</th><th class="n">Osvobozeno celkem</th></tr>` +
      um.map(([m, a]) => { cum += a; return `<tr><td>${m.split('-').reverse().join('/')}</td><td class="n">${N(a)} ${SY}</td><td class="n">${N(cum)} ${SY}</td></tr>`; }).join('') + '</table></div>' : '<span class="mut">Vše je už starší 3 let.</span>'}</div>`;
    const ex = Object.entries(s.exchanges).filter(([, v]) => Math.abs(v) > Math.max(COIN().minAmt, 1e-8));
    h += `<div class="card"><h3>Kontrola zůstatku</h3><table>
      <tr><td>Evidence (nákupy + odměny − prodeje − poplatky)</td><td class="n">${N(s.total)} ${SY}</td></tr>
      ${Object.entries((isADA() && state.chain && state.chain.info && state.chain.info.perStake) || {}).map(([st, b]) => `<tr><td>Peněženka ${esc(st.slice(0, 12))}…${esc(st.slice(-6))} (vč. odměn)</td><td class="n">${N(b.total)} ${SY}</td></tr>`).join('')}
      <tr><td>Blockchain celkem</td><td class="n">${s.chainBalance != null ? N(s.chainBalance)+ ' ' + SY : '–'}</td></tr>
      ${ex.map(([k, v]) => `<tr><td>Zůstatek na burze ${esc(k)} podle exportu</td><td class="n">${N(v)} ${SY}</td></tr>`).join('')}
      <tr><td><b>Rozdíl</b></td><td class="n"><b class="${s.gap != null && Math.abs(s.gap) > COIN().gapTol ? 'warn' : 'ok'}">${s.gap != null ? N(Math.abs(s.gap) < Math.pow(10, -DP) / 2 ? 0 : s.gap) + ' ' + SY : '–'}</b></td></tr></table>
      <p class="small mut">Kladný rozdíl = evidence má víc (asi nezapsaný prodej/platba nebo ${SYM} v jiné peněžence). Záporný = chybí nákup. Malý rozdíl dělají poplatky za výběr z burz. Burzy bez exportu výběrů (např. CoinBank Obchody) se do zůstatku nepočítají.</p></div>`;
    const dst = (R.destinations || []).filter(d => d.ada >= COIN().minAmt);
    if (dst.length || (s.gap != null && s.gap > COIN().gapTol)) {
      const nScript = dst.filter(d => d.script).length;
      const nOpen = dst.filter(d => d.ids.some(id => !(OVR()[id] && OVR()[id].kind))).length;
      h += `<div class="card"><h3>Kam odešly ${SYM}, které se nevrátily</h3>
        ${nScript ? `<div class="row2"><button class="btn small" data-destall="sell">Všechny chytré kontrakty (${nScript}) = swap/prodej</button><span class="small mut">swap ADA za token na DEX je směna = prodej za tržní cenu</span></div>` : ''}
        ${nOpen ? `<div class="row2"><button class="btn bad small" data-destrest="gift">Vše zbývající (${nOpen}) = ztraceno / scam</button><span class="small mut">neoznačené příjemce odepíše jako ztrátu bez příjmu – už označené nemění</span></div>` : ''}${dst.length ? `<div class="tw" style="max-height:420px"><table><tr><th>Příjemce</th><th class="n">Transakcí</th><th class="n">${SYM}</th><th>Období</th><th>Označit</th></tr>
        ${dst.slice(0, 40).map(d => {
          const link = d.stake ? `https://cardanoscan.io/stakekey/${d.stake}` : `${COIN().ex ? COIN().ex.addr : '#'}${d.addr}`;
          const short = x => esc(x.slice(0, 14) + '…' + x.slice(-6));
          const lbl = d.script ? short(d.addr) + ' <span class="pill warn">chytrý kontrakt – DEX/DeFi</span>'
            : d.stake ? short(d.stake) : short(d.addr || '') + (isADA() ? ' <span class="mut small">(adresa bez stake – často burza)</span>' : '');
          const kd = Object.entries(d.kinds).map(([k, n]) => `${KIND[k] || k} ${n}×`).join(', ');
          const done = d.ids.every(id => OVR()[id] && OVR()[id].kind);
          return `<tr style="${done ? 'opacity:.55' : ''}"><td><a href="${esc(link)}" target="_blank" rel="noopener" class="small">${lbl}</a><div class="small mut">${esc(kd)}</div></td><td class="n">${d.count}</td><td class="n">${N(d.ada)}</td><td class="small">${DK(d.first)}${d.first !== d.last ? ' – ' + DK(d.last) : ''}</td>
          <td>${d.stake && !d.script ? `<button class="btn small" data-addstake="${esc(d.stake)}">Moje peněženka</button> ` : ''}${!isADA() && COIN().chain && d.addr && !d.script ? `<button class="btn small" data-addsrc="${esc(d.addr)}">Moje peněženka</button> ` : ''}<button class="btn sec small" data-destkind="sell" data-dest="${esc(d.key)}">Burza/prodej</button> <button class="btn sec small" data-destkind="gift" data-dest="${esc(d.key)}">Ztráta/dar</button> <button class="btn sec small" data-destkind="" data-dest="${esc(d.key)}">Zrušit</button></td></tr>`;
        }).join('')}</table></div>` : '<span class="mut">Příjemci se zjistí při Aktualizovat.</span>'}
        <p class="small mut">Dokud příjemce neoznačíš, bere se to jako úbytek bez příjmu (evidence pak sedí se zůstatkem). ${isADA() ? 'Odkaz otevře příjemce na Cardanoscanu. „Moje peněženka“ přidá stake adresu (převody se pak vyruší).' : `Odkaz otevře příjemce v exploreru. „Moje peněženka“ přidá adresu mezi zdroje ${SYM} (převody se pak vyruší).`} „Burza/prodej“ označí všechny transakce tomuto příjemci jako prodej za tržní cenu v den odeslání – patří sem i směna za jinou kryptoměnu (úplatný převod). „Ztráta/dar“ jako úbytek bez příjmu (scam, ztracené ${SYM}, dar).</p></div>`;
    }
    h += `<p class="small mut">Poslední aktualizace: ${state.lastSync ? new Date(state.lastSync).toLocaleString('cs-CZ') : 'zatím ne'} · ${Platform.name} · v${C.VERSION}${R.duplicates ? ` · vyřazeno ${R.duplicates} duplicitních řádků z exportů` : ''}</p>`;
    return h;
  }

  const DONATE_BUILTIN = 'addr1q9fwf8s2mp3tea20l0p483staa2f9x4qk7l9zjqm8ka40gyweffndrftjdln9tk9nmmgwx0rys2svjfeen36xjkxhgjqp6nlxa';
  /* GitHub repozitář appky (účet/název) – kontrola nové verze a aktuální donate adresy. Prázdné = vypnuto. */
  const REPO = 'michalnet17/krypto-sprava';
  const vnum = v => String(v || '0').replace(/^v/i, '').split('.').slice(0, 3).map(x => parseInt(x, 10) || 0).reduce((a, x) => a * 1000 + x, 0);
  /** donate adresa: z GitHubu (jen platná ADA adresa), jinak zabudovaná */
  const donateAddr = () => { const d = state.update && state.update.donate; return d && C.bech32Valid(d, 'addr') ? d : DONATE_BUILTIN; };
  const DONATE_BTC_BUILTIN = 'bc1qhxh9aucufsmh9f7qjwhvrkl9jn3umgzsw7dnwn';
  const donateBtc = () => { const d = state.update && state.update.donateBtc; return d && /^bc1q/.test(d) && C.bech32Valid(d, 'bc') ? d : DONATE_BTC_BUILTIN; };
  const qrImg = (txt, alt) => { try { const q = qrcode(0, 'M'); q.addData(txt); q.make(); return `<div class="donateqr" role="img" aria-label="${esc(alt)}">${q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}</div>`; } catch (e) { return ''; } };
  /** web/zmeny.js (místní i stažený text) → [{v, date, items}], nejnovější první */
  function parseChanges(txt) {
    const out = [];
    for (const l of String(txt || '').split(/\r?\n/)) {
      const h = /^## (\d+\.\d+\.\d+)(?: \(([^)]*)\))?/.exec(l);
      if (h) out.push({ v: h[1], date: h[2] || '', items: [] }); else if (/^- /.test(l) && out.length) out[out.length - 1].items.push(l.slice(2).trim());
    }
    return out.filter(x => x.items.length).sort((a, b) => vnum(b.v) - vnum(a.v));
  }
  const changeList = list => list.map(x => `<div class="zm"><b>${esc(x.v)}</b>${x.date ? ` <span class="small mut">${esc(x.date)}</span>` : ''}<ul>${x.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('');
  async function checkUpdate(force) {
    if (!REPO || state.settings.updateCheck === false) return;
    const u = state.update = state.update || {};
    if (!force && u.at && Date.now() - u.at < 3600000) return showUpdate();   // nejvýš 1× za hodinu
    try {
      const r = await Platform.http('GET', `https://api.github.com/repos/${REPO}/releases/latest`, null, { 'Accept': 'application/vnd.github+json' });
      if (r.ok && r.status === 200) {
        const j = JSON.parse(r.body || '{}');
        if (j.tag_name && !j.draft && !j.prerelease) {
          Object.assign(u, { latest: String(j.tag_name).replace(/^v/i, ''), url: /^https:\/\/github\.com\//.test(j.html_url || '') ? j.html_url : `https://github.com/${REPO}/releases/latest`, notes: String(j.body || '').slice(0, 600), name: String(j.name || '') });
          const apk = (j.assets || []).find(a => /\.apk$/i.test(a.name || '') && /^sha256:[0-9a-f]{64}$/i.test(a.digest || ''));
          u.apk = apk ? { url: String(apk.browser_download_url || ''), digest: String(apk.digest) } : null;
        }
      }
      const d = await Platform.http('GET', `https://raw.githubusercontent.com/${REPO}/main/donate.json`, null, {});
      if (d.ok && d.status === 200) { try { const j = JSON.parse(d.body || '{}'); const a = String(j.ada || '').trim(), b = String(j.btc || '').trim(); u.donate = C.bech32Valid(a, 'addr') ? a : null; u.donateBtc = /^bc1q/.test(b) && C.bech32Valid(b, 'bc') ? b : null; } catch (e) { /* ponech poslední */ } }
      if (u.latest && vnum(u.latest) > vnum(C.VERSION)) {   // co přibylo od verze, kterou uživatel má
        const z = await Platform.http('GET', `https://raw.githubusercontent.com/${REPO}/main/web/zmeny.js`, null, {});
        const news = z.ok && z.status === 200 ? parseChanges(z.body).filter(x => vnum(x.v) > vnum(C.VERSION) && vnum(x.v) <= vnum(u.latest)) : [];
        u.news = news.some(x => x.v === u.latest) ? { v: u.latest, list: news.slice(0, 30) } : null;
      } else u.news = null;
      u.at = Date.now(); await save();
      if (force) status(u.latest && vnum(u.latest) > vnum(C.VERSION) ? `Je dostupná nová verze ${u.latest}.` : `Máš aktuální verzi (${C.VERSION}).`);
    } catch (e) { if (force) status('Kontrola verze selhala: ' + e.message, true); }
    showUpdate();
  }
  function showUpdate() {
    const bar = document.getElementById('updBar'), u = state.update || {};
    const on = REPO && state.settings.updateCheck !== false && u.latest && vnum(u.latest) > vnum(C.VERSION) && u.dismissed !== u.latest;
    bar.classList.toggle('hidden', !on); if (!on) return;
    const first = (u.notes || '').split(/\r?\n/).map(x => x.replace(/^[#*\-\s]+/, '').trim()).filter(x => x && !/full changelog/i.test(x)).slice(0, 5);
    const news = u.news && u.news.v === u.latest ? u.news.list.filter(x => vnum(x.v) > vnum(C.VERSION)) : first.length ? [{ v: u.latest, items: first }] : [];
    bar.innerHTML = `<b>Je dostupná nová verze ${esc(u.latest)}</b> (máš ${esc(C.VERSION)})
      ${selfUpd ? `<button class="btn small" id="updInstall">${Platform.isAndroid ? 'Stáhnout a nainstalovat' : 'Aktualizovat teď'}</button> <a class="btn sec small" href="${esc(u.url)}" target="_blank" rel="noopener">Stránka vydání</a>`
        : `<a class="btn small" href="${esc(u.url)}" target="_blank" rel="noopener">Stáhnout</a>`} <button class="btn sec small" id="updLater">Později</button>${news.length ? `<div class="upd-news"><div class="small"><b>Co je nového</b></div>${changeList(news)}</div>` : ''}`;
  }
  let selfUpd = false, updBusy = false;
  Platform.canSelfUpdate().then(v => { selfUpd = !!v; if (state) showUpdate(); }).catch(() => {});
  window.__updProgress = pct => { if (updBusy) status(`Stahuji aktualizaci… ${pct} %`); };
  window.__updEvent = (kind, msg) => {
    updBusy = false;
    if (kind === 'done') status('Aktualizace nainstalována.');
    else if (kind === 'aborted') status('Instalace aktualizace zrušena.');
    else status('Instalace aktualizace selhala: ' + msg, true);
  };
  async function selfUpdate() {
    if (updBusy) return; updBusy = true;
    try {
      if (Platform.isAndroid) {
        let u = state.update || {};
        if (!u.apk) { await checkUpdate(true); u = state.update || {}; }
        if (!u.apk || !u.apk.url) { updBusy = false; return status('Ve vydání jsem nenašel APK s otiskem – použij „Stránka vydání“.', true); }
        status('Stahuji aktualizaci…');
        const r = await Platform.updateApk(u.apk.url, u.apk.digest);
        if (r.step === 'perm') { updBusy = false; return status('Povol v otevřeném nastavení „Instalovat neznámé aplikace“ pro Krypto správu, vrať se zpět a klikni znovu na „Stáhnout a nainstalovat“.', true); }
        if (!r.ok) { updBusy = false; return status('Aktualizace selhala: ' + r.msg, true); }
        status('Staženo a ověřeno – potvrď instalaci v okně Androidu.');   // dokončení ohlásí __updEvent
        return;
      }
      const before = await Platform.ping();
      status('Stahuji a instaluji aktualizaci… (může to trvat i minutu)');
      const j = await Platform.updatePc();
      if (!j.ok) { updBusy = false; return status('Aktualizace selhala: ' + (j.error || '?'), true); }
      if (j.same) { updBusy = false; return status(`Máš aktuální verzi (${C.VERSION}).`); }
      status(`Nainstalována verze ${j.version}${j.skipped && j.skipped.length ? ' (nepřepsáno: ' + j.skipped.join(', ') + ')' : ''} – restartuji appku…`);
      let down = false; const t0 = Date.now();
      while (Date.now() - t0 < 40000) {
        await new Promise(r => setTimeout(r, 1000));
        const p = await Platform.ping();
        if (!p) { down = true; continue; }
        if (down || (before && p.version !== before.version)) { location.reload(); return; }
      }
      updBusy = false;
      status('Nová verze je nahraná, ale appka se sama nespustila – zavři její okno a spusť ji znovu.', true);
    } catch (e) { updBusy = false; status('Aktualizace selhala: ' + e.message, true); }
  }
  /** tokeny na ADA peněženkách (bez NFT) s cenou z CoinGecko */
  function adaTokens() {
    const ch = state.chain || {}, meta = state.tokenMeta || {}, tp = state.tokenPrices || {};
    const fung = {}, nft = {};
    for (const a of ch.assets || []) {
      const key = a.policy + '.' + a.name;
      if (a.qty === 1 && !a.dec) { nft[a.policy] = (nft[a.policy] || 0) + 1; continue; }
      const f = fung[key] = fung[key] || { key, fp: a.fp, dec: a.dec, qty: 0 }; f.qty += a.qty;
    }
    const list = Object.values(fung).map(f => {
      const lt = LV && LV.tok[f.key], p0 = tp[f.key] || {};
      const m = meta[f.key] || {}, p = lt && lt.at >= (p0.at || 0) - 120000 ? Object.assign({}, p0, { usd: lt.usd }) : p0;
      const dec = m.decimals != null ? m.decimals : f.dec;
      const amount = f.qty / Math.pow(10, dec || 0);
      const parts = C.tokenParts(f.key, f.qty, { [f.key]: dec || 0 });
      const name = m.ticker || p.symbol || parts.name;
      const usd = p.usd != null ? amount * p.usd : null;
      return { f, m, p, dec, amount, amountTxt: parts.amount, name, full: m.name || '', usd };
    }).sort((a, b) => (b.usd || 0) - (a.usd || 0) || b.amount - a.amount);
    const tokUsd = list.reduce((a, t) => a + (t.usd || 0), 0);
    const nftCount = Object.values(nft).reduce((a, n) => a + n, 0);
    return { list, tokUsd, nftCount, nft };
  }
  /** kde mince leží: peněženky, staking, burzy (množství) */
  function locations(sym) {
    const r = ALL && ALL.R[sym]; if (!r) return [];
    const s = r.summary, c = COINS[sym] || {}, out = [];
    if (sym === 'ADA') {
      const per = (state.chain && state.chain.info && state.chain.info.perStake) || {};
      for (const [st, b] of Object.entries(per)) out.push({ label: 'Peněženka', addr: st, qty: b.total, kind: 'wallet' });
    } else {
      const cd = (state.coinData || {})[sym], chn = chainFor(sym);
      if (cd && cd.chain && chn.bal != null) {
        const stk = cd.chain.stakeBal ? Object.values(cd.chain.stakeBal).reduce((a, v) => a + v, 0) / Math.pow(10, cd.chain.dec || 9) : 0;
        if (chn.bal - stk > 1e-12) out.push({ label: 'Peněženka', qty: chn.bal - stk, kind: 'wallet' });
        if (stk > 0) out.push({ label: 'Staking', qty: stk, kind: 'stake' });
      }
    }
    for (const [k, v] of Object.entries(s.exchanges || {})) if (v > Math.max(c.minAmt || 0, 1e-8)) out.push({ label: k, qty: v, kind: 'exchange' });
    return out;
  }
  /** moje adresy pro export: zdroje, stake adresy, použité adresy se zůstatkem (detail = jen do CSV) */
  function myAddresses(sym) {
    const out = [];
    if (sym === 'ADA') {
      const ch = state.chain || {}, per = (ch.info && ch.info.perStake) || {};
      for (const st of state.settings.stakeAddresses || []) out.push({ type: 'stake adresa', addr: st, bal: per[st] ? per[st].total : null, note: per[st] && per[st].pool ? 'pool ' + per[st].pool.slice(0, 12) + '…' : '' });
      for (const [st, list] of Object.entries(ch.addresses || {})) for (const a of list) out.push({ type: 'platební adresa', addr: a, bal: null, note: 'pod ' + st.slice(0, 10) + '…', detail: true });
      return out;
    }
    const cd = (state.coinData || {})[sym]; if (!cd) return out;
    const ch = cd.chain || {}, dec = Math.pow(10, ch.dec || 8);
    for (const src of cd.settings.sources || []) out.push({ type: /^[xyz]pub/i.test(src) ? 'xpub (celý účet)' : 'adresa', addr: src, bal: ch.addrs && !Array.isArray(ch.addrs) && ch.addrs[src] && ch.addrs[src].bal != null ? ch.addrs[src].bal / dec : (sym !== 'BTC' && (cd.settings.sources || []).length === 1 ? ch.walletBal != null ? ch.walletBal : ch.balance : null) });
    if (sym === 'BTC' && ch.addrs) for (const [a, v] of Object.entries(ch.addrs)) if (v.src === 'xpub' && v.used) out.push({ type: v.chain ? 'adresa (drobné)' : 'adresa (příjem)', addr: a, bal: (v.bal || 0) / dec, note: `#${v.idx}`, detail: !v.bal });
    for (const a of ch.stakeAccts || []) out.push({ type: 'stake účet', addr: a, bal: ch.stakeBal && ch.stakeBal[a] != null ? ch.stakeBal[a] / 1e9 : null });
    return out;
  }
  function exportCtx() {
    return { state, ALL, COINS, KIND, FLOW, locations, adaTokens, addresses: myAddresses,
      overrides: sym => sym === 'ADA' ? state.overrides : CD(sym).overrides,
      save, status, saveFile: (n, m, c) => Platform.saveFile(n, m, c), printHtml: (h, t) => Platform.printHtml(h, t) };
  }
  /** grafy (koláče) – složení portfolia */
  /* ---------- tokeny na sítích (ADA, ETH, SOL) pro přehled ---------- */
  const TOK_MIN_CZK = 10;
  /** stav načtení tokenů ETH/SOL (proč tam nic není) */
  function tokStatus() {
    const out = [];
    for (const net of ['ETH', 'SOL']) {
      const cd = (state.coinData || {})[net]; if (!cd || !(cd.settings.sources || []).length) continue;
      const ch = cd.chain || {};
      if (ch.tokErr) out.push(`${net}: tokeny se nepodařilo načíst (${ch.tokErr}) – zkus Aktualizovat znovu, případně pošli log přes Nahlásit chybu`);
      else if (!ch.tokens) out.push(`${net}: tokeny zatím nenačtené – dej Aktualizovat`);
      else if (!ch.tokens.length) out.push(`${net}: na tvých adresách nejsou žádné tokeny`);
    }
    return out;
  }
  function netTokens() {
    const S = state.settings, hid = S.hiddenTokens || {}, rUsd = RATES().usd, rows = [];
    const ch = state.chain;
    let TL = {}; try { TL = ch ? C.tokenLots(ch, Date.now()) : {}; } catch (e) { TL = {}; }
    for (const t of adaTokens().list) {
      const tl = TL[t.f.key]; let old = null, young = null;
      if (tl && tl.lots && tl.lots.length) { old = !tl.allFree ? t.amount : Math.min(t.amount, (tl.exemptQty || 0) / Math.pow(10, t.dec || 0)); young = Math.max(0, t.amount - old); }
      rows.push({ net: 'ADA', id: 'ADA:' + t.f.key, sym: t.name, name: t.full, qty: t.amount, dp: t.dec ? 2 : 0, usd: t.p.usd != null ? t.p.usd : null, val: t.usd,
        icon: t.p.image || (t.m.logo ? 'data:image/png;base64,' + t.m.logo : ''), scam: false, where: 'peněženka ADA', old, young });
    }
    for (const net of ['ETH', 'SOL']) {
      const cd = (state.coinData || {})[net], toks = cd && cd.chain && cd.chain.tokens; if (!toks || !(cd.settings.sources || []).length) continue;
      const agg = {};
      for (const t of toks) {
        const k = net + ':' + t.id, a = agg[k] = agg[k] || { net, id: k, sym: t.sym, name: t.name, qty: 0, dp: Math.min(6, t.dec || 0), usd: t.usd, icon: /^https:\/\//.test(t.icon || '') ? t.icon : '', scam: !!t.scam, at: new Set() };
        a.qty += t.qty; a.at.add(t.at);
      }
      for (const a of Object.values(agg)) rows.push(Object.assign(a, { val: a.usd != null ? a.qty * a.usd : null, where: [...a.at].map(x => x.slice(0, 6) + '…' + x.slice(-4)).join(', '), old: null, young: null }));
    }
    for (const x of rows) {
      const czk = x.val != null && rUsd ? x.val * rUsd : null;
      x.manual = !!hid[x.id];
      x.why = x.manual ? 'skryto ručně' : x.scam ? 'označen jako podvodný' : x.usd == null ? 'bez ceny' : czk != null && czk < TOK_MIN_CZK ? 'pod 10 Kč' : '';
      x.hidden = !!x.why;
    }
    return rows.sort((a, b) => (b.val || 0) - (a.val || 0) || a.sym.localeCompare(b.sym));
  }

  function chartsCard(syms, toks, extra) {
    if (!window.Report) return '';
    const usdCzk = (ALL.R.ADA || R).summary.usdCzk;
    const byCoin = [], byPlace = {}, age = { old: 0, young: 0 };
    for (const sym of syms) {
      const r = ALL.R[sym]; if (!r) continue;
      const p = r.summary.priceCzk; if (p == null) continue;
      const loc = locations(sym), q = loc.reduce((a, l) => a + l.qty, 0);
      if (q * p > 0.5) byCoin.push({ label: sym, value: q * p, key: sym });
      for (const l of loc) { const k = l.kind === 'exchange' ? l.label : l.kind === 'stake' ? 'Staking' : 'Peněženky'; byPlace[k] = (byPlace[k] || 0) + l.qty * p; }
      age.old += r.summary.oldAda * p; age.young += r.summary.youngAda * p;
    }
    if (toks) {
      if (usdCzk) for (const net of ['ADA', 'ETH', 'SOL']) {
        const ts = toks.filter(t => t.net === net && t.val != null), v = ts.reduce((a, t) => a + t.val, 0) * usdCzk;
        if (v > 0.5) { byCoin.push({ label: `Tokeny (${net})`, value: v, key: 'TOK' + net }); byPlace['Peněženky'] = (byPlace['Peněženky'] || 0) + v; }
        for (const t of ts) if (t.old != null && t.usd != null) { age.old += t.old * t.usd * usdCzk; age.young += t.young * t.usd * usdCzk; }
      }
    } else if (syms.includes('ADA')) { const t = adaTokens(); if (t.tokUsd && usdCzk) { byCoin.push({ label: 'Tokeny (ADA)', value: t.tokUsd * usdCzk, key: 'TOK' }); byPlace['Peněženky'] = (byPlace['Peněženky'] || 0) + t.tokUsd * usdCzk; } }
    const fmt = v => MK(v);
    const parts = [];
    if (syms.length > 1 && byCoin.length) parts.push(Report.donut(byCoin, { title: 'Podle mincí', fmt }));
    const pl = Object.entries(byPlace).filter(([, v]) => v > 0.5).map(([label, value]) => ({ label, value }));
    if (pl.length) parts.push(Report.donut(pl, { title: 'Kde to je', fmt }));
    if (age.old + age.young > 0.5) parts.push(Report.donut([{ label: 'Drženo > 3 roky', value: age.old, color: '#22c55e' }, { label: 'Drženo ≤ 3 roky', value: age.young, color: '#f59e0b' }], { title: 'Časový test', fmt }));
    if (extra) parts.push(`<div class="rchart">${extra}</div>`);
    return parts.length ? `<div class="card"><h3>Grafy portfolia</h3><div class="charts">${parts.join('')}</div><div class="small mut">Hodnoty v ${CURL[CUR()]} podle aktuální ceny. ${toks ? 'Tokeny jen ty zobrazené v přehledu.' : 'Tokeny ADA jen ty, u kterých je známá cena.'}</div></div>` : '';
  }

  /* ---------- vývoj hodnoty (kreslí web/graf.js, data počítá AdaCore.history) ---------- */
  let HC = null;
  /** data grafu: spočítají se jednou pro každý výpočet evidence, dnešní bod jde podle živé ceny */
  function histData() {
    if (!ALL || !window.Graf) return null;
    const cur = CUR(), k = SYM + cur, syms = (SYM === 'ALL' ? ALL.syms : [SYM]).filter(x => ALL.R[x]);
    if (!HC || HC.all !== ALL) HC = { all: ALL };
    if (HC[k] === undefined) HC[k] = C.history(syms.map(sym => ({ sym, hist: ALL.R[sym].hist, prices: pricesFor(sym) })), R.today, cur);
    const H = HC[k]; if (!H) return null;
    const r = RATES(), f = cur === 'USD' ? 1 : !r.usd ? null : cur === 'EUR' ? (r.eur ? r.usd / r.eur : null) : r.usd, S = syms.map(x => ALL.R[x].summary).filter(s => s.total > 1e-9);
    if (f && S.every(s => s.priceUsd != null)) H.val[H.val.length - 1] = S.reduce((a, s) => a + s.total * s.priceUsd * f, 0);
    return H;
  }
  const HF = v => CUR() === 'USD' ? U(v) : CUR() === 'EUR' ? E(v) : K(v);
  const histOpt = () => ({ range: state.settings.histRange || 'vse', W: ui.hw || Math.max(280, Math.min(1780, window.innerWidth - (PCW() ? 236 : 0) - 60)), HT: PCW() ? 290 : 220, fmt: HF });
  function histPlot() {
    const H = histData(), o = histOpt(); if (!H) return '';
    return Graf.svg(H, o) + `<div id="vhOv">${ui.hx != null ? Graf.over(H, o, ui.hx) : ''}</div>`;
  }
  function histCard(tokUsd) {
    const H = histData(); if (!H || H.days.length < 3 || !H.val.some(v => v > 0)) return '';
    const range = histOpt().range, last = H.days.length - 1, est = H.est[last] > 0.5;
    const gaps = Object.entries(H.gaps).map(([sym, d]) => d === H.days[last] ? `${esc(sym)} nemá cenu, v grafu chybí` : `u ${esc(sym)} nejsou ceny do ${DK(d)}, do té doby je v grafu za nulu`);
    return `<div class="card vh-card"><div class="vh-h"><h3>Vývoj hodnoty</h3><div class="vh-r" role="group" aria-label="Období">${Graf.RANGES.filter(r => !r[2] || r[2] < last).map(([k, l]) => `<button class="btn sec small${k === range ? ' on' : ''}" data-hr="${k}" aria-pressed="${k === range}">${l}</button>`).join('')}</div></div>
      <div class="vh-l"><span><i class="vh-k"></i>Hodnota (${CURL[CUR()]})</span><span><i class="vh-k net"></i>Čistý vklad = nákupy − prodeje</span></div>
      <div id="vh" class="vh" tabindex="0" role="group" aria-label="Graf vývoje hodnoty, šipkami vlevo a vpravo projdeš jednotlivé dny">${histPlot()}</div>
      <details class="vh-t"><summary class="small">Čísla po letech</summary><div class="tw"><table><tr><th>Konec roku</th><th class="n">Hodnota</th><th class="n">Čistý vklad</th>${est ? '<th class="n">Příchozí bez nákupu</th>' : ''}<th class="n">Zisk</th></tr>
        ${Graf.years(H).map(y => `<tr><td class="nomask">${y.today ? 'dnes' : y.year}</td><td class="n">${HF(y.val)}</td><td class="n">${HF(y.net)}</td>${est ? `<td class="n">${HF(y.est)}</td>` : ''}<td class="n ${CLS(y.gain)}">${SG(y.gain, HF)}</td></tr>`).join('')}</table></div></details>
      <div class="small mut">Hodnota = kolik mincí jsi ten den podle evidence měl × cena toho dne.${tokUsd ? ' Bez tokenů na sítích.' : ''}${CUR() !== 'CZK' ? ' Vklady jsou přepočtené kurzem dne nákupu, proto se můžou trochu lišit od čísel nahoře.' : ''}${gaps.length ? ' Pozor: ' + gaps.join('; ') + '.' : ''}</div></div>`;
  }
  /** graf přesně na šířku karty (písmo se nezmenšuje) */
  function fitHist() { const e = document.getElementById('vh'), w = e ? Math.floor(e.clientWidth) : 0; if (w > 100 && w !== ui.hw) { ui.hw = w; setHTML(e, histPlot(), true); } }
  window.addEventListener('resize', fitHist);
  /** ukázat čísla pro den i (null = schovat) */
  function histAt(i) { const el = document.getElementById('vhOv'), H = el && histData(); if (!H || i === ui.hx) return; ui.hx = i; setHTML(el, i == null ? '' : Graf.over(H, histOpt(), i), true); }
  const histPt = ev => { const el = ev.target && ev.target.closest && ev.target.closest('#vh'), H = el && histData(); return H ? Graf.index(H, histOpt(), ev.clientX - el.getBoundingClientRect().left) : null; };
  document.addEventListener('pointermove', ev => { if (drag) return; const i = histPt(ev); if (i != null) histAt(i); else if (ui.hx != null && ev.pointerType === 'mouse') histAt(null); });
  document.addEventListener('pointerdown', ev => { const i = histPt(ev); if (i != null || ui.hx != null) histAt(i); });
  document.addEventListener('keydown', ev => {
    if (!ev.target || ev.target.id !== 'vh') return;
    const H = histData(); if (!H) return; const last = H.days.length - 1, cur = ui.hx != null ? ui.hx : last, st = ev.shiftKey ? 30 : 1;
    const i = { ArrowLeft: Math.max(Graf.first(H, histOpt().range), cur - st), ArrowRight: Math.min(last, cur + st), Home: Graf.first(H, histOpt().range), End: last, Escape: null }[ev.key];
    if (i === undefined) return; ev.preventDefault(); histAt(i);
  });

  /* ---------- kalkulačka prodeje: jen počítá, nic neukládá ---------- */
  const numIn = v => { const x = parseFloat(String(v == null ? '' : v).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')); return isFinite(x) ? x : null; };
  const simSyms = () => ALL.syms.filter(x => ALL.R[x].summary.total > 1e-9).sort((a, b) => (coinValUsd(b) || 0) - (coinValUsd(a) || 0));
  const simSym = () => SYM !== 'ALL' ? SYM : simSyms().includes(ui.simSym) ? ui.simSym : simSyms()[0];
  function simRes(sym) {
    const r = ALL.R[sym], o = ui.sim[sym] || {}, day = o.day && o.day > r.today ? o.day : r.today, year = +day.slice(0, 4), own = numIn(o.price);
    let used = +((state.settings.otherCryptoIncome || {})[year] || 0), prev = 0;   // limit i zisk se počítají za všechny mince dohromady
    for (const x of ALL.syms) { const y = ALL.R[x].years[year]; if (y) { used += y.limitIncome; prev += y.incomeNon - y.costNon; } }
    const price = own > 0 ? own : r.summary.priceCzk;
    return Object.assign(C.simSale(r, numIn(o.qty) || 0, { day, priceCzk: price, limitUsed: used, prevGain: prev }), { price, year, used });
  }
  function simOut(sym) {
    const c = COINS[sym] || {}, x = simRes(sym), dp = c.dp != null ? c.dp : 4, q = v => `<span class="amt">${C.fmtN(v, dp)}</span> ${esc(c.sy || sym)}`, lim = state.settings.limitCzk;
    if (!(x.price > 0)) return '<div class="small warn">Chybí cena – zadej ji, nebo dej Aktualizovat.</div>';
    if (!(x.qty > 0)) return `<div class="small mut">Bez daně můžeš${x.day > R.today ? ' k tomu dni' : ' teď'} prodat nejvýš <b>${q(x.freeMax)}</b> (${K(x.freeMax * x.price)}).</div>`;
    const tax = x.taxable > 0.5 ? x.taxable * 0.15 : 0;
    return `<div class="sim-v">${tax ? `<span class="pill warn">daň asi ${K(tax)}</span>` : '<span class="pill ok">bez daně</span>'} <b>dostaneš ${K(x.income)}</b> <span class="small mut">před poplatkem burzy</span></div>
      ${x.missing > Math.pow(10, -dp) ? `<div class="small warn">Tolik nemáš – počítám s celým zůstatkem ${q(x.qty)}.</div>` : ''}
      <table><tr><td>Drženo přes 3 roky (osvobozeno)</td><td class="n ok">${q(x.qtyEx)}</td><td class="n">${K(x.incomeEx)}</td></tr>
      <tr><td>Mladší než 3 roky${x.qtyYoung > 0 ? `<div class="small mut">pořízeno za ${K(x.costYoung)}, ${x.incomeYoung >= x.costYoung ? 'zisk' : 'ztráta'} ${K(Math.abs(x.incomeYoung - x.costYoung))}</div>` : ''}</td><td class="n warn">${q(x.qtyYoung)}</td><td class="n">${K(x.incomeYoung)}</td></tr>
      <tr><td>Limit ${K(lim)} za rok <span class="nomask">${x.year}</span> po prodeji</td><td class="n">${x.within ? '<span class="pill ok">v limitu</span>' : tax ? '<span class="pill bad">překročen</span>' : '<span class="pill">překročen, nevadí</span>'}</td><td class="n">${K(x.limitAfter)}</td></tr>
      <tr><td>Zdanitelný zisk navíc</td><td></td><td class="n">${K(Math.max(0, x.taxable))}</td></tr></table>
      ${tax ? `<div class="small" style="margin-top:6px">Bez daně je nejvýš <b>${q(x.freeMax)}</b>${x.allFrom && x.allFrom > x.day ? `, celé tohle množství od <b>${DK(x.allFrom)}</b> (všechno přes 3 roky)` : ''}. Limit se od ledna počítá znovu.</div>` : x.within ? '' : `<div class="small mut" style="margin-top:6px">Tenhle prodej je bez daně i nad limitem. Další prodej mladších mincí v tom roce už by se ale danil.</div>`}`;
  }
  function simCard() {
    const sym = simSym(); if (!sym || !ALL.R[sym] || !(ALL.R[sym].summary.total > 1e-9)) return '';
    const o = ui.sim[sym] = ui.sim[sym] || {}, c = COINS[sym] || {}, r = ALL.R[sym], p = r.summary.priceCzk, dp = p != null ? pDec(p) : 2;
    return `<div class="card" id="simCard"><h3>Kalkulačka prodeje</h3><div class="sim">
      ${SYM === 'ALL' ? `<label><span>Mince</span><select id="simCoin">${simSyms().map(x => `<option${x === sym ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>` : ''}
      <label><span>Kolik ${esc(sym)} prodám</span><input type="text" inputmode="decimal" autocomplete="off" class="hidn" data-sim="qty" value="${esc(o.qty || '')}" placeholder="0"></label>
      <label><span>Kdy</span><input type="date" data-sim="day" min="${r.today}" value="${esc(o.day || r.today)}"></label>
      <label><span>Cena za 1 ${esc(sym)} v Kč</span><input type="text" inputmode="decimal" autocomplete="off" data-sim="price" value="${esc(o.price || '')}" placeholder="${p != null ? C.fmtN(p, dp) + ' (teď)' : ''}"></label></div>
      <div class="row2"><button class="btn sec small" data-simq="free">Nejvíc bez daně</button><button class="btn sec small" data-simq="old">Jen nad 3 roky</button><button class="btn sec small" data-simq="all">Všechno</button></div>
      <div id="simOut">${simOut(sym)}</div>
      <p class="small mut">Zkušební výpočet, nic se neukládá. Prodává se od nejstarších (FIFO), do limitu se počítají i tvoje dosavadní prodeje ostatních mincí v tom roce. Daň je orientačně 15 % ze zisku (u vysokých příjmů 23 %). Nejsem daňový poradce.</p></div>`;
  }

  /* ---------- průvodce příchozími bez dokladu ---------- */
  const INC_SMALL = 5, incSmall = e => isADA() ? e.qty <= INC_SMALL : e.valueCzk != null && e.valueCzk <= 100;
  const incSwap = e => !!(e.swap && e.swap.dir === 'tok2ada');
  function incLists() {
    const all = R.events.filter(e => e.rk === 'incoming' && !e.overridden && e.qty > 0), left = all.filter(e => !e.okd), rest = left.filter(e => !incSwap(e));
    return { left, done: all.length - left.length, swap: left.filter(incSwap), small: rest.filter(incSmall), big: rest.filter(e => !incSmall(e)).sort((a, b) => b.qty - a.qty) };
  }
  const incSum = a => `${a.length}× · ${N(a.reduce((x, e) => x + e.qty, 0))} ${SY}`;
  function incCard() {
    const L = incLists(); if (!L.left.length && !L.done) return '';
    const undo = ui.incUndo && ui.incUndo.sym === SYM ? ` <button class="btn sec small" id="incUndo">Vzít zpět poslední změnu</button>` : '';
    const again = L.done ? `<div class="small mut" style="margin-top:8px">Potvrzeno ${L.done}× <button class="btn sec small" id="incAgain">zrušit potvrzení</button></div>` : '';
    if (!L.left.length) return `<div class="card" id="incCard"><h3>Příchozí bez dokladu</h3><span class="pill ok">vše projité</span>${undo}${again}</div>`;
    const bulk = (a, k, t, why) => a.length ? `<div class="inc-g"><div><b>${t}</b> <span class="small mut">${incSum(a)}</span><div class="small mut">${why}</div></div><button class="btn small" data-incall="${k}">Potvrdit všechny (${a.length})</button></div>` : '';
    const show = ui.incAll ? L.big : L.big.slice(0, 8), ex = COIN().ex;
    const row = e => { const from = C.exemptFrom(e.acqDay), ok = R.today >= from, ed = ui.incEdit === e.id;
      return `<div class="inc-r"><div class="inc-m"><b>${N(e.qty)} ${SY}</b> <span class="nomask">${DK(e.day)}</span> <span class="pill ${ok ? 'ok' : 'warn'}">${ok ? 'přes 3 roky' : 'bez daně od ' + DK(from)}</span><div class="small mut">${e.valueCzk != null ? 'ten den ' + K(e.valueCzk) : 'bez ceny'}${e.tok ? ' · přišlo s tokenem' : ''}${e.hash && ex ? ` · <a class="mut" href="${ex.tx}${esc(e.hash)}" target="_blank" rel="noopener">transakce</a>` : ''}</div></div>
        <div class="inc-b"><button class="btn sec small" data-inc="ok" data-id="${esc(e.id)}">Nechat tak</button><button class="btn sec small${ed ? ' on' : ''}" data-inc="buy" data-id="${esc(e.id)}">Koupil jsem</button><button class="btn sec small" data-inc="income" data-id="${esc(e.id)}">Dostal jsem</button></div>
        ${ed ? `<div class="inc-f"><label><span>Datum nákupu</span><input type="date" id="incDay" max="${e.day}" value="${esc(e.day)}"></label><label><span>Zaplaceno Kč</span><input type="text" inputmode="decimal" autocomplete="off" id="incCzk" placeholder="${e.valueCzk != null ? 'nevím = tržní cena' : ''}"></label><button class="btn small" data-incsave="${esc(e.id)}">Uložit</button><button class="btn sec small" id="incCancel">Zrušit</button></div>` : ''}</div>`; };
    return `<div class="card" id="incCard"><h3>Příchozí bez dokladu</h3>
      <p class="small">Appka neví, kde se tyhle ${SYM} vzaly. Bere je jako nabyté v den příchodu za tehdejší cenu. Když tak zůstanou, stačí je potvrdit – <b>výpočet se tím nemění</b>, appka se jen přestane ptát. Zbývá ${incSum(L.left)}.${undo}</p>
      ${bulk(L.small, 'small', isADA() ? `Drobné do ${INC_SMALL} ${SY}` : 'Drobné do 100 Kč', isADA() ? 'většinou ADA, která přišla spolu s tokenem' : 'malé částky, které na daních skoro nic nezmění')}
      ${bulk(L.swap, 'swap', 'Směna tokenu za ' + SYM, 'nabyto v den směny – tak je to správně')}
      ${L.big.length ? `<div class="inc-g"><div><b>Větší, od největší</b> <span class="small mut">${incSum(L.big)}</span></div>${L.big.length > 1 ? `<button class="btn sec small" data-incall="big">Potvrdit všechny (${L.big.length})</button>` : ''}</div>${show.map(row).join('')}
      ${L.big.length > 8 ? `<button class="btn sec small" id="incMore" style="margin-top:8px">${ui.incAll ? 'ukázat jen 8 největších' : `ukázat všech ${L.big.length}`}</button>` : ''}
      <p class="small mut"><b>Koupil jsem</b> = zadáš den a cenu nákupu, 3 roky se počítají od něj a částka přibude do čistého vkladu. <b>Dostal jsem</b> = dar, odměna nebo airdrop; pozor, to může být příjem k danění a appka ho do daní nepočítá. Přišlo to z tvé jiné peněženky nebo burzy? Přidej ji radši v Nastavení, převod se spáruje sám.</p>` : ''}${again}</div>`;
  }
  /** co změna udělala s daněmi a časovým testem (aby se nic nezměnilo potichu) */
  const taxSnap = () => { const y = {}; for (const x of ALL.syms) for (const o of Object.values(ALL.R[x].years)) y[o.year] = (y[o.year] || 0) + (o.taxableSales || 0); return { old: R.summary.oldAda, y }; };
  function taxDiff(a, b) {
    const t = []; if (Math.abs(a.old - b.old) > Math.max(COIN().minAmt / 100, 1e-8)) t.push(`přes 3 roky ${N(a.old)} ${SY} → ${N(b.old)} ${SY}`);
    for (const k of new Set([...Object.keys(a.y), ...Object.keys(b.y)])) if (Math.abs((a.y[k] || 0) - (b.y[k] || 0)) > 0.5) t.push(`zdanitelný zisk za rok ${k}: ${K(a.y[k] || 0)} → ${K(b.y[k] || 0)}`);
    return t.length ? 'Změnilo se: ' + t.join('; ') + '.' : 'Na daních ani na časovém testu se nic nezměnilo.';
  }
  async function incSet(ids, patch, msg) {
    const a = taxSnap(), old = ids.map(id => [id, OVR()[id] ? Object.assign({}, OVR()[id]) : null]);
    for (const id of ids) setOv(id, Object.assign({}, OVR()[id], patch));
    ui.incUndo = { sym: SYM, old }; ui.incEdit = null;
    await save(); render(); status(msg + ' ' + taxDiff(a, taxSnap())); if (hideAmt) maskAmounts($('#status'));
  }

  /* ---------- Portfolio (vždy nahoře na Přehledu) ---------- */
  function vPortfolio(s) {
    if (!isADA()) {
      const cd = CD(), rows = [];
      if (cd.chain && cd.chain.balance != null) {
        const stk = cd.chain.stakeBal ? Object.values(cd.chain.stakeBal).reduce((a, v) => a + v, 0) / Math.pow(10, cd.chain.dec || 9) : 0;
        if (stk > 0) { rows.push([`Peněženka (blockchain)`, cd.chain.balance - stk]); rows.push([`Stakováno <span class="small mut">(${cd.chain.stakeAccts.length} stake účtů, vč. odměn)</span>`, stk]); }
        else rows.push([`Peněženka (blockchain)`, cd.chain.balance]);
      }
      for (const [k, v] of Object.entries(s.exchanges || {})) if (v > Math.max(COIN().minAmt, 1e-8)) rows.push([`Burza ${esc(k)} <span class="small mut">(podle exportu)</span>`, v]);
      const tot = rows.reduce((a, r) => a + r[1], 0);
      return `<div class="card"><h3>Portfolio ${esc(SYM)}</h3><table>${rows.map(r => `<tr><td>${r[0]}</td><td class="n">${N(r[1])} ${SY}</td><td class="n">${MA(r[1])}</td></tr>`).join('') || `<tr><td class="mut">Zadej v Nastavení adresy/xpub nebo nahraj exporty z burz a klikni Aktualizovat.</td></tr>`}
        ${rows.length ? `<tr><td><b>Celkem ${esc(SYM)}</b></td><td class="n"><b>${N(tot)} ${SY}</b></td><td class="n"><b>${MA(tot)}</b></td></tr>` : ''}</table>
        <div class="small mut" style="margin-top:6px">Cena ${esc(SYM)} ${PU(s.priceUsd)} (${PDAY(s)})</div></div>`;
    }
    const ch = state.chain || {}, per = (ch.info && ch.info.perStake) || {};
    const short = x => esc(x.slice(0, 12) + '…' + x.slice(-6));
    const rows = [];
    for (const [st, b] of Object.entries(per)) rows.push([`Peněženka <a href="https://cardanoscan.io/stakekey/${esc(st)}" target="_blank" rel="noopener">${short(st)}</a>${b.rewards > 0.01 ? ` <span class="small mut">(z toho nevybrané odměny ${N(b.rewards)} ${SY})</span>` : ''}`, b.total]);
    for (const [k, v] of Object.entries(s.exchanges || {})) if (v > 0.01) rows.push([`Burza ${esc(k)} <span class="small mut">(podle exportu)</span>`, v]);
    const tot = rows.reduce((a, r) => a + r[1], 0);
    // tokeny
    const { list, tokUsd, nftCount } = adaTokens();
    const adaUsd = s.priceUsd;
    const logo = t => {
      const srcs = [t.p.image, t.m.logo ? 'data:image/png;base64,' + t.m.logo : ''].filter(Boolean);
      if (!srcs.length) return `<span class="tlogo">${esc(t.name.slice(0, 2))}</span>`;
      return `<img class="tlogo" src="${esc(srcs[0])}" data-alt="${esc(srcs[1] || '')}" data-txt="${esc(t.name.slice(0, 2))}" alt="" loading="lazy" onerror="logoFail(this)">`;
    };
    const TL = C.tokenLots(ch, Date.now());
    const testCell = t => {
      const r = TL[t.f.key]; if (!r || !r.lots.length) return '<span class="mut small">–</span>';
      const amt = q => C.fmtN(q / Math.pow(10, t.dec || 0), t.dec ? 2 : 0);
      if (!r.allFree) return '<span class="pill ok">vše osvobozeno</span>' + (r.migratedFrom ? `<div class="small mut">výměna z ${esc(C.tokenParts(r.migratedFrom, 1, {}).name)} ${DK(r.migratedOn)}</div>` : '');
      const part = r.exemptQty > 0 ? `<span class="ok">${amt(r.exemptQty)} ✓</span> · ` : '';
      const mig = r.migratedFrom ? `<div class="small mut">výměna z ${esc(C.tokenParts(r.migratedFrom, 1, {}).name)} ${DK(r.migratedOn)} – původní data nabytí zachována</div>` : '';
      return `${part}<span class="warn">${r.exemptQty > 0 ? 'zbytek' : 'od'} ${r.exemptQty > 0 ? 'od ' : ''}${DK(r.nextFree)}</span>${r.nextFree !== r.allFree ? `<div class="small mut">vše od ${DK(r.allFree)} · nabyto ${DK(r.firstDay)} – ${DK(r.lastDay)}</div>` : `<div class="small mut">nabyto ${DK(r.firstDay)}</div>`}${mig}`;
    };
    const tokRows = list.map(t => `<tr><td>${logo(t)}<b>${esc(t.name)}</b>${t.full && t.full !== t.name ? ` <span class="small mut">${esc(t.full)}</span>` : ''}</td>
      <td class="n">${esc(t.amountTxt)}</td>
      <td class="n">${t.p.usd != null ? `${PU(t.p.usd)}${adaUsd ? `<div class="small mut">${N(t.p.usd / adaUsd, 6)} ${SY}</div>` : ''}` : '<span class="mut">–</span>'}</td>
      <td class="n">${t.usd != null ? `<b>${MU(t.usd)}</b>${adaUsd ? `<div class="small mut">${N(t.usd / adaUsd, 2)} ${SY}</div>` : ''}` : '<span class="mut">–</span>'}</td>
      <td class="small">${testCell(t)}</td>
      <td class="small hide-m">${t.f.fp ? `<a href="https://cardanoscan.io/token/${esc(t.f.fp)}" target="_blank" rel="noopener">detail</a>` : ''}</td></tr>`).join('');
    const adaTotUsd = adaUsd != null ? tot * adaUsd : null;
    return `<div class="card"><h3>Portfolio</h3>
      <table>${rows.map(r => `<tr><td>${r[0]}</td><td class="n">${N(r[1])} ${SY}</td><td class="n">${MA(r[1])}</td></tr>`).join('') || '<tr><td class="mut">Zadej stake adresu v Nastavení a klikni Aktualizovat.</td></tr>'}
      ${rows.length ? `<tr><td><b>Celkem ${SYM}</b></td><td class="n"><b>${N(tot)} ${SY}</b></td><td class="n"><b>${MA(tot)}</b></td></tr>` : ''}
      ${list.length ? `<tr><td>Tokeny (${list.length}${nftCount ? `, + ${nftCount} NFT` : ''})</td><td class="n">${adaUsd ? N(tokUsd / adaUsd, 2)+ ' ' + SY : ''}</td><td class="n">${MU(tokUsd)}</td></tr>
      <tr><td><b>Portfolio celkem</b></td><td class="n"><b>${adaUsd ? N(tot + tokUsd / adaUsd, 2)+ ' ' + SY : ''}</b></td><td class="n"><b>${adaTotUsd != null ? MU(adaTotUsd + tokUsd) : '–'}</b></td></tr>` : ''}</table>
      ${ch.assets ? `<details style="margin-top:8px" ${list.length && list.length <= 10 ? 'open' : ''}><summary><b>Tokeny: ${list.length}</b>${nftCount ? ` · NFT: ${nftCount}` : ''}</summary>
        ${list.length ? `<div class="tw" style="max-height:360px"><table><tr><th>Token</th><th class="n">Množství</th><th class="n">Cena</th><th class="n">Hodnota</th><th>3 roky (bez daně)</th><th class="hide-m"></th></tr>${tokRows}</table></div>
        <div class="small mut">Ceny tokenů: CoinGecko (USD, přepočet na Kč kurzem ČNB). Token bez ceny CoinGecko nezná. Časový test u tokenů: FIFO podle data, kdy token přišel (swap, airdrop). Výměnu tokenu vydavatelem (např. WMT → WMTX, stejné množství v jedné transakci) appka pozná a ponechá původní data nabytí.${state.tokenPrices ? '' : ' Ceny se načtou po Aktualizovat.'}</div>` : '<span class="mut small">Žádné tokeny.</span>'}</details>` : '<div class="small mut" style="margin-top:6px">Tokeny se načtou po Aktualizovat.</div>'}
      <div class="small mut" style="margin-top:6px">Cena ${SYM} ${PUS(s.priceUsd)} / ${s.priceCzk != null ? N(s.priceCzk, 2) + ' Kč' : '–'} (${PDAY(s)}) · zobrazeno v ${CURL[CUR()]}</div></div>`;
  }

  // logo se nenačetlo -> další zdroj, nakonec písmena
  window.logoFail = img => {
    if (img.dataset.alt) { const a = img.dataset.alt; img.dataset.alt = ''; img.src = a; return; }
    const sp = document.createElement('span'); sp.className = 'tlogo'; sp.textContent = img.dataset.txt || '?'; img.replaceWith(sp);
  };

  /* ---------- Odměny ---------- */
  function yearsSelect(list) {
    return `<select id="ySel"><option value="all">všechny roky</option>${list.map(y => `<option ${String(ui.year) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}</select>`;
  }
  function vOdmeny() {
    const rw = R.events.filter(e => e.rk === 'reward');
    const ys = [...new Set(rw.map(e => e.day.slice(0, 4)))].sort().reverse();
    const list = rw.filter(e => ui.year === 'all' || e.day.startsWith(ui.year));
    const t = list.reduce((a, e) => ({ ada: a.ada + e.ada, czk: a.czk + (e.valueCzk || 0), usd: a.usd + (e.usdPrice || 0) * e.ada }), { ada: 0, czk: 0, usd: 0 });
    return `<div class="card"><div class="filters">${yearsSelect(ys)} <button class="btn sec small" data-exp="rewards">Export CSV</button>
      <span class="mut">${list.length} odměn · <b>${N(t.ada)} ${SY}</b> · ${K(t.czk)} · ${U(t.usd)}</span></div>
      <div class="tw"><table><tr><th>Připsáno</th><th>Epocha</th><th class="n">${SYM}</th><th class="n">Cena $</th><th class="n">Cena Kč</th><th class="n">Hodnota $</th><th class="n">Hodnota Kč</th><th class="hide-m">Osvobozeno od</th></tr>
      ${list.map(e => `<tr><td>${D(e.date)}</td><td>${e.epoch}</td><td class="n">${N(e.ada, 6)}</td><td class="n">${e.usdPrice != null ? N(e.usdPrice, 4) : '–'}</td><td class="n">${e.czkPrice != null ? N(e.czkPrice, 3) : '–'}</td><td class="n">${e.usdPrice != null ? N(e.usdPrice * e.ada, 2) : '–'}</td><td class="n">${e.valueCzk != null ? N(e.valueCzk, 2) : '–'}</td><td class="hide-m">${DK(C.exemptFrom(e.day))}</td></tr>`).join('')}
      </table></div></div>`;
  }

  /* ---------- Loty ---------- */
  function vLoty() {
    const L = R.lots.slice().sort((a, b) => a.day < b.day ? -1 : 1);
    return `<div class="card"><div class="filters"><button class="btn sec small" data-exp="lots">Export CSV</button><span class="mut">${L.length} otevřených lotů (FIFO) · ${N(R.summary.total)} ${SY}</span></div>
      <div class="tw"><table><tr><th>Nabyto</th><th>Zdroj</th><th class="n">Zbývá ${SYM}</th><th class="n hide-m">Původně</th><th class="n">Drženo</th><th>3 roky</th><th class="n hide-m">Pořizovací cena</th></tr>
      ${L.map(l => `<tr><td>${DK(l.day)}</td><td>${esc(KIND[l.kind] || l.kind)} · ${esc(l.source)}</td><td class="n">${N(l.ada, 6)}</td><td class="n hide-m">${N(l.ada0, 6)}</td><td class="n">${N(l.heldDays / 365.25, 2)} r</td>
      <td>${l.exempt ? '<span class="pill ok">osvobozeno</span>' : `<span class="pill warn">od ${DK(l.exemptFrom)} (${l.daysToExempt} d)</span>`}</td><td class="n hide-m">${K(l.ada * l.costPer)}</td></tr>`).join('')}
      </table></div></div>`;
  }

  /* ---------- Pohyby ---------- */
  /* ---------- nalezené další peněženky (kam šly výběry z burz) ---------- */
  const evGap = () => (R.warnings || []).some(w => w.type === 'gap');
  const INFO_W = new Set(['incoming', 'gone', 'custodial']);
  /** evidence sedí se skutečností (žádný rozdíl ani chybějící nákup) */
  const evOk = () => !(R.warnings || []).some(w => w.type === 'gap' || w.type === 'shortfall');
  const infoBox = () => (R.warnings || []).filter(w => INFO_W.has(w.type) && w.type !== 'incoming').map(w => `<div class="warnbox">ℹ ${esc(w.text)}</div>`).join('');
  const discList = () => { const ign = state.settings.ignoredWallets || {}; return (R.discovered || []).filter(d => !ign[d.stake]); };
  function discBox() {
    const L = discList(); if (!L.length) return '';
    return `<div class="warnbox" style="margin-top:10px"><b>Nalezené další peněženky</b> (šly na ně výběry z burz). Přidej jen tu, která je <b>tvoje</b> – appka pak načte i její zůstatek:${L.map(d => `<div class="row2"><span class="small" style="word-break:break-all">${esc(d.stake)}</span><span class="small mut">${d.count}× výběr, ${N(d.ada)} ${SY} (${esc(d.sources.join(', '))})</span><button class="btn small" data-addstake="${esc(d.stake)}">Přidat</button> <button class="btn sec small" data-ignwallet="${esc(d.stake)}">Není moje</button></div>`).join('')}</div>`;
  }

  function vPohyby() {
    let list = R.events.filter(e => e.rk !== 'reward');
    const isTodo = e => !e.overridden && !e.okd && e.ada >= COIN().minAmt && (e.rk === 'incoming' || ((e.flow === 'withdraw' || e.flow === 'deposit') && e.unmatched));
    if (ui.onlyTodo) list = list.filter(isTodo);
    if (ui.q) { const q = ui.q.toLowerCase(); list = list.filter(e => (e.source + ' ' + e.note + ' ' + (e.hash || '')).toLowerCase().includes(q)); }
    const todo = R.events.filter(isTodo).length;
    const opts = e => {
      const base = e.flow === 'chain_in' || e.flow === 'deposit'
        ? [['', 'automaticky'], ['transfer', 'vlastní převod'], ['buy', 'nákup (zadej datum/cenu)'], ['income', 'příjem od třetí strany']]
        : e.flow ? [['', 'automaticky'], ['transfer', 'vlastní převod'], ['sell', 'prodej / swap / platba'], ['gift', 'ztráta / scam / dar (bez příjmu)']]
          : [['', 'automaticky'], ['transfer', 'ignorovat'], ['buy', 'nákup'], ['sell', 'prodej'], ['fee', 'poplatek']];
      const cur = (OVR()[e.id] || {}).kind || '';
      return `<select data-ov="${esc(e.id)}">${base.map(([v, t]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
    };
    return `${incCard()}${evOk() ? infoBox() : ''}${discBox()}<div class="card"><div class="filters">
      <label><input type="checkbox" id="onlyTodo" ${ui.onlyTodo ? 'checked' : ''}> jen k vyřešení (${todo}: příchozí bez dokladu, nespárované výběry/vklady burz)</label>
      <input type="text" id="q" placeholder="hledat (burza, hash…)" value="${esc(ui.q)}">
      <button class="btn sec small" data-exp="events">Export CSV</button></div>
      <p class="small mut">Výběry z burz a vklady se automaticky párují s transakcemi na blockchainu. Nespárované pohyby se berou jako převod mezi tvými peněženkami. Pokud šlo o prodej, platbu nebo příjem od někoho jiného, změň to tady.</p>
      <div class="tw"><table><tr><th>Datum</th><th>Zdroj</th><th>Typ</th><th class="n">${SYM}</th><th class="n">Hodnota Kč</th><th>Poznámka</th><th>Zařazení</th></tr>
      ${list.slice(0, 1500).map(e => {
        const ov = OVR()[e.id] || {};
        const typ = e.flow ? FLOW[e.flow] + (e.match ? ' ✓' : '') : (KIND[e.rk] || e.rk);
        const swapTxt = e.swap ? `<div class="small ok">swap: ${e.swap.dir === 'ada2tok' ? `${N(e.swap.ada, 2)} ADA → ${esc(Object.entries(e.swap.tokens).map(([k, q]) => C.tokenLabel(k, q, e.swap.dec)).join(', ') || 'token')}` : `${esc(Object.entries(e.swap.tokens).map(([k, q]) => C.tokenLabel(k, q, e.swap.dec)).join(', ') || 'token')} → ${N(e.swap.ada, 2)} ADA`}</div>` : '';
        const destTxt = e.flow === 'chain_out' && e.dest && e.dest.length ? `<div class="small mut">→ ${e.dest.slice().sort((a, b) => b.ada - a.ada).slice(0, 2).map(x => esc((x.stake || x.addr || '').slice(0, 12) + '…')).join(', ')}</div>` : '';
        const auto = e.flow && !e.overridden ? (e.rk === 'incoming' ? `<div class="small warn">nabyto v den příchodu: ${N(e.qty, 2)} ${SY}${e.coveredAda > 1e-6 ? ` (+ ${N(e.coveredAda, 2)} ${SY} návrat vlastních)` : ''}</div>` : (!e.match ? '<div class="small mut">vlastní převod</div>' : '')) : '';
        const extra = (e.rk === 'buy' || e.rk === 'income' || e.rk === 'incoming') && e.flow ? `<div class="row2 small">nabyto <input type="text" size="10" placeholder="RRRR-MM-DD" data-acq="${esc(e.id)}" value="${esc(ov.acqDate || '')}"> cena Kč <input type="number" style="width:90px" data-czk="${esc(e.id)}" value="${ov.czk != null ? ov.czk : ''}"></div>` : '';
        const sellCzk = e.rk === 'sell' && e.flow ? `<div class="row2 small">příjem Kč <input type="number" style="width:90px" data-czk="${esc(e.id)}" value="${ov.czk != null ? ov.czk : ''}" placeholder="tržní"></div>` : '';
        return `<tr class="${isTodo(e) ? 'unm' : ''}"><td>${D(e.date)}</td><td>${esc(e.source)}</td><td>${esc(typ)}${e.okd && e.rk === 'incoming' ? ' <span class="pill ok">potvrzeno</span>' : ''}${swapTxt}${auto}${destTxt}${e.match ? `<div class="small mut">↔ ${esc(e.matchSrc || (e.match.startsWith('c:') ? 'peněženka' : ''))}</div>` : ''}</td>
        <td class="n">${N(e.ada, 6)}</td><td class="n">${e.valueCzk != null && e.rk !== 'transfer' ? N(e.valueCzk, 2) : ''}</td>
        <td class="small">${esc(e.note || '')}${e.hash ? `<div><a class="mut" href="${COIN().ex ? COIN().ex.tx : '#'}${esc(e.hash)}" target="_blank" rel="noopener">${esc(e.hash.slice(0, 12))}…</a></div>` : ''}</td>
        <td>${e.flow || e.source !== 'Peněženka' ? opts(e) : ''}${extra}${sellCzk}</td></tr>`;
      }).join('')}</table></div></div>`;
  }

  /* ---------- Daně ---------- */
  function vDane() {
    const Y = Object.values(R.years).sort((a, b) => b.year - a.year);
    const S = R.settings;
    let h = `<div class="card"><h3>Souhrn po letech</h3><div class="tw"><table><tr><th>Rok</th><th class="n">Prodáno ${SYM}</th><th class="n">Příjem z prodejů</th><th class="n">z toho osvobozeno (> 3 roky)</th><th class="n">Krypto mimo appku (Kč)</th><th class="n">Základ pro limit</th><th>Limit 100k</th><th class="n">Zdanitelný zisk</th><th class="n">Staking (Kč)</th></tr>
    ${Y.map(y => `<tr><td><b>${y.year}</b></td><td class="n">${N(y.salesAda)}</td><td class="n">${K(y.income)}</td><td class="n">${y.oldRegime ? '–' : K(y.incomeExempt)}</td>
      <td class="n"><input type="number" style="width:100px" data-other="${y.year}" value="${(state.settings.otherCryptoIncome || {})[y.year] || ''}" placeholder="0">${(y.otherCrypto || 0) - (+((state.settings.otherCryptoIncome || {})[y.year] || 0)) > 0.5 ? `<div class="small mut">+ jiné mince v appce ${K((y.otherCrypto || 0) - (+((state.settings.otherCryptoIncome || {})[y.year] || 0)))}</div>` : ''}</td>
      <td class="n">${y.oldRegime ? '–' : K(y.limitBase)}</td><td>${y.oldRegime ? (y.salesAda > 0 ? '<span class="pill">před 2025</span>' : '') : (y.salesAda > 0 || y.otherCrypto ? (y.withinLimit ? '<span class="pill ok">v limitu</span>' : '<span class="pill bad">překročen</span>') : '')}</td>
      <td class="n">${y.salesAda > 0 && (y.oldRegime || y.taxableSales) ? K(y.taxableSales) + (y.oldRegime ? '<div class="small mut">zisk, starý režim</div>' : y.incomeOld > 0 ? `<div class="small mut">${Math.abs(y.taxableSales - (y.incomeOld - y.costOld)) > 0.5 ? K(y.incomeOld - y.costOld) + ' ' : ''}za prodeje do 14. 2. 2025 (starý režim)</div>` : '') : '–'}</td><td class="n">${K(y.rewardsCzk)}${S.stakingTaxedOnReceipt ? '' : ' <span class="mut small">(jen evidence)</span>'}</td></tr>`).join('')}
    </table></div>
    <p class="small mut">Časový test a limit 100 000 Kč platí pro prodeje krypta od <b>15. 2. 2025</b> (doba držení před tímto dnem se do 3 let počítá). Starší prodeje, tedy i ty z 1. 1. – 14. 2. 2025, se posuzují postaru: daní se zisk (příjem − pořizovací cena FIFO) bez ohledu na limit a stáří. Zdanitelný zisk od 15. 2. 2025 = příjem z ADA držených ≤ 3 roky − jejich pořizovací cena (FIFO), jen když roční příjmy překročí limit. Staking: ${S.stakingTaxedOnReceipt ? 'odměny se berou jako příjem v den připsání (§ 10) a jejich hodnota je zároveň pořizovací cenou.' : 'odměny se jen evidují, pořizovací cena = 0.'} Nejsem daňový poradce, výsledky si nech zkontrolovat.</p>
    <button class="btn sec small" data-exp="years">Export souhrnu</button> <button class="btn sec small" data-exp="sales">Export prodejů</button></div>`;
    const sales = R.sales.slice().sort((a, b) => b.day < a.day ? -1 : 1);
    h += `<div class="card"><h3>Prodeje (FIFO)</h3>${sales.length ? `<div class="tw"><table><tr><th>Datum</th><th>Burza</th><th class="n">${SYM}</th><th class="n">Příjem</th><th class="n">Osvobozeno ADA</th><th class="n">Mladší ADA</th><th class="n">Náklady mladších</th><th>Ocenění</th></tr>
      ${sales.map(s => `<tr><td>${DK(s.day)}</td><td>${esc(s.source)}</td><td class="n">${N(s.ada)}</td><td class="n">${K(s.income)}</td>${s.old ? `<td class="n mut" colspan="2">starý režim</td><td class="n">${K(s.costAll)}</td>` : `<td class="n ok">${N(s.adaExempt)}</td><td class="n warn">${N(s.adaNon)}</td><td class="n">${K(s.costNon)}</td>`}<td class="small mut">${esc(s.valueSrc)}${s.swap ? '<div class="ok">swap ADA → ' + esc(Object.entries(s.swap.tokens).map(([k, q]) => C.tokenLabel(k, q, s.swap.dec)).join(', ')) + '</div>' : ''}</td></tr>`).join('')}</table></div>` : '<span class="mut">Žádné prodeje.</span>'}</div>`;
    return h;
  }

  /* ---------- Nastavení ---------- */
  function vNastaveni() {
    const S = state.settings;
    if (!isADA()) return vCoinSettings() + removeCard() + vSharedSettings();
    const bad = S.stakeAddresses.filter(a => !C.bech32Valid(a) && !C.bech32Valid(a, 'addr'));
    const ch = state.chain || {}, adr = ch.addresses || {}, per = (ch.info && ch.info.perStake) || {};
    const stakeList = S.stakeAddresses.filter(a => C.bech32Valid(a)).map(st => {
      const list = adr[st], b = per[st];
      return `<details class="card" style="margin:6px 0;padding:8px 10px"><summary><span class="small">${esc(st)}</span><br>
        <b>${list ? list.length + ' adres' : 'adresy se načtou po Aktualizovat'}</b>${b ? ` · zůstatek ${N(b.total)} ${SY} (z toho odměny ${N(b.rewards)} ${SY})${b.pool ? ' · pool ' + esc(b.pool.slice(0, 14)) + '…' : ''}` : ''}</summary>
        ${list ? `<div class="small mut" style="word-break:break-all;margin-top:6px">${list.map(esc).join('<br>')}</div>` : ''}</details>`;
    }).join('');
    return `<div class="card"><h3>Stake adresy</h3>
      <textarea id="stakes" placeholder="stake1u…  nebo  addr1…  (jedna na řádek)">${esc(S.stakeAddresses.join('\n'))}</textarea>
      ${bad.length ? `<div class="bad small">Neplatná adresa: ${esc(bad.join(', '))}</div>` : ''}
      <div class="small mut">Zadej stake adresu (stake1…) nebo libovolnou adresu peněženky (addr1…) – stake adresa se dohledá. Všechny adresy pod stake klíčem se načtou automaticky. Máš-li víc peněženek/účtů Ledgeru, zadej každou.</div>
      <div class="row2">Koios API token (nepovinné, zvýší limity): <input type="text" id="token" value="${esc(S.koiosToken || '')}" style="flex:1;min-width:160px"></div>
      <div class="row2">CoinGecko demo API klíč (nepovinné, pro ceny tokenů – zdarma na coingecko.com): <input type="text" id="cgKey" value="${esc(S.cgKey || '')}" style="flex:1;min-width:160px"></div>
      <button class="btn" id="saveStakes">Uložit a načíst</button>
      ${stakeList}
      ${!evOk() ? discBox() : ''}</div>
    ` + removeCard() + vSharedSettings();
  }
  function removeCard() {
    const nm = esc(COIN().name || SYM), armed = ui.rmArm === SYM;
    return `<div class="card"><h3>Odstranit minci ${nm} z appky</h3>
      <div class="small">Smaže zadané adresy a xpub, stažená data z blockchainu a ruční úpravy u ${esc(SYM)}. Mince zmizí z přehledu, součtů, časového testu, daní i exportu.
      Nahrané exporty z burz zůstanou (bývají v nich i jiné mince) – jen se řádky ${esc(SYM)} přestanou počítat.</div>
      <div class="small warn" style="margin:6px 0">Pozor: prodeje ${esc(SYM)} pak nebudou ani v daních a v limitu 100 000 Kč. Pokud jsi ${esc(SYM)} letos prodával, raději ji jen skryj z menu (✕ v levém menu).</div>
      <button class="btn ${armed ? '' : 'sec'}" id="rmCoin" style="${armed ? 'background:var(--bad);color:#fff' : ''}">${armed ? `Opravdu odstranit ${esc(SYM)}? Klikni znovu` : `Odstranit ${esc(SYM)}`}</button>
      ${armed ? '<button class="btn sec" id="rmCancel">Zrušit</button>' : ''}</div>`;
  }
  function vCoinSettings() {
    const c = COIN(), cd = CD(), ch = cd.chain || {};
    const hint = { btc: 'xpub / ypub / zpub z Ledgeru (Ledger Live → účet → Upravit účet → Rozšířený veřejný klíč) nebo jednotlivé adresy bc1…/1…/3…', eth: 'adresa 0x… (Ethereum)', sol: 'adresa peněženky Solana' }[c.chain];
    const noText = (state.imports || []).filter(i => !i.text).length;
    let h = `<div class="card"><h3>${esc(c.name || SYM)} (${esc(SYM)})</h3>`;
    if (hint) {
      h += `<textarea id="coinSrc" placeholder="${esc(hint)} – jedna na řádek">${esc((cd.settings.sources || []).join('\n'))}</textarea>
        <div class="small mut">${esc(hint)}. Data z blockchainu: ${{ btc: 'mempool.space (záloha blockstream.info)', eth: 'Blockscout', sol: 'Solana RPC' }[c.chain]}.</div>
        <button class="btn" id="saveCoinSrc">Uložit a načíst</button>`;
      const led = ledgerAccounts(SYM).filter(x => !(cd.settings.sources || []).includes(x.key));
      if (led.length) h += `<div class="warnbox" style="margin-top:8px"><b>V exportu z Ledger Live je účet ${esc(SYM)}</b>, který tu chybí:${led.map(x => `<div class="row2"><span class="small" style="word-break:break-all">${esc(x.name)}: ${esc(x.key)}</span> <button class="btn small" data-addsrc="${esc(x.key)}">Přidat a načíst</button></div>`).join('')}<div class="small mut">${SYM === 'BTC' ? 'xpub pokryje všechny adresy účtu (Ledger dává na každý příjem novou adresu) – jednotlivé adresy pak můžeš smazat.' : ''}</div></div>`;
      if (ch.at) {
        const used = c.chain === 'btc' ? Object.values(ch.addrs || {}).filter(a => a.used).length : (ch.addrs || []).length;
        h += `<div class="small mut" style="margin-top:6px">Načteno ${new Date(ch.at).toLocaleString('cs-CZ')} · ${c.chain === 'btc' ? `použitých adres ${used} (prověřeno ${Object.keys(ch.addrs || {}).length})` : `adres ${used}`} · transakcí ${Object.keys(ch.raw || {}).length} · zůstatek ${N(ch.balance)} ${SY}</div>`;
        if (c.chain === 'btc') h += `<details><summary class="small">Použité adresy</summary><div class="small mut" style="word-break:break-all">${Object.entries(ch.addrs || {}).filter(([, a]) => a.used).map(([a, v]) => `${esc(a)} <span class="mut">(${esc(v.type || 'adresa')}${v.chain ? ', vracení' : ''})</span>`).join('<br>')}</div></details>`;
      }
    } else h += `<div class="small mut">Peněženky pro ${esc(SYM)} appka zatím nenačítá z blockchainu – data jsou jen z exportů burz (Nastavení níže). Zůstatek na burze se počítá z exportu.</div>`;
    if (noText) h += `<div class="warnbox" style="margin-top:8px">${noText} dříve nahraných exportů nemá uložený obsah – pro ostatní mince je nahraj znovu (stačí vybrat stejné soubory).</div>`;
    return h + '</div>';
  }
  /** skutečně držené množství: blockchain + kladné zůstatky na burzách (u ADA evidence, ta je odsouhlasená) */
  function applyTheme() {
    const light = state.settings.theme === 'light';
    document.documentElement.classList.toggle('light', light);
    try { localStorage.setItem('ks-theme', light ? 'light' : 'dark'); } catch (e) { /* bez úložiště prohlížeče */ }
    if (window.AndroidBridge && AndroidBridge.setTheme) try { AndroidBridge.setTheme(light ? 'light' : 'dark'); } catch (e) { /* starší APK */ }
  }

  /* ---------- zisk od začátku (celkový výnos) ----------
     zisk = dnešní hodnota + peníze z prodejů − vše vložené do nákupů (vč. poplatků).
     Odměny ze stakingu / earn jsou zdarma (čistý zisk). Příchozí bez doloženého nákupu se berou
     jako vložené v tržní ceně v den příchodu. Směny krypto→krypto se do vložených peněz portfolia nepočítají dvakrát. */
  const FIATQ = new Set(['CZK', 'EUR', 'USD', 'USDT', 'USDC', 'BUSD', 'FDUSD', 'DAI', 'TUSD', 'USDP', 'EURC', 'EURI']);
  function sinceStart(sym) {
    const r = ALL.R[sym]; if (!r) return null;
    const s = r.summary;
    let inv = 0, invFiat = 0, invEst = 0, invFiatEst = 0, noPrice = 0;
    for (const e of r.events) {
      if (e.rk !== 'buy' && e.rk !== 'incoming') continue;
      if (e.valueCzk == null) { noPrice++; continue; }
      const c = e.valueCzk + (e.feeCzk || 0);
      const fiat = !e.quoteCur || FIATQ.has(String(e.quoteCur).toUpperCase());
      inv += c; if (fiat) invFiat += c;
      if (e.rk === 'incoming') { invEst += c; if (fiat) invFiatEst += c; }
    }
    const proceeds = r.sales.reduce((a, x) => a + (x.income || 0), 0);
    const pC = s.priceCzk != null ? s.priceCzk : (s.priceUsd != null && s.usdCzk ? s.priceUsd * s.usdCzk : null);
    const value = pC != null ? holdings(sym, s) * pC : null;
    const gain = value != null ? value + proceeds - inv : null;
    const buys = inv - invEst, net = buys - proceeds;   // čistý vklad: kolik peněz v minci skutečně je (příchozí bez nákupu se nepočítají)
    return { inv, invFiat, invEst, invFiatEst, buys, net, proceeds, value, gain, pct: net > 0.5 && gain != null ? gain / net * 100 : null, noPrice };
  }
  const MK = czk => { if (czk == null || !isFinite(czk)) return '–'; const r = RATES(); return CUR() === 'USD' && r.usd ? U(czk / r.usd) : CUR() === 'EUR' && r.eur ? E(czk / r.eur) : K(czk); };
  const SG = (x, f) => x == null || !isFinite(x) ? '–' : (x > 0 ? '+' : x < 0 ? '−' : '') + f(Math.abs(x));
  const PCT = x => SG(x, v => C.fmtN(v, v >= 100 ? 0 : 1) + ' %');
  const CLS = x => x == null ? '' : x > 0 ? 'ok' : x < 0 ? 'bad' : '';
  /** „čistý vklad X“ / „vybráno o X víc, než vloženo“ */
  const netTxt = g => g.net > 0.5 ? `čistý vklad ${MK(g.net)}` : g.net < -0.5 ? `vybráno o ${MK(-g.net)} víc, než vloženo` : '';
  const estTxt = g => g.invEst > 0.5 ? `příchozí bez nákupu ${MK(g.invEst)}` : '';
  const sinceTip = g => `nákupy ${MK(g.buys)} − prodeje ${MK(g.proceeds)} = čistý vklad ${MK(g.net)}${g.invEst > 0.5 ? ` · příchozí bez doloženého nákupu ${MK(g.invEst)} (cena v den příchodu, do vkladu se nepočítá, ve výpočtu zisku ano)` : ''} · dnes ${MK(g.value)}`;
  function sinceCell(g) {
    if (!g || g.gain == null) return '<span class="mut">–</span>';
    const tip = sinceTip(g);
    const invLine = (netTxt(g) ? `<br><span class="small mut">${netTxt(g)}</span>` : '') + (estTxt(g) ? `<br><span class="small mut">${estTxt(g)}</span>` : '');
    return g.pct != null
      ? `<span title="${esc(tip)}"><b class="${CLS(g.gain)}">${PCT(g.pct)}</b><br><span class="small ${CLS(g.gain)}">${SG(g.gain, MK)}</span>${invLine}</span>`
      : `<span title="${esc(tip)}"><span class="${CLS(g.gain)}">${SG(g.gain, MK)}</span>${invLine || '<br><span class="small mut">bez nákupů</span>'}</span>`;
  }

  function holdings(sym, s) {
    if (sym === 'ADA') return s.total;
    const cd = (state.coinData || {})[sym], c = COINS[sym] || {};
    let q = cd && cd.chain && cd.chain.balance != null ? cd.chain.balance : 0;
    for (const v of Object.values(s.exchanges || {})) if (v > Math.max(c.minAmt || 0, 1e-8)) q += v;
    return q;
  }
  function vAll() {
    const rows = ALL.syms.map(sym => {
      const r = ALL.R[sym], s = r.summary, c = COINS[sym] || {};
      const qty = holdings(sym, s);
      const val = s.priceUsd != null ? qty * s.priceUsd : null;
      const y = r.years[s.year] || {};
      return { sym, c, r, s, qty, val, g: sinceStart(sym), ownIncome: y.limitIncome || 0 };
    }).filter(x => x.qty > 1e-9 || x.ownIncome > 0 || x.sym === 'ADA');
    const allToks = netTokens(), showAll = !!state.settings.showAllTokens;
    const toks = allToks.filter(t => showAll || !t.hidden), nHid = allToks.filter(t => t.hidden).length;
    const tokUsd = allToks.filter(t => !t.hidden).reduce((a, t) => a + (t.val || 0), 0);
    const totUsd = rows.reduce((a, x) => a + (x.val || 0), 0) + tokUsd;
    const tokLogo = t => t.icon ? `<img class="tlogo" src="${esc(t.icon)}" data-txt="${esc(t.sym.slice(0, 2))}" alt="" loading="lazy" onerror="logoFail(this)">` : `<span class="tlogo">${esc(t.sym.slice(0, 2))}</span>`;
    const tSt = tokStatus();
    const share = v => v == null || !totUsd ? '<span class="mut">–</span>' : `<span class="share"><span style="width:${Math.min(100, v / totUsd * 100).toFixed(1)}%"></span></span> ${C.fmtN(v / totUsd * 100, 1)} %`;
    const tokRows = !allToks.length && !tSt.length ? '' : `<tr class="tsep"><td colspan="14"><b>Tokeny na sítích</b> <span class="small mut">${toks.length} zobrazeno · ${nHid} skryto</span> <button class="btn sec small" id="tokShowAll">${showAll ? 'schovat skryté' : `zobrazit skryté (${nHid})`}</button>
      ${nHid ? `<div class="small mut">skryté = bez ceny, v hodnotě pod ${TOK_MIN_CZK} Kč, označené jako podvodné nebo skryté ručně</div>` : ''}${tSt.map(x => `<div class="small warn">${esc(x)}</div>`).join('')}</td></tr>
      ${toks.map(t => `<tr class="${t.hidden ? 'tokhid' : ''}"><td>${tokLogo(t)}<b>${esc(t.sym)}</b> <span class="pill">${t.net}</span>${t.name && t.name !== t.sym ? ` <span class="small mut">${esc(t.name)}</span>` : ''}<div class="small mut">${esc(t.where)}${t.hidden ? ` · <span class="warn">${t.why}</span>` : ''}</div></td>
        <td class="n">${C.fmtN(t.qty, t.dp)}</td><td class="n">${t.usd != null ? PU(t.usd) : '<span class="mut">–</span>'}</td><td class="n">${t.val != null ? `<b>${MU(t.val)}</b>` : '<span class="mut">–</span>'}</td><td class="n small">${t.hidden ? '' : share(t.val)}</td>${changeCells(t)}<td class="n"><span class="mut">–</span></td><td></td><td></td>
        <td class="n ok">${t.old != null ? C.fmtN(t.old, t.dp) : '<span class="mut">–</span>'}</td><td class="n warn">${t.young != null ? C.fmtN(t.young, t.dp) : '<span class="mut">–</span>'}</td>
        <td><button class="btn sec small" data-tokhide="${esc(t.id)}">${t.manual ? 'zobrazit' : 'skrýt'}</button></td></tr>`).join('')}`;
    const tg = rows.reduce((a, x) => { const g = x.g; if (g && g.gain != null) { a.gain += g.gain; a.net += g.net; a.invEst += g.invEst; a.n++; } return a; }, { gain: 0, net: 0, invEst: 0, n: 0 });
    const tgPct = tg.net > 0.5 ? tg.gain / tg.net * 100 : null;
    const cy = new Date().getFullYear();
    const manual = +((state.settings.otherCryptoIncome || {})[cy] || 0);
    const used = rows.reduce((a, x) => a + x.ownIncome, 0) + manual;
    const lim = state.settings.limitCzk, pct = Math.min(100, used / lim * 100);
    // roky
    const ys = {};
    for (const x of rows) for (const y of Object.values(x.r.years)) { const o = ys[y.year] = ys[y.year] || { year: y.year, by: {}, tot: 0, lim: 0, old: 0, rewards: 0 }; const inc = y.limitIncome + y.incomeOld; if (inc) { o.by[x.sym] = inc; o.tot += inc; o.lim += y.limitIncome; o.old += y.incomeOld; } o.rewards += y.rewardsCzk || 0; }
    const yl = Object.values(ys).filter(o => o.tot > 0 || o.rewards > 0).sort((a, b) => b.year - a.year);
    const gainLine = g => !g || g.gain == null ? '<span class="mut">od začátku –</span>'
      : `<span class="${CLS(g.gain)}">${g.pct != null ? `<b>${PCT(g.pct)}</b> · ` : ''}${SG(g.gain, MK)}</span>`;
    const mList = `<div class="mlist show-m">
      ${rows.map(x => `<div class="mcoin"><div class="mc-h"><span><b>${esc(x.sym)}</b> <span class="small mut">${esc(x.c.name || '')}</span></span><b>${MU(x.val)}</b></div>
        <div class="mc-r small"><span><span class="amt">${C.fmtN(x.qty, x.c.dp || 4)}</span> · <span class="nomask">${PU(x.s.priceUsd)}</span></span>${gainLine(x.g)}</div>
        ${changeLine(x.sym)}
        <div class="mc-r small"><span><span class="ok">&gt;3 r <span class="amt">${C.fmtN(x.s.oldAda, x.c.dp || 4)}</span></span> · <span class="warn">≤3 r <span class="amt">${C.fmtN(x.s.youngAda, x.c.dp || 4)}</span></span></span>${x.g && netTxt(x.g) ? `<span class="mut">${netTxt(x.g)}</span>` : ''}</div>
        ${x.g && estTxt(x.g) ? `<div class="mc-r small mut"><span></span><span>${estTxt(x.g)}</span></div>` : ''}
        <button class="btn sec small mc-open" data-coin="${esc(x.sym)}">otevřít ${esc(x.sym)}</button></div>`).join('')}
      ${!allToks.length && !tSt.length ? '' : `<div class="mcoin"><div class="mc-h"><b>Tokeny na sítích</b><button class="btn sec small" id="tokShowAll2">${showAll ? 'schovat skryté' : `skryté (${nHid})`}</button></div>
        ${tSt.map(x => `<div class="small warn">${esc(x)}</div>`).join('')}
        ${toks.map(t => `<div class="mc-r small${t.hidden ? ' tokhid' : ''}"><span><b>${esc(t.sym)}</b> <span class="pill">${t.net}</span> <span class="amt">${C.fmtN(t.qty, t.dp)}</span></span><span>${t.val != null ? `<b>${MU(t.val)}</b>` : '<span class="mut">–</span>'} <button class="btn sec small" data-tokhide="${esc(t.id)}">${t.manual ? 'zobrazit' : 'skrýt'}</button></span></div>${t.hidden ? '' : changeLine(t)}`).join('')}</div>`}</div>`;
    // mobil: Celkem úplně nahoře (změny za 1 h / 24 h / 7 dní jsou v kartě hned pod ním)
    const mTotal = `<div class="card kpi show-m mtot"><h3>Celkem</h3><div class="v">${MU(totUsd)}</div>
        ${tg.n ? `<div class="mc-r small"><span>od začátku</span>${gainLine({ gain: tg.gain, pct: tgPct })}</div>` : ''}
        ${tg.n && netTxt(tg) ? `<div class="mc-r small"><span>${tg.net > 0.5 ? 'čistý vklad' : 'vybráno víc, než vloženo'}</span><b>${MK(Math.abs(tg.net))}</b></div>` : ''}${tg.n && estTxt(tg) ? `<div class="mc-r small mut"><span></span><span>${estTxt(tg)}</span></div>` : ''}
        ${tokUsd ? `<div class="mc-r small mut"><span>vč. tokenů</span><span>${MU(tokUsd)}</span></div>` : ''}</div>`;
    const oldCzk = rows.reduce((a, x) => a + (x.s.oldAda || 0) * (x.s.priceCzk || 0), 0), valCzk = rows.reduce((a, x) => a + (x.qty || 0) * (x.s.priceCzk || 0), 0);
    const kpis = `<div class="grid kpirow">
      <div class="card kpi"><h3>Hodnota portfolia</h3><div class="v">${MU(totUsd)}</div><div class="s">${rows.length} mince${tokUsd ? ' · vč. tokenů ' + MU(tokUsd) : ''}</div></div>
      <div class="card kpi"><h3>Zisk od začátku</h3><div class="v ${CLS(tg.gain)}">${tg.n ? SG(tg.gain, MK) : '–'}</div><div class="s">${tgPct != null ? `<b class="${CLS(tg.gain)}">${PCT(tgPct)}</b> z čistého vkladu` : ''}</div></div>
      <div class="card kpi"><h3>Čistý vklad</h3><div class="v">${tg.n ? MK(tg.net) : '–'}</div><div class="s">${tg.invEst > 0.5 ? 'příchozí bez nákupu ' + MK(tg.invEst) : 'nákupy − prodeje'}</div></div>
      <div class="card kpi"><h3>Drženo déle než 3 roky</h3><div class="v ok">${MK(oldCzk)}</div><div class="s">${valCzk > 0 ? C.fmtN(oldCzk / valCzk * 100, 0) + ' % mincí je osvobozeno' : ''}</div></div>
      <div class="card kpi"><h3>Letos zbývá do limitu</h3><div class="v ${used > lim ? 'bad' : 'ok'}">${K(Math.max(0, lim - used))}</div><div class="s">z ${K(lim)} · prodeje ${cy}: ${K(used)}</div></div>
    </div>`;
    const gainItems = rows.filter(x => x.g && x.g.gain > 0.5).map(x => ({ label: x.sym, key: x.sym, value: x.g.gain }));
    const lossTxt = rows.filter(x => x.g && x.g.gain < -0.5).map(x => `${esc(x.sym)} ${SG(x.g.gain, MK)}`).join(', ');
    const gainDonut = gainItems.length && window.Report ? Report.donut(gainItems, { title: 'Zisk podle mince', fmt: v => MK(v), center: tg.n ? SG(tg.gain, MK) : null }) + (lossTxt ? `<div class="small mut">Ve ztrátě (mimo koláč): ${lossTxt}</div>` : '') : '';
    const pcCharts = `<div class="pc-only pc-charts">${chartsCard(rows.map(x => x.sym), allToks.filter(t => !t.hidden), gainDonut)}</div>`;
    return `${taprootCard(true)}${stakeCard(true)}${sigCard('ADA', true)}${sigCard('SOL', true)}${kpis}${mTotal}${changeCard(null)}${priceTiles()}${histCard(tokUsd)}${pcCharts}<div class="allgrid"><div class="card agport"><h3>Všechny mince – portfolio</h3>${mList}<div class="tw hide-m"><table><tr><th>Mince</th><th class="n">Množství</th><th class="n">Cena</th><th class="n">Hodnota</th><th class="n">Podíl</th><th class="n">1 h</th><th class="n">24 h</th><th class="n">7 dní</th><th class="n">Zisk od začátku</th><th class="n">Čistý vklad</th><th class="n" title="Příchozí bez doloženého nákupu – oceněné v den příchodu, do vkladu se nepočítají">Bez nákupu</th><th class="n">> 3 roky</th><th class="n">≤ 3 roky</th><th></th></tr>
      ${rows.map(x => `<tr><td><b>${esc(x.sym)}</b> <span class="small mut">${esc(x.c.name || '')}</span></td><td class="n">${C.fmtN(x.qty, x.c.dp || 4)}</td><td class="n">${PU(x.s.priceUsd)}</td><td class="n"><b>${MU(x.val)}</b></td><td class="n small">${share(x.val)}</td>${changeCells(x.sym)}<td class="n" title="${x.g ? esc(sinceTip(x.g)) : ''}">${x.g && x.g.gain != null ? `${x.g.pct != null ? `<b class="${CLS(x.g.gain)}">${PCT(x.g.pct)}</b><br>` : ''}<span class="small ${CLS(x.g.gain)}">${SG(x.g.gain, MK)}</span>` : '<span class="mut">–</span>'}</td>
        <td class="n">${x.g && Math.abs(x.g.net) > 0.5 ? (x.g.net > 0 ? MK(x.g.net) : `<span class="small">vybráno o ${MK(-x.g.net)} víc</span>`) : '<span class="mut">–</span>'}</td><td class="n mut">${x.g && x.g.invEst > 0.5 ? MK(x.g.invEst) : '–'}</td>
        <td class="n ok">${C.fmtN(x.s.oldAda, x.c.dp || 4)}</td><td class="n warn">${C.fmtN(x.s.youngAda, x.c.dp || 4)}</td><td><button class="btn sec small" data-coin="${esc(x.sym)}">otevřít</button></td></tr>`).join('')}
      ${tokRows}
      <tr><td><b>Celkem</b>${tokUsd ? ` <span class="small mut">vč. tokenů ${MU(tokUsd)}</span>` : ''}</td><td></td><td></td><td class="n"><b>${MU(totUsd)}</b></td><td class="n small">100 %</td>${changeCells(null)}<td class="n">${tg.n ? `<b class="${CLS(tg.gain)}">${tgPct != null ? PCT(tgPct) : ''}</b><br><span class="small ${CLS(tg.gain)}">${SG(tg.gain, MK)}</span>` : ''}</td><td class="n"><b>${tg.n && Math.abs(tg.net) > 0.5 ? MK(tg.net) : ''}</b></td><td class="n mut">${tg.invEst > 0.5 ? MK(tg.invEst) : ''}</td><td></td><td></td><td></td></tr></table></div>
      <p class="small mut">Čistý vklad = nákupy (vč. poplatků) − peníze z prodejů, tedy kolik peněz v minci opravdu máš; když jsi prodal a znovu koupil, nepočítá se to dvakrát. Zisk = dnešní hodnota + prodeje − nákupy − příchozí bez doloženého nákupu (převody z jiných peněženek, ADA přišlé s tokeny…), ty jsou oceněné v den příchodu a do vkladu se nepočítají. % = zisk z čistého vkladu. Odměny ze stakingu jsou čistý zisk.</p>
      <p class="small mut">Množství = blockchain + zůstatky na burzách. Sloupce 3 roky jsou z evidence (loty) – pokud se liší od množství, otevři minci a dořeš upozornění. Mince bez dat se nezobrazují.</p>
      ${allToks.length ? `<p class="small mut">Tokeny: ADA z peněženky (časový test podle data nabytí), ETH (ERC-20) a SOL (SPL) zatím jen zůstatek a cena – daně u nich zatím appka nepočítá. Skryté tokeny se nezapočítávají do celkové hodnoty. Ceny: CoinGecko, Blockscout, Jupiter.</p>` : ''}</div>
      <div class="agside"><div class="pc-none">${chartsCard(rows.map(x => x.sym), allToks.filter(t => !t.hidden))}</div>
      <div class="card"><h3>Rok ${cy}: společný limit 100 000 Kč (všechny kryptoměny)</h3>
        <div class="row2">Příjmy z prodejů/směn letos: <b>${K(used)}</b> z ${K(lim)}${manual ? ` <span class="small mut">(vč. ${K(manual)} mimo appku)</span>` : ''}</div>
        <div class="bar"><div style="width:${pct}%;background:${pct >= 100 ? 'var(--bad)' : 'var(--acc)'}"></div></div>
        <table>${rows.filter(x => x.ownIncome > 0).map(x => `<tr><td>${esc(x.sym)}</td><td class="n">${K(x.ownIncome)}</td></tr>`).join('') || '<tr><td class="mut">Letos zatím žádné prodeje.</td></tr>'}
        <tr><td><b>Zbývá do limitu</b></td><td class="n"><b class="${used > lim ? 'bad' : 'ok'}">${K(Math.max(0, lim - used))}</b></td></tr></table>
        <p class="small mut">Limit je ze zákona společný pro všechny kryptoaktiva – appka ho u každé mince počítá včetně prodejů ostatních mincí. Prodeje krypta, které appka nevidí, zadej u ADA v záložce Daně (sloupec „Krypto mimo appku“).</p></div>${simCard()}</div>
      <div class="card agyears"><h3>Příjmy z prodejů po letech (všechny mince)</h3><div class="tw"><table><tr><th>Rok</th>${rows.map(x => `<th class="n">${esc(x.sym)}</th>`).join('')}<th class="n">Celkem</th><th>Limit</th><th class="n">Staking (Kč)</th></tr>
        ${yl.map(o => `<tr><td><b>${o.year}</b></td>${rows.map(x => `<td class="n">${o.by[x.sym] ? K(o.by[x.sym]) : ''}</td>`).join('')}<td class="n"><b>${K(o.tot)}</b></td><td>${o.year < 2025 ? (o.tot ? '<span class="pill">před 2025</span>' : '') : (o.tot ? (o.lim + (+((state.settings.otherCryptoIncome || {})[o.year] || 0)) <= lim ? '<span class="pill ok">v limitu</span>' : '<span class="pill bad">překročen</span>') : '')}${o.year >= 2025 && o.old > 0.5 ? `<div class="small mut">${K(o.old)} do 14. 2. 2025 se do limitu nepočítá</div>` : ''}</td><td class="n">${o.rewards ? K(o.rewards) : ''}</td></tr>`).join('')}</table></div></div></div>`;
  }

  function addCoinCard() {
    const S = state.settings, list = S.customCoins || [], res = ui.coinRes;
    const has = sym => BUILTIN.has(sym) || list.some(c => c.sym === sym);
    return `<div class="card" id="addCoinCard"><h3>Přidat minci</h3>
      <div class="row2"><input type="text" id="coinQ" placeholder="název nebo ticker – např. Kaspa, HBAR, Midnight" value="${esc(ui.coinQ || '')}" style="flex:1;min-width:200px"> <button class="btn" id="coinFind">Hledat</button></div>
      ${res === 'busy' ? '<div class="small mut">Hledám…</div>' : typeof res === 'string' ? `<div class="small bad">${esc(res)}</div>` : Array.isArray(res) ? (res.length ? `<table class="small">${res.map((c, i) => { const sym = c.sym; return `<tr><td>${/^https:\/\/(coin-images|assets)\.coingecko\.com\//.test(c.thumb || '') ? `<img src="${esc(c.thumb)}" width="20" height="20" alt="" referrerpolicy="no-referrer" style="vertical-align:middle;border-radius:50%">` : ''}</td><td><b>${esc(c.name)}</b> <span class="mut">${esc(sym)}</span></td><td class="mut">${c.rank ? '#' + c.rank : ''}</td><td>${has(sym) ? '<span class="mut">už v appce</span>' : `<button class="btn small" data-addcoin="${i}">Přidat</button>`}</td></tr>`; }).join('')}</table>` : '<div class="small mut">Nic nenalezeno.</div>') : ''}
      ${list.length ? `<div class="small" style="margin-top:8px"><b>Přidané mince:</b> ${list.map(c => `<span class="pill">${esc(c.sym)} – ${esc(c.name)} <button class="btn sec small" data-delcustom="${esc(c.sym)}" title="Odebrat z appky" aria-label="Odebrat ${esc(c.sym)}">✕</button></span>`).join(' ')}</div>` : ''}
      <div class="small mut">Mince se načte z exportů z burz (podle tickeru). Ceny: Binance (celá historie), když tam pár není, tak CoinGecko – bez placeného klíče jen poslední rok. Adresy peněženek zatím jen u BTC, ETH, SOL a ADA.</div></div>`;
  }
  function vSharedSettings() {
    const S = state.settings, ALLM = SYM === 'ALL';
    return `${ALLM ? addCoinCard() : ''}${phoneCard()}<div class="card"><h3>Pravidla</h3>
      <label class="row"><input type="checkbox" id="stTax" ${S.stakingTaxedOnReceipt ? 'checked' : ''}> Staking odměny = příjem v den připsání (jejich hodnota je pořizovací cena)</label>
      <label class="row"><input type="checkbox" id="inclEx" ${S.includeExemptInLimit ? 'checked' : ''}> Do limitu 100 000 Kč započítávat i prodeje mincí starších 3 let (opatrnější)</label>
      <div class="row2">Roční limit: <input type="number" id="limit" value="${S.limitCzk}" style="width:120px"> Kč</div></div>
    <div class="card"><h3>Tokeny</h3>
      <label class="row"><input type="checkbox" id="tokAll" ${S.showAllTokens ? 'checked' : ''}> V přehledu zobrazit i skryté tokeny (bez ceny, v hodnotě pod ${TOK_MIN_CZK} Kč, označené jako podvodné a ručně skryté)</label>
      <p class="small mut">Na ETH a SOL chodí na adresy podvodné „airdrop“ tokeny – neotvírej jejich odkazy a nic s nimi nedělej. Ručně skrytých: ${Object.keys(S.hiddenTokens || {}).length}${Object.keys(S.hiddenTokens || {}).length ? ' <button class="btn sec small" id="tokUnhide">zobrazit všechny ručně skryté</button>' : ''}</p></div>
    <div class="card"><h3>Exporty z burz</h3>
      <div class="row2"><input type="file" id="files" multiple accept=".csv,.txt,text/csv,text/plain"> <span class="small mut">Binance (Transaction History), Coinbase (Výpisy / Statements – CSV), Coinmate, Anycoin (objednávky i transakce), CoinBank (Obchody), WhaleBooks (vč. Coinbase). Exporty jsou společné pro všechny mince – ${ALLM ? 'každá mince si z nich bere jen svoje řádky' : `tady jsou vidět jen řádky ${SYM}`}. Duplicity mezi soubory se vyřadí.</span></div>
      <table><tr><th>Soubor</th><th>Formát</th><th>Burza</th><th class="n">${ALLM ? 'Řádky podle mincí' : SYM + ' řádků'}</th><th>Pozn.</th><th></th></tr>
      ${state.imports.map((im, i) => {
        let cnt, note;
        if (ALLM) {
          const parts = Object.keys(COINS).map(c => { const r = impFor(im, c); return r && r.events.length ? `${c} ${r.events.length}` : null; }).filter(Boolean);
          cnt = parts.join(' · ') || (im.text ? '0' : '–'); note = im.text ? (im.notes || []).join(' ') : 'Nahraj znovu – starý import má uložené jen ADA.';
        } else {
          const r = impFor(im, SYM);
          cnt = r ? r.events.length : '–'; note = r ? (r.notes || []).join(' ') : 'Nahraj znovu – starý import má uložené jen ADA.';
        }
        return `<tr><td class="small">${esc(im.fileName)}</td><td>${esc(im.format)}</td><td>${esc(im.source)}</td><td class="n">${cnt}</td><td class="small mut">${esc(note)}</td><td><button class="btn bad small" data-del="${i}">×</button></td></tr>`;
      }).join('') || '<tr><td colspan="6" class="mut">Zatím nic.</td></tr>'}
      </table></div>
    ${pairCard()}
    <div class="card"><h3>Záloha</h3><button class="btn sec" id="backup">Uložit zálohu (JSON)</button> <label class="btn sec">Obnovit ze zálohy<input type="file" id="restore" accept=".json" class="hidden"></label>
      <button class="btn bad" id="resetChain">Znovu stáhnout blockchain</button>${Platform.isAndroid ? '' : '<div id="autoBak"></div>'}</div>
    <div class="card"><h3>O aplikaci</h3>
      <p>Krypto správa <b>${C.VERSION}</b>${REPO ? ` · <a href="https://github.com/${esc(REPO)}" target="_blank" rel="noopener">github.com/${esc(REPO)}</a>` : ''}</p>
      ${REPO ? `<label class="row"><input type="checkbox" id="updChk" ${state.settings.updateCheck !== false ? 'checked' : ''}> Upozornit na novou verzi (nejvýš 1× za hodinu se zeptá GitHubu na číslo poslední verze – nic se neodesílá)</label>
      <div class="row2"><button class="btn sec small" id="reportBug">Nahlásit chybu / nápad</button> <span class="small mut">otevře hlášení na GitHubu s verzí a logem – adresy se automaticky zamaskují</span></div>
      <div class="row2"><button class="btn sec small" id="updNow">Zkontrolovat teď</button> <span class="small mut">${state.update && state.update.at ? 'naposledy ' + new Date(state.update.at).toLocaleString('cs-CZ') + (state.update.latest ? ' · poslední verze ' + esc(state.update.latest) : '') : ''}</span></div>` : '<p class="small mut">Kontrola nových verzí není v této kopii nastavená.</p>'}
      ${window.ZMENY ? `<details><summary>Co je nového</summary>${changeList(parseChanges(window.ZMENY))}</details>` : ''}</div>
    <div class="card" id="donateCard"><h3>Podpořit vývoj</h3>
      <p class="small">Appka je zdarma. Pokud ti pomáhá, můžeš autorovi poslat libovolnou částku <b>ADA</b> nebo <b>BTC</b>:</p>
      <div class="donate">${qrImg(donateAddr(), 'QR kód ADA adresy pro dar')}
      <div><p class="small"><b>ADA</b> (Cardano)</p>
      <div class="mono small" style="word-break:break-all">${donateAddr()}</div>
      <div class="row2"><button class="btn sec small" id="copyDonate">Kopírovat ADA adresu</button></div></div></div>
      <div class="donate" style="margin-top:14px">${qrImg(donateBtc(), 'QR kód BTC adresy pro dar')}
      <div><p class="small"><b>BTC</b> (Bitcoin)</p>
      <div class="mono small" style="word-break:break-all">${donateBtc()}</div>
      <div class="row2"><button class="btn sec small" id="copyDonateBtc">Kopírovat BTC adresu</button></div></div></div></div>`;
  }

  /* ---------- telefon: upozornění, zámek a widget (nativní část: Hlidac.java, Widget.java) ---------- */
  const PH = Platform.phone;
  const curMul = cur => { const r = RATES(); return cur === 'USD' ? 1 : cur === 'EUR' ? (r.usd && r.eur ? r.usd / r.eur : null) : r.usd || null; };   // 1 USD ve zvolené měně
  const inCur = (v, cur) => { const n = C.fmtN(v, Math.min(6, (String(v).split('.')[1] || '').length)); return cur === 'USD' ? '$' + n : n + ' ' + CURL[cur]; };
  const alTitle = a => `${a.sym} ${a.dir === 'up' ? 'nad' : 'pod'} ${inCur(a.val, a.cur)}`;
  const usdOf = sym => { const p = livePx(sym), r = ALL.R[sym]; return p ? p.usd : r ? r.summary.priceUsd : null; };
  const alSyms = () => [...new Set([...ALL.syms, ...tileKeys()])].filter(x => COINS[x]);
  /** dny, kdy další mince přejdou přes 3 roky; drobné (odměny ze stakingu) se sčítají, dokud nedají aspoň 500 Kč */
  function testDays() {
    const out = [];
    for (const sym of ALL.syms) {
      const r = ALL.R[sym], p = r.summary.priceCzk || 0, L = r.lots.filter(l => !l.exempt).sort((a, b) => a.exemptFrom < b.exemptFrom ? -1 : 1); let q = 0;
      L.forEach((l, i) => { q += l.ada; if (q * p >= 500 && (!L[i + 1] || L[i + 1].exemptFrom !== l.exemptFrom)) { out.push({ id: sym + ':' + l.exemptFrom, sym, day: l.exemptFrom, qty: q, czk: q * p }); q = 0; } });
    }
    return out.sort((a, b) => a.day < b.day ? -1 : 1).slice(0, 60);
  }
  const testTxt = t => `${C.fmtN(t.qty, Math.min(4, (COINS[t.sym] || {}).dp || 4))} ${t.sym} (teď asi ${K(t.czk)})`;
  /** co má telefon hlídat a ukázat ve widgetu; adresy ani historie se do souboru nedávají */
  function watchData() {
    const cur = CUR(), mul = curMul(cur); if (!ALL || !mul) return null;
    const S = state.settings, A = S.alerts || {}, bin = LV ? LV.plan().bin : {}, by = {}; let fixed = 0;
    const add = (sym, o) => { if (by[sym]) by[sym].qty += o.qty; else by[sym] = Object.assign({ sym }, o); };
    for (const sym of new Set([...alSyms(), ...(A.price || []).map(a => a.sym)])) {
      const r = ALL.R[sym], usd = COINS[sym] ? usdOf(sym) : null; if (!(usd > 0)) continue;
      add(sym, { pair: bin[sym] ? sym + 'USDT' : '', cg: COINS[sym].cg || '', qty: r ? holdings(sym, r.summary) : 0, usd, open: (LV && LV.ref('px', sym, 'h24')) || 0 });
    }
    const key = {};
    for (const t of netTokens()) {
      if (t.hidden || !(t.val > 0)) continue;
      const k = t.net === 'ADA' ? t.id.slice(4) : '', b = Live.BIN_TOKENS[k], tp = k && (state.tokenPrices || {})[k];
      if (!b && !(tp && tp.id)) { fixed += t.val; continue; }
      const sym = b || t.sym; if (by[sym] && !b) { fixed += t.val; continue; }   // stejný ticker jako jiná mince → jen do součtu
      key[t.id] = sym; add(sym, { pair: b && bin[b] ? b + 'USDT' : '', cg: (tp && tp.id) || '', qty: t.qty, usd: t.usd, open: (LV && LV.ref('tok', k, 'h24')) || 0 });
    }
    return { v: 1, at: Date.now(), mul, unit: CURL[cur], hide: hideAmt, total: S.widgetTotal !== false, light: S.theme === 'light', fixed, coins: Object.values(by), show: tileKeys().map(k => key[k] || k).filter(k => by[k]).slice(0, 3),
      alerts: (A.price || []).filter(a => !a.hit && curMul(a.cur)).map(a => ({ id: a.id, sym: a.sym, up: a.dir === 'up', usd: a.val / curMul(a.cur), title: alTitle(a) })),
      test: A.test ? testDays().map(t => ({ id: t.id, day: t.day, title: `${t.sym}: další mince jsou přes 3 roky`, text: hideAmt ? 'Jejich prodej je teď bez daně.' : `${testTxt(t)} – prodej je teď bez daně.` })) : [] };
  }
  let watchAt = 0, watchT = null;
  /** předat telefonu čerstvá čísla (hned / za chvíli / nejvýš 1× za minutu při živých cenách) */
  function pushWatch(wait) {
    if (!PH || !ALL) return; clearTimeout(watchT);
    const go = () => { watchAt = Date.now(); try { const w = watchData(); if (w) PH.watch(w); } catch (e) { log('Widget: ' + e.message); } };
    if (wait) watchT = setTimeout(go, wait); else go();
  }
  /** která upozornění na cenu mezitím cinkla → v appce „upozorněno“ */
  async function readFired() {
    const L = PH && (state.settings.alerts || {}).price; if (!L || !L.length) return;
    const f = PH.info().fired || {}; let n = 0; for (const a of L) if (!a.hit && f[a.id]) { a.hit = f[a.id]; n++; }
    if (n) { await save(); render(); }
  }
  if (PH) {
    window.__phone = msg => { if (msg) status(msg); if (tab === 'nastaveni') render(); };
    document.addEventListener('visibilitychange', () => { if (!state) return; if (document.hidden) pushWatch(0); else readFired(); });
  }
  function phoneCard() {
    if (!PH) return '';   // jen v telefonu; upozornění patří telefonu a s PC se nesynchronizují
    const A = state.settings.alerts || {}, L = A.price || [], i = PH.info(), cur = CUR(), syms = alSyms(), sel = syms.includes(ui.alSym) ? ui.alSym : syms[0], days = testDays(), usd = usdOf(sel);
    const row = a => `<div class="inc-r"><div class="inc-m"><b class="nomask">${esc(alTitle(a))}</b><div class="small mut">${a.hit ? 'upozorněno ' + new Date(a.hit).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'hlídám'}</div></div><div class="inc-b">${a.hit ? `<button class="btn sec small" data-alagain="${esc(a.id)}">Hlídat znovu</button>` : ''}<button class="btn sec small" data-aldel="${esc(a.id)}" aria-label="Smazat upozornění">✕</button></div></div>`;
    return `<div class="card" id="alertCard"><h3>Upozornění v telefonu</h3>
      ${(L.some(a => !a.hit) || A.test) && !i.notif ? '<div class="warnbox">Telefon téhle appce upozornění nepovoluje, takže nic nepřijde. <button class="btn small" id="alPerm">Povolit</button></div>' : ''}
      <div class="row2"><select id="alSym" aria-label="Mince">${syms.map(x => `<option${x === sel ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select><select id="alDir" aria-label="Směr"><option value="up"${ui.alDir === 'down' ? '' : ' selected'}>nad</option><option value="down"${ui.alDir === 'down' ? ' selected' : ''}>pod</option></select><input type="text" inputmode="decimal" autocomplete="off" id="alVal" value="${esc(ui.alVal || '')}" placeholder="cena v ${CURL[cur]}" aria-label="Cena v ${CURL[cur]}" style="width:110px"><button class="btn small" id="alAdd">Hlídat</button></div>
      <div class="small mut nomask">${usd > 0 ? `${esc(sel)} teď ${PU(usd)}` : ''}</div>${L.map(row).join('')}
      <label class="row"><input type="checkbox" id="alTest" ${A.test ? 'checked' : ''}> <span>Dát vědět, když další mince přejdou přes 3 roky<span class="small mut"><br>${days.length ? `nejbližší ${DK(days[0].day)}: <span class="amt">${testTxt(days[0])}</span>` : 'všechno už je přes 3 roky'}</span></span></label>
      <p class="small mut">Telefon se dívá asi každou půlhodinu, i když je appka zavřená. Když šetří baterii, může to přijít později. Upozornění na cenu přijde jednou, pak ho jde zapnout znovu.${i.run ? ` Naposledy se díval ${new Date(i.run).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}${i.err ? ` (${esc(i.err)})` : ''}.` : ''}</p></div>
    <div class="card" id="phoneCard"><h3>Zámek a widget</h3>
      <label class="row"><input type="checkbox" id="phLock" ${i.lock ? 'checked' : ''} ${i.secure ? '' : 'disabled'}> <span>Odemykat appku otiskem, obličejem nebo PINem telefonu<span class="small mut"><br>${i.secure ? 'Zamkne se po minutě mimo appku.' : 'Nejdřív si v telefonu nastav zámek obrazovky.'}</span></span></label>
      <label class="row"><input type="checkbox" id="phTotal" ${state.settings.widgetTotal !== false ? 'checked' : ''}> <span>Ve widgetu ukazovat hodnotu portfolia<span class="small mut"><br>Jinak jen ceny. Skryje se i okem nahoře.</span></span></label>
      <div class="row2">${i.canPin ? '<button class="btn sec small" id="phPin">Přidat widget na plochu</button>' : '<span class="small mut">Widget přidáš podržením prstu na ploše → Widgety → Krypto správa.</span>'}</div></div>`;
  }

  /* ---------- exporty CSV ---------- */
  function csv(rows) { return '﻿' + rows.map(r => r.map(v => { if (typeof v === 'number') return String(Math.round(v * 1e6) / 1e6).replace('.', ','); const s = String(v == null ? '' : v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';')).join('\r\n'); }
  async function exportCsv(kind) {
    let rows, name = `ada_${kind}_${C.dayKey(Date.now())}.csv`;
    if (kind === 'rewards') rows = [['datum_pripsani', 'epocha', 'ada', 'cena_usd', 'cena_czk', 'hodnota_usd', 'hodnota_czk', 'pool', 'osvobozeno_od']].concat(R.events.filter(e => e.rk === 'reward').reverse().map(e => [e.day, e.epoch, e.ada, e.usdPrice, e.czkPrice, e.usdPrice != null ? e.usdPrice * e.ada : '', e.valueCzk, e.pool, C.exemptFrom(e.day)]));
    if (kind === 'lots') rows = [['nabyto', 'typ', 'zdroj', 'zbyva_ada', 'puvodne_ada', 'drzeno_dni', 'osvobozeno_od', 'osvobozeno', 'porizovaci_cena_czk']].concat(R.lots.map(l => [l.day, KIND[l.kind] || l.kind, l.source, l.ada, l.ada0, l.heldDays, l.exemptFrom, l.exempt ? 'ano' : 'ne', l.ada * l.costPer]));
    if (kind === 'events') rows = [['datum', 'zdroj', 'typ', 'zarazeni', 'ada', 'hodnota_czk', 'ocenění', 'parovano', 'hash', 'poznamka']].concat(R.events.slice().reverse().map(e => [new Date(e.date).toISOString(), e.source, e.flow || e.kind, KIND[e.rk] || e.rk, e.ada, e.valueCzk, e.valueSrc, e.match ? 'ano' : '', e.hash || '', e.note || '']));
    if (kind === 'years') rows = [['rok', 'prodano_ada', 'prijem_czk', 'prijem_osvobozeny_3roky', 'prijem_mladsi', 'naklady_mladsi', 'ostatni_krypto', 'zaklad_limit', 'v_limitu', 'zdanitelny_zisk', 'staking_ada', 'staking_czk', 'staking_usd', 'nakoupeno_ada', 'nakoupeno_czk']].concat(Object.values(R.years).sort((a, b) => a.year - b.year).map(y => [y.year, y.salesAda, y.income, y.incomeExempt, y.incomeNon, y.costNon, y.otherCrypto, y.limitBase, y.withinLimit ? 'ano' : 'ne', y.taxableSales, y.rewardsAda, y.rewardsCzk, y.rewardsUsd, y.buysAda, y.buysCzk]));
    if (kind === 'sales') { rows = [['datum_prodeje', 'burza', 'ada_dil', 'lot_nabyt', 'drzeno_dni', 'osvobozeno', 'prijem_czk', 'naklad_czk', 'pravidla']]; R.sales.forEach(s => s.parts.forEach(p => rows.push([s.day, s.source, p.ada, p.lotDay || 'chybí', p.heldDays, p.exempt ? 'ano' : 'ne', p.income, p.cost, s.old ? 'stará (do 14. 2. 2025)' : 'od 15. 2. 2025']))); }
    const content = csv(rows);
    try { const p = await Platform.saveFile(name, 'text/csv', content); status('Uloženo: ' + (p || name)); }
    catch (e) { status('Export selhal: ' + e.message, true); }
  }

  /* ---------- render + události ---------- */
  /* ---------- synchronizace PC ↔ mobil ---------- */
  const ui2 = { scanning: false };
  function pairCard() {
    const p = state.pair;
    if (!Platform.isAndroid) {
      if (!p) return `<div class="card"><h3>Synchronizace s mobilem</h3>
        <p class="small">Mobil s appkou si přes <b>domácí Wi-Fi</b> převezme a průběžně vyměňuje nastavení s PC – adresy, xpub, exporty z burz a ruční úpravy. Doma převezme i data stažená na PC (blockchain, ceny), takže ukazuje totéž co PC; mimo domov si je stahuje sám. Nic nejde přes cizí server, přenos je šifrovaný.</p>
        <button class="btn" id="pairOn">Zapnout a spárovat mobil</button></div>`;
      return `<div class="card"><h3>Synchronizace s mobilem</h3>
        <div class="pairbox"><div id="pairQr" class="pairqr"><span class="small mut">načítám…</span></div>
        <div style="flex:1;min-width:220px">
          <p class="small">V mobilu otevři <b>Krypto správa → Nastavení → Synchronizace s PC</b> a naskenuj QR kód. Mobil musí být na stejné Wi-Fi jako tohle PC.</p>
          <div id="pairStat" class="small mut"></div>
          <details class="small"><summary>Párovací kód jako text</summary><div id="pairCode" class="mono small" style="word-break:break-all;margin:6px 0"></div><button class="btn sec small" id="pairCopy">Kopírovat kód</button></details>
          <div class="row2"><button class="btn sec small" id="pairNew">Nový párovací kód</button> <button class="btn bad small" id="pairOff">Vypnout synchronizaci</button></div>
          <p class="small mut">Kód je tajný – kdo ho má, vidí tvoje adresy. Nový kód odpojí dříve spárovaný mobil.</p>
          <details class="small" id="pairHelp"><summary><b>Mobil se nepřipojí?</b></summary>
            <ol style="margin:6px 0;padding-left:18px">
              <li>Mobil i PC musí být na <b>stejné Wi-Fi</b> (ne mobilní data, ne host síť routeru).</li>
              <li>Ve Windows musí být Wi-Fi nastavená jako <b>Soukromá síť</b>: Nastavení → Síť a internet → Wi-Fi → (tvoje síť) → Typ profilu sítě = Soukromá.</li>
              <li><b>Windows firewall</b> musí appku pustit: Start → napiš „Povolit aplikaci přes bránu Windows Firewall“ → Změnit nastavení → Povolit jinou aplikaci → Procházet → vyber <span id="pairExe" class="mono">python.exe ze složky appky</span> → Přidat → zaškrtni <b>Soukromá</b> → OK. Pokud už tam „python“ je, jen zaškrtni Soukromá (u všech řádků python).</li>
              <li>Když se změní adresa PC (výše), spáruj mobil znovu přes QR.</li>
            </ol></details>
        </div></div></div>`;
    }
    if (!p) return `<div class="card"><h3>Synchronizace s PC</h3>
      <p class="small">Na PC otevři <b>Nastavení → Synchronizace s mobilem → Zapnout</b> a naskenuj zobrazený QR kód. Mobil musí být na stejné Wi-Fi.</p>
      ${ui2.scanning ? `<video id="pairVideo" class="pairvideo" muted></video><div class="row2"><button class="btn sec" id="pairScanStop">Zrušit skenování</button></div>`
        : `<div class="row2"><button class="btn" id="pairScan">Naskenovat QR z PC</button></div>`}
      <details class="small"><summary>Nebo vlož párovací kód</summary><textarea id="pairCodeIn" rows="3" style="width:100%" placeholder="KS1:…"></textarea><button class="btn sec small" id="pairGo">Spárovat</button></details></div>`;
    return `<div class="card"><h3>Synchronizace s PC</h3>
      <p class="small">Spárováno s PC (${esc((p.lastHost || p.hosts[0]) + ':' + p.port)}). Synchronizuje se při otevření appky, když jsi na stejné Wi-Fi jako PC – převezme nastavení i data stažená na PC (PC appka musí běžet). Mimo domov si data stahuje sám.</p>
      <p class="small mut">${p.lastAt ? 'Naposledy ' + new Date(p.lastAt).toLocaleString('cs-CZ') + ' · ' + ({ same: 'beze změn', pull: 'převzato z PC', push: 'odesláno do PC' }[p.lastAct] || '') : 'Zatím nesynchronizováno.'}</p>
      <div class="row2"><button class="btn" id="pairSync">Synchronizovat teď</button> <button class="btn bad small" id="pairUnpair">Zrušit spárování</button></div></div>`;
  }
  /* ---------- automatické zálohy na PC ---------- */
  async function fillBackups() {
    if (!$('#autoBak')) return;
    const r = await Platform.backups(), box = $('#autoBak'); if (!r || !box) return;
    const mb = n => n >= 1e6 ? C.fmtN(n / 1e6, 1) + ' MB' : C.fmtN(n / 1e3, 0) + ' kB';
    box.innerHTML = `<p class="small"><b>Automatické zálohy na tomhle PC</b> – každý den jedna, 14 dní zpět, a k tomu jedna za měsíc rok zpět. Nikam se neposílají.</p>
      ${r.list.length ? `<div class="tw" style="max-height:260px"><table class="small"><tr><th>Stav ze dne</th><th class="n">Velikost</th><th></th></tr>${r.list.map(b => `<tr><td>${DK(b.day)}${b.time ? ` ${esc(b.time.slice(0, 2))}:${esc(b.time.slice(2, 4))} <span class="mut">(před obnovou)</span>` : ''}</td><td class="n">${mb(b.size)}</td><td><button class="btn sec small" data-bak="${esc(b.name)}">Obnovit</button></td></tr>`).join('')}</table></div>` : '<p class="small mut">Zatím žádná – první vznikne zítra při prvním uložení.</p>'}
      <p class="small mut">Složka: ${esc(r.dir)}</p>`;
  }
  /** nahradí stav zálohou; spárování s mobilem zůstává */
  async function applyBackup(s, done) {
    if (!s || !s.settings) { status('Tohle není záloha Krypto správy.', true); return; }
    const keep = state.pair; state = Object.assign(defState(), s); delete state.pair; if (keep) state.pair = keep;
    await save(); render(); status(done);
  }

  async function fillPair() {
    const p = state.pair, box = $('#pairQr'); if (!box || !p || p.role !== 'pc') return;
    const info = await PR.pcInfo();
    if (!info) return;
    const st = $('#pairStat');
    if (!info.enabled || !info.running) {
      box.innerHTML = ''; if (st) st.innerHTML = `<span style="color:var(--badtxt)">Server pro mobil neběží${info.error ? ' (' + esc(info.error) + ')' : ''}. Dej „Nový párovací kód“, případně restartuj appku.</span>`; return;
    }
    if (!info.ips.length) { box.innerHTML = ''; if (st) st.innerHTML = '<span style="color:var(--badtxt)">PC není připojené k žádné domácí síti.</span>'; return; }
    const code = Pair.code(info.ips, info.port, p.k);
    if (box.dataset.code !== code) { box.innerHTML = Pair.qrSvg(code); box.dataset.code = code; }
    const c = $('#pairCode'); if (c && c.textContent !== code) c.textContent = code;
    const ex = $('#pairExe'); if (ex && info.exe && ex.textContent !== info.exe) ex.textContent = info.exe;
    const hp = $('#pairHelp'); if (hp && !info.lastPhone && !hp.dataset.auto) { hp.open = true; hp.dataset.auto = '1'; }
    if (st) st.textContent = `Adresa PC: ${info.ips.join(', ')} · port ${info.port}` + (info.lastPhone ? ' · mobil naposledy ' + new Date(info.lastPhone).toLocaleString('cs-CZ') : ' · mobil se zatím nepřipojil');
  }
  async function pairHandle(id) {
    try {
      if (id === 'pairOn' || id === 'pairNew') {
        if (id === 'pairNew' && !confirm('Vytvořit nový párovací kód? Dosud spárovaný mobil se odpojí a bude potřeba ho spárovat znovu.')) return true;
        await PR.pcEnable(); render(); return true;
      }
      if (id === 'pairOff') { if (!confirm('Vypnout synchronizaci s mobilem?')) return true; await PR.pcDisable(); render(); return true; }
      if (id === 'pairCopy') { const c = $('#pairCode'); if (c) { await navigator.clipboard.writeText(c.textContent); status('Párovací kód zkopírován.'); } return true; }
      if (id === 'pairScan') {
        ui2.scanning = true; render();
        const v = $('#pairVideo');
        try {
          await PR.scan(v, async code => { ui2.scanning = false; render(); await PR.phonePair(code); render(); });
        } catch (e) { ui2.scanning = false; render(); status('Kamera nejde spustit (' + (e.name || e.message) + '). Povol appce kameru, nebo vlož párovací kód ručně.', true); }
        return true;
      }
      if (id === 'pairScanStop') { PR.stopScan(); ui2.scanning = false; render(); return true; }
      if (id === 'pairGo') { const t = $('#pairCodeIn'); await PR.phonePair(t ? t.value : ''); render(); return true; }
      if (id === 'pairSync') {
        if (busy) { phoneSyncQueued = true; status('Běží aktualizace dat – synchronizace s PC proběhne hned po ní, nemusíš nic dělat.'); return true; }
        await PR.phoneSync({ manual: true }); return true;
      }
      if (id === 'pairUnpair') { if (!confirm('Zrušit spárování s PC? Data v mobilu zůstanou.')) return true; await PR.phoneUnpair(); render(); return true; }
    } catch (e) { status('Synchronizace: ' + e.message, true); return true; }
    return false;
  }

  const viewFn = () => SYM === 'ALL' ? (tab === 'nastaveni' ? vSharedSettings : tab === 'casovy' ? vCasovy : vAll) : { prehled: vPrehled, odmeny: vOdmeny, loty: vLoty, pohyby: vPohyby, dane: vDane, nastaveni: vNastaveni }[tab];
  function render() {
    applyCustomCoins();
    SYM = state.coin || 'ADA';
    if (SYM !== 'ALL' && !COINS[SYM]) SYM = 'ADA';
    SY = SYM === 'ALL' ? '' : COIN().sy; DP = SYM === 'ALL' ? 2 : COIN().dp;
    recompute();
    const sel = $('#coinSel');
    if (sel) {
      const opts = ['ALL', ...Object.keys(COINS)];
      const have = new Set(ALL.syms);
      sel.innerHTML = opts.map(o => `<option value="${o}" ${o === SYM ? 'selected' : ''}>${o === 'ALL' ? 'Všechny mince' : o + (have.has(o) ? '' : ' (bez dat)')}</option>`).join('');
    }
    const allMode = SYM === 'ALL';
    const hasRw = isADA() || (!allMode && R && R.events.some(e => e.rk === 'reward'));
    document.querySelectorAll('#tabs button').forEach(b => {
      const hide = allMode ? b.dataset.tab !== 'prehled' && b.dataset.tab !== 'nastaveni' : (b.dataset.tab === 'odmeny' && !hasRw);
      b.classList.toggle('hidden', hide);
    });
    if ((allMode && tab !== 'prehled' && tab !== 'nastaveni' && tab !== 'casovy') || (!allMode && tab === 'casovy') || (tab === 'odmeny' && !hasRw)) tab = 'prehled';
    document.body.classList.toggle('allmode', allMode); document.body.classList.toggle('hideamt', hideAmt);
    ui.hx = null; $('#view').innerHTML = viewFn()(); fitHist();
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab && !b.dataset.goto));
    $('#btnCur').textContent = CURL[CUR()] + ' ⇄';
    $('#btnTheme').innerHTML = state.settings.theme === 'light'
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
    $('#btnTheme').title = state.settings.theme === 'light' ? 'Přepnout na tmavý režim' : 'Přepnout na světlý režim';
    const bt = allMode ? (PCW() ? { prehled: 'Celkový přehled', casovy: 'Časový test', nastaveni: 'Nastavení a párování' }[tab] || 'Krypto správa' : 'Krypto správa') : PCW() ? `${(COINS[SYM] || {}).name || SYM} (${SYM})` : `${ICON[SYM] || ''} ${SYM}`.trim();
    $('#brandTxt').textContent = bt; document.title = bt;
    if (tab === 'nastaveni') { fillPair(); fillBackups(); }
    renderSide();
    const eye = $('#btnEye'); if (eye) { eye.classList.toggle('on', hideAmt); eye.title = hideAmt ? 'Ukázat částky' : 'Skrýt částky'; eye.setAttribute('aria-pressed', hideAmt ? 'true' : 'false'); }
    if (hideAmt) { maskAmounts($('#view')); maskAmounts($('#side')); }
    pushWatch(1500);
  }

  async function handleFiles(files) {
    let n = 0;
    for (const f of files) {
      const text = await readText(f);
      const imp = C.importFile(f.name, text);
      const hash = simpleHash(text);
      state.imports = state.imports.filter(x => x.hash !== hash);
      imp.hash = hash; imp.importedAt = Date.now(); imp.text = text;
      state.imports.push(imp); n++;
      const per = Object.keys(COINS).map(c => { const r = impFor(imp, c); return r && r.events.length ? `${c} ${r.events.length}` : null; }).filter(Boolean);
      log(`${f.name}: ${imp.format} / ${imp.source} → ${per.join(', ') || 'žádné řádky sledovaných mincí'}${imp.notes.length ? ' · ' + imp.notes.join(' ') : ''}`);
    }
    await save(); render(); status(`Načteno souborů: ${n}`);
    setTimeout(() => $('#log').classList.add('hidden'), 6000);
  }
  function readText(f) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => { const buf = new Uint8Array(r.result); let t = new TextDecoder('utf-8').decode(buf); if (t.includes('�')) { try { t = new TextDecoder('windows-1250').decode(buf); } catch (e) { } } res(t); };
      r.onerror = rej; r.readAsArrayBuffer(f);
    });
  }
  function simpleHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16) + ':' + s.length; }

  async function syncOther(sym) {
    const c = COINS[sym] || {}, cd = CD(sym);
    log(`${sym}: aktualizuji…`);
    let chainErr = null;
    if (Chains.SYNC[sym] && (cd.settings.sources || []).length) { try { await Chains.SYNC[sym](cd, log, { save, cgKey: state.settings.cgKey }); cd.lastSync = Date.now(); } catch (e) { chainErr = e; } await save(); }
    if (!chainErr && sym === 'BTC' && cd.chain) { // kam šly nespárované výběry z burz
      try {
        const r = computeCoin(sym, 0);
        const items = r.events.filter(e => e.kind === 'withdraw' && e.unmatched && e.hash).map(e => ({ hash: e.hash, net: e.net != null ? e.net : e.ada }));
        if (await Chains.btcWithdrawDest(cd, items, log)) await save();
      } catch (e) { log('BTC výběry: ' + e.message); }
    }
    await Chains.syncPrice(state, sym, log, { cg: c.cg, cgKey: state.settings.cgKey }); await save();
    if (chainErr) throw chainErr;
  }
  let syncQueued = false;
  async function doSync() {
    if (busy) { syncQueued = true; status('Ještě běží předchozí aktualizace – po jejím dokončení se spustí znovu pro ' + SYM + '.'); return; }
    busy = true; $('#btnSync').disabled = true; $('#log').textContent = '';
    try {
      status('Aktualizuji…');
      const fails = [];
      if (SYM !== 'ADA') {
        const list = SYM === 'ALL' ? coinsWithData().filter(x => x !== 'ADA') : [SYM];
        for (const sym of list) { try { await syncOther(sym); } catch (e) { fails.push(`${sym}: ${e.message}`); log(`CHYBA ${sym}: ${e.message}`); } }
        const years = [];
        for (const sym of list) {
          importEventsFor(sym).events.forEach(e => years.push(new Date(e.date).getUTCFullYear()));
          const ch = chainFor(sym).chain; Object.values(ch.txs || {}).forEach(t => years.push(new Date(t.time).getUTCFullYear()));
          (ch.rewards || []).forEach(r => r.date && years.push(new Date(r.date).getUTCFullYear()));
        }
        await Sync.syncPrices(state, log, years.length ? Math.min(...years) : 2018);
        if (fails.length) { await save(); status('Aktualizace selhala – ' + fails.join(' · '), true); if (SYM !== 'ALL') return; }
        else if (SYM !== 'ALL') { CD().lastSync = Date.now(); await save(); status('Hotovo – ' + SYM + ' aktualizováno ' + new Date().toLocaleString('cs-CZ')); setTimeout(() => $('#log').classList.add('hidden'), 4000); return; }
      }
      await Sync.syncChain(state, log);
      await save();
      try {
        recompute();
        const items = R.events.filter(e => e.flow === 'withdraw' && e.unmatched && e.hash).map(e => ({ hash: e.hash, net: e.net != null ? e.net : e.ada, source: e.source }));
        await Sync.discover(state, items, log); await save();
        recompute();
        const outs = R.events.filter(e => e.flow === 'chain_out' && (!e.match || e.matchSrc === 'DEX swap') && e.ada >= 1).map(e => e.hash);
        await Sync.destinations(state, outs, log); await save();
        await Sync.syncTokens(state, log); await save();
      } catch (e) { log('Hledání dalších peněženek selhalo: ' + e.message); }
      const years = [];
      (state.imports || []).forEach(im => im.events.forEach(e => years.push(new Date(e.date).getUTCFullYear())));
      (state.chain && state.chain.rewards || []).forEach(r => years.push(new Date(C.epochStart(r.spendable)).getUTCFullYear()));
      await Sync.syncPrices(state, log, years.length ? Math.min(...years) : 2018);
      state.lastSync = Date.now();
      await save();
      if (!fails.length) {
        if (SYM === 'ALL') { state.fullSyncAt = state.lastSync; await save(); }   // úplná aktualizace všech mincí bez chyby (pro synchronizaci s PC)
        status('Hotovo – data aktualizována ' + new Date().toLocaleString('cs-CZ')); setTimeout(() => $('#log').classList.add('hidden'), 4000);
      }
    } catch (e) {
      log('CHYBA: ' + e.message); status('Aktualizace selhala: ' + e.message, true);
      await save();
    } finally { busy = false; $('#btnSync').disabled = false; render(); if (LV) LV.tick(true); setTimeout(() => { if (!busy) $('#log').classList.add('hidden'); }, 4000); if (syncQueued) { syncQueued = false; setTimeout(doSync, 300); } else if (phoneSyncQueued) { phoneSyncQueued = false; setTimeout(() => PR.phoneSync({ manual: true }), 300); } }
  }

  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'coinQ') { e.preventDefault(); const b = document.getElementById('coinFind'); if (b) b.click(); } });
  document.addEventListener('click', async ev => {
    if (ev.target && ev.target.id && /^pair/.test(ev.target.id) && await pairHandle(ev.target.id)) return;
    const t = ev.target;
    if (t.closest('#tabs button')) {
      const b = t.closest('#tabs button'); tab = b.dataset.tab; if (!busy) $('#log').classList.add('hidden'); render();
      if (b.dataset.goto === 'donate') { const c = document.getElementById('donateCard'); if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1600); } }
      return;
    }
    const sd = t.closest && t.closest('[data-side]');
    if (sd) {
      const v = sd.dataset.side;
      if (v === 'export') { if (!ALL) recompute(); return Report.open(exportCtx()); }
      if (v === 'addcoin') { state.coin = 'ALL'; tab = 'nastaveni'; await save(); render(); const c = document.getElementById('addCoinCard'); if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'start' }); const q = document.getElementById('coinQ'); if (q) q.focus(); } return; }
      if (v === 'donate') { state.coin = 'ALL'; tab = 'nastaveni'; await save(); render(); const c = document.getElementById('donateCard'); if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1600); } return; }
      const [sym, tb] = v.split(':'); state.coin = sym; tab = tb || 'prehled'; if (!busy) $('#log').classList.add('hidden'); await save(); render(); window.scrollTo(0, 0); return;
    }
    if (t.id === 'coinFind') {
      const q = ($('#coinQ') || {}).value || ''; ui.coinQ = q.trim(); if (!ui.coinQ) return;
      ui.coinRes = 'busy'; render();
      try {
        const r = await Platform.http('GET', 'https://api.coingecko.com/api/v3/search?query=' + encodeURIComponent(ui.coinQ), null, state.settings.cgKey ? { 'x-cg-demo-api-key': state.settings.cgKey } : {});
        if (!r.ok || r.status >= 300) throw new Error('CoinGecko HTTP ' + r.status);
        ui.coinRes = (JSON.parse(r.body || '{}').coins || []).slice(0, 8).map(c => ({ id: String(c.id || ''), name: String(c.name || ''), sym: String(c.symbol || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10), rank: c.market_cap_rank || null, thumb: String(c.thumb || ''), large: String(c.large || '') })).filter(c => c.id && c.sym);
      } catch (e) { ui.coinRes = 'Hledání selhalo: ' + e.message; }
      return render();
    }
    if (t.dataset && t.dataset.addcoin != null && Array.isArray(ui.coinRes)) {
      const c = ui.coinRes[+t.dataset.addcoin], S = state.settings; if (!c) return;
      S.customCoins = (S.customCoins || []).filter(x => x.sym !== c.sym).concat({ sym: c.sym, name: c.name, cg: c.id, img: c.large || c.thumb, dp: 4, at: Date.now() });
      S.removedCoins = (S.removedCoins || []).filter(x => x !== c.sym);
      ui.coinRes = null; ui.coinQ = ''; applyCustomCoins();
      state.coin = c.sym; tab = 'prehled'; await save(); render();
      status(`${c.sym} přidána. Stahuji ceny…`);
      try { await Chains.syncPrice(state, c.sym, log, { cg: c.id, cgKey: S.cgKey }); await save(); } catch (e) { log('Cena: ' + e.message); }
      render(); return status(`${c.name} (${c.sym}) je v appce. Data se načtou z nahraných exportů z burz – případně nahraj export v Nastavení.`);
    }
    if (t.dataset && t.dataset.delcustom) {
      const x = t.dataset.delcustom, S = state.settings;
      S.customCoins = (S.customCoins || []).filter(c => c.sym !== x);
      if (state.coinData) delete state.coinData[x];
      if (state.prices && state.prices.coins) delete state.prices.coins[x];
      if (state.coin === x) state.coin = 'ALL';
      await save(); return render();
    }
    if (t.id === 'rmCancel') { ui.rmArm = null; return render(); }
    if (t.id === 'rmCoin') {
      if (ui.rmArm !== SYM) { ui.rmArm = SYM; render(); setTimeout(() => { if (ui.rmArm) { ui.rmArm = null; render(); } }, 10000); return; }
      const S = state.settings, sym = SYM; ui.rmArm = null;
      S.removedCoins = (S.removedCoins || []).filter(c => c !== sym).concat(sym);
      S.hiddenCoins = (S.hiddenCoins || []).filter(c => c !== sym);
      if (sym === 'ADA') { S.stakeAddresses = []; state.chain = null; state.overrides = {}; }
      else if (state.coinData) delete state.coinData[sym];
      state.coin = 'ALL'; tab = 'prehled'; await save(); recompute(); render();
      return status(`${sym} odstraněna z appky. Vrátit jde v levém menu → Další mince → ↺ (adresy je pak potřeba zadat znovu).`);
    }
    if (t.dataset && (t.dataset.hidecoin || t.dataset.showcoin)) {
      const S = state.settings, x = t.dataset.hidecoin || t.dataset.showcoin;
      S.hiddenCoins = (S.hiddenCoins || []).filter(c => c !== x); if (t.dataset.hidecoin) S.hiddenCoins.push(x);
      if (t.dataset.showcoin) S.removedCoins = (S.removedCoins || []).filter(c => c !== x);
      await save(); recompute(); return render();
    }
    if (t.dataset && t.dataset.pmove) {
      const ks = shownTiles(), i = ks.indexOf(t.dataset.k), j = i + +t.dataset.pmove; if (i < 0 || j < 0 || j >= ks.length) return;
      [ks[i], ks[j]] = [ks[j], ks[i]]; return saveTiles(ks);
    }
    if (t.id === 'ptEdit') { ui.pt = !ui.pt; return render(); }
    if (t.dataset && t.dataset.ptile) {
      const k = t.dataset.ptile, cur = tileKeys(), add = !cur.includes(k);
      state.settings.priceTiles = add ? cur.concat(k) : cur.filter(x => x !== k);
      await save(); render();
      if (add && LV && COINS[k] && !LV.px[k]) LV.refresh();
      return;
    }
    if (t.closest && t.closest('#btnEye')) { hideAmt = !hideAmt; try { localStorage.setItem('ks-hide', hideAmt ? '1' : '0'); } catch (e) { /* nic */ } return render(); }
    if (t.dataset && t.dataset.ctf) { ui.ctF = t.dataset.ctf; return render(); }
    if (t.id === 'ctDone') { ui.ctDone = !ui.ctDone; return render(); }
    if (t.id === 'alPerm') return PH.askNotify();
    if (t.id === 'phPin') return PH.pinWidget();
    if (t.id === 'alAdd') {
      const A = state.settings.alerts = state.settings.alerts || {}, sym = $('#alSym').value, dir = $('#alDir').value, val = numIn($('#alVal').value), cur = CUR(), mul = curMul(cur), usd = usdOf(sym);
      if (!(val > 0) || !mul) return status('Zadej cenu, na kterou mám upozornit.');
      if (usd > 0 && (dir === 'up' ? usd * mul >= val : usd * mul <= val)) return status(`${sym} už teď je ${dir === 'up' ? 'nad' : 'pod'} ${inCur(val, cur)} (${PU(usd)}).`);
      (A.price = A.price || []).push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), sym, dir, val, cur }); ui.alSym = sym; ui.alDir = dir; ui.alVal = '';
      await save(); render(); status(`Hlídám: ${alTitle(A.price[A.price.length - 1])}.`); if (!PH.info().notif) PH.askNotify(); return;
    }
    if (t.dataset && (t.dataset.aldel || t.dataset.alagain)) {
      const A = state.settings.alerts || {}, id = t.dataset.aldel || t.dataset.alagain, a = (A.price || []).find(x => x.id === id); if (!a) return;
      if (t.dataset.aldel) A.price = A.price.filter(x => x !== a);
      else { const u = usdOf(a.sym), m = curMul(a.cur); if (u > 0 && m && (a.dir === 'up' ? u * m >= a.val : u * m <= a.val)) return status(`${a.sym} je pořád ${a.dir === 'up' ? 'nad' : 'pod'} ${inCur(a.val, a.cur)} – zapni to, až se cena vrátí.`); a.id = Date.now().toString(36) + 'z'; a.hit = null; }
      await save(); return render();
    }
    if (t.dataset && t.dataset.hr) { state.settings.histRange = t.dataset.hr; await save(); return render(); }
    if (t.dataset && t.dataset.simq) {
      const sym = simSym(), x = simRes(sym), s = ALL.R[sym].summary, dp = (COINS[sym] || {}).dp != null ? COINS[sym].dp : 4, m = Math.pow(10, dp);
      const q = { free: x.freeMax, old: x.exAll, all: s.total }[t.dataset.simq];
      (ui.sim[sym] = ui.sim[sym] || {}).qty = C.fmtN((t.dataset.simq === 'all' ? Math.ceil(q * m - 1e-6) : Math.floor(q * m + 1e-6)) / m, dp); return render();
    }
    if (t.id === 'goInc') { tab = 'pohyby'; render(); const c = document.getElementById('incCard'); if (c) c.scrollIntoView({ block: 'start' }); return; }
    if (t.id === 'incMore') { ui.incAll = !ui.incAll; return render(); }
    if (t.id === 'incCancel') { ui.incEdit = null; return render(); }
    if (t.id === 'incAgain') { const ids = R.events.filter(e => e.okd && e.rk === 'incoming').map(e => e.id); for (const id of ids) { const o = Object.assign({}, OVR()[id]); delete o.ok; setOv(id, o); } ui.incUndo = null; await save(); render(); return status('Potvrzení zrušeno, výpočet se tím nemění.'); }
    if (t.id === 'incUndo') { const a = taxSnap(), u = ui.incUndo; ui.incUndo = null; for (const [id, o] of u.old) setOv(id, o || {}); await save(); render(); status('Vráceno zpět. ' + taxDiff(a, taxSnap())); if (hideAmt) maskAmounts($('#status')); return; }
    if (t.dataset && t.dataset.incall) { const ids = incLists()[t.dataset.incall].map(e => e.id); return incSet(ids, { ok: 1 }, `Potvrzeno ${ids.length}×.`); }
    if (t.dataset && t.dataset.inc) {
      if (t.dataset.inc === 'buy') { ui.incEdit = ui.incEdit === t.dataset.id ? null : t.dataset.id; return render(); }
      return t.dataset.inc === 'ok' ? incSet([t.dataset.id], { ok: 1 }, 'Potvrzeno.') : incSet([t.dataset.id], { kind: 'income', part: 1 }, 'Uloženo jako „dostal jsem“.');
    }
    if (t.dataset && t.dataset.incsave) {
      const e = R.events.find(x => x.id === t.dataset.incsave), day = $('#incDay').value, raw = $('#incCzk').value.trim(), czk = numIn(raw);
      if (!e || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day > e.day || day < '2009-01-03') return status('Zadej den nákupu – nejpozději den, kdy ti mince přišly.');
      if (raw && (czk == null || czk < 0)) return status('Cenu zadej jako číslo v korunách, nebo ji nech prázdnou.');
      return incSet([e.id], Object.assign({ kind: 'buy', part: 1, acqDate: day }, czk != null ? { czk } : {}), 'Uloženo jako nákup.');
    }
    if (t.id === 'log' && !busy) { t.classList.add('hidden'); return; }
    if (t.id === 'btnSync') return doSync();
    if (t.id === 'toggleLog') return $('#log').classList.toggle('hidden');
    if (t.id === 'reportBug') return openExternal(bugReportUrl());
    if (t.id === 'updNow') {
      if (state.update) state.update.dismissed = null;   // ruční kontrola ukáže lištu i po „Později“
      await checkUpdate(true); render();
      const bar = document.getElementById('updBar');
      if (bar && !bar.classList.contains('hidden')) { window.scrollTo({ top: 0, behavior: 'smooth' }); bar.classList.add('flash'); setTimeout(() => bar.classList.remove('flash'), 1600); }
      return;
    }
    if (t.id === 'updInstall') return selfUpdate();
    if (t.id === 'updLater') { (state.update = state.update || {}).dismissed = state.update.latest; await save(); return showUpdate(); }
    if (t.dataset && t.dataset.ignwallet) { const g = state.settings.ignoredWallets = state.settings.ignoredWallets || {}; g[t.dataset.ignwallet] = 1; await save(); return render(); }
    if (t.id === 'tokUnhide') { state.settings.hiddenTokens = {}; await save(); return render(); }
    if (t.id === 'tokShowAll' || t.id === 'tokShowAll2') { state.settings.showAllTokens = !state.settings.showAllTokens; await save(); return render(); }
    if (t.dataset && t.dataset.tokhide) {
      const h = state.settings.hiddenTokens = state.settings.hiddenTokens || {}, k = t.dataset.tokhide;
      if (h[k]) delete h[k]; else h[k] = 1;
      await save(); return render();
    }
    if (t.id === 'copyDonate' || t.id === 'copyDonateBtc') {
      const addr = t.id === 'copyDonateBtc' ? donateBtc() : donateAddr();
      let ok = false;
      try { await navigator.clipboard.writeText(addr); ok = true; } catch (e) {
        const ta = document.createElement('textarea'); ta.value = addr; document.body.appendChild(ta); ta.select();
        try { ok = document.execCommand('copy'); } catch (e2) { /* nic */ } ta.remove();
      }
      return status(ok ? 'Adresa zkopírována – díky!' : 'Kopírování nejde, označ adresu ručně.', !ok);
    }
    if (t.id === 'btnExport') { if (!ALL) recompute(); return Report.open(exportCtx()); }
    if (t.dataset.coin) { state.coin = t.dataset.coin; tab = 'prehled'; await save(); return render(); }
    if (t.id === 'saveCoinSrc') {
      const v = $('#coinSrc'); CD().settings.sources = [...new Set(v.value.split(/[\s,;]+/).map(x => x.trim()).filter(Boolean))];
      await save(); render(); status('Uloženo, načítám…'); return doSync(); // stažená data se nemažou – přidané adresy se jen doplní
    }
    if (t.id === 'btnCur') { state.settings.currency = CURS[(CURS.indexOf(CUR()) + 1) % CURS.length]; await save(); return render(); }
    if (t.closest && t.closest('#btnTheme')) { state.settings.theme = state.settings.theme === 'light' ? 'dark' : 'light'; applyTheme(); await save(); return render(); }
    if (t.dataset.exp) return exportCsv(t.dataset.exp);
    if (t.dataset.del != null) { state.imports.splice(+t.dataset.del, 1); await save(); return render(); }
    if (t.dataset.destrest) {
      let n = 0;
      for (const d of R.destinations || []) for (const id of d.ids) { if (OVR()[id] && OVR()[id].kind) continue; const o = OVR()[id] || {}; o.kind = t.dataset.destrest; setOv(id, o); n++; }
      await save(); render(); status(`Označeno ${n} transakcí jako ztráta.`); return;
    }
    if (t.dataset.destall) {
      let n = 0;
      for (const d of (R.destinations || []).filter(x => x.script)) for (const id of d.ids) { const o = OVR()[id] || {}; o.kind = t.dataset.destall; setOv(id, o); n++; }
      await save(); render(); status(`Označeno ${n} transakcí do chytrých kontraktů jako prodej.`); return;
    }
    if (t.dataset.dest != null && t.dataset.destkind != null) {
      const d = (R.destinations || []).find(x => x.key === t.dataset.dest);
      if (d) { for (const id of d.ids) { const o = OVR()[id] || {}; if (t.dataset.destkind) o.kind = t.dataset.destkind; else delete o.kind; setOv(id, o); } await save(); render(); status(t.dataset.destkind ? `Označeno ${d.ids.length} transakcí.` : `Označení zrušeno (${d.ids.length} transakcí) – zase se berou jako převod do neznámé peněženky.`); }
      return;
    }
    if (t.dataset.addsrc) {
      const src = CD().settings.sources; if (!src.includes(t.dataset.addsrc)) src.push(t.dataset.addsrc);
      await save(); render(); status('Adresa přidána, načítám…'); return doSync();
    }
    if (t.dataset.addstake) {
      if (!state.settings.stakeAddresses.includes(t.dataset.addstake)) state.settings.stakeAddresses.push(t.dataset.addstake);
      await save(); render(); status('Peněženka přidána, načítám…'); return doSync();
    }
    if (t.id === 'saveStakes') {
      readStakeInputs();
      await save(); render();
      if (!state.settings.stakeAddresses.length) { status('Zadej stake adresu (stake1…) nebo adresu peněženky (addr1…).', true); return; }
      status('Adresy uloženy, načítám…'); return doSync();
    }
    if (t.id === 'backup') { const p = await Platform.saveFile(`ada_dane_zaloha_${C.dayKey(Date.now())}.json`, 'application/json', JSON.stringify(Object.assign({}, state, { pair: undefined }))); status('Záloha: ' + p); return; }
    if (t.dataset && t.dataset.bak) {
      const n = t.dataset.bak, day = DK((/\d{4}-\d{2}-\d{2}/.exec(n) || [''])[0]);
      if (busy) return status('Počkej, až doběhne aktualizace, pak zálohu obnov.', true);
      if (!confirm(`Vrátit appku do stavu ze dne ${day}? Současný stav se předtím uloží mezi zálohy, takže to půjde vzít zpět.`)) return;
      try { const s = await Platform.backupGet(n); await Platform.backupNow(); await applyBackup(s, `Obnoveno ze zálohy ze dne ${day}.`); } catch (e) { status('Obnova selhala: ' + e.message, true); }
      return;
    }
    if (t.id === 'resetChain') { if (confirm('Smazat stažená data z blockchainu a stáhnout znovu?')) { state.chain = null; await save(); doSync(); } return; }
  });
  document.addEventListener('change', async ev => {
    const t = ev.target;
    if (t.id === 'files') return handleFiles([...t.files]);
    if (t.id === 'coinSel') { state.coin = t.value; await save(); return render(); }
    if (t.id === 'restore' && t.files[0]) return applyBackup(JSON.parse(await readText(t.files[0])), 'Obnoveno ze zálohy.');
    if (t.id === 'ySel') { ui.year = t.value; return render(); }
    if (t.id === 'simCoin') { ui.simSym = t.value; return render(); }
    if (t.id === 'alSym') { ui.alSym = t.value; ui.alVal = $('#alVal').value; return render(); }
    if (t.id === 'alDir') { ui.alDir = t.value; return; }
    if (t.id === 'alTest') { (state.settings.alerts = state.settings.alerts || {}).test = t.checked; await save(); render(); if (t.checked && !PH.info().notif) PH.askNotify(); return; }
    if (t.id === 'phLock') { PH.setLock(t.checked); return; }   // zapne se až po ověření, pak se Nastavení překreslí
    if (t.id === 'phTotal') { state.settings.widgetTotal = t.checked; await save(); return pushWatch(0); }
    if (t.id === 'onlyTodo') { ui.onlyTodo = t.checked; return render(); }
    // pole adres: jen uložit, NEpřekreslovat (jinak by zmizelo tlačítko, na které se právě kliká)
    if (t.id === 'stakes' || t.id === 'token' || t.id === 'cgKey') { readStakeInputs(); await save(); return; }
    if (t.id === 'tokAll') { state.settings.showAllTokens = t.checked; await save(); return; }
    if (t.id === 'updChk') { state.settings.updateCheck = t.checked; await save(); showUpdate(); if (t.checked) checkUpdate(true); return; }
    const handled = ['stTax', 'inclEx', 'limit'].includes(t.id) || t.dataset.other != null || t.dataset.ov != null || t.dataset.acq != null || t.dataset.czk != null;
    if (!handled) return;
    if (t.id === 'stTax') state.settings.stakingTaxedOnReceipt = t.checked;
    if (t.id === 'inclEx') state.settings.includeExemptInLimit = t.checked;
    if (t.id === 'limit') state.settings.limitCzk = +t.value || 100000;
    if (t.dataset.other) { const v = t.value.trim(); if (v === '') delete state.settings.otherCryptoIncome[t.dataset.other]; else state.settings.otherCryptoIncome[t.dataset.other] = +v; }
    if (t.dataset.ov) { const o = OVR()[t.dataset.ov] || {}; if (t.value) o.kind = t.value; else delete o.kind; setOv(t.dataset.ov, o); }
    if (t.dataset.acq) { const o = OVR()[t.dataset.acq] || {}; const v = t.value.trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(v)) o.acqDate = v; else delete o.acqDate; setOv(t.dataset.acq, o); }
    if (t.dataset.czk) { const o = OVR()[t.dataset.czk] || {}; const v = t.value.trim(); if (v !== '') o.czk = +v; else delete o.czk; setOv(t.dataset.czk, o); }
    await save(); render();
  });
  document.addEventListener('input', ev => {
    const k = ev.target.dataset && ev.target.dataset.sim; if (!k || !ALL) return;
    const sym = simSym(), o = ui.sim[sym] = ui.sim[sym] || {}, out = $('#simOut'); o[k] = ev.target.value; if (out) setHTML(out, simOut(sym), true);
  });
  document.addEventListener('input', ev => { if (ev.target.id === 'q') { ui.q = ev.target.value; clearTimeout(ui._t); ui._t = setTimeout(() => { render(); const q = $('#q'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 300); } });
  function readStakeInputs() {
    const a = $('#stakes'), k = $('#token');
    if (a) state.settings.stakeAddresses = [...new Set(a.value.split(/[\s,;]+/).map(x => x.trim()).filter(Boolean))];
    if (k) state.settings.koiosToken = k.value.trim();
    const g = $('#cgKey'); if (g) state.settings.cgKey = g.value.trim();
  }
  function setOv(id, o) { if (Object.keys(o).length) OVR()[id] = o; else delete OVR()[id]; }

  (async () => {
    $('#ver').textContent = 'v' + C.VERSION;
    try { state = Object.assign(defState(), await Platform.loadState() || {}); }
    catch (e) { $('#view').innerHTML = `<div class="warnbox">Appka neběží přes server. Na PC ji spouštěj přes <b>START-PC.bat</b>.<br>${esc(e.message)}</div>`; return; }
    state.settings = Object.assign(defState().settings, state.settings);
    // importy nahrané verzí, která jejich formát ještě neznala (např. Coinbase) – rozpoznat znovu
    let upg = 0;
    for (const im of state.imports || []) {
      if (!im.text || !(im.format === 'unknown' || im.ignored)) continue;
      const r = C.importFile(im.fileName, im.text);
      if (r.format === 'unknown' || r.ignored) continue;
      Object.assign(im, { format: r.format, source: r.source, events: r.events, skipped: r.skipped, notes: r.notes, coin: r.coin }); delete im.ignored; upg++;
    }
    if (upg) { try { await Platform.saveState(state); } catch (e) { /* uloží se při další změně */ } }
    applyTheme();
    PR = Pair.create({ state: () => state, persist: () => Platform.saveState(state), refresh: render, status, log, isBusy: () => busy, http: Platform.http });
    render();
    LV = Live.create({
      http: Platform.http, cgKey: () => state.settings.cgKey || '', paused: () => document.hidden,
      coins: () => (ALL ? [...new Set([...ALL.syms, ...(state.settings.priceTiles || []).filter(k => COINS[k])])] : []).map(sym => ({ sym, cg: (COINS[sym] || {}).cg, src: ((state.prices || {}).src || {})[sym] })),
      tokens: () => Object.entries(state.tokenPrices || {}).filter(([k]) => ((state.chain || {}).assets || []).some(a => a.policy + '.' + a.name === k)).map(([key, p]) => ({ key, id: p.id })),
      onUpdate: liveRender
    });
    LV.start(); readFired();
    const pg = await Platform.ping();
    // server se mění jen občas – varovat, jen když je starší než potřebná verze
    const SERVER_MIN = '0.4.6';
    if (pg && pg.version !== null && vnum(pg.version) < vnum(SERVER_MIN)) status(`Běží stará verze serveru (${pg.version || 'starší'}), potřeba je ${SERVER_MIN}+. Zavři všechna okna konzole Krypto správa a spusť START-PC.bat znovu.`, true);
    checkUpdate(false);
    if (state.pair && state.pair.role === 'pc') { PR.pcPoll(true); PR.publish(true); PR.publishData(true); PR.pcCheckInbox(); }
    if (!Platform.isAndroid) setInterval(() => { if (state.pair && tab === 'nastaveni' && $('#pairStat')) fillPair(); }, 5000);
    // mobil doma: nastavení i data převezme z PC a sám nestahuje
    const ps = state.pair && state.pair.role === 'phone' ? await PR.phoneSync({ auto: true }) : null;
    // automatická aktualizace, pokud jsou data starší než 12 h (ne, když se mobil právě sladil s PC – data má od něj)
    if (!(ps && ps.ok) && state.settings.stakeAddresses.length && (!state.lastSync || Date.now() - state.lastSync > 12 * 3600000)) doSync();
  })();
})();
