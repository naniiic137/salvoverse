// The explanations: every power has a plain sentence, a how-to line and a small
// diagram; charge reads as words; power results are spelled out; every hazard in
// every world is explained; the tutorial runs in order; Calm is the default speed.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POWERS, powerById } from '../public/js/data/powers.js';
import { WORLDS } from '../public/js/data/worlds.js';
import { CAPTAINS } from '../public/js/data/captains.js';
import { powerSentence, powerHow, powerDiagram, MECH_INFO, chargeInfo, powerResult, HAZARDS, hazardsIn, PACE, paceOf, TEXT_CPS, TUTORIAL, createCoach, TUTORIAL_MATCH, turnBanner, LESSONS, MARKER_LEGEND } from '../public/js/explain.js';
import { defaultSettings, SETTINGS } from '../public/js/settings.js';
import { cleanProgress, firstTime, newProgress } from '../public/js/progress.js';
import { createMatch, act, makeGrid, autoPlace, makeRng, fleetFor } from '../public/js/rules.js';

test('every power has a power card: icon, plain sentence, how-to line', () => {
  for (const pw of Object.values(POWERS)) {
    assert.ok(MECH_INFO[pw.mech], `${pw.id} has a known mechanic`);
    const s = powerSentence(pw);
    assert.ok(s.length > 15 && s.length < 140, `${pw.id}: one short sentence`);
    assert.doesNotMatch(s, /undefined|NaN/, pw.id);
    assert.ok(powerHow(pw).length > 10, pw.id);
  }
});

test('every power has an animated diagram that stays inside its little grid', () => {
  for (const pw of Object.values(POWERS)) {
    const d = powerDiagram(pw);
    assert.ok(d.w >= 3 && d.h >= 3 && d.w <= 8 && d.h <= 6, pw.id);
    assert.ok(d.frames.length >= 2, `${pw.id} animates`);
    for (const f of d.frames) for (const [x, y, mark] of f) {
      assert.ok(x >= 0 && y >= 0 && x < d.w && y < d.h, `${pw.id} cell ${x},${y} inside`);
      assert.equal(typeof mark, 'string');
    }
    const last = d.frames[d.frames.length - 1];
    assert.ok(last.length > 0, `${pw.id} shows what it touched`);
  }
  // the fire/scan diagrams show exactly the pattern's size (when it fits the little grid)
  const plus = powerDiagram(powerById('pearlburst'));
  assert.equal(plus.frames[2].length, 5);
  assert.equal(powerDiagram(powerById('fishfinder')).frames[2].length, 9);
  assert.equal(powerDiagram(powerById('prismglimpse')).frames[2].length, 13);
});

test('charge reads as words: ready, resting, charging with a turn estimate, off', () => {
  assert.equal(chargeInfo({ power: 'fishfinder', charge: 5, need: 5, cool: 0 }, { powers: true }).state, 'ready');
  const c = chargeInfo({ power: 'fishfinder', charge: 1, need: 5, cool: 0 }, { powers: true }, 1);
  assert.equal(c.state, 'charging'); assert.equal(c.turns, 4); assert.match(c.text, /about 4 turns/);
  assert.equal(chargeInfo({ power: 'fishfinder', charge: 1, need: 5, cool: 0 }, { powers: true }, 3).turns, 2);
  assert.match(chargeInfo({ power: 'fishfinder', charge: 0, need: 5, cool: 2 }, { powers: true }).text, /2 turns/);
  assert.equal(chargeInfo({ power: 'fishfinder', charge: 5, need: 5 }, { powers: false }).state, 'off');
  assert.equal(chargeInfo({ power: null }, {}).state, 'none');
});

test('what a power did is spelled out, for you and for the enemy', () => {
  // a real match: every captain power, used at the middle of the board on turn one
  for (const cap of CAPTAINS) {
    const pw = powerById(cap.power);
    const w = WORLDS.find((x) => x.id === cap.world), g = makeGrid(w), rng = makeRng(3);
    const fleets = [fleetFor(w.id, cap.id, 0), fleetFor(w.id, cap.id, 1)];
    const places = fleets.map((f) => autoPlace(g, f, rng));
    const m = createMatch({ world: w.id, fleets, captains: [cap.id, cap.id], places, rules: { shots: 1, charge: 'fast' }, seed: 5 });
    m.players[0].charge = 99;
    if (pw.mech === 'repair') m.players[0].ships[0].hp[0] = 0;
    let x = Math.floor(g.w / 2), y = Math.floor(g.h / 2);
    while (g.ch[y * g.w + x] !== '.') x = (x + 1) % g.w;
    const r = act(m, 0, { t: 'power', x, y, r: 0 });
    assert.ok(r.ok, `${pw.id}: ${r.why}`);
    const mine = powerResult(r.events, { mine: true }), theirs = powerResult(r.events, { mine: false, user: 'Vex' });
    assert.ok(mine.length > 10 && theirs.length > 10, pw.id);
    assert.doesNotMatch(mine + theirs, /undefined|NaN/, pw.id);
  }
  const ev = [{ k: 'power', id: 'fishfinder' }, { k: 'reveal', cells: [[1, 1, 1], [2, 1, 1], [3, 3, 0]] }];
  assert.match(powerResult(ev), /found 2 ship parts/);
});

