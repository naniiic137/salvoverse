// Online 1v1: the room server's rules (rooms/src/room.js), with fake ids and seeds
// in place of the Workers runtime. The server keeps both fleets, checks every shot,
// and never sends one player the other's ships.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../rooms/src/room.js';
import { cleanCode, isCode, serverFor, createLink } from '../public/js/net.js';
import { PLACES } from './helpers.js';
import { front } from '../rooms/src/front.js';
import { onRequest } from '../functions/rooms/[[path]].js';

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
  assert.equal(serverFor({ protocol: 'https:', host: 'salvoverse.pages.dev' }), 'wss://salvoverse.pages.dev/rooms', 'the rooms are on the game site itself');
  assert.equal(serverFor({ protocol: 'http:', host: '127.0.0.1:8791' }), 'ws://127.0.0.1:8791/rooms');
  assert.equal(serverFor({ protocol: 'file:', host: '' }), '', 'a saved copy has no rooms');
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
  assert.equal(made[1].url, `wss://x/ABCDE?seat=${'a'.repeat(24)}`);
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

test('the /rooms door on the site (Pages Function) hands sockets to the room objects through the binding', async () => {
  const calls = [];
  const ns = {
    idFromName: (n) => `id:${n}`,
    get: (id) => ({ fetch: async (r) => { calls.push({ id, url: r.url }); return new Response(id === 'id:TAKEN' ? 'taken' : 'ok', { status: id === 'id:TAKEN' ? 409 : 200 }); } }),
  };
  const env = { ROOMS: ns };
  const deny = (why) => new Response(why, { status: 499 });
  let ip = 0;
  const req = (path, { origin = 'https://salvoverse.pages.dev', ws = true, addr } = {}) => new Request(`https://salvoverse.pages.dev${path}`, { headers: { Origin: origin, ...(ws ? { Upgrade: 'websocket' } : {}), 'CF-Connecting-IP': addr || `10.0.0.${++ip}` } });
  assert.equal((await front(req('/rooms/new', { origin: 'https://evil.example' }), env, { deny })).status, 403);
  assert.equal((await front(req('/rooms/new', { ws: false }), env, { deny })).status, 426);
  assert.equal(await (await front(req('/rooms/new'), {}, { deny })).text(), 'unreachable', 'no binding: a clear refusal');
  // a new room: the code is made from the random bytes; a code in use is skipped
  let n = 0;
  const random = () => (n++ === 0 ? Uint8Array.from([18, 25, 10, 10, 19]) : Uint8Array.from([0, 1, 2, 3, 4]));
  const taken = { ROOMS: { ...ns, idFromName: (c) => (c === R.makeCode([18, 25, 10, 10, 19]) ? 'id:TAKEN' : `id:${c}`) } };
  const made = await front(req('/rooms/new?nick=Ann'), taken, { deny, random });
  assert.equal(made.status, 200);
  assert.match(calls.at(-1).url, /^https:\/\/room\/ABCDE\?make=1&nick=Ann$/);
  // joining: the code is checked, a seat token is passed on only when it looks like one
  assert.equal(await (await front(req('/rooms/abc0e'), env, { deny })).text(), 'badcode');
  await front(req('/rooms/abcde?seat=' + 'f'.repeat(24)), env, { deny });
  assert.equal(calls.at(-1).url, `https://room/ABCDE?seat=${'f'.repeat(24)}&nick=`);
  await front(req('/rooms/abcde?seat=<script>&nick=%3Cb%3E'), env, { deny });
  assert.equal(calls.at(-1).url, 'https://room/ABCDE?seat=&nick=b');
  assert.equal((await front(req('/rooms/ABCDE/extra'), env, { deny })).status, 404);
  // too many tries from one address
  let last;
  for (let k = 0; k < 25; k++) last = await front(req('/rooms/ABCDE', { addr: '10.9.9.9' }), env, { deny });
  assert.equal(await last.text(), 'slow');
  // the Pages Function is only that door
  assert.equal((await onRequest({ request: req('/rooms/new', { origin: 'https://evil.example' }), env })).status, 403);
});

