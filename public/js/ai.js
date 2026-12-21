// The computer captains. They decide from viewFor() only: their own board (what
// they learned by firing), their own fleet, and the enemy fleet list (which ships
// are still afloat, and where the sunk ones lay). They never see where your ships are.
//
// Levels:
//   easy    random shots, sometimes follows up a hit
//   normal  checkerboard hunting (spaced by the smallest ship left), then chases hits along the line
//   hard    a probability map over every way each ship SHAPE left can still lie (every turn and flip,
//           holes, rocks, wrapping edges, misses, sunk ships, the gap rule, armour, scans, counts);
//           after a hit it weighs only the ways that pass through the open hits; aims its power well.
//           Like a sharp human it picks among the likely cells, not always the very best, and now and
//           then lets its power wait a turn. Spreads its fleet and learns where you shoot (aiPlace).
//   brutal  the same map, always the best cell; a chase works out whole groups of ships together
//           (which ships explain which hits), hunts on the best checkerboard, takes the free second try
//           of currents and gravity wells, never wastes a shot, uses each power the moment it pays
//           (a cloak when its big ship is hit), and hides its fleet away from where you like to shoot
//           first (aiPlace + recordShots)

import { K, canFireAt, makeGrid, norm, idx, isOpen, orientations, autoPlace, placeCells } from './rules.js';
import { shipById } from './data/ships.js';
import { worldById } from './data/worlds.js';
import { powerById, patternCells } from './data/powers.js';

const LEVELS = ['easy', 'normal', 'hard', 'brutal'];
const OPEN = new Set(['.', '<', '>', '^', 'v']);

// cell knowledge, per move
const BLOCK = 0, UNK = 1, SEEN0 = 2, LIVE = 3;
// a scan can be fooled by a cloak (and the boss may hatch a ship there later), so 'seen empty' is only very unlikely
const SEEN_EMPTY_W = 0.03;
// a placement that explains two open hits is worth about as much as all the ways the other ship could lie
const MULTI_HIT_W = 40;
// hard picks its hunting shot among the cells at least this likely compared with the best one
const HARD_SPREAD = 0.5, HARD_CHASE = 0.3;
// brutal's checkerboard lean while hunting (cells off the best checkerboard count this much)
const PARITY = 0.95;

// ---------- geometry (cached per world) ----------
const GEO = new Map();
function geoOf(worldId) {
  // keyed by the layout too: the practice world is rebuilt under one id whenever its hazards change
  const w = worldById(worldId), key = `${worldId}|${w.grid.join('')}|${w.wrap ? 1 : 0}`;
  let G = GEO.get(key);
  if (G) return G;
  G = buildGeo(makeGrid(w));
  GEO.set(key, G);
  return G;
}
function buildGeo(g) {
  const N = g.w * g.h, open = new Uint8Array(N), near = [], near4 = [], drift = new Int32Array(N).fill(-1);
  for (let i = 0; i < N; i++) open[i] = OPEN.has(g.ch[i]) ? 1 : 0;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const out = new Set();
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const q = norm(g, x + dx, y + dy);
      if (q) out.add(idx(g, q[0], q[1]));
    }
    out.delete(idx(g, x, y));
    near.push(Int32Array.from(out));
    near4.push(Int32Array.from(new Set([[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => norm(g, x + dx, y + dy)).filter(Boolean).map((q) => idx(g, q[0], q[1])))));
  }
  // where a missed normal shot lands again (rules.bend): currents push it on, wells pull it in
  const wells = [];
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.ch[idx(g, x, y)] === 'O') wells.push([x, y]);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const i = idx(g, x, y);
    if (!open[i]) continue;
    const step = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], v: [0, 1] }[g.ch[i]];
    if (step) { const q = norm(g, x + step[0], y + step[1]); if (q && isOpen(g, q[0], q[1])) drift[i] = idx(g, q[0], q[1]); continue; }
    for (const [wx, wy] of wells) {
      if (Math.max(Math.abs(wx - x), Math.abs(wy - y)) !== 2) continue;
      const q = norm(g, x + Math.sign(wx - x), y + Math.sign(wy - y));
      if (q && isOpen(g, q[0], q[1])) { drift[i] = idx(g, q[0], q[1]); break; }
    }
  }
  return { g, N, open, near, near4, drift, shapes: new Map() };
}

