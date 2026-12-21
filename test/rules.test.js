// The rules: placing (shapes, rocks, holes, wrapping, the gap rule), firing, turns,
// winning, hazards, every kind of power, and what each player is allowed to see.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../public/js/rules.js';
import { K } from '../public/js/rules.js';
import { worldById } from '../public/js/data/worlds.js';
import { smallMatch, FLEET, PLACES, CELLS, actFire, passTurn } from './helpers.js';

const g8 = R.makeGrid(worldById('brinewake'));

test('shapes turn and mirror, and keep their cell order', () => {
  const L = [[0, 0], [0, 1], [1, 1]];
  assert.deepEqual(R.transform(L, 0, 0), [[0, 0], [0, 1], [1, 1]]);
  assert.deepEqual(R.transform(L, 1, 0), [[1, 0], [0, 0], [0, 1]]);
  assert.deepEqual(R.transform(L, 0, 1), [[1, 0], [1, 1], [0, 1]]);
  assert.equal(R.orientations([[0, 0]]).length, 1);
  assert.equal(R.orientations([[0, 0], [1, 0]]).length, 2);
  assert.equal(R.orientations([[0, 0], [1, 0], [2, 0], [1, 1]]).length, 4); // T
  assert.equal(R.orientations([[0, 0], [0, 1], [0, 2], [1, 2]]).length, 8); // L
  assert.equal(R.orientations([[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]]).length, 1); // plus
});

test('placement: overlap, off the grid, rocks and holes are refused', () => {
  assert.ok(R.checkFleet(g8, FLEET, PLACES).ok);
  const bad = (i, p) => { const pl = PLACES.map((q) => ({ ...q })); pl[i] = p; return R.checkFleet(g8, FLEET, pl); };
  assert.equal(bad(5, { x: 0, y: 0, r: 0, f: 0 }).why, 'overlap');
  assert.equal(bad(0, { x: 6, y: 3, r: 0, f: 0 }).why, 'off');
  assert.equal(bad(0, { x: -1, y: 3, r: 0, f: 0 }).why, 'off');
  assert.equal(bad(0, { x: 0, y: 3, r: 4, f: 0 }).why, 'bad');
  assert.equal(R.checkFleet(g8, FLEET, PLACES.slice(1)).why, 'count');
  const reef = R.makeGrid(worldById('kelpmarrow')); // rock at (2,2)
  assert.equal(R.placeCells(reef, 'terncutter', { x: 1, y: 2, r: 0, f: 0 }), null, 'not on a rock');
  assert.ok(R.placeCells(reef, 'terncutter', { x: 3, y: 2, r: 0, f: 0 }));
  const ring = R.makeGrid(worldById('halo')); // a hollow middle
  assert.equal(R.placeCells(ring, 'bobber', { x: 5, y: 5, r: 0, f: 0 }), null, 'not in a hole');
  assert.equal(R.placeCells(ring, 'bobber', { x: 0, y: 0, r: 0, f: 0 }), null, 'not in a cut corner');
});

test('placement: ships may lie across a wrapping edge, and only there', () => {
  const orbit = R.makeGrid(worldById('orbit'));
  const c = R.placeCells(orbit, 'pulsarlance', { x: 8, y: 3, r: 0, f: 0 });
  assert.deepEqual(c, [[8, 3], [9, 3], [0, 3], [1, 3], [2, 3]]);
  assert.equal(R.placeCells(g8, 'lanternketch', { x: 6, y: 3, r: 0, f: 0 }), null);
});

test('placement: the gap rule keeps ships apart, corners too', () => {
  assert.equal(R.checkFleet(g8, FLEET, PLACES, false).ok, true);
  const pl = PLACES.map((q) => ({ ...q }));
  pl[5] = { x: 4, y: 1, r: 0, f: 0 }; // touches the ketch's corner at (3,0)
  assert.equal(R.checkFleet(g8, FLEET, pl, true).ok, true);
  assert.equal(R.checkFleet(g8, FLEET, pl, false).why, 'touch');
});

