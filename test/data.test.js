// The game's content: every world has its own captains, fleets and powers, nothing
// is missing its art or power, shapes are real polyominoes, and fleets fit their worlds.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLDS, factionFleet } from '../public/js/data/worlds.js';
import { CAPTAINS, captainsOf } from '../public/js/data/captains.js';
import { SHIPS, FLEET_SHIPS, shipById } from '../public/js/data/ships.js';
import { POWERS, powerById } from '../public/js/data/powers.js';
import { BOSSES, BOSS_BY_WORLD } from '../public/js/data/bosses.js';
import { makeGrid, autoPlace, makeRng, checkFleet, openCount } from '../public/js/rules.js';
import { readFileSync } from 'node:fs';

const LOOKS = ['hull', 'sub', 'beast', 'shell', 'ice', 'golem', 'barge', 'glass', 'fort', 'robot', 'rocket', 'saucer', 'alien', 'crystal', 'void', 'hive'];
const SPECIES = ['human', 'fish', 'alien', 'robot', 'golem', 'yeti', 'glass', 'void', 'crystal', 'insect'];
const MECHS = ['reveal', 'fire', 'torpedo', 'count', 'chain', 'warp', 'random', 'double', 'decoy', 'repair', 'veil', 'mines'];

test('the counts the owner asked for', () => {
  assert.ok(WORLDS.length >= 12, `${WORLDS.length} worlds`);
  assert.ok(CAPTAINS.length >= 24, `${CAPTAINS.length} captains`);
  assert.ok(FLEET_SHIPS.length >= 40, `${FLEET_SHIPS.length} ship designs`);
  assert.equal(BOSSES.length, WORLDS.length);
  const sizes = new Set(FLEET_SHIPS.map((s) => s.size));
  for (let n = 1; n <= 9; n++) assert.ok(sizes.has(n), `a ship of ${n} cells`);
});

test('every world has its own captains, fleet, powers and boss', () => {
  for (const w of WORLDS) {
    const caps = captainsOf(w.id);
    assert.ok(caps.length >= 2 && caps.length <= 4, `${w.id}: ${caps.length} captains`);
    for (const f of w.factions) {
      assert.ok(caps.some((c) => c.faction === f.id), `${w.id}: faction ${f.id} has a captain`);
      assert.ok(f.fleet.length >= 4, `${w.id}/${f.id} fleet`);
      for (const id of f.fleet) {
        const s = shipById(id);
        assert.ok(s, `${w.id}: ship ${id} exists`);
        assert.equal(s.world, w.id, `${id} belongs to ${w.id} (themed fleet)`);
        assert.ok(!s.boss, `${id} is not a boss flagship`);
      }
    }
    for (const c of caps) assert.ok(w.factions.some((f) => f.id === c.faction), `${c.id}'s faction is in ${w.id}`);
    const powers = caps.map((c) => c.power);
    assert.equal(new Set(powers).size, powers.length, `${w.id}: its captains' powers differ`);
    const b = BOSS_BY_WORLD[w.id];
    assert.ok(b, `${w.id} has a boss`);
    assert.equal(shipById(b.flagship).world, w.id, `${b.id}'s flagship is from its world`);
    for (const e of b.escorts) assert.equal(shipById(e).world, w.id, `${b.id} escort ${e} is from its world`);
    if (b.spawn) assert.equal(shipById(b.spawn).world, w.id);
  }
});

test('every power is defined, used, and themed per world', () => {
  for (const c of CAPTAINS) {
    const p = powerById(c.power);
    assert.ok(p, `${c.id}: power ${c.power}`);
    assert.ok(!p.boss, `${c.id} doesn't have a boss power`);
  }
  for (const b of BOSSES) { const p = powerById(b.power); assert.ok(p && p.boss, `${b.id}: boss power ${b.power}`); }
  const used = new Set([...CAPTAINS.map((c) => c.power), ...BOSSES.map((b) => b.power)]);
  for (const p of Object.values(POWERS)) {
    assert.ok(used.has(p.id), `${p.id} is used by someone`);
    assert.ok(MECHS.includes(p.mech), `${p.id}: mech ${p.mech}`);
    assert.ok(typeof p.desc === 'string' && p.desc.length > 10, `${p.id} has a description`);
    assert.ok(Number.isInteger(p.cost) && p.cost > 0 && Number.isInteger(p.cool) && p.cool >= 0);
  }
  // no two worlds share a captain power
  const seen = new Map();
  for (const c of CAPTAINS) { if (seen.has(c.power)) assert.equal(seen.get(c.power), c.world, `${c.power} used in two worlds`); seen.set(c.power, c.world); }
});

