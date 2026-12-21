// Every hull, beast, rocket and creature drawn top-down on the grid, in the same
// flat-colour, few-shades, no-outline style as the captains. A ship is drawn cell by
// cell: joined cells merge into one body, the bow (front end) is tapered or gets a
// head, the stern a cabin, tail or fins, and each look adds its own details (masts
// and sails, portholes, crates, lava cracks, eyes, fins, flames). Damage shows per
// cell (cracks, scorch, smoke, flames), a sunk ship lies dark under the water, and
// a soft shadow sits under every hull. Only fillRect is used, so any rotation or
// flip of any shape draws cleanly (each cell's art is turned to face the bow).

const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (r, g, b) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
const shade = (hex, a) => { const [r, g, b] = hexRgb(hex); return a >= 0 ? toHex(r + (255 - r) * a, g + (255 - g) * a, b + (255 - b) * a) : toHex(r * (1 + a), g * (1 + a), b * (1 + a)); };
function hsl(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return toHex(255 * f(0), 255 * f(8), 255 * f(4));
}

/** The colours of a ship by its look and hue: body, light, dark, deck, accent. */
export function shipTones(ship) {
  const h = ship.hue || 0;
  switch (ship.look) {
    case 'hull': return { body: '#8a5530', light: '#b07040', dark: '#5a3218', deck: '#d8b27a', accent: hsl(h, 55, 55) };
    case 'barge': return { body: '#6a4a2a', light: '#8a6a3a', dark: '#3e2a18', deck: '#a8865a', accent: hsl(h, 50, 50) };
    case 'sub': return { body: hsl(h, 22, 40), light: hsl(h, 22, 55), dark: hsl(h, 22, 27), deck: hsl(h, 18, 48), accent: '#ffd86a' };
    case 'ice': return { body: '#c8483a', light: '#e86a5a', dark: '#8a2a20', deck: '#eef6fb', accent: '#9fd0e8' };
    case 'fort': return { body: '#8a8478', light: '#aaa498', dark: '#5e5a52', deck: '#9a9488', accent: hsl(h, 55, 50) };
    case 'golem': return { body: '#4a3a36', light: '#6a5650', dark: '#2e2422', deck: '#5a4844', accent: '#ff8a3d' };
    case 'glass': return { body: hsl(h, 45, 72), light: '#ffffff', dark: hsl(h, 35, 52), deck: hsl(h, 50, 82), accent: '#ffffff' };
    case 'robot': return { body: hsl(h, 12, 52), light: hsl(h, 12, 68), dark: hsl(h, 12, 34), deck: hsl(h, 10, 44), accent: '#4ff0ff' };
    case 'rocket': return { body: '#e8e4dc', light: '#ffffff', dark: '#a8a49c', deck: '#d0ccc4', accent: hsl(h, 70, 52) };
    case 'saucer': return { body: hsl(h, 28, 58), light: hsl(h, 28, 74), dark: hsl(h, 28, 38), deck: hsl(h, 30, 66), accent: '#bfe8ff' };
    case 'crystal': return { body: hsl(h, 60, 62), light: hsl(h, 70, 82), dark: hsl(h, 55, 40), deck: hsl(h, 60, 70), accent: '#ffffff' };
    case 'void': return { body: hsl(h, 30, 26), light: hsl(h, 32, 40), dark: hsl(h, 30, 15), deck: hsl(h, 30, 32), accent: '#ff6a8a' };
    case 'hive': return { body: hsl(h, 55, 38), light: hsl(h, 60, 52), dark: hsl(h, 55, 24), deck: hsl(h, 60, 46), accent: '#ffb03f' };
    default: return { body: hsl(h, 45, 46), light: hsl(h, 50, 62), dark: hsl(h, 45, 30), deck: hsl(h, 40, 58), accent: '#f4f4ec' };
  }
}
export const CREATURE = new Set(['beast', 'shell', 'alien', 'hive', 'void']);
export const SHIP_LOOKS = ['hull', 'sub', 'barge', 'ice', 'fort', 'golem', 'glass', 'robot', 'rocket', 'saucer', 'crystal', 'beast', 'shell', 'alien', 'hive', 'void'];

