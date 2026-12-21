// The rules of Salvoverse as plain logic: no screen, no network. The page, the
// computer captains and the online room server all run these same functions.
// A match is a plain object (JSON-safe), so the room server can keep it in storage.
//
// What each player knows of the other's waters is their `board` (see K below).
// Nothing outside this file reads the other side's ships: the page and the AI
// only ever see viewFor(match, seat), which leaves hidden things out.

import { shipById } from './data/ships.js';
import { worldById, factionFleet, WORLD_BY_ID, GRID_SIZES } from './data/worlds.js';
import { captainById } from './data/captains.js';
import { powerById, patternCells, POWERS } from './data/powers.js';

/** What a cell of your board (your knowledge of the enemy's waters) can be. */
export const K = Object.freeze({ UNKNOWN: 0, MISS: 1, HIT: 2, SUNK: 3, SEEN_EMPTY: 4, SEEN_SHIP: 5, DEFLECT: 6, DECOY: 7, DENT: 8, HEALED: 9, FADED: 10 });
/** Cells you may still fire at. */
export const canFireAt = (k) => k === K.UNKNOWN || k === K.SEEN_EMPTY || k === K.SEEN_SHIP || k === K.DEFLECT || k === K.DENT || k === K.HEALED;

export const DEFAULT_RULES = Object.freeze({ shots: 1, extra: false, powers: true, charge: 'normal', touch: true, hazards: true, first: 0, phases: true, timer: 0,
  size: 'world', scene: 'world', ships: 'all', maxSize: 0, odd: true, currents: true, wells: true, fog: true, pow0: 'own', pow1: 'own' });
/** Online turn timer choices (seconds for each shot; 0 = no timer). */
export const TIMER_CHOICES = [0, 30, 60, 90];
const SHOT_CHOICES = [1, 2, 3, 'fleet'];
/** Full control over a match: grid size, how many ships and how big, and each side's power. */
export const SIZE_CHOICES = ['world', ...GRID_SIZES];
export const SHIP_COUNTS = ['all', 2, 3, 4, 5, 6, 8];
export const MAX_SIZES = [0, 2, 3, 4, 5, 6];
/** The captain powers a side may be given (bosses' own are not on the list). */
export const PICKABLE_POWERS = Object.values(POWERS).filter((p) => !p.boss).map((p) => p.id);
const okPow = (v) => v === 'own' || v === 'random' || PICKABLE_POWERS.includes(v);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);

/** Rule settings, cleaned: anything unknown falls back to the default. */
export function cleanRules(r = {}) {
  const d = DEFAULT_RULES;
  return {
    shots: SHOT_CHOICES.includes(r.shots) ? r.shots : d.shots,
    extra: typeof r.extra === 'boolean' ? r.extra : d.extra,
    powers: typeof r.powers === 'boolean' ? r.powers : d.powers,
    charge: ['slow', 'normal', 'fast'].includes(r.charge) ? r.charge : d.charge,
    touch: typeof r.touch === 'boolean' ? r.touch : d.touch,
    hazards: typeof r.hazards === 'boolean' ? r.hazards : d.hazards,
    first: r.first === 1 || r.first === 'random' ? r.first : 0,
    phases: typeof r.phases === 'boolean' ? r.phases : d.phases,
    timer: TIMER_CHOICES.includes(r.timer) ? r.timer : d.timer,
    size: SIZE_CHOICES.includes(r.size) ? r.size : d.size,
    scene: r.scene === 'world' || (typeof r.scene === 'string' && !!WORLD_BY_ID[r.scene] && !WORLD_BY_ID[r.scene].base) ? r.scene : d.scene,
    ships: SHIP_COUNTS.includes(r.ships) ? r.ships : d.ships,
    maxSize: MAX_SIZES.includes(r.maxSize) ? r.maxSize : d.maxSize,
    odd: bool(r.odd, d.odd), currents: bool(r.currents, d.currents), wells: bool(r.wells, d.wells), fog: bool(r.fog, d.fog),
    pow0: okPow(r.pow0) ? r.pow0 : d.pow0, pow1: okPow(r.pow1) ? r.pow1 : d.pow1,
  };
}

/** A straight line of cells (no L, T, ring or creature shape)? */
const straight = (ship) => ship.cells.every(([x]) => x === ship.cells[0][0]) || ship.cells.every(([, y]) => y === ship.cells[0][1]);
/** The most cells a fleet may cover: 35% of the open water (the room server checks the same). */
export const fleetRoom = (g) => Math.floor(openCount(g) * 0.35);
/**
 * A fleet cut to the match's rules: no odd shapes (rules.odd off), no ship bigger than rules.maxSize,
 * at most rules.ships ships; then the biggest go until it fits grid g (fleetRoom) and can be laid out.
 * Never empty while one ship of the list fits: the smallest straight ship stays as a last resort.
 * → the ship ids (empty only when nothing can fit).
 */
export function shapeFleet(fleet, rules, g) {
  const r = cleanRules(rules);
  const ok = (id) => { const s = shipById(id); return !!s && (r.odd || straight(s)) && (!r.maxSize || s.cells.length <= r.maxSize); };
  let out = fleet.filter(ok);
  if (!out.length) {
    // nothing passed: the smallest ship of the list (straight if odd shapes are off), so there is still a match
    const pool = fleet.map(shipById).filter((s) => s && (r.odd || straight(s))).sort((a, b) => a.cells.length - b.cells.length);
    out = pool.length ? [pool[0].id] : [];
  }
  if (r.ships !== 'all') out = out.slice(0, r.ships);
  const size = (ids) => ids.reduce((a, id) => a + shipById(id).cells.length, 0);
  const lays = (ids) => !!autoPlace(g, ids, makeRng(7), { touch: r.touch, tries: 120 });
  while (out.length > 1 && (size(out) > fleetRoom(g) || !lays(out))) {
    let big = 0;
    out.forEach((id, i) => { if (shipById(id).cells.length > shipById(out[big]).cells.length) big = i; });
    out.splice(big, 1);
  }
  return out.length && lays(out) ? out : [];
}

