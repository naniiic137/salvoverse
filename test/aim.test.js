// Online live aim: the server checks 'aim' messages and relays them only to the
// other seat during a battle (never stored, never echoed, its own small budget);
// the page sends at most 10 a second and only changes; their reticle glides and fades;
// an older page that does not know 'aim' just ignores it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../rooms/src/room.js';
import { PLACES } from './helpers.js';
import { createAimThrottle, aimTween, aimAlpha, createRemoteAim } from '../public/js/aim.js';
import { drawRemote } from '../public/js/board.js';
import { SETTINGS, defaultSettings } from '../public/js/settings.js';

let ids = 0;
const makeId = () => `aim${(++ids).toString(16).padStart(21, '0')}`;
const seed = () => 7;
function battleRoom() {
  const room = R.newRoom('AIMED', 0);
  R.join(room, '', 0, makeId, 'Ann'); R.join(room, '', 0, makeId, 'Bob');
  R.message(room, 0, { t: 'set', world: 'brinewake', rules: { shots: 1 }, fleet: null }, 0, seed);
  R.message(room, 0, { t: 'ready', on: true }, 0, seed); R.message(room, 1, { t: 'ready', on: true }, 0, seed);
  R.message(room, 0, { t: 'fleet', captain: 'ottoline', places: PLACES }, 0, seed);
  R.message(room, 1, { t: 'fleet', captain: 'hollis', places: PLACES }, 0, seed);
  return room;
}

test('server: aim messages are checked, relayed only to the other seat, only in battle, never stored', () => {
  assert.deepEqual(R.parse(JSON.stringify({ t: 'aim', cell: 5, x: 'junk' })).msg, { t: 'aim', cell: 5 });
  assert.deepEqual(R.parse(JSON.stringify({ t: 'aim', cell: null })).msg, { t: 'aim', cell: null });
  assert.deepEqual(R.parse(JSON.stringify({ t: 'aim', cell: 9, area: [9, 10, 10] })).msg, { t: 'aim', cell: 9, area: [9, 10] });
  for (const bad of [{ t: 'aim' }, { t: 'aim', cell: -1 }, { t: 'aim', cell: 1.5 }, { t: 'aim', cell: '3' }, { t: 'aim', cell: 1, area: 'x' }, { t: 'aim', cell: 1, area: Array(41).fill(1) }, { t: 'aim', cell: 1, area: [99999] }]) assert.equal(R.parse(JSON.stringify(bad)).ok, false, JSON.stringify(bad));
  // in the lobby nothing is relayed
  const lobby = R.newRoom('LOBBY', 0);
  R.join(lobby, '', 0, makeId, 'A'); R.join(lobby, '', 0, makeId, 'B');
  assert.deepEqual(R.message(lobby, 0, { t: 'aim', cell: 3 }, 0, seed).out, []);
  const room = battleRoom();
  const before = JSON.stringify(room);
  const res = R.message(room, 0, { t: 'aim', cell: 12, area: [12, 13] }, 0, seed);
  assert.deepEqual(res.out, [{ to: 1, msg: { t: 'aim', cell: 12, area: [12, 13] } }], 'only the other seat, nothing back to the sender');
  assert.equal(res.save, false);
  assert.equal(JSON.stringify(room), before, 'nothing about the aim is kept in the room');
  // a cell outside this world's grid (8×8 = 64 cells) is dropped
  assert.deepEqual(R.message(room, 1, { t: 'aim', cell: 64 }, 0, seed).out, []);
  assert.deepEqual(R.message(room, 1, { t: 'aim', cell: 1, area: [70] }, 0, seed).out, []);
  assert.deepEqual(R.message(room, 1, { t: 'aim', cell: null }, 0, seed).out, [{ to: 0, msg: { t: 'aim', cell: null } }]);
});

test('server: aim has its own budget of about 10 a second', () => {
  const lim = R.createAimLimiter();
  let ok = 0;
  for (let k = 0; k < 40; k++) if (lim.take(0) === 'ok') ok++;
  assert.equal(ok, 12, 'a short burst, then dropped');
  assert.equal(lim.take(1000), 'ok', 'refills');
});

