// Speed guards: a grid that has nothing new to show is not drawn again, the still water and
// labels are painted once (not every frame), a captain is repainted only when the pose or step
// changes, and power diagrams only when their step changes. (A pretend canvas counts the work.)

import { test } from 'node:test';
import assert from 'node:assert/strict';

/** What every pretend canvas has drawn (shared: the grids paint their still layer into a canvas of their own). */
const calls = { fillRect: 0, drawImage: 0, clearRect: 0 };
/** A pretend 2D canvas that counts what is drawn. */
function fakeCanvas() {
  const ctx = new Proxy({ calls }, { get: (o, k) => (k in o ? o[k] : k in calls ? (...a) => { calls[k]++; void a; } : typeof k === 'string' && /^(save|restore|translate|scale|beginPath|moveTo|lineTo|fill|strokeRect|fillText|getImageData|putImageData)$/.test(k) ? () => ({ data: [] }) : undefined), set: (o, k, v) => { o[k] = v; return true; } });
  const listeners = {};
  return { width: 0, height: 0, style: {}, calls, setAttribute: () => {}, getContext: () => ctx, addEventListener: (t, f) => { listeners[t] = f; }, parentElement: { getBoundingClientRect: () => ({ width: 400, height: 400 }) }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 400 }) };
}
globalThis.document = { createElement: () => fakeCanvas() };
globalThis.performance ??= { now: () => Date.now() };

const { createBoard } = await import('../public/js/board.js');
const { worldById } = await import('../public/js/data/worlds.js');
const { paintCaptain } = await import('../public/js/sprites.js');
const { captainById } = await import('../public/js/data/captains.js');
const { diagramCanvas } = await import('../public/js/kit.js');
const { powerById } = await import('../public/js/data/powers.js');
const { createMatch, viewFor, autoPlace, makeGrid, makeRng, fleetFor } = await import('../public/js/rules.js');

function battleView(worldId = 'brinewake') {
  const g = makeGrid(worldById(worldId)), rng = makeRng(5);
  const f = [fleetFor(worldId, 'ottoline', 0), fleetFor(worldId, 'hollis', 1)];
  const m = createMatch({ world: worldId, fleets: f, captains: ['ottoline', 'hollis'], places: [autoPlace(g, f[0], rng), autoPlace(g, f[1], rng)], rules: { shots: 1 }, seed: 3 });
  return viewFor(m, 0);
}

test('an enemy grid with nothing new is not drawn again', () => {
  const cv = fakeCanvas(), b = createBoard(cv);
  b.fit(worldById('brinewake'), true);
  const view = battleView();
  const o = { side: 'foe', view, markers: 'safe', anim: 'full', speed: 1, cursor: [2, 2], aim: [[2, 2]], aimOk: true };
  for (let t = 0; t < 2000; t += 16) b.draw({ ...o, t });
  assert.equal(b.paints, 1, 'two seconds of the same frame: drawn once');
  b.draw({ ...o, t: 2100, cursor: [3, 2], aim: [[3, 2]] });
  assert.equal(b.paints, 2, 'the cursor moved: drawn again');
  b.effect('hit', 3, 2, 300);
  b.draw({ ...o, t: 2200, cursor: [3, 2], aim: [[3, 2]] });
  assert.equal(b.paints, 3, 'a blast plays: drawn while it lasts');
});

test('your own grid (ships with lamps and smoke) draws at most 8 times a second', () => {
  const cv = fakeCanvas(), b = createBoard(cv);
  b.fit(worldById('brinewake'), true);
  const view = battleView();
  for (let t = 0; t < 1000; t += 16) b.draw({ side: 'me', view, markers: 'safe', anim: 'full', speed: 1, t });
  assert.ok(b.paints <= 9, `drew ${b.paints} times in a second`);
  const before = b.paints;
  for (let t = 0; t < 1000; t += 16) b.draw({ side: 'me', view, markers: 'safe', anim: 'off', speed: 1, t });
  assert.equal(b.paints - before, 1, 'animations off: one drawing, then nothing');
});

test('the water and labels are painted once, not every frame', () => {
  const cv = fakeCanvas(), b = createBoard(cv);
  b.fit(worldById('frostmere'), true);
  const view = battleView('frostmere');
  b.draw({ side: 'foe', view, markers: 'safe', anim: 'full', speed: 1, t: 0, cursor: [0, 0] });
  const first = cv.calls.fillRect;
  b.draw({ side: 'foe', view, markers: 'safe', anim: 'full', speed: 1, t: 10, cursor: [1, 0] });
  const second = cv.calls.fillRect - first;
  assert.ok(second < first / 3, `a new frame costs ${second} rectangles, the first ${first}`);
});

test('a captain is repainted only when the pose or step changes', () => {
  const cv = fakeCanvas(); cv.width = 72; cv.height = 117;
  const c = captainById('ottoline');
  let n = 0;
  for (let t = 0; t < 500; t += 16) { const before = cv.calls.clearRect; paintCaptain(cv, c.id, c.look, t); n += cv.calls.clearRect - before; }
  assert.ok(n <= 3, `repainted ${n} times in half a second`);
});

test('a power diagram is redrawn only when its step changes (every 0.7 s)', () => {
  const d = diagramCanvas(powerById('fishfinder'), 8);
  const ctx = d.getContext('2d');
  const before = ctx.calls.clearRect;
  for (let t = 1; t < 700; t += 16) d._draw(t);
  assert.ok(ctx.calls.clearRect - before <= 2);
});
