// Plain words for everything that can confuse a new captain: what each power does
// (one sentence + a tiny animated diagram of the cells it touches), how far it is
// from ready, what a power just did, what each world hazard means, how fast the
// game plays (Speed setting), and the guided first battle. No screen code here,
// so the tests can check every power and every hazard has its explanation.

import { POWERS, powerById } from './data/powers.js';

// ---------------------------------------------------------------- powers
const PATTERN_NAME = {
  sq3: 'a 3×3 square', sq2: 'a 2×2 square', plus: 'a plus of 5 cells', x: 'an X of 5 cells', ring: 'the 8 cells round a point',
  diamond: 'a diamond of 13 cells', line3: '3 cells in a line', line5: '5 cells in a line', row: 'a whole row', rowalt: 'every other cell of a row', single: 'one cell',
};
/** Which icon (kit.js draws it) and which family a power belongs to. */
export const MECH_INFO = {
  reveal: { icon: 'eye', kind: 'Scout', target: true },
  fire: { icon: 'blast', kind: 'Attack', target: true },
  torpedo: { icon: 'torpedo', kind: 'Attack', target: true },
  count: { icon: 'count', kind: 'Scout', target: true },
  chain: { icon: 'spark', kind: 'Attack', target: true },
  warp: { icon: 'warp', kind: 'Attack', target: true },
  random: { icon: 'dice', kind: 'Attack', target: false },
  double: { icon: 'double', kind: 'Boost', target: false },
  decoy: { icon: 'decoy', kind: 'Defence', target: false },
  repair: { icon: 'wrench', kind: 'Defence', target: false },
  veil: { icon: 'cloak', kind: 'Defence', target: false },
  mines: { icon: 'mine', kind: 'Defence', target: false },
};
export const needsTarget = (pw) => !!pw && !!MECH_INFO[pw.mech]?.target;

/** One plain sentence: what the power does, no flavour. */
export function powerSentence(pw) {
  if (!pw) return 'No power.';
  const pat = PATTERN_NAME[pw.pattern] || 'one cell';
  switch (pw.mech) {
    case 'reveal': return `Peek at ${pat} of enemy waters: ship parts there light up. Nothing is fired.`;
    case 'fire': return `Fire at ${pat} at once.`;
    case 'torpedo': return 'A torpedo runs along a row from the left edge (or down a column from the top) and strikes the first thing in its way. Rocks stop it.';
    case 'count': return 'Tells you how many ship parts are still afloat in a whole row (a cloaked ship is not counted).';
    case 'chain': return `Fire one shot; if it hits, a spark jumps to up to ${pw.n} touching ship parts.`;
    case 'warp': return 'One shot that passes through cloaks and breaks armour in one go.';
    case 'random': return `Fires ${pw.n} shots at random cells you have not tried or scanned yet.`;
    case 'double': return `Gives you ${pw.n} extra shots this turn.`;
    case 'decoy': return 'A fake 2-cell ship in your waters soaks up shots (scans see it as real). Whoever sinks it loses a turn and shows you a ship part.';
    case 'repair': return 'Mends the newest hole in your most damaged ship (one more for every 2 extra shots the enemy fires a turn).';
    case 'veil': return 'Hides your biggest ship for 2 enemy turns: shots bounce off it and scans miss it. Only a warp shot gets through.';
    case 'mines': return `Hides up to ${pw.n} mines in your waters. An enemy shot on one ends their turn and shows you one of their ship parts.`;
    default: return pw.desc || 'A special move.';
  }
}
/** The small print under the sentence: how to use it. */
export function powerHow(pw, { need = null } = {}) {
  if (!pw) return '';
  // a boss aims its own big power: there is nothing to tap
  if (pw.boss) return 'The boss aims it itself. Red squares on your grid show where it lands, a turn ahead.';
  const parts = [needsTarget(pw) ? 'Tap it, then pick a cell in enemy waters (the lit cells show what it covers).' : 'Works the moment you tap it.'];
  parts.push('It costs no shot: you still fire this turn.');
  if (pw.rot) parts.push('Turn switches row and column (R key, Y on a controller).');
  // need: the real charge this match needs (Charge speed changes it); cool 1 = charging again from the next turn
  parts.push(`Needs ${need || pw.cost} charge. ${pw.cool > 1 ? `No charging for your next ${pw.cool - 1 === 1 ? 'turn' : `${pw.cool - 1} turns`}.` : 'Charging starts again next turn.'}`);
  return parts.join(' ');
}
export const CHARGE_RULE = "Charge: +1 for each normal shot you fire, +1 more if it hits, +1 each time one of your ships is hit. Power shots don't charge it, and nothing charges while it rests. Using a power doesn't use up your shot.";