test('page: sends at most every 100 ms, only changes, and nothing once switched off', () => {
  let t = 0; const sent = [], timers = [];
  const tx = createAimThrottle((m) => sent.push(m), { now: () => t, schedule: (fn, ms) => { timers.push({ fn, at: t + ms }); return timers.length; }, cancel: () => {} });
  const run = () => { for (const x of timers.splice(0)) if (x.at <= t) x.fn(); else timers.push(x); };
  tx.update(5); assert.deepEqual(sent, [{ t: 'aim', cell: 5 }]);
  tx.update(5); assert.equal(sent.length, 1, 'no change, nothing sent');
  t = 20; tx.update(6); tx.update(7); assert.equal(sent.length, 1, 'waits for the gap');
  t = 100; run(); assert.deepEqual(sent[1], { t: 'aim', cell: 7 }, 'only the newest after the gap');
  t = 300; tx.update(7, [7, 8, 9]); assert.deepEqual(sent[2], { t: 'aim', cell: 7, area: [7, 8, 9] });
  t = 500; tx.update(null); assert.deepEqual(sent[3], { t: 'aim', cell: null });
  t = 700; tx.update(3); tx.stop(); assert.deepEqual(sent.at(-1), { t: 'aim', cell: null }, 'stopping says "left the grid"');
  const n = sent.length; t = 900; tx.update(4); run(); assert.equal(sent.length, n, 'off means off');
  // in 1 second of wild pointing, at most ~10 go out
  t = 0; const many = []; const timers2 = [];
  const tx2 = createAimThrottle((m) => many.push(m), { now: () => t, schedule: (fn, ms) => { timers2.push({ fn, at: t + ms }); return timers2.length; }, cancel: () => {} });
  for (t = 0; t <= 1000; t += 5) { tx2.update(t % 64); for (const x of timers2.splice(0)) if (x.at <= t) x.fn(); else timers2.push(x); }
  assert.ok(many.length <= 11, `${many.length} sent`);
});

test('their reticle glides between cells, fades after 1.5 s idle, and draws without blocking anything', () => {
  assert.deepEqual(aimTween([0, 0], [2, 0], 0, 100), [0, 0]);
  assert.deepEqual(aimTween([0, 0], [2, 0], 200, 100), [2, 0]);
  const mid = aimTween([0, 0], [2, 0], 50, 100); assert.ok(mid[0] > 0 && mid[0] < 2);
  assert.equal(aimAlpha(0), 1); assert.equal(aimAlpha(1500), 0); assert.ok(aimAlpha(1250) > 0 && aimAlpha(1250) < 1);
  const ra = createRemoteAim();
  ra.got({ t: 'aim', cell: 10, area: [10, 11] }, 8, 0);
  const a = ra.at(0); assert.deepEqual(a.cell, [2, 1]); assert.deepEqual(a.area, [[2, 1], [3, 1]]);
  assert.equal(ra.at(2000), null, 'gone after 1.5 s without news');
  ra.got({ t: 'aim', cell: null }, 8, 10); assert.equal(ra.at(10), null);
  const still = createRemoteAim({ tween: false }); still.got({ t: 'aim', cell: 1 }, 8, 0); still.got({ t: 'aim', cell: 7 }, 8, 1); assert.deepEqual([still.at(1).x, still.at(1).y], [7, 0], 'no glide with reduced motion');
  // drawing: only rectangles, a name tag in the bitmap font, both styles
  const rects = [];
  const ctx = { canvas: { width: 300 }, globalAlpha: 1, fillStyle: '', save() {}, restore() {}, fillRect(x, y, w, h) { rects.push([x, y, w, h]); } };
  drawRemote(ctx, { ...a, style: 'reticle', name: 'Vex' }, 10, 10, 30, 3);
  assert.ok(rects.length > 10);
  rects.length = 0;
  drawRemote(ctx, { ...a, style: 'soft' }, 10, 10, 30, 3);
  assert.ok(rects.length >= 1);
});

test('settings: see, share and style all exist, on by default', () => {
  const d = defaultSettings();
  assert.equal(d.seeAim, true); assert.equal(d.shareAim, true); assert.equal(d.aimStyle, 'reticle');
  assert.ok(SETTINGS.find((s) => s.key === 'aimStyle').choices.some(([c]) => c === 'soft'));
});

test('server: aim is never relayed to a dropped player, after the match, or with junk; it never carries anything but cells', () => {
  const room = battleRoom();
  // the other player dropped: nothing is sent to an empty socket
  R.drop(room, 1, 1000);
  assert.deepEqual(R.message(room, 0, { t: 'aim', cell: 5 }, 0, seed).out, []);
  R.join(room, room.seats[1].token, 2000, makeId);
  assert.equal(R.message(room, 0, { t: 'aim', cell: 5 }, 0, seed).out.length, 1);
  // an area without a cell is dropped to just { cell: null }; extra fields never pass
  assert.deepEqual(R.parse(JSON.stringify({ t: 'aim', cell: null, area: [1, 2] })).msg, { t: 'aim', cell: null });
  const m = R.parse(JSON.stringify({ t: 'aim', cell: 3, area: [3], fleet: [1, 2], places: [{ x: 0 }], view: {} })).msg;
  assert.deepEqual(Object.keys(m).sort(), ['area', 'cell', 't']);
  // big floods of junk never reach the room
  for (const raw of ['{"t":"aim","cell":"0"}', '{"t":"aim","cell":1e9}', '{"t":"aim","cell":2,"area":[1,2,"x"]}', `{"t":"aim","cell":1,"area":[${Array(41).fill(1)}]}`]) assert.equal(R.parse(raw).ok, false, raw);
  // after the match is over nothing more is relayed
  room.phase = 'over';
  assert.deepEqual(R.message(room, 0, { t: 'aim', cell: 5 }, 0, seed).out, []);
});
