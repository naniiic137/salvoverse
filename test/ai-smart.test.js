// The smarter computer captains: shapes, holes, wrapping edges, armour, scans, counts, the gap rule,
// several open hits, power choices, placement, fairness with powers, and speed.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../public/js/rules.js';
import { aiNext, chooseShot, heatMap, aiPlace, recordShots } from '../public/js/ai.js';
import { WORLDS, worldById } from '../public/js/data/worlds.js';
import { POWERS } from '../public/js/data/powers.js';
import { FLEET, PLACES } from './helpers.js';

const SMART = ['hard', 'brutal'];
const ALL = ['easy', 'normal', 'hard', 'brutal'];

/** A match where seat 0 (the AI) hunts seat 1's fleet. Seat 0's own fleet sits wherever it fits. */
function hunt({ world = 'brinewake', fleet, places, rules = {}, power = null, seed = 3 }) {
  const g = R.makeGrid(worldById(world));
  const mine = R.autoPlace(g, fleet, R.makeRng(seed), { touch: rules.touch !== false });
  return R.createMatch({ world, fleets: [fleet, fleet], captains: [null, null], powers: [power, null], places: [mine, places], rules: { shots: 1, ...rules }, seed });
}
/** Seat 0 fires at (x, y) whatever the turn (the test plays both sides). */
function shoot(m, x, y) {
  m.turn = 0; m.shotsLeft = 1; m.players[0].used = false;
  const r = R.act(m, 0, { t: 'fire', x, y });
  if (!r.ok) throw new Error(`fire ${x},${y}: ${r.why}`);
  return r.events[0].res;
}
function aiView(m, charge = false) {
  m.turn = 0; m.shotsLeft = 1; m.players[0].used = false;
  if (charge) { m.players[0].charge = 99; m.players[0].cool = 0; }
  return R.viewFor(m, 0);
}
const key = ([x, y]) => `${x},${y}`;

test('wrapping edges: a hit on the left edge is chased round to the right edge', () => {
  // one 5-long ship lying across the edge of the 10×10 Orbit Lattice: x 6,7,8,9,0 on row 3
  const m = hunt({ world: 'orbit', fleet: ['longeel'], places: [{ x: 6, y: 3, r: 0, f: 0 }] });
  assert.equal(shoot(m, 0, 3), 'hit');
  for (const [x, y] of [[1, 3], [0, 2], [0, 4]]) assert.equal(shoot(m, x, y), 'miss');
  for (const level of SMART) {
    const s = chooseShot(aiView(m), level, R.makeRng(5));
    assert.ok(s[1] === 3 && s[0] >= 6 && s[0] <= 9, `${level} wraps round: ${s}`);
  }
});

test('shapes: after a hit the chase follows the ways the ships left can really lie', () => {
  // only an L-shaped 3-cell ship is left; a hit at a corner cell with walls of misses
  const m = hunt({ fleet: ['netjunk'], places: [{ x: 3, y: 3, r: 0, f: 0 }] }); // cells (3,3)(4,3)(3,4)
  assert.equal(shoot(m, 3, 3), 'hit');
  assert.equal(shoot(m, 2, 3), 'miss'); assert.equal(shoot(m, 3, 2), 'miss');
  const { heat, g } = heatMap(aiView(m));
  // through (3,3) with (2,3) and (3,2) water, the L can only reach (4,3), (3,4) and (4,4)
  const best = new Set();
  const top = Math.max(...heat);
  heat.forEach((v, i) => { if (v >= top * 0.999 && v > 0) best.add(key([i % g.w, Math.floor(i / g.w)])); });
  for (const c of best) assert.ok(['4,3', '3,4'].includes(c), `best cells ${[...best]}`);
  for (const [x, y] of [[0, 0], [7, 7], [5, 5]]) assert.ok(heat[R.idx(g, x, y)] < top * 1e-4, `${x},${y} is far from the hit`);
  for (const level of SMART) {
    const s = chooseShot(aiView(m), level, R.makeRng(2));
    assert.ok(['4,3', '3,4', '4,4'].includes(key(s)), `${level}: ${s}`);
  }
});

test('holes and odd grids: no weight on cells that are not part of the grid', () => {
  for (const id of ['halo', 'glasswater', 'cindervault', 'wellspring']) {
    const w = worldById(id), g = R.makeGrid(w), f = w.factions[0].fleet;
    const m = hunt({ world: id, fleet: f, places: R.autoPlace(g, f, R.makeRng(4)) });
    const { heat } = heatMap(aiView(m));
    heat.forEach((v, i) => { if (!R.isOpen(g, i % g.w, Math.floor(i / g.w))) assert.equal(v, 0, `${id} ${i}`); });
    assert.ok(Math.max(...heat) > 0);
  }
});

