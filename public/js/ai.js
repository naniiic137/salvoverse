// The computer captains. They decide from viewFor() only: their own board (what
// they learned by firing) and the enemy fleet list (which ships are still afloat).
// They never see where your ships are. Levels: easy, normal, hard, brutal.

import { K, canFireAt, makeGrid, norm, idx, isOpen, orientations, patternAt } from './rules.js';
import { shipById } from './data/ships.js';
import { worldById } from './data/worlds.js';
import { powerById } from './data/powers.js';

// a scan can be fooled by a cloak, so 'seen empty' only makes a ship there very unlikely, not impossible
const BLOCKED = new Set([K.MISS, K.SUNK, K.DECOY, K.FADED]);
const LIVE = new Set([K.HIT, K.DENT, K.HEALED, K.SEEN_SHIP, K.DEFLECT]);

/** How likely each cell is to hold an enemy ship, from the board and the ships still afloat. */
export function heatMap(view) {
  const g = makeGrid(worldById(view.world)), board = view.me.board;
  const heat = new Float64Array(g.w * g.h);
  const left = view.foe.fleet.filter((s) => !s.sunk).map((s) => shipById(s.id)).filter(Boolean);
  const shapes = new Map();
  for (const s of left) { if (!shapes.has(s.id)) shapes.set(s.id, { n: 0, ors: orientations(s.cells) }); shapes.get(s.id).n++; }
  for (const { n, ors } of shapes.values()) {
    for (const o of ors) {
      for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
        const cells = [];
        let bad = false, hits = 0, seenEmpty = 0;
        for (const [cx, cy] of o.cells) {
          const q = norm(g, x + cx, y + cy);
          if (!q || !isOpen(g, q[0], q[1])) { bad = true; break; }
          const k = board[idx(g, q[0], q[1])];
          if (BLOCKED.has(k)) { bad = true; break; }
          if (k === K.SEEN_EMPTY) seenEmpty++;
          if (LIVE.has(k)) hits++;
          cells.push(q);
        }
        if (bad) continue;
        const wgt = n * (hits ? 1 + hits * hits * 12 : 1) * (seenEmpty ? 0.02 : 1);
        for (const [a, b] of cells) heat[idx(g, a, b)] += wgt;
      }
    }
  }
  // cells that can't be fired at carry no weight
  for (let i = 0; i < heat.length; i++) if (!canFireAt(board[i]) || !isOpen(g, i % g.w, Math.floor(i / g.w))) heat[i] = 0;
  return { heat, g };
}

const fireable = (view, g) => {
  const out = [];
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (isOpen(g, x, y) && canFireAt(view.me.board[idx(g, x, y)])) out.push([x, y]);
  return out;
};
const pick = (list, rng) => list[Math.floor(rng() * list.length)];
/** Cells next to a hit that hasn't been sunk yet. */
function targets(view, g) {
  const b = view.me.board, out = [];
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    if (b[idx(g, x, y)] !== K.HIT) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const q = norm(g, x + dx, y + dy);
      if (q && isOpen(g, q[0], q[1]) && canFireAt(b[idx(g, q[0], q[1])])) out.push(q);
    }
  }
  return out;
}
function best(heat, g, rng) {
  let top = -1, list = [];
  for (let i = 0; i < heat.length; i++) {
    if (heat[i] <= 0) continue;
    if (heat[i] > top + 1e-9) { top = heat[i]; list = [i]; } else if (Math.abs(heat[i] - top) <= 1e-9) list.push(i);
  }
  if (!list.length) return null;
  const i = pick(list, rng);
  return [i % g.w, Math.floor(i / g.w)];
}

