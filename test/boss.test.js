// Bosses: armour, phases, healing, hatching, moving, the announced big power,
// how the tiers scale, the Gauntlet, and the rewards.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../public/js/rules.js';
import { K } from '../public/js/rules.js';
import { bossSetup, fitBossFleet, gauntletBoss, gauntletReward, MAX_TIER } from '../public/js/boss.js';
import { BOSSES, bossById } from '../public/js/data/bosses.js';
import { worldById, LEVELS } from '../public/js/data/worlds.js';
import { shipById } from '../public/js/data/ships.js';
import { aiNext } from '../public/js/ai.js';
import { newProgress, recordWin, hasBoss, stageOf, unlockedCaptains, worldOpen } from '../public/js/progress.js';
import { PLACES, FLEET, actFire, passTurn } from './helpers.js';

/** A boss match on Brinewake: the player's guild fleet against the Harbour Maw (placed by hand). */
function bossMatch(setupOver = {}, rules = {}) {
  const setup = { ...bossSetup('maw', 1), ...setupOver };
  const fleet = ['b_harbormaw', 'bobber'];
  const places = [{ x: 0, y: 0, r: 0, f: 0 }, { x: 7, y: 7, r: 0, f: 0 }];
  return R.createMatch({ world: 'brinewake', fleets: [FLEET, fleet], captains: [null, null], places: [PLACES, places], rules: { shots: 1, ...rules }, seed: 3, boss: { ...setup, fleet } });
}
// the Harbour Maw '.###./#####/.#.#.' at 0,0: cells (1,0)(2,0)(3,0) (0,1)..(4,1) (1,2)(3,2); armour on cells 2 → (3,0) and 6 → (2,1)

test('armoured cells take two hits', () => {
  const m = bossMatch({ power: null, regen: 0, spawn: null });
  let r = actFire(m, 0, 3, 0);
  assert.equal(r.events[0].res, 'dent');
  assert.equal(m.players[0].board[3], K.DENT);
  passTurn(m, 0);
  r = actFire(m, 0, 3, 0);
  assert.equal(r.events[0].res, 'hit');
  passTurn(m, 0);
  assert.equal(actFire(m, 0, 1, 0).events[0].res, 'hit', 'plain cells take one');
});

test('phase 2 at half damage: one more boss shot a turn; phases off: never', () => {
  for (const phases of [true, false]) {
    const m = bossMatch({ power: null, regen: 0, spawn: null, move: false }, { phases });
    const cells = [[1, 0], [2, 0], [0, 1], [1, 1], [3, 1], [4, 1]]; // 6 of the 12 hit points
    for (const [x, y] of cells) { actFire(m, 0, x, y); passTurn(m, 0); }
    assert.equal(m.boss.phase, phases ? 2 : 1);
    assert.equal(R.shotsFor(m, 1), phases ? 2 : 1);
  }
});

test('regen heals the newest hit every N boss turns, and the player sees it healed', () => {
  const m = bossMatch({ power: null, regen: 2, spawn: null });
  actFire(m, 0, 1, 0);
  assert.equal(m.players[0].board[1], K.HIT);
  passTurn(m, 0); // boss turn 1
  actFire(m, 0, 6, 6); // a miss
  passTurn(m, 0); // boss turn 2: heals
  assert.equal(m.players[1].ships[0].hp[0], 1);
  assert.equal(m.players[0].board[1], K.HEALED);
  assert.equal(actFire(m, 0, 1, 0).events[0].res, 'hit', 'it can be shot again');
});

test('spawn: new small creatures hatch (at most 4) away from known cells', () => {
  const m = bossMatch({ power: null, regen: 0, spawn: 'bobber', spawnEvery: 1 });
  for (let k = 0; k < 6; k++) { actFire(m, 0, 6 - (k % 3), 3 + Math.floor(k / 3)); passTurn(m, 0); }
  const spawned = m.players[1].ships.filter((s) => s.spawned);
  assert.equal(spawned.length, 4);
  for (const s of spawned) for (const [x, y] of s.cells) assert.ok(m.players[0].board[y * 8 + x] === K.UNKNOWN || m.players[0].board[y * 8 + x] === K.HIT || m.players[0].board[y * 8 + x] === K.SUNK, 'hatched where the player had not looked');
  assert.ok(R.viewFor(m, 0).foe.fleet.filter((s) => s.spawned).length === 4, 'the player is told about them');
});