test('auto-place gives a legal fleet and keeps fixed ships where they are', () => {
  for (let s = 1; s < 30; s++) {
    const fixed = [PLACES[0]];
    const p = R.autoPlace(g8, FLEET, R.makeRng(s), { fixed, touch: s % 2 === 0 });
    assert.ok(p && R.checkFleet(g8, FLEET, p, s % 2 === 0).ok);
    assert.deepEqual(p[0], PLACES[0]);
  }
});

test('firing: miss, hit, sunk, already tried, not your turn', () => {
  const m = smallMatch();
  assert.equal(R.act(m, 1, { t: 'fire', x: 0, y: 0 }).why, 'not your turn');
  let r = actFire(m, 0, 7, 7);
  assert.equal(r.events[0].res, 'miss');
  assert.equal(m.turn, 1);
  actFire(m, 1, 6, 6);
  assert.equal(R.act(m, 0, { t: 'fire', x: 7, y: 7 }).why, 'tried');
  r = actFire(m, 0, 7, 0); // the bell buoy
  assert.equal(r.events[0].res, 'sunk');
  assert.deepEqual(r.events[0].cells, [[7, 0]]);
  assert.equal(m.players[0].board[7], K.SUNK);
  assert.equal(m.players[1].incoming[7], K.SUNK);
  assert.equal(R.act(m, 0, { t: 'fire', x: 6, y: 6 }).why, 'not your turn', 'one shot a turn');
});

test('sinking every ship wins, and the match stops', () => {
  const m = smallMatch();
  for (const [x, y] of CELLS) { if (m.over) break; actFire(m, 0, x, y); passTurn(m, 0); }
  assert.ok(m.over);
  assert.equal(m.winner, 0);
  assert.equal(R.act(m, 0, { t: 'fire', x: 6, y: 6 }).why, 'over');
});

test('shots a turn: a fixed number, or one per ship afloat; extra shot on a hit', () => {
  let m = smallMatch({ rules: { shots: 3 } });
  actFire(m, 0, 7, 7); actFire(m, 0, 6, 7);
  assert.equal(m.turn, 0); assert.equal(m.shotsLeft, 1);
  actFire(m, 0, 7, 6);
  assert.equal(m.turn, 1);
  m = smallMatch({ rules: { shots: 'fleet' } });
  assert.equal(m.shotsLeft, 5, 'six ships, but five at most');
  m = smallMatch({ rules: { extra: true } });
  actFire(m, 0, 0, 0);
  assert.equal(m.turn, 0, 'a hit keeps the turn');
  actFire(m, 0, 7, 7);
  assert.equal(m.turn, 1);
});

test('who starts: you, them, or a coin flip that the seed decides', () => {
  assert.equal(smallMatch({ rules: { first: 1 } }).turn, 1);
  const a = smallMatch({ rules: { first: 'random' }, seed: 5 }).turn, b = smallMatch({ rules: { first: 'random' }, seed: 5 }).turn;
  assert.equal(a, b);
});