/**
 * A tiny animated diagram of the cells a power touches. → { w, h, frames: [[[x, y, mark], ...], ...] }.
 * marks: aim, hit, miss, scan, seen (ship part seen), ship (your ship), foe (hidden enemy part), torp, spark,
 * shield, mine, boom, decoy, heal, hole, shot, num:N, ghost.
 */
export function powerDiagram(pw) {
  if (!pw) return { w: 3, h: 3, frames: [[[1, 1, 'aim']]] };
  const D = (w, h, frames) => ({ w, h, frames });
  const pat = (pattern, cx, cy, w, rot = 0) => {
    if (pattern === 'row') return Array.from({ length: w }, (_, x) => [x, cy]);
    if (pattern === 'rowalt') return Array.from({ length: w }, (_, x) => [x, cy]).filter(([x]) => x % 2 === cx % 2);
    const off = { sq3: [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]], sq2: [[0, 0], [1, 0], [0, 1], [1, 1]], plus: [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]],
      x: [[0, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]], ring: [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]],
      diamond: [], line3: [[-1, 0], [0, 0], [1, 0]], line5: [[-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0]] }[pattern] || [[0, 0]];
    if (pattern === 'diamond') for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dy) <= 2) off.push([dx, dy]);
    return off.map(([dx, dy]) => (rot ? [cx + dy, cy + dx] : [cx + dx, cy + dy]));
  };
  const foeShip = [[1, 1], [2, 1], [3, 1]];
  const isFoe = (x, y, list = foeShip) => list.some(([a, b]) => a === x && b === y);
  switch (pw.mech) {
    case 'reveal': case 'fire': {
      const wide = ['row', 'rowalt', 'line5'].includes(pw.pattern);
      const w = wide ? 7 : 5, h = pw.pattern === 'diamond' ? 5 : wide ? 3 : 5;
      const cx = Math.floor(w / 2) - (pw.pattern === 'sq2' ? 1 : 0), cy = Math.floor(h / 2) - (pw.pattern === 'sq2' ? 1 : 0);
      const ship = wide ? [[2, cy], [3, cy], [4, cy]] : [[cx, cy], [cx + 1, cy], [cx + 1, cy + 1]];
      const cells = pat(pw.pattern, cx, cy, w).filter(([x, y]) => x >= 0 && y >= 0 && x < w && y < h);
      const res = cells.map(([x, y]) => [x, y, isFoe(x, y, ship) ? (pw.mech === 'reveal' ? 'seen' : 'hit') : (pw.mech === 'reveal' ? 'scan' : 'miss')]);
      return D(w, h, [[[cx, cy, 'aim']], cells.map(([x, y]) => [x, y, pw.mech === 'reveal' ? 'scan' : 'aim']), res, res]);
    }
    case 'torpedo': {
      const fr = [];
      for (let x = 0; x < 4; x++) fr.push([[x, 1, 'torp'], [4, 1, 'foe'], [5, 1, 'foe']]);
      fr.push([[0, 1, 'scan'], [1, 1, 'scan'], [2, 1, 'scan'], [3, 1, 'scan'], [4, 1, 'hit'], [5, 1, 'foe']]);
      return D(7, 3, [...fr, fr[fr.length - 1]]);
    }
    case 'count': {
      const row = Array.from({ length: 7 }, (_, x) => [x, 1, 'scan']);
      return D(7, 3, [[[3, 1, 'aim']], row, [...row, [6, 0, 'num:2']], [...row, [6, 0, 'num:2']]]);
    }
    case 'chain': {
      const ship = [[1, 1], [2, 1], [2, 2], [3, 2]];
      const f = [[[1, 1, 'aim']], [[1, 1, 'hit']]];
      for (let k = 1; k < ship.length; k++) f.push([...ship.slice(0, k).map(([x, y]) => [x, y, 'hit']), [ship[k][0], ship[k][1], 'spark']]);
      f.push(ship.map(([x, y]) => [x, y, 'hit']));
      return D(5, 4, f);
    }
    case 'warp': return D(5, 3, [[[1, 1, 'shield'], [2, 1, 'shield'], [3, 1, 'shield'], [2, 1, 'aim']], [[1, 1, 'shield'], [2, 1, 'torp'], [3, 1, 'shield']], [[1, 1, 'shield'], [2, 1, 'hit'], [3, 1, 'shield']], [[1, 1, 'shield'], [2, 1, 'hit'], [3, 1, 'shield']]]);
    case 'random': {
      const spots = [[0, 1, 'miss'], [3, 0, 'hit'], [1, 3, 'miss'], [4, 3, 'miss'], [2, 2, 'hit'], [4, 1, 'miss']].slice(0, Math.max(2, pw.n || 3));
      return D(5, 4, spots.map((_, k) => spots.slice(0, k + 1)).concat([spots]));
    }
    case 'double': {
      const n = pw.n || 2;
      const pips = (k) => Array.from({ length: 1 + k }, (_, i) => [i + 1, 1, 'shot']);
      return D(n + 3, 3, Array.from({ length: n + 1 }, (_, k) => pips(k)).concat([pips(n)]));
    }
    case 'decoy': return D(5, 4, [[[1, 1, 'ship'], [1, 2, 'ship']], [[1, 1, 'ship'], [1, 2, 'ship'], [3, 1, 'decoy'], [3, 2, 'decoy']], [[1, 1, 'ship'], [1, 2, 'ship'], [3, 1, 'hit'], [3, 2, 'decoy']], [[1, 1, 'ship'], [1, 2, 'ship'], [3, 1, 'miss'], [3, 2, 'miss']]]);
    case 'repair': return D(5, 3, [[[1, 1, 'ship'], [2, 1, 'hole'], [3, 1, 'ship']], [[1, 1, 'ship'], [2, 1, 'heal'], [3, 1, 'ship']], [[1, 1, 'ship'], [2, 1, 'ship'], [3, 1, 'ship']], [[1, 1, 'ship'], [2, 1, 'ship'], [3, 1, 'ship']]]);
    case 'veil': return D(5, 3, [[[1, 1, 'ship'], [2, 1, 'ship'], [3, 1, 'ship']], [[1, 1, 'ghost'], [2, 1, 'ghost'], [3, 1, 'ghost']], [[1, 1, 'ghost'], [2, 1, 'shield'], [3, 1, 'ghost']], [[1, 1, 'ghost'], [2, 1, 'ghost'], [3, 1, 'ghost']]]);
    case 'mines': {
      const ms = [[0, 0], [3, 1], [1, 3], [4, 3], [2, 2]].slice(0, pw.n || 3);
      const f = ms.map((_, k) => ms.slice(0, k + 1).map(([x, y]) => [x, y, 'mine']));
      f.push([...ms.slice(1).map(([x, y]) => [x, y, 'mine']), [ms[0][0], ms[0][1], 'boom']]);
      return D(5, 4, f);
    }
    default: return D(3, 3, [[[1, 1, 'aim']], [[1, 1, 'hit']]]);
  }
}

