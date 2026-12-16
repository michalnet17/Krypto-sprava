/* Kontrola podpisů Ed25519 (Cardano, Solana): opakované nonce R u stejného klíče = únik privátního klíče.
   Podle studie z prosince 2026 (410 000 získaných klíčů – opakované nebo předvídatelné nonce).
   Bez závislostí: BLAKE2b, minimální CBOR, Base58. */
(function (root) {
  'use strict';
  const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');

  /* ---- BLAKE2b (RFC 7693), BigInt – vstupy jsou krátké (klíče 32 B) ---- */
  const M64 = (1n << 64n) - 1n;
  const IV = [0x6a09e667f3bcc908n, 0xbb67ae8584caa73bn, 0x3c6ef372fe94f82bn, 0xa54ff53a5f1d36f1n, 0x510e527fade682d1n, 0x9b05688c2b3e6c1fn, 0x1f83d9abfb41bd6bn, 0x5be0cd19137e2179n];
  const SG = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3], [11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4], [7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8], [9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13], [2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9], [12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11], [13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10], [6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5], [10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0]];
  const rotr = (x, n) => ((x >> n) | (x << (64n - n))) & M64;
  function compress(h, blk, t, last) {
    const v = h.concat(IV), m = [];
    for (let i = 0; i < 16; i++) { let w = 0n; for (let j = 7; j >= 0; j--) w = (w << 8n) | BigInt(blk[i * 8 + j]); m.push(w); }
    v[12] ^= BigInt(t) & M64; v[13] ^= BigInt(t) >> 64n; if (last) v[14] ^= M64;
    const G = (a, b, c, d, x, y) => {
      v[a] = (v[a] + v[b] + x) & M64; v[d] = rotr(v[d] ^ v[a], 32n); v[c] = (v[c] + v[d]) & M64; v[b] = rotr(v[b] ^ v[c], 24n);
      v[a] = (v[a] + v[b] + y) & M64; v[d] = rotr(v[d] ^ v[a], 16n); v[c] = (v[c] + v[d]) & M64; v[b] = rotr(v[b] ^ v[c], 63n);
    };
    for (let r = 0; r < 12; r++) {
      const s = SG[r % 10];
      G(0, 4, 8, 12, m[s[0]], m[s[1]]); G(1, 5, 9, 13, m[s[2]], m[s[3]]); G(2, 6, 10, 14, m[s[4]], m[s[5]]); G(3, 7, 11, 15, m[s[6]], m[s[7]]);
      G(0, 5, 10, 15, m[s[8]], m[s[9]]); G(1, 6, 11, 12, m[s[10]], m[s[11]]); G(2, 7, 8, 13, m[s[12]], m[s[13]]); G(3, 4, 9, 14, m[s[14]], m[s[15]]);
    }
    for (let i = 0; i < 8; i++) h[i] ^= v[i] ^ v[i + 8];
  }
  function blake2b(data, outLen) {
    const h = IV.slice(); h[0] ^= 0x01010000n ^ BigInt(outLen);
    const n = data.length, blocks = Math.max(1, Math.ceil(n / 128));
    for (let b = 0; b < blocks; b++) {
      const blk = new Uint8Array(128); blk.set(data.subarray(b * 128, Math.min(n, b * 128 + 128)));
      const last = b === blocks - 1;
      compress(h, blk, last ? n : (b + 1) * 128, last);
    }
    const out = new Uint8Array(outLen);
    for (let i = 0; i < outLen; i++) out[i] = Number((h[i >> 3] >> BigInt(8 * (i & 7))) & 0xffn);
    return out;
  }

  /* ---- minimální CBOR dekodér (bez floatů, které Cardano nepoužívá) ---- */
  function cbor(bytes) {
    let p = 0;
    const len = ai => {
      if (ai < 24) return ai;
      if (ai === 24) return bytes[p++];
      if (ai === 25) { const v = (bytes[p] << 8) | bytes[p + 1]; p += 2; return v; }
      if (ai === 26) { const v = ((bytes[p] << 24) >>> 0) + (bytes[p + 1] << 16) + (bytes[p + 2] << 8) + bytes[p + 3]; p += 4; return v; }
      if (ai === 27) { let v = 0; for (let i = 0; i < 8; i++) v = v * 256 + bytes[p + i]; p += 8; return v; }
      if (ai === 31) return -1;
      throw new Error('CBOR: neznámá délka');
    };
    const item = () => {
      const b = bytes[p++], mt = b >> 5, ai = b & 31;
      if (mt === 7) { if (ai === 20) return false; if (ai === 21) return true; if (ai === 22 || ai === 23) return null; if (ai === 25) { p += 2; return 0; } if (ai === 26) { p += 4; return 0; } if (ai === 27) { p += 8; return 0; } if (ai === 31) return BREAK; return ai; }
      const n = len(ai);
      if (mt === 0) return n;
      if (mt === 1) return -1 - n;
      if (mt === 2 || mt === 3) {
        if (n === -1) { const parts = []; for (;;) { const x = item(); if (x === BREAK) break; parts.push(x); } return mt === 2 ? concat(parts) : parts.join(''); }
        const s = bytes.subarray(p, p + n); p += n; return mt === 2 ? s : new TextDecoder().decode(s);
      }
      if (mt === 4) { const a = []; if (n === -1) { for (;;) { const x = item(); if (x === BREAK) break; a.push(x); } } else for (let i = 0; i < n; i++) a.push(item()); return a; }
      if (mt === 5) { const m = new Map(); if (n === -1) { for (;;) { const k = item(); if (k === BREAK) break; m.set(k, item()); } } else for (let i = 0; i < n; i++) { const k = item(); m.set(k, item()); } return m; }
      if (mt === 6) return { tag: n, v: item() };
      throw new Error('CBOR: neznámý typ');
    };
    return item();
  }
  const BREAK = Symbol('break');
  const concat = parts => { const out = new Uint8Array(parts.reduce((a, x) => a + x.length, 0)); let o = 0; for (const x of parts) { out.set(x, o); o += x.length; } return out; };
  const fromHex = h => Uint8Array.from(String(h).match(/../g) || [], x => parseInt(x, 16));
  const untag = x => (x && x.tag != null ? x.v : x);

  /** Cardano tx CBOR (hex) -> podpisy [{key, r}] z witness setu (vkey i bootstrap) */
  function adaWitnesses(cborHex) {
    const tx = cbor(fromHex(cborHex));
    const ws = Array.isArray(tx) ? tx[1] : null, out = [];
    if (!(ws instanceof Map)) return out;
    for (const k of [0, 2]) {
      const list = untag(ws.get(k));
      if (!Array.isArray(list)) continue;
      for (const w of list) if (Array.isArray(w) && w[0] instanceof Uint8Array && w[1] instanceof Uint8Array && w[1].length === 64) out.push({ key: hex(w[0]), r: hex(w[1].subarray(0, 32)), boot: k === 2 });
    }
    return out;
  }
  /** hashe vlastních klíčů (payment a stake) z adres addr1… a stake1… */
  function adaCreds(addrs, b32decode) {
    const set = new Set();
    for (const a of addrs) {
      const r = b32decode(a); if (!r || !r.bytes.length) continue;
      const by = r.bytes, t = by[0] >> 4;
      if (r.hrp === 'stake' && t === 14 && by.length >= 29) set.add(hex(by.slice(1, 29)));
      if (r.hrp === 'addr' && [0, 2, 4, 6].includes(t) && by.length >= 29) set.add(hex(by.slice(1, 29)));
      if (r.hrp === 'addr' && [0, 1].includes(t) && by.length >= 57) set.add(hex(by.slice(29, 57)));
    }
    return set;
  }
  const keyHash = keyHex => hex(blake2b(fromHex(keyHex), 28));

  /* ---- Base58 (Solana podpisy) ---- */
  const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  function b58(s) {
    let n = 0n; for (const c of s) { const v = B58.indexOf(c); if (v < 0) throw new Error('base58'); n = n * 58n + BigInt(v); }
    const out = []; while (n > 0n) { out.unshift(Number(n & 0xffn)); n >>= 8n; }
    for (const c of s) { if (c !== '1') break; out.unshift(0); }
    return Uint8Array.from(out);
  }

  /** zápis podpisu; vrátí nález, pokud stejný klíč použil stejné R u jiné transakce */
  function record(sig, key, r, tx, t) {
    sig.k = sig.k || {}; sig.hits = sig.hits || []; sig.n = (sig.n || 0) + 1;
    const kk = key.slice(0, 16), rr = r.slice(0, 24), tt = tx.slice(0, 16);
    const m = sig.k[kk] = sig.k[kk] || {};
    if (m[rr] && m[rr] !== tt) {
      if (!sig.hits.some(h => h.key === kk && h.r === rr)) sig.hits.push({ key: kk, r: rr, tx1: m[rr], tx2: tt, t });
      return true;
    }
    m[rr] = tt; return false;
  }
  function solSigs(tx) {
    const msg = tx && tx.transaction && tx.transaction.message; if (!msg) return [];
    const keys = (msg.accountKeys || []).map(k => typeof k === 'string' ? k : k.pubkey), n = (msg.header && msg.header.numRequiredSignatures) || 1;
    const out = [];
    (tx.transaction.signatures || []).slice(0, n).forEach((s, i) => { try { const b = b58(s); if (b.length === 64) out.push({ key: keys[i], r: hex(b.subarray(0, 32)) }); } catch (e) { /* vadný podpis přeskočit */ } });
    return out;
  }

  const API = { blake2b, cbor, adaWitnesses, adaCreds, keyHash, record, solSigs, b58, hex };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.SigCheck = API;
})(typeof window !== 'undefined' ? window : globalThis);