test('hazards: currents carry a miss on, gravity wells pull a miss in, off means scenery', () => {
  // Tidewrack row 3 flows right: a miss at (4,3) drifts to (5,3) and lands again
  const tw = worldById('tidewrack');
  const fleet = ['minisub'];
  const mk = (hazards) => R.createMatch({ world: 'tidewrack', fleets: [fleet, fleet], captains: [null, null], places: [[{ x: 5, y: 3, r: 0, f: 0 }], [{ x: 5, y: 3, r: 0, f: 0 }]], rules: { hazards }, seed: 1 });
  let m = mk(true);
  let r = actFire(m, 0, 4, 3);
  assert.equal(r.events.length >= 2, true);
  assert.equal(r.events[0].res, 'miss');
  assert.equal(r.events[1].res, 'hit');
  assert.equal(r.events[1].drift, true);
  m = mk(false);
  r = actFire(m, 0, 4, 3);
  assert.equal(r.events.filter((e) => e.k === 'shot').length, 1);
  void tw;
  // Wellspring: wells at (3,3) and (8,8); a miss at (1,1) (two away) is pulled to (2,2)
  const wf = ['voidmote'];
  m = R.createMatch({ world: 'wellspring', fleets: [wf, wf], captains: [null, null], places: [[{ x: 2, y: 2, r: 0, f: 0 }], [{ x: 2, y: 2, r: 0, f: 0 }]], rules: {}, seed: 1 });
  r = actFire(m, 0, 1, 1);
  assert.equal(r.events[1].res, 'sunk');
  assert.ok(m.over);
});

test('fog: old misses fade from your chart but you still cannot fire there twice', () => {
  const fl = ['snowball'];
  const m = R.createMatch({ world: 'frostmere', fleets: [fl, fl], captains: [null, null], places: [[{ x: 9, y: 9, r: 0, f: 0 }], [{ x: 9, y: 9, r: 0, f: 0 }]], rules: {}, seed: 1 });
  actFire(m, 0, 0, 0);
  assert.equal(R.viewFor(m, 0).me.board[0], K.MISS);
  actFire(m, 1, 0, 0); actFire(m, 0, 1, 0); actFire(m, 1, 1, 0); actFire(m, 0, 2, 0); actFire(m, 1, 2, 0);
  assert.equal(R.viewFor(m, 0).me.board[0], K.FADED);
  assert.equal(R.act(m, 0, { t: 'fire', x: 0, y: 0 }).why, 'tried');
});

// ---------- powers ----------
const charged = (powers, rules = {}) => { const m = smallMatch({ powers, rules }); m.players[0].charge = 99; m.players[1].charge = 99; return m; };

test('charge and rest: fire to charge, a full bar lets you use it once, then it rests', () => {
  const m = smallMatch({ powers: ['fishfinder', null] });
  assert.equal(R.canPower(m, 0), false);
  assert.equal(R.act(m, 0, { t: 'power', x: 3, y: 3, r: 0 }).why, 'power not ready');
  actFire(m, 0, 0, 0); // a hit: +2
  assert.equal(m.players[0].charge, 2);
  passTurn(m, 0);
  m.players[0].charge = 11; // Fishfinder's cost
  assert.equal(R.canPower(m, 0), true);
  R.act(m, 0, { t: 'power', x: 5, y: 5, r: 0 });
  assert.equal(m.players[0].charge, 0);
  assert.equal(m.players[0].cool, 1);
  assert.equal(R.canPower(m, 0), false, 'once a turn');
  actFire(m, 0, 7, 7); passTurn(m, 0);
  assert.equal(m.players[0].cool, 0);
  const before = m.players[0].charge;
  actFire(m, 0, 6, 7);
  assert.equal(m.players[0].charge, before + 1);
  // powers off
  const off = charged(['fishfinder', null], { powers: false });
  assert.equal(R.canPower(off, 0), false);
  // charge speed
  assert.equal(R.viewFor(smallMatch({ powers: ['fishfinder', null], rules: { charge: 'fast' } }), 0).me.need, 6);
  assert.equal(R.viewFor(smallMatch({ powers: ['fishfinder', null], rules: { charge: 'slow' } }), 0).me.need, 17);
});

test('reveal: a 3×3 look marks ship and empty cells, fires nothing', () => {
  const m = charged(['fishfinder', null]);
  const r = R.act(m, 0, { t: 'power', x: 1, y: 1, r: 0 });
  assert.ok(r.ok);
  const b = m.players[0].board;
  assert.equal(b[0], K.SEEN_SHIP); assert.equal(b[1], K.SEEN_SHIP); assert.equal(b[8], K.SEEN_EMPTY); assert.equal(b[2 * 8 + 1], K.SEEN_SHIP);
  assert.ok(m.players[1].ships.every((s) => s.hp.every((h) => h > 0)), 'no damage');
  assert.equal(m.turn, 0, 'still your turn to fire');
});