// ---------- random numbers (a seed + a counter: the same seed plays the same game) ----------
export function rngStep(state) {
  let t = (state + 0x6d2b79f5) >>> 0;
  let r = Math.imul(t ^ (t >>> 15), t | 1);
  r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
  return [((r ^ (r >>> 14)) >>> 0) / 4294967296, t];
}
/** A random-number function from a seed (for things outside a match, like auto-placing). */
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => { const [v, n] = rngStep(s); s = n; return v; };
}
const rnd = (m) => { const [v, n] = rngStep(m.rng); m.rng = n; return v; };

// ---------- the grid ----------
const OPEN = new Set(['.', '<', '>', '^', 'v']);
/** A world's grid: { w, h, wrap, fog, ch: one character per cell }. */
export function makeGrid(world) {
  const w = world.grid[0].length, h = world.grid.length;
  return { w, h, wrap: !!world.wrap, fog: !!world.fog, ch: world.grid.join('').split('') };
}
/** The cell (x, y) after wrapping, or null when it is off the grid. */
export function norm(g, x, y) {
  if (g.wrap) return [((x % g.w) + g.w) % g.w, ((y % g.h) + g.h) % g.h];
  return x >= 0 && y >= 0 && x < g.w && y < g.h ? [x, y] : null;
}
export const idx = (g, x, y) => y * g.w + x;
export const isOpen = (g, x, y) => { const p = norm(g, x, y); return !!p && OPEN.has(g.ch[idx(g, p[0], p[1])]); };
export const charAt = (g, x, y) => { const p = norm(g, x, y); return p ? g.ch[idx(g, p[0], p[1])] : '_'; };
export const openCount = (g) => g.ch.filter((c) => OPEN.has(c)).length;

// ---------- shapes ----------
/**
 * A shape turned r quarter turns (clockwise) after an optional mirror, moved so its top-left is 0,0.
 * The cells keep their order (cell n is still cell n: armour stays on the right cell).
 */
export function transform(cells, r = 0, f = 0) {
  let out = cells.map(([x, y]) => (f ? [-x, y] : [x, y]));
  for (let i = 0; i < ((r % 4) + 4) % 4; i++) out = out.map(([x, y]) => [-y, x]);
  const mx = Math.min(...out.map((c) => c[0])), my = Math.min(...out.map((c) => c[1]));
  return out.map(([x, y]) => [x - mx, y - my]);
}
const sortCells = (c) => [...c].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
/** Every different way a shape can lie (up to 8), as [{ r, f, cells }]. */
export function orientations(cells) {
  const seen = new Set(), out = [];
  for (const f of [0, 1]) for (let r = 0; r < 4; r++) {
    const c = transform(cells, r, f), key = JSON.stringify(sortCells(c));
    if (!seen.has(key)) { seen.add(key); out.push({ r, f, cells: c }); }
  }
  return out;
}
/** Where a ship's cells land for a placement { x, y, r, f } (wrapped), or null if any cell is off the grid or on rock. */
export function placeCells(g, shipId, p) {
  const ship = shipById(shipId);
  if (!ship) return null;
  const out = [];
  for (const [cx, cy] of transform(ship.cells, p.r, p.f)) {
    const q = norm(g, p.x + cx, p.y + cy);
    if (!q || !OPEN.has(g.ch[idx(g, q[0], q[1])])) return null;
    out.push(q);
  }
  return out;
}
const near8 = (g, x, y) => { const o = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) { const q = norm(g, x + dx, y + dy); if (q) o.push(q); } return o; };
const near4 = (g, x, y) => [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => norm(g, x + dx, y + dy)).filter(Boolean);

/**
 * Is a whole fleet's placement legal? fleet: ship ids; places: one { x, y, r, f } per ship (same order).
 * touch: may ships touch each other (sides and corners)? → { ok, why, cells } (cells: each ship's cells).
 */
export function checkFleet(g, fleet, places, touch = true) {
  if (!Array.isArray(places) || places.length !== fleet.length) return { ok: false, why: 'count' };
  const owner = new Map(), cells = [];
  for (let i = 0; i < fleet.length; i++) {
    const p = places[i];
    if (!p || ![p.x, p.y, p.r, p.f].every(Number.isInteger) || p.r < 0 || p.r > 3 || (p.f !== 0 && p.f !== 1)) return { ok: false, why: 'bad', ship: i };
    const c = placeCells(g, fleet[i], p);
    if (!c) return { ok: false, why: 'off', ship: i };
    for (const [x, y] of c) {
      const k = idx(g, x, y);
      if (owner.has(k)) return { ok: false, why: 'overlap', ship: i };
      owner.set(k, i);
    }
    cells.push(c);
  }
  if (!touch) {
    for (let i = 0; i < cells.length; i++) for (const [x, y] of cells[i]) for (const [nx, ny] of near8(g, x, y)) {
      const o = owner.get(idx(g, nx, ny));
      if (o !== undefined && o !== i) return { ok: false, why: 'touch', ship: i };
    }
  }
  return { ok: true, cells };
}

/**
 * Places a fleet at random. fixed: places already chosen (null = place it). avoid(k) → true for cells to keep clear.
 * → an array of places, or null when it can't fit (after many tries).
 */
