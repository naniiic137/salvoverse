// Ready-made scenes for checking the look (?demo=battle&world=orbit&theme=light).
// Only used for screenshots on the PC: it plays made-up turns, nothing is sent anywhere.

import { WORLDS, worldById } from './data/worlds.js';
import { captainsOf } from './data/captains.js';
import { BOSS_BY_WORLD } from './data/bosses.js';
import { fleetFor, makeGrid, autoPlace, makeRng, viewFor, createMatch, act, finalBoards } from './rules.js';
import { aiNext } from './ai.js';
import { defaultSettings } from './settings.js';
import { toast } from './ui.js';

export function runDemo(name, api) {
  const q = new URLSearchParams(location.search);
  const w = worldById(q.get('world') || '') || WORLDS[2];
  const turns = Number(q.get('turns') || 14);
  if (q.get('theme')) { api.S.theme = q.get('theme'); document.documentElement.dataset.theme = q.get('theme'); }
  api.S.aiSpeed = 0; api.S.anim = 'less'; api.S.keepMatches = false; // made-up scenes are never kept for a refresh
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
      // &toast=1: a power toast, to check it covers nothing
      if (q.get('toast')) setTimeout(() => { document.querySelector('.modal-back .btn')?.click(); toast('One-Ear Mags uses Double Broadside!', 60000); }, 600 + turns * 200);
      break;
    }
    case 'boss': case 'bossbattle': {
      const f0 = fleetFor(w.id, caps[0].id, 0);
      api.startBoss({ world: w, bossId: BOSS_BY_WORLD[w.id].id, tier: Number(q.get('tier') || 3), cap: caps[0].id, fleet: f0, places: autoPlace(makeGrid(w), f0, rng), rules, onEnd: () => {} });
      if (name === 'bossbattle') setTimeout(() => { const s = api.startBoss.go(); autoplay(s, turns); }, 200);
      break;
    }
    case 'result': api.resultScreen({ won: true, stats: { shots: [31, 40], hits: [17, 12], powers: [2, 1] }, seats: [caps[0].id, `boss-${BOSS_BY_WORLD[w.id].id}`], got: { captains: captainsOf('kelpmarrow').map((c) => c.id), world: 'gullspire' }, tier: 2, next: ['Next world', () => {}], again: () => {}, back: api.titleScreen }); break;
    case 'final': {
      // a made-up match played out by two bots in a blink, then the result screen with the final boards
      const f0 = fleetFor(w.id, caps[0].id, 0), f1 = fleetFor(w.id, caps[caps.length - 1].id, 1), g = makeGrid(w);
      const m = createMatch({ world: w.id, fleets: [f0, f1], captains: [caps[0].id, caps[caps.length - 1].id], places: [autoPlace(g, f0, rng), autoPlace(g, f1, rng)], rules, seed: 9 });
      const stats = { shots: [0, 0], hits: [0, 0], powers: [0, 0] };
      for (let k = 0; k < 600 && !m.over; k++) { const s = m.turn, a = aiNext(viewFor(m, s), s ? 'easy' : 'hard', rng); const r = act(m, s, a); if (a.t === 'fire') { stats.shots[s]++; if (r.events?.some((e) => e.k === 'shot' && e.res !== 'miss')) stats.hits[s]++; } else stats.powers[s]++; }
      api.setEndBoards({ world: w, seat: 0, names: [caps[0].name, caps[caps.length - 1].name], hotseat: false, stats, mode: 'quick', get: () => finalBoards(m) });
      api.resultScreen({ won: m.winner === 0, stats, seats: [caps[0].id, caps[caps.length - 1].id], again: () => {}, back: api.titleScreen });
      break;
    }
    case 'backtest': {
      // the result screen's Back (click, then Escape) must leave it: says BACK OK or BACK FAILED in the console
      const end = (how) => {
        const f = createMatch({ world: w.id, fleets: [fleetFor(w.id, caps[0].id, 0), fleetFor(w.id, caps[1].id, 1)], captains: [caps[0].id, caps[1].id], places: [autoPlace(makeGrid(w), fleetFor(w.id, caps[0].id, 0), rng), autoPlace(makeGrid(w), fleetFor(w.id, caps[1].id, 1), rng)], rules, seed: 3 });
        api.setEndBoards({ world: w, seat: 0, names: [caps[0].name, caps[1].name], hotseat: false, stats: { shots: [3, 4], hits: [1, 2], powers: [0, 1] }, mode: 'quick', get: () => finalBoards(f) });
        api.resultScreen({ won: false, stats: { shots: [3, 4], hits: [1, 2], powers: [0, 1] }, seats: [caps[0].id, caps[1].id], again: () => {}, back: () => api.campaignScreen() });
        setTimeout(() => {
          if (how === 'click') document.querySelector('.result [data-back]')?.click();
          else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          setTimeout(() => { const ok = document.body.dataset.screen === 'campaign'; console[ok ? 'log' : 'error'](`BACK ${how} ${ok ? 'OK' : 'FAILED'}`); if (how === 'click') end('escape'); }, 300);
        }, 400);
      };
      end('click');
      break;
    }
    case 'lobby': case 'lobbyguest': {
      // the room screen with a made-up room (nothing is sent: the link only logs)
      const host = name === 'lobby';
      const meta = { t: 'room', code: 'K7QPX', you: host ? 0 : 1, host, phase: 'lobby', world: w.id, rules: { shots: 2, extra: true, powers: true, charge: 'fast', touch: false, hazards: true, first: 'random', phases: true, timer: 60 }, fleet: null, wins: [1, 0],
        seats: [{ here: true, ready: !host, nick: 'Captain Ann', placed: false, captain: null }, host ? null : { here: true, ready: false, nick: 'Bob', placed: false, captain: null }] };
      api.lobbyScreen(meta, { send: (m) => { console.log('would send', JSON.stringify(m)); return true; } }, api.titleScreen);
      break;
    }
    case 'gauntlet': api.gauntletStart(); break;
    case 'rulesheet': api.setupScreen(q.get('mode') || 'quick'); setTimeout(() => document.querySelector('.rulesbar .btn.edit')?.click(), 300); break;
    case 'pickcap': api.setupScreen('quick'); setTimeout(() => document.querySelectorAll('.vchange')[1]?.click(), 300); break;
    case 'pause': {
      const f0 = fleetFor(w.id, caps[0].id, 0), f1 = fleetFor(w.id, caps[1].id, 1);
      api.S.hints = false;
      api.startLocal({ mode: 'quick', world: w, rules: { ...rules, shots: 2, extra: true }, seats: [{ kind: 'human', captain: caps[0].id, fleet: f0, places: autoPlace(makeGrid(w), f0, rng) }, { kind: 'ai', captain: caps[1].id, level: 'normal', fleet: f1 }], onEnd: () => {} });
      setTimeout(() => document.querySelector('.bar .btn')?.click(), 500);
      break;
    }
    case 'gallery': if (q.get('tab')) api.P.galleryTab = q.get('tab'); if (q.get('all')) api.S.unlockAll = true; api.captainsGallery(); break;
    case 'hotseat': api.setupScreen('hotseat'); break;
    case 'settings': {
      api.settingsScreen(api.titleScreen);
      // &tab=Sound: open the tab whose name starts with it
      const t = q.get('tab');
      if (t) setTimeout(() => [...document.querySelectorAll('.stabs2 .btn')].find((b) => b.textContent.trim().startsWith(t))?.click(), 200);
      break;
    }
    case 'fleet': api.P.fleet = ['lanternketch', 'saltjaw', 'gnawmite', 'eclipse']; api.fleetEditor(api.titleScreen); break;
    case 'howto': api.howtoScreen(api.titleScreen); break;
    case 'online': api.onlineScreen(); break;
    case 'quick': api.setupScreen('quick'); break;
    case 'practice': if (q.get('tab')) api.P.practiceTab = q.get('tab'); api.practiceStart(); break;
    case 'cheats': {
      // straight into a practice battle with the cheat panel open
      api.P.practice = { world: w.id, xray: true, charge: true };
      api.practiceStart();
      setTimeout(() => { [...document.querySelectorAll('.btn.go')].find((b) => b.offsetParent)?.click(); setTimeout(() => { document.querySelectorAll('.tools .btn')[2]?.click(); setTimeout(() => { document.querySelector('.row.go .btn')?.click(); setTimeout(() => document.querySelector('.cheat .chead .btn')?.click(), 500); }, 150); }, 300); }, 400);
      break;
    }
    case 'tutorial': api.tutorialStart(api.titleScreen); break;
    case 'aim': {
      // what the other player's live aim looks like on Your fleet (made-up pointer moves, nothing is sent)
      const f0 = fleetFor(w.id, caps[0].id, 0), f1 = fleetFor(w.id, caps[caps.length - 1].id, 1);
      const s = api.startLocal({ mode: 'quick', world: w, rules, seats: [{ kind: 'human', captain: caps[0].id, fleet: f0, places: autoPlace(makeGrid(w), f0, rng) }, { kind: 'ai', captain: caps[caps.length - 1].id, level: 'normal', fleet: f1 }], onEnd: () => {} });
      api.S.hints = false;
      const gw = w.grid[0].length;
      let k = 0;
      const tick = () => { s.battleApi.showAim({ t: 'aim', cell: 3 * gw + 2 + (k % 3), area: q.get('area') ? [3 * gw + 2, 3 * gw + 3, 4 * gw + 2, 4 * gw + 3] : undefined }); k++; setTimeout(tick, 400); };
      setTimeout(tick, 300);
      break;
    }
    case 'talk': api.titleScreen(); setTimeout(() => api.say('ottoline', ['Ahoy! I\'m Ottoline. Let\'s sink a few boats together.']), 200); break;
    case 'legend': {
      const f0 = fleetFor(w.id, caps[0].id, 0), f1 = fleetFor(w.id, caps[caps.length - 1].id, 1);
      api.startLocal({ mode: 'quick', world: w, rules, seats: [{ kind: 'human', captain: caps[0].id, fleet: f0, places: autoPlace(makeGrid(w), f0, rng) }, { kind: 'ai', captain: caps[caps.length - 1].id, level: 'normal', fleet: f1 }], onEnd: () => {} });
      setTimeout(() => { document.querySelector('.modal-back .btn')?.click(); document.querySelector('.bar .btn:last-child')?.click(); }, 900);
      break;
    }
    case 'flow-quick': case 'flow-hotseat': {
      // clicks through the real screens the way a player would
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const click = (sel, i = 0) => { const el = document.querySelectorAll(sel)[i]; if (!el) throw new Error(`no ${sel}`); el.click(); };
      const tap = (cv, x, y) => {
        // labels take 0.9 of a cell at the top and left (board.js)
        const r = cv.getBoundingClientRect(), cs = r.width / (w.grid[0].length + 0.9);
        const gx = r.left + (0.9 + x + 0.5) * cs, gy = r.top + (0.9 + y + 0.5) * cs;
        for (const type of ['pointerdown', 'pointerup']) cv.dispatchEvent(new PointerEvent(type, { clientX: gx, clientY: gy, bubbles: true, pointerType: 'touch' }));
      };
      api.S.hideScreen = true;
      const waitFor = async (sel, ms = 6000) => { const t0 = Date.now(); while (!document.querySelector(sel) && Date.now() - t0 < ms) await wait(100); };
      (async () => {
        api.titleScreen(); await wait(200);
        click('.menu .btn', name === 'flow-quick' ? 1 : 3); await wait(200);
        click('.wtile', WORLDS.indexOf(w)); await wait(150);
        click('.btn.go'); await wait(250);
        const pick = async () => { click('.tools .btn', 2); await wait(100); click('.row.go .btn'); await wait(250); };
        await pick();
        if (name === 'flow-hotseat') { click('.hidebox .btn'); await wait(200); await pick(); if (q.get('stop') === 'hide') return; click('.hidebox .btn'); await wait(300); }
        const cv = document.querySelector('.gw.foe canvas');
        for (let k = 0; k < 3; k++) { tap(cv, 2 + k, 3); await wait(60); tap(cv, 2 + k, 3); await wait(name === 'flow-hotseat' ? 1500 : 900); if (name === 'flow-hotseat' && document.querySelector('.modal-back.hide')) { if (q.get('stop') === 'pass') return; click('.modal-back.hide .btn'); await wait(900); const c2 = document.querySelector('.gw.foe canvas'); tap(c2, 6, 6); await wait(60); tap(c2, 6, 6); await wait(1500); if (q.get('stop') === 'p2') return; await waitFor('.modal-back.hide .btn'); click('.modal-back.hide .btn'); await wait(900); } }
      })().catch((e) => console.error(e));
      break;
    }
    case 'flow-play': {
      // a whole quick match through the real screens, to the result screen (then Back, if back=1)
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const click = (sel, i = 0) => { const el = document.querySelectorAll(sel)[i]; if (!el) throw new Error(`no ${sel}`); el.click(); };
      const tap = (cv, x, y) => {
        const r = cv.getBoundingClientRect(), cs = r.width / (w.grid[0].length + 0.9);
        const gx = r.left + (0.9 + x + 0.5) * cs, gy = r.top + (0.9 + y + 0.5) * cs;
        for (const type of ['pointerdown', 'pointerup']) cv.dispatchEvent(new PointerEvent(type, { clientX: gx, clientY: gy, bubbles: true, pointerType: 'touch' }));
      };
      Object.assign(api.S, { pace: 'fast', confirm: false, hints: false, tutorial: false, aiSpeed: 0 });
      api.P.tutorial = true;
      api.P.rules = { ...api.P.rules, quick: { ...(api.P.rules?.quick || {}), shots: Number(q.get('shots') || 3) }, quickWorld: w.id };
      const practice = q.get('mode') === 'practice';
      if (practice) api.P.practice = { ...(api.P.practice || {}), world: w.id, shots: 3, botSpeed: 0 };
      (async () => {
        api.titleScreen(); await wait(200);
        click('.menu .btn', practice ? 5 : 1); await wait(400);
        [...document.querySelectorAll('.btn.go')].find((b) => b.offsetParent !== null).click(); await wait(300);
        click('.tools .btn', 2); await wait(100); click('.row.go .btn'); await wait(600);
        const cells = [];
        for (let y = 0; y < w.grid.length; y++) for (let x = 0; x < w.grid[0].length; x++) if (w.grid[y][x] === '.') cells.push([x, y]);
        for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
        let k = 0;
        const t0 = Date.now();
        while (document.body.dataset.screen === 'battle' && Date.now() - t0 < 120000) {
          const b = document.querySelector('.screen.battle');
          if (b?.dataset.ready === '1') { const [x, y] = cells[k++ % cells.length]; tap(b.querySelector('.gw.foe canvas'), x, y); await wait(30); } else await wait(50);
        }
        console.log(`FLOW-PLAY: ${document.body.dataset.screen} after ${k} taps`);
        if (document.body.dataset.screen !== 'result') { console.error('FLOW-PLAY did not reach the result screen'); return; }
        if (q.get('back')) { await wait(800); document.querySelector('.result [data-back]').click(); await wait(300); if (document.body.dataset.screen !== (practice ? 'practice' : 'quick')) console.error(`BACK FAILED: ${document.body.dataset.screen}`); }
      })().catch((e) => console.error(e));
      break;
    }
    case 'timing': {
      // the beats of a shot at the player's own Speed settings (nothing changed but taps and hints): a quick match vs
      // the computer, one tap per turn; prints TIMING {...} medians in ms: own log line, hand-over, the computer's
      // shot landing (its log line) and your next turn, each counted from your tap
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const click = (sel, i = 0) => { const el = document.querySelectorAll(sel)[i]; if (!el) throw new Error(`no ${sel}`); el.click(); };
      const tap = (cv, x, y) => {
        const r = cv.getBoundingClientRect(), cs = r.width / (w.grid[0].length + 0.9);
        const gx = r.left + (0.9 + x + 0.5) * cs, gy = r.top + (0.9 + y + 0.5) * cs;
        for (const type of ['pointerdown', 'pointerup']) cv.dispatchEvent(new PointerEvent(type, { clientX: gx, clientY: gy, bubbles: true, pointerType: 'mouse' }));
      };
      // the default settings (a fresh install), or ?pace=… to measure another Speed
      Object.assign(api.S, defaultSettings(), { confirm: false, hints: false, tutorial: false, sound: false, keepMatches: false }, q.get('pace') ? { pace: q.get('pace') } : {});
      api.P.tutorial = true;
      api.P.rules = { ...api.P.rules, quick: { ...(api.P.rules?.quick || {}), shots: 1, powers: false, first: 0 }, quickWorld: w.id };
      (async () => {
        api.titleScreen(); await wait(200);
        click('.menu .btn', 1); await wait(400);
        [...document.querySelectorAll('.btn.go')].find((b) => b.offsetParent !== null).click(); await wait(300);
        click('.tools .btn', 2); await wait(100); click('.row.go .btn'); await wait(800);
        const b = document.querySelector('.screen.battle');
        const cells = [];
        for (let y = 0; y < w.grid.length; y++) for (let x = 0; x < w.grid[0].length; x++) if (w.grid[y][x] === '.') cells.push([x, y]);
        const ev = [];
        new MutationObserver(() => ev.push(['log', performance.now()])).observe(b.querySelector('.log'), { childList: true });
        new MutationObserver(() => ev.push(['rib', performance.now()])).observe(b.querySelector('.turnline'), { childList: true });
        const rows = [];
        for (let k = 0; k < Number(q.get('n') || 6) && document.body.dataset.screen === 'battle'; k++) {
          const t1 = performance.now();
          while (b.dataset.ready !== '1' && performance.now() - t1 < 15000) await wait(5);
          const [x, y] = cells[(k * 7) % cells.length];
          ev.length = 0;
          const t0 = performance.now();
          tap(b.querySelector('.gw.foe canvas'), x, y);
          await wait(50);
          while (b.dataset.ready !== '1' && performance.now() - t0 < 15000) await wait(5);
          const ready = performance.now() - t0, logs = ev.filter((e) => e[0] === 'log').map((e) => e[1] - t0), ribs = ev.filter((e) => e[0] === 'rib').map((e) => e[1] - t0);
          rows.push({ ownLog: logs[0], handover: ribs.find((t) => t > 300), foeShot: logs[1], yourTurn: ready, ribs: ribs.map(Math.round) });
        }
        const med = (k) => { const v = rows.map((r) => r[k]).filter((n) => Number.isFinite(n)).sort((a, b2) => a - b2); return Math.round(v[Math.floor(v.length / 2)] ?? -1); };
        console.log(`TIMING ${JSON.stringify({ pace: api.S.pace, aiSpeed: api.S.aiSpeed, n: rows.length, ownLog: med('ownLog'), handover: med('handover'), foeShot: med('foeShot'), yourTurn: med('yourTurn'), ribbon: rows[1]?.ribs })}`);
      })().catch((e) => console.error(e));
      break;
    }
    default: api.titleScreen();
  }
  void viewFor;
}
