// The pixel UI kit, all drawn in code: wooden and brass 9-slice frames and chunky
// button skins (made once on a canvas and handed to the CSS as images), a 5×7
// bitmap font for banners and floating words, pixel icons, the captain's RPG text
// box with typewriter text, power cards with a tiny animated diagram, a segmented
// power meter, and key caps for the controls bar.

import { h } from './ui.js';
import { powerById } from './data/powers.js';
import { MECH_INFO, powerSentence, powerHow, powerDiagram, chargeInfo, CHARGE_RULE } from './explain.js';

// ---------------------------------------------------------------- palette
export const PAL = {
  ink: '#24140c', wood: '#6b3f22', woodL: '#8f5a32', woodD: '#4a2a16', grain: '#5a3319',
  brass: '#c89a3c', brassL: '#f2d27a', brassD: '#7a5a1c', parch: '#f3e3bd', parchD: '#d9c08e',
  teal: '#4fd8c0', red: '#d8483a', green: '#6ac04a', gold: '#f2c14e', night: '#1c1420',
};

const canvas = (w, hh) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return [c, x]; };
const R = (x, X, Y, W, H, col) => { x.fillStyle = col; x.fillRect(X, Y, W, H); };

// ---------------------------------------------------------------- 9-slice textures
/** A wooden frame with brass corner plates (24×24, 8 px slices). */
function woodFrame() {
  const [c, x] = canvas(24, 24);
  R(x, 0, 0, 24, 24, PAL.ink);
  R(x, 1, 1, 22, 22, PAL.wood);
  R(x, 1, 1, 22, 2, PAL.woodL); R(x, 1, 1, 2, 22, PAL.woodL);
  R(x, 1, 21, 22, 2, PAL.woodD); R(x, 21, 1, 2, 22, PAL.woodD);
  // grain that repeats every 8 px along the edges
  for (let k = 0; k < 24; k += 8) { R(x, k + 2, 4, 3, 1, PAL.grain); R(x, k + 5, 19, 3, 1, PAL.grain); R(x, 4, k + 3, 1, 3, PAL.grain); R(x, 19, k + 5, 1, 3, PAL.grain); }
  // brass bead on the inside, then a dark line
  R(x, 6, 6, 12, 12, PAL.brass); R(x, 6, 6, 12, 1, PAL.brassL); R(x, 6, 6, 1, 12, PAL.brassL); R(x, 6, 17, 12, 1, PAL.brassD); R(x, 17, 6, 1, 12, PAL.brassD);
  x.clearRect(7, 7, 10, 10); R(x, 7, 7, 10, 1, PAL.ink); R(x, 7, 7, 1, 10, PAL.ink); R(x, 7, 16, 10, 1, PAL.ink); R(x, 16, 7, 1, 10, PAL.ink);
  x.clearRect(8, 8, 8, 8);
  // corner plates with a rivet
  for (const [cx, cy] of [[0, 0], [17, 0], [0, 17], [17, 17]]) {
    R(x, cx, cy, 7, 7, PAL.ink); R(x, cx + 1, cy + 1, 5, 5, PAL.brass); R(x, cx + 1, cy + 1, 5, 1, PAL.brassL); R(x, cx + 1, cy + 5, 5, 1, PAL.brassD);
    R(x, cx + 3, cy + 3, 1, 1, PAL.brassD); R(x, cx + 2, cy + 2, 1, 1, '#fff3c0');
  }
  return c;
}
/** A thin brass frame for cards and plates (12×12, 4 px slices). */
function brassFrame(base = PAL.brass, lit = PAL.brassL, dark = PAL.brassD) {
  const [c, x] = canvas(12, 12);
  R(x, 0, 0, 12, 12, PAL.ink); R(x, 1, 1, 10, 10, base);
  R(x, 1, 1, 10, 1, lit); R(x, 1, 1, 1, 10, lit); R(x, 1, 10, 10, 1, dark); R(x, 10, 1, 1, 10, dark);
  R(x, 3, 3, 6, 6, PAL.ink); x.clearRect(4, 4, 4, 4);
  x.clearRect(0, 0, 1, 1); x.clearRect(11, 0, 1, 1); x.clearRect(0, 11, 1, 1); x.clearRect(11, 11, 1, 1);
  return c;
}
/** A sunken well (for grids, inputs, logs): 8×8, 3 px slices. */
function insetFrame() {
  const [c, x] = canvas(8, 8);
  R(x, 0, 0, 8, 8, PAL.ink); R(x, 1, 1, 6, 6, '#3a2418'); R(x, 1, 1, 6, 1, '#1a0e08'); R(x, 1, 1, 1, 6, '#1a0e08'); R(x, 1, 6, 6, 1, PAL.woodL); R(x, 6, 1, 1, 6, PAL.woodL);
  x.clearRect(2, 2, 4, 4); x.clearRect(0, 0, 1, 1); x.clearRect(7, 0, 1, 1); x.clearRect(0, 7, 1, 1); x.clearRect(7, 7, 1, 1);
  return c;
}
/** A chunky button skin: body, light top, deep bottom lip (12×12, 4 px slices, filled). down: pressed. */
function buttonSkin(base, lit, dark, { down = false } = {}) {
  const [c, x] = canvas(12, 12);
  R(x, 1, 0, 10, 12, PAL.ink); R(x, 0, 1, 12, 10, PAL.ink);
  if (down) { R(x, 1, 2, 10, 9, base); R(x, 1, 2, 10, 1, dark); R(x, 1, 2, 1, 9, dark); }
  else { R(x, 1, 1, 10, 8, base); R(x, 1, 1, 10, 1, lit); R(x, 1, 1, 1, 8, lit); R(x, 2, 2, 1, 1, '#ffffff'); R(x, 1, 9, 10, 2, dark); R(x, 10, 1, 1, 8, dark); }
  return c;
}
/** A banner ribbon / name plate (16×12, 5 px slices, filled). */
function plateSkin(base, lit, dark) {
  const [c, x] = canvas(16, 12);
  R(x, 0, 1, 16, 10, PAL.ink); R(x, 1, 0, 14, 12, PAL.ink);
  R(x, 1, 1, 14, 10, base); R(x, 1, 1, 14, 2, lit); R(x, 1, 9, 14, 2, dark);
  for (const X of [2, 13]) { R(x, X, 5, 1, 1, PAL.ink); R(x, X, 4, 1, 1, lit); }
  return c;
}
/** A ribbon with swallowtail ends (24×16, 7 px end slices, 5 px top/bottom, filled): the turn ribbon. */
function ribbonSkin(base, lit, dark) {
  const [c, x] = canvas(24, 16);
  const inside = (i, j) => {
    if (i < 0 || j < 0 || i >= 24 || j >= 16) return false;
    const e = Math.min(i, 23 - i);
    return !(e < 4 && Math.abs(j - 7.5) < (4 - e) * 0.95);
  };
  for (let j = 0; j < 16; j++) for (let i = 0; i < 24; i++) {
    if (!inside(i, j)) continue;
    const edge = !inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1) || !inside(i, j + 1);
    const e = Math.min(i, 23 - i);
    let col = j <= 3 ? lit : j >= 12 ? dark : base;
    if (e === 5 || e === 6) col = dark; // the fold where the tail tucks behind
    R(x, i, j, 1, 1, edge ? PAL.ink : col);
  }
  return c;
}
/** A tab (top rounded, open bottom). */
function tabSkin(base, lit, dark) {
  const [c, x] = canvas(12, 12);
  R(x, 1, 0, 10, 12, PAL.ink); R(x, 0, 1, 12, 11, PAL.ink); R(x, 1, 1, 10, 11, base); R(x, 1, 1, 10, 1, lit); R(x, 1, 1, 1, 11, lit); R(x, 10, 1, 1, 11, dark);
  return c;
}
/** The scan-line filter tile. */
function scanTile() { const [c, x] = canvas(1, 3); R(x, 0, 2, 1, 1, 'rgba(0,0,0,0.22)'); return c; }

