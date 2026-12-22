// The pixel UI kit, all drawn in code: thin-edged navy 9-slice frames and pixel
// button skins (made once on a canvas and handed to the CSS as images), a 5×7
// bitmap font for banners and floating words, pixel icons, the captain's RPG text
// box with typewriter text, power cards with a tiny animated diagram, a segmented
// power meter, and key caps for the controls bar.

import { h } from './ui.js';
import { powerById } from './data/powers.js';
import { MECH_INFO, powerSentence, powerHow, powerDiagram, chargeInfo, CHARGE_RULE } from './explain.js';

// ---------------------------------------------------------------- palette
// "Sharp pixel RPG": dark navy panels, one thin gold edge, crisp pixel corners.
export const PAL = {
  ink: '#060a14', wood: '#6b3f22', woodL: '#8f5a32', woodD: '#4a2a16', grain: '#5a3319',
  brass: '#c89a3c', brassL: '#f2d27a', brassD: '#7a5a1c', parch: '#f3e3bd', parchD: '#d9c08e',
  teal: '#4fd8c0', red: '#d8483a', green: '#6ac04a', gold: '#f2c14e', night: '#0a1020',
  navy: '#121a30', navy2: '#1b2644', navy3: '#26365e', slate: '#3a4d7c', edge: '#e2b04a', edgeL: '#ffd980',
};

const canvas = (w, hh) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return [c, x]; };
const R = (x, X, Y, W, H, col) => { x.fillStyle = col; x.fillRect(X, Y, W, H); };

// ---------------------------------------------------------------- 9-slice textures
/**
 * The one frame of the theme (5×5, 2 px slices, drawn at 2× = a 4 px border): a dark outline with
 * cut pixel corners and one thin coloured edge inside it. The panel colour itself is the CSS
 * background, so the light theme can change it. Cards use the same frame in a quieter colour.
 */
function edgeFrame(edge = PAL.edge, outline = PAL.ink) {
  const [c, x] = canvas(5, 5);
  R(x, 1, 0, 3, 1, outline); R(x, 1, 4, 3, 1, outline); R(x, 0, 1, 1, 3, outline); R(x, 4, 1, 1, 3, outline);
  R(x, 1, 1, 3, 1, edge); R(x, 1, 3, 3, 1, edge); R(x, 1, 1, 1, 3, edge); R(x, 3, 1, 1, 3, edge);
  return c;
}
/** A sunken box for values and inputs (5×5, 2 px slices): dark top-left, a faint lit line bottom-right. */
function wellFrame() {
  const [c, x] = canvas(5, 5);
  R(x, 1, 0, 3, 1, PAL.ink); R(x, 1, 4, 3, 1, PAL.ink); R(x, 0, 1, 1, 3, PAL.ink); R(x, 4, 1, 1, 3, PAL.ink);
  R(x, 1, 1, 3, 1, '#04070f'); R(x, 1, 1, 1, 3, '#04070f'); R(x, 1, 3, 3, 1, PAL.slate); R(x, 3, 1, 1, 3, PAL.slate);
  return c;
}
/**
 * A pixel button skin (12×12, 4 px slices, filled; drawn at 2×): cut corners, a flat body, one lit
 * line on top, a 2 px lip below. edge: an optional coloured outline (gold when hovered). down: pressed.
 */
