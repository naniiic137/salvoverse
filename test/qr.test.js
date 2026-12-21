// The QR maker: every code it makes is read back by a small, separate reader
// written here from the standard's own tables (not from qr.js), so a wrong table,
// a wrong placement or wrong error correction shows up as a failed read.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qrMatrix, drawQR } from '../public/js/qr.js';

// ---- the standard's tables, typed in by hand (ISO/IEC 18004 table 9) ----
// per version: { level: [ec codewords per block, [blocks, data codewords], [blocks, data codewords]?] }
const TABLE = {
  1: { L: [7, [1, 19]], M: [10, [1, 16]], Q: [13, [1, 13]], H: [17, [1, 9]] },
  2: { L: [10, [1, 34]], M: [16, [1, 28]], Q: [22, [1, 22]], H: [28, [1, 16]] },
  3: { L: [15, [1, 55]], M: [26, [1, 44]], Q: [18, [2, 17]], H: [22, [2, 13]] },
  4: { L: [20, [1, 80]], M: [18, [2, 32]], Q: [26, [2, 24]], H: [16, [4, 9]] },
  5: { L: [26, [1, 108]], M: [24, [2, 43]], Q: [18, [2, 15], [2, 16]], H: [22, [2, 11], [2, 12]] },
  6: { L: [18, [2, 68]], M: [16, [4, 27]], Q: [24, [4, 19]], H: [28, [4, 15]] },
  7: { L: [20, [2, 78]], M: [18, [4, 31]], Q: [18, [2, 14], [4, 15]], H: [26, [4, 13], [1, 14]] },
  8: { L: [24, [2, 97]], M: [22, [2, 38], [2, 39]], Q: [22, [4, 18], [2, 19]], H: [26, [4, 14], [2, 15]] },
  9: { L: [30, [2, 116]], M: [22, [3, 36], [2, 37]], Q: [20, [4, 16], [4, 17]], H: [24, [4, 12], [4, 13]] },
  10: { L: [18, [2, 68], [2, 69]], M: [26, [4, 43], [1, 44]], Q: [24, [6, 19], [2, 20]], H: [28, [6, 15], [2, 16]] },
};
const TOTAL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346]; // codewords per version
const REMAINDER_BITS = [0, 0, 7, 7, 7, 7, 7, 0, 0, 0, 0];
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const VERSION_INFO = { 7: 0x07c94, 8: 0x085bc, 9: 0x09a99, 10: 0x0a4d3 };
// format bits for mask 0, as printed in the standard's format table
const FORMAT_MASK0 = { L: '111011111000100', M: '101010000010010', Q: '011010101011111', H: '001011010001001' };
const LEVEL_OF = { 1: 'L', 0: 'M', 3: 'Q', 2: 'H' };
const blocksOf = (v, ecc) => { const [ec, ...groups] = TABLE[v][ecc]; const out = []; for (const [n, d] of groups) for (let i = 0; i < n; i++) out.push(d); return { ec, data: out }; };
const dataCap = (v, ecc) => blocksOf(v, ecc).data.reduce((a, b) => a + b, 0);

// ---- GF(256) for the reader (its own copy) ----
const gexp = [], glog = [];
for (let i = 0, x = 1; i < 255; i++) { gexp[i] = x; glog[x] = i; x = (x << 1) ^ (x & 0x80 ? 0x11d : 0); x &= 0xff; }
const gmul = (a, b) => (a && b ? gexp[(glog[a] + glog[b]) % 255] : 0);
/** Syndromes S_j = c(a^j), j = 0..ec-1: all zero means a clean codeword. */
function syndromes(block, ec) {
  const out = [];
  for (let j = 0; j < ec; j++) { let s = 0; for (const c of block) s = gmul(s, gexp[j % 255]) ^ c; out.push(s); }
  return out;
}

// ---- which squares are fixed patterns (worked out from the standard's description) ----
function fixedMap(v) {
  const size = 17 + 4 * v, f = Array.from({ length: size }, () => new Array(size).fill(false));
  const mark = (r, c) => { if (r >= 0 && c >= 0 && r < size && c < size) f[r][c] = true; };
  for (const [r0, c0] of [[0, 0], [0, size - 8], [size - 8, 0]]) for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) mark(r0 + r, c0 + c);
  for (let i = 0; i < size; i++) { mark(6, i); mark(i, 6); }
  const a = ALIGN[v];
  for (const r of a) for (const c of a) {
    if ((r === 6 && c === 6) || (r === 6 && c === a.at(-1)) || (r === a.at(-1) && c === 6)) continue;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) mark(r + i, c + j);
  }
  for (let i = 0; i < 9; i++) { mark(8, i); mark(i, 8); }
  for (let i = 0; i < 8; i++) { mark(8, size - 1 - i); mark(size - 1 - i, 8); }
  if (v >= 7) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { mark(i, size - 11 + j); mark(size - 11 + j, i); }
  return f;
}