/** The next shot (fire only). */
export function chooseShot(view, level, rng) {
  const { heat, g } = heatMap(view);
  const b = view.me.board, open = fireable(view, g);
  if (!open.length) return null;
  const sure = open.filter(([x, y]) => { const k = b[idx(g, x, y)]; return k === K.SEEN_SHIP || k === K.DENT || k === K.HEALED; });
  if (level === 'easy') {
    const t = targets(view, g);
    if (t.length && rng() < 0.55) return pick(t, rng);
    if (sure.length && rng() < 0.5) return pick(sure, rng);
    return pick(open, rng);
  }
  if (sure.length) return pick(sure, rng);
  if (level === 'normal') {
    const t = targets(view, g);
    if (t.length) return pick(t, rng);
    const par = open.filter(([x, y]) => (x + y) % 2 === 0 && heat[idx(g, x, y)] > 0);
    return pick(par.length ? par : open, rng);
  }
  if (level === 'brutal' && !open.some(([x, y]) => LIVE.has(b[idx(g, x, y)])) && !targets(view, g).length) {
    // hunting: favour a checkerboard so small ships can't slip through
    for (const [x, y] of open) if ((x + y) % 2) heat[idx(g, x, y)] *= 0.8;
  }
  return best(heat, g, rng) || pick(open, rng);
}

/** The best place to aim a power, or null. */
function aimPower(view, pw, heat, g) {
  const b = view.me.board;
  let top = null, topScore = 0;
  const m = { world: view.world, w: g.w, h: g.h };
  const rows = (r) => { const out = []; const len = r ? g.w : g.h; for (let i = 0; i < len; i++) out.push(r ? [i, 0] : [0, i]); return out; };
  if (pw.mech === 'torpedo' || pw.mech === 'count') {
    for (const r of [0, 1]) for (const [x, y] of rows(r)) {
      let s = 0;
      const len = r ? g.h : g.w;
      for (let t = 0; t < len; t++) { const cx = r ? x : t, cy = r ? t : y; if (isOpen(g, cx, cy)) s += heat[idx(g, cx, cy)] * (pw.mech === 'torpedo' ? 1 / (1 + t * 0.15) : 1); }
      if (s > topScore) { topScore = s; top = { x, y, r }; }
    }
    return top;
  }
  if (pw.mech === 'chain' || pw.mech === 'warp') {
    for (let i = 0; i < heat.length; i++) if (heat[i] > topScore) { topScore = heat[i]; top = { x: i % g.w, y: Math.floor(i / g.w), r: 0 }; }
    return top;
  }
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) for (const r of pw.rot ? [0, 1] : [0]) {
    if (!isOpen(g, x, y)) continue;
    let s = 0;
    for (const [cx, cy] of patternAt(m, pw.pattern, x, y, r)) {
      const k = b[idx(g, cx, cy)];
      if (pw.mech === 'reveal' ? k === K.UNKNOWN : canFireAt(k)) s += heat[idx(g, cx, cy)];
    }
    if (s > topScore) { topScore = s; top = { x, y, r }; }
  }
  return top;
}

const USE = { easy: 0.3, normal: 0.6, hard: 0.9, brutal: 1 };

/** The computer's next move for its turn: { t: 'power', x, y, r } or { t: 'fire', x, y }. Call again after each move. */
export function aiNext(view, level, rng) {
  if (!view.mine) return null;
  const pw = powerById(view.me.power);
  if (pw && view.me.canPower && rng() < (USE[level] ?? 0.6)) {
    const { heat, g } = heatMap(view);
    const chasing = targets(view, g).length > 0;
    let ok = true;
    if (pw.mech === 'reveal' && chasing && level !== 'easy') ok = false; // finish the ship first
    if (pw.mech === 'veil' && !view.me.ships.some((s) => s.hp.some((h, c) => h < s.max[c])) && view.turnNo < 4 && level !== 'easy') ok = false;
    if (ok) {
      if (['decoy', 'repair', 'veil', 'mines', 'double', 'random'].includes(pw.mech)) return { t: 'power', x: 0, y: 0, r: 0 };
      const aim = aimPower(view, pw, heat, g);
      if (aim) return { t: 'power', ...aim };
    }
  }
  const s = chooseShot(view, level, rng);
  return s ? { t: 'fire', x: s[0], y: s[1] } : null;
}
