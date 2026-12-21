// Online 1v1: the room server's rules (rooms/src/room.js), with fake ids and seeds
// in place of the Workers runtime. The server keeps both fleets, checks every shot,
// and never sends one player the other's ships.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../rooms/src/room.js';
import { cleanCode, isCode, serverFor, createLink } from '../public/js/net.js';
import { PLACES } from './helpers.js';

let ids = 0;
const makeId = () => (++ids).toString(16).padStart(24, '0');
const seed = () => 4242;
const msgsTo = (out, seat, t) => out.filter((o) => o.to === seat && (!t || o.msg.t === t)).map((o) => o.msg);

/** Two players in a Brinewake room, both placed (Ottoline's guild fleet = the helpers' layout). */
function battleRoom(rules = {}) {
  const room = R.newRoom('ABCDE', 0);
  const a = R.join(room, '', 0, makeId, 'Ann'), b = R.join(room, '', 0, makeId, 'Bob');
  R.message(room, 0, { t: 'set', world: 'brinewake', rules: { shots: 1, ...rules }, fleet: null }, 0, seed);
  R.message(room, 0, { t: 'ready', on: true }, 0, seed);
  R.message(room, 1, { t: 'ready', on: true }, 0, seed);
  assert.equal(room.phase, 'setup');
  R.message(room, 0, { t: 'fleet', captain: 'ottoline', places: PLACES }, 0, seed);
  const res = R.message(room, 1, { t: 'fleet', captain: 'hollis', places: PLACES }, 0, seed);
  return { room, a, b, res };
}

test('room codes and the origins allowed in', () => {
  assert.equal(R.makeCode([0, 1, 2, 3, 4]), 'ABCDE');
  for (let k = 0; k < 100; k++) assert.ok(R.isCode(R.makeCode(Uint8Array.from({ length: 24 }, () => Math.floor(Math.random() * 256)))));
  for (const ok of ['https://salvoverse.pages.dev', 'http://127.0.0.1:8791', 'http://localhost']) assert.ok(R.originOk(ok), ok);
  for (const bad of ['https://evil.example', 'http://salvoverse.pages.dev', 'https://salvoverse.pages.dev.evil.example', '', null]) assert.ok(!R.originOk(bad), String(bad));
  assert.equal(cleanCode(' ab-cd e1 '), 'ABCDE'); assert.ok(isCode('ABCDE')); assert.ok(!isCode('ABCD0'));
  assert.equal(serverFor({ hostname: 'salvoverse.pages.dev', search: '' }), '');
  assert.equal(serverFor({ hostname: '127.0.0.1', search: '?rooms=local' }), 'ws://127.0.0.1:8787');
});

test('messages are checked: types, sizes, numbers, ship ids, captains', () => {
  assert.equal(R.parse('nope').ok, false);
  assert.equal(R.parse(JSON.stringify({ t: 'fire', x: 1 })).ok, false);
  assert.equal(R.parse(JSON.stringify({ t: 'fire', x: 1, y: 99 })).ok, false);
  assert.deepEqual(R.parse(JSON.stringify({ t: 'fire', x: 1, y: 2, extra: 'x' })).msg, { t: 'fire', x: 1, y: 2 });
  assert.equal(R.parse(JSON.stringify({ t: 'power', x: 1, y: 2, r: 2 })).ok, false);
  assert.equal(R.parse(JSON.stringify({ t: 'set', world: 'mars', rules: {} })).ok, false);
  assert.equal(R.parse(JSON.stringify({ t: 'set', world: 'orbit', rules: {}, fleet: ['b_hivecrown'] })).ok, false, 'no boss flagships');
  assert.equal(R.parse(JSON.stringify({ t: 'fleet', captain: 'nobody', places: [] })).ok, false);
  assert.equal(R.parse('x'.repeat(5000)).why, 'too big');
  assert.equal(R.parse(JSON.stringify({ t: 'hi', nick: '<b>Zed</b>' })).msg.nick, 'bZed/b');
  assert.deepEqual(R.parse(JSON.stringify({ t: 'set', world: 'orbit', rules: { shots: 99 } })).msg.rules.shots, 1);
});

test('lobby: the host picks, both say ready, a third player is turned away', () => {
  const room = R.newRoom('ABCDE', 0);
  R.join(room, '', 0, makeId, 'Ann'); R.join(room, '', 0, makeId, 'Bob');
  assert.equal(R.join(room, '', 0, makeId, 'Cy').error, 'full');
  assert.equal(R.message(room, 1, { t: 'set', world: 'orbit', rules: {}, fleet: null }, 0, seed).out.length, 0, 'only the host picks');
  R.message(room, 0, { t: 'set', world: 'orbit', rules: { shots: 2 }, fleet: null }, 0, seed);
  assert.equal(room.world, 'orbit');
  const big = R.message(room, 0, { t: 'set', world: 'brinewake', rules: {}, fleet: Array(12).fill('lampfort') }, 0, seed);
  assert.equal(msgsTo(big.out, 0, 'nope').length, 1, 'a custom fleet too big for the world is refused');
  R.message(room, 0, { t: 'ready', on: true }, 0, seed);
  assert.equal(room.phase, 'lobby');
  R.message(room, 1, { t: 'ready', on: true }, 0, seed);
  assert.equal(room.phase, 'setup');
});