/** Every way a ship can lie on this grid: flat cell lists, the cells' armour, and which placements cover each cell. */
function shapeOf(G, id) {
  let S = G.shapes.get(id);
  if (S !== undefined) return S;
  const ship = shipById(id);
  if (!ship) { G.shapes.set(id, null); return null; }
  const { g, N, open } = G, size = ship.cells.length, armour = new Uint8Array(size);
  for (const c of ship.armor || []) if (c >= 0 && c < size) armour[c] = 1;
  const flat = [], seen = new Set();
  let span = Infinity;
  for (const o of orientations(ship.cells)) {
    const sums = o.cells.map(([a, b]) => a + b);
    span = Math.min(span, Math.max(...sums) - Math.min(...sums) + 1);
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      const cells = [];
      let ok = true;
      for (const [cx, cy] of o.cells) {
        const q = norm(g, x + cx, y + cy);
        if (!q) { ok = false; break; }
        const i = idx(g, q[0], q[1]);
        if (!open[i] || cells.includes(i)) { ok = false; break; }
        cells.push(i);
      }
      if (!ok) continue;
      const key = [...cells].sort((a, b) => a - b).join(',') + '|' + cells.map((c, n) => (armour[n] ? c : '')).join('');
      if (seen.has(key)) continue;
      seen.add(key);
      flat.push(...cells);
    }
  }
  const P = flat.length / size, cells = Int32Array.from(flat);
  const coverL = Array.from({ length: N }, () => []);
  for (let p = 0; p < P; p++) for (let c = 0; c < size; c++) coverL[cells[p * size + c]].push(p);
  S = { id, size, P, cells, armour, cover: coverL.map((l) => Int32Array.from(l)), span: Number.isFinite(span) ? span : 1, halo: null };
  G.shapes.set(id, S);
  return S;
}
/** The cells round each placement (for the gap rule), made the first time they are needed. */
function haloOf(G, S) {
  if (S.halo) return S.halo;
  S.halo = [];
  for (let p = 0; p < S.P; p++) {
    const own = new Set(), out = new Set();
    for (let c = 0; c < S.size; c++) own.add(S.cells[p * S.size + c]);
    for (const i of own) for (const j of G.near[i]) if (!own.has(j)) out.add(j);
    S.halo.push(Int32Array.from(out));
  }
  return S.halo;
}

// ---------- reading the view ----------
const isSure = (k) => k === K.DENT || k === K.HEALED || k === K.SEEN_SHIP;

/** What the view says about each enemy cell, and which ships are left. Reads nothing but the view. */
function readView(view) {
  const G = geoOf(view.world), { g, N, open } = G, b = view.me.board;
  const st = new Uint8Array(N), dent = new Uint8Array(N), fire = new Uint8Array(N);
  const live = [];
  for (let i = 0; i < N; i++) {
    if (!open[i]) continue;
    const k = b[i];
    fire[i] = canFireAt(k) ? 1 : 0;
    if (k === K.UNKNOWN) st[i] = UNK;
    else if (k === K.SEEN_EMPTY) st[i] = SEEN0;
    else if (k === K.HIT || k === K.DENT || k === K.HEALED || k === K.SEEN_SHIP || k === K.DEFLECT) { st[i] = LIVE; live.push(i); if (k === K.DENT) dent[i] = 1; }
    else st[i] = BLOCK; // miss, faded miss, sunk, popped decoy
  }
  const bossFoe = !!view.boss && view.boss.seat !== view.seat;
  // the gap rule: nothing else can sit next to a sunk ship (boss hatchlings ignore it, so not in boss fights)
  if (view.rules && view.rules.touch === false && !bossFoe) {
    for (let i = 0; i < N; i++) if (open[i] && b[i] === K.SUNK) for (const j of G.near[i]) if (st[j] === UNK || st[j] === SEEN0) st[j] = BLOCK;
  }
  // counts: a row that held no ship cells is (almost surely) water
  const notes = Array.isArray(view.me.notes) ? view.me.notes : [];
  for (const n of notes) if (n && n.n === 0) for (const i of lineCells(g, n)) if (st[i] === UNK) st[i] = SEEN0;
  // ships still afloat, grouped by kind
  const kinds = new Map();
  view.foe.fleet.forEach((s, k) => {
    if (s.sunk) return;
    const S = shapeOf(G, s.id);
    if (!S) return;
    if (!kinds.has(s.id)) kinds.set(s.id, { S, n: 0, flag: false });
    const t = kinds.get(s.id);
    t.n++;
    if (bossFoe && k === 0) t.flag = true;
  });
  return { G, g, N, open, st, dent, fire, live, kinds: [...kinds.values()], bossFoe, notes, board: b, touch: !(view.rules && view.rules.touch === false), hazards: !(view.rules && view.rules.hazards === false) };
}
function lineCells(g, note) {
  const out = [];
  if (note.axis === 'col') { if (note.i >= 0 && note.i < g.w) for (let y = 0; y < g.h; y++) out.push(idx(g, note.i, y)); } else if (note.i >= 0 && note.i < g.h) for (let x = 0; x < g.w; x++) out.push(idx(g, x, note.i));
  return out;
}

