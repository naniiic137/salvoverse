// Looks fixed for 0.4: icons that can be seen on navy, no joined letters, settings groups kept whole,
// the light theme's navy parts keep light text, and whole messages in the battle log.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ICON_NAMES, iconDots, PAL } from '../public/js/kit.js';
import { SETTINGS, SET_LAYOUT, cleanSettings } from '../public/js/settings.js';
import { shotTimes, PACE } from '../public/js/explain.js';

const css = readFileSync(new URL('../public/css/style.css', import.meta.url), 'utf8');
const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('every icon can be seen on the navy panels and buttons (arrows sit on light key caps)', () => {
  for (const name of ICON_NAMES) {
    if (['up', 'down', 'left', 'right'].includes(name)) continue;
    const dots = iconDots(name).flat().filter(Boolean);
    for (const bg of [PAL.navy, '#24345c']) {
      const seen = dots.filter((c) => contrast(c, bg) >= 2.2).length;
      assert.ok(seen >= dots.length * 0.3 && seen >= 12, `${name} on ${bg}: only ${seen} of ${dots.length} dots stand out`);
    }
  }
});

test('ligatures stay off on every element, whatever a font: shorthand says', () => {
  assert.match(css, /\*, \*::before, \*::after \{ font-variant-ligatures: none !important; font-feature-settings: 'liga' 0[^}]*!important/);
});

test('every setting stands once in the settings tabs, in whole groups', () => {
  const keys = Object.values(SET_LAYOUT).flat(2).flatMap(([title, ks]) => { assert.ok(title); return ks; });
  assert.deepEqual([...keys].sort(), SETTINGS.map((d) => d.key).filter((k) => k !== 'unlockAll').sort());
  for (const cols of Object.values(SET_LAYOUT)) assert.equal(cols.length, 2, 'two columns');
});

test('Computer speed Instant skips the crosshair, but Computer aim time still wins', () => {
  assert.equal(shotTimes({ aiSpeed: 0 }).aim, 0);
  assert.equal(shotTimes({ aiSpeed: 0, aimTime: 900 }).aim, 900);
  assert.equal(shotTimes({ aiSpeed: 500, aimTime: 0 }).aim, 0);
  assert.doesNotMatch(main, /S\.aiSpeed === 0 \? 0/);
});

test('the light theme keeps light text on the parts that stay navy', () => {
  const m = css.match(/:root\[data-theme="light"\] :is\(([^)]*)\) \{[^}]*--ink: #eef2ff;[^}]*--head: #ffd97a/);
  assert.ok(m);
  for (const part of ['.plate', '.btn', '.details', '.vstage', '.pcard', '.gw', '.log', '.fboard']) assert.ok(m[1].includes(part), part);
});

test('the top bar\'s backdrop never catches taps (it once covered the whole placement screen on phones)', () => {
  assert.match(css, /header\.top::before \{[^}]*pointer-events: none/);
  assert.doesNotMatch(css, /header\.top \{[^}]*position: static/);
});

test('settings saved by 0.3.0 keep their values, and every speed gives sane times with every timing row', () => {
  // what 0.3.0 stored (its keys and a non-default value for each kind of row that touches speed)
  const old = { pace: 'relaxed', aiSpeed: 900, animSpeed: 1.6, confirm: false, bigText: true, theme: 'dark' };
  const s = cleanSettings(old);
  for (const k of Object.keys(old)) assert.equal(s[k], old[k], k);
  for (const k of ['aimTime', 'wordTime', 'turnPause']) assert.equal(s[k], 'pace', `${k} follows Speed until it is changed`);
  for (const pace of Object.keys(PACE)) for (const aiSpeed of [0, 500, 900]) for (const aimTime of ['pace', 0, 900]) for (const wordTime of ['pace', 600, 1600]) for (const turnPause of ['pace', 0, 600]) {
    const t = shotTimes(cleanSettings({ pace, aiSpeed, aimTime, wordTime, turnPause }));
    for (const [k, v] of Object.entries(t)) assert.ok(Number.isFinite(v) && v >= 0 && v <= 4000, `${pace} ${k} ${v}`);
    if (aimTime !== 'pace') assert.equal(t.aim, aimTime);
  }
});
