// Every power in the game. Each captain has one; bosses have their own big ones.
// A power is a "mech" (what it does: rules.js runs it) plus its numbers and words.
//
// mech:  reveal  look at the cells of a pattern (ship or water) without firing
//        fire    fire at every cell of a pattern
//        torpedo run along a row (or a column) from the edge until it hits something
//        count   tell how many unhit ship cells are in a row (or column)
//        chain   fire one shot; on a hit, the spark jumps to up to `n` touching ship cells
//        warp    one shot that goes through cloaks and armour
//        random  fire `n` shots at cells you have not tried yet
//        double  `n` more shots this turn
//        decoy   a fake 2-cell hull appears in your waters (it soaks hits, it isn't needed to win)
//        repair  mend the newest hit on your most damaged ship that is still afloat
//        veil    hide your biggest ship for 2 enemy turns: shots on it bounce off, scans miss it
//        mines   hide `n` mines in your waters: a shot on one ends that player's turn
// pattern (reveal / fire): sq3, sq2, plus, x, ring, diamond, line3, line5, rowalt (every other cell of a row), row
// rot: true = the R key / rotate button turns it (row ↔ column).
// cost: charge points needed. cool: turns it rests after use (it does not charge while resting).

const P = (id, name, mech, o) => ({ id, name, mech, pattern: 'single', n: 0, rot: false, cost: 5, cool: 1, ...o });