test('fleets are checked by the server; the battle starts when both are in', () => {
  const room = R.newRoom('ABCDE', 0);
  R.join(room, '', 0, makeId); R.join(room, '', 0, makeId);
  R.message(room, 0, { t: 'set', world: 'brinewake', rules: {}, fleet: null }, 0, seed);
  R.message(room, 0, { t: 'ready', on: true }, 0, seed); R.message(room, 1, { t: 'ready', on: true }, 0, seed);
  const overlap = PLACES.map((p) => ({ ...p })); overlap[5] = { x: 0, y: 0, r: 0, f: 0 };
  const bad = R.message(room, 0, { t: 'fleet', captain: 'ottoline', places: overlap }, 0, seed);
  assert.match(msgsTo(bad.out, 0, 'nope')[0].why, /overlap/);
  assert.equal(R.message(room, 0, { t: 'fleet', captain: 'ottoline', places: PLACES.slice(1) }, 0, seed).out[0].msg.why, 'fleet: count');
  R.message(room, 0, { t: 'fleet', captain: 'ottoline', places: PLACES }, 0, seed);
  assert.equal(room.phase, 'setup');
  const r = R.message(room, 1, { t: 'fleet', captain: 'hollis', places: PLACES }, 0, seed);
  assert.equal(room.phase, 'battle');
  assert.equal(msgsTo(r.out, 0, 'state').length, 1);
  assert.equal(msgsTo(r.out, 1, 'state').length, 1);
});

test('nobody is ever sent the other fleet', () => {
  const { room, res } = battleRoom();
  for (const seat of [0, 1]) {
    const st = msgsTo(res.out, seat, 'state')[0];
    assert.ok(!('ships' in st.view.foe));
    assert.ok(st.view.foe.fleet.every((s) => s.cells === null));
    const roomMsg = msgsTo(res.out, seat, 'room')[0];
    assert.ok(!JSON.stringify(roomMsg).includes('places'), 'the room message has no placements');
  }
  // after a mine is laid, the shooter's state says nothing about where
  room.match.players[1].power = 'lobsterpots'; room.match.players[1].charge = 99;
  R.message(room, 0, { t: 'fire', x: 7, y: 7 }, 0, seed);
  const laid = R.message(room, 1, { t: 'power', x: 0, y: 0, r: 0 }, 0, seed);
  const toA = msgsTo(laid.out, 0, 'state')[0];
  assert.ok(toA.events.find((e) => e.k === 'mines').priv === undefined);
  assert.equal(toA.view.foe.mines, undefined);
  assert.equal(msgsTo(laid.out, 1, 'state')[0].events.find((e) => e.k === 'mines').priv.cells.length, 3);
});

test('shots: out of turn and repeats are refused; sinking all ends the match and counts the win', () => {
  const { room } = battleRoom();
  assert.equal(R.message(room, 1, { t: 'fire', x: 0, y: 0 }, 0, seed).out[0].msg.t, 'nope');
  const cells = [[0, 0], [1, 0], [2, 0], [3, 0], [7, 0], [0, 2], [1, 2], [2, 2], [0, 4], [1, 4], [0, 5], [0, 7], [1, 7], [4, 7], [5, 7]];
  const waste = [];
  for (let y = 7; y >= 0; y--) for (let x = 7; x >= 0; x--) if (!cells.some(([a, b]) => a === x && b === y)) waste.push([x, y]);
  let last;
  for (const [x, y] of cells) {
    last = R.message(room, 0, { t: 'fire', x, y }, 0, seed);
    if (room.phase === 'over') break;
    const [wx, wy] = waste.shift();
    R.message(room, 1, { t: 'fire', x: wx, y: wy }, 0, seed);
  }
  assert.equal(room.phase, 'over');
  assert.deepEqual(room.wins, [1, 0]);
  assert.ok(msgsTo(last.out, 1, 'state')[0].view.over);
  // rematch: both ready again → a fresh setup
  R.message(room, 0, { t: 'ready', on: true }, 0, seed); R.message(room, 1, { t: 'ready', on: true }, 0, seed);
  assert.equal(room.phase, 'setup');
  assert.equal(room.match, null);
});