// ---------- the probability map ----------
/**
 * For each kind of ship left: every placement that fits what is known. hunt[c]: expected ship cells at c from
 * placements that cover no open hit (where the other ships may be); tgt[c]: weight of placements through open hits.
 */
function density(R) {
  const { N, st, dent, kinds, bossFoe } = R;
  const hunt = new Float64Array(N), tgt = new Float64Array(N), tmp = new Float64Array(N);
  let tgtSum = 0;
  for (const T of kinds) {
    const { S } = T, size = S.size;
    const valid = new Uint8Array(S.P), hits = new Uint8Array(S.P);
    let W = 0, free = 0;
    tmp.fill(0);
    const relax = bossFoe && !T.flag; // tier-4 escorts carry armour on their first cell
    for (let p = 0; p < S.P; p++) {
      let k = 0, se = 0, bad = false;
      const o = p * size;
      for (let c = 0; c < size; c++) {
        const i = S.cells[o + c], s = st[i];
        if (s === BLOCK || (dent[i] && !S.armour[c] && !(relax && c === 0))) { bad = true; break; }
        if (s === LIVE) k++; else if (s === SEEN0) se++;
      }
      if (bad) continue;
      const w = se ? SEEN_EMPTY_W ** se : 1;
      valid[p] = se ? 2 : 1; hits[p] = k;
      if (k === 0) {
        free++; W += w;
        for (let c = 0; c < size; c++) tmp[S.cells[o + c]] += w;
      } else {
        const tw = w * T.n * MULTI_HIT_W ** (k - 1) * (T.flag ? 2 : 1);
        tgtSum += tw;
        for (let c = 0; c < size; c++) tgt[S.cells[o + c]] += tw;
      }
    }
    T.valid = valid; T.hits = hits; T.free = free;
    if (W > 0) { const f = (T.n * (T.flag ? 2 : 1)) / W; for (let i = 0; i < N; i++) if (tmp[i]) hunt[i] += tmp[i] * f; }
  }
  // counts that found ship cells: scale the row to the cells still to find
  for (const n of R.notes) {
    if (!n || !(n.n > 0)) continue;
    const cells = lineCells(R.g, n);
    let known = 0, pred = 0;
    for (const i of cells) { const k = R.board[i]; if (k === K.HIT || isSure(k)) known++; else if (st[i] === UNK || st[i] === SEEN0) pred += hunt[i]; }
    const left = n.n - known;
    if (left > 0 && pred > 0) { const f = Math.max(0.3, Math.min(3, left / pred)); for (const i of cells) if (st[i] === UNK || st[i] === SEEN0) hunt[i] *= f; }
  }
  return { hunt, tgt, tgtSum };
}

const shuffle = (a, rng) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/**
 * Brutal's chase: draws many whole explanations of the open hits (which ship lies where through them, no
 * overlaps, the gap rule kept), each weighed by how likely it really is, and counts how often each cell is a ship.
 * → per-cell probability, or null when no explanation was found.
 */
function sampleChase(R, rng, samples = 240) {
  const { G, N, st, live, kinds } = R;
  if (!live.length) return null;
  const occ = new Int16Array(N), heat = new Float64Array(N), used = new Int16Array(kinds.length);
  const placed = [];
  let total = 0;
  const order = live.slice();
  for (let s = 0; s < samples; s++) {
    shuffle(order, rng);
    used.fill(0); placed.length = 0;
    let w = 1, fail = false;
    for (const c of order) {
      if (occ[c]) continue;
      const cand = [];
      let sum = 0;
      for (let t = 0; t < kinds.length; t++) {
        const T = kinds[t], left = T.n - used[t];
        if (left <= 0) continue;
        const S = T.S, size = S.size, halo = R.touch ? null : haloOf(G, S);
        for (const p of S.cover[c]) {
          if (T.valid[p] !== 1) continue;
          const o = p * size;
          let ok = true;
          for (let q = 0; q < size; q++) if (occ[S.cells[o + q]]) { ok = false; break; }
          if (ok && halo) for (const j of halo[p]) if (occ[j]) { ok = false; break; }
          if (!ok) continue;
          cand.push(t, p, left); sum += left;
        }
      }
      if (!sum) { fail = true; break; }
      let r = rng() * sum, at = 0;
      for (; at < cand.length - 3; at += 3) { r -= cand[at + 2]; if (r < 0) break; }
      const t = cand[at], p = cand[at + 1], T = kinds[t];
      w *= sum / Math.max(1, T.free);
      used[t]++;
      placed.push(t, p);
      for (let q = 0; q < T.S.size; q++) occ[T.S.cells[p * T.S.size + q]] = 1;
    }
    for (let a = 0; a < placed.length; a += 2) { const S = kinds[placed[a]].S; for (let q = 0; q < S.size; q++) { const i = S.cells[placed[a + 1] * S.size + q]; if (!fail && (st[i] === UNK || st[i] === SEEN0)) heat[i] += w; occ[i] = 0; } }
    if (!fail) total += w;
  }
  if (!(total > 0)) return null;
  for (let i = 0; i < N; i++) heat[i] /= total;
  return heat;
}