/**
 * How far a power is from ready, in words. side: a view's me (or foe) block; rules: view.rules;
 * perTurn: shots a turn (charge comes about that fast). → { state, text, short, turns, fill }.
 */
export function chargeInfo(side, rules, perTurn = 1) {
  const pw = powerById(side?.power);
  if (!pw) return { state: 'none', text: 'No power', short: '—', turns: 0, fill: 0 };
  if (rules && rules.powers === false) return { state: 'off', text: 'Powers are off in this match', short: 'Off', turns: 0, fill: 0 };
  const need = Math.max(1, side.need || pw.cost), charge = Math.min(need, side.charge || 0), fill = charge / need;
  if (side.cool > 0) return { state: 'resting', text: `Resting: starts charging again in ${side.cool} turn${side.cool === 1 ? '' : 's'}`, short: `Rest ${side.cool}`, turns: side.cool, fill: 0 };
  if (side.used) return { state: 'used', text: 'Used this turn', short: 'Used', turns: 0, fill };
  if (charge >= need) return { state: 'ready', text: 'Ready! Tap it to use it', short: 'Ready!', turns: 0, fill: 1 };
  const turns = Math.max(1, Math.ceil((need - charge) / Math.max(1, perTurn)));
  return { state: 'charging', text: `Charging ${charge}/${need}: ready in about ${turns} turn${turns === 1 ? '' : 's'}`, short: `${charge}/${need}`, turns, fill };
}