test('every captain and boss has art the sprite drawer knows', () => {
  const src = readFileSync(new URL('../public/js/sprites.js', import.meta.url), 'utf8');
  for (const who of [...CAPTAINS.map((c) => [c.id, c.look]), ...BOSSES.map((b) => [b.id, b.look])]) {
    const [id, look] = who;
    assert.ok(SPECIES.includes(look.species || 'human'), `${id}: species ${look.species}`);
    for (const k of ['skin', 'hair', 'coat', 'coat2', 'eye']) assert.match(look[k] || '', /^#[0-9a-f]{6}$/i, `${id}: ${k}`);
    if (look.hat && look.hat !== 'none') assert.ok(src.includes(`hat === '${look.hat}'`), `${id}: hat ${look.hat} is drawn`);
    if (look.prop && look.prop !== 'none') assert.ok(src.includes(`prop === '${look.prop}'`), `${id}: prop ${look.prop} is drawn`);
    if (look.beard && look.beard !== 'none') assert.ok(src.includes(`bd === '${look.beard}'`), `${id}: beard ${look.beard} is drawn`);
  }
  const shipSrc = readFileSync(new URL('../public/js/shipart.js', import.meta.url), 'utf8');
  for (const s of SHIPS) { assert.ok(LOOKS.includes(s.look), `${s.id}: look ${s.look}`); assert.ok(shipSrc.includes(`'${s.look}'`), `${s.look} is drawn`); }
});

test('ships are joined shapes (side by side), names and ids are unique', () => {
  assert.equal(new Set(SHIPS.map((s) => s.id)).size, SHIPS.length);
  assert.equal(new Set(SHIPS.map((s) => s.name)).size, SHIPS.length);
  assert.equal(new Set(CAPTAINS.map((c) => c.id)).size, CAPTAINS.length);
  assert.equal(new Set(CAPTAINS.map((c) => c.name)).size, CAPTAINS.length);
  for (const s of SHIPS) {
    const key = new Set(s.cells.map(([x, y]) => `${x},${y}`));
    const seen = new Set(['0,0'].filter(() => false));
    const stack = [s.cells[0]];
    while (stack.length) {
      const [x, y] = stack.pop(), k = `${x},${y}`;
      if (seen.has(k) || !key.has(k)) continue;
      seen.add(k);
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    assert.equal(seen.size, s.cells.length, `${s.id} is one joined piece`);
    if (!s.boss) assert.ok(s.size >= 1 && s.size <= 9, `${s.id} size`);
    for (const a of s.armor || []) assert.ok(a >= 0 && a < s.size, `${s.id} armour index ${a}`);
  }
});

test('world grids are well formed', () => {
  for (const w of WORLDS) {
    const width = w.grid[0].length;
    for (const row of w.grid) { assert.equal(row.length, width, `${w.id} rows`); assert.match(row, /^[.#_<>^vO]+$/, `${w.id} legend`); }
    assert.ok(width >= 8 && width <= 16 && w.grid.length >= 8 && w.grid.length <= 16, `${w.id} size`);
    for (const k of ['bg', 'bg2', 'grid', 'line', 'glow', 'accent']) assert.match(w.pal[k], /^#[0-9a-f]{6}$/i, `${w.id} pal.${k}`);
    assert.ok(['waves', 'bubbles', 'gulls', 'snow', 'current', 'embers', 'shimmer', 'beam', 'stars', 'asteroids', 'nebula', 'streams', 'vortex', 'halo', 'hive'].includes(w.backdrop), `${w.id} backdrop`);
  }
  assert.equal(new Set(WORLDS.map((w) => w.backdrop)).size, WORLDS.length, 'every world has its own backdrop');
});

test('every faction fleet fits its world, with and without touching', () => {
  for (const w of WORLDS) {
    const g = makeGrid(w);
    for (const f of w.factions) {
      const total = f.fleet.reduce((a, id) => a + shipById(id).size, 0);
      assert.ok(total <= openCount(g) * 0.35, `${w.id}/${f.id}: ${total} cells of ${openCount(g)}`);
      for (const touch of [true, false]) for (let seed = 1; seed <= 4; seed++) {
        const p = autoPlace(g, f.fleet, makeRng(seed), { touch });
        assert.ok(p, `${w.id}/${f.id} places (touch ${touch}, seed ${seed})`);
        assert.ok(checkFleet(g, f.fleet, p, touch).ok);
      }
    }
    assert.deepEqual(factionFleet(w, 'nope'), w.factions[0].fleet);
  }
});

test('nothing borrowed: no famous brand or ship-class names', () => {
  const banned = /battleship|hasbro|milton bradley|aircraft carrier|\bcruiser\b|\bdestroyer\b|\bsubmarine\b|patrol boat/i;
  const all = [...SHIPS.map((s) => `${s.name} ${s.blurb}`), ...CAPTAINS.map((c) => `${c.name} ${c.title} ${c.line}`), ...WORLDS.map((w) => `${w.name} ${w.blurb}`), ...BOSSES.map((b) => `${b.name} ${b.title} ${b.taunt}`), ...Object.values(POWERS).map((p) => `${p.name} ${p.desc}`)];
  for (const t of all) assert.doesNotMatch(t, banned, t);
  for (const f of ['index.html', 'js/main.js', 'manifest.webmanifest']) assert.doesNotMatch(readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8'), /battleship|hasbro/i, f);
});
