// The worlds. Each has a grid drawn as text, its own colours and backdrop,
// hazards, and its factions: each faction has its own fleet (captains and bosses are in
// captains.js and bosses.js, tied to a world). Worlds with two factions are a war: one side each.
//
// Grid legend:  .  open water / space
//               #  rock or asteroid (blocks ships and shots)
//               _  nothing at all (not part of the grid)
//               > < ^ v  a current: a normal shot that misses here drifts one cell that way and lands again
//               O  a gravity well (blocks); a normal shot that misses two cells from it is pulled one cell in and lands again
// wrap: ships and patterns wrap round the edges (left meets right, top meets bottom).
// fog: your miss marks fade from your chart after two of your turns (you still can't fire there twice).

/** Draws a w×h grid from a function (x, y) → legend character. */
function paint(w, h, fn) {
  const rows = [];
  for (let y = 0; y < h; y++) { let r = ''; for (let x = 0; x < w; x++) r += fn(x, y); rows.push(r); }
  return rows;
}
const diamond = (n) => paint(n, n, (x, y) => (Math.abs(x - (n - 1) / 2) + Math.abs(y - (n - 1) / 2) <= (n - 1) / 2 + 0.5 ? '.' : '_'));
const halo = () => paint(12, 12, (x, y) => {
  if (x >= 4 && x <= 7 && y >= 4 && y <= 7) return '_';
  const cx = Math.min(x, 11 - x), cy = Math.min(y, 11 - y);
  if (cx + cy < 2) return '_';
  return '.';
});

const W = (o) => ({ wrap: false, fog: false, ...o, grid: o.grid.map((r) => r) });