export function autoPlace(g, fleet, rng, { touch = true, fixed = [], avoid = null, tries = 400 } = {}) {
  const order = fleet.map((id, i) => i).sort((a, b) => (shipById(fleet[b])?.size || 0) - (shipById(fleet[a])?.size || 0));
  const open = [];
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (OPEN.has(g.ch[idx(g, x, y)]) && !(avoid && avoid(idx(g, x, y)))) open.push([x, y]);
  for (let attempt = 0; attempt < tries; attempt++) {
    const places = fleet.map((_, i) => (fixed[i] ? { ...fixed[i] } : null));
    const taken = new Set(), blockedNear = new Set();
    const mark = (c) => { for (const [x, y] of c) { taken.add(idx(g, x, y)); if (!touch) for (const [nx, ny] of near8(g, x, y)) blockedNear.add(idx(g, nx, ny)); } };
    let fine = true;
    for (let i = 0; i < fleet.length; i++) if (places[i]) { const c = placeCells(g, fleet[i], places[i]); if (!c) return null; mark(c); }
    for (const i of order) {
      if (places[i]) continue;
      const ship = shipById(fleet[i]), ors = orientations(ship.cells);
      let done = false;
      for (let t = 0; t < 60 && !done; t++) {
        const [x, y] = open[Math.floor(rng() * open.length)] || [0, 0];
        const o = ors[Math.floor(rng() * ors.length)];
        const p = { x, y, r: o.r, f: o.f };
        const c = placeCells(g, fleet[i], p);
        if (!c || c.some(([cx, cy]) => { const k = idx(g, cx, cy); return taken.has(k) || blockedNear.has(k) || (avoid && avoid(k)); })) continue;
        places[i] = p; mark(c); done = true;
      }
      if (!done) { fine = false; break; }
    }
    if (fine && checkFleet(g, fleet, places, touch).ok) return places;
  }
  return null;
}

/**
 * The fleet a seat sails with: custom (a fleet from the editor) if given; else the fleet of the
 * captain's faction when the captain belongs to this world; else seat 0 takes the world's first
 * faction and seat 1 its last (on two-faction worlds that is the other side).
 */
export function fleetFor(worldId, captainId, seat, custom = null) {
  if (Array.isArray(custom) && custom.length) return [...custom];
  const w = worldById(worldId), c = captainById(captainId);
  if (c && c.world === w.id) return [...factionFleet(w, c.faction)];
  return [...w.factions[seat ? w.factions.length - 1 : 0].fleet];
}

// ---------- the match ----------
const powerNeed = (rules, p) => (!p ? Infinity : rules.charge === 'slow' ? Math.ceil(p.cost * 1.5) : rules.charge === 'fast' ? Math.ceil(p.cost / 2) : p.cost);

function makeShips(g, fleet, cells, armorExtra = false) {
  return fleet.map((id, i) => {
    const ship = shipById(id);
    const max = ship.cells.map((_, c) => ((ship.armor || []).includes(c) || (armorExtra && i > 0 && c === 0) ? 2 : 1));
    // cells come back in the turned shape's order: map the armour to the turned order the same way
    return { id, name: ship.name, cells: cells[i], hp: max.slice(), max, sunk: false, spawned: false, order: [] };
  });
}

/**
 * A new match. o: { world (id), fleets: [ids, ids], captains: [id|null, id|null], places: [places, places],
 * rules, seed, boss (from bossSetup, or null: seat 1 is the boss) }. Throws on a bad fleet.
 */
export function createMatch(o) {
  const world = worldById(o.world);
  if (!world) throw new Error('no such world');
  const g = makeGrid(world), rules = cleanRules(o.rules);
  const players = [0, 1].map((s) => {
    const chk = checkFleet(g, o.fleets[s], o.places[s], rules.touch);
    if (!chk.ok) throw new Error(`fleet ${s}: ${chk.why}`);
    const cap = o.captains[s] || null;
    return {
      captain: cap, power: o.powers?.[s] ?? captainById(cap)?.power ?? null,
      ships: makeShips(g, o.fleets[s], chk.cells, s === 1 && !!o.boss?.armorExtra),
      decoy: null, mines: [], cloak: null,
      board: new Array(g.w * g.h).fill(0), missAt: {}, incoming: new Array(g.w * g.h).fill(0),
      charge: 0, cool: 0, used: false, turns: 0, notes: [],
    };
  });
  const m = {
    v: 1, world: world.id, w: g.w, h: g.h, rules, rng: (o.seed >>> 0) || 1, turn: 0, shotsLeft: 0, turnNo: 0,
    over: false, winner: -1, players, boss: null,
  };
  // the rules may give a side another captain's power, or a random one (an explicit o.powers wins)
  for (const s of [0, 1]) {
    const pick = rules[`pow${s}`];
    if (o.powers?.[s] != null || pick === 'own') continue;
    players[s].power = pick === 'random' ? PICKABLE_POWERS[Math.floor(rnd(m) * PICKABLE_POWERS.length)] : pick;
  }
  if (o.boss) {
    m.boss = { seat: 1, id: o.boss.id, tier: o.boss.tier, phase: 1, turns: 0, regen: o.boss.regen, spawn: o.boss.spawn, spawnEvery: o.boss.spawnEvery,
      spawned: 0, move: o.boss.move, moved: false, power: o.boss.power, every: o.boss.every, next: o.boss.every, warn: o.boss.warn, pending: null,
      shotsBonus: o.boss.shotsBonus, phases: rules.phases };
    m.players[1].power = null;
  }
  m.turn = rules.first === 'random' ? (rnd(m) < 0.5 ? 0 : 1) : rules.first;
  m.shotsLeft = shotsFor(m, m.turn);
  return m;
}
export const gridOf = (m) => makeGrid(worldById(m.world));