test('fire patterns: plus, X, 2×2, ring, lines, every other cell of a row', () => {
  const at = (pattern, x, y, r = 0) => R.patternAt({ world: 'brinewake' }, pattern, x, y, r).map(([a, b]) => `${a},${b}`).sort();
  assert.deepEqual(at('plus', 0, 0), ['0,0', '0,1', '1,0'], 'cut at the edge');
  assert.equal(at('ring', 3, 3).length, 8);
  assert.equal(at('diamond', 3, 3).length, 13);
  assert.deepEqual(at('line3', 3, 3, 1), ['3,2', '3,3', '3,4']);
  assert.deepEqual(at('rowalt', 1, 2), ['1,2', '3,2', '5,2', '7,2']);
  assert.equal(at('row', 4, 5, 1).length, 8);
  assert.equal(R.patternAt({ world: 'orbit' }, 'plus', 0, 0).length, 5, 'wraps on a wrapping world');
  const m = charged(['pearlburst', null]);
  const r = R.act(m, 0, { t: 'power', x: 1, y: 0, r: 0 });
  const shots = r.events.filter((e) => e.k === 'shot');
  assert.equal(shots.length, 4);
  assert.equal(shots.filter((e) => e.res === 'hit').length, 3);
});

test('torpedo: runs from the edge and stops at the first ship; count tells the number', () => {
  let m = charged(['railtorpedo', null]);
  let r = R.act(m, 0, { t: 'power', x: 5, y: 7, r: 0 });
  const hit = r.events.find((e) => e.k === 'shot');
  assert.deepEqual([hit.x, hit.y, hit.res], [0, 7, 'hit']);
  m = charged(['railtorpedo', null]);
  r = R.act(m, 0, { t: 'power', x: 6, y: 0, r: 1 }); // column 6 is empty all the way down
  assert.equal(r.events.filter((e) => e.k === 'shot').length, 0);
  assert.equal(m.players[0].board[6], K.SEEN_EMPTY);
  m = charged(['lenscount', null]);
  r = R.act(m, 0, { t: 'power', x: 3, y: 0, r: 0 });
  assert.equal(r.events.find((e) => e.k === 'count').n, 5);
  r = R.act(m, 0, { t: 'power', x: 0, y: 0, r: 1 });
  assert.equal(r.ok, false, 'once a turn');
});

test('chain: one hit sparks into the touching ship cells', () => {
  const m = charged(['arcrelay', null]);
  const r = R.act(m, 0, { t: 'power', x: 0, y: 0, r: 0 });
  const hits = r.events.filter((e) => e.k === 'shot' && (e.res === 'hit' || e.res === 'sunk'));
  assert.equal(hits.length, 4, 'first shot + 3 jumps');
  assert.ok(r.events.filter((e) => e.arc).length === 3);
  const miss = charged(['arcrelay', null]);
  const r2 = R.act(miss, 0, { t: 'power', x: 6, y: 5, r: 0 });
  assert.equal(r2.events.filter((e) => e.k === 'shot').length, 1, 'a miss sparks nothing');
});

test('random and double: shots you have not tried / more shots this turn', () => {
  let m = charged(['ashrain', null]);
  let r = R.act(m, 0, { t: 'power', x: 0, y: 0, r: 0 });
  assert.equal(r.events.filter((e) => e.k === 'shot').length, 4);
  m = charged(['afterburn', null]);
  r = R.act(m, 0, { t: 'power', x: 0, y: 0, r: 0 });
  assert.equal(m.shotsLeft, 3);
});