export const WORLDS = [
  W({ id: 'brinewake', name: 'Brinewake Shallows', kind: 'sea', backdrop: 'waves', level: 'easy',
    pal: { bg: '#0d2a3f', bg2: '#134d6b', grid: '#1a6a8a', line: '#3fa7c9', glow: '#bff4ff', accent: '#ffd166' },
    blurb: 'Warm, shallow and calm. A good place to learn.',
    grid: paint(8, 8, () => '.'),
    factions: [{ id: 'guild', name: 'Harbour Guild', fleet: ['lanternketch', 'terncutter', 'netjunk', 'reedskiff', 'gulldinghy', 'bobber'] }] }),
  W({ id: 'kelpmarrow', name: 'Kelpmarrow Reef', kind: 'sea', backdrop: 'bubbles', level: 'easy',
    pal: { bg: '#0b2b25', bg2: '#145a46', grid: '#1b6e58', line: '#4fd1a0', glow: '#c8ffe8', accent: '#ff9f6b' },
    blurb: 'Coral heads poke out of the water. Ships can\'t sit on them.',
    grid: ['.........', '.........', '..#......', '.........', '.....#...', '.........', '.#.......', '......#..', '.........'],
    factions: [{ id: 'reefkin', name: 'The Reefkin', fleet: ['longeel', 'coralcastle', 'seahorse', 'urchin', 'eelpair', 'clamlet'] }] }),
  W({ id: 'gullspire', name: 'Gullspire Isles', kind: 'sea', backdrop: 'gulls', level: 'easy',
    pal: { bg: '#123b5c', bg2: '#2a6f9a', grid: '#2b7aa8', line: '#7fd0ff', glow: '#ffffff', accent: '#ffe08a' },
    blurb: 'Rocky islands break up the sea into lanes.',
    grid: ['..........', '.##.......', '.##....#..', '..........', '....##....', '....#.....', '..........', '.#.....##.', '.......#..', '..........'],
    factions: [{ id: 'corsairs', name: 'Gullspire Corsairs', fleet: ['anchorgalleon', 'harpoon', 'saltjaw', 'squarebarge', 'cannonraft', 'jollysloop', 'powderkeg'] }] }),
  W({ id: 'frostmere', name: 'Frostmere Floe', kind: 'sea', backdrop: 'snow', level: 'normal', fog: true,
    pal: { bg: '#1c2a3e', bg2: '#3c5a7a', grid: '#46708f', line: '#bfe3ff', glow: '#ffffff', accent: '#9fd8ff' },
    blurb: 'Fog rolls over the ice. Your misses fade after two turns.',
    grid: ['..........', '..__......', '..........', '......__..', '..........', '.._.......', '.......#..', '..........', '....__....', '..........'],
    factions: [{ id: 'rimeborn', name: 'The Rimeborn', fleet: ['icebreaker', 'frostwhale', 'walrus', 'iglookeep', 'sealpup', 'snowball'] }] }),
  W({ id: 'tidewrack', name: 'Tidewrack Narrows', kind: 'sea', backdrop: 'current', level: 'normal',
    pal: { bg: '#0f2233', bg2: '#1f4a63', grid: '#245a78', line: '#6fc3e0', glow: '#d8f6ff', accent: '#ffb84f' },
    blurb: 'Two strong currents push your shots sideways.',
    grid: ['...........', '..#........', '...........', '>>>>>>>>>>>', '...........', '<<<<<<<<<<<', '...........', '........#..', '...........'],
    factions: [{ id: 'depths', name: 'Brass Depths', fleet: ['reefserpent', 'brasssub', 'divingbell', 'torpedoboat', 'minisub', 'buoymine'] }] }),
  W({ id: 'cindervault', name: 'Cindervault Sea', kind: 'sea', backdrop: 'embers', level: 'normal',
    pal: { bg: '#2a0f0b', bg2: '#5a1e12', grid: '#6e2a14', line: '#ff8a3d', glow: '#ffe2a8', accent: '#ffd23f' },
    blurb: 'A sea of hot glass with its corners melted away.',
    grid: ['__......__', '_........_', '..........', '...#......', '..........', '......#...', '..........', '..........', '_........_', '__......__'],
    factions: [{ id: 'magma', name: 'Magma Clans', fleet: ['cinderwyrm', 'magmagolem', 'slagtower', 'firebarge', 'slagboat', 'ember'] }] }),
  W({ id: 'glasswater', name: 'Glasswater Mirage', kind: 'sea', backdrop: 'shimmer', level: 'normal',
    pal: { bg: '#2b2440', bg2: '#5a4a7a', grid: '#5e5490', line: '#d3c2ff', glow: '#fff4ff', accent: '#ff9fd0' },
    blurb: 'A diamond of still water. Not much room to hide.',
    grid: diamond(11),
    factions: [{ id: 'glass', name: 'Glass Merchants', fleet: ['shardcutter', 'lensbarge', 'mirageserpent', 'gondola', 'prism'] }] }),
  W({ id: 'lighthouse', name: 'Lamplight Reach', kind: 'sea', backdrop: 'beam', level: 'hard',
    pal: { bg: '#0a1626', bg2: '#1a3350', grid: '#1e3d5e', line: '#ffd27a', glow: '#fff3c4', accent: '#ffd166' },
    blurb: 'The admiralty\'s home waters. The big ships sail here.',
    grid: ['............', '............', '...#........', '............', '........##..', '............', '.....#......', '............', '..##........', '.........#..', '............', '............'],
    factions: [{ id: 'admiralty', name: 'The Admiralty', fleet: ['crownwake', 'lampfort', 'abyssdread', 'ironkettle', 'mistral', 'pilotboat'] }] }),
  W({ id: 'orbit', name: 'Orbit Lattice', kind: 'space', backdrop: 'stars', level: 'hard', wrap: true,
    pal: { bg: '#07071a', bg2: '#16163a', grid: '#1c1c4a', line: '#7a7aff', glow: '#e0e0ff', accent: '#5ef2d6' },
    blurb: 'Space folds here: fly off one edge, come back on the other.',
    grid: paint(10, 10, () => '.'),
    factions: [{ id: 'automata', name: 'Lattice Automata', fleet: ['pulsarlance', 'cogstation', 'gearwalker', 'orbitprobe', 'blinkdrone', 'bolt'] }] }),
  W({ id: 'shardbelt', name: 'Shardbelt', kind: 'space', backdrop: 'asteroids', level: 'hard',
    pal: { bg: '#120d1c', bg2: '#2a2140', grid: '#2e2548', line: '#b49aff', glow: '#f0e8ff', accent: '#ffb84f' },
    blurb: 'Asteroids everywhere. Aliens hide in the gaps.',
    grid: ['...........', '.#.....#...', '...........', '....##.....', '..........#', '.#.........', '......#....', '...........', '...#....##.', '...........', '.....#.....'],
    factions: [{ id: 'miners', name: 'Belt Miners', fleet: ['haulership', 'drillrocket', 'minerbase', 'minecart', 'minecart'] }, { id: 'gnawers', name: 'Rockgnawers', fleet: ['gnawqueen', 'rockgnawer', 'cometshard', 'gnawmite', 'gnawmite'] }] }),
  W({ id: 'nebula', name: 'Nebula Hush', kind: 'space', backdrop: 'nebula', level: 'hard', fog: true,
    pal: { bg: '#1a0a24', bg2: '#4a1a5a', grid: '#3e1a52', line: '#ff8fd0', glow: '#ffe0f4', accent: '#b28dff' },
    blurb: 'Thick pink gas. Your misses fade after two turns.',
    grid: ['...........', '...........', '...#.......', '...........', '...........', '.......#...', '...........', '...........', '...........', '...........'],
    factions: [{ id: 'hushlings', name: 'The Hushlings', fleet: ['bigsaucer', 'hivelantern', 'voidmanta', 'beamsaucer', 'minisaucer', 'spore'] }] }),
  W({ id: 'driftcoil', name: 'Driftcoil Stream', kind: 'space', backdrop: 'streams', level: 'hard',
    pal: { bg: '#061a1f', bg2: '#0f3f48', grid: '#11454f', line: '#4ff0ff', glow: '#d0ffff', accent: '#ffe04f' },
    blurb: 'Solar wind blows down one lane and up another.',
    grid: paint(12, 10, (x, y) => (x === 3 ? 'v' : x === 8 ? '^' : (x === 10 && y === 2) || (x === 1 && y === 7) ? '#' : '.')),
    factions: [{ id: 'riders', name: 'Comet Riders', fleet: ['starvoyager', 'warpliner', 'comettrail', 'solarsail', 'starhopper', 'pod'] }] }),
  W({ id: 'wellspring', name: 'Wellspring Singularity', kind: 'space', backdrop: 'vortex', level: 'brutal',
    pal: { bg: '#050510', bg2: '#1a1030', grid: '#1a1438', line: '#ff6b6b', glow: '#ffd0d0', accent: '#ffd166' },
    blurb: 'Two black wells bend every shot that comes close.',
    grid: paint(12, 12, (x, y) => ((x === 3 && y === 3) || (x === 8 && y === 8) ? 'O' : '.')),
    factions: [{ id: 'choir', name: 'The Void Choir', fleet: ['novahydra', 'gravsquid', 'wellengine', 'tentacle', 'gloopslug', 'voidmote'] }] }),
  W({ id: 'halo', name: 'Halo Ring', kind: 'space', backdrop: 'halo', level: 'brutal',
    pal: { bg: '#0b0f1f', bg2: '#22305a', grid: '#24345e', line: '#9fd8ff', glow: '#ffffff', accent: '#ffd166' },
    blurb: 'A ring world round a hollow core.',
    grid: halo(),
    factions: [{ id: 'builders', name: 'Ring Builders', fleet: ['crystalwyrm', 'halostation', 'geodeark', 'prismlance', 'shardship', 'crystalseed'] }] }),
  W({ id: 'hivecrown', name: 'Hivecrown Void', kind: 'space', backdrop: 'hive', level: 'brutal', wrap: true, fog: true,
    pal: { bg: '#100a05', bg2: '#3a2208', grid: '#3a260c', line: '#ffb03f', glow: '#fff0c0', accent: '#9ccf4f' },
    blurb: 'The hive\'s home. Edges wrap, fog hides, monsters wait.',
    grid: ['............', '..#.........', '............', '......#.....', '............', '.#........#.', '............', '....#.......', '............', '.........#..', '............', '...#........'],
    factions: [{ id: 'legion', name: 'Star Legion', fleet: ['eclipse', 'legionhangar', 'legionfrigate', 'legionfighter', 'legionfighter'] }, { id: 'hive', name: 'The Hive', fleet: ['mothership', 'hivepod', 'broodling', 'broodling', 'broodling', 'broodling'] }] }),
];