test('move: in phase 2 the boss moves one untouched escort, once', () => {
  const m = bossMatch({ power: null, regen: 0, spawn: null, move: true });
  const before = JSON.stringify(m.players[1].ships[1].cells);
  m.boss.phase = 2;
  const r = actFire(m, 0, 6, 6);
  assert.ok(r.events.some((e) => e.k === 'moved'), 'the player is told');
  assert.ok(m.boss.moved);
  const after = m.players[1].ships[1].cells;
  assert.equal(after.length, 1);
  const [x, y] = after[0];
  assert.ok(R.isOpen(R.gridOf(m), x, y));
  assert.ok(!m.players[1].ships[0].cells.some(([a, b]) => a === x && b === y), 'not on the flagship');
  assert.equal(m.players[0].board[y * 8 + x], K.UNKNOWN, 'not where the player already looked');
  passTurn(m, 0); actFire(m, 0, 5, 6); passTurn(m, 0);
  assert.equal(JSON.stringify(m.players[1].ships[1].cells), JSON.stringify(after), 'only once');
  void before;
});

test('the big power: announced (with its cells) a turn ahead, then it fires there', () => {
  const m = bossMatch({ power: 'b_crossfire', every: 1, warn: 1, regen: 0, spawn: null });
  let r = actFire(m, 0, 6, 6);
  const warn = r.events.find((e) => e.k === 'warn');
  assert.ok(warn, 'a warning');
  assert.equal(warn.turns, 1);
  assert.equal(warn.cells.length >= 3, true);
  assert.deepEqual(R.viewFor(m, 0).boss.pending.cells, warn.cells, 'the player sees where');
  // the boss fires its normal shot, then on its next turn start the power lands
  const bossShot = R.act(m, 1, aiNext(R.viewFor(m, 1), 'easy', R.makeRng(1)));
  assert.ok(bossShot.ok);
  r = actFire(m, 0, 6, 5);
  const fired = r.events.filter((e) => e.k === 'shot' && e.by === 1);
  assert.ok(fired.length >= 3, 'it fired on the warned cells');
  for (const e of fired) assert.ok(warn.cells.some(([x, y]) => x === e.x && y === e.y));
});

test('the boss aims only from what it knows: the same knowledge gives the same warning', () => {
  const other = [{ x: 4, y: 0, r: 1, f: 0 }, { x: 6, y: 0, r: 1, f: 0 }, { x: 2, y: 4, r: 0, f: 0 }, { x: 0, y: 2, r: 1, f: 0 }, { x: 0, y: 6, r: 1, f: 0 }, { x: 6, y: 6, r: 0, f: 0 }];
  const mk = (places) => R.createMatch({ world: 'brinewake', fleets: [FLEET, ['b_harbormaw']], captains: [null, null], places: [places, [{ x: 1, y: 3, r: 0, f: 0 }]], rules: { shots: 1 }, seed: 11, boss: { ...bossSetup('maw', 1), power: 'b_starburst', every: 1 } });
  const a = mk(PLACES), b = mk(other);
  const wa = actFire(a, 0, 7, 7).events.find((e) => e.k === 'warn'), wb = actFire(b, 0, 7, 7).events.find((e) => e.k === 'warn');
  assert.deepEqual(wa.cells, wb.cells);
});

test('tiers scale up: smarter, more ships, more shots, faster power; scaling off stays at tier 1', () => {
  for (const b of BOSSES) {
    let prev = null;
    for (let t = 1; t <= 12; t++) {
      const s = bossSetup(b.id, t);
      assert.equal(s.tier, t);
      assert.equal(s.fleet[0], b.flagship);
      if (prev) {
        assert.ok(LEVELS.indexOf(s.level) >= LEVELS.indexOf(prev.level), `${b.id} t${t} level`);
        assert.ok(s.fleet.length >= prev.fleet.length);
        assert.ok(s.shotsBonus >= prev.shotsBonus && s.shotsBonus <= 2);
        assert.ok(s.every <= prev.every && s.every >= 2);
      }
      prev = s;
    }
    const off = bossSetup(b.id, 9, { scaling: false });
    assert.equal(off.tier, 1);
    assert.deepEqual(off.fleet, [b.flagship, ...b.escorts]);
  }
  assert.equal(bossSetup('maw', 999).tier, MAX_TIER);
  assert.equal(bossSetup('maw', 7).armorExtra, true);
  assert.throws(() => bossSetup('nobody', 1));
});