/**
 * Everything a move is decided from. prob[c]: the chance cell c is an unhit ship cell (1 for cells known to be
 * one). target: the chase map when there are open hits (null otherwise).
 */
function think(view, level, rng) {
  const R = readView(view), D = density(R), { N, st, fire } = R;
  let target = null;
  if (R.live.length) {
    if (level === 'brutal') target = sampleChase(R, rng);
    if (!target && D.tgtSum > 0) { target = new Float64Array(N); for (let i = 0; i < N; i++) target[i] = D.tgt[i] / D.tgtSum; }
  }
  const prob = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    if (!fire[i]) continue;
    const k = R.board[i];
    if (isSure(k)) prob[i] = 1;
    else if (k === K.DEFLECT) prob[i] = 0.3; // a cloaked ship: shots bounce until the cloak wears off
    else if (st[i] === UNK || st[i] === SEEN0) prob[i] = Math.min(1, Math.max(D.hunt[i], target ? target[i] : 0));
  }
  return { ...R, ...D, target, prob };
}

// ---------- shots ----------
const pick = (list, rng) => list[Math.floor(rng() * list.length)];
const xy = (g, i) => [i % g.w, Math.floor(i / g.w)];
function argmax(score, M, rng, ok = () => true) {
  let top = 0, list = [];
  for (let i = 0; i < score.length; i++) {
    if (!M.fire[i] || !(score[i] > 0) || !ok(i)) continue;
    if (score[i] > top * (1 + 1e-9) + 1e-12) { top = score[i]; list = [i]; } else if (score[i] >= top * (1 - 1e-9) - 1e-12) list.push(i);
  }
  return list.length ? pick(list, rng) : -1;
}
/** A random cell among those scoring at least frac of the best. */
function softPick(score, M, rng, ok, frac) {
  let top = 0;
  for (let i = 0; i < score.length; i++) if (M.fire[i] && ok(i) && score[i] > top) top = score[i];
  if (!(top > 0)) return -1;
  const list = [];
  for (let i = 0; i < score.length; i++) if (M.fire[i] && ok(i) && score[i] >= top * frac) list.push(i);
  return pick(list, rng);
}
/** Cells next to a hit that hasn't been sunk yet. */
function nextTo(M) {
  const { g, board } = M, out = [];
  for (let i = 0; i < M.N; i++) {
    if (board[i] !== K.HIT) continue;
    const [x, y] = xy(g, i);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const q = norm(g, x + dx, y + dy);
      if (q && M.fire[idx(g, q[0], q[1])] && M.open[idx(g, q[0], q[1])] !== 0) out.push(idx(g, q[0], q[1]));
    }
  }
  return out;
}
/** Normal's chase: two hits in a row → carry on along that line; else the four cells round a hit. */
function lineChase(M) {
  const { g, board } = M, out = [];
  const isHit = (i) => board[i] === K.HIT || board[i] === K.DENT;
  for (let i = 0; i < M.N; i++) {
    if (!isHit(i)) continue;
    const [x, y] = xy(g, i);
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const a = norm(g, x + dx, y + dy), bq = norm(g, x - dx, y - dy);
      if (!(a && isHit(idx(g, a[0], a[1]))) && !(bq && isHit(idx(g, bq[0], bq[1])))) continue;
      for (const s of [1, -1]) {
        let cx = x, cy = y;
        for (let n = 0; n < Math.max(g.w, g.h); n++) {
          const q = norm(g, cx + dx * s, cy + dy * s);
          if (!q) break;
          const j = idx(g, q[0], q[1]);
          if (isHit(j)) { cx = q[0]; cy = q[1]; continue; }
          if (M.fire[j] && M.st[j] !== BLOCK) out.push(j);
          break;
        }
      }
    }
  }
  return out;
}
/** The checkerboard spacing: the shortest diagonal run of any ship left (no ship fits between the lines). */
const spacing = (M) => Math.max(1, Math.min(...M.kinds.map((T) => T.S.span)));