test('decoy: soaks shots, pops, and is never needed to win', () => {
  const m = charged([null, 'miragehull']);
  actFire(m, 0, 7, 7);
  R.act(m, 1, { t: 'power', x: 0, y: 0, r: 0 });
  const d = m.players[1].decoy;
  assert.ok(d && d.cells.length === 2);
  for (const [x, y] of d.cells) assert.ok(!CELLS.some(([a, b]) => a === x && b === y), 'not on a ship');
  actFire(m, 1, 6, 6);
  let r = actFire(m, 0, d.cells[0][0], d.cells[0][1]);
  assert.equal(r.events[0].res, 'hit');
  passTurn(m, 0);
  r = actFire(m, 0, d.cells[1][0], d.cells[1][1]);
  assert.equal(r.events[0].res, 'pop');
  assert.equal(m.players[0].board[d.cells[0][1] * 8 + d.cells[0][0]], K.DECOY);
  assert.ok(!m.over);
  // the fake springs: the shooter's turn ends, the owner sees one of their ship parts, and their next turn is lost
  assert.ok(r.events[0].skip && r.events[0].snag);
  assert.equal(m.turn, 1);
  const t = actFire(m, 1, 5, 5);
  assert.ok(t.events.some((e) => e.k === 'skip' && e.by === 0), 'seat 0 loses a turn');
  assert.equal(m.turn, 1, 'seat 1 goes again');
});

test('repair: mends the newest hit, the enemy sees it healed and may fire again', () => {
  const m = charged([null, 'icepatch']);
  m.players[1].charge = 0;
  actFire(m, 0, 0, 0);
  m.players[1].charge = 99;
  R.act(m, 1, { t: 'power', x: 0, y: 0, r: 0 });
  assert.equal(m.players[1].ships[0].hp[0], 1);
  assert.equal(m.players[0].board[0], K.HEALED);
  actFire(m, 1, 6, 6);
  assert.equal(actFire(m, 0, 0, 0).events[0].res, 'hit');
});

test('veil: the biggest ship bounces shots for two enemy turns, then shows again; warp goes through', () => {
  const m = charged([null, 'cloakfield']);
  actFire(m, 0, 7, 7);
  R.act(m, 1, { t: 'power', x: 0, y: 0, r: 0 });
  assert.equal(m.players[1].cloak.ship, 0, 'the 4-cell ketch');
  actFire(m, 1, 6, 6);
  assert.equal(actFire(m, 0, 0, 0).events[0].res, 'deflect');
  assert.equal(m.players[0].board[0], K.DEFLECT);
  actFire(m, 1, 7, 6);
  assert.equal(actFire(m, 0, 1, 0).events[0].res, 'deflect', 'still hidden on the second enemy turn');
  actFire(m, 1, 6, 5);
  assert.equal(m.players[1].cloak, null, 'two enemy turns later it is gone');
  assert.equal(actFire(m, 0, 0, 0).events[0].res, 'hit');
  // warp shot ignores a cloak
  const w = charged(['warpshot', 'cloakfield']);
  actFire(w, 0, 7, 7);
  R.act(w, 1, { t: 'power', x: 0, y: 0, r: 0 });
  actFire(w, 1, 6, 6);
  w.players[0].charge = 99; w.players[0].cool = 0;
  assert.equal(R.act(w, 0, { t: 'power', x: 1, y: 0, r: 0 }).events.find((e) => e.k === 'shot').res, 'hit');
});

