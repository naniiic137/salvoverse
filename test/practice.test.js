// Practice: its options never touch real progress, any captain can use any power,
// hazards can be taken out one by one, the cheats do what they say, and
// "Unlock everything" is only a switch: turning it off brings the earned state back.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRACTICE, practiceDefaults, cleanPractice, practiceWorld, applyCheats, extraShips } from '../public/js/practice.js';
import { POWERS } from '../public/js/data/powers.js';
import { CAPTAINS } from '../public/js/data/captains.js';
import { WORLDS, worldById } from '../public/js/data/worlds.js';
import { newProgress, cleanProgress, unlockedCaptains, worldOpen } from '../public/js/progress.js';
import { createMatch, act, autoPlace, makeGrid, makeRng, fleetFor, viewFor } from '../public/js/rules.js';
import { hazardsIn } from '../public/js/explain.js';

function practiceMatch(cfg, captain = 'ottoline') {
  const w = practiceWorld(cfg), base = worldById(w.base), g = makeGrid(w), rng = makeRng(9);
  const fleets = [fleetFor(base.id, captain, 0), fleetFor(base.id, captain, 1)];
  const places = fleets.map((f) => autoPlace(g, f, rng));
  return createMatch({ world: w.id, fleets, captains: [captain, captain], places, rules: { shots: 1 }, seed: 3 });
}

test('practice options are their own: cleaned, and never part of the real progress', () => {
  const d = practiceDefaults();
  for (const o of PRACTICE) assert.ok(o.label && o.desc, o.key);
  assert.equal(cleanPractice({ world: 'mars', shots: 99, xray: 'yes' }).world, d.world);
  assert.equal(cleanPractice({ shots: 'free' }).shots, 'free');
  // a full practice battle with every cheat on leaves the progress object exactly as it was
  const p = newProgress(), before = JSON.stringify(p);
  const cfg = { ...d, charge: true, god: true, xray: true, shots: 'free', power: 'warpshot' };
  const m = practiceMatch(cfg);
  for (let k = 0; k < 20 && !m.over; k++) { applyCheats(m, cfg); const v = viewFor(m, 0); const free = v.me.board.findIndex((c) => c === 0); if (free < 0) break; act(m, 0, { t: 'fire', x: free % v.w, y: Math.floor(free / v.w) }); }
  assert.equal(JSON.stringify(p), before);
  // saved practice options come back from storage, the rest of progress is untouched by them
  const back = cleanProgress({ ...p, practice: { xray: true } });
  assert.deepEqual(back.practice, { xray: true });
  assert.deepEqual(back.worlds, {});
});

test('any captain can use any power in practice', () => {
  const caps = [CAPTAINS[0].id, CAPTAINS[CAPTAINS.length - 1].id];
  for (const pw of Object.values(POWERS).filter((q) => !q.boss)) for (const cap of caps) {
    const cfg = { ...practiceDefaults(), power: pw.id, charge: true };
    const m = practiceMatch(cfg, cap);
    if (pw.mech === 'repair') m.players[0].ships[0].hp[0] = 0;
    applyCheats(m, cfg);
    assert.equal(m.players[0].power, pw.id);
    const r = act(m, 0, { t: 'power', x: 3, y: 3, r: 0 });
    assert.ok(r.ok, `${cap} with ${pw.id}: ${r.why}`);
  }
});

test('hazards come out one by one; extra ships; god mode only dents', () => {
  const hive = { ...practiceDefaults(), world: 'hivecrown' };
  assert.deepEqual(hazardsIn(practiceWorld(hive)), ['asteroids', 'fog', 'wrap']);
  assert.deepEqual(hazardsIn(practiceWorld({ ...hive, hz_fog: false })), ['asteroids', 'wrap']);
  assert.deepEqual(hazardsIn(practiceWorld({ ...hive, hz_rocks: false, hz_wrap: false })), ['fog']);
  assert.deepEqual(hazardsIn(practiceWorld({ ...practiceDefaults(), world: 'wellspring', hz_wells: false })), []);
  assert.equal(extraShips(WORLDS[0], 3).length, 3);
  const cfg = { ...practiceDefaults(), god: true };
  const m = practiceMatch(cfg);
  applyCheats(m, cfg);
  const [x, y] = m.players[0].ships[0].cells[0];
  m.turn = 1; m.shotsLeft = 1;
  const r = act(m, 1, { t: 'fire', x, y });
  assert.equal(r.events[0].res, 'dent');
  assert.ok(!m.players[0].ships[0].sunk);
});

test('"Unlock everything" is a switch: the earned state is kept and comes back', () => {
  const p = newProgress();
  const earned = unlockedCaptains(p, 'every', false);
  assert.ok(unlockedCaptains(p, 'every', true).length === CAPTAINS.length);
  assert.ok(worldOpen(p, WORLDS.length - 1, 'every', true));
  // switching back off: nothing was written into progress
  assert.deepEqual(unlockedCaptains(p, 'every', false), earned);
  assert.ok(!worldOpen(p, WORLDS.length - 1, 'every', false));
});
