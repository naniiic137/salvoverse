// Reads which characters a WOFF2 font has (its cmap table), with Node's own brotli: no packages.
// Used by glyphs.test.js to make sure every character the game shows exists in its pixel fonts.

import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';

const KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

/** The tables of a WOFF2 file: { tag: Buffer } (glyf/loca stay transformed; cmap and GSUB are plain). */
export function woff2Tables(file) {
  const b = readFileSync(file);
  if (b.toString('latin1', 0, 4) !== 'wOF2') throw new Error(`${file}: not WOFF2`);
  const numTables = b.readUInt16BE(12), compLen = b.readUInt32BE(20);
  let p = 48;
  const base128 = () => { let v = 0; for (let i = 0; i < 5; i++) { const x = b[p++]; v = v * 128 + (x & 0x7f); if (!(x & 0x80)) return v; } throw new Error('bad UIntBase128'); };
  const dir = [];
  for (let i = 0; i < numTables; i++) {
    const flags = b[p++];
    let tag = KNOWN[flags & 0x3f];
    if ((flags & 0x3f) === 63) { tag = b.toString('latin1', p, p + 4); p += 4; }
    const tv = flags >> 6, orig = base128();
    const transformed = tag === 'glyf' || tag === 'loca' ? tv === 0 : tv !== 0;
    const len = transformed ? base128() : orig;
    dir.push({ tag, len });
  }
  const data = brotliDecompressSync(b.subarray(p, p + compLen));
  const out = {};
  let at = 0;
  for (const t of dir) { out[t.tag] = data.subarray(at, at + t.len); at += t.len; }
  return out;
}

/** Every code point the font maps to a glyph (a Set of numbers). */
export function fontChars(file) {
  const c = woff2Tables(file).cmap;
  const n = c.readUInt16BE(2), set = new Set();
  const subs = [];
  for (let i = 0; i < n; i++) subs.push({ pid: c.readUInt16BE(4 + i * 8), eid: c.readUInt16BE(6 + i * 8), off: c.readUInt32BE(8 + i * 8) });
  for (const s of subs) {
    const o = s.off, fmt = c.readUInt16BE(o);
    if (fmt === 4) {
      const segX2 = c.readUInt16BE(o + 6), ends = o + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
      for (let k = 0; k < segX2 / 2; k++) {
        const end = c.readUInt16BE(ends + k * 2), start = c.readUInt16BE(starts + k * 2), delta = c.readInt16BE(deltas + k * 2), ro = c.readUInt16BE(ranges + k * 2);
        for (let ch = start; ch <= end && ch !== 0xffff; ch++) {
          let gid;
          if (!ro) gid = (ch + delta) & 0xffff;
          else { const gp = ranges + k * 2 + ro + (ch - start) * 2; gid = c.readUInt16BE(gp); if (gid) gid = (gid + delta) & 0xffff; }
          if (gid) set.add(ch);
        }
      }
    } else if (fmt === 12) {
      const groups = c.readUInt32BE(o + 12);
      for (let k = 0; k < groups; k++) { const g = o + 16 + k * 12, a = c.readUInt32BE(g), z = c.readUInt32BE(g + 4), gid = c.readUInt32BE(g + 8); for (let ch = a; ch <= z; ch++) if (gid + (ch - a)) set.add(ch); }
    }
  }
  return set;
}
