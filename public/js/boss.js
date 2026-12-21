// Boss fights: how hard a boss is at a given tier, and the Gauntlet (an endless boss rush).
// Every boss win raises the tier (when scaling is on), and each tier makes the next boss
// smarter, faster with its big power, quicker to heal and hatch, and gives it more ships.

import { BOSSES, bossById } from './data/bosses.js';
import { worldById, LEVELS } from './data/worlds.js';
import { shipById } from './data/ships.js';

export const MAX_TIER = 30;
const clampTier = (t) => Math.max(1, Math.min(MAX_TIER, Math.floor(Number(t) || 1)));

/**
 * The boss's side for a match: its fleet, AI level and tricks at this tier.
 * opts: { scaling (true: the tier counts), phases (false: no phase 2) }.
 */
export function bossSetup(bossId, tier = 1, opts = {}) {
  const b = bossById(bossId);
  if (!b) throw new Error('no such boss');
  const scaling = opts.scaling !== false, t = scaling ? clampTier(tier) : 1, up = t - 1;
  const world = worldById(b.world);
  const base = LEVELS.indexOf(world.level);
  const extras = Math.min(4, Math.floor(up / 2));
  const small = b.spawn || b.escorts[b.escorts.length - 1];
  const fleet = [b.flagship, ...b.escorts, ...Array(extras).fill(small)];
  return {
    id: b.id, tier: t, fleet,
    level: LEVELS[Math.min(LEVELS.length - 1, Math.max(0, base) + Math.floor(up / 2))],
    shotsBonus: Math.min(2, Math.floor(up / 3)),
    every: Math.max(2, b.every - Math.floor(up / 2)),
    warn: b.warn,
    power: b.power,
    regen: b.regen ? Math.max(2, b.regen - Math.floor(up / 3)) : t >= 5 ? 6 : 0,
    spawn: b.spawn || (t >= 4 ? small : null),
    spawnEvery: b.spawn ? Math.max(2, b.spawnEvery - Math.floor(up / 3)) : t >= 4 ? 5 : 0,
    move: b.move || t >= 3,
    armorExtra: t >= 4,
  };
}

/** The fleet a boss sails at this tier, cut down until it fits the grid (a tiny world can't hold everything). */
export function fitBossFleet(setup, fits) {
  const fleet = [...setup.fleet];
  while (fleet.length > 1 && !fits(fleet)) fleet.pop();
  return { ...setup, fleet };
}

/** The Gauntlet: boss number n (0 = first) of a run. The order goes round all bosses, then starts again harder. */
export function gauntletBoss(n, startTier = 1) {
  const i = ((n % BOSSES.length) + BOSSES.length) % BOSSES.length;
  return { boss: BOSSES[i], tier: clampTier(startTier + n) };
}

/** Rewards for beating a boss: the world's captains and the next world, plus a marker style every 3 Gauntlet tiers. */
export const MARKERS = ['classic', 'flame', 'star', 'anchor', 'gem', 'leaf', 'bolt', 'heart'];
export function gauntletReward(tier) {
  return tier % 3 === 0 ? MARKERS[Math.min(MARKERS.length - 1, tier / 3)] : null;
}

/** How big a boss's flagship is (for the intro card). */
export const flagshipOf = (bossId) => shipById(bossById(bossId)?.flagship);
