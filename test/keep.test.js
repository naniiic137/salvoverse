// Keeping things over a refresh: a local match in progress (localStorage), the online seat
// for this tab (sessionStorage), and the invite links (#join=CODE).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inviteLink, parseInvite, keepSeat, keptSeat, forgetSeat } from '../public/js/net.js';
import { act, viewFor, finalBoards } from '../public/js/rules.js';
import { smallMatch, actFire, CELLS } from './helpers.js';

const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

test('invite links: a fragment (never sent to a server), parsed back to the room code', () => {
  assert.equal(inviteLink('abcde', { origin: 'https://salvoverse.pages.dev', pathname: '/' }), 'https://salvoverse.pages.dev/#join=ABCDE');
  assert.equal(inviteLink('ABCDE', { origin: 'http://127.0.0.1:8791', pathname: '/' }), 'http://127.0.0.1:8791/#join=ABCDE');
  assert.equal(inviteLink('ABCDE', { origin: 'null', href: 'file:///C:/game/index.html#x' }), 'file:///C:/game/index.html#join=ABCDE');
  assert.equal(parseInvite('#join=ABCDE'), 'ABCDE');
  assert.equal(parseInvite('#join=abcde'), 'ABCDE');
  assert.equal(parseInvite('#room=ABCDE'), 'ABCDE', 'the older #room= links still work');
  for (const bad of ['', '#', '#join=', '#join=ABC', '#join=ABCDEF0', '#join=AB<C>', '#other=ABCDE', '#join=O0O0O']) assert.equal(parseInvite(bad), '', bad);
});

test('the online seat is kept per tab, checked, and forgotten on leaving or when old', () => {
  const st = memStore(), tok = 'ab'.repeat(12);
  keepSeat('ABCDE', tok, st, 1000);
  assert.deepEqual(keptSeat(st, 2000), { code: 'ABCDE', token: tok });
  assert.equal(keptSeat(st, 1000 + 31 * 60 * 1000), null, 'too old');
  keepSeat('BAD', tok, st, 3000); keepSeat('ABCDE', '<script>', st, 3000);
  assert.deepEqual(keptSeat(st, 3000), { code: 'ABCDE', token: tok }, 'bad values are never kept');
  st.setItem('salvoverse.seat', '{broken'); assert.equal(keptSeat(st, 3000), null);
  keepSeat('ABCDE', tok, st, 3000); forgetSeat(st); assert.equal(keptSeat(st, 3000), null);
  const throwing = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() { throw new Error('no'); } };
  keepSeat('ABCDE', tok, throwing); assert.equal(keptSeat(throwing), null); forgetSeat(throwing);
});

test('a kept local match comes back the same and plays on (JSON round trip)', async () => {
  const st = memStore();
  globalThis.localStorage = st;
  try {
    const { saveMatch, loadMatch, clearMatch } = await import('../public/js/progress.js');
    const m = smallMatch({ powers: ['fishfinder', 'lobsterpots'] });
    actFire(m, 0, 0, 0); // a hit: still seat 0's turn? one shot a turn, so now seat 1
    assert.ok(saveMatch({ v: 1, mode: 'quick', world: 'brinewake', rules: m.rules, match: m, resume: { kind: 'quick', cap: 'ottoline', rival: 'hollis' }, seat: 0, stats: { shots: [1, 0], hits: [1, 0], powers: [0, 0] }, seats: [] }));
    const back = loadMatch();
    assert.deepEqual(back.match, JSON.parse(JSON.stringify(m)));
    assert.deepEqual(viewFor(back.match, 0), viewFor(m, 0), 'the same view after the round trip');
    // both copies go on the same way
    const a1 = act(m, m.turn, { t: 'fire', x: 5, y: 5 }), a2 = act(back.match, back.match.turn, { t: 'fire', x: 5, y: 5 });
    assert.deepEqual(a2.events, a1.events);
    for (const [x, y] of CELLS) { if (back.match.over) break; if (back.match.turn === 1) act(back.match, 1, { t: 'fire', x: 7 - (x % 8), y: 6 }); if (!back.match.over && back.match.turn === 0) act(back.match, 0, { t: 'fire', x, y }); }
    assert.equal(finalBoards(back.match) === null, !back.match.over);
    // broken, old or foreign entries are ignored
    st.setItem('salvoverse.match', '{"v":1}'); assert.equal(loadMatch(), null);
    st.setItem('salvoverse.match', JSON.stringify({ ...back, at: Date.now() - 8 * 864e5 })); assert.equal(loadMatch(), null);
    clearMatch(); assert.equal(loadMatch(), null);
  } finally { delete globalThis.localStorage; }
});