let made = false;
/** Makes every skin once and hands them to the CSS as custom properties (url(data:...)). */
export function installSkins(root = document.documentElement) {
  if (made) return;
  made = true;
  const set = (k, c) => root.style.setProperty(k, `url(${c.toDataURL('image/png')})`);
  set('--sk-wood', woodFrame());
  set('--sk-brass', brassFrame());
  set('--sk-steel', brassFrame('#8a8fa8', '#c8ccdc', '#4a4e68'));
  set('--sk-red', brassFrame('#c8483a', '#ff8a6a', '#6a1a14'));
  set('--sk-teal', brassFrame('#3fb8a0', '#9ff0de', '#1a5a50'));
  set('--sk-inset', insetFrame());
  set('--sk-btn', buttonSkin('#8f5a32', '#c48a52', '#4a2a16'));
  set('--sk-btn-hover', buttonSkin('#a36a3c', '#dca06a', '#5a3420'));
  set('--sk-btn-down', buttonSkin('#7a4a28', '#c48a52', '#3a2010', { down: true }));
  set('--sk-gold', buttonSkin('#f2c14e', '#fff0a8', '#a8731a'));
  set('--sk-gold-hover', buttonSkin('#ffd46a', '#fff8c8', '#b8832a'));
  set('--sk-gold-down', buttonSkin('#e0a838', '#fff0a8', '#8a5a10', { down: true }));
  set('--sk-teal-btn', buttonSkin('#3fb8a0', '#a8f8e8', '#1a5a50'));
  set('--sk-teal-down', buttonSkin('#35a08a', '#a8f8e8', '#124a40', { down: true }));
  set('--sk-red-btn', buttonSkin('#c8483a', '#ff9a7a', '#6a1a14'));
  set('--sk-ghost', buttonSkin('#4a3428', '#6a4c3a', '#2a1a12'));
  set('--sk-ghost-down', buttonSkin('#3a281e', '#6a4c3a', '#20140c', { down: true }));
  set('--sk-plate', plateSkin('#c89a3c', '#f2d27a', '#7a5a1c'));
  set('--sk-plate-red', plateSkin('#b8382c', '#ff7a5a', '#5a140e'));
  set('--sk-plate-teal', plateSkin('#2f9a88', '#8fe8d4', '#14504a'));
  set('--sk-rib-gold', ribbonSkin('#e8b440', '#ffe08a', '#a8731a'));
  set('--sk-rib-teal', ribbonSkin('#2f9a88', '#8fe8d4', '#14504a'));
  set('--sk-rib-red', ribbonSkin('#b8382c', '#ff7a5a', '#5a140e'));
  set('--sk-tab', tabSkin('#6b3f22', '#8f5a32', '#4a2a16'));
  set('--sk-tab-on', tabSkin('#f2c14e', '#fff0a8', '#a8731a'));
  set('--sk-scan', scanTile());
  for (const name of Object.keys(ICONS)) set(`--ic-${name}`, iconCanvas(name, 1));
}