const afloat = (p) => p.ships.filter((s) => !s.sunk).length;
/** How many shots seat gets at the start of a turn. */
export function shotsFor(m, seat) {
  const r = m.rules, p = m.players[seat];
  let n = r.shots === 'fleet' ? Math.max(1, Math.min(5, afloat(p))) : r.shots;
  if (m.boss && m.boss.seat === seat) n += m.boss.shotsBonus + (m.boss.phase === 2 ? 1 : 0);
  return n;
}
const shipAt = (p, x, y) => {
  for (let k = 0; k < p.ships.length; k++) {
    const s = p.ships[k];
    const c = s.cells.findIndex(([a, b]) => a === x && b === y);
    if (c >= 0) return { k, c, s };
  }
  return null;
};
const decoyAt = (p, x, y) => (p.decoy && !p.decoy.popped ? p.decoy.cells.findIndex(([a, b]) => a === x && b === y) : -1);
const mineAt = (p, x, y) => p.mines.findIndex(([a, b]) => a === x && b === y);

/** A trap sprang on seat's shot (a mine, or a decoy sunk): the trap's owner now sees one unknown, unhit part of seat's fleet (ev.snag). */
function snag(m, seat, ev) {
  const g = gridOf(m), me = m.players[seat], foe = m.players[1 - seat], spots = [];
  me.ships.forEach((s) => { if (s.sunk) return; s.cells.forEach(([a, b], c) => { const j = idx(g, a, b); if (s.hp[c] > 0 && (foe.board[j] === K.UNKNOWN || foe.board[j] === K.SEEN_EMPTY)) spots.push([a, b]); }); });
  if (!spots.length) return;
  const [a, b] = spots[Math.floor(rnd(m) * spots.length)];
  foe.board[idx(g, a, b)] = K.SEEN_SHIP; ev.snag = [a, b];
}

/** Hits one cell of seat's enemy. warp: goes through cloaks and armour. → an event. */
function strike(m, seat, x, y, { warp = false, normal = false } = {}) {
  const g = gridOf(m), me = m.players[seat], foe = m.players[1 - seat], i = idx(g, x, y);
  const ev = { k: 'shot', by: seat, x, y, res: 'miss' };
  const at = shipAt(foe, x, y);
  if (at && !at.s.sunk && at.s.hp[at.c] > 0) {
    if (foe.cloak && foe.cloak.ship === at.k && !warp) { ev.res = 'deflect'; me.board[i] = K.DEFLECT; foe.incoming[i] = K.DEFLECT; return ev; }
    at.s.hp[at.c] = warp ? 0 : at.s.hp[at.c] - 1;
    foe.charge = Math.min(powerNeed(m.rules, powerById(foe.power)), foe.charge + (foe.cool ? 0 : 1));
    if (at.s.hp[at.c] > 0) { ev.res = 'dent'; me.board[i] = K.DENT; foe.incoming[i] = K.DENT; return ev; }
    at.s.order.push(at.c);
    // a hit doesn't say which ship it was (that would give away its shape, and tell a decoy apart): only sinking names it
    me.board[i] = K.HIT; foe.incoming[i] = K.HIT; ev.res = 'hit';
    if (at.s.hp.every((h) => h <= 0)) {
      at.s.sunk = true; ev.res = 'sunk'; ev.ship = at.s.name; ev.cells = at.s.cells.map((c) => [...c]);
      for (const [a, b] of at.s.cells) { me.board[idx(g, a, b)] = K.SUNK; foe.incoming[idx(g, a, b)] = K.SUNK; }
      if (foe.cloak && foe.cloak.ship === at.k) foe.cloak = null;
    }
    if (m.boss && m.boss.seat === 1 - seat && at.k === 0) { m.boss.lastHit = m.boss.turns; checkPhase(m, ev); }
    // a boss fight is won by sinking the flagship: the escorts and hatchlings are its guard, not the goal
    const flagDown = !!m.boss && m.boss.seat === 1 - seat && foe.ships[0].sunk;
    if (flagDown || foe.ships.every((s) => s.sunk)) { m.over = true; m.winner = seat; m.shotsLeft = 0; }
    return ev;
  }
  const d = decoyAt(foe, x, y);
  if (d >= 0 && foe.decoy.hp[d] > 0) {
    foe.decoy.hp[d] = 0; me.board[i] = K.HIT; foe.incoming[i] = K.HIT; ev.res = 'hit'; 
    if (foe.decoy.hp.every((h) => h <= 0)) {
      foe.decoy.popped = true; ev.res = 'pop'; ev.cells = foe.decoy.cells.map((c) => [...c]);
      for (const [a, b] of foe.decoy.cells) { me.board[idx(g, a, b)] = K.DECOY; foe.incoming[idx(g, a, b)] = K.DECOY; }
      // sinking a fake springs it: the shooter's turn ends and their next one is lost
      me.skip = 1; m.shotsLeft = 0; ev.skip = true;
      snag(m, seat, ev);
    }
    return ev;
  }
  const mi = mineAt(foe, x, y);
  if (mi >= 0) {
    foe.mines.splice(mi, 1); me.board[i] = K.MISS; foe.incoming[i] = K.MISS; ev.res = 'mine';
    m.shotsLeft = 0;
    // the mine also gives the shooter away (so it hurts at one shot a turn too, where ending the turn alone costs nothing)
    snag(m, seat, ev);
    return ev;
  }
  if (me.board[i] !== K.SUNK && me.board[i] !== K.DECOY && me.board[i] !== K.HIT) { me.board[i] = K.MISS; me.missAt[i] = me.turns; }
  if (foe.incoming[i] === 0) foe.incoming[i] = K.MISS;
  return ev;
}

function checkPhase(m, ev) {
  const b = m.boss, flag = m.players[b.seat].ships[0];
  if (!b.phases || b.phase !== 1) return;
  const took = flag.max.reduce((a, v, c) => a + (v - Math.max(0, flag.hp[c])), 0), all = flag.max.reduce((a, v) => a + v, 0);
  if (took * 2 >= all) { b.phase = 2; ev.phase = 2; }
}