// mask conditions as the standard writes them (i = row, j = column)
const MASK = [
  (i, j) => (i + j) % 2 === 0, (i) => i % 2 === 0, (i, j) => j % 3 === 0, (i, j) => (i + j) % 3 === 0,
  (i, j) => (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0, (i, j) => ((i * j) % 2) + ((i * j) % 3) === 0,
  (i, j) => (((i * j) % 2) + ((i * j) % 3)) % 2 === 0, (i, j) => (((i * j) % 3) + ((i + j) % 2)) % 2 === 0,
];

/** Polynomial remainder over GF(2): is `bits` a multiple of `poly`? */
function gf2rem(bits, poly) {
  const pl = poly.toString(2).length;
  for (let i = 31; i >= pl - 1; i--) if ((bits >>> i) & 1) bits ^= poly << (i - pl + 1);
  return bits;
}

/** Read both format copies; returns { level, mask, bits1, bits2 }. */
function readFormat(m, size) {
  const d = (r, c) => (m.get(c, r) ? '1' : '0');
  // copy 1: row 8 left to right (skipping the timing column), then column 8 upward (skipping row 6)
  let s1 = '';
  for (const c of [0, 1, 2, 3, 4, 5, 7, 8]) s1 += d(8, c);
  for (const r of [7, 5, 4, 3, 2, 1, 0]) s1 += d(r, 8);
  // copy 2: column 8 from the bottom up, then row 8 along the top right
  let s2 = '';
  for (let r = size - 1; r >= size - 7; r--) s2 += d(r, 8);
  for (let c = size - 8; c < size; c++) s2 += d(8, c);
  const raw = parseInt(s1, 2) ^ 0x5412;
  return { s1, s2, raw, level: LEVEL_OF[raw >>> 13], mask: (raw >>> 10) & 7 };
}

/** A full reader: returns { text, version, level, mask } or throws. */
function decode(m) {
  const size = m.size, v = (size - 17) / 4;
  assert.ok(Number.isInteger(v) && v >= 1 && v <= 10, `size ${size}`);
  const fmt = readFormat(m, size);
  assert.equal(fmt.s1, fmt.s2, 'both format copies agree');
  assert.equal(gf2rem(fmt.raw, 0x537), 0, 'format BCH');
  const fixed = fixedMap(v);
  // read the zigzag: column pairs from the right, up then down, skipping column 6
  const bits = [];
  let upward = true;
  for (let c = size - 1; c > 0; c -= 2) {
    if (c === 6) c = 5;
    for (let k = 0; k < size; k++) {
      const r = upward ? size - 1 - k : k;
      for (const cc of [c, c - 1]) if (!fixed[r][cc]) bits.push((m.get(cc, r) ? 1 : 0) ^ (MASK[fmt.mask](r, cc) ? 1 : 0));
    }
    upward = !upward;
  }
  assert.equal(bits.length, TOTAL[v] * 8 + REMAINDER_BITS[v], 'data area size');
  const cw = [];
  for (let i = 0; i < TOTAL[v] * 8; i += 8) cw.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0));
  // de-interleave into blocks
  const { ec, data } = blocksOf(v, fmt.level);
  const blocks = data.map(() => []);
  let k = 0;
  for (let i = 0; i < Math.max(...data); i++) for (let b = 0; b < data.length; b++) if (i < data[b]) blocks[b].push(cw[k++]);
  for (let i = 0; i < ec; i++) for (let b = 0; b < data.length; b++) blocks[b].push(cw[k++]);
  assert.equal(k, TOTAL[v]);
  for (const blk of blocks) assert.ok(syndromes(blk, ec).every((s) => s === 0), 'Reed-Solomon syndromes are zero');
  const stream = blocks.flatMap((blk, b) => blk.slice(0, data[b]));
  // parse byte mode
  const sb = stream.flatMap((x) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (x >>> i) & 1));
  let p = 0;
  const take = (n) => { let x = 0; for (let i = 0; i < n; i++) x = x * 2 + sb[p++]; return x; };
  assert.equal(take(4), 0b0100, 'byte mode');
  const len = take(v < 10 ? 8 : 16);
  const bytes = []; for (let i = 0; i < len; i++) bytes.push(take(8));
  const term = Math.min(4, sb.length - p);
  assert.equal(take(term), 0, 'terminator');
  while (p % 8) assert.equal(sb[p++], 0, 'zero fill');
  for (let i = p / 8, pad = 0xec; i < stream.length; i++, pad ^= 0xec ^ 0x11) assert.equal(stream[i], pad, 'pad bytes');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
  return { text, version: v, level: fmt.level, mask: fmt.mask, blocks, ec };
}