// ---------------------------------------------------------------- the 5×7 bitmap font
const GLYPHS = {
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110', C: '01110 10001 10000 10000 10000 10001 01110',
  D: '11110 10001 10001 10001 10001 10001 11110', E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01110 10001 10000 10111 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001', I: '01110 00100 00100 00100 00100 00100 01110',
  J: '00111 00010 00010 00010 00010 10010 01100', K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 10001 11001 10101 10011 10001 10001', O: '01110 10001 10001 10001 10001 10001 01110',
  P: '11110 10001 10001 11110 10000 10000 10000', Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100', U: '10001 10001 10001 10001 10001 10001 01110',
  V: '10001 10001 10001 10001 10001 01010 00100', W: '10001 10001 10001 10101 10101 10101 01010', X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111',
  0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110', 2: '01110 10001 00001 00010 00100 01000 11111',
  3: '11111 00010 00100 00010 00001 10001 01110', 4: '00010 00110 01010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110',
  6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 01000 01000 01000', 8: '01110 10001 10001 01110 10001 10001 01110',
  9: '01110 10001 10001 01111 00001 00010 01100', '!': '00100 00100 00100 00100 00100 00000 00100', '?': '01110 10001 00001 00010 00100 00000 00100',
  '.': '00000 00000 00000 00000 00000 01100 01100', ',': '00000 00000 00000 00000 01100 00100 01000', "'": '00100 00100 01000 00000 00000 00000 00000',
  ':': '00000 01100 01100 00000 01100 01100 00000', '-': '00000 00000 00000 11111 00000 00000 00000', '/': '00001 00010 00010 00100 01000 01000 10000',
  '&': '01100 10010 10100 01000 10101 10010 01101', '+': '00000 00100 00100 11111 00100 00100 00000', ' ': '00000 00000 00000 00000 00000 00000 00000',
};
const FONT = Object.fromEntries(Object.entries(GLYPHS).map(([k, v]) => [k, v.split(' ').map((r) => [...r].map((b) => b === '1'))]));
/** Can the bitmap font draw every letter of this text? (Anything else would show as a '?'.) */
export const canDraw = (s) => [...String(s).toUpperCase()].every((ch) => ch in FONT);
/** Width in font pixels of a text at 1×. */
export const textWidth = (s) => Math.max(0, String(s).length * 6 - 1);
/**
 * Draws text in the bitmap font. s: scale (whole pixels); col: fill; shadow: a hard drop shadow colour;
 * outline: a 1-pixel outline colour. align: left | center | right.
 */
export function pixelText(ctx, str, X, Y, { s = 2, col = '#fff', shadow = null, outline = null, align = 'left' } = {}) {
  const text = String(str).toUpperCase();
  let x0 = Math.round(align === 'center' ? X - (textWidth(text) * s) / 2 : align === 'right' ? X - textWidth(text) * s : X);
  const y0 = Math.round(Y);
  const pass = (dx, dy, c) => {
    ctx.fillStyle = c;
    [...text].forEach((ch, i) => {
      const g = FONT[ch] || FONT['?'];
      for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) if (g[r][q]) ctx.fillRect(x0 + (i * 6 + q) * s + dx, y0 + r * s + dy, s, s);
    });
  };
  if (shadow) pass(s, s * 2, shadow);
  if (outline) for (const [dx, dy] of [[-s, 0], [s, 0], [0, -s], [0, s]]) pass(dx, dy, outline);
  pass(0, 0, col);
}
/** One letter, s pixels a dot; top: only its top row of dots (a highlight). */
export function pixelLetter(ctx, ch, X, Y, s, col, top = 0) {
  const g = FONT[String(ch).toUpperCase()] || FONT['?'];
  ctx.fillStyle = col;
  for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) {
    if (!g[r][q]) continue;
    if (top && r > 0 && g[r - 1][q]) continue;
    ctx.fillRect(X + q * s, Y + r * s, s, top ? Math.max(1, Math.floor(s / 2)) : s);
  }
}
/** A canvas with a banner text on it (logo, turn banner, VICTORY). */
export function textCanvas(str, { s = 4, col = '#fff', shadow = PAL.ink, outline = PAL.ink, pad = 2 } = {}) {
  const w = textWidth(String(str)) * s + pad * 2 * s + s * 2, hh = 7 * s + pad * 2 * s + s * 3;
  const [c, x] = canvas(w, hh);
  pixelText(x, str, pad * s + s, pad * s + s, { s, col, shadow, outline });
  c.className = 'ptext';
  return c;
}

