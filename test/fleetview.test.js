// The remaining-fleet panel in battle (fleetview.js): what each ship card says, and that the
// ships are sized to fill their room without spilling out of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatCells, fleetCards, fleetLayout } from '../public/js/fleetview.js';
import { WORLDS } from '../public/js/data/worlds.js';
import { shipById } from '../public/js/data/ships.js';

test('flatCells lays a tall ship down (never taller than wide) and keeps the cell order', () => {
  const tall = [[0, 0], [0, 1], [0, 2], [1, 2]];
  const f = flatCells(tall);
  assert.deepEqual([f.cols, f.rows], [3, 2]);
  assert.deepEqual(f.cells, [[0, 0], [1, 0], [2, 0], [2, 1]]);
  const wide = flatCells([[2, 5], [3, 5]]);
  assert.deepEqual([wide.cols, wide.rows, wide.cells], [2, 1, [[0, 0], [1, 0]]]);
});

test('your ships: hits per ship, sunk ones say Sunk; enemy ships never tell which one you hit', () => {
  const mine = [
    { id: 'a', name: 'Skiff', cells: [[0, 0], [1, 0], [2, 0]], hp: [1, 0, 1], max: [1, 1, 1], sunk: false },
    { id: 'b', name: 'Raft', cells: [[0, 0], [1, 0]], hp: [1, 1], max: [1, 1], sunk: false },
    { id: 'c', name: 'Fort', cells: [[0, 0], [1, 0]], hp: [1, 2], max: [2, 2], sunk: false },
    { id: 'd', name: 'Buoy', cells: [[0, 0]], hp: [0], max: [1], sunk: true },
  ];
  const c = fleetCards(mine, true);
  assert.deepEqual(c.map((x) => x.label), ['1/3 hit', '2 cells', '1/2 hit', 'Sunk']);
  assert.deepEqual(c.map((x) => x.hits), [1, 0, 1, 1]);
  assert.match(c[0].tip, /Skiff: 1 of 3 cells hit/);
  assert.deepEqual(fleetCards(mine, true, true).map((x) => x.label), ['1/3', '2', '1/2', 'Sunk']);
  const foe = fleetCards([{ id: 'x', name: 'Ketch', size: 4, sunk: false }, { id: 'y', name: 'Dory', size: 1, sunk: true }], false);
  assert.deepEqual(foe.map((x) => x.label), ['4 cells', 'Sunk']);
  assert.ok(foe.every((x) => x.hits === null), 'no hit count for enemy ships');
  for (const x of [...c, ...foe]) for (const s of [x.label, x.tip]) assert.doesNotMatch(s, /null|undefined|NaN/);
});

test('fleetLayout picks the biggest cell size that fits, wraps only when it must, and never spills', () => {
  const items = [{ cols: 5, rows: 1, labW: 50 }, { cols: 3, rows: 3, labW: 50 }, { cols: 2, rows: 1, labW: 50 }];
  const roomy = fleetLayout(items, { maxW: 600, maxH: 84, max: 22, labH: 17, pad: 2, gap: 8 });
  assert.equal(roomy.lines, 1);
  assert.ok(roomy.fits && roomy.height <= 84);
  assert.equal(roomy.fc, Math.floor((84 - 17 - 4) / 3), 'the 3-row ship sets the size');
  const tight = fleetLayout(items, { maxW: 600, maxH: 40, max: 22, labH: 0, pad: 2 });
  assert.ok(tight.fc < roomy.fc + 10 && tight.fits);
  // every real fleet fits a PC panel (626 × 84) and a phone strip (308 × 34, labels on the art) at a useful size
  for (const w of WORLDS) for (const f of w.factions) {
    const its = f.fleet.map((id) => { const s = flatCells(shipById(id).cells); return { cols: s.cols, rows: s.rows, labW: 60 }; });
    const pc = fleetLayout(its, { maxW: 626, maxH: 84, min: 8, max: 22, labH: 17, pad: 2, gap: 8 });
    assert.ok(pc.fits && pc.fc >= 12, `${w.id}/${f.id} PC fc ${pc.fc}`);
    const ph = fleetLayout(its.map((x) => ({ ...x, labW: 20 })), { maxW: 308, maxH: 34, min: 5, max: 14, labH: 0, pad: 2, gap: 4 });
    assert.ok(ph.fits && ph.fc >= 8, `${w.id}/${f.id} phone fc ${ph.fc}`);
  }
});

test('a very tall ship (a boss flagship) is drawn smaller instead of shrinking every other ship', async () => {
  const { cellFor } = await import('../public/js/fleetview.js');
  const normal = [{ cols: 5, rows: 1, labW: 50 }, { cols: 3, rows: 3, labW: 50 }];
  const withBoss = [...normal, { cols: 5, rows: 5, labW: 50 }];
  const o = { maxW: 626, maxH: 84, max: 22, labH: 17, pad: 2, gap: 8 };
  assert.equal(fleetLayout(withBoss, o).fc, fleetLayout(normal, o).fc);
  assert.equal(cellFor(20, 5), 12);
  assert.equal(cellFor(20, 3), 20);
});