test('the game talks to no other address: no worker links, connect-src is the site itself', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  for (const f of ['public/_headers', 'public/js/net.js', 'public/js/main.js', 'wrangler.jsonc', 'rooms/wrangler.jsonc', 'rooms/src/index.js', 'rooms/src/front.js', 'PLAN.md', 'README.md']) assert.doesNotMatch(read(f), /workers\.dev/, f);
  assert.match(read('public/_headers'), /connect-src 'self';/);
  assert.match(read('rooms/wrangler.jsonc'), /"workers_dev": false/);
  assert.match(read('wrangler.jsonc'), /"script_name": "salvoverse-rooms"/);
});

test('final boards: no fleet data leaves the server before the match is over; then each side gets both fleets', () => {
  const { room, res } = battleRoom();
  const sent = [...res.out];
  const cells = [[0, 0], [1, 0], [2, 0], [3, 0], [7, 0], [0, 2], [1, 2], [2, 2], [0, 4], [1, 4], [0, 5], [0, 7], [1, 7], [4, 7], [5, 7]];
  const waste = [];
  for (let y = 7; y >= 0; y--) for (let x = 7; x >= 0; x--) if (!cells.some(([a, b]) => a === x && b === y)) waste.push([x, y]);
  let last;
  for (const [x, y] of cells) {
    last = R.message(room, 0, { t: 'fire', x, y }, 0, seed);
    if (room.phase === 'over') break;
    sent.push(...last.out);
    const [wx, wy] = waste.shift();
    sent.push(...R.message(room, 1, { t: 'fire', x: wx, y: wy }, 0, seed).out);
  }
  // every message before the end: no final boards, no unsunk enemy cells, no placements
  for (const o of sent) {
    const txt = JSON.stringify(o.msg);
    assert.ok(!/"places"/.test(txt));
    if (o.msg.t === 'state') {
      assert.equal(o.msg.view.final, null, 'no final boards mid-match');
      assert.ok(o.msg.view.foe.fleet.every((s) => s.sunk || s.cells === null));
      assert.ok(!('ships' in o.msg.view.foe));
    }
  }
  // the last shot ends it: both players get both fleets in full
  assert.equal(room.phase, 'over');
  for (const seat of [0, 1]) {
    const v = msgsTo(last.out, seat, 'state')[0].view;
    assert.ok(v.over);
    assert.equal(v.final.length, 2);
    assert.equal(v.final[1 - seat].ships.length, 6, 'the other fleet, every ship');
    assert.ok(v.final[1 - seat].ships.every((s) => Array.isArray(s.cells) && s.cells.length));
    assert.equal(v.final[seat].incoming.length, 64);
  }
});

test('final boards: a player who leaves mid-match still lets the winner see both fleets', () => {
  const { room } = battleRoom();
  R.message(room, 0, { t: 'fire', x: 0, y: 0 }, 0, seed);
  const out = R.leave(room, 1, 1000);
  const st = msgsTo(out, 0, 'state');
  assert.equal(st.length, 1, 'the one who stayed gets the final state');
  assert.ok(st[0].view.over);
  assert.equal(st[0].view.winner, 0);
  assert.equal(st[0].view.final[1].ships.length, 6);
  assert.equal(msgsTo(out, 1, 'state').length, 0, 'nothing goes to the one who left');
  assert.deepEqual(room.wins, [1, 0]);
  assert.equal(room.phase, 'lobby');
  // leaving in the lobby or setup sends no fleets
  const lobby = R.newRoom('QWERT', 0);
  R.join(lobby, '', 0, makeId, 'A'); R.join(lobby, '', 0, makeId, 'B');
  assert.equal(msgsTo(R.leave(lobby, 1, 0), 0, 'state').length, 0);
});

