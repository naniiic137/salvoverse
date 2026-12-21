// The computer captains: they finish games on every world at every level, use
// their powers, and never peek (the same knowledge always gives the same move,
// wherever the real ships are).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../public/js/rules.js';
import { aiNext, chooseShot, heatMap } from '../public/js/ai.js';
import { WORLDS, factionFleet } from '../public/js/data/worlds.js';
import { captainsOf } from '../public/js/data/captains.js';
import { smallMatch, FLEET, PLACES, actFire } from './helpers.js';

function play(world, levels, seed, rules = {}) {
  const g = R.makeGrid(world), rng = R.makeRng(seed);
  const caps = captainsOf(world.id);
  const f0 = factionFleet(world, caps[0].faction), f1 = factionFleet(world, caps[caps.length - 1].faction);
  const m = R.createMatch({ world: world.id, fleets: [f0, f1], captains: [caps[0].id, caps[caps.length - 1].id], places: [R.autoPlace(g, f0, rng), R.autoPlace(g, f1, rng)], rules, seed });
  const used = [0, 0];
  let guard = 0;
  while (!m.over && guard++ < 3000) {
    const a = aiNext(R.viewFor(m, m.turn), levels[m.turn], rng);
    assert.ok(a, 'the AI always has a move');
    if (a.t === 'power') used[m.turn]++;
    const res = R.act(m, m.turn, a);
    assert.ok(res.ok, `${world.id}: ${JSON.stringify(a)} → ${res.why}`);
  }
  return { m, used };
}

test('every level finishes a game on every world, and uses its powers', () => {
  let powers = 0;
  WORLDS.forEach((w, i) => {
    const lv = ['easy', 'normal', 'hard', 'brutal'];
    const { m, used } = play(w, [lv[i % 4], lv[(i + 1) % 4]], i + 1, { shots: i % 3 === 0 ? 'fleet' : 1 });
    assert.ok(m.over, `${w.id} ended`);
    powers += used[0] + used[1];
  });
  assert.ok(powers > WORLDS.length, `powers were used (${powers})`);
});

test('hard beats easy most of the time', () => {
  let hard = 0;
  for (let s = 1; s <= 12; s++) { const { m } = play(WORLDS[2], ['hard', 'easy'], s, { powers: false }); if (m.winner === 0) hard++; }
  assert.ok(hard >= 8, `hard won ${hard} of 12`);
});

test('no peeking: two different hidden fleets with the same knowledge get the same move', () => {
  const other = [{ x: 4, y: 1, r: 1, f: 0 }, { x: 6, y: 3, r: 1, f: 0 }, { x: 2, y: 5, r: 0, f: 0 }, { x: 0, y: 2, r: 1, f: 0 }, { x: 0, y: 6, r: 1, f: 0 }, { x: 7, y: 7, r: 0, f: 0 }];
  assert.ok(R.checkFleet(R.makeGrid(WORLDS[0]), FLEET, other).ok);
  const a = smallMatch({ places: [PLACES, PLACES] });
  const b = smallMatch({ places: [other, PLACES] });
  // the same misses on both (cells empty in both layouts)
  for (const [x, y] of [[7, 3], [5, 3], [3, 6]]) { actFire(a, 0, 7, 7 - (a.players[0].turns % 4)); actFire(b, 0, 7, 7 - (b.players[0].turns % 4)); actFire(a, 1, x, y); actFire(b, 1, x, y); }
  const va = R.viewFor(a, 1), vb = R.viewFor(b, 1);
  assert.deepEqual(va.me.board, vb.me.board, 'same knowledge');
  for (const level of ['easy', 'normal', 'hard', 'brutal']) {
    assert.deepEqual(aiNext(va, level, R.makeRng(9)), aiNext(vb, level, R.makeRng(9)), level);
  }
});

test('the AI only reads its view: a view with the enemy ships stripped out still works', () => {
  const m = smallMatch();
  actFire(m, 0, 7, 7);
  const v = R.viewFor(m, 1);
  assert.ok(!('ships' in v.foe), 'the view has no enemy ships to begin with');
  const frozen = JSON.parse(JSON.stringify(v));
  frozen.foe = { ...frozen.foe, ships: undefined };
  const s = chooseShot(frozen, 'brutal', R.makeRng(1));
  assert.ok(Array.isArray(s));
});

test('the heat map follows the hits', () => {
  const m = smallMatch({ rules: { shots: 2 } });
  actFire(m, 0, 7, 7); actFire(m, 0, 6, 7);
  actFire(m, 1, 1, 0); // a hit on the ketch
  const { heat, g } = heatMap(R.viewFor(m, 1));
  const best = heat.indexOf(Math.max(...heat));
  const bx = best % g.w, by = Math.floor(best / g.w);
  assert.ok(Math.abs(bx - 1) + Math.abs(by) === 1, `next to the hit, got ${bx},${by}`);
});