test('armour: a dented cell is fired at again, and the warp power picks it', () => {
  // the Harbour Maw: cells 2 and 6 take two hits
  const m = hunt({ fleet: ['b_harbormaw'], places: [{ x: 1, y: 2, r: 0, f: 0 }], power: 'warpshot' });
  const cells = R.placeCells(R.makeGrid(worldById('brinewake')), 'b_harbormaw', { x: 1, y: 2, r: 0, f: 0 });
  const [ax, ay] = cells[2];
  assert.equal(shoot(m, ax, ay), 'dent');
  for (const level of ['normal', 'hard', 'brutal']) assert.deepEqual(chooseShot(aiView(m), level, R.makeRng(1)), [ax, ay], level);
  for (const level of SMART) assert.deepEqual(aiNext(aiView(m, true), level, R.makeRng(1)), { t: 'power', x: ax, y: ay, r: 0 }, level);
});

test('scans: a seen ship cell is fired at first, seen water is left alone', () => {
  const m = hunt({ fleet: FLEET, places: PLACES, power: 'fishfinder' });
  const v0 = aiView(m, true);
  assert.equal(R.act(m, 0, { t: 'power', x: 1, y: 1, r: 0 }).ok, true); // the 3×3 round (1,1): sees the ketch and the cutter
  void v0;
  const v = aiView(m);
  for (const level of ['normal', 'hard', 'brutal']) {
    const s = chooseShot(v, level, R.makeRng(3));
    assert.equal(v.me.board[R.idx(R.makeGrid(worldById('brinewake')), s[0], s[1])], R.K.SEEN_SHIP, `${level} fires at a seen ship`);
  }
  // play on: no smart level fires at seen water while anything else is still possible
  for (const level of SMART) {
    const mm = hunt({ fleet: FLEET, places: PLACES, power: 'fishfinder' });
    aiView(mm, true);
    R.act(mm, 0, { t: 'power', x: 5, y: 5, r: 0 }); // (5,5) area: all water but (4,7)(5,7)? no: rows 4-6 → water
    const rng = R.makeRng(8);
    let guard = 0;
    while (!mm.over && guard++ < 70) {
      const vv = aiView(mm);
      const s = chooseShot(vv, level, rng);
      const g = R.makeGrid(worldById('brinewake'));
      const k = vv.me.board[R.idx(g, s[0], s[1])];
      if (k === R.K.SEEN_EMPTY) {
        const others = vv.me.board.filter((x) => x === R.K.UNKNOWN).length;
        assert.equal(others, 0, `${level} fired at seen water with ${others} unknown cells left`);
      }
      shoot(mm, s[0], s[1]);
    }
    assert.ok(mm.over, `${level} finished`);
  }
});

test('counts: a row counted empty is left alone', () => {
  const m = hunt({ fleet: FLEET, places: PLACES, power: 'lenscount' });
  aiView(m, true);
  assert.equal(R.act(m, 0, { t: 'power', x: 0, y: 3, r: 0 }).ok, true); // row 3 holds no ship
  const v = aiView(m);
  assert.equal(v.me.notes[0].n, 0);
  const { heat, g } = heatMap(v);
  for (let x = 0; x < 8; x++) assert.ok(heat[R.idx(g, x, 3)] < Math.max(...heat) * 0.1, `row 3 cell ${x} is cold`);
  for (const level of SMART) assert.notEqual(chooseShot(v, level, R.makeRng(4))[1], 3, level);
});

test('the gap rule: once a ship sinks, the water round it is never fired at', () => {
  for (const level of SMART) {
    const fleet = ['terncutter', 'reedskiff', 'bobber'];
    const places = [{ x: 1, y: 1, r: 0, f: 0 }, { x: 5, y: 5, r: 1, f: 0 }, { x: 6, y: 1, r: 0, f: 0 }];
    const m = hunt({ fleet, places, rules: { touch: false } });
    for (const x of [1, 2, 3]) shoot(m, x, 1); // the cutter sinks
    const halo = new Set();
    for (let y = 0; y <= 2; y++) for (let x = 0; x <= 4; x++) if (y !== 1 || x === 0 || x === 4) halo.add(key([x, y]));
    const rng = R.makeRng(6);
    let guard = 0;
    while (!m.over && guard++ < 70) {
      const s = chooseShot(aiView(m), level, rng);
      assert.ok(!halo.has(key(s)), `${level} fired next to the sunk cutter at ${s}`);
      shoot(m, s[0], s[1]);
    }
    assert.ok(m.over);
  }
});