/**
 * What a power just did, in one sentence, from the events of that one action.
 * mine: true when it was you; user: who used it ("Captain Vex"); target: "your fleet" / "their waters".
 */
export function powerResult(events, { mine = true, user = 'You' } = {}) {
  const p = events.find((e) => e.k === 'power');
  const pw = p ? powerById(p.id) : null;
  if (!pw) return '';
  const shots = events.filter((e) => e.k === 'shot');
  const hits = shots.filter((e) => ['hit', 'sunk', 'dent', 'pop'].includes(e.res)).length;
  const sunk = shots.filter((e) => e.res === 'sunk');
  const name = pw.name, who = mine ? 'Your' : `${user}'s`;
  const sunkTxt = sunk.length ? ` and sank ${sunk.map((e) => e.ship || 'a ship').join(', ')}` : '';
  switch (pw.mech) {
    case 'reveal': {
      const r = events.find((e) => e.k === 'reveal'), n = r ? r.cells.filter((c) => c[2]).length : 0;
      if (!mine) return `${user} used ${name} and peeked at part of your waters.`;
      return n ? `${name} found ${n} ship part${n === 1 ? '' : 's'} in that area: they are marked with gold rings.` : `${name} found only water there: no ships in that area.`;
    }
    case 'fire': case 'random': case 'chain': case 'warp': {
      const n = shots.length;
      if (!n) return `${who} ${name} found nothing new to hit.`;
      return `${mine ? name : `${user}'s ${name}`} fired ${n} shot${n === 1 ? '' : 's'}: ${hits ? `${hits} hit${hits === 1 ? '' : 's'}` : 'all missed'}${sunkTxt}.`;
    }
    case 'torpedo': {
      const t = events.find((e) => e.k === 'torpedo');
      if (t?.stop) return `${who} torpedo struck a rock and stopped.`;
      return hits ? `${who} torpedo hit a ship${sunkTxt}!` : `${who} torpedo ran the whole row and found nothing.`;
    }
    case 'count': {
      const c = events.find((e) => e.k === 'count');
      if (!c) return '';
      const line = c.axis === 'row' ? `row ${c.i + 1}` : `column ${'ABCDEFGHIJKLMNOP'[c.i]}`;
      return mine ? `${name}: ${c.n} unhit ship part${c.n === 1 ? '' : 's'} in ${line} (the number sits at its end).` : `${user} counted the ship parts in your ${line}.`;
    }
    case 'double': return mine ? `${name}: ${pw.n} extra shots this turn. Keep firing!` : `${user} gets ${pw.n} extra shots this turn.`;
    case 'decoy': return mine ? `${name}: a fake ship now floats in your waters.` : `${user} launched a fake ship somewhere. Some hits may not be real.`;
    case 'repair': return mine ? `${name}: a hole in your fleet is mended.` : `${user} mended a hole: that cell can be hit again.`;
    case 'veil': return mine ? `${name}: your biggest ship is hidden for 2 enemy turns.` : `${user} hid a ship: shots on it bounce off for 2 turns.`;
    case 'mines': return mine ? `${name}: ${pw.n} mines are hidden in your waters.` : `${user} hid mines in their waters: hitting one ends your turn and gives away one of your ship parts.`;
    default: return `${who} ${name} was used.`;
  }
}