test('every hazard in every world has a plain explanation; the legend covers the markers', () => {
  const found = new Set();
  for (const w of WORLDS) for (const id of hazardsIn(w)) { found.add(id); assert.ok(HAZARDS[id]?.text.length > 30, `${w.id}: ${id}`); }
  for (const id of ['rocks', 'asteroids', 'holes', 'fog', 'currents', 'wells', 'wrap']) assert.ok(found.has(id), `${id} appears somewhere`);
  assert.deepEqual(hazardsIn(WORLDS[0]), []);
  assert.deepEqual(hazardsIn(WORLDS.find((w) => w.id === 'hivecrown')), ['asteroids', 'fog', 'wrap']);
  assert.ok(MARKER_LEGEND.length >= 6);
  for (const id of Object.keys(LESSONS)) assert.ok(WORLDS.some((w) => w.id === id), id);
});

test('the tutorial runs in order, each step once, from placing to winning', () => {
  const coach = createCoach();
  assert.equal(coach.on('battle-start'), null, 'nothing before the hello');
  assert.equal(coach.on('place-start').id, 'hello');
  assert.equal(coach.on('place-start'), null, 'once only');
  assert.equal(coach.on('place-done').id, 'ready');
  assert.equal(coach.on('battle-start').id, 'fire');
  assert.equal(coach.on('my-miss').id, 'miss');
  assert.equal(coach.on('my-miss'), null);
  assert.equal(coach.on('my-hit').id, 'hit');
  assert.equal(coach.on('their-turn').id, 'theirs');
  assert.equal(coach.on('power-used'), null, 'not before the power step');
  assert.equal(coach.on('power-ready').id, 'power');
  assert.equal(coach.on('power-used').id, 'powered');
  assert.equal(coach.on('my-sunk').id, 'sunk');
  assert.equal(coach.on('win').id, 'win');
  for (const s of TUTORIAL) assert.ok(s.lines.every((l) => l.length > 5 && l.length < 160), s.id);
  // the tutorial captain's power is a scan the steps talk about, and the rival fleet is small
  const cap = CAPTAINS.find((c) => c.id === TUTORIAL_MATCH.captain);
  assert.equal(cap.power, 'fishfinder');
  assert.ok(TUTORIAL_MATCH.rivalFleet.length <= 4);
});

test('Speed: Calm is the default and slower than Normal, which is slower than Fast', () => {
  const d = defaultSettings();
  assert.equal(d.pace, 'calm');
  assert.equal(paceOf(d), PACE.calm);
  for (const k of ['aim', 'beat', 'think', 'banner']) assert.ok(PACE.calm[k] > PACE.normal[k] && PACE.normal[k] > PACE.fast[k], k);
  assert.equal(paceOf({ pace: 'nope' }), PACE.calm);
  assert.ok(TEXT_CPS[d.textSpeed] > 0);
  for (const k of ['hints', 'tutorial', 'textSpeed', 'motion', 'pixelFilter', 'controlHints', 'battleCaptains']) assert.ok(SETTINGS.some((s) => s.key === k), k);
  assert.equal(d.motion, 'gentle');
});

test('turn banners say whose turn it is and where to look', () => {
  assert.equal(turnBanner({ mine: true }).big, 'Your turn');
  assert.match(turnBanner({ mine: false, foeName: 'Vex' }).small, /Vex is aiming at your fleet/);
  assert.equal(turnBanner({ over: true, won: true }).big, 'Victory!');
});

test('explanations are shown once each, and that is saved', () => {
  const p = newProgress();
  assert.ok(firstTime(p, 'haz:fog'));
  assert.ok(!firstTime(p, 'haz:fog'));
  const back = cleanProgress(JSON.parse(JSON.stringify({ ...p, tutorial: true, seen: [...p.seen, '<bad>', 5] })));
  assert.deepEqual(back.seen, ['haz:fog']);
  assert.equal(back.tutorial, true);
});