/** Where a missed normal shot drifts to: currents push it on, gravity wells pull it in (when hazards are on). */
export function bend(m, x, y) {
  if (!m.rules.hazards) return [x, y];
  const g = gridOf(m), ch = charAt(g, x, y);
  const step = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], v: [0, 1] }[ch];
  // each hazard can be switched off on its own (rules.currents / rules.wells; missing = on, for older matches)
  if (step) { if (m.rules.currents === false) return [x, y]; const q = norm(g, x + step[0], y + step[1]); return q && isOpen(g, q[0], q[1]) ? q : [x, y]; }
  if (m.rules.wells === false) return [x, y];
  for (let wy = 0; wy < g.h; wy++) for (let wx = 0; wx < g.w; wx++) {
    if (g.ch[idx(g, wx, wy)] !== 'O') continue;
    if (Math.max(Math.abs(wx - x), Math.abs(wy - y)) === 2) {
      const q = norm(g, x + Math.sign(wx - x), y + Math.sign(wy - y));
      if (q && isOpen(g, q[0], q[1])) return q;
    }
  }
  return [x, y];
}

/** The cells a pattern covers when aimed at (x, y): open cells only, wrapped, no repeats. */
export function patternAt(m, pattern, x, y, r = 0) {
  const g = gridOf(m), out = [], seen = new Set();
  let offs;
  if (pattern === 'row' || pattern === 'rowalt') {
    offs = [];
    const len = r ? g.h : g.w;
    for (let t = 0; t < len; t++) {
      if (pattern === 'rowalt' && (t % 2) !== ((r ? y : x) % 2)) continue;
      offs.push(r ? [0, t - y] : [t - x, 0]);
    }
  } else offs = patternCells(pattern, r, g.w, g.h);
  for (const [dx, dy] of offs) {
    const q = norm(g, x + dx, y + dy);
    if (!q || !isOpen(g, q[0], q[1])) continue;
    const k = idx(g, q[0], q[1]);
    if (!seen.has(k)) { seen.add(k); out.push(q); }
  }
  return out;
}

/** Can seat use their power right now? */
export function canPower(m, seat) {
  const p = m.players[seat], pw = powerById(p.power);
  if (!pw || !m.rules.powers || m.over || m.turn !== seat || m.shotsLeft <= 0 || p.used || p.cool > 0 || p.charge < powerNeed(m.rules, pw)) return false;
  if (pw.mech === 'decoy' && p.decoy && !p.decoy.popped) return false;
  if (pw.mech === 'mines' && p.mines.length >= pw.n) return false;
  if (pw.mech === 'repair' && !p.ships.some((s) => !s.sunk && s.hp.some((h, c) => h < s.max[c]))) return false;
  return true;
}

/**
 * seat does something. a: { t: 'fire', x, y } or { t: 'power', x, y, r }.
 * → { ok: true, events } or { ok: false, why }.
 */
export function act(m, seat, a) {
  if (m.over) return { ok: false, why: 'over' };
  if (m.turn !== seat) return { ok: false, why: 'not your turn' };
  if (!a || typeof a !== 'object') return { ok: false, why: 'bad' };
  const g = gridOf(m), me = m.players[seat];
  const events = [];
  if (a.t === 'fire') {
    const q = Number.isInteger(a.x) && Number.isInteger(a.y) ? norm(g, a.x, a.y) : null;
    if (!q || !isOpen(g, q[0], q[1])) return { ok: false, why: 'not a cell' };
    if (!canFireAt(me.board[idx(g, q[0], q[1])])) return { ok: false, why: 'tried' };
    m.shotsLeft--;
    const ev = strike(m, seat, q[0], q[1], { normal: true });
    events.push(ev);
    if (ev.res === 'miss' && !m.over) {
      // a miss on a current drifts on one cell; a miss near a gravity well is pulled one cell in: it lands again there
      const [tx, ty] = bend(m, q[0], q[1]);
      if ((tx !== q[0] || ty !== q[1]) && canFireAt(me.board[idx(g, tx, ty)])) { const ev2 = strike(m, seat, tx, ty); ev2.from = q; ev2.drift = true; events.push(ev2); }
    }
    const pw = powerById(me.power);
    if (pw && !me.cool) me.charge = Math.min(powerNeed(m.rules, pw), me.charge + 1 + (ev.res === 'hit' || ev.res === 'sunk' || ev.res === 'dent' ? 1 : 0));
    if (m.rules.extra && (ev.res === 'hit' || ev.res === 'sunk') && !m.over) m.shotsLeft++;
  } else if (a.t === 'power') {
    if (!canPower(m, seat)) return { ok: false, why: 'power not ready' };
    const pw = powerById(me.power), r = a.r ? 1 : 0;
    const needsCell = ['reveal', 'fire', 'torpedo', 'count', 'chain', 'warp'].includes(pw.mech);
    let q = null;
    if (needsCell) {
      q = Number.isInteger(a.x) && Number.isInteger(a.y) ? norm(g, a.x, a.y) : null;
      if (!q) return { ok: false, why: 'not a cell' };
      if ((pw.mech === 'chain' || pw.mech === 'warp') && (!isOpen(g, q[0], q[1]) || !canFireAt(me.board[idx(g, q[0], q[1])]))) return { ok: false, why: 'tried' };
    }
    me.charge = 0; me.cool = pw.cool; me.used = true;
    events.push({ k: 'power', by: seat, id: pw.id, x: q?.[0], y: q?.[1], r });
    runPower(m, seat, pw, q, r, events);
  } else return { ok: false, why: 'bad' };
  if (!m.over && m.shotsLeft <= 0) endTurn(m, events);
  if (m.over) events.push({ k: 'over', winner: m.winner });
  return { ok: true, events };
}

