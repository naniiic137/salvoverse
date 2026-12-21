// Settings and saved progress: every setting has words and a sane default, bad
// saved values fall back, each mode keeps its own rules, and progress cleans up.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SETTINGS, MODE_RULES, MODES, defaultSettings, defaultRules, cleanSettings, cleanModeRules, nextChoice, choiceLabel } from '../public/js/settings.js';
import { cleanProgress, newProgress, fleetFits, hasBoss, worldCleared, stageOf } from '../public/js/progress.js';
import { cleanRules } from '../public/js/rules.js';
import { WORLDS } from '../public/js/data/worlds.js';

test('every setting has a label, a description and a valid default', () => {
  const keys = new Set();
  for (const d of [...SETTINGS, ...MODE_RULES]) {
    assert.ok(d.label && d.desc && d.desc.length > 15, d.key);
    if (!d.modes) { assert.ok(!keys.has(d.key), `${d.key} once`); keys.add(d.key); }
    if (d.type === 'choice') assert.ok(d.choices.some(([c]) => c === d.def), `${d.key} default is a choice`);
    else assert.equal(typeof d.def, 'boolean');
  }
  for (const k of ['sound', 'volume', 'anim', 'animSpeed', 'markers', 'labels', 'confirm', 'aiSpeed', 'theme', 'bigText', 'hideScreen', 'worldCaptainsOnly', 'bossScaling', 'bossStartTier', 'bossFrequency', 'bossPhases', 'bossWarn', 'unlockAll']) assert.ok(keys.has(k), `setting ${k}`);
  assert.equal(defaultSettings().worldCaptainsOnly, true, 'campaign uses the world\'s own captains by default');
});

test('bad saved settings fall back to defaults; unknown keys are dropped', () => {
  const s = cleanSettings({ sound: 'loud', volume: 7, theme: 'light', nope: 1, bossStartTier: 5 });
  assert.equal(s.sound, true); assert.equal(s.volume, 50); assert.equal(s.theme, 'light'); assert.equal(s.bossStartTier, 5);
  assert.ok(!('nope' in s));
  assert.deepEqual(cleanSettings(null), defaultSettings());
});

test('each mode has its own rules, and they are valid match rules', () => {
  for (const m of MODES) {
    const r = defaultRules(m);
    assert.ok('shots' in r && 'powers' in r);
    const clean = cleanRules(r);
    for (const k of Object.keys(clean)) if (k in r) assert.equal(clean[k], r[k], `${m}.${k}`);
  }
  assert.ok('ai' in defaultRules('quick') && !('ai' in defaultRules('campaign')));
  assert.ok('fleet' in defaultRules('online'));
  assert.equal(cleanModeRules('quick', { shots: 3, ai: 'brutal' }).shots, 3);
  assert.equal(cleanModeRules('quick', { ai: 'godlike' }).ai, 'normal');
  assert.equal(cleanModeRules('campaign', { ai: 'brutal' }).ai, undefined);
});

test('choices step round in both directions; labels read well', () => {
  const vol = SETTINGS.find((d) => d.key === 'volume');
  assert.equal(nextChoice(vol, 100), 25);
  assert.equal(nextChoice(vol, 25, -1), 100);
  assert.equal(nextChoice(SETTINGS[0], true), false);
  assert.equal(choiceLabel(SETTINGS[0], false), 'Off');
  assert.equal(choiceLabel(vol, 80), 'High');
});

test('saved progress is cleaned; boss frequency decides which worlds have a boss', () => {
  const p = cleanProgress({ worlds: { brinewake: { duel: true, boss: 'yes', best: -3 }, mars: { duel: true } }, tier: -1, markers: ['flame', 'evil'], fleet: ['bobber', 'b_hivecrown', 'x'], nick: 'x'.repeat(40) });
  assert.deepEqual(p.worlds, { brinewake: { duel: true, boss: false, best: 0 } });
  assert.equal(p.tier, 0);
  assert.deepEqual(p.markers.sort(), ['classic', 'flame', 'safe']);
  assert.deepEqual(p.fleet, ['bobber']);
  assert.equal(p.nick.length, 16);
  assert.deepEqual(cleanProgress('garbage'), newProgress());
  const n = WORLDS.length;
  assert.equal(WORLDS.filter((_, i) => hasBoss(i, 'every')).length, n);
  assert.equal(WORLDS.filter((_, i) => hasBoss(i, 'off')).length, 0);
  assert.deepEqual(WORLDS.map((_, i) => i).filter((i) => hasBoss(i, 'last')), [n - 1]);
  assert.ok(hasBoss(1, 'every2') && !hasBoss(0, 'every2'));
  assert.ok(worldCleared(p, 0, 'off') && !worldCleared(p, 0, 'every'));
  assert.equal(stageOf(p, 0, 'every'), 'boss');
});

test('a custom fleet must fit the world', () => {
  assert.ok(fleetFits(['bobber', 'reedskiff'], 64));
  assert.ok(!fleetFits([], 64));
  assert.ok(!fleetFits(Array(13).fill('bobber'), 144));
  assert.ok(!fleetFits(['lampfort', 'lampfort', 'lampfort'], 64));
});
