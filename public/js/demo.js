// Ready-made scenes for checking the look (?demo=battle&world=orbit&theme=light).
// Only used for screenshots on the PC: it plays made-up turns, nothing is sent anywhere.

import { WORLDS, worldById } from './data/worlds.js';
import { captainsOf } from './data/captains.js';
import { BOSS_BY_WORLD } from './data/bosses.js';
import { fleetFor, makeGrid, autoPlace, makeRng, viewFor } from './rules.js';
import { aiNext } from './ai.js';

export function runDemo(name, api) {
  const q = new URLSearchParams(location.search);
  const w = worldById(q.get('world') || '') || WORLDS[2];
  const turns = Number(q.get('turns') || 14);
  if (q.get('theme')) { api.S.theme = q.get('theme'); document.documentElement.dataset.theme = q.get('theme'); }
  api.S.aiSpeed = 0; api.S.anim = 'less';
  const caps = captainsOf(w.id);
  const rules = { shots: 1, extra: false, powers: true, charge: 'fast', touch: true, hazards: true, first: 0 };
  const rng = makeRng(42);
  const autoplay = (session, n) => {
    let k = 0;
    const step = () => {
      if (k >= n || session.over()) return;
      const v = session.view;
      if (v.mine) { const a = aiNext(v, 'hard', rng); if (a) { session.act(a); k++; } }
      setTimeout(step, 90);
    };
    setTimeout(step, 300);
  };
  switch (name) {
    case 'campaign': api.P.worlds = { brinewake: { duel: true, boss: true, best: 20 }, kelpmarrow: { duel: true, boss: false, best: 0 } }; api.campaignScreen(); break;
    case 'world': api.P.worlds = { brinewake: { duel: true, boss: true, best: 20 }, kelpmarrow: { duel: true, boss: true, best: 0 } }; api.campaignScreen(); setTimeout(() => api.worldCard(WORLDS.indexOf(w)), 100); break;
    case 'captains': api.S.unlockAll = true; api.captainScreen({ world: w, mode: 'quick', title: 'Pick your captain', onBack: api.titleScreen, onPick: () => {} }); break;
    case 'place': {
      const fleet = fleetFor(w.id, caps[0].id, 0);
      api.placeScreen({ world: w, fleet, rules, captain: caps[0].id, title: 'Place your fleet', onBack: api.titleScreen, onDone: () => {} });
      setTimeout(() => { document.querySelectorAll('.tools .btn')[2]?.click(); setTimeout(() => document.querySelectorAll('.tray .tship')[1]?.click(), 50); }, 200);
      break;
    }
    case 'battle': case 'battleme': {
      const f0 = fleetFor(w.id, caps[0].id, 0), f1 = fleetFor(w.id, caps[caps.length - 1].id, 1);
      const session = api.startLocal({ mode: 'quick', world: w, rules, seats: [{ kind: 'human', captain: caps[0].id, fleet: f0, places: autoPlace(makeGrid(w), f0, rng) }, { kind: 'ai', captain: caps[caps.length - 1].id, level: 'normal', fleet: f1 }], onEnd: () => {} });
      autoplay(session, turns);
      if (name === 'battleme') setTimeout(() => document.querySelectorAll('.tabs .btn')[1]?.click(), 300 + turns * 200);
      break;
    }
    case 'boss': case 'bossbattle': {
      const f0 = fleetFor(w.id, caps[0].id, 0);
      api.startBoss({ world: w, bossId: BOSS_BY_WORLD[w.id].id, tier: Number(q.get('tier') || 3), cap: caps[0].id, fleet: f0, places: autoPlace(makeGrid(w), f0, rng), rules, onEnd: () => {} });
      if (name === 'bossbattle') setTimeout(() => { const s = api.startBoss.go(); autoplay(s, turns); }, 200);
      break;
    }
    case 'result': api.resultScreen({ won: true, stats: { shots: [31, 40], hits: [17, 12], powers: [2, 1] }, seats: [caps[0].id, `boss-${BOSS_BY_WORLD[w.id].id}`], got: { captains: captainsOf('kelpmarrow').map((c) => c.id), world: 'gullspire' }, tier: 2, next: ['Next world', () => {}], again: () => {}, back: api.titleScreen }); break;
    case 'settings': api.settingsScreen(api.titleScreen); break;
    case 'fleet': api.P.fleet = ['lanternketch', 'saltjaw', 'gnawmite', 'eclipse']; api.fleetEditor(api.titleScreen); break;
    case 'howto': api.howtoScreen(api.titleScreen); break;
    case 'online': api.onlineScreen(); break;
    case 'quick': api.setupScreen('quick'); break;
    default: api.titleScreen();
  }
  void viewFor;
}
