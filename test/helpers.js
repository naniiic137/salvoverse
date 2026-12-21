// Shared bits for the tests: a small known match on the 8×8 first world.

import { createMatch, act, K } from '../public/js/rules.js';

/** Brinewake's guild fleet, laid out by hand:
 *  row 0: lantern ketch x0-3, bell buoy x7 · row 2: tern cutter x0-2 · rows 4-5: net junk (0,4)(1,4)(0,5)
 *  row 7: reed skiff x0-1, gull dinghy x4-5 */
export const FLEET = ['lanternketch', 'terncutter', 'netjunk', 'reedskiff', 'gulldinghy', 'bobber'];
export const PLACES = [{ x: 0, y: 0, r: 0, f: 0 }, { x: 0, y: 2, r: 0, f: 0 }, { x: 0, y: 4, r: 0, f: 0 }, { x: 0, y: 7, r: 0, f: 0 }, { x: 4, y: 7, r: 0, f: 0 }, { x: 7, y: 0, r: 0, f: 0 }];
/** Every cell of that fleet. */
export const CELLS = [[0, 0], [1, 0], [2, 0], [3, 0], [7, 0], [0, 2], [1, 2], [2, 2], [0, 4], [1, 4], [0, 5], [0, 7], [1, 7], [4, 7], [5, 7]];
const isShip = (x, y) => CELLS.some(([a, b]) => a === x && b === y);
/** Empty water in that layout, bottom-right first. */
export const EMPTY = [];
for (let y = 7; y >= 0; y--) for (let x = 7; x >= 0; x--) if (!isShip(x, y)) EMPTY.push([x, y]);

export function smallMatch({ powers = [null, null], rules = {}, places = [PLACES, PLACES], seed = 7, fleets = [FLEET, FLEET], world = 'brinewake', boss = null } = {}) {
  return createMatch({ world, fleets, captains: [null, null], powers, places, rules: { shots: 1, ...rules }, seed, boss });
}

export function actFire(m, seat, x, y) { const r = act(m, seat, { t: 'fire', x, y }); if (!r.ok) throw new Error(`fire ${x},${y}: ${r.why}`); return r; }

/** The other side wastes its shots on empty water until it is seat's turn again. */
export function passTurn(m, seat) {
  const other = 1 - seat;
  let guard = 0;
  while (m.turn === other && !m.over && guard++ < 60) {
    const spot = EMPTY.find(([x, y]) => m.players[other].board[y * m.w + x] === K.UNKNOWN);
    actFire(m, other, spot[0], spot[1]);
  }
}
