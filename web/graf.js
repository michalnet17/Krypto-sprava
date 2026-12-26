/* Krypto správa – graf vývoje hodnoty (čisté SVG bez knihoven).
   Jen kreslí data z AdaCore.history: čára = hodnota, schody = čistý vklad. Nic nepočítá do daní a nic neukládá. */
(function (root) {
  const RANGES = [['1m', '1 měs.', 30], ['3m', '3 měs.', 91], ['1r', '1 rok', 365], ['3r', '3 roky', 1096], ['vse', 'Vše', 0]];
  const MON = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];
  const T = 24, B = 24, RT = 12, CH = 6.3;   // okraje a šířka znaku písma 11 px
  const f1 = x => Math.round(x * 10) / 10;
  const nf = (v, d) => Number(v).toLocaleString('cs-CZ', { minimumFractionDigits: d, maximumFractionDigits: d });
  const dk = d => d.split('-').map(Number).reverse().join('. ');

  /** výřez období, osa Y a převod dne a částky na body */
  function plan(H, range, W, HT) {
    const n = H.days.length, len = (RANGES.find(r => r[0] === range) || RANGES[4])[2], from = len ? Math.max(0, n - 1 - len) : 0;
    let hi = -Infinity, lo = Infinity, top = from;
    for (let i = from; i < n; i++) { if (H.val[i] > H.val[top]) top = i; hi = Math.max(hi, H.val[i], H.net[i]); lo = Math.min(lo, H.val[i], H.net[i]); }
    // od nuly, pokud by jinak osa klamala; krátké období s malým pohybem se přiblíží (pak bez výplně pod čarou)
    const zero = lo < hi * 0.6; if (zero) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
    const raw = ((hi - lo) || Math.abs(hi) || 1) / 5, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw * 0.999);
    const y0 = Math.floor(lo / step + 1e-9) * step, y1 = Math.max(y0 + step, Math.ceil(hi / step - 1e-9) * step);
    const dec = step >= 1 ? (step % 1 ? 1 : 0) : Math.min(6, Math.ceil(-Math.log10(step)) + (String(f1(step / mag)).includes('.') ? 1 : 0));
    const lab = []; for (let v = y0; v <= y1 + step / 2; v += step) lab.push([v, nf(Math.abs(v) < step / 1e6 ? 0 : v, dec)]);
    const L = Math.ceil(Math.max(...lab.map(l => l[1].length)) * CH) + 10, pw = W - L - RT, ph = HT - T - B, m = Math.max(1, n - 1 - from);
    return { n, from, top, zero, lab, L, W, HT, pw, ph, x: i => L + (i - from) / m * pw, y: v => T + ph - (v - y0) / (y1 - y0) * ph, at: px => Math.max(from, Math.min(n - 1, from + Math.round((px - L) / pw * m))) };
  }

  /** popisky osy X: roky / čtvrtletí / měsíce / pondělky – tolik, kolik se jich vejde */
  function ticks(H, P) {
    const d = H.days, span = P.n - 1 - P.from, px = P.pw / Math.max(1, span), M = i => +d[i].slice(5, 7), Y = i => +d[i].slice(0, 4), D = i => +d[i].slice(8), out = [];
    const add = (test, lab) => { for (let i = P.from; i < P.n; i++) if (test(i)) out.push([i, lab(i)]); };
    const month = i => M(i) === 1 ? String(Y(i)) : MON[M(i) - 1];
    if (span > 1200) { const e = Math.ceil(44 / (365 * px)); add(i => D(i) === 1 && M(i) === 1 && Y(i) % e === 0, i => String(Y(i))); }
    else if (span > 45) { const e = [1, 2, 3, 6, 12].find(k => k * 30 * px >= 40) || 12; add(i => D(i) === 1 && (M(i) - 1) % e === 0, month); }
    else { const e = Math.ceil(52 / (7 * px)); let k = 0; add(i => new Date(d[i]).getUTCDay() === 1 && k++ % e === 0, i => `${D(i)}. ${M(i)}.`); }
    return out.filter(t => P.x(t[0]) <= P.W - 14);
  }

  /** čára: při víc dnech, než se na šířku vejde, se z každého kousku nechá nejnižší a nejvyšší den (špičky nezmizí) */
  function line(P, a) {
    const pts = [], st = Math.max(1, Math.ceil((P.n - P.from) / Math.max(1, P.pw / 2)));
    for (let i = P.from; i < P.n; i += st) {
      if (st === 1) { pts.push(i); continue; }
      let lo = i, hi = i; for (let k = i; k < Math.min(P.n, i + st); k++) { if (a[k] < a[lo]) lo = k; if (a[k] > a[hi]) hi = k; }
      pts.push(Math.min(lo, hi)); if (lo !== hi) pts.push(Math.max(lo, hi));
    }
    if (pts[0] !== P.from) pts.unshift(P.from); if (pts[pts.length - 1] !== P.n - 1) pts.push(P.n - 1);
    return pts.map((i, k) => (k ? 'L' : 'M') + f1(P.x(i)) + ' ' + f1(P.y(a[i]))).join('');
  }
  function steps(P, a) {
    let s = 'M' + f1(P.x(P.from)) + ' ' + f1(P.y(a[P.from]));
    for (let i = P.from + 1; i < P.n; i++) if (a[i] !== a[i - 1]) s += 'H' + f1(P.x(i)) + 'V' + f1(P.y(a[i]));
    return s + 'H' + f1(P.x(P.n - 1));
  }

  /** o: { range, W, HT, fmt } → SVG */
  function svg(H, o) {
    const P = plan(H, o.range, o.W, o.HT), base = f1(P.y(P.zero ? Math.max(0, P.lab[0][0]) : P.lab[0][0])), v = line(P, H.val), end = P.n - 1;
    const tx = `nejvíc ${o.fmt(H.val[P.top])}`, td = ` · ${dk(H.days[P.top])}`, half = (tx.length + td.length) * CH / 2, mx = Math.max(P.L + half, Math.min(P.W - 4 - half, P.x(P.top)));
    return `<svg viewBox="0 0 ${o.W} ${o.HT}" width="${o.W}" height="${o.HT}" role="img" aria-label="Vývoj hodnoty od ${dk(H.days[P.from])} do ${dk(H.days[end])}. Čísla po letech jsou v tabulce pod grafem.">
      <g class="vh-g">${P.lab.map(([t, l]) => `<line x1="${P.L}" x2="${P.W - RT}" y1="${f1(P.y(t))}" y2="${f1(P.y(t))}"${t === 0 ? ' class="z"' : ''}/><text x="${P.L - 7}" y="${f1(P.y(t) + 3.8)}" text-anchor="end">${l}</text>`).join('')}</g>
      <g class="nomask">${ticks(H, P).map(([i, l]) => `<text x="${f1(P.x(i))}" y="${P.HT - 6}" text-anchor="middle">${l}</text>`).join('')}</g>
      ${P.zero ? `<path class="vh-a" d="${v}V${base}H${f1(P.x(P.from))}Z"/>` : ''}<path class="vh-n" d="${steps(P, H.net)}"/><path class="vh-v" d="${v}"/>
      ${H.val[P.top] > 0 ? `<circle class="vh-c" cx="${f1(P.x(P.top))}" cy="${f1(P.y(H.val[P.top]))}" r="3.5"/><text class="vh-m" x="${f1(mx)}" y="${f1(Math.max(12, P.y(H.val[P.top]) - 9))}" text-anchor="middle"><tspan>${tx}</tspan><tspan class="nomask">${td}</tspan></text>` : ''}
      <circle class="vh-c" cx="${f1(P.x(end))}" cy="${f1(P.y(H.val[end]))}" r="4"/></svg>`;
  }

  /** svislice, body a okénko s čísly pro vybraný den (i = pořadí dne) */
  function over(H, o, i) {
    const P = plan(H, o.range, o.W, o.HT); i = Math.max(P.from, Math.min(P.n - 1, i));
    const x = P.x(i), tw = 180, left = x + 10 + tw <= o.W ? x + 10 : x - 10 - tw >= 0 ? x - 10 - tw : x < o.W / 2 ? o.W - tw : 0;
    const g = H.val[i] - H.net[i] - H.est[i], row = (k, v, l, c) => `<div class="vh-tr"><i class="vh-k ${k}"></i><b class="${c || ''}">${v}</b><span>${l}</span></div>`;
    return `<i class="vh-x" style="left:${f1(x)}px;top:${T}px;height:${f1(P.ph)}px"></i><i class="vh-d net" style="left:${f1(x)}px;top:${f1(P.y(H.net[i]))}px"></i><i class="vh-d" style="left:${f1(x)}px;top:${f1(P.y(H.val[i]))}px"></i>
      <div class="vh-tip" style="left:${f1(left)}px;width:${tw}px"><div class="mut nomask">${dk(H.days[i])}${i === P.n - 1 ? ' (dnes)' : ''}</div>${row('', o.fmt(H.val[i]), 'hodnota')}${row('net', o.fmt(H.net[i]), 'vklad')}${H.est[i] > 0.5 ? row('non', o.fmt(H.est[i]), 'příchozí') : ''}${row('non', (g > 0 ? '+' : g < 0 ? '−' : '') + o.fmt(Math.abs(g)), g < 0 ? 'ztráta' : 'zisk', g > 0 ? 'ok' : g < 0 ? 'bad' : '')}</div>`;
  }
  const index = (H, o, px) => plan(H, o.range, o.W, o.HT).at(px);
  const first = (H, range) => plan(H, range, 400, 200).from;

  /** stav ke konci každého roku a dnes (tabulka pod grafem) */
  function years(H) {
    const out = [], n = H.days.length;
    for (let i = 0; i < n; i++) if (i === n - 1 || H.days[i].slice(0, 4) !== H.days[i + 1].slice(0, 4)) out.push({ year: H.days[i].slice(0, 4), today: i === n - 1, val: H.val[i], net: H.net[i], est: H.est[i], gain: H.val[i] - H.net[i] - H.est[i] });
    return out.reverse();
  }

  const API = { RANGES, svg, over, index, first, years };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.Graf = API;
})(typeof window !== 'undefined' ? window : globalThis);
