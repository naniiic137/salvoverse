// A small QR code maker, written from the QR standard (ISO/IEC 18004).
// Byte mode (UTF-8 text), versions 1-10, error correction L/M/Q/H.
// qrMatrix(text) gives the grid of dark/light squares; drawQR paints it on a canvas.

const LEVELS = ['L', 'M', 'Q', 'H'];
const FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 }; // the two level bits in the format info
// Per version 1-10: error correction codewords in each block, and how many blocks.
const EC_PER_BLOCK = {
  L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18],
  M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26],
  Q: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24],
  H: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28],
};
const BLOCKS = {
  L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4],
  M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5],
  Q: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8],
  H: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8],
};
const MAX_VERSION = 10;

// --- Galois field GF(256) with the polynomial 0x11d (the one QR uses) ---
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x; LOG[x] = i;
  x <<= 1; if (x & 0x100) x ^= 0x11d;
}
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** The Reed-Solomon generator (x - a^0)(x - a^1)...(x - a^(n-1)), highest power first, leading 1 left out. */
function generator(n) {
  let g = [1];
  for (let i = 0; i < n; i++) {
    const next = new Array(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) { next[j] ^= g[j]; next[j + 1] ^= mul(g[j], EXP[i]); }
    g = next;
  }
  return g.slice(1);
}

/** The error correction codewords: the remainder of data * x^n divided by the generator. */
function rsRemainder(data, n) {
  const g = generator(n), rem = new Array(n).fill(0);
  for (const b of data) {
    const f = b ^ rem.shift();
    rem.push(0);
    for (let i = 0; i < n; i++) rem[i] ^= mul(g[i], f);
  }
  return rem;
}

// --- sizes and tables ---
const sizeOf = (v) => v * 4 + 17;

/** How many 8-bit codewords fit in the symbol (all modules not used by patterns, rounded down). */
function totalCodewords(v) {
  let bits = (16 * v + 128) * v + 64;
  if (v >= 2) {
    const n = Math.floor(v / 7) + 2;
    bits -= (25 * n - 10) * n - 55;
    if (v >= 7) bits -= 36; // the two version info blocks
  }
  return Math.floor(bits / 8);
}
const dataCodewords = (v, ecc) => totalCodewords(v) - EC_PER_BLOCK[ecc][v - 1] * BLOCKS[ecc][v - 1];

/** Centres of the alignment patterns along one side. */
function alignPositions(v) {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2, size = sizeOf(v);
  const step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
  const out = [6];
  for (let pos = size - 7; out.length < n; pos -= step) out.splice(1, 0, pos);
  return out;
}

/** The remainder of a BCH code: value shifted up, divided by poly (bit length given). */
function bch(value, poly, polyBits) {
  let r = value << (polyBits - 1);
  for (let i = 31; i >= polyBits - 1; i--) if ((r >>> i) & 1) r ^= poly << (i - polyBits + 1);
  return r;
}

// --- building the bit stream ---
function encodeData(bytes, v, ecc) {
  const bits = [];
  const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(0b0100, 4); // byte mode
  put(bytes.length, v < 10 ? 8 : 16);
  for (const b of bytes) put(b, 8);
  const cap = dataCodewords(v, ecc) * 8;
  put(0, Math.min(4, cap - bits.length)); // terminator
  while (bits.length % 8) bits.push(0);
  const out = [];
  for (let i = 0; i < bits.length; i += 8) out.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; out.length < cap / 8; pad ^= 0xec ^ 0x11) out.push(pad); // 0xEC, 0x11, 0xEC...
  return out;
}

/** Split into blocks, add error correction to each, then interleave them. */
function addEcc(data, v, ecc) {
  const nBlocks = BLOCKS[ecc][v - 1], ecLen = EC_PER_BLOCK[ecc][v - 1], total = totalCodewords(v);
  const nShort = nBlocks - (total % nBlocks), shortData = Math.floor(total / nBlocks) - ecLen;
  const blocks = [];
  for (let i = 0, k = 0; i < nBlocks; i++) {
    const len = shortData + (i < nShort ? 0 : 1);
    const d = data.slice(k, k + len); k += len;
    blocks.push([d, rsRemainder(d, ecLen)]);
  }
  const out = [];
  for (let i = 0; i <= shortData; i++) for (const [d] of blocks) if (i < d.length) out.push(d[i]);
  for (let i = 0; i < ecLen; i++) for (const [, e] of blocks) out.push(e[i]);
  return out;
}