test('a dropped player keeps the seat for a while and gets the battle back; leaving hands the win over', () => {
  const { room, a } = battleRoom();
  R.drop(room, 0, 1000);
  assert.equal(R.nextAlarm(room), 1000 + R.GRACE_MS);
  const back = R.join(room, a.out.find((o) => o.to === 0).msg.token || room.seats[0].token, 2000, makeId);
  assert.equal(back.seat, 0);
  assert.equal(msgsTo(back.out, 0, 'state').length, 1, 'the battle is sent again');
  assert.equal(R.join(R.newRoom('ZZZZZ', 0), 'f'.repeat(24), 0, makeId).seat, 0, 'an unknown token is just a new player');
  const out = R.leave(room, 0, 3000);
  assert.deepEqual(room.wins, [0, 1]);
  assert.equal(room.phase, 'lobby');
  assert.ok(out.some((o) => o.msg.t === 'left'));
});

test('an empty room is wiped after a while; a dropped seat is freed after the grace time', () => {
  const room = R.newRoom('ABCDE', 0);
  R.join(room, '', 0, makeId); R.join(room, '', 0, makeId);
  R.drop(room, 1, 10);
  R.expire(room, 10 + R.GRACE_MS);
  assert.equal(room.seats[1], null);
  R.drop(room, 0, 20);
  assert.ok(!R.ended(room, 20 + R.EMPTY_MS - 1));
  assert.ok(R.ended(room, 20 + R.EMPTY_MS));
  const busy = battleRoom().room;
  assert.equal(R.join(busy, '', 0, makeId).error, 'full');
});

test('a socket that floods is slowed, then closed', () => {
  const lim = R.createLimiter({ rate: 1, burst: 3, strikes: 5 });
  assert.equal(lim.take(0), 'ok'); lim.take(0); lim.take(0);
  assert.equal(lim.take(0), 'drop');
  let v; for (let k = 0; k < 10; k++) v = lim.take(0);
  assert.equal(v, 'close');
});

test('the browser link reconnects to the same seat after a drop (fake socket and clock)', () => {
  let now = 1000; // the link keeps times as numbers where 0 means 'never'
  const timers = { setInterval: () => 1, clearInterval() {}, setTimeout: (fn) => { pending.push(fn); return 2; }, clearTimeout() {} };
  const pending = [], made = [];
  class WS { constructor(url) { this.url = url; this.readyState = 1; made.push(this); } send() {} close() {} }
  const got = [];
  const link = createLink({ base: 'wss://x', on: { msg: (m) => got.push(m.t), state: (s) => got.push(s), fail: (w) => got.push(`fail:${w}`) }, WS, now: () => now, timers });
  link.open('/create');
  made[0].onmessage({ data: JSON.stringify({ t: 'room', token: 'a'.repeat(24), code: 'ABCDE' }) });
  made[0].onclose();
  assert.equal(got.at(-1), 'retrying');
  now = 2500; pending.shift()();
  assert.equal(made[1].url, `wss://x/join/ABCDE?seat=${'a'.repeat(24)}`);
  made[1].onmessage({ data: JSON.stringify({ t: 'room', token: 'a'.repeat(24), code: 'ABCDE' }) });
  assert.ok(got.includes('open'));
});

test('a hit never names the ship (only sinking does), so a decoy or a shape is not given away', () => {
  const { room } = battleRoom();
  const out = R.message(room, 0, { t: 'fire', x: 0, y: 0 }, 0, seed).out;
  const shot = msgsTo(out, 1, 'state')[0].events.find((e) => e.k === 'shot');
  assert.equal(shot.res, 'hit');
  assert.equal('ship' in shot, false);
});

test('opening rooms and trying codes is limited per address, in memory, for a minute', () => {
  const gate = R.createGate({ per: 3, windowMs: 1000, maxKeys: 2 });
  assert.ok(gate.allow('a', 0) && gate.allow('a', 1) && gate.allow('a', 2));
  assert.equal(gate.allow('a', 3), false);
  assert.ok(gate.allow('b', 3), 'another address is not slowed');
  assert.ok(gate.allow('a', 1500), 'a minute later it is fine again');
  gate.allow('c', 1600); gate.allow('d', 1700);
  assert.ok(gate.allow('', 0), 'no address: not counted');
});

test('the link gives up (no endless reconnect) when another tab takes the seat', () => {
  const timers = { setInterval: () => 1, clearInterval() {}, setTimeout: () => 2, clearTimeout() {} };
  const made = [], got = [];
  class WS { constructor(url) { this.url = url; this.readyState = 1; made.push(this); } send() {} close() {} }
  const link = createLink({ base: 'wss://x', on: { msg() {}, state: (s) => got.push(s), fail: (w) => got.push(`fail:${w}`) }, WS, now: () => 1000, timers });
  link.open('/create');
  made[0].onmessage({ data: JSON.stringify({ t: 'room', token: 'a'.repeat(24), code: 'ABCDE' }) });
  made[0].onclose({ code: 4001 });
  assert.deepEqual(got, ['fail:replaced']);
  assert.equal(made.length, 1);
});