test('mines: a shot on one ends the shooter\'s turn', () => {
  const m = charged([null, 'lobsterpots'], { shots: 3 });
  actFire(m, 0, 7, 7); actFire(m, 0, 6, 7); actFire(m, 0, 7, 6);
  R.act(m, 1, { t: 'power', x: 0, y: 0, r: 0 });
  const mines = m.players[1].mines;
  assert.equal(mines.length, 3);
  actFire(m, 1, 6, 6); actFire(m, 1, 5, 6); actFire(m, 1, 6, 5);
  const r = actFire(m, 0, mines[0][0], mines[0][1]);
  assert.equal(r.events[0].res, 'mine');
  assert.equal(m.turn, 1, 'turn over at once');
  assert.equal(m.players[1].mines.length, 2);
  // and it gives the shooter away: the mine's owner now sees one of the shooter's ship parts
  const [sx, sy] = r.events[0].snag;
  assert.ok(CELLS.some(([a, b]) => a === sx && b === sy), 'a real ship part');
  assert.equal(m.players[1].board[sy * 8 + sx], K.SEEN_SHIP);
  // re-using it tops the field back up to 3, never more
  m.players[1].charge = 99; m.players[1].cool = 0; m.players[1].used = false;
  assert.ok(R.act(m, 1, { t: 'power', x: 0, y: 0, r: 0 }).ok);
  assert.equal(m.players[1].mines.length, 3);
  assert.ok(!R.canPower({ ...m, turn: 1 }, 1), 'nothing to add while 3 are out');
});

test('mines matter at one shot a turn: the snag shows a ship part even when the turn would end anyway', () => {
  const m = charged([null, 'lobsterpots']);
  actFire(m, 0, 7, 7);
  R.act(m, 1, { t: 'power', x: 0, y: 0, r: 0 });
  actFire(m, 1, 6, 6);
  const [mx, my] = m.players[1].mines[0];
  const r = actFire(m, 0, mx, my);
  assert.equal(r.events[0].res, 'mine');
  assert.ok(r.events[0].snag);
  assert.equal(R.viewFor(m, 1).me.board.filter((k) => k === K.SEEN_SHIP).length, 1);
});

test('what you see: never the enemy ships, mines, decoy or cloak; private events stay private', () => {
  const m = charged([null, 'lobsterpots']);
  actFire(m, 0, 7, 7);
  const r = R.act(m, 1, { t: 'power', x: 0, y: 0, r: 0 });
  const v = R.viewFor(m, 0);
  const text = JSON.stringify(v.foe);
  assert.ok(!('ships' in v.foe) && !('mines' in v.foe) && !('decoy' in v.foe && v.foe.decoy) && !('cloak' in v.foe));
  assert.ok(v.foe.fleet.every((s) => s.cells === null), 'no cells of ships still afloat');
  assert.ok(!text.includes('"hp"'));
  const mineEv = R.eventsFor(r.events, 0).find((e) => e.k === 'mines');
  assert.equal(mineEv.priv, undefined, 'the other side is not told where');
  assert.ok(R.eventsFor(r.events, 1).find((e) => e.k === 'mines').priv.cells.length === 3);
  // once sunk, a ship's cells are shown
  passTurn(m, 0);
  actFire(m, 0, 7, 0);
  assert.deepEqual(R.viewFor(m, 0).foe.fleet[5].cells, [[7, 0]]);
});

test('a match is plain data: it survives a trip through JSON (the room server stores it)', () => {
  const m = charged(['fishfinder', 'cloakfield']);
  actFire(m, 0, 0, 0);
  const copy = JSON.parse(JSON.stringify(m));
  assert.deepEqual(copy, m);
  actFire(copy, 1, 6, 6);
  assert.equal(copy.turn, 0);
});

test('fleetFor: own faction fleet, a guest gets the world\'s side, a custom fleet wins', () => {
  assert.deepEqual(R.fleetFor('shardbelt', 'chompa', 0), worldById('shardbelt').factions[1].fleet);
  assert.deepEqual(R.fleetFor('shardbelt', 'varga', 1), worldById('shardbelt').factions[0].fleet);
  assert.deepEqual(R.fleetFor('shardbelt', 'ottoline', 1), worldById('shardbelt').factions[1].fleet);
  assert.deepEqual(R.fleetFor('brinewake', 'ottoline', 0, ['bobber']), ['bobber']);
});