// --- the grid ---
const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** Lay out every fixed pattern; `fixed` marks the squares the data must skip. */
function drawPatterns(v, size, dark, fixed) {
  const set = (x, y, on) => { dark[y * size + x] = on ? 1 : 0; fixed[y * size + x] = 1; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); } // timing
  // finders with their light separators
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
    }
  }
  // alignment patterns, except where they would sit on a finder
  const pos = alignPositions(v), last = pos.length - 1;
  for (let i = 0; i <= last; i++) for (let j = 0; j <= last; j++) {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      set(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
  drawFormat(size, dark, fixed, 0, 'M'); // reserve the format areas (real bits come later)
  if (v >= 7) { // version info: 6 bits + 12 BCH bits, in two 6x3 blocks
    const bits = (v << 12) | bch(v, 0x1f25, 13);
    for (let i = 0; i < 18; i++) {
      const on = ((bits >>> i) & 1) === 1, a = size - 11 + (i % 3), b = Math.floor(i / 3);
      set(a, b, on); set(b, a, on);
    }
  }
}

/** Write the 15 format bits (level + mask, BCH protected) in both places, plus the dark module. */
function drawFormat(size, dark, fixed, mask, ecc) {
  const data = (FORMAT_BITS[ecc] << 3) | mask;
  const bits = ((data << 10) | bch(data, 0x537, 11)) ^ 0x5412;
  const set = (x, y, i) => { dark[y * size + x] = (bits >>> i) & 1; fixed[y * size + x] = 1; };
  for (let i = 0; i <= 5; i++) set(8, i, i);
  set(8, 7, 6); set(8, 8, 7); set(7, 8, 8);
  for (let i = 9; i < 15; i++) set(14 - i, 8, i);
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, i);
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, i);
  dark[(size - 8) * size + 8] = 1; fixed[(size - 8) * size + 8] = 1; // always dark
}

/** Place the codewords in the two-column zigzag, from the bottom right. */
function drawCodewords(cw, size, dark, fixed) {
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // skip the vertical timing line
    const up = ((right + 1) & 2) === 0;
    for (let n = 0; n < size; n++) {
      const y = up ? size - 1 - n : n;
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        if (fixed[y * size + x]) continue;
        dark[y * size + x] = i < cw.length * 8 ? (cw[i >>> 3] >>> (7 - (i & 7))) & 1 : 0;
        i++;
      }
    }
  }
}

/** The standard penalty score: long runs, 2x2 blocks, finder look-alikes, dark/light balance. */
function penalty(dark, size) {
  let score = 0, darkCount = 0;
  const at = (x, y) => dark[y * size + x];
  for (let line = 0; line < 2; line++) { // rows, then columns
    for (let a = 0; a < size; a++) {
      const get = (b) => (line ? at(a, b) : at(b, a));
      let run = 1;
      for (let b = 1; b <= size; b++) {
        if (b < size && get(b) === get(b - 1)) { run++; continue; }
        if (run >= 5) score += 3 + run - 5;
        run = 1;
      }
      // 1:1:3:1:1 with four light squares on one side (outside the symbol counts as light)
      let s = '0000';
      for (let b = 0; b < size; b++) s += get(b);
      s += '0000';
      for (let k = s.indexOf('00001011101'); k >= 0; k = s.indexOf('00001011101', k + 1)) score += 40;
      for (let k = s.indexOf('10111010000'); k >= 0; k = s.indexOf('10111010000', k + 1)) score += 40;
    }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    darkCount += at(x, y);
    if (x && y && at(x, y) === at(x - 1, y) && at(x, y) === at(x, y - 1) && at(x, y) === at(x - 1, y - 1)) score += 3;
  }
  const total = size * size;
  score += 10 * (Math.ceil(Math.abs(darkCount * 20 - total * 10) / total) - 1);
  return score;
}

/**
 * The QR grid for some text. Picks the smallest version (1-10) that fits.
 * Returns { size, modules (row by row, 1 = dark), get(x, y) }.
 */
export function qrMatrix(text, { ecc = 'M' } = {}) {
  if (!LEVELS.includes(ecc)) throw new Error(`QR: unknown error correction level "${ecc}" (use L, M, Q or H)`);
  const bytes = [...new TextEncoder().encode(String(text))];
  let v = 1;
  while (v <= MAX_VERSION && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > dataCodewords(v, ecc) * 8) v++;
  if (v > MAX_VERSION) throw new Error(`QR: text too long (${bytes.length} bytes) for version ${MAX_VERSION}-${ecc}`);
  const size = sizeOf(v);
  const base = new Uint8Array(size * size), fixed = new Uint8Array(size * size);
  drawPatterns(v, size, base, fixed);
  drawCodewords(addEcc(encodeData(bytes, v, ecc), v, ecc), size, base, fixed);
  // try all 8 masks; keep the one with the lowest penalty
  let best = null, bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    const grid = base.slice();
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (!fixed[y * size + x] && MASKS[m](x, y)) grid[y * size + x] ^= 1;
    }
    drawFormat(size, grid, fixed, m, ecc);
    const s = penalty(grid, size);
    if (s < bestScore) { best = grid; bestScore = s; }
  }
  return { size, modules: best, get: (x, y) => best[y * size + x] === 1 };
}

/** Paint the code on a canvas: `scale` pixels per square, `margin` light squares around it. */
export function drawQR(canvas, text, { scale = 4, margin = 4, dark = '#24140c', light = '#fff4dc', ecc = 'M' } = {}) {
  const qr = qrMatrix(text, { ecc });
  scale = Math.max(1, Math.round(scale)); margin = Math.max(0, Math.round(margin));
  const px = (qr.size + margin * 2) * scale;
  canvas.width = px; canvas.height = px;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, px, px);
  ctx.fillStyle = dark;
  for (let y = 0; y < qr.size; y++) for (let x = 0; x < qr.size; x++) {
    if (qr.get(x, y)) ctx.fillRect((x + margin) * scale, (y + margin) * scale, scale, scale);
  }
  return qr;
}