test('a boss fleet is trimmed to fit a small world, flagship always kept', () => {
  const s = fitBossFleet(bossSetup('maw', 12), (f) => f.length <= 3);
  assert.equal(s.fleet.length, 3);
  assert.equal(s.fleet[0], 'b_harbormaw');
  for (const b of BOSSES) {
    const g = R.makeGrid(worldById(b.world));
    const fit = fitBossFleet(bossSetup(b.id, 8), (f) => !!R.autoPlace(g, f, R.makeRng(2), { tries: 40 }));
    assert.ok(R.autoPlace(g, fit.fleet, R.makeRng(2), { tries: 40 }), `${b.id} fits`);
    assert.ok(shipById(b.flagship).size >= 10, `${b.id} flagship is big`);
  }
});

test('the Gauntlet goes round every boss, one tier harder each time; markers unlock every 3', () => {
  const seen = new Set();
  for (let n = 0; n < BOSSES.length; n++) { const g = gauntletBoss(n, 1); seen.add(g.boss.id); assert.equal(g.tier, n + 1); }
  assert.equal(seen.size, BOSSES.length);
  assert.equal(gauntletBoss(BOSSES.length, 1).boss.id, BOSSES[0].id);
  assert.equal(gauntletBoss(2, 5).tier, 7);
  assert.equal(gauntletReward(1), null);
  assert.equal(typeof gauntletReward(3), 'string');
});

test('campaign rewards: a boss win raises the tier, opens the next world and its captains', () => {
  const p = newProgress();
  assert.equal(stageOf(p, 0, 'every'), 'duel');
  assert.ok(!worldOpen(p, 1, 'every'));
  let got = recordWin(p, 'brinewake', 'duel', 'every', 20);
  assert.equal(got.world, null, 'the boss is still ahead');
  assert.equal(stageOf(p, 0, 'every'), 'boss');
  got = recordWin(p, 'brinewake', 'boss', 'every');
  assert.equal(p.tier, 1);
  assert.equal(got.world, 'kelpmarrow');
  assert.ok(worldOpen(p, 1, 'every'));
  // with bosses only on the last world, a duel win is enough
  const q = newProgress();
  assert.equal(hasBoss(0, 'last'), false);
  const g2 = recordWin(q, 'brinewake', 'duel', 'last', 30);
  assert.equal(g2.world, 'kelpmarrow');
  recordWin(q, 'kelpmarrow', 'duel', 'last', 30);
  assert.ok(unlockedCaptains(q, 'last').includes('coralie'), 'captains of a cleared world are free to use anywhere');
  assert.ok(!unlockedCaptains(newProgress(), 'last').includes('coralie'));
  assert.equal(bossById('maw').world, 'brinewake');
});

test('a boss fight is won by sinking the flagship (escorts left afloat do not matter)', () => {
  const m = bossMatch({ power: null, regen: 0, spawn: null, move: false }, { phases: false });
  const flag = [[1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [1, 2], [3, 2]];
  let r;
  for (const [x, y] of [...flag, [3, 0], [3, 1]]) { /* armour: cells 2 and 6 take two hits */ if (m.over) break; r = actFire(m, 0, x, y); passTurn(m, 0); }
  assert.ok(m.over, 'over');
  assert.equal(m.winner, 0);
  assert.equal(m.players[1].ships[1].sunk, false, 'the bobber escort is still afloat');
  assert.ok(r.events.some((e) => e.k === 'over' && e.winner === 0));
});

test('regrowth waits while you keep hitting the flagship', () => {
  const m = bossMatch({ power: null, regen: 1, spawn: null, move: false }, { phases: false });
  actFire(m, 0, 1, 0); passTurn(m, 0); // hit last turn: no mending on this boss turn
  assert.equal(m.players[1].ships[0].hp[0], 0, 'still open');
  actFire(m, 0, 1, 1); passTurn(m, 0);
  assert.equal(m.players[1].ships[0].hp.filter((h) => h <= 0).length, 2, 'kept under pressure');
  actFire(m, 0, 6, 6); passTurn(m, 0); // a miss: now it mends
  assert.equal(m.players[1].ships[0].hp.filter((h) => h <= 0).length, 1, 'one cell mended once you let up');
});

test('tier steps: no extra boss shot before tier 16; extra escorts are the smallest kind', () => {
  for (const b of BOSSES) {
    for (let t = 1; t < 16; t++) assert.equal(bossSetup(b.id, t).shotsBonus, 0, `${b.id} t${t}`);
    assert.equal(bossSetup(b.id, 16).shotsBonus, 1);
    const s = bossSetup(b.id, 9), extra = s.fleet.slice(1 + b.escorts.length);
    const smallest = Math.min(...b.escorts.map((id) => shipById(id).size));
    for (const id of extra) assert.ok(shipById(id).size <= Math.max(smallest, shipById(b.spawn || id).size), `${b.id} extra ${id}`);
  }
});
