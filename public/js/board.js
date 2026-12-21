// One grid on screen: a canvas that draws a world's waters (yours or the enemy's)
// with ships, markers, aim previews and little blast/splash animations, and turns
// taps, mouse moves and swipes into cell numbers.

import { K, makeGrid, charAt, isOpen } from './rules.js';
import { worldById } from './data/worlds.js';
import { shipById } from './data/ships.js';
import { shade, mix } from './sprites.js';
import { drawShip } from './shipart.js';
import { pixelText } from './kit.js';

const LETTERS = 'ABCDEFGHIJKLMNOP';

export function createBoard(canvas, { onCell, onHover, onSwipe } = {}) {
  const ctx = canvas.getContext('2d');
  const st = { world: null, g: null, cs: 20, ox: 0, oy: 0, lab: 0, cssW: 0, cssH: 0, dpr: 1, effects: [], cursor: null, down: null, base: null, baseKey: '', lastKey: '', hadFx: false, live: false };

  /** Fits the canvas to its box (call when the layout changes). */
  function fit(world, labels) {
    st.world = world; st.g = makeGrid(world);
    st.base = null; st.baseKey = ''; st.lastKey = '';
    // currents and gravity wells move on their own: such a grid is redrawn a few times a second
    st.live = st.g.ch.some((c) => '<>^vO'.includes(c));
    const box = canvas.parentElement.getBoundingClientRect();
    // at most 2 canvas pixels per CSS pixel: sharper is not visible on pixel art, only slower
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const lab = labels ? 1 : 0;
    const cols = st.g.w + lab * 0.9, rows = st.g.h + lab * 0.9;
    const cssCell = Math.max(14, Math.floor(Math.min(box.width / cols, box.height / rows)));
    const cs = Math.floor(cssCell * dpr);
    st.cs = cs; st.dpr = dpr; st.lab = lab ? Math.floor(cs * 0.9) : 0;
    const W = st.lab + cs * st.g.w, H = st.lab + cs * st.g.h;
    canvas.width = W; canvas.height = H;
    canvas.style.width = `${W / dpr}px`; canvas.style.height = `${H / dpr}px`;
    st.ox = st.lab; st.oy = st.lab;
  }

  function cellAt(ev) {
    const r = canvas.getBoundingClientRect();
    const x = ((ev.clientX - r.left) * st.dpr - st.ox) / st.cs, y = ((ev.clientY - r.top) * st.dpr - st.oy) / st.cs;
    if (!st.g || x < 0 || y < 0 || x >= st.g.w || y >= st.g.h) return null;
    return [Math.floor(x), Math.floor(y)];
  }
  canvas.addEventListener('pointerdown', (e) => { st.down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { const c = cellAt(e); onHover?.(c); } });
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') onHover?.(null); });
  canvas.addEventListener('pointerup', (e) => {
    const d = st.down; st.down = null;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y, dt = performance.now() - d.t;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && dt < 600 && onSwipe) { onSwipe(dx < 0 ? 1 : -1); return; }
    if (Math.hypot(dx, dy) > 18) return;
    const c = cellAt(e);
    if (c) onCell?.(c[0], c[1], e);
  });
  canvas.addEventListener('pointercancel', () => { st.down = null; });

  /** A blast, splash or other short animation on a cell. kind: hit, miss, sunk, dent, deflect, reveal, heal, warn, pop, mine. */
  function effect(kind, x, y, dur = 700, extra = {}) { st.effects.push({ kind, x, y, at: performance.now(), dur, ...extra }); }
  const busy = () => st.effects.length > 0;

  /**
   * What a frame would show, as a short key: when it is the same as last time (and nothing is
   * animating), draw() leaves the canvas alone. Ambient motion (ships' lamps and smoke, currents,
   * wells, the gold glow) runs at 8 frames a second; shots, splashes and the cursor at full speed.
   */
  function frameKey(o, tq) {
    const j = (a) => (a ? a.map((c) => (Array.isArray(c) ? c.join(',') : c)).join(';') : '');
    return [st.cs, o.side, idOf(o.view), o.dim ? 1 : 0, o.aimOk === false ? 0 : 1, j(o.cursor), j(o.aim), o.markers, o.anim, tq,
      o.warn ? `${j(o.warn)}/${Math.floor((o.t || 0) / 250) % 2}` : '',
      o.remote ? `${o.remote.x.toFixed(2)},${o.remote.y.toFixed(2)},${o.remote.alpha.toFixed(2)},${j(o.remote.area)},${o.remote.style},${o.remote.name}` : '',
      o.placing ? o.placing.ships.map((s) => `${s.id}${s.ghost ? 'g' : ''}${s.ok ? 'k' : ''}:${j(s.cells)}`).join('|') : '',
      o.xray ? o.xray.map((s) => `${s.id}:${j(s.cells)}`).join('|') : ''].join('#');
  }

  /**
   * Draws it all. o: { side: 'foe' | 'me', view, t, aim: [[x, y]], aimOk, cursor, markers, labels, warn: [[x, y]],
   * placing: { ships: [{ id, cells, ok }] }, anim ('full' | 'less' | 'off'), speed, dim }.
   */
  function draw(o) {
    if (!st.g) return;
    const now = performance.now(), speed = o.speed || 1;
    st.effects = st.effects.filter((e) => now - e.at < e.dur / speed);
    const fx = st.effects.length > 0;
    const ambient = o.anim !== 'off' && (o.side === 'me' || o.reveal || st.live || !!o.placing);
    const tq = o.anim === 'off' ? 0 : ambient ? Math.floor((o.t || 0) / 125) * 125 : Math.floor((o.t || 0) / 2400) * 2400;
    const key = frameKey(o, tq);
    if (!fx && !st.hadFx && key === st.lastKey) return;
    st.lastKey = key; st.hadFx = fx;
    st.paints = (st.paints || 0) + 1;
    paint({ ...o, t: tq }, now);
  }
  /** Forget the last frame: the next draw() paints for sure. */
  const invalidate = () => { st.lastKey = ''; };

  /** The water, rocks, holes and labels: painted once into a picture of their own (and again when the glints move). */
  function baseLayer(o) {
    const { g, cs } = st, glint = o.anim !== 'off' ? Math.floor((o.t || 0) / 2400) : -1;
    const key = `${cs}|${st.lab}|${o.dim ? 1 : 0}|${glint}|${st.world.id}`;
    if (st.base && st.baseKey === key) return st.base;
    const c = st.base && st.base.width === canvas.width && st.base.height === canvas.height ? st.base : document.createElement('canvas');
    c.width = canvas.width; c.height = canvas.height;
    const bx = c.getContext('2d');
    bx.imageSmoothingEnabled = false;
    bx.clearRect(0, 0, c.width, c.height);
    paintBase(bx, o, g, cs, glint);
    st.base = c; st.baseKey = key;
    return c;
  }
  function paintBase(ctx, o, g, cs, glint) {
    const { ox, oy } = st, w = st.world, p = w.pal;
    const u = Math.max(1, Math.floor(cs / 10));
    // labels
    if (st.lab) {
      // the letters and numbers in the game's own bitmap font, on a wooden rim
      ctx.fillStyle = '#4a2a16'; ctx.fillRect(0, 0, canvas.width, st.lab); ctx.fillRect(0, 0, st.lab, canvas.height);
      ctx.fillStyle = '#6b3f22'; ctx.fillRect(0, st.lab - u, canvas.width, u); ctx.fillRect(st.lab - u, 0, u, canvas.height);
      const s = Math.max(1, Math.floor((st.lab * 0.55) / 7)), col = o.dim ? '#a88a6a' : '#f2d27a';
      for (let x = 0; x < g.w; x++) pixelText(ctx, LETTERS[x], ox + x * cs + cs / 2, (st.lab - 7 * s) / 2, { s, col, align: 'center' });
      for (let y = 0; y < g.h; y++) pixelText(ctx, String(y + 1), st.lab / 2, oy + y * cs + (cs - 7 * s) / 2, { s, col, align: 'center' });
    }
    // water / space tiles
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      const ch = charAt(g, x, y), X = ox + x * cs, Y = oy + y * cs;
      if (ch === '_') {
        // not part of the grid: the world's own dark, with a faint dot pattern so it never looks like water
        ctx.fillStyle = shade(p.bg, -0.25); ctx.fillRect(X, Y, cs, cs);
        ctx.fillStyle = shade(p.bg, 0.12);
        for (let k = 0; k < 4; k++) ctx.fillRect(X + ((k * 3 + 1) % 4) * (cs / 4) + u, Y + k * (cs / 4) + u, u, u);
        continue;
      }
      const base = (x + y) % 2 ? p.grid : shade(p.grid, -0.07);
      ctx.fillStyle = base; ctx.fillRect(X, Y, cs, cs);
      ctx.fillStyle = shade(p.grid, 0.1); ctx.fillRect(X, Y, cs, u); ctx.fillRect(X, Y, u, cs);
      // a slow glint on the water: calm, never busy
      if (glint >= 0 && ((x * 7 + y * 13 + glint) % 11) === 0) { ctx.fillStyle = shade(p.grid, 0.22); ctx.fillRect(X + 3 * u, Y + 4 * u, 3 * u, u); ctx.fillRect(X + 4 * u, Y + 3 * u, u, u); }
      if (ch === '#') {
        const rock = w.kind === 'space' ? '#6a6070' : '#7a6a58';
        ctx.fillStyle = shade(rock, -0.25); ctx.fillRect(X + 2 * u, Y + 3 * u, cs - 4 * u, cs - 5 * u);
        ctx.fillStyle = rock; ctx.fillRect(X + 3 * u, Y + 2 * u, cs - 6 * u, cs - 6 * u);
        ctx.fillStyle = shade(rock, 0.25); ctx.fillRect(X + 3 * u, Y + 2 * u, cs - 8 * u, u);
        if (w.kind === 'sea') { ctx.fillStyle = shade(p.grid, 0.3); ctx.fillRect(X + u, Y + cs - 3 * u, cs - 2 * u, u); }
      }
    }
  }

  /** One whole frame: the base picture, then everything that moves or changes. */
  function paint(o, now) {
    const { g, cs, ox, oy } = st, w = st.world, p = w.pal, t = o.t || 0;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(baseLayer(o), 0, 0);
    const u = Math.max(1, Math.floor(cs / 10));
    if (st.live) for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      const ch = charAt(g, x, y), X = ox + x * cs, Y = oy + y * cs;
      if (ch === 'O') {
        const a = t / 400;
        ctx.fillStyle = '#05030a'; ctx.fillRect(X + u, Y + u, cs - 2 * u, cs - 2 * u);
        for (let k = 0; k < 6; k++) { const ang = a + k; ctx.fillStyle = k % 2 ? p.line : p.glow; ctx.fillRect(Math.round(X + cs / 2 + Math.cos(ang) * cs * 0.32 - u / 2), Math.round(Y + cs / 2 + Math.sin(ang) * cs * 0.32 - u / 2), u, u); }
      } else if ('<>^v'.includes(ch)) {
        const off = Math.floor((t / 120) % 4) * u * (ch === '<' || ch === '^' ? -1 : 1);
        ctx.fillStyle = shade(p.line, -0.2);
        const hor = ch === '<' || ch === '>';
        for (let k = 0; k < 2; k++) {
          const cx = X + cs / 2 + (hor ? off + (k - 0.5) * cs * 0.45 : 0), cy = Y + cs / 2 + (hor ? 0 : off + (k - 0.5) * cs * 0.45);
          const dx = ch === '>' ? 1 : ch === '<' ? -1 : 0, dy = ch === 'v' ? 1 : ch === '^' ? -1 : 0;
          for (let s = 0; s < 3; s++) ctx.fillRect(Math.round(cx + dx * s * u - u / 2 - dy * s * u * 0), Math.round(cy + dy * s * u - u / 2), u, u);
          ctx.fillRect(Math.round(cx + dx * 2 * u - dy * u - u / 2), Math.round(cy + dy * 2 * u - dx * u - u / 2), u, u);
          ctx.fillRect(Math.round(cx + dx * 2 * u + dy * u - u / 2), Math.round(cy + dy * 2 * u + dx * u - u / 2), u, u);
        }
      }
    }
    const v = o.view;
    const markerAt = (x, y, k) => drawMarker(ctx, ox + x * cs, oy + y * cs, cs, u, k, o.markers, p, t);
    if (o.side === 'me' && v) {
      v.me.ships.forEach((s) => {
        const ship = shipById(s.id);
        drawShip(ctx, ship, s.cells, cs, ox, oy, { hp: s.hp, max: s.max, alpha: s.cloaked ? 0.45 : 1, sunk: s.sunk, t, gw: g.w, gh: g.h, wrap: g.wrap });
      });
      if (v.me.decoy && !v.me.decoy.popped) drawShip(ctx, { look: 'glass', hue: 200 }, v.me.decoy.cells, cs, ox, oy, { alpha: 0.5, t, gw: g.w, gh: g.h, wrap: g.wrap });
      for (const [x, y] of v.me.mines) { const X = ox + x * cs, Y = oy + y * cs; ctx.fillStyle = '#2a2a2a'; ctx.fillRect(X + cs * 0.35, Y + cs * 0.35, cs * 0.3, cs * 0.3); ctx.fillStyle = '#ff4a4a'; ctx.fillRect(X + cs * 0.45, Y + cs * 0.3, u, u); }
      v.me.incoming.forEach((k, i) => { if (k) markerAt(i % g.w, Math.floor(i / g.w), k === K.HIT || k === K.SUNK ? K.HIT : k); });
      // final boards: a soft gold glow round every ship that was never found (sunk ones are wrecks already)
      if (o.reveal) {
        const glow = 0.55 + (o.anim === 'off' ? 0 : 0.25 * Math.sin(t / 500));
        // only the ship's outline (edges with no part of the same ship next to them), not a box per cell
        const lw = Math.max(2, u * 2);
        ctx.fillStyle = `rgba(255,209,102,${glow.toFixed(2)})`;
        for (const s of v.me.ships) if (!s.sunk) {
          const has = new Set(s.cells.map(([a, b]) => `${a},${b}`));
          for (const [x, y] of s.cells) {
            const X = ox + x * cs, Y = oy + y * cs;
            if (!has.has(`${x},${y - 1}`)) ctx.fillRect(X, Y, cs, lw);
            if (!has.has(`${x},${y + 1}`)) ctx.fillRect(X, Y + cs - lw, cs, lw);
            if (!has.has(`${x - 1},${y}`)) ctx.fillRect(X, Y, lw, cs);
            if (!has.has(`${x + 1},${y}`)) ctx.fillRect(X + cs - lw, Y, lw, cs);
          }
        }
      }
    }
    if (o.placing) for (const s of o.placing.ships) drawShip(ctx, shipById(s.id), s.cells, cs, ox, oy, { alpha: s.ghost ? (s.ok ? 0.7 : 0.35) : 1, t, gw: g.w, gh: g.h, wrap: g.wrap });
    if (o.side === 'foe' && v) {
      for (const f of v.foe.fleet) if (f.sunk && f.cells) drawShip(ctx, shipById(f.id), f.cells, cs, ox, oy, { t, gw: g.w, gh: g.h, wrap: g.wrap, sunk: true });
      if (o.xray) for (const s of o.xray) drawShip(ctx, shipById(s.id), s.cells, cs, ox, oy, { alpha: 0.45, t, gw: g.w, gh: g.h, wrap: g.wrap });
      v.me.board.forEach((k, i) => { if (k) markerAt(i % g.w, Math.floor(i / g.w), k); });
      for (const n of v.me.notes || []) {
        const X = n.axis === 'row' ? ox + g.w * cs - cs * 0.42 : ox + n.i * cs + cs * 0.58, Y = n.axis === 'row' ? oy + n.i * cs : oy + g.h * cs - cs * 0.42;
        ctx.fillStyle = '#ffd166'; ctx.fillRect(X, Y, cs * 0.42, cs * 0.42);
        ctx.fillStyle = '#2a1a05'; ctx.font = `${Math.floor(cs * 0.34)}px Silkscreen, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(n.n), X + cs * 0.21, Y + cs * 0.23);
      }
    }
    // boss warning
    if (o.warn) for (const [x, y] of o.warn) {
      const pulse = Math.floor(t / 250) % 2;
      ctx.strokeStyle = pulse ? '#ff4a4a' : '#ffd166'; ctx.lineWidth = Math.max(2, u);
      ctx.strokeRect(ox + x * cs + u, oy + y * cs + u, cs - 2 * u, cs - 2 * u);
      ctx.fillStyle = 'rgba(255,74,74,0.18)'; ctx.fillRect(ox + x * cs, oy + y * cs, cs, cs);
    }
    // online: where the other player is pointing (their colour; never blocks taps)
    if (o.remote) drawRemote(ctx, o.remote, ox, oy, cs, u);
    // aim preview and cursor
    if (o.aim) for (const [x, y] of o.aim) {
      ctx.fillStyle = o.aimOk === false ? 'rgba(255,90,90,0.28)' : 'rgba(255,240,160,0.30)';
      ctx.fillRect(ox + x * cs, oy + y * cs, cs, cs);
    }
    if (o.cursor && isOpenOrAny(g, o.cursor)) {
      const [x, y] = o.cursor, X = ox + x * cs, Y = oy + y * cs, L = Math.max(3 * u, cs / 4);
      ctx.fillStyle = o.aimOk === false ? '#ff6a6a' : '#fff4b0';
      for (const [cx, cy, sx, sy] of [[X, Y, 1, 1], [X + cs, Y, -1, 1], [X, Y + cs, 1, -1], [X + cs, Y + cs, -1, -1]]) {
        ctx.fillRect(sx > 0 ? cx : cx - L, sy > 0 ? cy : cy - u, L, u); ctx.fillRect(sx > 0 ? cx : cx - u, sy > 0 ? cy : cy - L, u, L);
      }
    }
    // short animations
    const speed = o.speed || 1;
    if (o.anim !== 'off') for (const e of st.effects) { const f = (now - e.at) / (e.dur / speed); if (f >= 0) drawEffect(ctx, e, f, ox + e.x * cs, oy + e.y * cs, cs, u, p, canvas); }
    else st.effects = st.effects.filter((e) => e.kind === 'float' || e.kind === 'aim');
    if (o.anim === 'off') for (const e of st.effects) { const f = (now - e.at) / (e.dur / speed); if (f >= 0) drawEffect(ctx, e, Math.min(0.5, f), ox + e.x * cs, oy + e.y * cs, cs, u, p, canvas); }
    if (o.dim) { ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(ox, oy, g.w * cs, g.h * cs); }
  }
  return { fit, draw, effect, busy, invalidate, get grid() { return st.g; }, get cellPx() { return st.cs / st.dpr; }, get paints() { return st.paints || 0; } };
}
/** A small number for an object, the same while it is the same object (the frame key uses it for the view). */
const ids = new WeakMap();
let nextId = 1;
function idOf(o) { if (!o || typeof o !== 'object') return 0; let n = ids.get(o); if (!n) { n = nextId++; ids.set(o, n); } return n; }
const isOpenOrAny = (g, [x, y]) => x >= 0 && y >= 0 && x < g.w && y < g.h;

/** The other player's aim: r = { x, y (may be between cells while it glides), area, alpha, style, name }. */
export function drawRemote(ctx, r, ox, oy, cs, u) {
  const col = '255,106,74';
  ctx.save();
  ctx.globalAlpha = r.alpha;
  if (r.area) for (const [ax, ay] of r.area) { ctx.fillStyle = `rgba(${col},0.22)`; ctx.fillRect(ox + ax * cs, oy + ay * cs, cs, cs); }
  const X = Math.round(ox + r.x * cs), Y = Math.round(oy + r.y * cs);
  if (r.style === 'soft') { ctx.fillStyle = `rgba(${col},0.35)`; ctx.fillRect(X, Y, cs, cs); ctx.restore(); return; }
  // a pixel reticle: four corner brackets and a dot, with a name tag above
  const L = Math.max(3 * u, cs / 3);
  ctx.fillStyle = `rgb(${col})`;
  for (const [cx, cy, sx, sy] of [[X, Y, 1, 1], [X + cs, Y, -1, 1], [X, Y + cs, 1, -1], [X + cs, Y + cs, -1, -1]]) {
    ctx.fillRect(sx > 0 ? cx : cx - L, sy > 0 ? cy : cy - 2 * u, L, 2 * u); ctx.fillRect(sx > 0 ? cx : cx - 2 * u, sy > 0 ? cy : cy - L, 2 * u, L);
  }
  ctx.fillRect(X + cs / 2 - u, Y + cs / 2 - u, 2 * u, 2 * u);
  if (r.name) {
    const s = Math.max(1, Math.round(cs / 14)), w = (r.name.length * 6 - 1) * s + 4 * s;
    const tx = Math.max(0, Math.min(ctx.canvas.width - w, X + cs / 2 - w / 2)), ty = Math.max(0, Y - 11 * s);
    ctx.fillStyle = `rgb(${col})`; ctx.fillRect(tx, ty, w, 10 * s);
    pixelText(ctx, r.name, tx + 2 * s, ty + 1.5 * s, { s, col: '#24140c' });
  }
  ctx.restore();
}

/** One marker on a cell, in the chosen style. Colour-blind safe uses shapes: X hit, dot miss, ring scan, shield bounce. */
function drawMarker(ctx, X, Y, cs, u, k, style, p, t) {
  const c = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(X + x), Math.round(Y + y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
  const mid = cs / 2;
  const hitCol = style === 'flame' ? '#ff8a3d' : style === 'gem' ? '#ff5ab0' : style === 'leaf' ? '#7ad84a' : style === 'bolt' ? '#ffe04f' : style === 'heart' ? '#ff5a7a' : '#ff4a3a';
  switch (k) {
    case K.MISS: c(mid - 1.5 * u, mid - 1.5 * u, 3 * u, 3 * u, shade(p.line, 0.25)); if (style === 'classic') c(mid - u, mid - u, 2 * u, 2 * u, '#ffffff'); break;
    case K.FADED: c(mid - u, mid - u, 2 * u, 2 * u, 'rgba(255,255,255,0.22)'); break;
    case K.SEEN_EMPTY: c(mid - u, mid - u, 2 * u, 2 * u, 'rgba(255,255,255,0.45)'); break;
    case K.HIT: case K.SUNK: {
      if (k === K.SUNK) c(u, u, cs - 2 * u, cs - 2 * u, 'rgba(20,10,10,0.35)');
      if (style === 'star') { c(mid - u, 2 * u, 2 * u, cs - 4 * u, hitCol); c(2 * u, mid - u, cs - 4 * u, 2 * u, hitCol); c(mid - 2 * u, mid - 2 * u, 4 * u, 4 * u, '#ffe08a'); break; }
      if (style === 'flame') { const f = Math.floor(t / 150) % 2; c(mid - 2 * u, mid - u, 4 * u, 4 * u, '#ff6a2a'); c(mid - u, mid - 3 * u - f * u, 2 * u, 3 * u, '#ffd23f'); break; }
      if (style === 'anchor') { c(mid - u / 2, 2 * u, u, cs - 4 * u, hitCol); c(mid - 3 * u, cs - 4 * u, 6 * u, u, hitCol); c(mid - 2 * u, 3 * u, 4 * u, u, hitCol); break; }
      if (style === 'gem' || style === 'heart' || style === 'leaf' || style === 'bolt') { c(mid - 3 * u, mid - u, 6 * u, 2 * u, hitCol); c(mid - 2 * u, mid - 2 * u, 4 * u, 4 * u, hitCol); c(mid - u, mid + u, 2 * u, 2 * u, hitCol); c(mid - u, mid - 2 * u, u, u, '#ffffff'); break; }
      for (let s = -2; s <= 2; s++) { c(mid + s * u * 1.2 - u, mid + s * u * 1.2 - u, 2 * u, 2 * u, hitCol); c(mid + s * u * 1.2 - u, mid - s * u * 1.2 - u, 2 * u, 2 * u, hitCol); }
      if (style !== 'safe') c(mid - u, mid - u, 2 * u, 2 * u, '#ffe08a');
      break;
    }
    case K.SEEN_SHIP: ctx.strokeStyle = '#ffd166'; ctx.lineWidth = u; ctx.strokeRect(X + 2.5 * u, Y + 2.5 * u, cs - 5 * u, cs - 5 * u); c(mid - u / 2, mid - u / 2, u, u, '#ffd166'); break;
    case K.DEFLECT: c(2 * u, 2 * u, cs - 4 * u, u, '#9fd8ff'); c(2 * u, 2 * u, u, cs / 2, '#9fd8ff'); c(cs - 3 * u, 2 * u, u, cs / 2, '#9fd8ff'); c(mid - u, cs / 2 + 2 * u, 2 * u, u, '#9fd8ff'); break;
    case K.DECOY: c(mid - 2 * u, mid - 2 * u, 4 * u, 4 * u, 'rgba(220,220,255,0.55)'); c(mid - 3 * u, mid - u, u, u, 'rgba(220,220,255,0.55)'); c(mid + 2 * u, mid, u, u, 'rgba(220,220,255,0.55)'); break;
    case K.DENT: c(mid - 2 * u, mid - u, 4 * u, u, '#ffb84f'); c(mid - u, mid - 2 * u, u, 4 * u, '#ffb84f'); c(mid + u, mid + u, u, u, '#ffb84f'); break;
    case K.HEALED: c(mid - u / 2 - u, mid - 3 * u, 2 * u, 6 * u, '#5ef2a0'); c(mid - 3 * u, mid - u, 6 * u, 2 * u, '#5ef2a0'); break;
    default: break;
  }
}

function drawEffect(ctx, e, f, X, Y, cs, u, p, canvas) {
  const mid = cs / 2;
  const sq = (x, y, s, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(X + mid + x - s / 2), Math.round(Y + mid + y - s / 2), Math.max(1, Math.round(s)), Math.max(1, Math.round(s))); };
  switch (e.kind) {
    case 'aim': {
      // the other side is aiming here: a red crosshair closes in on the cell
      const r = (1 - Math.min(1, f * 1.4)) * cs * 1.2 + cs * 0.15, L = Math.max(3 * u, cs / 4);
      ctx.fillStyle = Math.floor(f * 8) % 2 ? '#ff4a3a' : '#ffd166';
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const cx = X + mid + sx * r, cy = Y + mid + sy * r;
        ctx.fillRect(Math.round(sx < 0 ? cx : cx - L), Math.round(cy - u / 2), Math.round(L), u);
        ctx.fillRect(Math.round(cx - u / 2), Math.round(sy < 0 ? cy : cy - L), u, Math.round(L));
      }
      ctx.fillStyle = 'rgba(255,74,58,0.18)'; ctx.fillRect(X, Y, cs, cs);
      return;
    }
    case 'float': {
      // a word rising from the cell: HIT!, MISS, SUNK!
      const s = Math.max(1, Math.round(cs / 9)), y = Y - f * cs * 0.9 - 2 * s;
      if (f > 0.85 && Math.floor(f * 30) % 2) return;
      const w = (e.text.length * 6 - 1) * s, x = Math.max(s, Math.min(canvas.width - w - s, X + mid - w / 2));
      // a dark tag behind the word so it reads on any water
      ctx.fillStyle = 'rgba(36,20,12,0.82)'; ctx.fillRect(Math.round(x - 2 * s), Math.round(Math.max(s, y) - 2 * s), Math.round(w + 4 * s), 11 * s);
      pixelText(ctx, e.text, x, Math.max(s, y), { s, col: e.col || '#ffffff' });
      return;
    }
    case 'sink': {
      // a ship going down: bursts along it, then rings of foam
      const k = f * 3;
      for (let q = 0; q < 12; q++) { const a = q * 0.52 + e.x; sq(Math.cos(a) * k * cs * 0.5, Math.sin(a) * k * cs * 0.5 - f * cs * 0.4, (1 - f) * 4 * u + u, q % 3 ? '#ff8a3d' : '#ffe08a'); }
      if (f > 0.4) { const r = (f - 0.4) * cs * 1.6; ctx.fillStyle = `rgba(220,245,255,${1 - f})`; ctx.fillRect(X + mid - r, Y + mid - u / 2, r * 2, u); ctx.fillRect(X + mid - u / 2, Y + mid - r, u, r * 2); }
      return;
    }
    case 'splash': {
      for (let q = 0; q < 6; q++) { const a = -Math.PI / 2 + (q - 2.5) * 0.35; sq(Math.cos(a) * f * cs * 0.6, Math.sin(a) * f * cs * 0.6 + f * f * cs * 0.8, 2 * u, q % 2 ? '#e0f6ff' : p.glow); }
      break;
    }
    case 'hit': case 'sunk': case 'mine': {
      const r = f * cs * (e.kind === 'sunk' ? 1.1 : 0.7);
      for (let k = 0; k < 10; k++) { const a = k * 0.63 + e.x; sq(Math.cos(a) * r, Math.sin(a) * r, (1 - f) * 3 * u + u, k % 2 ? '#ffd23f' : '#ff6a2a'); }
      if (f < 0.35) sq(0, 0, cs * (0.4 + f), '#fff4c0');
      if (e.kind === 'sunk') for (let k = 0; k < 6; k++) sq((k - 2.5) * 2 * u, -f * cs * 0.8 - k * u, 2 * u, 'rgba(60,50,50,0.7)');
      break;
    }
    case 'miss': {
      const r = f * cs * 0.55;
      ctx.strokeStyle = `rgba(255,255,255,${1 - f})`; ctx.lineWidth = u;
      ctx.strokeRect(X + mid - r, Y + mid - r, r * 2, r * 2);
      if (f < 0.5) { sq(0, -f * cs * 0.6, 2 * u, p.glow); sq(-2 * u, -f * cs * 0.4, u, p.glow); sq(2 * u, -f * cs * 0.4, u, p.glow); }
      break;
    }
    case 'dent': case 'deflect': sq(0, 0, (1 - f) * cs * 0.6, e.kind === 'dent' ? '#ffb84f' : '#9fd8ff'); break;
    case 'reveal': ctx.fillStyle = `rgba(255,209,102,${0.5 * (1 - f)})`; ctx.fillRect(X, Y, cs, cs); break;
    case 'heal': sq(0, -f * cs * 0.3, 3 * u, '#5ef2a0'); break;
    case 'pop': for (let k = 0; k < 6; k++) sq(Math.cos(k) * f * cs * 0.5, Math.sin(k) * f * cs * 0.5, 2 * u, 'rgba(220,220,255,0.8)'); break;
    case 'fire': sq(0, 0, f * cs * 0.3 + u, '#ffffff'); break;
    default: break;
  }
  void mix; void isOpen;
}