/** The fleet a faction of a world sails with. */
export const factionFleet = (world, factionId) => (world.factions.find((f) => f.id === factionId) || world.factions[0]).fleet;

export const WORLD_BY_ID = Object.fromEntries(WORLDS.map((w) => [w.id, w]));
/** Grid sizes a match can pick instead of the world's own (an N×N copy of its layout). */
export const GRID_SIZES = [8, 10, 12, 14];
/**
 * A world's layout scaled to n×n ('<id>@<n>'): the shape (holes, edges) and currents stretch,
 * rocks and gravity wells stay single cells. Same palette, scenery, fleets and captains.
 */
function sizedWorld(base, n) {
  const W = base.grid[0].length, H = base.grid.length;
  if (W === n && H === n) return base;
  const back = (t, src) => Math.min(src - 1, Math.floor(((t + 0.5) * src) / n));
  const home = (s, src) => Math.min(n - 1, Math.floor(((s + 0.5) * n) / src));
  const grid = [];
  for (let y = 0; y < n; y++) {
    let row = '';
    for (let x = 0; x < n; x++) {
      const sx = back(x, W), sy = back(y, H), ch = base.grid[sy][sx];
      row += (ch === '#' || ch === 'O') && (home(sx, W) !== x || home(sy, H) !== y) ? '.' : ch;
    }
    grid.push(row);
  }
  return { ...base, id: `${base.id}@${n}`, base: base.id, size: n, grid };
}
/** The id of world id at a match's grid size ('world' or a GRID_SIZES number). */
export const sizedId = (id, size) => {
  const w = WORLD_BY_ID[id];
  if (!GRID_SIZES.includes(size) || !w || w.base || (w.grid.length === size && w.grid[0].length === size)) return id;
  return `${id}@${size}`;
};
export const worldById = (id) => {
  if (WORLD_BY_ID[id]) return WORLD_BY_ID[id];
  const m = typeof id === 'string' && /^([a-z]+)@(\d+)$/.exec(id);
  if (!m || !WORLD_BY_ID[m[1]] || WORLD_BY_ID[m[1]].base || !GRID_SIZES.includes(Number(m[2]))) return null;
  const w = sizedWorld(WORLD_BY_ID[m[1]], Number(m[2]));
  if (w.id !== m[1]) WORLD_BY_ID[w.id] = w;
  return w;
};
/** How many AI levels there are, easiest first. */
export const LEVELS = ['easy', 'normal', 'hard', 'brutal'];