test('online turn timer: checked by the server, a random shot when time runs out, locked during the match', () => {
  assert.equal(R.parse(JSON.stringify({ t: 'set', world: 'orbit', rules: { timer: 45 } })).msg.rules.timer, 0, 'only 0, 30, 60 or 90 seconds');
  assert.equal(R.parse(JSON.stringify({ t: 'set', world: 'orbit', rules: { timer: 60 } })).msg.rules.timer, 60);
  assert.equal(R.parse(JSON.stringify({ t: 'set', world: 'orbit', rules: { timer: '30' } })).msg.rules.timer, 0);
  const { room, res } = battleRoom({ timer: 30 });
  assert.equal(room.rules.timer, 30);
  assert.equal(room.deadline, 30_000);
  assert.ok(msgsTo(res.out, 0, 'state')[0].timer > 0 && msgsTo(res.out, 1, 'state')[0].timer > 0, 'both players are told how long is left');
  assert.equal(R.nextAlarm(room), 30_000, 'the room wakes up when the time runs out');
  assert.deepEqual(R.expire(room, 29_999), [], 'nothing happens before');
  const turn = room.match.turn, marks = () => room.match.players[turn].board.filter(Boolean).length, before = marks();
  const out = R.expire(room, 30_000);
  assert.equal(msgsTo(out, 0, 'timeout')[0].seat, turn);
  assert.equal(msgsTo(out, 1, 'timeout')[0].seat, turn);
  assert.equal(marks(), before + 1, 'one shot was fired for the seat whose turn it was');
  assert.equal(msgsTo(out, 0, 'state').length, 1);
  assert.equal(msgsTo(out, 1, 'state').length, 1);
  assert.equal(room.deadline, 60_000, 'the clock starts again for the next shot');
  // a real shot also restarts it
  const next = room.match.turn, spot = [7, 7];
  R.message(room, next, { t: 'fire', x: spot[0], y: spot[1] }, 41_000, seed);
  assert.equal(room.deadline, 71_000);
  // the host cannot change the rules (or the timer) once the match is on
  assert.equal(R.message(room, 0, { t: 'set', world: 'orbit', rules: { timer: 0 }, fleet: null }, 42_000, seed).out.length, 0);
  assert.equal(room.rules.timer, 30);
  // leaving ends the timer; a room without one never sets it
  R.leave(room, 1, 50_000);
  assert.equal(room.deadline, 0);
  const plain = battleRoom().room;
  assert.equal(plain.deadline, 0);
  assert.equal(R.nextAlarm(plain), null);
  assert.deepEqual(R.expire(plain, 10 ** 9), []);
});

test('full control online: grid size, fleet cuts and powers come from the host\'s rules; impossible fleets are refused with a reason', () => {
  const room = R.newRoom('ABCDE', 0);
  R.join(room, '', 0, makeId, 'Ann'); R.join(room, '', 0, makeId, 'Bob');
  // a sized world id is not a world the host may send (the size is a rule)
  assert.equal(R.parse(JSON.stringify({ t: 'set', world: 'brinewake@12', rules: {}, fleet: null })).ok, false);
  // a 2-cell cap with no odd shapes on a world with no such ship: refused, with a plain reason
  const no = R.message(room, 0, { t: 'set', world: 'brinewake', rules: { maxSize: 2, odd: false }, fleet: ['saltjaw'] }, 0, seed);
  assert.match(msgsTo(no.out, 0, 'nope')[0].why, /leave no ship/);
  R.message(room, 0, R.parse(JSON.stringify({ t: 'set', world: 'brinewake', rules: { shots: 1, size: 12, ships: 3, pow0: 'warpshot', pow1: 'random' }, fleet: null })).msg, 0, seed);
  R.message(room, 0, { t: 'ready', on: true }, 0, seed); R.message(room, 1, { t: 'ready', on: true }, 0, seed);
  // three ships on a 12×12 grid: the full guild fleet's places are refused, its first three are taken
  const three = PLACES.slice(0, 3);
  assert.equal(msgsTo(R.message(room, 0, { t: 'fleet', captain: 'ottoline', places: PLACES }, 0, seed).out, 0, 'nope').length, 1);
  R.message(room, 0, { t: 'fleet', captain: 'ottoline', places: three }, 0, seed);
  R.message(room, 1, { t: 'fleet', captain: 'hollis', places: three }, 0, seed);
  assert.equal(room.phase, 'battle');
  assert.equal(room.match.w, 12); assert.equal(room.match.world, 'brinewake@12');
  assert.equal(room.match.players[0].ships.length, 3);
  assert.equal(room.match.players[0].power, 'warpshot');
  assert.ok(room.match.players[1].power, 'a random power was dealt');
  // the guest can't change them
  assert.deepEqual(R.message(room, 1, { t: 'set', world: 'orbit', rules: { size: 8 }, fleet: null }, 0, seed).out, []);
  assert.equal(room.rules.size, 12);
});
