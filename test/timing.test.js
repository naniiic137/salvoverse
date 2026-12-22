// Shot timing (owner 22/12: "gameplay feels a bit slow"): the default Speed is snappier but every
// beat is still there, the old pace is kept as Relaxed, there is a Rapid one, and the computer's
// aim, the HIT!/MISS words and the pause between turns can each be set on their own (FULL CONTROL).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PACE, shotTimes } from '../public/js/explain.js';
import { SETTINGS, defaultSettings, cleanSettings } from '../public/js/settings.js';

// one exchange vs the computer at 1 shot a turn (main.js play + aiTurn): your shot's beat, the hand-over,
// the computer thinks, aims and fires, its beat, then your turn
const exchange = (t) => t.beat + t.turn + 60 + t.think + t.aim + t.beat;

test('Speeds run from Relaxed (the old Calm) to Rapid, each beat shorter than the one before', () => {
  const order = ['relaxed', 'calm', 'normal', 'fast', 'rapid'];
  assert.deepEqual(SETTINGS.find((d) => d.key === 'pace').choices.map(([k]) => k), order);
  for (let i = 1; i < order.length; i++) for (const k of ['aim', 'beat', 'think', 'banner', 'float']) assert.ok(PACE[order[i - 1]][k] > PACE[order[i]][k], `${order[i]}.${k}`);
  assert.deepEqual({ ...PACE.relaxed, label: '' }, { label: '', aim: 650, beat: 900, think: 900, banner: 1400, float: 1300 }, 'Relaxed keeps the 0.3.0 Calm timings');
});

test('the default is noticeably snappier than 0.3.0 but still readable', () => {
  const now = shotTimes(defaultSettings()), was = shotTimes({ ...defaultSettings(), pace: 'relaxed' });
  assert.ok(exchange(now) <= exchange(was) * 0.7, `${exchange(now)} vs ${exchange(was)}`);
  assert.ok(now.float >= 1000, 'HIT!/MISS stays up a second');
  assert.ok(now.aim >= 400 && now.beat >= 500, 'you still see where the computer aims and each splash');
});

test('Animation speed, Computer speed and the fine-tune rows each change only their own beat', () => {
  const d = defaultSettings(), base = shotTimes(d);
  assert.equal(shotTimes({ ...d, animSpeed: 2 }).beat, base.beat / 2);
  assert.equal(shotTimes({ ...d, aiSpeed: 0 }).think, 60);
  assert.ok(shotTimes({ ...d, aiSpeed: 900 }).think > base.think);
  assert.deepEqual(shotTimes({ ...d, aimTime: 0 }), { ...base, aim: 0 });
  assert.deepEqual(shotTimes({ ...d, wordTime: 1600 }), { ...base, float: 1600 });
  assert.deepEqual(shotTimes({ ...d, turnPause: 0 }), { ...base, turn: 0 });
  assert.equal(base.turn, base.beat * 0.3, 'Same as Speed follows the beat');
  for (const k of ['aimTime', 'wordTime', 'turnPause']) {
    const row = SETTINGS.find((s) => s.key === k);
    assert.equal(row.group, 'Play'); assert.equal(row.def, 'pace'); assert.equal(d[k], 'pace');
    assert.equal(cleanSettings({ [k]: 12345 })[k], 'pace', 'a bad saved value falls back');
  }
});