function runPower(m, seat, pw, q, r, events) {
  const g = gridOf(m), me = m.players[seat], foe = m.players[1 - seat];
  const liveShipCell = (x, y) => { const at = shipAt(foe, x, y); return !!at && !at.s.sunk && at.s.hp[at.c] > 0; };
  const cloaked = (x, y) => { const at = shipAt(foe, x, y); return !!at && !!foe.cloak && foe.cloak.ship === at.k; };
  switch (pw.mech) {
    case 'reveal': {
      const seen = [];
      for (const [x, y] of patternAt(m, pw.pattern, q[0], q[1], r)) {
        const i = idx(g, x, y), k = me.board[i];
        if (k === K.HIT || k === K.SUNK || k === K.DECOY || k === K.DENT) continue;
        const ship = (liveShipCell(x, y) && !cloaked(x, y)) || decoyAt(foe, x, y) >= 0;
        me.board[i] = ship ? K.SEEN_SHIP : K.SEEN_EMPTY;
        seen.push([x, y, ship ? 1 : 0]);
      }
      events.push({ k: 'reveal', by: seat, cells: seen });
      break;
    }
    case 'fire':
      for (const [x, y] of patternAt(m, pw.pattern, q[0], q[1], r)) {
        if (m.over) break;
        if (canFireAt(me.board[idx(g, x, y)])) events.push(strike(m, seat, x, y));
      }
      break;
    case 'torpedo': {
      const len = r ? g.h : g.w, path = [];
      for (let t = 0; t < len; t++) {
        const x = r ? q[0] : t, y = r ? t : q[1], ch = charAt(g, x, y);
        if (ch === '#' || ch === 'O') { events.push({ k: 'torpedo', by: seat, stop: [x, y], path }); return; }
        if (!OPEN.has(ch)) continue;
        if (liveShipCell(x, y) || (decoyAt(foe, x, y) >= 0 && foe.decoy.hp[decoyAt(foe, x, y)] > 0) || mineAt(foe, x, y) >= 0) {
          events.push({ k: 'torpedo', by: seat, path });
          events.push(strike(m, seat, x, y));
          return;
        }
        path.push([x, y]);
        const i = idx(g, x, y);
        if (me.board[i] === K.UNKNOWN) me.board[i] = K.SEEN_EMPTY;
      }
      events.push({ k: 'torpedo', by: seat, path });
      break;
    }
    case 'count': {
      let n = 0;
      const len = r ? g.h : g.w;
      for (let t = 0; t < len; t++) {
        const x = r ? q[0] : t, y = r ? t : q[1];
        // a decoy fools a count the same way it fools a scan
        if ((liveShipCell(x, y) && !cloaked(x, y)) || (decoyAt(foe, x, y) >= 0 && foe.decoy.hp[decoyAt(foe, x, y)] > 0)) n++;
      }
      const note = { axis: r ? 'col' : 'row', i: r ? q[0] : q[1], n, turn: me.turns };
      me.notes = me.notes.filter((o) => !(o.axis === note.axis && o.i === note.i)).concat(note);
      events.push({ k: 'count', by: seat, ...note });
      break;
    }
    case 'chain': {
      const first = strike(m, seat, q[0], q[1]);
      events.push(first);
      if (first.res === 'miss' || first.res === 'deflect' || first.res === 'mine' || first.res === 'pop') break;
      const done = new Set([idx(g, q[0], q[1])]), queue = [q];
      let left = pw.n;
      while (queue.length && left > 0 && !m.over) {
        const [cx, cy] = queue.shift();
        for (const [nx, ny] of near4(g, cx, cy)) {
          const k = idx(g, nx, ny);
          if (left <= 0 || done.has(k)) continue;
          done.add(k);
          if (liveShipCell(nx, ny) && !cloaked(nx, ny)) { const ev = strike(m, seat, nx, ny); ev.arc = true; events.push(ev); left--; queue.push([nx, ny]); }
        }
      }
      break;
    }
    case 'warp': events.push(strike(m, seat, q[0], q[1], { warp: true })); break;
    case 'random': {
      for (let t = 0; t < pw.n && !m.over && m.shotsLeft > 0; t++) {
        const free = [];
        for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (isOpen(g, x, y) && me.board[idx(g, x, y)] === K.UNKNOWN) free.push([x, y]);
        if (!free.length) break;
        const [x, y] = free[Math.floor(rnd(m) * free.length)];
        events.push(strike(m, seat, x, y));
      }
      break;
    }
    case 'double': m.shotsLeft += pw.n; events.push({ k: 'shots', by: seat, n: pw.n }); break;
    case 'decoy': {
      const spot = freeSpots(m, seat, 'reedskiff');
      if (spot) { me.decoy = { cells: spot, hp: spot.map(() => 1), popped: false }; events.push({ k: 'decoy', by: seat, priv: { cells: spot } }); }
      break;
    }
    case 'repair': {
      // one hole, plus one for every two more shots the enemy gets a turn (so it keeps up at several shots a turn)
      for (let t = 0; t < Math.max(1, Math.ceil(shotsFor(m, 1 - seat) / 2)); t++) {
        let best = null, most = 0;
        me.ships.forEach((s) => { if (s.sunk) return; const d = s.max.reduce((a, v, c) => a + v - Math.max(0, s.hp[c]), 0); if (d > most) { most = d; best = s; } });
        if (!best) break;
        const c = best.order.length ? best.order.pop() : best.hp.findIndex((h, j) => h < best.max[j]);
        best.hp[c] = best.max[c];
        const [x, y] = best.cells[c], i = idx(g, x, y);
        foe.board[i] = K.HEALED; me.incoming[i] = 0;
        events.push({ k: 'heal', by: seat, x, y });
      }
      break;
    }
    case 'veil': {
      let best = -1;
      me.ships.forEach((s, k) => {
        if (s.sunk) return;
        const b = me.ships[best];
        if (best < 0 || s.cells.length > b.cells.length || (s.cells.length === b.cells.length && s.order.length < b.order.length)) best = k;
      });
      if (best >= 0) { me.cloak = { ship: best, turns: 2 }; events.push({ k: 'veil', by: seat, priv: { ship: best } }); }
      break;
    }
    case 'mines': {
      const placed = [];
      // tops the field up to n mines (they do not pile up turn after turn)
      for (let t = me.mines.length; t < pw.n; t++) {
        const spot = freeSpots(m, seat, null);
        if (spot) { me.mines.push(spot[0]); placed.push(spot[0]); }
      }
      events.push({ k: 'mines', by: seat, n: placed.length, priv: { cells: placed } });
      break;
    }
    default: break;
  }
}