function shotFrom(M, level, rng) {
  const { g, fire, st, prob, board } = M;
  let open = 0;
  for (let i = 0; i < M.N; i++) if (fire[i]) open++;
  if (!open) return -1;
  const any = () => { const l = []; for (let i = 0; i < M.N; i++) if (fire[i]) l.push(i); return pick(l, rng); };
  const sure = [];
  for (let i = 0; i < M.N; i++) if (fire[i] && isSure(board[i])) sure.push(i);
  if (level === 'easy') {
    const t = nextTo(M);
    if (t.length && rng() < 0.55) return pick(t, rng);
    if (sure.length && rng() < 0.5) return pick(sure, rng);
    return any();
  }
  if (sure.length) return level === 'normal' ? pick(sure, rng) : argmax(prob, M, rng, (i) => isSure(board[i]));
  const possible = (i) => st[i] !== BLOCK && prob[i] > 0;
  if (level === 'normal') {
    const line = lineChase(M).filter(possible);
    if (line.length) return pick(line, rng);
    const t = nextTo(M).filter(possible);
    if (t.length) return pick(t, rng);
    const p = spacing(M), par = [];
    for (let i = 0; i < M.N; i++) if (fire[i] && possible(i)) { const [x, y] = xy(g, i); if ((x + y) % p === 0) par.push(i); }
    if (par.length) return pick(par, rng);
    const l = []; for (let i = 0; i < M.N; i++) if (fire[i] && possible(i)) l.push(i);
    return l.length ? pick(l, rng) : any();
  }
  // hard and brutal: chase on the chase map
  if (M.target) {
    const sc = M.target.map((v, j) => v + prob[j] * 1e-6), ok = (j) => st[j] === UNK || st[j] === SEEN0;
    const i = level === 'hard' ? softPick(sc, M, rng, ok, HARD_CHASE) : argmax(sc, M, rng, ok);
    if (i >= 0) return i;
  }
  let score = prob;
  if (level === 'brutal') {
    score = new Float64Array(M.N);
    // a miss on a current or near a well lands again one cell on: a free second try
    const hz = M.hazards;
    for (let i = 0; i < M.N; i++) {
      if (!fire[i] || st[i] === LIVE) continue;
      const d = hz ? M.G.drift[i] : -1;
      score[i] = prob[i] + (d >= 0 && fire[d] ? (1 - prob[i]) * prob[d] : 0);
    }
    // hunting: lean towards the best checkerboard so small ships can't slip through
    const p = spacing(M);
    if (p > 1 && !M.live.length) {
      const by = new Float64Array(p);
      for (let i = 0; i < M.N; i++) if (fire[i]) { const [x, y] = xy(g, i); by[(x + y) % p] += prob[i]; }
      let best = 0; for (let r = 1; r < p; r++) if (by[r] > by[best]) best = r;
      for (let i = 0; i < M.N; i++) { const [x, y] = xy(g, i); if ((x + y) % p !== best) score[i] *= PARITY; }
    }
  }
  // hard hunts like a sharp human: one of the likeliest cells, not always the very best one
  const i = level === 'hard' ? softPick(score, M, rng, (j) => st[j] !== LIVE, HARD_SPREAD) : argmax(score, M, rng, (j) => st[j] !== LIVE);
  if (i >= 0) return i;
  // nothing looks possible (a cloak or a moved boss ship fooled the map): any cell we may still fire at
  const d = argmax(prob, M, rng);
  return d >= 0 ? d : any();
}

/** How likely each cell is to hold an enemy ship (open hits first: the chase map), from what is known. */
export function heatMap(view) {
  const M = think(view, 'hard', Math.random);
  const heat = new Float64Array(M.N);
  for (let i = 0; i < M.N; i++) if (M.fire[i]) heat[i] = M.target && M.st[i] !== LIVE ? M.target[i] + M.prob[i] * 1e-6 : M.prob[i];
  return { heat, g: M.g };
}

/** The next shot (fire only) as [x, y], or null. */
export function chooseShot(view, level, rng) {
  const M = think(view, LEVELS.includes(level) ? level : 'normal', rng);
  const i = shotFrom(M, LEVELS.includes(level) ? level : 'normal', rng);
  return i >= 0 ? xy(M.g, i) : null;
}

