// The "Game rules" panel every mode shares: each mode can change every match rule from its
// own screen, the chips sum the rules up truthfully, and the game-wide extras are real settings.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { panelRules, rulesSummary, PANEL_EXTRAS, RULE_GROUPS } from '../public/js/rulespanel.js';
import { MODES, SETTINGS, MODE_RULES, defaultRules, cleanModeRules, defaultSettings } from '../public/js/settings.js';
import { cleanRules } from '../public/js/rules.js';

const CORE = ['shots', 'extra', 'powers', 'charge', 'touch', 'hazards', 'first'];

test('every mode can change every match rule from its own panel', () => {
  for (const m of MODES) {
    const keys = panelRules(m).map((x) => x.def.key);
    for (const k of CORE) assert.ok(keys.includes(k), `${m}: ${k}`);
    // every rule of the panel sits in one of the sheet's groups
    for (const k of keys) assert.ok(RULE_GROUPS.some(([, , ks]) => ks.includes(k)), `${m}: ${k} has a group`);
  }
  assert.ok(panelRules('quick').some((x) => x.def.key === 'ai'), 'quick: bot level');
  assert.ok(panelRules('online').some((x) => x.def.key === 'timer'), 'online: turn timer');
  assert.ok(!panelRules('quick').some((x) => x.def.key === 'timer'), 'the timer is online only');
  for (const m of ['quick', 'hotseat', 'online']) assert.ok(panelRules(m).some((x) => x.def.key === 'fleet'), `${m}: fleet preset or my fleet`);
});

test('the extras in a panel are real game settings', () => {
  for (const [m, keys] of Object.entries(PANEL_EXTRAS)) {
    assert.ok(MODES.includes(m), m);
    for (const k of keys) assert.ok(SETTINGS.some((d) => d.key === k), `${m}: ${k}`);
  }
});

test('a rule changed in a panel is kept for that mode and reaches the match rules', () => {
  for (const m of MODES) {
    const r = { ...defaultRules(m), shots: 3, extra: true, powers: false, charge: 'fast', touch: false, hazards: false, first: 'random' };
    const kept = cleanModeRules(m, r);
    const match = cleanRules(kept);
    for (const k of CORE) assert.equal(match[k], r[k], `${m}.${k}`);
    // and not for the other modes
    for (const o of MODES) if (o !== m) assert.equal(cleanModeRules(o, undefined).shots, 1);
  }
  assert.equal(cleanRules(cleanModeRules('online', { timer: 60 })).timer, 60);
  assert.equal(cleanRules(cleanModeRules('quick', { timer: 60 })).timer, 0, 'no timer outside online');
});

test('the chips say what the rules are', () => {
  const S = defaultSettings();
  const text = (m, r) => rulesSummary(m, r, S).map((c) => c.text).join(' · ');
  assert.match(text('quick', defaultRules('quick')), /1 shot a turn · Powers on · Ships may touch · Hazards on · You start · Normal bot/);
  const r = { ...defaultRules('quick'), shots: 'fleet', extra: true, powers: false, touch: false, hazards: false, first: 1, ai: 'brutal', fleet: 'mine' };
  const t = text('quick', r);
  for (const w of ['One shot per ship', 'Extra shot on a hit', 'Powers off', 'Ships need a gap', 'Hazards off', 'They start', 'Brutal bot', 'My own fleet']) assert.ok(t.includes(w), w);
  assert.match(text('hotseat', { ...defaultRules('hotseat'), first: 1 }), /Player 2 starts/);
  assert.match(text('online', { ...defaultRules('online'), timer: 30 }), /30 s a shot/);
  assert.match(text('online', defaultRules('online')), /No timer/);
  assert.match(rulesSummary('quick', defaultRules('quick'), { ...S, aiSpeed: 0 }).map((c) => c.text).join(' '), /Bot speed: Instant/);
  assert.match(rulesSummary('campaign', defaultRules('campaign'), { ...S, campaignLevel: 1 }).map((c) => c.text).join(' '), /a step harder/);
  for (const m of MODES) for (const c of rulesSummary(m, defaultRules(m), S)) assert.ok(c.icon && c.text && c.key, `${m}: ${JSON.stringify(c)}`);
  assert.equal(MODE_RULES.filter((d) => d.key === 'timer').length, 1);
});

test('every mode\'s start screen shows the rules panel, and the pause menu shows the match rules (locked)', () => {
  const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
  // quick + same device (setupScreen), gauntlet, campaign (world card), online (lobby, host and guest), pause
  assert.match(main, /function setupScreen\(mode\)[\s\S]*?modeRules\(mode, rules[,)]/);
  assert.match(main, /function gauntletStart\(\)[\s\S]*?modeRules\('gauntlet', rules/);
  assert.match(main, /function worldCard\(i\)[\s\S]*?modeRules\('campaign', rulesFor\('campaign'\)\)/);
  assert.match(main, /function lobbyScreen\([\s\S]*?rulesPanel\(\{ mode: 'online'[\s\S]*?locked: true/);
  assert.match(main, /function pause\(\)[\s\S]*?rulesPanel\(\{ mode: rmode, rules: v\(\)\.rules, S, locked: true/);
  // the rules each mode starts its match with are that mode's own
  assert.match(main, /quickFlow\(w, rules, me, foe\)/);
  assert.match(main, /hotseatFlow\(w, rules, \[me, foe\]\)/);
  assert.match(main, /rules = rulesFor\('gauntlet'\)/);
  assert.match(main, /const rules = rulesFor\('campaign'\)/);
});