test('two open hits on two ships: the chase stays on them until both sink', () => {
  for (const level of SMART) {
    const m = hunt({ fleet: FLEET, places: PLACES });
    assert.equal(shoot(m, 2, 0), 'hit'); // the ketch (row 0, x0-3)
    assert.equal(shoot(m, 1, 2), 'hit'); // the cutter (row 2, x0-2)
    const rng = R.makeRng(11);
    const near = (s) => Math.abs(s[1] - 0) + Math.min(...[0, 1, 2, 3].map((x) => Math.abs(s[0] - x))) <= 3 || Math.abs(s[1] - 2) + Math.min(...[0, 1, 2].map((x) => Math.abs(s[0] - x))) <= 2;
    let guard = 0;
    const v = () => aiView(m);
    while (guard++ < 30) {
      const fleet = v().foe.fleet;
      if (fleet[0].sunk && fleet[1].sunk) break;
      const s = chooseShot(v(), level, rng);
      assert.ok(near(s), `${level} wandered off to ${s}`);
      shoot(m, s[0], s[1]);
    }
    assert.ok(v().foe.fleet[0].sunk && v().foe.fleet[1].sunk, `${level} sank both`);
  }
});

test('no wasted shots: hard and brutal never fire where no ship can be while some cell is still possible', () => {
  for (const id of ['gullspire', 'orbit', 'halo', 'frostmere']) {
    const w = worldById(id), g = R.makeGrid(w), f = w.factions[0].fleet;
    for (const level of SMART) {
      const m = hunt({ world: id, fleet: f, places: R.autoPlace(g, f, R.makeRng(21)) });
      const rng = R.makeRng(22);
      let guard = 0;
      while (!m.over && guard++ < 200) {
        const v = aiView(m), { heat } = heatMap(v);
        const s = chooseShot(v, level, rng);
        if (Math.max(...heat) > 0) assert.ok(heat[R.idx(g, s[0], s[1])] > 0 || v.me.board[R.idx(g, s[0], s[1])] !== R.K.UNKNOWN, `${id} ${level} ${s}`);
        shoot(m, s[0], s[1]);
      }
      assert.ok(m.over, `${id} ${level} finished`);
    }
  }
});

// ---------- powers ----------
const byMech = (mech) => Object.values(POWERS).find((p) => p.mech === mech && !p.boss).id;

test('powers that cost no shot are used at once by hard and brutal', () => {
  for (const mech of ['double', 'random', 'mines', 'decoy']) {
    for (const level of SMART) {
      const m = hunt({ fleet: FLEET, places: PLACES, power: byMech(mech) });
      const a = aiNext(aiView(m, true), level, R.makeRng(1));
      assert.equal(a.t, 'power', `${level} ${mech}`);
      assert.ok(R.act(m, 0, a).ok);
    }
  }
});

test('cloak and repair: kept for when the fleet is hurt', () => {
  const veil = byMech('veil');
  for (const level of SMART) {
    const m = hunt({ fleet: FLEET, places: PLACES, power: veil });
    assert.equal(aiNext(aiView(m, true), 'brutal', R.makeRng(1)).t, 'fire', 'brutal keeps the cloak while unhurt');
    // the enemy hits the biggest ship (seat 0's ketch, wherever it is)
    const big = m.players[0].ships[0].cells[0];
    m.turn = 1; m.shotsLeft = 1;
    assert.ok(R.act(m, 1, { t: 'fire', x: big[0], y: big[1] }).ok);
    const a = aiNext(aiView(m, true), level, R.makeRng(1));
    assert.equal(a.t, 'power', `${level} cloaks the hurt ship`);
  }
  const m = hunt({ fleet: FLEET, places: PLACES, power: byMech('repair') });
  const c = m.players[0].ships[1].cells[0];
  m.turn = 1; m.shotsLeft = 1;
  R.act(m, 1, { t: 'fire', x: c[0], y: c[1] });
  assert.equal(aiNext(aiView(m, true), 'brutal', R.makeRng(1)).t, 'power', 'repairs a hit ship');
});