test('rules are cleaned', () => {
  assert.deepEqual(R.cleanRules({ shots: 9, extra: 'yes', charge: 'warp', first: 3 }), R.DEFAULT_RULES);
  assert.equal(R.cleanRules({ shots: 'fleet' }).shots, 'fleet');
});

test('final boards exist only once the match is over, with every ship, mine and shot', () => {
  const m = smallMatch({ powers: [null, 'lobsterpots'] });
  assert.equal(R.finalBoards(m), null);
  assert.equal(R.viewFor(m, 0).final, null);
  assert.equal(R.viewFor(m, 1).final, null);
  for (const [x, y] of CELLS) { if (m.over) break; actFire(m, 0, x, y); passTurn(m, 0); }
  assert.ok(m.over);
  const f = R.viewFor(m, 0).final;
  assert.equal(f.length, 2);
  assert.ok(f[1].ships.every((s) => s.sunk), 'the loser: every ship a wreck');
  assert.ok(f[0].ships.some((s) => !s.sunk), 'the winner: ships never found are there too');
  assert.equal(f[0].ships.length, FLEET.length);
  assert.ok(f[0].incoming.some((k) => k === K.MISS), 'their misses on my waters are kept');
  assert.deepEqual(R.viewFor(m, 1).final, f, 'both sides see the same final boards');
});

test('full control: sized worlds, fleet cuts, per-side powers, hazards one by one', async () => {
  const { worldById, sizedId } = await import('../public/js/data/worlds.js');
  const w = worldById(sizedId('wellspring', 14));
  assert.equal(w.grid.length, 14); assert.equal(w.grid[0].length, 14); assert.equal(w.base, 'wellspring');
  assert.equal(w.grid.join('').split('O').length - 1, worldById('wellspring').grid.join('').split('O').length - 1, 'wells stay single cells');
  assert.equal(sizedId('brinewake', 8), 'brinewake', 'the own size is the world itself');
  assert.equal(worldById('brinewake@9'), null);
  const g = R.makeGrid(worldById('brinewake'));
  assert.deepEqual(R.shapeFleet(FLEET, { ships: 2 }, g), FLEET.slice(0, 2));
  assert.ok(R.shapeFleet(FLEET, { maxSize: 2 }, g).every((id) => ['reedskiff', 'gulldinghy', 'bobber'].includes(id)));
  assert.ok(R.shapeFleet(['netjunk', 'lanternketch'], { odd: false }, g).every((id) => id !== 'netjunk'), 'the L-shaped junk goes');
  // never more than the grid can hold: the biggest go first
  const huge = ['lanternketch', 'lanternketch', 'lanternketch', 'lanternketch', 'lanternketch', 'lanternketch', 'lanternketch', 'lanternketch'];
  assert.ok(R.shapeFleet(huge, {}, g).length * 4 <= R.fleetRoom(g));
  // powers per side
  const m = smallMatch({ rules: { pow0: 'warpshot', pow1: 'random' } });
  assert.equal(m.players[0].power, 'warpshot');
  assert.ok(R.PICKABLE_POWERS.includes(m.players[1].power));
  assert.equal(R.cleanRules({ pow0: 'b_broadside' }).pow0, 'own', 'boss powers are not on the list');
  // hazards one by one: currents off, wells still on
  const d = R.createMatch({ world: 'tidewrack', fleets: [['reedskiff'], ['reedskiff']], captains: [null, null], places: [[{ x: 0, y: 0, r: 0, f: 0 }], [{ x: 0, y: 0, r: 0, f: 0 }]], rules: { currents: false }, seed: 3 });
  const gt = R.gridOf(d);
  for (let y = 0; y < gt.h; y++) for (let x = 0; x < gt.w; x++) if ('<>^v'.includes(gt.ch[y * gt.w + x])) assert.deepEqual(R.bend(d, x, y), [x, y]);
});