/** A random free spot in seat's own waters for a 2-cell decoy (shipId) or one cell (null): no ship, no mine, not yet shot by the enemy. */
function freeSpots(m, seat, shipId) {
  const g = gridOf(m), me = m.players[seat], foe = m.players[1 - seat];
  const busy = (x, y) => !!shipAt(me, x, y) || decoyAt(me, x, y) >= 0 || mineAt(me, x, y) >= 0 || foe.board[idx(g, x, y)] !== K.UNKNOWN || !isOpen(g, x, y);
  for (let t = 0; t < 200; t++) {
    const x = Math.floor(rnd(m) * g.w), y = Math.floor(rnd(m) * g.h);
    if (!shipId) { if (!busy(x, y)) return [[x, y]]; continue; }
    const p = { x, y, r: Math.floor(rnd(m) * 4), f: 0 };
    const c = placeCells(g, shipId, p);
    if (c && !c.some(([a, b]) => busy(a, b))) return c;
  }
  return null;
}

function endTurn(m, events) {
  const me = m.players[m.turn], foe = m.players[1 - m.turn];
  me.turns++; me.used = false;
  if (me.cool > 0) me.cool--;
  if (foe.cloak) { foe.cloak.turns--; if (foe.cloak.turns <= 0) { foe.cloak = null; events.push({ k: 'unveil', by: 1 - m.turn }); } }
  m.turn = 1 - m.turn; m.turnNo++;
  const next = m.players[m.turn];
  m.shotsLeft = shotsFor(m, m.turn);
  events.push({ k: 'turn', to: m.turn });
  if (m.boss && m.boss.seat === m.turn) bossUpkeep(m, events);
  if (m.over) m.shotsLeft = 0;
  else m.shotsLeft = shotsFor(m, m.turn);
  // a sprung decoy costs the shooter their next turn: it passes at once
  if (!m.over && next.skip) { next.skip = 0; events.push({ k: 'skip', by: m.turn }); endTurn(m, events); }
}

// ---------- bosses ----------
function bossUpkeep(m, events) {
  const b = m.boss, g = gridOf(m), me = m.players[b.seat], foe = m.players[1 - b.seat];
  b.turns++;
  // regrowth: every `regen` boss turns, but never while you keep up the pressure
  // (the flagship hit since the boss's last turn can't mend: keep hitting it and it stays open)
  const pressed = b.lastHit !== undefined && b.lastHit >= b.turns - 1;
  if (b.regen && b.turns % b.regen === 0 && !pressed) {
    const s = me.ships.find((x) => !x.sunk && x.hp.some((h, c) => h < x.max[c]));
    if (s) {
      const c = s.order.length ? s.order.pop() : s.hp.findIndex((h, j) => h < s.max[j]);
      s.hp[c] = s.max[c];
      const [x, y] = s.cells[c], i = idx(g, x, y);
      foe.board[i] = K.HEALED; me.incoming[i] = 0;
      events.push({ k: 'regen', by: b.seat, x, y, ship: s.name });
    }
  }
  if (b.spawn && b.spawnEvery && b.turns % b.spawnEvery === 0 && b.spawned < 4) {
    const cells = spawnSpot(m, b.spawn);
    if (cells) {
      const ship = shipById(b.spawn), max = ship.cells.map(() => 1);
      me.ships.push({ id: b.spawn, name: ship.name, cells, hp: max.slice(), max, sunk: false, spawned: true, order: [] });
      b.spawned++;
      events.push({ k: 'spawn', by: b.seat, id: b.spawn, name: ship.name });
    }
  }
  if (b.move && b.phase === 2 && !b.moved) {
    const k = me.ships.findIndex((s, j) => j > 0 && !s.sunk && !s.spawned && s.order.length === 0 && s.hp.every((h, c) => h === s.max[c]));
    if (k > 0) {
      const old = me.ships[k].cells;
      const cells = spawnSpot(m, me.ships[k].id, k);
      if (cells) {
        me.ships[k].cells = cells;
        for (const [x, y] of old) { const i = idx(g, x, y); if (foe.board[i] === K.SEEN_SHIP || foe.board[i] === K.DEFLECT) foe.board[i] = K.UNKNOWN; }
        b.moved = true;
        events.push({ k: 'moved', by: b.seat, name: me.ships[k].name });
      }
    }
  }
  if (b.pending) {
    b.pending.turns--;
    if (b.pending.turns <= 0) {
      const pw = powerById(b.power);
      events.push({ k: 'power', by: b.seat, id: b.power, boss: true, x: b.pending.x, y: b.pending.y, r: b.pending.r });
      for (const [x, y] of b.pending.cells) { if (m.over) break; if (canFireAt(me.board[idx(g, x, y)])) events.push(strike(m, b.seat, x, y)); }
      b.pending = null; b.next = b.every;
      void pw;
    } else events.push({ k: 'warn', by: b.seat, id: b.power, cells: b.pending.cells, turns: b.pending.turns });
  } else if (b.power) {
    b.next--;
    if (b.next <= 0) {
      const aim = bossAim(m);
      if (aim) {
        b.pending = { ...aim, turns: b.warn };
        events.push({ k: 'warn', by: b.seat, id: b.power, cells: aim.cells, turns: b.warn });
      } else b.next = b.every;
    }
  }
}