/**
 * Works out, for each cell, which way its art faces and what part of the ship it is.
 * → [{ x, y, d: [dx, dy], role: 'bow' | 'stern' | 'mid' | 'solo', n: { L, R, U, D } }]
 */
export function shipLayout(cells, { gw = 99, gh = 99, wrap = false } = {}) {
  const keys = new Set(cells.map(([x, y]) => `${x},${y}`));
  const has = (x, y) => { if (wrap) { x = (x + gw) % gw; y = (y + gh) % gh; } return keys.has(`${x},${y}`); };
  let hAdj = 0, vAdj = 0;
  for (const [x, y] of cells) { if (has(x + 1, y)) hAdj++; if (has(x, y + 1)) vAdj++; }
  const main = hAdj >= vAdj ? [1, 0] : [0, 1];
  const info = cells.map(([x, y]) => ({ x, y, n: { L: has(x - 1, y), R: has(x + 1, y), U: has(x, y - 1), D: has(x, y + 1) } }));
  const deg = (c) => c.n.L + c.n.R + c.n.U + c.n.D;
  // the bow: the end cell furthest along the main axis (ships face right, or down when they stand up)
  const ends = info.filter((c) => deg(c) === 1);
  const along = (c) => c.x * main[0] + c.y * main[1];
  const bow = ends.length ? ends.reduce((a, c) => (along(c) > along(a) ? c : a)) : null;
  const awayFrom = (c) => (c.n.L ? [1, 0] : c.n.R ? [-1, 0] : c.n.U ? [0, 1] : [0, -1]);
  const stern = ends.length > 1 ? ends.filter((c) => c !== bow).reduce((a, c) => (along(c) < along(a) ? c : a)) : null;
  for (const c of info) {
    if (cells.length === 1) { c.role = 'solo'; c.d = main; continue; }
    if (c === bow) { c.role = 'bow'; c.d = awayFrom(c); continue; }
    if (deg(c) === 1) {
      // an end: art faces away from its one neighbour; the stern faces the ship's way so its cabin sits at the back
      const a = awayFrom(c);
      c.role = c === stern ? 'stern' : 'tip';
      c.d = c === stern ? [-a[0], -a[1]] : a;
      continue;
    }
    c.role = 'mid';
    c.d = (main[0] ? c.n.L || c.n.R : c.n.U || c.n.D) ? main : [main[1], main[0]];
  }
  return info;
}

/**
 * Draws one ship. cells: grid cells [x, y]; cs: cell size in px; ox, oy: where the grid starts.
 * opts: hp / max (per cell), alpha, t (ms, for little animations), gw/gh/wrap (neighbours across a wrap),
 * sunk (the whole ship is down), shadow (draw the soft shadow, default on).
 */