/** Smallest version that holds n bytes at a level, from the table. */
function expectedVersion(n, ecc) {
  for (let v = 1; v <= 10; v++) if (4 + (v < 10 ? 8 : 16) + 8 * n <= dataCap(v, ecc) * 8) return v;
  return null;
}

// ---- tests ----

test('the reader\'s own error-correction math checks out on the standard worked example', () => {
  // "HELLO WORLD" 1-M: 16 data codewords and their 10 EC codewords (a well-known published example)
  const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  const ecw = [196, 35, 39, 119, 235, 215, 231, 226, 93, 23];
  assert.ok(syndromes([...data, ...ecw], 10).every((s) => s === 0));
  const bad = [...data, ...ecw]; bad[3] ^= 1;
  assert.ok(syndromes(bad, 10).some((s) => s !== 0));
  // and the table typed above adds up
  for (let v = 1; v <= 10; v++) for (const L of 'LMQH') {
    const { ec, data: d } = blocksOf(v, L);
    assert.equal(d.reduce((a, b) => a + b, 0) + ec * d.length, TOTAL[v], `${v}-${L}`);
  }
});

test('the game\'s join link fits in a version 3-M code and reads back', () => {
  const link = 'https://salvoverse.pages.dev/#join=ABCDE';
  const m = qrMatrix(link);
  assert.equal(m.size, 29);
  const r = decode(m);
  assert.equal(r.text, link); assert.equal(r.version, 3); assert.equal(r.level, 'M');
});

test('round trip: many lengths, every level, versions 1 to 10', () => {
  const seen = new Set();
  const alphabet = [...'abcXYZ0129 -_/#:=?é€😀']; // 1, 2, 3 and 4-byte characters
  for (const L of 'LMQH') {
    for (let n = 0; n <= 271; n += 1 + (n % 3)) {
      let s = '';
      for (let i = 0; i < n; i++) s += alphabet[(i * 7 + n) % alphabet.length];
      const bytes = new TextEncoder().encode(s).length;
      const want = expectedVersion(bytes, L);
      if (want === null) { assert.throws(() => qrMatrix(s, { ecc: L }), /too long/); continue; }
      const m = qrMatrix(s, { ecc: L });
      const r = decode(m);
      assert.equal(r.text, s); assert.equal(r.level, L); assert.equal(r.version, want, `${bytes} bytes ${L}`);
      assert.equal(m.modules.length, m.size * m.size);
      seen.add(`${r.version}${L}`);
    }
  }
  for (let v = 1; v <= 10; v++) for (const L of 'LMQH') assert.ok(seen.has(`${v}${L}`), `covered ${v}-${L}`);
});

test('every version is reached exactly at its capacity edge', () => {
  for (const L of 'LMQH') for (let v = 1; v <= 10; v++) {
    const n = Math.floor((dataCap(v, L) * 8 - 4 - (v < 10 ? 8 : 16)) / 8); // most bytes that fit
    const s = 'q'.repeat(n);
    const r = decode(qrMatrix(s, { ecc: L }));
    assert.equal(r.version, v, `${n} bytes -> ${v}-${L}`); assert.equal(r.text, s);
    if (v < 10) assert.equal(decode(qrMatrix(s + 'q', { ecc: L })).version, v + 1);
  }
  assert.throws(() => qrMatrix('q'.repeat(272), { ecc: 'L' }), /too long/);
  assert.throws(() => qrMatrix('q'.repeat(400)), /too long/);
  assert.throws(() => qrMatrix('x', { ecc: 'Z' }), /level/);
});