/** Where the boss aims its big power: only from what it knows (its own board), never the player's ships. */
function bossAim(m) {
  const b = m.boss, g = gridOf(m), me = m.players[b.seat], pw = powerById(b.power);
  let best = null, bestScore = -1;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) for (const r of pw.rot ? [0, 1] : [0]) {
    if (!isOpen(g, x, y)) continue;
    const cells = patternAt(m, pw.pattern, x, y, r);
    let score = 0;
    for (const [cx, cy] of cells) {
      const k = me.board[idx(g, cx, cy)];
      if (!canFireAt(k)) continue;
      score += k === K.SEEN_SHIP || k === K.DENT || k === K.HEALED ? 6 : 1;
      if (near4(g, cx, cy).some(([nx, ny]) => me.board[idx(g, nx, ny)] === K.HIT)) score += 4;
    }
    score += rnd(m) * 0.5;
    if (score > bestScore) { bestScore = score; best = { x, y, r, cells }; }
  }
  return best;
}

/** A spot for a ship of the boss side (k: the ship being moved, left out of the busy check), away from cells the player knows. */
function spawnSpot(m, shipId, k = -1) {
  const g = gridOf(m), me = m.players[m.boss.seat], foe = m.players[1 - m.boss.seat];
  const busy = (x, y) => {
    const at = shipAt(me, x, y);
    return (at && at.k !== k) || decoyAt(me, x, y) >= 0 || mineAt(me, x, y) >= 0 || foe.board[idx(g, x, y)] !== K.UNKNOWN;
  };
  const ors = orientations(shipById(shipId).cells);
  for (let t = 0; t < 300; t++) {
    const o = ors[Math.floor(rnd(m) * ors.length)];
    const p = { x: Math.floor(rnd(m) * g.w), y: Math.floor(rnd(m) * g.h), r: o.r, f: o.f };
    const c = placeCells(g, shipId, p);
    if (c && !c.some(([a, b]) => busy(a, b))) return c;
  }
  return null;
}

// ---------- what each player is allowed to see ----------
/** Strips the private parts of events that belong to the other player. */
export function eventsFor(events, seat) {
  return events.map((e) => { if (!('priv' in e) || e.by === seat) return e; const { priv, ...rest } = e; void priv; return rest; });
}

/**
 * Both fleets in full, for the end-of-match boards (index = seat). Only once the match is over:
 * null before, so a view (and the online server's state) never carries the other fleet mid-match.
 */
export function finalBoards(m) {
  if (!m.over) return null;
  return m.players.map((p) => ({
    captain: p.captain, power: p.power,
    ships: p.ships.map((s) => ({ id: s.id, name: s.name, cells: s.cells.map((c) => [...c]), hp: [...s.hp], max: [...s.max], sunk: s.sunk, spawned: s.spawned })),
    decoy: p.decoy ? { cells: p.decoy.cells.map((c) => [...c]), popped: p.decoy.popped } : null,
    mines: p.mines.map((c) => [...c]), incoming: [...p.incoming],
  }));
}

/** Everything seat may know, and nothing more. The page and the AI only ever use this. */
export function viewFor(m, seat) {
  const me = m.players[seat], foe = m.players[1 - seat];
  const pw = powerById(me.power), fpw = powerById(foe.power);
  // fog: misses older than two of your turns fade from your chart (you still can't fire there again)
  const board = [...me.board];
  if (gridOf(m).fog && m.rules.hazards && m.rules.fog !== false) for (const key of Object.keys(me.missAt)) if (board[key] === K.MISS && me.turns - me.missAt[key] >= 2) board[key] = K.FADED;
  return {
    seat, world: m.world, w: m.w, h: m.h, rules: { ...m.rules }, turn: m.turn, shotsLeft: m.turn === seat ? m.shotsLeft : 0,
    turnNo: m.turnNo, over: m.over, winner: m.winner, mine: m.turn === seat && !m.over,
    me: {
      captain: me.captain, power: me.power, charge: me.charge, need: powerNeed(m.rules, pw), cool: me.cool, used: me.used, canPower: canPower(m, seat),
      ships: me.ships.map((s, k) => ({ id: s.id, name: s.name, cells: s.cells.map((c) => [...c]), hp: [...s.hp], max: [...s.max], sunk: s.sunk, spawned: s.spawned, cloaked: !!me.cloak && me.cloak.ship === k })),
      decoy: me.decoy ? { cells: me.decoy.cells.map((c) => [...c]), popped: me.decoy.popped } : null,
      mines: me.mines.map((c) => [...c]), cloak: me.cloak ? { ...me.cloak } : null,
      incoming: [...me.incoming], board, notes: me.notes.map((n) => ({ ...n })),
    },
    foe: {
      captain: foe.captain, power: foe.power, charge: foe.charge, need: powerNeed(m.rules, fpw), cool: foe.cool,
      fleet: foe.ships.map((s) => ({ id: s.id, name: s.name, size: s.cells.length, sunk: s.sunk, spawned: s.spawned, cells: s.sunk ? s.cells.map((c) => [...c]) : null })),
      decoy: foe.decoy && foe.decoy.popped ? foe.decoy.cells.map((c) => [...c]) : null,
    },
    boss: m.boss ? { id: m.boss.id, tier: m.boss.tier, phase: m.boss.phase, pending: m.boss.pending ? { cells: m.boss.pending.cells.map((c) => [...c]), turns: m.boss.pending.turns } : null, next: m.boss.next, seat: m.boss.seat } : null,
    final: finalBoards(m),
  };
}