test('scan powers look where the map is still open; fire patterns go where the ships are likely', () => {
  // a scan while hunting: aimed so its cells are all unknown
  const m = hunt({ fleet: FLEET, places: PLACES, power: 'fishfinder' });
  const g = R.makeGrid(worldById('brinewake'));
  const a = aiNext(aiView(m, true), 'brutal', R.makeRng(1));
  assert.equal(a.t, 'power');
  const cells = R.patternAt(m, 'sq3', a.x, a.y, 0);
  assert.equal(cells.length, 9, 'a full 3×3 inside the grid');
  // a plus of fire while chasing: over the cells round the open hit
  const f = hunt({ fleet: FLEET, places: PLACES, power: 'pearlburst' });
  assert.equal(shoot(f, 1, 2), 'hit'); // the cutter
  for (const level of SMART) {
    const b = aiNext(aiView(f, true), level, R.makeRng(1));
    assert.equal(b.t, 'power');
    const near = R.patternAt(f, 'plus', b.x, b.y, 0).filter(([x, y]) => Math.abs(x - 1) + Math.abs(y - 2) === 1);
    assert.ok(near.length >= 2, `${level} plus at ${b.x},${b.y} covers ${near.length} cells next to the hit`);
  }
  void g;
});

test('torpedo runs down the line with a sure target; chain goes next to a hit; count waits for the chase to end', () => {
  const t = hunt({ fleet: FLEET, places: PLACES, power: 'railtorpedo', world: 'brinewake' });
  // a scan mark: (2,2) is a seen ship cell (the cutter)
  t.players[0].board[R.idx(R.makeGrid(worldById('brinewake')), 2, 2)] = R.K.SEEN_SHIP;
  for (const x of [0, 1]) shoot(t, x, 6); // nothing to do with row 2
  const a = aiNext(aiView(t, true), 'brutal', R.makeRng(1));
  assert.equal(a.t, 'power');
  assert.ok((a.r === 0 && a.y === 2) || (a.r === 1 && a.x === 2), `torpedo along row 2 or column 2: ${JSON.stringify(a)}`);

  // a full bar stops charging, so the chain goes at once (on the likeliest cell); in a chase, next to the hit
  const c = hunt({ fleet: FLEET, places: PLACES, power: 'arcrelay' });
  assert.equal(aiNext(aiView(c, true), 'brutal', R.makeRng(1)).t, 'power');
  assert.equal(shoot(c, 2, 0), 'hit');
  const b = aiNext(aiView(c, true), 'brutal', R.makeRng(1));
  assert.equal(b.t, 'power', 'chasing: use the chain');
  assert.ok(Math.abs(b.x - 2) + Math.abs(b.y) === 1, `chain next to the hit: ${b.x},${b.y}`);

  const n = hunt({ fleet: FLEET, places: PLACES, power: 'lenscount' });
  assert.equal(aiNext(aiView(n, true), 'brutal', R.makeRng(1)).t, 'power', 'count while hunting');
  const n2 = hunt({ fleet: FLEET, places: PLACES, power: 'lenscount' });
  shoot(n2, 2, 0);
  assert.equal(aiNext(aiView(n2, true), 'brutal', R.makeRng(1)).t, 'fire', 'finish the ship before counting');
});

test('every power is a legal move for every level on its own world', () => {
  for (const p of Object.values(POWERS)) {
    if (p.boss) continue;
    for (const level of ALL) {
      const m = hunt({ fleet: FLEET, places: PLACES, power: p.id });
      shoot(m, 2, 0);
      const v = aiView(m, true);
      for (let i = 0; i < 6; i++) {
        const a = aiNext(v, level, R.makeRng(i + 1));
        if (a.t === 'power') { assert.ok(R.act(m, 0, a).ok, `${p.id} ${level} ${JSON.stringify(a)}`); break; }
      }
    }
  }
});

