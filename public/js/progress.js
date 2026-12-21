// Campaign progress, unlocks and the saved fleet: plain functions over one object,
// plus load/save to the browser's storage (which may be missing or blocked: then
// the game just runs without saving).

import { WORLDS } from './data/worlds.js';
import { CAPTAINS, captainsOf } from './data/captains.js';
import { FLEET_SHIPS, shipById } from './data/ships.js';
import { MARKERS } from './boss.js';

const KEY = 'salvoverse.v1';

export function newProgress() {
  return { v: 1, worlds: {}, tier: 0, gauntlet: { best: 0 }, markers: ['safe', 'classic'], fleet: [], settings: {}, rules: {}, nick: '', seen: [], tutorial: false };
}
/** Explanations shown once (hazards, lessons, powers): has this one been shown? Marks it shown. */
export function firstTime(p, key) {
  if (p.seen.includes(key)) return false;
  p.seen.push(key);
  return true;
}

/** A progress object read back from storage, cleaned. */
export function cleanProgress(raw) {
  const p = newProgress();
  if (!raw || typeof raw !== 'object') return p;
  if (raw.worlds && typeof raw.worlds === 'object') for (const w of WORLDS) {
    const r = raw.worlds[w.id];
    if (r && typeof r === 'object') p.worlds[w.id] = { duel: r.duel === true, boss: r.boss === true, best: Number.isSafeInteger(r.best) && r.best > 0 ? r.best : 0 };
  }
  if (Number.isSafeInteger(raw.tier) && raw.tier >= 0 && raw.tier < 100) p.tier = raw.tier;
  if (raw.gauntlet && Number.isSafeInteger(raw.gauntlet.best) && raw.gauntlet.best >= 0) p.gauntlet.best = raw.gauntlet.best;
  if (Array.isArray(raw.markers)) p.markers = [...new Set(['safe', 'classic', ...raw.markers.filter((m) => MARKERS.includes(m))])];
  if (Array.isArray(raw.fleet)) p.fleet = raw.fleet.filter((id) => FLEET_SHIPS.some((s) => s.id === id)).slice(0, 12);
  if (raw.settings && typeof raw.settings === 'object') p.settings = raw.settings;
  if (raw.rules && typeof raw.rules === 'object') p.rules = raw.rules;
  if (typeof raw.nick === 'string') p.nick = raw.nick.slice(0, 16);
  if (Array.isArray(raw.seen)) p.seen = [...new Set(raw.seen.filter((s) => typeof s === 'string' && /^[\w:-]{1,40}$/.test(s)))].slice(0, 200);
  p.tutorial = raw.tutorial === true;
  // practice keeps its own options (practice.js cleans them when it reads them)
  if (raw.practice && typeof raw.practice === 'object' && !Array.isArray(raw.practice)) p.practice = { ...raw.practice };
  return p;
}

export function loadProgress() {
  try { return cleanProgress(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return newProgress(); }
}
export function saveProgress(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); return true; } catch { return false; }
}
export function wipeProgress() { try { localStorage.removeItem(KEY); localStorage.removeItem(MATCH_KEY); } catch { /* nothing kept anyway */ } }

// ---------- a match in progress, kept so a refresh doesn't lose it (Settings › Keep matches after a refresh) ----------
const MATCH_KEY = 'salvoverse.match';
const MATCH_DAYS = 7;
export function saveMatch(m) { try { localStorage.setItem(MATCH_KEY, JSON.stringify({ ...m, at: Date.now() })); return true; } catch { return false; } }
/** The kept match, or null when there is none, it is broken, or it is more than a week old. */
export function loadMatch() {
  try {
    const m = JSON.parse(localStorage.getItem(MATCH_KEY) || 'null');
    if (!m || m.v !== 1 || typeof m.mode !== 'string' || !m.match || !m.resume || Date.now() - (m.at || 0) > MATCH_DAYS * 864e5) return null;
    return m;
  } catch { return null; }
}
export function clearMatch() { try { localStorage.removeItem(MATCH_KEY); } catch { /* nothing kept */ } }

/** Does world number i end in a boss fight, with this "boss fights" setting? */
export function hasBoss(i, freq) {
  if (freq === 'off') return false;
  if (freq === 'last') return i === WORLDS.length - 1;
  if (freq === 'every2') return i % 2 === 1 || i === WORLDS.length - 1;
  return true;
}
/** Is world i done (its duel won, and its boss too if it has one)? */
export function worldCleared(p, i, freq) {
  const r = p.worlds[WORLDS[i].id];
  return !!r && r.duel && (!hasBoss(i, freq) || r.boss);
}
export function worldOpen(p, i, freq, all = false) {
  return all || i === 0 || worldCleared(p, i - 1, freq);
}
/** The next stage of world i: 'duel', 'boss' or 'done'. */
export function stageOf(p, i, freq) {
  const r = p.worlds[WORLDS[i].id] || {};
  if (!r.duel) return 'duel';
  if (hasBoss(i, freq) && !r.boss) return 'boss';
  return 'done';
}
/** Captains you may use outside their own world: the first world's, and those of every cleared world. */
export function unlockedCaptains(p, freq, all = false) {
  if (all) return CAPTAINS.map((c) => c.id);
  const out = new Set(captainsOf(WORLDS[0].id).map((c) => c.id));
  WORLDS.forEach((w, i) => { if (worldCleared(p, i, freq)) for (const c of captainsOf(w.id)) out.add(c.id); });
  return [...out];
}
/** Records a won match. kind: 'duel' or 'boss'. → what it unlocked: { captains, world, tier }. */
export function recordWin(p, worldId, kind, freq, shots = 0, scaling = true) {
  const i = WORLDS.findIndex((w) => w.id === worldId);
  if (i < 0) return { captains: [], world: null };
  const before = unlockedCaptains(p, freq), wasOpen = i + 1 < WORLDS.length && worldOpen(p, i + 1, freq);
  const r = p.worlds[worldId] || (p.worlds[worldId] = { duel: false, boss: false, best: 0 });
  r[kind] = true;
  if (kind === 'duel' && shots > 0) r.best = r.best ? Math.min(r.best, shots) : shots;
  if (kind === 'boss' && scaling) p.tier++;
  const after = unlockedCaptains(p, freq);
  return {
    captains: after.filter((c) => !before.includes(c)),
    world: !wasOpen && i + 1 < WORLDS.length && worldOpen(p, i + 1, freq) ? WORLDS[i + 1].id : null,
  };
}

/** Is a fleet from the editor usable on this world's grid size? (total cells at most 35% of the open water) */
export function fleetFits(fleet, openCells) {
  const total = fleet.reduce((a, id) => a + (shipById(id)?.size || 0), 0);
  return fleet.length > 0 && fleet.length <= 12 && total <= Math.floor(openCells * 0.35);
}