// ---------------------------------------------------------------- icons (10×10)
const IC = { k: PAL.ink, w: '#f4ecd8', y: '#f2c14e', o: '#e07a2a', r: '#d8483a', b: '#4aa8d8', c: '#9fe0ff', g: '#6ac04a', p: '#b07ae0', s: '#a8aab8', d: '#5a5a6a', n: '#8a5a2a', t: '#2f6a98', m: '#ff9fd0' };
const ICONS = {
  eye: ['..........', '..kkkkkk..', '.kwwwwwwk.', 'kwwbbbbwwk', 'kwbbkkbbwk', 'kwbbkkbbwk', 'kwwbbbbwwk', '.kwwwwwwk.', '..kkkkkk..', '..........'],
  blast: ['....y.....', '.y..o..y..', '..yooooy..', '..oorrroo.', 'yoorwwroy.', '..orwwroo.', '..oorrroo.', '.y.ooooy..', '...y..y...', '..........'],
  torpedo: ['..........', '..........', '.s........', 'ssdssssk..', 'sdsssssskk', 'sdssssssrk', 'ssdssssk..', '.s........', '..........', '..........'],
  count: ['kkkkkkkkkk', 'kyyyyyyyyk', 'kyykkkkyyk', 'kyyyyykyyk', 'kyyykkkyyk', 'kyyyyykyyk', 'kyykkkkyyk', 'kyyyyyyyyk', 'kkkkkkkkkk', '..........'],
  spark: ['.....yyy..', '....yyy...', '...yyy....', '..yyyyyy..', '.....yyy..', '....yyy...', '...yy.....', '..yy......', '.y........', '..........'],
  warp: ['..pppppp..', '.p......p.', 'p..pppp..p', 'p.p....p.p', 'p.p.pp.p.p', 'p.p..p.p.p', 'p..pp..p.p', '.p.....p..', '..ppppp...', '..........'],
  dice: ['.kkkkkkkk.', 'kwwwwwwwwk', 'kwkwwwwkwk', 'kwwwwwwwwk', 'kwwwkkwwwk', 'kwwwkkwwwk', 'kwwwwwwwwk', 'kwkwwwwkwk', 'kwwwwwwwwk', '.kkkkkkkk.'],
  double: ['..........', '.yy...yy..', 'yyyy.yyyy.', 'yooy.yooy.', 'yooy.yooy.', 'yooy.yooy.', 'yooy.yooy.', 'nnnn.nnnn.', 'nnnn.nnnn.', '..........'],
  decoy: ['..........', '....w.....', '....ww....', '....www...', '....w.....', '.cccccccc.', '..cccccc..', '...cccc...', '..........', '..........'],
  wrench: ['.......ss.', '......s..s', '......s.ss', '.....sss..', '....sss...', '...sss....', '..sss.....', '.sss......', 'sss.......', '.s........'],
  cloak: ['.bbbbbbbb.', 'bccccccccb', 'bcbbbbbbcb', 'bcbccccbcb', 'bcbccccbcb', '.bcbccbcb.', '.bccbbccb.', '..bccccb..', '...bccb...', '....bb....'],
  mine: ['....d.....', '.d.ddd.d..', '..ddddd...', '.dddwdddd.', 'ddddddddd.', '.dddddrd..', '..ddddd...', '.d.ddd.d..', '....d.....', '..........'],
  rock: ['..........', '...ssss...', '..sswsss..', '.sswssssd.', '.ssssssdd.', 'sssssssddd', 'ssssssdddd', '.ddddddd..', '..........', '..........'],
  hole: ['dddddddddd', 'dkdkdkdkdd', 'ddkdkdkdkd', 'dkdkdkdkdd', 'ddkdkdkdkd', 'dkdkdkdkdd', 'ddkdkdkdkd', 'dkdkdkdkdd', 'ddkdkdkdkd', 'dddddddddd'],
  fog: ['..........', '...wwww...', '..wwwwww..', '.wwwwwwww.', '..........', '.wwwwww...', 'wwwwwwwww.', '..........', '...wwwww..', '..........'],
  current: ['..........', '..b...b...', '...b...b..', 'bbbbbbbbb.', '...b...b..', '..b...b...', '..........', 'cc..cc..cc', '..........', '..........'],
  well: ['..kkkkkk..', '.kppppppk.', 'kpkkkkkkpk', 'kpkppppkpk', 'kpkpkkpkpk', 'kpkpkppkpk', 'kpkkkkkkpk', '.kpppppkk.', '..kkkkkk..', '..........'],
  wrap: ['..bbbbb...', '.b.....b..', 'b.......b.', 'b.......b.', 'b.....bbbbb', 'b......bbb.', 'b.......b..', '.b........', '..bbbbb...', '..........'],
  lock: ['...kkkk...', '..k....k..', '..k....k..', '.yyyyyyyy.', '.yyyyyyyy.', '.yyykkyyy.', '.yyykkyyy.', '.yyyyyyyy.', '.nnnnnnnn.', '..........'],
  star: ['....y.....', '....y.....', '...yyy....', 'yyyyyyyyy.', '.yyyyyyy..', '..yyyyy...', '..yy.yy...', '.yy...yy..', '.y.....y..', '..........'],
  staroff: ['....d.....', '....d.....', '...ddd....', 'ddddddddd.', '.ddddddd..', '..ddddd...', '..dd.dd...', '.dd...dd..', '.d.....d..', '..........'],
  crown: ['..........', '..........', 'y...y...y.', 'yy.yyy.yy.', 'yyyyyyyyy.', 'yyryyyryy.', 'yyyyyyyyy.', 'nnnnnnnnn.', '..........', '..........'],
  sword: ['........ss', '.......sws', '......sws.', '.....sws..', '.n..sws...', '..nsws....', '...nn.....', '..n.n.....', '.k...n....', 'k.........'],
  gear: ['....ss....', '.s.ssss.s.', '..ssssss..', '.sss..sss.', 'sss....sss', 'sss....sss', '.sss..sss.', '..ssssss..', '.s.ssss.s.', '....ss....'],
  book: ['..........', '.nnnn.nnnn', 'nwwwwnwwww', 'nwkkwnwkkw', 'nwwwwnwwww', 'nwkkwnwkkw', 'nwwwwnwwww', 'nnnnnnnnnn', '..........', '..........'],
  ship: ['....k.....', '....kw....', '....kww...', '....kwww..', '....kwwww.', '....k.....', 'nnnnnnnnnn', '.nnnnnnnn.', '..bbbbbb..', '..........'],
  people: ['.yy...bb..', 'yyyy.bbbb.', 'yyyy.bbbb.', '.yy...bb..', '..........', 'yyyy.bbbb.', 'yyyyybbbbb', 'yyyyybbbbb', '..........', '..........'],
  globe: ['..tttttt..', '.tggtttgt.', 'tggggttggt', 'tgggttttgt', 'ttggtttttt', 'tttttggttt', 'ttttgggttt', '.tttggttt.', '..tttttt..', '..........'],
  trophy: ['.yyyyyyy..', 'y.yyyyy.y.', 'y.yyyyy.y.', '.yyyyyyy..', '..yyyyy...', '...yyy....', '....y.....', '...yyy....', '..nnnnn...', '..........'],
  hammer: ['.dddd.....', 'ddddddd...', '.dddd.n...', '.....n....', '....n.....', '...n......', '..n.......', '.n........', '..........', '..........'],
  pause: ['..........', '..kk..kk..', '..kk..kk..', '..kk..kk..', '..kk..kk..', '..kk..kk..', '..kk..kk..', '..kk..kk..', '..........', '..........'],
  back: ['..........', '....y.....', '...yy.....', '..yyyyyyy.', '.yyyyyyyy.', '..yyyyyyy.', '...yy.....', '....y.....', '..........', '..........'],
  rotate: ['..........', '...bbbb...', '..b....b..', '.b......b.', '.b.....bbb', '.b......b.', '..b.......', '...bbbb...', '..........', '..........'],
  flip: ['..b.......', '.bb.......', 'bbbbbbbbb.', '.bb.......', '..b...g...', '......gg..', '.ggggggggg', '......gg..', '......g...', '..........'],
  auto: ['y.......y.', '.y.....y..', '...y......', '.....nn...', '....nn....', '...nn.....', '..nn......', '.nn.......', 'nn........', '..........'],
  fire: ['....r.....', '....r.....', '..rrrrr...', '.r..r..r..', 'rrrr.rrrr.', '.r..r..r..', '..rrrrr...', '....r.....', '....r.....', '..........'],
  check: ['..........', '........g.', '.......gg.', '......gg..', 'g....gg...', 'gg..gg....', '.gggg.....', '..gg......', '..........', '..........'],
  clear: ['..........', '.r......r.', '..r....r..', '...r..r...', '....rr....', '....rr....', '...r..r...', '..r....r..', '.r......r.', '..........'],
  map: ['nnnnnnnnnn', 'nwwwwwwwwn', 'nwbbwwgwwn', 'nwbwwkwgwn', 'nwwwkwwwwn', 'nwwkwwbbwn', 'nwkwwbbwrn', 'nwwwwwwrwn', 'nwggwwrwrn', 'nnnnnnnnnn'],
  skull: ['..wwwwww..', '.wwwwwwww.', 'wwwwwwwwww', 'wkkwwwkkww', 'wkkwwwkkww', 'wwwwkwwwww', '.wwwwwwww.', '..w.w.w...', '..wwwwww..', '..........'],
  sound: ['...k......', '..kk......', 'kkkk..k...', 'kwwk...k..', 'kwwk...k..', 'kkkk..k...', '..kk......', '...k......', '..........', '..........'],
  help: ['..kkkkk...', '.kyyyyyk..', 'kyykkkyyk.', '.kk..kyyk.', '....kyyk..', '...kyyk...', '...kyyk...', '....kk....', '...kyyk...', '....kk....'],
  turn: ['..........', 'bbbb......', 'b..b......', 'b..bbbbbb.', 'bbbb....b.', '........b.', '.....bbbbbb', '......bbb.', '.......b..', '..........'],
};
// arrows and pointers, drawn (the pixel fonts have no arrow characters: ← ↑ ▶ ▼ showed as empty boxes)
{
  const rot = (rows) => rows.map((_, r) => rows.map((row) => row[r]).reverse().join('')); // a quarter turn clockwise
  const up = ['....kk....', '...kkkk...', '..kkkkkk..', '.kkkkkkkk.', '....kk....', '....kk....', '....kk....', '....kk....', '....kk....', '..........'];
  ICONS.up = up; ICONS.right = rot(up); ICONS.down = rot(ICONS.right); ICONS.left = rot(ICONS.down);
  const tri = ['..........', '.kk.......', '.kyk......', '.kyyk.....', '.kyyyk....', '.kyyyk....', '.kyyk.....', '.kyk......', '.kk.......', '..........'];
  ICONS.trir = tri; ICONS.trid = rot(tri); ICONS.tril = rot(ICONS.trid); ICONS.triu = rot(ICONS.tril);
  ICONS.dpad = ['...kkkk...', '...kwwk...', '...kwwk...', 'kkkkwwkkkk', 'kwwwwwwwwk', 'kwwwwwwwwk', 'kkkkwwkkkk', '...kwwk...', '...kwwk...', '...kkkk...'];
  ICONS.key = ['..........', '.yyy......', 'y...y.....', 'y...yyyyyy', 'y...y..y.y', '.yyy...y..', '..........', '..........', '..........', '..........'];
  ICONS.unlock = ['...kkkk...', '..k....k..', '..k.......', '.yyyyyyyy.', '.yyyyyyyy.', '.yyykkyyy.', '.yyykkyyy.', '.yyyyyyyy.', '.nnnnnnnn.', '..........'];
  ICONS.timer = ['...kkkk...', '..kwwwwk..', '.kwwkwwwk.', 'kwwwkwwwwk', 'kwwwkwwwwk', 'kwwwkkkwwk', 'kwwwwwwwwk', '.kwwwwwwk.', '..kwwwwk..', '...kkkk...'];
  ICONS.grid = ['kkkkkkkkkk', 'kbbkbbkbbk', 'kbbkbbkbbk', 'kkkkkkkkkk', 'kbbkrrkbbk', 'kbbkrrkbbk', 'kkkkkkkkkk', 'kbbkbbkbbk', 'kbbkbbkbbk', 'kkkkkkkkkk'];
  ICONS.edit = ['.......kk.', '......kyyk', '.....kyyk.', '....kyyk..', '...kyyk...', '..kyyk....', '.knyk.....', '.knnk.....', 'kkkk......', '..........'];
}
export const ICON_NAMES = Object.keys(ICONS);
/** An icon drawn at s pixels a dot, as a canvas. */
export function iconCanvas(name, s = 3) {
  const rows = ICONS[name] || ICONS.help;
  const [c, x] = canvas(10 * s, 10 * s);
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (IC[ch]) { x.fillStyle = IC[ch]; x.fillRect(i * s, j * s, s, s); } }));
  return c;
}
/** An icon as an element sized by the CSS (.ico), drawn from the installed skins. */
export function icon(name, cls = '') {
  const el = h(`i.ico${cls ? `.${cls}` : ''}`, { 'aria-hidden': 'true' });
  el.style.setProperty('background-image', `var(--ic-${ICONS[name] ? name : 'help'})`);
  return el;
}

