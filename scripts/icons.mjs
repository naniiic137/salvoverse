// Makes the app icons from one 16×16 pixel drawing: icon.svg and the PNGs (no packages, plain zlib).
// Usage: node scripts/icons.mjs

import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../public/', import.meta.url));
const PAL = { '.': null, b: '#0b0d1c', n: '#16306b', w: '#3fa7c9', l: '#bff4ff', h: '#d9b45a', H: '#8a5a2b', s: '#f4f1e0', r: '#ff6b6b', y: '#ffd166', k: '#2a2a3a' };
export const ART = [
  'bbbbbbbbbbbbbbbb',
  'bbbbbbbbbbbrbbbb',
  'bbbbbbsbbbrrrbbb',
  'bbbbbbssbbbrbbbb',
  'bbbbbbsssbbbbbbb',
  'bbbbbbssssbbbbbb',
  'bbbbbbsssssbbbbb',
  'bbbbbbkbbbbbbbbb',
  'bbhhhhhhhhhhhbbb',
  'bbHhhyhhyhhhHbbb',
  'bbbHHHHHHHHHbbbb',
  'nnnwnnnnwnnnnwnn',
  'nwlwwnnwlwwnnwlw',
  'nnnnnnnnnnnnnnnn',
  'nnnwnnnnnnwnnnnn',
  'nnnnnnnnnnnnnnnn',
];

function png(size, pad = 0) {
  const px = new Uint8Array(size * size * 4);
  const inner = size - pad * 2, cell = inner / 16;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const ax = Math.floor((x - pad) / cell), ay = Math.floor((y - pad) / cell);
    const ch = ax >= 0 && ay >= 0 && ax < 16 && ay < 16 ? ART[ay][ax] : 'b';
    const col = PAL[ch] || PAL.b;
    const n = parseInt(col.slice(1), 16), i = (y * size + x) * 4;
    px[i] = (n >> 16) & 255; px[i + 1] = (n >> 8) & 255; px[i + 2] = n & 255; px[i + 3] = 255;
  }
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; Buffer.from(px.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1); }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function svg() {
  let r = '';
  ART.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${PAL[ch]}"/>`; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${r}</svg>\n`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(`${OUT}icon.svg`, svg());
  writeFileSync(`${OUT}icon-192.png`, png(192));
  writeFileSync(`${OUT}icon-512.png`, png(512));
  writeFileSync(`${OUT}icon-maskable-512.png`, png(512, 64));
  writeFileSync(`${OUT}apple-touch-icon.png`, png(180));
  console.log('icons written');
}
