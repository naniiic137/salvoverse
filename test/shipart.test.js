// Ship art: every ship and creature draws in every rotation and flip, each of its
// cells gets painted (no holes, nothing outside its cells), the bow and stern are
// found, and damage, armour and sinking each change the picture.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHIPS } from '../public/js/data/ships.js';
import { transform } from '../public/js/rules.js';
import { drawShip, shipLayout, shipTones, SHIP_LOOKS } from '../public/js/shipart.js';

/** A pretend canvas that remembers every rectangle painted. */
function mockCtx() {
  const rects = [];
  return {
    rects, globalAlpha: 1, fillStyle: '#000',
    save() {}, restore() {},
    fillRect(x, y, w, h) { rects.push({ x, y, w, h, c: this.fillStyle }); },
  };
}
const CS = 20;
const norm = (cells) => { const mx = Math.min(...cells.map((c) => c[0])), my = Math.min(...cells.map((c) => c[1])); return cells.map(([x, y]) => [x - mx, y - my]); };
const solid = (r) => !String(r.c).startsWith('rgba(0,0,0');

test('every ship has art in all 8 orientations: each cell painted, nothing outside its cells', () => {
  for (const ship of SHIPS) {
    for (let r = 0; r < 4; r++) for (let f = 0; f < 2; f++) {
      const cells = norm(transform(ship.cells, r, f));
      const ctx = mockCtx();
      drawShip(ctx, ship, cells, CS, 0, 0, { shadow: false });
      const inShip = (x, y) => cells.some(([a, b]) => x >= a * CS && x < (a + 1) * CS && y >= b * CS && y < (b + 1) * CS);
      for (const [a, b] of cells) {
        const n = ctx.rects.filter((q) => solid(q) && q.x < (a + 1) * CS && q.x + q.w > a * CS && q.y < (b + 1) * CS && q.y + q.h > b * CS).length;
        assert.ok(n >= 3, `${ship.id} r${r} f${f}: cell ${a},${b} painted (${n})`);
      }
      for (const q of ctx.rects) assert.ok(inShip(q.x, q.y) && inShip(q.x + q.w - 1, q.y + q.h - 1), `${ship.id} r${r} f${f}: a rect strays outside its cells`);
    }
  }
});

test('every look has its own colours; layout finds one bow and faces every cell somewhere', () => {
  for (const look of SHIP_LOOKS) { const t = shipTones({ look, hue: 120 }); for (const k of ['body', 'light', 'dark', 'deck', 'accent']) assert.match(t[k], /^#[0-9a-f]{6}$/, `${look}.${k}`); }
  for (const ship of SHIPS) {
    const lay = shipLayout(ship.cells);
    assert.equal(lay.length, ship.size);
    for (const c of lay) assert.equal(Math.abs(c.d[0]) + Math.abs(c.d[1]), 1, ship.id);
    if (ship.size === 1) assert.equal(lay[0].role, 'solo');
    else if (lay.some((c) => c.n.L + c.n.R + c.n.U + c.n.D === 1)) assert.equal(lay.filter((c) => c.role === 'bow').length, 1, `${ship.id} has a bow`);
  }
  // a straight line faces right with the bow on the right end
  const line = shipLayout([[0, 0], [1, 0], [2, 0]]);
  assert.deepEqual(line.map((c) => c.role), ['stern', 'mid', 'bow']);
  assert.deepEqual(line[2].d, [1, 0]);
  // across a wrapping edge the two halves still join
  const wrapped = shipLayout([[9, 0], [0, 0]], { gw: 10, gh: 10, wrap: true });
  assert.ok(wrapped.every((c) => c.n.L || c.n.R));
});

test('damage states: dents, holes, armour and sinking each change the picture', () => {
  const ship = SHIPS.find((s) => s.id === 'lanternketch');
  const draw = (o) => { const ctx = mockCtx(); drawShip(ctx, ship, ship.cells, CS, 0, 0, { shadow: false, t: 0, ...o }); return JSON.stringify(ctx.rects); };
  const max = ship.cells.map(() => 1), max2 = ship.cells.map(() => 2);
  const clean = draw({ hp: [1, 1, 1, 1], max });
  const holed = draw({ hp: [1, 0, 1, 1], max });
  const dented = draw({ hp: [2, 1, 2, 2], max: max2 });
  const armoured = draw({ hp: [2, 2, 2, 2], max: max2 });
  const sunk = draw({ hp: [0, 0, 0, 0], max });
  assert.equal(new Set([clean, holed, dented, armoured, sunk]).size, 5);
  // a hole smokes and flickers: it moves over time
  const ctxA = mockCtx(), ctxB = mockCtx();
  drawShip(ctxA, ship, ship.cells, CS, 0, 0, { hp: [1, 0, 1, 1], max, t: 0 });
  drawShip(ctxB, ship, ship.cells, CS, 0, 0, { hp: [1, 0, 1, 1], max, t: 400 });
  assert.notEqual(JSON.stringify(ctxA.rects), JSON.stringify(ctxB.rects));
});
