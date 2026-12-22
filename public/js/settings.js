// Every setting in the game, with its choices and a plain description.
// SETTINGS: for the whole game. MODE_RULES: the match rules, kept separately for
// each mode (campaign, quick, hot-seat, online, gauntlet), so each can be set its own way.

import { WORLDS } from './data/worlds.js';
import { POWERS } from './data/powers.js';

const T = (key, group, label, desc, def) => ({ key, group, label, desc, type: 'toggle', def });
const CH = (key, group, label, desc, choices, def) => ({ key, group, label, desc, type: 'choice', choices, def });
/** A long choice picked from pictures in a pop-up (pick: 'world' or 'power'); a stepper where there is no pop-up. */
const PK = (key, pick, group, label, desc, choices, def) => ({ ...CH(key, group, label, desc, choices, def), pick });
const CUSTOM = ['quick', 'hotseat', 'online'];
const POWER_CHOICES = Object.values(POWERS).filter((p) => !p.boss).map((p) => [p.id, p.name]);

/**
 * The settings screen, tab by tab: two columns, each a stack of whole groups [heading, keys]. A group is
 * never split over the columns. Every setting stands in exactly one group (tested); unlockAll has its own card.
 */
export const SET_LAYOUT = {
  look: [[['Screen', ['theme', 'bigText', 'motion', 'pixelFilter']]], [['Battle', ['anim', 'animSpeed', 'markers', 'labels', 'battleCaptains']]]],
  play: [[['Sound', ['sound', 'volume', 'haptics']], ['Match', ['confirm', 'keepMatches']]], [['Speed', ['pace', 'aiSpeed', 'aimTime', 'wordTime', 'turnPause']]]],
  help: [[['Help', ['hints', 'tutorial', 'textSpeed']]], [['Controls', ['controlHints', 'swipe', 'autoSwitch', 'padVibe']]]],
  online: [[['Online', ['seeAim', 'shareAim', 'aimStyle']]], [['Same device', ['hideScreen']]]],
  campaign: [[['Campaign', ['worldCaptainsOnly', 'campaignLevel', 'bossFrequency']]], [['Bosses', ['bossScaling', 'bossStartTier', 'bossPhases', 'bossWarn']]]],
};
export const SETTINGS = [
  T('sound', 'Sound', 'Sound', 'Little blips for shots, hits, splashes and powers.', true),
  CH('volume', 'Sound', 'Volume', 'How loud the blips are.', [[25, 'Low'], [50, 'Medium'], [80, 'High'], [100, 'Full']], 50),
  T('haptics', 'Sound', 'Vibration', 'A short buzz on hits (phones and controllers that can).', true),
  CH('theme', 'Look', 'Theme', 'Dark, light, or follow the device.', [['auto', 'Device'], ['dark', 'Dark'], ['light', 'Light']], 'auto'),
  CH('anim', 'Look', 'Animations', 'Full: every splash and blast. Less: short ones only. Off: no movement at all.', [['full', 'Full'], ['less', 'Less'], ['off', 'Off']], 'full'),
  CH('animSpeed', 'Look', 'Animation speed', 'Fine-tunes Speed for blasts and splashes only.', [[0.6, 'Slow'], [1, 'Normal'], [1.6, 'Fast']], 1),
  CH('markers', 'Look', 'Hit markers', 'Colour-blind safe uses shapes as well as colours (X for hits, dot for misses, ring for scans). Other styles unlock in the Gauntlet.', [['safe', 'Colour-blind safe'], ['classic', 'Classic'], ['flame', 'Flame'], ['star', 'Star'], ['anchor', 'Anchor'], ['gem', 'Gem'], ['leaf', 'Leaf'], ['bolt', 'Bolt'], ['heart', 'Heart']], 'safe'),
  T('labels', 'Look', 'Grid labels', 'Letters and numbers round the grids (A1, B7...).', true),
  T('bigText', 'Look', 'Bigger text', 'Makes all text a size bigger.', false),
  CH('motion', 'Look', 'Background motion', 'How much the pictures behind the screens move. Battles always keep it calm behind the grids. Still: no movement at all.', [['still', 'Still'], ['gentle', 'Gentle'], ['lively', 'Lively']], 'gentle'),
  CH('pixelFilter', 'Look', 'Screen filter', 'An old-TV look: faint scan lines over everything.', [['off', 'Off'], ['scanlines', 'Scan lines']], 'off'),
  T('battleCaptains', 'Look', 'Big captains in battle', 'Show both captains large beside their grids, cheering and flinching. Off: small portraits only.', true),
  CH('pace', 'Play', 'Speed', 'How fast a match plays. Relaxed: the slowest, every beat held long. Calm: every shot gets a clear beat (aim, splash, result). Fast and Rapid: quick shots, short words.', [['relaxed', 'Relaxed'], ['calm', 'Calm'], ['normal', 'Normal'], ['fast', 'Fast'], ['rapid', 'Rapid']], 'calm'),
  CH('aimTime', 'Play', 'Computer aim time', 'How long the computer\'s crosshair shows on your grid before it fires.', [['pace', 'Same as Speed'], [900, 'Long'], [450, 'Medium'], [200, 'Short'], [0, 'None']], 'pace'),
  CH('wordTime', 'Play', 'Hit and miss words', 'How long HIT!, MISS and SUNK! stay over the cell after a shot.', [['pace', 'Same as Speed'], [1600, 'Long'], [1000, 'Medium'], [600, 'Short']], 'pace'),
  CH('turnPause', 'Play', 'Pause between turns', 'The short wait after a turn ends before the other side starts.', [['pace', 'Same as Speed'], [600, 'Long'], [300, 'Medium'], [120, 'Short'], [0, 'None']], 'pace'),
  T('confirm', 'Play', 'Confirm shots', 'First tap aims, second tap (or the Fire button) fires. Off: one tap fires.', true),
  T('keepMatches', 'Play', 'Keep matches after a refresh', 'If the page reloads or closes mid-match, offer to carry on where you were. Online: rejoin your seat by itself.', true),
  CH('aiSpeed', 'Play', 'Computer speed', 'Fine-tunes Speed for the computer only: how long it thinks before each shot.', [[900, 'Slow'], [500, 'Normal'], [220, 'Fast'], [0, 'Instant']], 500),
  T('hints', 'Help', 'Hints', 'Short explanations the first time you meet a hazard, a power or a boss, and the hint line under the grids.', true),
  T('tutorial', 'Help', 'Offer the tutorial', 'Offer the guided first battle when you start the campaign for the first time. It can always be replayed from How to play.', true),
  CH('textSpeed', 'Help', 'Text speed', 'How fast captains\' words type out in their text box. Tap the box to show it all at once.', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast'], ['instant', 'Instant']], 'normal'),
  T('controlHints', 'Controls', 'Controls bar', 'A small bar at the bottom of each screen showing its keys and buttons.', true),
  T('swipe', 'Controls', 'Swipe between grids', 'On phones: swipe left or right on the grid to switch between the enemy\'s waters and yours.', true),
  T('autoSwitch', 'Controls', 'Show my fleet on their turn', 'On phones: switch to your own waters while the other side fires, then back.', true),
  T('padVibe', 'Controls', 'Controller rumble', 'Controllers that can rumble do so on hits.', true),
  T('seeAim', 'Online', 'Show where the other player aims', 'Online: their crosshair moves over Your fleet as they look for a target.', true),
  T('shareAim', 'Online', 'Let the other player see where I aim', 'Online: send where you point on Enemy waters. Off: nothing is sent at all.', true),
  CH('aimStyle', 'Online', 'Their aim looks like', 'Reticle: a crosshair with their name. Soft: a gentle glow on the cell.', [['reticle', 'Reticle'], ['soft', 'Soft highlight']], 'reticle'),
  T('hideScreen', 'Hot-seat', 'Hide screen between turns', 'Same-device games cover the screen between turns so nobody sees the other fleet.', true),
  T('worldCaptainsOnly', 'Campaign', 'Only this world\'s captains', 'In the campaign, pick only from the captains of the world you are in. Off: any captain you have unlocked.', true),
  T('unlockAll', 'Campaign', 'Unlock everything', 'Open every world and every captain right away, without playing the campaign.', false),
  CH('campaignLevel', 'Campaign', 'Campaign difficulty', 'Make every computer captain a step easier or harder than planned.', [[-1, 'Easier'], [0, 'As planned'], [1, 'Harder']], 0),
  CH('bossFrequency', 'Bosses', 'Boss fights', 'When a world ends in a boss fight in the campaign.', [['every', 'Every world'], ['every2', 'Every 2nd world'], ['last', 'Last world only'], ['off', 'Never']], 'every'),
  T('bossScaling', 'Bosses', 'Bosses get harder', 'Each boss you beat raises the boss tier: smarter aim, more ships, more shots, faster healing.', true),
  CH('bossStartTier', 'Bosses', 'Starting tier', 'The tier bosses start at (campaign and new Gauntlet runs).', [[1, '1'], [2, '2'], [3, '3'], [5, '5'], [8, '8'], [12, '12']], 1),
  T('bossPhases', 'Bosses', 'Boss phases', 'At half damage a boss enters phase 2: one more shot a turn, and it may move a ship.', true),
  T('bossWarn', 'Bosses', 'Show boss warnings', 'Show on your grid where a boss power will land, a turn before it fires.', true),
];

/** Match rules, for each mode on its own. modes: which modes show the rule. */
export const MODES = ['campaign', 'quick', 'hotseat', 'online', 'gauntlet'];
export const MODE_NAMES = { campaign: 'Campaign', quick: 'Quick match', hotseat: 'Same device', online: 'Online 1v1', gauntlet: 'Gauntlet' };
const ALL = MODES;
export const MODE_RULES = [
  { ...CH('shots', 'Rules', 'Shots a turn', 'How many shots each side fires a turn. "Fleet": one for every ship you still have afloat (up to 5).', [[1, '1'], [2, '2'], [3, '3'], ['fleet', 'Fleet']], 1), modes: ALL },
  { ...T('extra', 'Rules', 'Extra shot on a hit', 'A hit with a normal shot gives one more shot.', false), modes: ALL },
  { ...T('powers', 'Rules', 'Captain powers', 'Captains can use their powers. Off: plain shots only.', true), modes: ALL },
  { ...CH('charge', 'Rules', 'Power charge', 'How fast powers fill up. Charge comes from firing, landing hits and taking hits.', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']], 'normal'), modes: ALL },
  { ...T('touch', 'Rules', 'Ships may touch', 'Ships may sit side by side. Off: every ship needs a gap of water round it.', true), modes: ALL },
  { ...T('hazards', 'Rules', 'World hazards', 'Currents, gravity wells and fog do their thing. Off: they are just scenery.', true), modes: ALL },
  { ...CH('first', 'Rules', 'Who starts', 'Which side fires first.', [[0, 'You (P1)'], [1, 'Them (P2)'], ['random', 'Coin flip']], 0), modes: ALL },
  { ...CH('timer', 'Rules', 'Turn timer', 'Online: how long each shot may take. When the time runs out, the server fires a random shot for you.', [[0, 'Off'], [30, '30 s'], [60, '60 s'], [90, '90 s']], 0), modes: ['online'] },
  { ...CH('ai', 'Opponent', 'Computer level', 'How sharp the computer captain is. Hard and Brutal work out where your ships can still be.', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['brutal', 'Brutal']], 'normal'), modes: ['quick'] },
  { ...PK('fleet', 'world', 'Fleets', 'Fleet', 'Each captain\'s faction fleet, the one you built in the fleet editor, or any world\'s fleet for both sides.', [['world', 'Faction fleet'], ['mine', 'My fleet'], ...WORLDS.map((w) => [w.id, `${w.name} fleet`])], 'world'), modes: CUSTOM },
  // full control over a match (quick match, same device, online; practice has its own tabs)
  { ...CH('size', 'Board', 'Grid size', 'Play the world\'s own grid, or its layout stretched or squeezed to a square grid.', [['world', 'World\'s own'], [8, 'Small 8×8'], [10, 'Medium 10×10'], [12, 'Large 12×12'], [14, 'Huge 14×14']], 'world'), modes: CUSTOM },
  { ...PK('scene', 'world', 'Board', 'Scenery', 'The picture behind the grids: the map\'s own world, or any other world\'s.', [['world', 'The map\'s own'], ...WORLDS.map((w) => [w.id, w.name])], 'world'), modes: CUSTOM },
  { ...T('currents', 'Board', 'Currents', 'Missed shots on a current drift one cell on (with hazards on).', true), modes: CUSTOM },
  { ...T('wells', 'Board', 'Gravity wells', 'Missed shots near a well are pulled one cell in (with hazards on).', true), modes: CUSTOM },
  { ...T('fog', 'Board', 'Fog', 'Old misses fade from your chart in fog worlds (with hazards on).', true), modes: CUSTOM },
  { ...CH('ships', 'Fleets', 'Ships', 'How many ships each side sails with (the first ones of the fleet).', [['all', 'All'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6'], [8, '8']], 'all'), modes: CUSTOM },
  { ...CH('maxSize', 'Fleets', 'Biggest ship', 'Leave out ships bigger than this.', [[0, 'Any size'], [2, '2 cells'], [3, '3 cells'], [4, '4 cells'], [5, '5 cells'], [6, '6 cells']], 0), modes: CUSTOM },
  { ...T('odd', 'Fleets', 'Odd shapes', 'Ships shaped like an L, T, ring or creature. Off: straight ships only.', true), modes: CUSTOM },
  { ...PK('pow0', 'power', 'Rules', 'Your power', 'Yours (player 1 on one device): the captain\'s own power, a random one, or any captain\'s power.', [['own', 'Captain\'s own'], ['random', 'Random'], ...POWER_CHOICES], 'own'), modes: CUSTOM },
  { ...PK('pow1', 'power', 'Rules', 'Rival power', 'The other side\'s (player 2 on one device): the captain\'s own power, a random one, or any captain\'s power.', [['own', 'Captain\'s own'], ['random', 'Random'], ...POWER_CHOICES], 'own'), modes: CUSTOM },
];

export const defaultSettings = () => Object.fromEntries(SETTINGS.map((d) => [d.key, d.def]));
export const defaultRules = (mode) => Object.fromEntries(MODE_RULES.filter((d) => d.modes.includes(mode)).map((d) => [d.key, d.def]));

const okValue = (d, v) => (d.type === 'toggle' ? typeof v === 'boolean' : d.choices.some(([c]) => c === v));
/** Settings read back from storage, cleaned: unknown keys dropped, bad values back to the default. */
export function cleanSettings(raw) {
  const out = defaultSettings();
  if (raw && typeof raw === 'object') for (const d of SETTINGS) if (okValue(d, raw[d.key])) out[d.key] = raw[d.key];
  return out;
}
export function cleanModeRules(mode, raw) {
  const out = defaultRules(mode);
  if (raw && typeof raw === 'object') for (const d of MODE_RULES) if (d.modes.includes(mode) && okValue(d, raw[d.key])) out[d.key] = raw[d.key];
  return out;
}
/** The choice after this one (the settings screen steps through choices with one button). */
export function nextChoice(d, v, dir = 1) {
  if (d.type === 'toggle') return !v;
  const i = d.choices.findIndex(([c]) => c === v);
  return d.choices[(i + dir + d.choices.length) % d.choices.length][0];
}
export const choiceLabel = (d, v) => (d.type === 'toggle' ? (v ? 'On' : 'Off') : (d.choices.find(([c]) => c === v) || d.choices[0])[1]);