test('fixed patterns: finders, separators, timing, alignment, dark module, version info', () => {
  for (let v = 1; v <= 10; v++) {
    const s = 'p'.repeat(Math.max(0, dataCap(v, 'M') - 4)); // lands on version v at M
    const m = qrMatrix(s, { ecc: 'M' });
    const size = m.size; const d = (r, c) => m.get(c, r);
    assert.equal(size, 17 + 4 * v);
    for (const [r0, c0] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
      for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
        const rr = r0 + r, cc = c0 + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        assert.equal(d(rr, cc), ring <= 1 || ring === 3, `finder v${v} ${rr},${cc}`); // ring 2 and 4 (separator) light
      }
    }
    for (let i = 8; i < size - 8; i++) { assert.equal(d(6, i), i % 2 === 0); assert.equal(d(i, 6), i % 2 === 0); }
    const a = ALIGN[v];
    for (const r of a) for (const c of a) {
      if ((r === 6 && c === 6) || (r === 6 && c === a.at(-1)) || (r === a.at(-1) && c === 6)) continue;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) assert.equal(d(r + i, c + j), Math.max(Math.abs(i), Math.abs(j)) !== 1, `align v${v}`);
    }
    assert.equal(d(size - 8, 8), true, 'dark module');
    if (v >= 7) {
      let bl = 0, tr = 0;
      for (let i = 17; i >= 0; i--) {
        const r = Math.floor(i / 3), c = size - 11 + (i % 3);
        tr = tr * 2 + (d(r, c) ? 1 : 0); bl = bl * 2 + (d(c, r) ? 1 : 0);
      }
      assert.equal(tr, VERSION_INFO[v]); assert.equal(bl, VERSION_INFO[v]);
      assert.equal(gf2rem(tr, 0x1f25), 0, 'version BCH');
    }
  }
});

test('format info matches the standard table for mask 0 and is BCH-valid for every pick', () => {
  for (const L of 'LMQH') {
    const raw = parseInt(FORMAT_MASK0[L], 2) ^ 0x5412;
    assert.equal(gf2rem(raw, 0x537), 0); assert.equal(LEVEL_OF[raw >>> 13], L); assert.equal((raw >>> 10) & 7, 0);
  }
  // find codes whose chosen mask is 0 and compare the printed bits exactly
  const masks = new Set();
  for (let i = 0; i < 300; i++) for (const L of 'LMQH') {
    const m = qrMatrix(`mask test ${i}`, { ecc: L });
    const f = readFormat(m, m.size);
    masks.add(f.mask);
    if (f.mask === 0) assert.equal(f.s1, FORMAT_MASK0[L]);
  }
  assert.ok(masks.size >= 6, `many masks get picked (${[...masks]})`);
});

test('the reader notices damage (so a clean read really means clean)', () => {
  // flip one data square: the syndromes of some block must stop being zero
  const m = qrMatrix('damage me please', { ecc: 'H' });
  const fixed = fixedMap((m.size - 17) / 4);
  const copy = { size: m.size, modules: m.modules.slice(), get(x, y) { return this.modules[y * this.size + x] === 1; } };
  copy.modules[(m.size - 1) * m.size + (m.size - 1)] ^= 1;
  assert.ok(!fixed[m.size - 1][m.size - 1]);
  assert.throws(() => decode(copy), /syndromes/);
});

test('drawQR paints whole pixels and sizes the canvas', () => {
  const calls = [];
  const ctx = { fillStyle: '', fillRect: (...a) => calls.push([ctx.fillStyle, ...a]) };
  const canvas = { width: 0, height: 0, getContext: (k) => (k === '2d' ? ctx : null) };
  const qr = drawQR(canvas, 'hi', { scale: 3, margin: 2 });
  assert.equal(canvas.width, (21 + 4) * 3); assert.equal(canvas.height, canvas.width);
  assert.deepEqual(calls[0], ['#fff4dc', 0, 0, 75, 75]);
  const darkCount = qr.modules.reduce((a, b) => a + b, 0);
  assert.equal(calls.length, 1 + darkCount);
  for (const [color, x, y, w, h] of calls.slice(1)) {
    assert.equal(color, '#24140c'); assert.equal(w, 3); assert.equal(h, 3);
    assert.ok(Number.isInteger(x) && Number.isInteger(y));
    assert.ok(qr.get(x / 3 - 2, y / 3 - 2));
  }
  drawQR(canvas, 'hi'); assert.equal(canvas.width, (21 + 8) * 4);
});
