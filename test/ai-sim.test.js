// The levels feel different: with fixed seeds, the average number of shots each level needs to sink a
// fleet goes down from easy to brutal, and brutal beats hard more often than not head to head.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../public/js/rules.js';
import { aiNext, aiPlace } from '../public/js/ai.js';
import { worldById, WORLDS } from '../public/js/data/worlds.js';
import { captainsOf } from '../public/js/data/captains.js';

const LEVELS = ['easy', 'normal', 'hard', 'brutal'];

/** The AI keeps firing at one hidden fleet (the other side never fires) → shots it needed. */
function solo(world, level, seed) {
  const w = worldById(world), g = R.makeGrid(w), fleet = w.factions[0].fleet;
  const places = R.autoPlace(g, fleet, R.makeRng(seed * 7 + 1));
  const m = R.createMatch({ world, fleets: [fleet, fleet], captains: [null, null], places: [places, places], rules: { shots: 1, powers: false }, seed });
  const rng = R.makeRng(seed);
  let shots = 0;
  while (!m.over && shots < 400) {
    m.turn = 1; m.shotsLeft = 1;
    const a = aiNext(R.viewFor(m, 1), level, rng);
    assert.ok(R.act(m, 1, a).ok);
    shots++;
  }
  return shots;
}

test('shots to win: easy > normal > hard > brutal over every world', () => {
  const worlds = WORLDS.map((w) => w.id), games = 12;
  const avg = {};
  for (const level of LEVELS) {
    let s = 0;
    for (const world of worlds) for (let i = 1; i <= games; i++) s += solo(world, level, i * 101);
    avg[level] = s / (worlds.length * games);
  }
  const msg = JSON.stringify(avg);
  assert.ok(avg.easy > avg.normal + 3, msg);
  assert.ok(avg.normal > avg.hard + 1, msg);
  assert.ok(avg.hard > avg.brutal + 1, msg);
});

test('head to head with powers: brutal beats hard, hard beats normal, more often than not', () => {
  const play = (world, a, b, seed) => {
    const w = worldById(world), g = R.makeGrid(w), caps = captainsOf(world), rng = R.makeRng(seed);
    const f0 = w.factions[0].fleet, f1 = w.factions[w.factions.length - 1].fleet;
    const swap = seed % 2, lv = swap ? [b, a] : [a, b];
    const m = R.createMatch({ world, fleets: [f0, f1], captains: [caps[0].id, caps[caps.length - 1].id], places: [aiPlace(g, f0, lv[0], rng), aiPlace(g, f1, lv[1], rng)], rules: { shots: 1 }, seed });
    let guard = 0;
    while (!m.over && guard++ < 3000) assert.ok(R.act(m, m.turn, aiNext(R.viewFor(m, m.turn), lv[m.turn], rng)).ok);
    return m.winner === (swap ? 1 : 0);
  };
  for (const [a, b] of [['brutal', 'hard'], ['hard', 'normal']]) {
    let won = 0, n = 0;
    for (const world of ['gullspire', 'tidewrack', 'lighthouse', 'orbit', 'driftcoil', 'hivecrown']) for (let s = 1; s <= 10; s++) { n++; if (play(world, a, b, s)) won++; }
    assert.ok(won > n / 2, `${a} won ${won} of ${n} against ${b}`);
  }
});