export const POWERS = Object.fromEntries([
  // Brinewake
  P('fishfinder', 'Fishfinder', 'reveal', { pattern: 'sq3', cost: 11, desc: 'Look at a 3×3 patch of water: see every ship part in it.' }),
  P('lobsterpots', 'Lobster Pots', 'mines', { n: 3, cost: 1, desc: 'Hide up to 3 pots in your waters (free: you still fire). A shot on one ends the enemy\'s turn and shows you one of their ship parts.' }),
  // Kelpmarrow
  P('inkcloud', 'Ink Cloud', 'veil', { cost: 2, cool: 3, desc: 'Hide your biggest ship in ink for 2 enemy turns: shots bounce off it.' }),
  P('pearlburst', 'Pearl Burst', 'fire', { pattern: 'plus', cost: 10, desc: 'Fire at a plus of 5 cells.' }),
  // Gullspire
  P('grapeshot', 'Grapeshot Flare', 'fire', { pattern: 'x', cost: 11, desc: 'Fire at an X of 5 cells.' }),
  P('broadside2', 'Double Broadside', 'double', { n: 2, cost: 4, desc: 'Two more shots this turn.' }),
  // Frostmere
  P('frostline', 'Frost Line', 'fire', { pattern: 'rowalt', rot: true, cost: 9, cool: 2, desc: 'Fire at every other cell of a row, starting from the cell you pick. Turn: a column.' }),
  P('icepatch', 'Ice Patch', 'repair', { cost: 2, desc: 'Freeze shut the newest hole in your most damaged ship (more holes when the enemy fires several shots a turn).' }),
  // Tidewrack
  P('railtorpedo', 'Rail Torpedo', 'torpedo', { rot: true, cost: 10, desc: 'A torpedo runs along the row from the left edge and hits the first thing in its way. Turn: down a column.' }),
  P('depthcharge', 'Depth Charge', 'fire', { pattern: 'sq2', cost: 9, desc: 'Fire at a 2×2 block.' }),
  // Cindervault
  P('eruption', 'Eruption Splash', 'fire', { pattern: 'plus', cost: 10, desc: 'Lava bursts up in a plus of 5 cells.' }),
  P('ashrain', 'Ash Rain', 'random', { n: 4, cost: 8, desc: 'Ash falls on 4 cells you have not tried yet.' }),
  // Glasswater
  P('miragehull', 'Mirage Hull', 'decoy', { cost: 2, cool: 1, desc: 'A fake ship (2 cells) appears in your waters to soak up shots. Whoever sinks it loses their next turn and shows you one of their ship parts.' }),
  P('lenscount', 'Lens Count', 'count', { rot: true, cost: 1, desc: 'Count the ship parts still afloat in a row. Turn: a column.' }),
  // Lamplight
  P('linebarrage', 'Line Barrage', 'fire', { pattern: 'line3', rot: true, cost: 6, desc: 'Fire at 3 cells in a line. Turn: a column.' }),
  P('lampsweep', 'Lamp Sweep', 'reveal', { pattern: 'line5', rot: true, cost: 6, desc: 'The lighthouse beam shows 5 cells in a line. Turn: a column.' }),
  // Orbit
  P('arcrelay', 'Arc Relay', 'chain', { n: 3, cost: 4, desc: 'One shot; on a hit, a spark jumps to up to 3 touching ship parts.' }),
  P('scanline', 'Scan Line', 'reveal', { pattern: 'row', rot: true, cost: 11, cool: 2, desc: 'Scan a whole row. Turn: a column.' }),
  // Shardbelt
  P('drillshot', 'Drill Shot', 'fire', { pattern: 'line3', rot: true, cost: 6, desc: 'Fire at 3 cells in a line. Turn: a column.' }),
  P('blastcharges', 'Blast Charges', 'mines', { n: 3, cost: 1, desc: 'Hide up to 3 charges in your rocks (free: you still fire). A shot on one ends the enemy\'s turn and shows you one of their ship parts.' }),
  P('gnawswarm', 'Gnaw Swarm', 'random', { n: 3, cost: 6, desc: 'Mites chew 3 cells you have not tried yet.' }),
  P('regrow', 'Regrow Shell', 'repair', { cost: 2, desc: 'Grow back the newest bite in your most damaged creature (more bites when the enemy fires several shots a turn).' }),
  // Nebula
  P('cloakfield', 'Cloaking Field', 'veil', { cost: 2, cool: 3, desc: 'Cloak your biggest craft for 2 enemy turns: shots bounce off it and scans miss it.' }),
  P('tractorbeam', 'Tractor Beam', 'reveal', { pattern: 'line5', rot: true, cost: 7, desc: 'A beam lights up 5 cells in a line: ship parts there show. Turn: a column.' }),
  // Driftcoil
  P('warpshot', 'Warp Shot', 'warp', { cost: 1, desc: 'One shot that warps through cloaks and armour.' }),
  P('afterburn', 'Afterburn', 'double', { n: 2, cost: 4, desc: 'Two more shots this turn.' }),
  // Wellspring
  P('horizon', 'Event Horizon', 'fire', { pattern: 'ring', cost: 16, desc: 'Fire at the 8 cells round a point (not the middle).' }),
  P('vanish', 'Vanish', 'veil', { cost: 2, cool: 3, desc: 'Your biggest ship slips out of sight for 2 enemy turns: shots bounce off and scans see only water.' }),
  // Halo
  P('starfall', 'Starfall', 'random', { n: 4, cost: 8, desc: 'Stars fall on 4 cells you have not tried yet.' }),
  P('refraction', 'Refraction', 'fire', { pattern: 'x', cost: 11, desc: 'Bent light hits an X of 5 cells.' }),
  P('prismglimpse', 'Prism Glimpse', 'reveal', { pattern: 'diamond', cost: 15, desc: 'See a diamond of 13 cells.' }),
  // Hivecrown
  P('crosshatch', 'Crosshatch', 'fire', { pattern: 'plus', cost: 10, desc: 'Fire at a cross (plus) of 5 cells.' }),
  P('strafingrun', 'Strafing Run', 'fire', { pattern: 'line5', rot: true, cost: 9, cool: 2, desc: 'Fire along 5 cells in a line. Turn: a column.' }),
  P('sporeburst', 'Spore Burst', 'fire', { pattern: 'sq2', cost: 8, desc: 'Spores burst over a 2×2 block.' }),
  P('husklure', 'Husk Lure', 'decoy', { cost: 2, cool: 1, desc: 'An empty husk drifts into your waters to soak up shots. Whoever sinks it loses their next turn and shows you one of their ship parts.' }),
  // ----- boss powers: announced turns before they fire (you see where) -----
  P('b_broadside', 'Broadside', 'fire', { pattern: 'line5', rot: true, boss: true, desc: 'Fires 5 cells in a line.' }),
  P('b_starburst', 'Starburst', 'fire', { pattern: 'sq3', boss: true, desc: 'Blasts a 3×3 square.' }),
  P('b_quake', 'Quake Ring', 'fire', { pattern: 'ring', boss: true, desc: 'Shakes the 8 cells round a point.' }),
  P('b_crossfire', 'Crossfire', 'fire', { pattern: 'plus', boss: true, desc: 'Fires a plus of 5 cells.' }),
].map((p) => [p.id, p]));

export const powerById = (id) => POWERS[id] || null;

/**
 * The cells of a pattern round (x, y), as offsets [dx, dy]. rot 1 = turned (row ↔ column).
 * w, h: the grid size (for patterns that run the whole row or column).
 */
export function patternCells(pattern, rot = 0, w = 10, h = 10) {
  const turn = (list) => (rot ? list.map(([a, b]) => [b, a]) : list);
  switch (pattern) {
    case 'sq3': { const o = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) o.push([dx, dy]); return o; }
    case 'sq2': return [[0, 0], [1, 0], [0, 1], [1, 1]];
    case 'plus': return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
    case 'x': return [[0, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]];
    case 'ring': { const o = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) o.push([dx, dy]); return o; }
    case 'diamond': { const o = []; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dy) <= 2) o.push([dx, dy]); return o; }
    case 'line3': return turn([[-1, 0], [0, 0], [1, 0]]);
    case 'line5': return turn([[-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0]]);
    case 'row': case 'rowalt': {
      // the whole row through the point (absolute: dx runs from -x to the far edge; rules.js passes the anchor)
      return null;
    }
    default: return [[0, 0]];
  }
}