// ---------- powers ----------
const SELF = ['decoy', 'repair', 'veil', 'mines', 'double', 'random'];

/** The simple aim easy and normal use: the spot whose cells carry the most heat. */
function aimSimple(view, pw, heat, M) {
  const { g } = M, b = view.me.board;
  let top = null, topScore = 0;
  if (pw.mech === 'torpedo' || pw.mech === 'count') {
    for (const r of [0, 1]) for (let line = 0; line < (r ? g.w : g.h); line++) {
      let s = 0;
      const len = r ? g.h : g.w;
      for (let t = 0; t < len; t++) { const cx = r ? line : t, cy = r ? t : line; if (isOpen(g, cx, cy)) s += heat[idx(g, cx, cy)] * (pw.mech === 'torpedo' ? 1 / (1 + t * 0.15) : 1); }
      if (s > topScore) { topScore = s; top = r ? { x: line, y: 0, r } : { x: 0, y: line, r }; }
    }
    return top;
  }
  if (pw.mech === 'chain' || pw.mech === 'warp') {
    for (let i = 0; i < heat.length; i++) if (M.fire[i] && heat[i] > topScore) { topScore = heat[i]; top = { x: i % g.w, y: Math.floor(i / g.w), r: 0 }; }
    return top;
  }
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) for (const r of pw.rot ? [0, 1] : [0]) {
    if (!isOpen(g, x, y)) continue;
    let s = 0;
    for (const i of patternIdx(M, pw.pattern, x, y, r)) {
      const k = b[i];
      if (pw.mech === 'reveal' ? k === K.UNKNOWN : canFireAt(k)) s += heat[i];
    }
    if (s > topScore) { topScore = s; top = { x, y, r }; }
  }
  return top;
}
/** rules.patternAt, worked out from the grid alone (open cells, wrapped, no repeats), as cell indexes. */
function patternIdx(M, pattern, x, y, r) {
  const { g } = M;
  let offs;
  if (pattern === 'row' || pattern === 'rowalt') {
    offs = [];
    const len = r ? g.h : g.w;
    for (let t = 0; t < len; t++) {
      if (pattern === 'rowalt' && (t % 2) !== ((r ? y : x) % 2)) continue;
      offs.push(r ? [0, t - y] : [t - x, 0]);
    }
  } else offs = patternCells(pattern, r, g.w, g.h);
  const out = [];
  for (const [dx, dy] of offs) {
    const q = norm(g, x + dx, y + dy);
    if (!q || !isOpen(g, q[0], q[1])) continue;
    const i = idx(g, q[0], q[1]);
    if (!out.includes(i)) out.push(i);
  }
  return out;
}

/** Is my fleet under pressure? → { hurt: a ship of mine is damaged and afloat, lost: share of my ships sunk, big: the ship a cloak would hide is hit }. */
function pressure(view) {
  const ships = view.me.ships || [];
  const afloat = ships.filter((s) => !s.sunk);
  const hurt = afloat.some((s) => s.hp.some((h, c) => h < s.max[c]));
  const lost = ships.length ? (ships.length - afloat.length) / ships.length : 0;
  let big = null;
  for (const s of afloat) {
    const dmg = s.hp.filter((h, c) => h < s.max[c]).length;
    if (!big || s.cells.length > big.s.cells.length || (s.cells.length === big.s.cells.length && dmg < big.dmg)) big = { s, dmg };
  }
  return { hurt, lost, big: !!big && big.dmg > 0 };
}