export function drawShip(ctx, ship, cells, cs, ox, oy, { hp = null, max = null, alpha = 1, t = 0, gw = 99, gh = 99, wrap = false, sunk = false, shadow = true } = {}) {
  const T = shipTones(ship), look = ship.look;
  const lay = shipLayout(cells, { gw, gh, wrap });
  const k = cs / 10;
  const down = sunk || (hp && hp.length && hp.every((v) => v <= 0));
  ctx.save();
  ctx.globalAlpha = alpha * (down ? 0.85 : 1);
  // a real-coordinates rect in cell units (0..10)
  const cellRect = (c, a, b, w, h, col) => {
    const X0 = ox + c.x * cs, Y0 = oy + c.y * cs;
    const x1 = Math.round(X0 + a * k), y1 = Math.round(Y0 + b * k), x2 = Math.round(X0 + (a + w) * k), y2 = Math.round(Y0 + (b + h) * k);
    if (x2 <= x1 || y2 <= y1) return;
    ctx.fillStyle = col; ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
  };
  // the same, in the cell's own frame: u runs toward the bow, v across
  const art = (c, u, v, w, h, col) => {
    const [dx, dy] = c.d;
    if (dx === 1) return cellRect(c, u, v, w, h, col);
    if (dx === -1) return cellRect(c, 10 - u - w, 10 - v - h, w, h, col);
    if (dy === 1) return cellRect(c, 10 - v - h, u, h, w, col);
    return cellRect(c, v, 10 - u - w, h, w, col);
  };
  const body = (c, col, extra = 0) => {
    // joined sides reach the edge; open sides leave a 1-unit gap of water, rounded at open corners
    const { L, R, U, D } = c.n, iL = L ? 0 : 1 + extra, iR = R ? 0 : 1 + extra, iT = U ? 0 : 1 + extra, iB = D ? 0 : 1 + extra;
    const cTL = !L && !U, cTR = !R && !U, cBL = !L && !D, cBR = !R && !D;
    cellRect(c, iL, iT + 1, 10 - iL - iR, 10 - iT - iB - 2, col);
    cellRect(c, iL + (cTL ? 1 : 0), iT, 10 - iL - iR - (cTL ? 1 : 0) - (cTR ? 1 : 0), 1, col);
    cellRect(c, iL + (cBL ? 1 : 0), 10 - iB - 1, 10 - iL - iR - (cBL ? 1 : 0) - (cBR ? 1 : 0), 1, col);
  };
  const tapered = ['hull', 'ice', 'rocket', 'barge', 'sub'].includes(look);
  const bowShape = (c, col, dy = 0) => {
    if (look === 'sub') { art(c, 0, 1 + dy, 6, 8, col); art(c, 6, 2 + dy, 2, 6, col); art(c, 8, 3 + dy, 1, 4, col); return; }
    art(c, 0, 1 + dy, 5, 8, col); art(c, 5, 2 + dy, 2, 6, col); art(c, 7, 3 + dy, 2, 4, col); art(c, 9, 4 + dy, 1, 2, col);
  };
  const shapeOf = (c, col, dy = 0) => {
    if (c.role === 'bow' && tapered) return bowShape(c, col, dy);
    if (c.role === 'solo') { art(c, 2, 1 + dy, 6, 8, col); art(c, 1, 2 + dy, 8, 6, col); return; }
    body(c, col);
  };
  // shadow first, a touch down and right
  if (shadow && !down) for (const c of lay) { const s = { ...c, x: c.x + 0.12, y: c.y + 0.12 }; shapeOf(s, 'rgba(0,0,0,0.22)'); }
  for (const c of lay) shapeOf(c, T.body);
  lay.forEach((c, i) => {
    const role = c.role;
    // light on the top/left rim, shade on the bottom/right (no outlines)
    if (!c.n.U && role !== 'bow' && role !== 'solo') cellRect(c, c.n.L ? 0 : 2, 1, 10 - (c.n.L ? 0 : 2) - (c.n.R ? 0 : 2), 1, T.light);
    if (!c.n.D && role !== 'bow' && role !== 'solo') cellRect(c, c.n.L ? 0 : 2, 8, 10 - (c.n.L ? 0 : 2) - (c.n.R ? 0 : 2), 1, T.dark);
    if (!c.n.L && role !== 'bow' && role !== 'solo') cellRect(c, 1, c.n.U ? 0 : 2, 1, 10 - (c.n.U ? 0 : 2) - (c.n.D ? 0 : 2), T.light);
    if (!c.n.R && role !== 'bow' && role !== 'solo') cellRect(c, 8, c.n.U ? 0 : 2, 1, 10 - (c.n.U ? 0 : 2) - (c.n.D ? 0 : 2), T.dark);
    decorate(c, i);
  });
  function decorate(c, i) {
    const r = c.role, A = (u, v, w, h, col) => art(c, u, v, w, h, col), blink = Math.floor(t / 500 + i) % 2;
    switch (look) {
      case 'hull': {
        // a planked deck, masts with sails across the hull, a cabin at the stern
        if (r === 'solo') { A(3, 3, 4, 4, T.accent); A(4, 4, 2, 2, '#f2c14e'); A(4, 1, 2, 2, '#c8a040'); break; }
        if (r === 'bow') { A(0, 3, 6, 4, T.deck); A(6, 4, 3, 2, T.deck); A(8, 5, 2, 1, '#5a3218'); break; }
        A(0, 3, 10, 4, T.deck); A(0, 4, 10, 1, shade(T.deck, -0.12));
        if (r === 'stern' || r === 'tip') { A(1, 2, 4, 6, shade(T.accent, -0.15)); A(1, 2, 4, 1, T.accent); A(2, 4, 1, 1, '#ffe28a'); A(2, 6, 1, 1, '#ffe28a'); break; }
        if (i % 2 === 0) { A(4, 0, 2, 10, '#f4ecd8'); A(5, 0, 1, 10, '#d8ccb0'); A(4, 4, 2, 2, '#4a2a16'); }
        else { A(3, 4, 2, 2, '#6a4422'); A(6, 3, 1, 1, '#6a4422'); }
        break;
      }
      case 'barge': {
        A(1, 2, 8, 6, T.deck); for (let q = 0; q < 3; q++) A(1 + q * 3, 2, 1, 6, shade(T.deck, -0.15));
        if (r === 'bow' || r === 'solo') { A(3, 3, 4, 4, '#2a2a2a'); A(6, 4, 3, 2, '#3a3a3a'); A(4, 4, 1, 1, '#6a6a6a'); }
        else if (i % 2) { A(2, 3, 3, 3, '#a8763a'); A(2, 3, 3, 1, '#c8964a'); A(5, 5, 3, 2, '#8a5a2a'); }
        else { A(3, 3, 4, 4, T.accent); A(3, 3, 4, 1, shade(T.accent, 0.3)); }
        break;
      }
      case 'sub': {
        A(0, 4, 10, 2, T.light);
        if (r === 'bow') { A(5, 4, 1, 2, '#2a3a4a'); break; }
        if (r === 'stern' || r === 'tip') { A(1, 2, 1, 6, T.dark); A(0, 4, 2, 2, '#2a2a2a'); break; }
        if (r === 'solo') { A(4, 4, 2, 2, '#bfe8f0'); break; }
        if (i === Math.floor(lay.length / 2)) { A(3, 3, 4, 4, T.dark); A(4, 3, 2, 1, T.light); A(4, 1, 1, 3, '#2a2a2a'); A(4, 1, 2, 1, '#2a2a2a'); }
        else { A(4, 3, 2, 2, T.accent); A(4, 3, 1, 1, '#fff8d0'); }
        break;
      }
      case 'ice': {
        A(1, 2, 8, 6, T.deck); A(2, 3, 2, 2, '#ffffff'); A(6, 5, 2, 1, T.accent);
        if (r === 'bow') A(6, 3, 3, 4, '#ffffff');
        if (r === 'mid' && i % 2) { A(4, 3, 3, 4, '#3a3a4a'); A(4, 3, 3, 1, '#5a5a6a'); A(5, 1 + (blink ? 0 : 1), 1, 1, 'rgba(240,240,240,0.7)'); }
        break;
      }
      case 'fort': {
        A(1, 1, 8, 8, T.deck); for (let q = 0; q < 4; q++) { A(1 + q * 2, 1, 1, 1, T.dark); A(1 + q * 2, 8, 1, 1, T.dark); }
        A(3, 4, 4, 1, T.dark); A(5, 2, 1, 2, T.dark); A(2, 6, 1, 2, T.dark);
        if (r === 'bow' || r === 'solo') { A(3, 3, 4, 4, T.light); A(4, 4, 2, 2, T.dark); A(5, 0, 1, 4, '#3a3a3a'); A(6, 0, 3, 2, T.accent); }
        break;
      }
      case 'golem': {
        A(2, 2, 6, 6, T.deck); const glow = blink ? '#ffb03f' : T.accent;
        A(3, 3, 1, 4, glow); A(3, 6, 4, 1, glow); A(6, 2, 1, 2, glow);
        if (r === 'bow' || r === 'solo') { A(6, 2, 2, 2, '#ffd23f'); A(6, 6, 2, 2, '#ffd23f'); A(8, 4, 1, 2, '#2e2422'); }
        break;
      }
      case 'glass': {
        A(1, 1, 8, 8, 'rgba(255,255,255,0.18)'); A(2, 2, 3, 1, '#ffffff'); A(2, 2, 1, 3, '#ffffff');
        if (Math.floor(t / 400 + i) % 5 === 0) { A(6, 6, 1, 1, '#ffffff'); A(5, 6, 3, 1, 'rgba(255,255,255,0.6)'); }
        if (r === 'bow' || r === 'solo') { A(5, 4, 3, 2, T.dark); A(6, 4, 1, 1, '#ffffff'); }
        break;
      }
      case 'robot': {
        for (const [u, v] of [[2, 2], [7, 2], [2, 7], [7, 7]]) A(u, v, 1, 1, T.dark);
        A(3, 4, 4, 2, T.deck); A(3, 4, 4, 1, T.dark);
        if (r === 'bow' || r === 'solo') { A(6, 3, 2, 4, '#1a1e26'); A(6, 4, 2, 1, blink ? T.accent : '#2a9ab0'); A(6, 6, 2, 1, blink ? '#2a9ab0' : T.accent); }
        else if (i % 2) A(4, 1, 2, 1, blink ? '#ff6a3a' : T.dark);
        break;
      }
      case 'rocket': {
        A(0, 4, 10, 2, T.dark);
        if (r === 'bow') { A(4, 2, 5, 6, T.accent); A(5, 3, 3, 4, shade(T.accent, 0.2)); A(2, 4, 2, 2, '#bfe8ff'); break; }
        if (r === 'stern' || r === 'tip') { A(0, 0, 3, 2, T.accent); A(0, 8, 3, 2, T.accent); A(0, 3, 1, 4, blink ? '#ffb84f' : '#ff6a3d'); A(0, 4, 1, 2, '#fff0a0'); break; }
        if (r === 'solo') { A(4, 3, 2, 4, T.accent); A(2, 4, 2, 2, '#bfe8ff'); break; }
        A(4, 3, 2, 2, '#bfe8ff'); A(4, 3, 1, 1, '#ffffff'); A(1, 2, 1, 6, T.accent);
        break;
      }
      case 'saucer': {
        A(1, 5, 8, 2, T.dark); A(3, 2, 4, 4, T.accent); A(3, 2, 2, 1, '#ffffff');
        A(2, 7, 1, 1, blink ? '#fff07a' : '#7af0ff'); A(5, 7, 1, 1, blink ? '#7af0ff' : '#fff07a'); A(7, 7, 1, 1, blink ? '#fff07a' : '#7af0ff');
        break;
      }
      case 'crystal': {
        A(2, 2, 6, 6, T.deck); A(3, 3, 4, 4, T.light); A(4, 4, 2, 2, T.accent); A(6, 6, 2, 2, T.dark);
        if (r === 'bow' || r === 'solo') A(7, 4, 2, 2, '#ffffff');
        break;
      }
      default: { // creatures: beast, shell, alien, hive, void
        A(1, 4, 9, 2, T.deck); // the belly stripe
        if (look === 'shell') { A(3, 2, 4, 1, T.dark); A(6, 2, 1, 4, T.dark); A(4, 5, 3, 1, T.dark); A(4, 3, 1, 2, T.dark); }
        if (look === 'hive') { A(2, 2, 2, 2, T.dark); A(6, 2, 2, 2, T.dark); A(4, 6, 2, 2, T.dark); }
        if (look === 'void') { A(3, 0, 1, 2, T.body); A(6, 0, 1, 2 + blink, T.body); A(3, 8 + blink, 1, 2 - blink, T.body); A(6, 8, 1, 2, T.body); A(5, 4, 1, 1, T.accent); }
        if (look === 'beast' || look === 'alien') { A(3, 2, 1, 1, T.light); A(6, 7, 1, 1, T.light); A(5, 2, 2, 1, T.dark); }
        if (r === 'bow' || r === 'solo') {
          // the head: two big eyes and a mouth
          A(5, 1, 3, 3, '#f4f4ec'); A(5, 6, 3, 3, '#f4f4ec'); A(6 + blink * 0, 2, 2, 2, '#1a1a1a'); A(6, 6, 2, 2, '#1a1a1a'); A(6, 2, 1, 1, '#ffffff'); A(6, 6, 1, 1, '#ffffff');
          A(8, 4, 1, 2, T.dark);
          if (look === 'alien') { A(3, 0, 1, 1, T.accent); A(3, 9, 1, 1, T.accent); }
        } else if (r === 'stern' || r === 'tip') { A(0, 1, 2, 2, T.light); A(0, 7, 2, 2, T.light); A(0, 4, 1, 2, T.dark); }
        break;
      }
    }
    // damage on this cell
    if (hp && max && !down) {
      if (hp[i] > 0 && hp[i] < max[i]) { A(3, 3, 3, 1, 'rgba(30,20,20,0.7)'); A(5, 4, 1, 2, 'rgba(30,20,20,0.7)'); A(6, 6, 2, 1, 'rgba(30,20,20,0.7)'); }
      else if (hp[i] <= 0) {
        cellRect(c, 2, 2, 6, 6, 'rgba(30,18,14,0.75)'); cellRect(c, 3, 3, 2, 1, '#120a08'); cellRect(c, 5, 5, 2, 2, '#120a08');
        const f = Math.floor(t / 130 + i) % 3;
        cellRect(c, 4, 4 - f * 0.5, 2, 2, f ? '#ff8a3d' : '#ffd23f'); cellRect(c, 5, 3 - f, 1, 1, '#fff0a0');
        const s = (t / 900 + i * 0.37) % 1; cellRect(c, 4 + s * 2, 2 - s * 4, 2 + s, 2 + s, `rgba(70,64,64,${0.6 * (1 - s)})`);
      }
    }
    if (max && max[i] > 1 && (!hp || hp[i] > 0) && !down) { // an armour plate with rivets
      cellRect(c, 6, 1, 3, 3, '#c8ccd8'); cellRect(c, 6, 1, 3, 1, '#eef0f6'); cellRect(c, 8, 3, 1, 1, '#7a7e90');
    }
  }
  if (down) for (const c of lay) { // the wreck under the water: dark, with ripples over it
    cellRect(c, 0, 0, 10, 10, 'rgba(10,20,30,0.45)');
    cellRect(c, 1, 3, 3, 1, 'rgba(190,230,255,0.35)'); cellRect(c, 5, 7, 3, 1, 'rgba(190,230,255,0.3)');
  }
  ctx.restore();
}

/** A ship shown on its own (tray, fleet editor, lists): sized here; water: a little sea under it. */
export function shipIcon(canvas, ship, cell = 10, { water = false, t = 0 } = {}) {
  const xs = ship.cells.map((c) => c[0]), ys = ship.cells.map((c) => c[1]);
  const w = Math.max(...xs) + 1, h = Math.max(...ys) + 1;
  canvas.width = w * cell; canvas.height = h * cell;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  if (water) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { ctx.fillStyle = (x + y) % 2 ? '#2a6a8a' : '#256282'; ctx.fillRect(x * cell, y * cell, cell, cell); }
  drawShip(ctx, ship, ship.cells, cell, 0, 0, { t, max: ship.cells.map((_, i) => ((ship.armor || []).includes(i) ? 2 : 1)) });
}