function buttonSkin(base, lit, dark, { down = false, edge = null } = {}) {
  const [c, x] = canvas(12, 12);
  R(x, 1, 0, 10, 12, PAL.ink); R(x, 0, 1, 12, 10, PAL.ink);
  if (down) { R(x, 1, 2, 10, 9, base); R(x, 1, 2, 10, 1, dark); }
  else { R(x, 1, 1, 10, 9, base); R(x, 2, 1, 8, 1, lit); R(x, 1, 9, 10, 2, dark); }
  if (edge) { R(x, 1, down ? 2 : 1, 10, 1, edge); R(x, 1, down ? 2 : 1, 1, down ? 9 : 8, edge); R(x, 10, down ? 2 : 1, 1, down ? 9 : 8, edge); R(x, 1, down ? 10 : 8, 10, 1, edge); }
  return c;
}
/** A name plate / title plate (16×12, 5 px slices, filled): the panel look with a coloured edge, or a solid colour. */
function plateSkin(base, edge, dark) {
  const [c, x] = canvas(16, 12);
  R(x, 0, 1, 16, 10, PAL.ink); R(x, 1, 0, 14, 12, PAL.ink);
  R(x, 1, 1, 14, 10, edge); R(x, 2, 2, 12, 8, base); R(x, 2, 9, 12, 1, dark);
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
function tabSkin(base, edge) {
  const [c, x] = canvas(12, 12);
  R(x, 1, 0, 10, 12, PAL.ink); R(x, 0, 1, 12, 11, PAL.ink); R(x, 1, 1, 10, 11, edge); R(x, 2, 2, 8, 10, base);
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
  // frames: panels (gold edge), cards (quiet slate edge), picked cards (gold), boss / danger (red)
  set('--sk-panel', edgeFrame());
  set('--sk-card', edgeFrame('#34477a'));
  set('--sk-pick', edgeFrame(PAL.edgeL));
  set('--sk-steel', edgeFrame('#8a8fa8'));
  set('--sk-red', edgeFrame('#e0604a'));
  set('--sk-teal', edgeFrame(PAL.edgeL));
  set('--sk-inset', wellFrame());
  // buttons: navy, gold edge on hover; gold for the main action; green for on; red; quiet ghost
  set('--sk-btn', buttonSkin('#24345c', '#3a5088', '#0e1630'));
  set('--sk-btn-hover', buttonSkin('#2c3f6e', '#4a62a0', '#0e1630', { edge: PAL.edge }));
  set('--sk-btn-down', buttonSkin('#1d2a4c', '#3a5088', '#0e1630', { down: true, edge: PAL.edge }));
  set('--sk-gold', buttonSkin('#e8b84a', '#ffe08a', '#8a5a14'));
  set('--sk-gold-hover', buttonSkin('#f6c95c', '#fff0b0', '#8a5a14'));
  set('--sk-gold-down', buttonSkin('#d8a43a', '#ffe08a', '#7a4a10', { down: true }));
  set('--sk-teal-btn', buttonSkin('#2fa07a', '#6fe0b4', '#10503a'));
  set('--sk-teal-down', buttonSkin('#278a68', '#6fe0b4', '#0c4030', { down: true }));
  set('--sk-red-btn', buttonSkin('#c0443a', '#ff8a70', '#5a1410'));
  set('--sk-ghost', buttonSkin('#162038', '#24345a', '#0a1022'));
  set('--sk-ghost-down', buttonSkin('#111a30', '#24345a', '#0a1022', { down: true, edge: PAL.edge }));
  set('--sk-plate', plateSkin(PAL.navy, PAL.edge, '#0c1224'));
  set('--sk-plate-red', plateSkin('#a8362c', '#ff8a6a', '#5a140e'));
  set('--sk-plate-teal', plateSkin('#1f7a62', '#6fe0b4', '#0c4030'));
  set('--sk-rib-gold', ribbonSkin('#e8b440', '#ffe08a', '#a8731a'));
  set('--sk-rib-teal', ribbonSkin('#2f9a88', '#8fe8d4', '#14504a'));
  set('--sk-rib-red', ribbonSkin('#b8382c', '#ff7a5a', '#5a140e'));
  set('--sk-tab', tabSkin('#0f172c', '#2e3f68'));
  set('--sk-tab-on', tabSkin(PAL.navy, PAL.edge));
  set('--sk-scan', scanTile());
  for (const name of Object.keys(ICONS)) { set(`--ic-${name}`, iconCanvas(name, 1)); set(`--io-${name}`, iconOutlined(name)); }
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
const IC = { k: PAL.ink, w: '#f4ecd8', y: '#f2c14e', o: '#e07a2a', r: '#d8483a', b: '#4aa8d8', c: '#9fe0ff', g: '#6ac04a', p: '#b07ae0', s: '#b4b8cc', d: '#8088a8', n: '#a8703a', t: '#4a96cc', m: '#ff9fd0' };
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
  hammer: ['.ssss.....', 'sssssss...', '.ssss.n...', '.....n....', '....n.....', '...n......', '..n.......', '.n........', '..........', '..........'],
  pause: ['..........', '..ww..ww..', '..ww..ww..', '..ww..ww..', '..ww..ww..', '..ww..ww..', '..ww..ww..', '..ww..ww..', '..........', '..........'],
  back: ['..........', '....y.....', '...yy.....', '..yyyyyyy.', '.yyyyyyyy.', '..yyyyyyy.', '...yy.....', '....y.....', '..........', '..........'],
  rotate: ['..........', '...bbbb...', '..b....b..', '.b......b.', '.b.....bbb', '.b......b.', '..b.......', '...bbbb...', '..........', '..........'],
  flip: ['..b.......', '.bb.......', 'bbbbbbbbb.', '.bb.......', '..b...g...', '......gg..', '.ggggggggg', '......gg..', '......g...', '..........'],
  auto: ['y.......y.', '.y.....y..', '...y......', '.....nn...', '....nn....', '...nn.....', '..nn......', '.nn.......', 'nn........', '..........'],
  fire: ['....r.....', '....r.....', '..rrrrr...', '.r..r..r..', 'rrrr.rrrr.', '.r..r..r..', '..rrrrr...', '....r.....', '....r.....', '..........'],
  check: ['..........', '........g.', '.......gg.', '......gg..', 'g....gg...', 'gg..gg....', '.gggg.....', '..gg......', '..........', '..........'],
  clear: ['..........', '.r......r.', '..r....r..', '...r..r...', '....rr....', '....rr....', '...r..r...', '..r....r..', '.r......r.', '..........'],
  map: ['nnnnnnnnnn', 'nwwwwwwwwn', 'nwbbwwgwwn', 'nwbwwkwgwn', 'nwwwkwwwwn', 'nwwkwwbbwn', 'nwkwwbbwrn', 'nwwwwwwrwn', 'nwggwwrwrn', 'nnnnnnnnnn'],
  skull: ['..wwwwww..', '.wwwwwwww.', 'wwwwwwwwww', 'wkkwwwkkww', 'wkkwwwkkww', 'wwwwkwwwww', '.wwwwwwww.', '..w.w.w...', '..wwwwww..', '..........'],
  sound: ['..........', '....w.....', '...ww..c..', '.wwww...c.', '.wwww.c.c.', '.wwww.c.c.', '.wwww...c.', '...ww..c..', '....w.....', '..........'],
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
/** An icon's dots as colours, row by row (null: empty): the contrast test reads it. */
export const iconDots = (name) => ICONS[name].map((r) => [...r].map((ch) => IC[ch] || null));
/** An icon drawn at s pixels a dot, as a canvas. */
export function iconCanvas(name, s = 3) {
  const rows = ICONS[name] || ICONS.help;
  const [c, x] = canvas(10 * s, 10 * s);
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (IC[ch]) { x.fillStyle = IC[ch]; x.fillRect(i * s, j * s, s, s); } }));
  return c;
}
/** The same icon with a dark outline (12×12), for the gold, green and red buttons: a gold crown on a gold button would vanish. */
function iconOutlined(name) {
  const rows = ICONS[name], [c, x] = canvas(12, 12), on = (i, j) => !!IC[rows[j]?.[i]];
  x.fillStyle = PAL.ink;
  for (let j = -1; j <= 10; j++) for (let i = -1; i <= 10; i++) if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => on(i + a, j + b))) x.fillRect(i + 1, j + 1, 1, 1);
  x.drawImage(iconCanvas(name, 1), 1, 1);
  return c;
}
/** An icon as an element sized by the CSS (.ico), drawn from the installed skins. */
export function icon(name, cls = '') {
  const el = h(`i.ico${cls ? `.${cls}` : ''}`, { 'aria-hidden': 'true' });
  const n = ICONS[name] ? name : 'help';
  el.style.setProperty('--i', `var(--ic-${n})`); el.style.setProperty('--o', `var(--io-${n})`);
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

// ---------------------------------------------------------------- details on demand
/**
 * The details line at the foot of a menu: menus show short labels only, and the row you point at,
 * move to (keyboard / controller) or tap explains itself here (its label and its description, the
 * row's `.lab small` text or its data-desc). root: the element whose rows it explains. → the line.
 */
export function detailsBar(root, idle = 'Point at a setting, or move to it, to see what it does.') {
  const bar = h('div.details.idle', { 'aria-live': 'polite' });
  let lit = null;
  const rest = () => bar.replaceChildren(icon('help'), h('span', { text: idle }));
  const show = (row) => {
    const desc = row.dataset.desc || row.querySelector('.lab small')?.textContent || '';
    const label = row.dataset.label || row.querySelector('.lab b')?.textContent || '';
    if (!desc) return;
    if (lit && lit !== row) lit.classList.remove('lit');
    lit = row; row.classList.add('lit');
    bar.classList.remove('idle');
    bar.replaceChildren(icon('help'), h('span', {}, label ? h('b', { text: label }) : null, desc));
  };
  const pick = (e) => { const row = e.target?.closest?.('.setrow, [data-desc]'); if (row && root.contains(row)) show(row); };
  root.addEventListener('focusin', pick);
  root.addEventListener('mouseover', pick);
  root.addEventListener('click', pick);
  rest();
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