/** Hard and brutal: when and where to use the power. → an action, or null to save it. */
function smartPower(view, level, pw, M) {
  const { g, prob, fire, board, st } = M, brutal = level === 'brutal';
  const chasing = M.live.some((i) => board[i] !== K.DEFLECT);
  const at = (i, r = 0) => ({ t: 'power', x: i % g.w, y: Math.floor(i / g.w), r });
  switch (pw.mech) {
    // powers that cost no shot and help at once: now is the right time (a full bar stops charging)
    case 'double': case 'random': case 'mines': case 'decoy': case 'repair':
      return { t: 'power', x: 0, y: 0, r: 0 };
    case 'veil': {
      const p = pressure(view);
      if (p.big || p.lost >= 0.5 || (!brutal && view.turnNo >= 12)) return { t: 'power', x: 0, y: 0, r: 0 };
      return null;
    }
    case 'reveal': case 'fire': {
      let best = null, top = 0;
      for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) for (const r of pw.rot ? [0, 1] : [0]) {
        if (!isOpen(g, x, y)) continue;
        let s = 0;
        for (const i of patternIdx(M, pw.pattern, x, y, r)) {
          if (pw.mech === 'reveal') { if (board[i] === K.UNKNOWN) s += prob[i] * (1 - prob[i] * 0.5); } else if (fire[i]) s += prob[i];
        }
        if (s > top + 1e-9) { top = s; best = { t: 'power', x, y, r }; }
      }
      if (!best) return null;
      // a power costs no shot and a full bar stops charging, so it is used at once on the best spot;
      // only a scan waits while a chase is on and the scan would find little
      if (brutal && pw.mech === 'reveal' && chasing && top < 0.5) return null;
      return best;
    }
    case 'torpedo': {
      let best = null, top = 0;
      for (const r of [0, 1]) for (let line = 0; line < (r ? g.w : g.h); line++) {
        let miss = 1, hit = 0, info = 0;
        for (let t = 0; t < (r ? g.h : g.w); t++) {
          const x = r ? line : t, y = r ? t : line, ch = g.ch[idx(g, x, y)];
          if (ch === '#' || ch === 'O') break;
          if (!OPEN.has(ch)) continue;
          const i = idx(g, x, y), k = board[i];
          let p = 0;
          if (isSure(k)) p = 1; else if (k === K.DEFLECT) { hit += miss * 0.2; miss = 0; break; } else if (k === K.UNKNOWN || k === K.SEEN_EMPTY) p = prob[i];
          hit += miss * p;
          if (k === K.UNKNOWN) info += miss * (1 - p);
          miss *= 1 - p;
          if (miss < 1e-6) break;
        }
        const s = hit + 0.02 * info;
        if (s > top + 1e-9) { top = s; best = r ? { t: 'power', x: line, y: 0, r } : { t: 'power', x: 0, y: line, r }; }
      }
      return best;
    }
    case 'count': {
      if (brutal && chasing) return null; // finish the ship first
      let best = null, top = 0;
      const noted = new Set(M.notes.map((n) => `${n.axis}${n.i}`));
      for (const r of [0, 1]) for (let line = 0; line < (r ? g.w : g.h); line++) {
        if (noted.has(`${r ? 'col' : 'row'}${line}`)) continue;
        let s = 0;
        for (const i of lineCells(g, { axis: r ? 'col' : 'row', i: line })) if (st[i] === UNK) s += prob[i] * (1 - prob[i]);
        if (s > top + 1e-9) { top = s; best = r ? { t: 'power', x: line, y: 0, r } : { t: 'power', x: 0, y: line, r }; }
      }
      return best;
    }
    case 'chain': case 'warp': {
      let bi = -1, top = 0;
      for (let i = 0; i < M.N; i++) {
        if (!fire[i]) continue;
        const k = board[i];
        let s = prob[i];
        if (pw.mech === 'warp') {
          // through a cloak, and an armoured cell in one go
          if (k === K.DEFLECT) s = 1.3; else if (k === K.DENT) s = 1.2;
        } else if (k === K.DEFLECT) s = 0; // a chain bounces off a cloak
        else if (s > 0) { let nb = 0; for (const j of M.G.near4[i]) nb += fire[j] ? prob[j] : 0; s *= 1 + 0.3 * nb; }
        if (s > top + 1e-9) { top = s; bi = i; }
      }
      if (bi < 0) return null;
      return at(bi);
    }
    default: return null;
  }
}

const USE = { easy: 0.3, normal: 0.6, hard: 0.8 };

/** The computer's next move for its turn: { t: 'power', x, y, r } or { t: 'fire', x, y }. Call again after each move. */
export function aiNext(view, level, rng) {
  if (!view || !view.mine) return null;
  const lv = LEVELS.includes(level) ? level : 'normal';
  const M = think(view, lv, rng);
  const pw = powerById(view.me.power);
  if (pw && view.me.canPower) {
    if (lv === 'easy' || lv === 'normal') {
      if (rng() < USE[lv]) {
        let ok = true;
        if (pw.mech === 'reveal' && lv !== 'easy' && nextTo(M).length) ok = false; // finish the ship first
        if (pw.mech === 'veil' && lv !== 'easy' && !pressure(view).hurt && view.turnNo < 4) ok = false;
        if (ok) {
          if (SELF.includes(pw.mech)) return { t: 'power', x: 0, y: 0, r: 0 };
          const aim = aimSimple(view, pw, M.prob, M);
          if (aim) return { t: 'power', ...aim };
        }
      }
    } else if (lv === 'brutal' || rng() < USE.hard) {
      // hard now and then lets a turn go by without its power; brutal never does
      const a = smartPower(view, lv, pw, M);
      if (a) return a;
    }
  }
  const i = shotFrom(M, lv, rng);
  return i >= 0 ? { t: 'fire', x: i % M.g.w, y: Math.floor(i / M.g.w) } : null;
}