// ---------- fairness ----------
test('no peeking, powers too: two different hidden fleets with the same knowledge get the same move', () => {
  const other = [{ x: 4, y: 1, r: 1, f: 0 }, { x: 6, y: 3, r: 1, f: 0 }, { x: 2, y: 5, r: 0, f: 0 }, { x: 0, y: 2, r: 1, f: 0 }, { x: 0, y: 6, r: 1, f: 0 }, { x: 7, y: 7, r: 0, f: 0 }];
  const g = R.makeGrid(worldById('brinewake'));
  const a0 = R.checkFleet(g, FLEET, PLACES), b0 = R.checkFleet(g, FLEET, other);
  assert.ok(a0.ok && b0.ok);
  const setA = new Set(a0.cells.flat().map(key)), setB = new Set(b0.cells.flat().map(key));
  const both = [...setA].filter((c) => setB.has(c)).map((c) => c.split(',').map(Number));
  const none = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (!setA.has(key([x, y])) && !setB.has(key([x, y]))) none.push([x, y]);
  assert.ok(both.length >= 1 && none.length >= 6);
  const powers = [null, ...new Set(Object.values(POWERS).filter((p) => !p.boss).map((p) => p.mech))].map((mech) => (mech ? byMech(mech) : null));
  for (const power of powers) {
    const ma = hunt({ fleet: FLEET, places: PLACES, power }), mb = hunt({ fleet: FLEET, places: other, power });
    for (const [x, y] of [...none.slice(0, 5), both[0]]) { shoot(ma, x, y); shoot(mb, x, y); }
    const va = aiView(ma, true), vb = aiView(mb, true);
    assert.deepEqual(va.me.board, vb.me.board, 'same knowledge');
    assert.deepEqual(va.foe, vb.foe, 'same fleet list');
    for (const level of ALL) {
      for (const seed of [1, 2, 3]) assert.deepEqual(aiNext(va, level, R.makeRng(seed)), aiNext(vb, level, R.makeRng(seed)), `${power} ${level} ${seed}`);
    }
  }
});

// ---------- placement ----------
test('aiPlace gives a legal fleet on every world, at every level, with and without the gap rule', () => {
  for (const w of WORLDS) {
    const g = R.makeGrid(w);
    for (const touch of [true, false]) for (const level of ALL) {
      const fleet = w.factions[0].fleet;
      const p = aiPlace(g, fleet, level, R.makeRng(7), { touch, history: { heat: { '1,1': 1, '5,5': 0.5 }, games: 4 } });
      if (!p) { assert.equal(R.autoPlace(g, fleet, R.makeRng(7), { touch }), null, `${w.id} could fit`); continue; }
      assert.ok(R.checkFleet(g, fleet, p, touch).ok, `${w.id} ${level} ${touch}`);
    }
  }
});

test('recordShots + aiPlace: hard and brutal learn to keep off where you shoot first', () => {
  const history = {};
  // a player who always opens down the middle columns
  const opening = [];
  for (let y = 0; y < 8; y++) for (const x of [3, 4]) opening.push([x, y]);
  for (let n = 0; n < 4; n++) recordShots(history, [...opening, [0, 0], [7, 7]]);
  assert.equal(history.games, 4);
  assert.deepEqual(JSON.parse(JSON.stringify(history)), history, 'plain data');
  const g = R.makeGrid(worldById('brinewake')), fleet = FLEET;
  const inMiddle = (places) => R.checkFleet(g, fleet, places).cells.flat().filter(([x]) => x === 3 || x === 4).length;
  const count = (level) => { let s = 0; for (let i = 1; i <= 30; i++) s += inMiddle(aiPlace(g, fleet, level, R.makeRng(i), { history })); return s / 30; };
  const easy = count('easy'), hard = count('hard'), brutal = count('brutal');
  assert.ok(hard < easy - 0.5 && brutal < easy - 0.5, `middle cells: easy ${easy}, hard ${hard}, brutal ${brutal}`);
  // bad input is ignored
  assert.equal(recordShots(null, [[1, 1]]), null);
  const h2 = recordShots({}, [[1, 1], 'x', [2.5, 1], [1, 1]]);
  assert.deepEqual(Object.keys(h2.heat), ['1,1']);
});

// ---------- speed ----------
test('speed: brutal decides a move in a few milliseconds on a 12×12 grid', () => {
  let total = 0, moves = 0, worst = 0;
  for (const id of ['lighthouse', 'hivecrown', 'halo', 'wellspring']) {
    const w = worldById(id), g = R.makeGrid(w), f = w.factions[0].fleet;
    const m = hunt({ world: id, fleet: f, places: R.autoPlace(g, f, R.makeRng(31)), power: 'fishfinder' });
    const rng = R.makeRng(32);
    let guard = 0;
    while (!m.over && guard++ < 200) {
      const v = aiView(m, guard % 5 === 0);
      const t0 = performance.now();
      const a = aiNext(v, 'brutal', rng);
      const dt = performance.now() - t0;
      total += dt; moves++; worst = Math.max(worst, dt);
      if (a.t === 'fire') shoot(m, a.x, a.y); else assert.ok(R.act(m, 0, a).ok);
    }
  }
  const avg = total / moves;
  assert.ok(avg < 10, `average ${avg.toFixed(2)} ms`);
  assert.ok(worst < 60, `worst ${worst.toFixed(1)} ms`);
});