// ---------------------------------------------------------------- live little canvases (diagrams, banners)
const live = new Set();
/** Ticks every live diagram (call once a frame). */
export function tickKit(t, still = false) {
  for (const c of live) { if (!c.isConnected) { live.delete(c); continue; } c._draw(still ? 0 : t); }
}

/** The small animated diagram of what a power touches. */
export function diagramCanvas(pw, cell = 8) {
  const d = powerDiagram(pw);
  const s = Math.max(1, Math.round(cell / 8)), cs = cell;
  const [c, x] = canvas(d.w * cs + 2, d.h * cs + 2);
  c.className = 'diagram';
  c.setAttribute('aria-hidden', 'true');
  const draw = (t) => {
    const fi = t ? Math.floor(t / 700) % d.frames.length : d.frames.length - 1;
    // a new picture only when the step changes (it changes every 0.7 s, not every frame)
    if (c._fi === fi) return;
    c._fi = fi;
    x.clearRect(0, 0, c.width, c.height);
    R(x, 0, 0, c.width, c.height, '#1a3a52');
    for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) R(x, 1 + i * cs, 1 + j * cs, cs - 1, cs - 1, (i + j) % 2 ? '#2a6a8a' : '#256282');
    for (const [i, j, mark] of d.frames[fi]) {
      const X = 1 + i * cs, Y = 1 + j * cs, m = Math.floor(cs / 2);
      const dot = (col, sz) => R(x, X + Math.floor((cs - 1 - sz) / 2), Y + Math.floor((cs - 1 - sz) / 2), sz, sz, col);
      if (mark === 'aim') { R(x, X, Y, cs - 1, cs - 1, 'rgba(255,240,160,0.55)'); R(x, X, Y, 2 * s, s, '#fff4b0'); R(x, X, Y, s, 2 * s, '#fff4b0'); R(x, X + cs - 1 - 2 * s, Y + cs - 1 - s, 2 * s, s, '#fff4b0'); R(x, X + cs - 1 - s, Y + cs - 1 - 2 * s, s, 2 * s, '#fff4b0'); }
      else if (mark === 'scan') { R(x, X, Y, cs - 1, cs - 1, 'rgba(255,209,102,0.35)'); dot('#f4ecd8', s); }
      else if (mark === 'seen') { R(x, X, Y, cs - 1, cs - 1, 'rgba(255,209,102,0.35)'); R(x, X + s, Y + s, cs - 1 - 2 * s, cs - 1 - 2 * s, PAL.gold); R(x, X + 2 * s, Y + 2 * s, cs - 1 - 4 * s, cs - 1 - 4 * s, '#2a6a8a'); }
      else if (mark === 'hit' || mark === 'boom') { R(x, X, Y, cs - 1, cs - 1, '#7a3a2a'); for (let k = 1; k < cs - 2; k++) { R(x, X + k, Y + k, s, s, '#ff4a3a'); R(x, X + cs - 2 - k, Y + k, s, s, '#ff4a3a'); } if (mark === 'boom') dot('#ffd23f', 2 * s); }
      else if (mark === 'miss') dot('#bfe8ff', 2 * s);
      else if (mark === 'ship' || mark === 'foe') R(x, X + s, Y + s, cs - 1 - 2 * s, cs - 1 - 2 * s, mark === 'ship' ? '#b8895a' : 'rgba(0,0,0,0)');
      else if (mark === 'ghost') R(x, X + s, Y + s, cs - 1 - 2 * s, cs - 1 - 2 * s, 'rgba(184,137,90,0.35)');
      else if (mark === 'hole') { R(x, X + s, Y + s, cs - 1 - 2 * s, cs - 1 - 2 * s, '#b8895a'); dot('#3a1a10', 2 * s); }
      else if (mark === 'heal') { R(x, X + s, Y + s, cs - 1 - 2 * s, cs - 1 - 2 * s, '#b8895a'); R(x, X + m - s, Y + s, 2 * s, cs - 1 - 2 * s, '#5ef2a0'); R(x, X + s, Y + m - s, cs - 1 - 2 * s, 2 * s, '#5ef2a0'); }
      else if (mark === 'torp') { R(x, X + s, Y + m - s, cs - 1 - 2 * s, 2 * s, '#c8ccd8'); R(x, X + cs - 1 - 2 * s, Y + m - s, s, 2 * s, '#ff6a3a'); }
      else if (mark === 'spark') { R(x, X, Y, cs - 1, cs - 1, 'rgba(255,240,120,0.5)'); dot('#fff07a', 3 * s); }
      else if (mark === 'shield') { R(x, X + s, Y + s, cs - 1 - 2 * s, s, '#9fd8ff'); R(x, X + s, Y + s, s, cs - 1 - 3 * s, '#9fd8ff'); R(x, X + cs - 1 - 2 * s, Y + s, s, cs - 1 - 3 * s, '#9fd8ff'); }
      else if (mark === 'mine') { dot('#2a2a2a', 3 * s); dot('#ff4a4a', s); }
      else if (mark === 'decoy') R(x, X + s, Y + s, cs - 1 - 2 * s, cs - 1 - 2 * s, 'rgba(220,220,255,0.6)');
      else if (mark === 'shot') { R(x, X + m - s, Y + s, 2 * s, cs - 1 - 3 * s, PAL.gold); R(x, X + m - s, Y + cs - 1 - 2 * s, 2 * s, s, '#8a5a2a'); }
      else if (mark.startsWith('num:')) { R(x, X, Y, cs - 1, cs - 1, '#ffd166'); pixelText(x, mark.slice(4), X + Math.floor((cs - 1 - 5 * s) / 2), Y + Math.floor((cs - 1 - 7 * s) / 2), { s, col: '#2a1a05' }); }
    }
  };
  c._draw = draw;
  draw(0);
  live.add(c);
  return c;
}