// ---------- placing the computer's own fleet ----------
/**
 * Remembers where a player shoots (call once per finished game with that player's normal shots in order, as
 * [x, y]). history: a plain object the caller keeps for the session (JSON-safe; it may be saved). Early shots
 * count most; older games fade. → history.
 */
export function recordShots(history, cells) {
  if (!history || typeof history !== 'object' || !Array.isArray(cells)) return history;
  if (!history.heat || typeof history.heat !== 'object') history.heat = {};
  const heat = history.heat;
  for (const k of Object.keys(heat)) { heat[k] *= 0.8; if (!(heat[k] > 0.01)) delete heat[k]; }
  const seen = new Set();
  cells.forEach((c, n) => {
    if (!Array.isArray(c) || !Number.isInteger(c[0]) || !Number.isInteger(c[1])) return;
    const key = `${c[0]},${c[1]}`;
    if (seen.has(key)) return;
    seen.add(key);
    heat[key] = (heat[key] || 0) + Math.exp(-n / 20);
  });
  history.games = (Number(history.games) || 0) + 1;
  return history;
}

/**
 * The computer's fleet placement. grid: makeGrid(world); fleet: ship ids; level: easy|normal|hard|brutal;
 * rng: a random function; touch: may ships touch; history: from recordShots (or null).
 * Easy and normal place at random. Hard and brutal spread the ships out (no clumps a chase can roll
 * through), keep off the cells you like to shoot first, and brutal also leans away from the middle,
 * where a probability hunter looks first. → places (as rules.autoPlace), or null when the fleet can't fit.
 */
export function aiPlace(grid, fleet, level, rng, { touch = true, history = null } = {}) {
  if (level !== 'hard' && level !== 'brutal') return autoPlace(grid, fleet, rng, { touch });
  const G = buildGeo(grid), N = G.N, brutal = level === 'brutal';
  // where they like to shoot (0..1)
  const hot = new Float64Array(N);
  const games = Number(history?.games) || 0;
  if (history && history.heat && typeof history.heat === 'object') {
    let top = 0;
    for (const [key, v] of Object.entries(history.heat)) {
      const [x, y] = key.split(',').map(Number);
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= grid.w || y >= grid.h || !(v > 0)) continue;
      hot[idx(grid, x, y)] = v; top = Math.max(top, v);
    }
    if (top > 0) for (let i = 0; i < N; i++) hot[i] /= top;
  }
  // where a hunter's map is densest at the start
  const prior = new Float64Array(N);
  let pTop = 0;
  for (const id of new Set(fleet)) {
    const S = shapeOf(G, id);
    if (!S) continue;
    for (let i = 0; i < S.cells.length; i++) prior[S.cells[i]] += 1 / S.P;
  }
  for (let i = 0; i < N; i++) pTop = Math.max(pTop, prior[i]);
  if (pTop > 0) for (let i = 0; i < N; i++) prior[i] /= pTop;
  const learn = Math.min(1, games / 3); // trust the history more after a few games
  const tries = brutal ? 48 : 24;
  const scored = [];
  for (let t = 0; t < tries; t++) {
    const places = autoPlace(grid, fleet, rng, { touch, tries: 60 });
    if (!places) continue;
    const cells = places.map((p, k) => (placeCells(grid, fleet[k], p) || []).map(([x, y]) => idx(grid, x, y)));
    const owner = new Map();
    cells.forEach((c, k) => c.forEach((i) => owner.set(i, k)));
    let score = 0, n = 0;
    for (const c of cells) for (const i of c) { score += 2.5 * learn * hot[i] + (brutal ? 0.6 : 0.3) * prior[i]; n++; }
    score /= Math.max(1, n);
    // ships side by side: a chase on one finds the other
    let touching = 0;
    cells.forEach((c, k) => { const near = new Set(); for (const i of c) for (const j of G.near[i]) { const o = owner.get(j); if (o !== undefined && o !== k) near.add(o); } touching += near.size; });
    score += 0.08 * touching;
    scored.push({ score: score + rng() * 0.02, places });
  }
  if (!scored.length) return autoPlace(grid, fleet, rng, { touch });
  scored.sort((a, b) => a.score - b.score);
  return scored[Math.floor(rng() * Math.min(brutal ? 2 : 3, scored.length))].places;
}