// ---------------------------------------------------------------- hazards
export const HAZARDS = {
  rocks: { name: 'Rocks', icon: 'rock', text: 'Grey rocks are solid. No ship can sit on them and nobody fires at them.' },
  asteroids: { name: 'Asteroids', icon: 'rock', text: 'Asteroids are solid. No ship can sit on them and nobody fires at them.' },
  holes: { name: 'Holes', icon: 'hole', text: 'Dark dotted squares are not part of the map at all: ships can\'t go there and shots can\'t land there.' },
  fog: { name: 'Fog', icon: 'fog', text: 'Fog hides your old misses: after two of your turns a miss mark fades to a faint dot. You still can\'t fire there twice.' },
  currents: { name: 'Currents', icon: 'current', text: 'Arrows are currents. A normal shot that misses on a current drifts one cell along the arrow and lands again.' },
  wells: { name: 'Gravity wells', icon: 'well', text: 'A swirling well pulls shots in: a normal shot that misses two cells away from it slides one cell closer and lands again.' },
  wrap: { name: 'Wrapping edges', icon: 'wrap', text: 'The edges join up: off the right side means back on the left, off the top means back at the bottom. Ships and power shapes wrap too.' },
};
/** The hazards a world has (ids of HAZARDS), in the order they are explained. */
export function hazardsIn(world) {
  const rows = world.grid, any = (re) => rows.some((r) => re.test(r));
  const out = [];
  if (any(/#/)) out.push(world.kind === 'space' ? 'asteroids' : 'rocks');
  if (any(/_/)) out.push('holes');
  if (world.fog) out.push('fog');
  if (any(/[<>^v]/)) out.push('currents');
  if (any(/O/)) out.push('wells');
  if (world.wrap) out.push('wrap');
  return out;
}

// ---------------------------------------------------------------- markers (the legend)
export const MARKER_LEGEND = [
  ['miss', 'Splash dot', 'A miss: only water there.'],
  ['hit', 'Red X', 'A hit on a ship part.'],
  ['sunk', 'Dark X on a wreck', 'That whole ship is sunk.'],
  ['seen', 'Gold ring', 'A scan saw a ship part here: fire at it!'],
  ['scan', 'Pale dot', 'A scan saw only water here.'],
  ['dent', 'Orange plus', 'Armour dented: hit it once more.'],
  ['shield', 'Blue arch', 'The shot bounced off a cloak.'],
  ['heal', 'Green cross', 'This cell was mended: it can be hit again.'],
];

// ---------------------------------------------------------------- speed
/**
 * The Speed setting: how long each beat of a shot lasts (ms) and how long the computer thinks.
 * aim: the computer's crosshair on your grid before it fires · beat: one shot (splash, word, log line) ·
 * think: the computer's pause before aiming · banner: the end-of-match banner · float: the HIT!/MISS word.
 * 22/12: Calm (the default) made snappier (a whole exchange ~3.8 s → ~2.5 s); the old Calm lives on as Relaxed; Rapid added.
 */
export const PACE = {
  relaxed: { label: 'Relaxed', aim: 650, beat: 900, think: 900, banner: 1400, float: 1300 },
  calm: { label: 'Calm', aim: 420, beat: 600, think: 520, banner: 1100, float: 1050 },
  normal: { label: 'Normal', aim: 280, beat: 420, think: 340, banner: 900, float: 900 },
  fast: { label: 'Fast', aim: 120, beat: 220, think: 180, banner: 650, float: 700 },
  rapid: { label: 'Rapid', aim: 60, beat: 140, think: 60, banner: 500, float: 600 },
};
export const paceOf = (s) => PACE[s?.pace] || PACE.calm;
/** A choice that is a number of ms, or 'pace' (follow Speed). */
const msOr = (v, fallback) => (typeof v === 'number' && v >= 0 ? v : fallback);
/**
 * Every beat of a shot in ms, from the settings (Speed, Animation speed, Computer speed and the three fine-tune rows).
 * → { aim, beat, think, banner, float, turn }: turn = the pause after a turn before the other side starts.
 */
export function shotTimes(s = {}) {
  const p = paceOf(s), k = Number(s.animSpeed) > 0 ? Number(s.animSpeed) : 1;
  const beat = p.beat / k;
  return {
    // Computer speed Instant skips the crosshair, unless Computer aim time asks for one
    aim: msOr(s.aimTime, s.aiSpeed === 0 ? 0 : p.aim),
    beat,
    think: s.aiSpeed === 0 ? 60 : p.think * ((Number.isFinite(s.aiSpeed) ? s.aiSpeed : 500) / 500) + 120,
    banner: p.banner,
    float: msOr(s.wordTime, p.float),
    turn: msOr(s.turnPause, beat * 0.3),
  };
}
/** Text speed: characters a second for the captain's text box (0 = all at once). */
export const TEXT_CPS = { slow: 24, normal: 45, fast: 90, instant: 0 };

// ---------------------------------------------------------------- turns
/** The turn banner. → { big, small }. */
export function turnBanner({ mine, over, won, foeName, mode, turnSeat, shots = 1 }) {
  if (over) return { big: won ? 'Victory!' : 'Defeat', small: won ? 'Every target is down.' : 'Your fleet is lost.' };
  if (mode === 'hotseat') return { big: `Player ${turnSeat + 1}'s turn`, small: 'Fire at Enemy waters.' };
  if (mine) return { big: 'Your turn', small: shots > 1 ? `Fire ${shots} shots at Enemy waters.` : 'Fire at Enemy waters.' };
  return { big: `${foeName}'s turn`, small: `${foeName} is aiming at your fleet…` };
}

// ---------------------------------------------------------------- campaign lessons
/** The one new idea each early world brings (shown once, the first time you sail there). */
export const LESSONS = {
  brinewake: { title: 'The basics', lines: ['Hide your fleet, find theirs. Every turn you fire at Enemy waters.', 'A splash is a miss, a red X is a hit. Hit every part of a ship to sink it.'] },
  kelpmarrow: { title: 'Captain powers', lines: ['Every captain has one power. Its bar fills as you fire and as you land hits.', 'When it glows "Ready!", tap it: lit cells show exactly what it will touch.', 'Coral rocks here are solid: no ships, no shots.'] },
  gullspire: { title: 'Islands', lines: ['Islands break the sea into lanes. Ships hide in the gaps between them.'] },
  frostmere: { title: 'Fog and ice holes', lines: ['Fog makes your old misses fade from your chart. Keep track in your head!', 'Dark holes in the ice are not part of the map.'] },
  tidewrack: { title: 'Currents', lines: ['The arrows are currents. A miss on a current drifts one cell along it and lands again: a free second chance.'] },
  cindervault: { title: 'Odd shapes', lines: ['The corners of this sea melted away. Fewer cells to hide in, fewer to search.'] },
  orbit: { title: 'Wrapping edges', lines: ['Space folds here: fly off one edge and come back on the other. Ships can lie across the edge!'] },
  wellspring: { title: 'Gravity wells', lines: ['Black wells bend shots: a miss two cells from a well slides one cell in and lands again.'] },
};
export const BOSS_LESSON = { title: 'Boss fights', lines: ['A boss sails one huge flagship. Sink it and you win: the escorts only guard it.', 'Silver plates are armour: those cells need two hits.', 'Red squares on your grid warn where the boss\'s big attack lands next turn.'] };

// ---------------------------------------------------------------- the guided first battle
/**
 * The tutorial, step by step. on: what makes the step show (the battle and placement screens call
 * coach.on(trigger)). Each step shows once, in order: a step only shows when the one marked `after` has shown.
 */
export const TUTORIAL = [
  { id: 'hello', on: 'place-start', lines: ['Ahoy! I\'m Ottoline. Let\'s sink a few boats together.', 'First, hide your fleet. Tap a ship in the tray, then tap the grid to put it down.', 'Rotate and Flip turn it. Auto-place does it all for you.'] },
  { id: 'ready', on: 'place-done', after: 'hello', lines: ['Lovely hiding spots! Press Ready! to set sail.'] },
  { id: 'fire', on: 'battle-start', after: 'ready', lines: ['On the left: Enemy waters. Their ships are hidden there.', 'Tap a cell to aim, then tap it again (or Fire!) to shoot.'],
    phone: ['This grid is Enemy waters: their ships are hidden here.', 'Tap a cell to aim, then tap it again (or Fire!) to shoot.'] },
  { id: 'miss', on: 'my-miss', after: 'fire', lines: ['Splash! A miss. The dot reminds you there\'s only water there.'] },
  { id: 'hit', on: 'my-hit', after: 'fire', lines: ['A hit! Ships are in lines and shapes: try the cells right next to it.'] },
  { id: 'theirs', on: 'their-turn', after: 'fire', lines: ['Now they fire back at Your fleet, on the right. Watch where their shots land.'],
    phone: ['Now they fire back at your ships: the Your fleet tab shows where their shots land.'] },
  { id: 'sunk', on: 'my-sunk', after: 'fire', lines: ['Sunk! Hit every part of a ship and down it goes. Its name shows in the log.'] },
  { id: 'power', on: 'power-ready', after: 'fire', lines: ['My Fishfinder is ready: see it glow?', 'Tap the power, then pick a spot. The lit square shows the 3×3 area it will peek at.'] },
  { id: 'powered', on: 'power-used', after: 'power', lines: ['Gold rings mark ship parts it found. Fire at those!'] },
  { id: 'win', on: 'win', after: 'fire', lines: ['We did it! That\'s all there is to it.', 'Every world adds one new idea. You can replay this from How to play.'] },
];
/** Runs the tutorial steps: on(trigger) → the step to show now (once each), or null. */
export function createCoach(steps = TUTORIAL) {
  const shown = new Set();
  return {
    on(trigger) {
      const s = steps.find((x) => x.on === trigger && !shown.has(x.id) && (!x.after || shown.has(x.after)));
      if (!s) return null;
      shown.add(s.id);
      return s;
    },
    shown: () => [...shown],
  };
}
/** The tutorial battle: a small enemy flotilla, so a first battle is short. */
export const TUTORIAL_MATCH = { world: 'brinewake', captain: 'ottoline', rival: 'hollis', rivalFleet: ['terncutter', 'reedskiff', 'bobber'], level: 'easy',
  rules: { shots: 1, extra: false, powers: true, charge: 'fast', touch: true, hazards: true, first: 0 } };

/** Every power id a test should check (captains' and bosses'). */
export const ALL_POWER_IDS = Object.keys(POWERS);
