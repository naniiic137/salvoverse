// The result screen: its Back button works by click, Esc and the controller's B (it is the screen's
// back button and calls back() with nothing extra: a click event once reached campaignScreen as a world
// number and broke it); no score table; each captain's numbers sit under that captain; the other side
// left, you right. (Clicked through for real in the hidden-Chrome checks: demo=backtest, demo=flow-play&back=1.)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
const result = main.slice(main.indexOf('function resultScreen('), main.indexOf('// Settings, how to play, fleet editor'));

test('Back on the result screen is the screen\'s back button, and calls back() alone', () => {
  assert.match(result, /const goBack = \(\) => back\(\);/);
  assert.match(result, /backB\.dataset\.back = '1';/);
  assert.match(result, /btn\(next\[0\], \(\) => next\[1\]\(\)/, 'Next gets no click event either');
  assert.match(result, /again \? btn\(online \? 'Rematch' : 'Play again', \(\) => again\(\)/, 'nor Play again');
  // Esc (and the controller's B, which sends Escape) presses the screen's [data-back] button
  assert.match(main, /else if \(e\.key === 'Escape'\) app\.querySelector\('\[data-back\]'\)\?\.click\(\);/);
  // the campaign map takes only a real world number
  assert.match(main, /let sel = Number\.isInteger\(focusWorld\) \? focusWorld/);
});

test('no score table; each captain\'s own numbers under them; the other side left, you right', () => {
  assert.doesNotMatch(result, /table\.stats/);
  for (const w of ['Shots', 'Hits', 'Aim', 'Powers used', 'Ships sunk']) assert.ok(result.includes(`'${w}'`), w);
  assert.match(result, /capCol\(left, 'foe'\)[\s\S]*capCol\(right, 'me'\)/);
  assert.match(result, /const left = 1, right = 0;/);
  // the final boards come straight after the title, before the buttons
  assert.ok(result.indexOf('div.rmain') < result.indexOf('buttons,'), 'boards before the buttons');
});