/** A chunky segmented power meter. info: chargeInfo(); pw: the power. big: bigger cells. */
export function meterEl(cls = '') {
  const el = h(`div.meter2${cls ? `.${cls}` : ''}`, { role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100' });
  el._set = (fill, segs, state) => {
    if (el._segs !== segs) { el.replaceChildren(...Array.from({ length: segs }, () => h('i'))); el._segs = segs; }
    const on = Math.round(fill * segs);
    [...el.children].forEach((s, i) => s.classList.toggle('on', i < on));
    el.dataset.state = state;
    el.setAttribute('aria-valuenow', String(Math.round(fill * 100)));
  };
  return el;
}

/**
 * A power card: icon, name, family, one sentence, the diagram, the small print.
 * compact: for buttons and lists. The battle updates it with card._update(info).
 */
export function powerCard(pid, { compact = false, cell = compact ? 7 : 10, boss = false, need = null } = {}) {
  const pw = powerById(pid);
  if (!pw) return h('div.pcard.none', {}, h('b', { text: 'No power' }));
  const info = MECH_INFO[pw.mech];
  const el = h(`div.pcard${compact ? '.compact' : ''}${boss ? '.boss' : ''}`, {},
    h('div.ph', {}, icon(info.icon, 'big'), h('div.pn', {}, h('b', { text: pw.name }), h('small.kind', { text: boss ? 'Boss power' : info.kind }))),
    h('div.pb', {}, diagramCanvas(pw, cell), h('p.ps', { text: powerSentence(pw) })),
    compact ? null : h('p.how', { text: powerHow(pw, { need }) }),
  );
  el.title = `${pw.name}: ${powerSentence(pw)}`;
  return el;
}
export { CHARGE_RULE, chargeInfo };

// ---------------------------------------------------------------- key caps and the controls bar
/** Is a controller plugged in right now? */
export const padOn = () => { try { return [...(navigator.getGamepads?.() || [])].some((p) => p && p.connected); } catch { return false; } };
const PAD_NAME = { Enter: 'A', Escape: 'B', p: 'X', r: 'Y', Tab: 'LB/RB', Arrows: 'dpad', Up: 'dpad', Down: 'dpad', Left: 'dpad', Right: 'dpad' };
const ARROW_KEYS = { Up: ['up'], Down: ['down'], Left: ['left'], Right: ['right'], Arrows: ['left', 'up', 'down', 'right'] };
/** A key cap: a word (Enter, Esc, R), or drawn arrows (Up, Down, Left, Right, Arrows), or the controller's d-pad. */
export function keyCap(k, cls = '') {
  if (k === 'dpad') return h(`kbd.cap.pad.dp${cls}`, { 'aria-label': 'd-pad' }, icon('dpad'));
  if (ARROW_KEYS[k]) return h(`kbd.cap.arr${cls}`, { 'aria-label': k }, ...ARROW_KEYS[k].map((a) => icon(a)));
  return h(`kbd.cap${cls}`, { text: k });
}
/** A row of controls: items [[keys[], label, pad?], ...]. Shows key caps, controller buttons when a pad is on, and touch words on phones. */
export function controlsBar(items, { touch = [] } = {}) {
  const bar = h('div.ctlbar', { 'aria-hidden': 'true' });
  const paint = () => {
    const pad = padOn(), phone = matchMedia?.('(pointer: coarse)').matches && innerWidth < 760;
    const padCap = (keys, padKey) => { const n = padKey || PAD_NAME[keys[0]] || keys[0]; return n === 'dpad' ? keyCap('dpad') : h(`kbd.cap.pad${n.length === 1 ? `.p${n.toLowerCase()}` : ''}`, { text: n }); };
    const list = phone && touch.length ? touch.map(([w, l]) => h('span.ci', {}, h('kbd.cap.touch', { text: w }), h('span', { text: l })))
      : items.map(([keys, label, padKey]) => h('span.ci', {}, ...(pad ? [padCap(keys, padKey)] : keys.map((k) => keyCap(k))), h('span', { text: label })));
    bar.replaceChildren(...list);
  };
  paint();
  bar._repaint = paint;
  return bar;
}

// ---------------------------------------------------------------- the captain's text box
/**
 * Shows a captain speaking in an RPG text box at the bottom of the screen. lines: strings, typed out
 * one after another (tap or Enter shows the line at once, then moves on). portrait: a canvas.
 * → a promise that settles when the last line is done (or Skip is pressed). Only one box at a time.
 */
let talking = null;
export function speak({ portrait = null, name = '', lines = [], cps = 45, onKey = null, skip = true, cls = '' }) {
  talking?.finish();
  return new Promise((done) => {
    let li = 0, shown = 0, timer = null, full = false;
    const text = h('p.say');
    const arrow = h('span.more', {}, icon('trid'));
    const skipBtn = skip ? h('button.btn.ghost.tiny', { type: 'button', text: 'Skip', on: { click: (e) => { e.stopPropagation(); finish(); } } }) : null;
    const box = h(`div.talk${cls ? `.${cls}` : ''}`, { role: 'dialog', 'aria-live': 'polite', 'aria-label': `${name} says` },
      portrait ? h('div.face', {}, portrait) : null,
      h('div.words', {}, name ? h('b.who', { text: name }) : null, text, h('div.tail', {}, h('small', { text: 'Tap or Enter' }), arrow, skipBtn)));
    const step = () => {
      const line = lines[li] || '';
      if (!cps || full) { text.textContent = line; shown = line.length; arrow.hidden = false; return; }
      shown = Math.min(line.length, shown + 1);
      text.textContent = line.slice(0, shown);
      arrow.hidden = shown < line.length;
      if (shown < line.length) timer = setTimeout(step, 1000 / cps);
    };
    const next = () => {
      const line = lines[li] || '';
      if (shown < line.length) { clearTimeout(timer); shown = line.length; text.textContent = line; arrow.hidden = false; return; }
      li++;
      if (li >= lines.length) { finish(); return; }
      shown = 0; step();
    };
    function finish() {
      clearTimeout(timer);
      box.remove();
      removeEventListener('keydown', key, true);
      if (talking === api) talking = null;
      done();
    }
    function key(e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); next(); }
      else if (e.key === 'Escape' && skip) { e.preventDefault(); e.stopPropagation(); finish(); }
      else onKey?.(e);
    }
    box.addEventListener('click', next);
    addEventListener('keydown', key, true);
    document.body.append(box);
    const api = { finish, next, el: box };
    talking = api;
    step();
  });
}
export const talkingNow = () => !!talking;
export const stopTalking = () => talking?.finish();
/** A controller button while a captain talks: A shows the rest / the next line, B skips (the pad sends no real key events). */
export function talkKey(key) { if (!talking) return false; if (key === 'Enter') talking.next(); else if (key === 'Escape') talking.finish(); return true; }
