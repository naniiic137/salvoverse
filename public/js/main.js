// Salvoverse: the screens and how they connect. The rules are in rules.js, the
// computer captains in ai.js, the art in sprites.js, one grid on screen in board.js.

import { WORLDS, worldById, LEVELS } from './data/worlds.js';
import { CAPTAINS, captainById, captainsOf } from './data/captains.js';
import { SHIPS, FLEET_SHIPS, shipById } from './data/ships.js';
import { powerById } from './data/powers.js';
import { BOSSES, BOSS_BY_WORLD, bossById } from './data/bosses.js';
import { K, makeGrid, makeRng, autoPlace, checkFleet, placeCells, createMatch, act, viewFor, patternAt, canFireAt, idx, isOpen, fleetFor, openCount, transform } from './rules.js';
import { aiNext } from './ai.js';
import { bossSetup, fitBossFleet, gauntletBoss, gauntletReward } from './boss.js';
import { SETTINGS, MODE_RULES, MODES, MODE_NAMES, cleanSettings, cleanModeRules, nextChoice, choiceLabel } from './settings.js';
import { loadProgress, saveProgress, wipeProgress, newProgress, worldOpen, stageOf, hasBoss, unlockedCaptains, recordWin, fleetFits, worldCleared } from './progress.js';
import { paintBackdrop, paintCaptain, shipIcon } from './sprites.js';
import { createBoard } from './board.js';
import { sfx, setSound, unlock } from './audio.js';
import { h, btn, toast, modal, topModal, closeTop, moveFocus, focusFirst, createPad } from './ui.js';
import { createLink, serverFor, cleanCode, isCode } from './net.js';
import { VERSION } from './version.js';

// ---------- state that lasts ----------
let P = loadProgress();
let S = cleanSettings(P.settings);
const rulesFor = (mode) => cleanModeRules(mode, P.rules?.[mode]);
function save() { P.settings = S; saveProgress(P); }
function applySettings() {
  setSound(S.sound, S.volume);
  const theme = S.theme === 'auto' ? (matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : S.theme;
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle('big', !!S.bigText);
  document.documentElement.classList.toggle('still', S.anim === 'off');
}
applySettings();
const allUnlocked = () => !!S.unlockAll;
const rng = makeRng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
const seedNow = () => (Math.floor(rng() * 0x7fffffff) || 1);

// ---------- screen plumbing ----------
const app = document.getElementById('app');
let cur = { name: '', keys: null, frame: null, leave: null, world: WORLDS[0] };
function show(name, el, { keys = null, frame = null, leave = null, world = null } = {}) {
  cur.leave?.();
  while (topModal()) topModal().close();
  app.replaceChildren(el);
  cur = { name, keys, frame, leave, world: world || cur.world };
  document.body.dataset.screen = name;
  app.scrollTop = 0;
  setTimeout(() => focusFirst(el), 0);
}
const vibrate = (ms) => { if (S.haptics) try { navigator.vibrate?.(ms); } catch { /* not here */ } };
const isPhone = () => innerWidth < 760;

// the moving backdrop behind everything
const bg = document.getElementById('bg'), bgx = bg.getContext('2d');
let bgLast = 0;
function sizeBg() { const W = 200, H = Math.max(120, Math.round((W * innerHeight) / Math.max(1, innerWidth))); bg.width = W; bg.height = H; }
sizeBg();
addEventListener('resize', () => { sizeBg(); cur.resize?.(); });

const pad = createPad((key, o) => handleKey({ key, shiftKey: !!o.shift, preventDefault() {}, fromPad: true }));
function loop(t) {
  pad.poll(t);
  if (t - bgLast > (S.anim === 'off' ? 1e9 : 66) || bgLast === 0) {
    bgLast = t;
    const w = cur.world || WORLDS[0];
    if (S.backdrop) paintBackdrop(bgx, bg.width, bg.height, w, S.anim === 'off' ? 0 : t);
    else { bgx.fillStyle = w.pal.bg; bgx.fillRect(0, 0, bg.width, bg.height); }
  }
  try { cur.frame?.(t); } catch (e) { console.error(e); }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

function handleKey(e) {
  unlock();
  const m = topModal();
  if (m) {
    if (e.key === 'Escape') { if (closeTop()) e.preventDefault(); return; }
    if (e.key.startsWith('Arrow')) { moveFocus(m.el, e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0); e.preventDefault(); return; }
    if (e.fromPad && e.key === 'Enter') document.activeElement?.click?.();
    return;
  }
  if (cur.keys && cur.keys(e) === true) { e.preventDefault?.(); return; }
  if (e.key.startsWith('Arrow') && !(document.activeElement instanceof HTMLInputElement)) {
    moveFocus(app, e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0);
    e.preventDefault?.();
  } else if (e.fromPad && e.key === 'Enter') document.activeElement?.click?.();
  else if (e.key === 'Escape') app.querySelector('[data-back]')?.click();
}
addEventListener('keydown', handleKey);
addEventListener('pointerdown', () => unlock(), { once: false, passive: true });

/** A captain sprite canvas that animates while it is on screen. */
const liveSprites = new Set();
function sprite(id, look, size = 3, { boss = false } = {}) {
  const c = h('canvas.sprite', { width: 24 * size, height: 37 * size, 'aria-hidden': 'true' });
  c._spr = { id, look, boss };
  liveSprites.add(c);
  paintCaptain(c, id, look, 0, { boss, still: true });
  return c;
}
function tickSprites(t) {
  for (const c of liveSprites) {
    if (!c.isConnected) { liveSprites.delete(c); continue; }
    paintCaptain(c, c._spr.id, c._spr.look, S.anim === 'off' ? 0 : t, { boss: c._spr.boss, still: S.anim === 'off' });
  }
}
const capSprite = (id, size) => { const c = captainById(id); return sprite(id, c.look, size); };
const bossSprite = (id, size) => { const b = bossById(id); return sprite(`boss-${id}`, b.look, size, { boss: true }); };
function shipPic(id, cell = 8) { const c = h('canvas.shippic', { 'aria-hidden': 'true' }); shipIcon(c, shipById(id), cell); return c; }
const backBtn = (onClick, label = 'Back') => { const b = btn(label, onClick, 'ghost'); b.dataset.back = '1'; return b; };
const header = (title, onBack) => h('header.top', {}, backBtn(onBack), h('h2', { text: title }), h('span.spacer'));
const powerText = (pid) => { const p = powerById(pid); return p ? `${p.name}: ${p.desc}` : 'No power.'; };
const levelName = (l) => ({ easy: 'Easy', normal: 'Normal', hard: 'Hard', brutal: 'Brutal' })[l] || l;
const shiftLevel = (l, d) => LEVELS[Math.max(0, Math.min(LEVELS.length - 1, LEVELS.indexOf(l) + d))];
const hazardsOf = (w) => [w.wrap && 'Edges wrap', w.fog && 'Fog', w.grid.some((r) => /[<>^v]/.test(r)) && 'Currents', w.grid.some((r) => r.includes('O')) && 'Gravity wells', w.grid.some((r) => r.includes('#')) && (w.kind === 'space' ? 'Asteroids' : 'Rocks'), w.grid.some((r) => r.includes('_')) && 'Odd shape'].filter(Boolean);

// =====================================================================
// Title
// =====================================================================
function titleScreen() {
  const parade = h('div.parade');
  const picks = [...CAPTAINS].sort(() => rng() - 0.5).slice(0, isPhone() ? 5 : 9);
  for (const c of picks) parade.append(capSprite(c.id, isPhone() ? 2 : 3));
  const done = WORLDS.filter((_, i) => worldCleared(P, i, S.bossFrequency)).length;
  const el = h('div.screen.title',
    {},
    h('div.logo', {}, h('span.l1', { text: 'SALVO' }), h('span.l2', { text: 'VERSE' })),
    h('p.tag', { text: 'Hide your fleet. Hunt theirs. Fifteen worlds of ships, beasts and aliens.' }),
    parade,
    h('nav.menu', {},
      btn(h('span', {}, h('b', { text: 'Campaign' }), h('small', { text: `${done} / ${WORLDS.length} worlds` })), () => campaignScreen(), 'big gold'),
      btn(h('span', {}, h('b', { text: 'Quick match' }), h('small', { text: 'You against the computer' })), () => setupScreen('quick'), 'big'),
      btn(h('span', {}, h('b', { text: 'Gauntlet' }), h('small', { text: P.gauntlet.best ? `Best: ${P.gauntlet.best} bosses` : 'Boss after boss' })), () => gauntletStart(), 'big'),
      btn(h('span', {}, h('b', { text: 'Same device' }), h('small', { text: 'Two players, one screen' })), () => setupScreen('hotseat'), 'big'),
      btn(h('span', {}, h('b', { text: 'Online 1v1' }), h('small', { text: 'Room code, no account' })), () => onlineScreen(), 'big'),
    ),
    h('nav.small', {}, btn('How to play', () => howtoScreen(() => titleScreen())), btn('Fleet editor', () => fleetEditor(() => titleScreen())), btn('Settings', () => settingsScreen(() => titleScreen()))),
    h('p.ver', { text: `v${VERSION}` }),
  );
  let wi = 0, at = 0;
  show('title', el, { world: WORLDS[0], frame: (t) => { tickSprites(t); if (t - at > 7000) { at = t; wi = (wi + 1) % WORLDS.length; cur.world = WORLDS[wi]; } } });
}

// =====================================================================
// Campaign map and world card
// =====================================================================
function campaignScreen() {
  const list = h('div.worlds');
  WORLDS.forEach((w, i) => {
    const open = worldOpen(P, i, S.bossFrequency, allUnlocked());
    const stage = stageOf(P, i, S.bossFrequency);
    const boss = hasBoss(i, S.bossFrequency) ? BOSS_BY_WORLD[w.id] : null;
    const card = h(`button.world${open ? '' : '.locked'}${stage === 'done' ? '.done' : ''}`, { type: 'button', disabled: !open, on: { click: () => worldCard(i) } },
      h('span.num', { text: String(i + 1) }),
      h('span.info', {}, h('b', { text: w.name }), h('small', { text: open ? `${w.factions.map((f) => f.name).join(' vs ')} · ${levelName(w.level)}` : `Locked: clear world ${i} first` })),
      h('span.stages', {}, h(`i.st${P.worlds[w.id]?.duel ? '.ok' : ''}`, { title: 'Duel', text: '⚔' }), boss ? h(`i.st${P.worlds[w.id]?.boss ? '.ok' : ''}`, { title: 'Boss', text: '♛' }) : null),
    );
    card.style.setProperty('--wc', w.pal.accent);
    card.style.setProperty('--wb', w.pal.bg2);
    list.append(card);
  });
  const el = h('div.screen.campaign', {}, header('Campaign', titleScreen),
    h('p.hint', { text: S.bossFrequency === 'off' ? 'Every world: one duel (boss fights are off in Settings)' : `Boss tier ${S.bossStartTier + (S.bossScaling ? P.tier : 0)} · ${{ every: 'every world: a duel, then its boss', every2: 'a duel in every world, a boss in every 2nd', last: 'a duel in every world, one boss at the very end' }[S.bossFrequency]}` }), list);
  show('campaign', el);
  const next = WORLDS.findIndex((_, i) => worldOpen(P, i, S.bossFrequency, allUnlocked()) && stageOf(P, i, S.bossFrequency) !== 'done');
  if (next >= 0) setTimeout(() => list.children[next]?.focus?.(), 30);
}

function worldCard(i) {
  const w = WORLDS[i], stage = stageOf(P, i, S.bossFrequency), boss = hasBoss(i, S.bossFrequency) ? BOSS_BY_WORLD[w.id] : null;
  const caps = captainsOf(w.id);
  const capRow = h('div.caprow');
  for (const c of caps) capRow.append(h('div.capmini', {}, capSprite(c.id, 2), h('small', { text: c.name })));
  if (boss) capRow.append(h('div.capmini.boss', {}, bossSprite(boss.id, 2), h('small', { text: boss.name })));
  const fleets = h('div.fleetrow');
  for (const f of w.factions) fleets.append(h('div.fac', {}, h('b', { text: f.name }), h('div.pics', {}, ...[...new Set(f.fleet)].map((id) => shipPic(id, 11)))));
  const m = modal(h('div.worldcard', {},
    h('h2', { text: w.name }), h('p', { text: w.blurb }),
    h('p.haz', { text: `${w.grid[0].length}×${w.grid.length} · ${hazardsOf(w).join(' · ') || 'Open water'} · ${levelName(w.level)}` }),
    capRow, fleets,
    h('div.row', {},
      btn(stage === 'boss' ? `Fight the boss` : stage === 'done' ? 'Play the duel again' : 'Start the duel', () => { m.close(); campaignPlay(i, stage === 'boss' ? 'boss' : 'duel'); }, 'gold'),
      stage === 'done' && boss ? btn('Fight the boss again', () => { m.close(); campaignPlay(i, 'boss'); }) : null,
      btn('Close', () => m.close(), 'ghost'),
    ),
  ));
}

function captainChoices(worldId, mode) {
  const own = captainsOf(worldId).map((c) => c.id);
  if (mode === 'campaign' && S.worldCaptainsOnly) return own;
  const more = unlockedCaptains(P, S.bossFrequency, allUnlocked()).filter((id) => !own.includes(id));
  return [...own, ...more];
}
function rivalFor(worldId, mine) {
  const mc = captainById(mine), caps = captainsOf(worldId).filter((c) => c.id !== mine);
  const other = caps.filter((c) => mc && c.faction !== mc.faction);
  const pool = other.length ? other : caps.length ? caps : CAPTAINS.filter((c) => c.id !== mine);
  return pool[Math.floor(rng() * pool.length)].id;
}

function campaignPlay(i, kind) {
  const w = WORLDS[i];
  captainScreen({ world: w, mode: 'campaign', title: kind === 'boss' ? 'Who faces the boss?' : 'Pick your captain', onBack: campaignScreen, onPick: (cap) => {
    const fleet = fleetFor(w.id, cap, 0, null);
    const rules = rulesFor('campaign');
    placeScreen({ world: w, fleet, rules, captain: cap, title: 'Place your fleet', onBack: () => campaignPlay(i, kind), onDone: (places) => {
      if (kind === 'duel') {
        const rival = rivalFor(w.id, cap);
        startLocal({ mode: 'campaign', world: w, rules, seats: [{ kind: 'human', captain: cap, fleet, places }, { kind: 'ai', captain: rival, level: shiftLevel(w.level, S.campaignLevel), fleet: fleetFor(w.id, rival, 1, null) }],
          onEnd: (won, stats) => {
            const got = won ? recordWin(P, w.id, 'duel', S.bossFrequency, stats.shots[0], S.bossScaling) : null;
            if (won) save();
            // a world without a boss (Settings › Boss fights) is done after its duel: offer the next world then
            const stage = stageOf(P, i, S.bossFrequency);
            const next = !won ? null : stage === 'boss' ? ['Face the boss', () => campaignPlay(i, 'boss')]
              : stage === 'done' && i + 1 < WORLDS.length ? ['Next world', () => { campaignScreen(); setTimeout(() => worldCard(i + 1), 60); }] : null;
            resultScreen({ won, stats, seats: [cap, rival], got, next, again: () => campaignPlay(i, 'duel'), back: campaignScreen });
          } });
      } else {
        const tier = S.bossStartTier + (S.bossScaling ? P.tier : 0);
        startBoss({ world: w, bossId: BOSS_BY_WORLD[w.id].id, tier, cap, fleet, places, rules, onEnd: (won, stats) => {
          const got = won ? recordWin(P, w.id, 'boss', S.bossFrequency, 0, S.bossScaling) : null;
          if (won) save();
          const nxt = won && i + 1 < WORLDS.length ? ['Next world', () => { campaignScreen(); setTimeout(() => worldCard(i + 1), 60); }] : null;
          resultScreen({ won, stats, seats: [cap, `boss-${BOSS_BY_WORLD[w.id].id}`], got, tier, next: nxt, again: () => campaignPlay(i, 'boss'), back: campaignScreen });
        } });
      }
    } });
  } });
}

// =====================================================================
// Bosses and the Gauntlet
// =====================================================================
function startBoss({ world, bossId, tier, cap, fleet, places, rules, onEnd }) {
  const g = makeGrid(world);
  let setup = bossSetup(bossId, tier, { scaling: S.bossScaling, phases: S.bossPhases });
  setup = fitBossFleet(setup, (f) => !!autoPlace(g, f, makeRng(1), { touch: rules.touch, tries: 60 }));
  const b = bossById(bossId);
  const traits = [
    `Sink the flagship to win: ${shipById(b.flagship).name} (${shipById(b.flagship).size} cells, ${(shipById(b.flagship).armor || []).length} armoured)`,
    `${setup.fleet.length - 1} escorts guard it${setup.armorExtra ? ' (each with an armoured bow)' : ''}`,
    `${powerById(setup.power).name} every ${setup.every} turns (warned ${setup.warn} turn ahead)`,
    setup.regen ? `Heals a cell every ${setup.regen} turns, unless you hit the flagship the turn before` : null,
    setup.spawn ? `Hatches ${shipById(setup.spawn).name} every ${setup.spawnEvery} turns` : null,
    setup.move ? 'Moves a ship in phase 2' : null,
    setup.shotsBonus ? `+${setup.shotsBonus} shot${setup.shotsBonus > 1 ? 's' : ''} a turn` : null,
    `Thinks like: ${levelName(setup.level)}`,
  ].filter(Boolean);
  const m = modal(h('div.bossintro', {},
    h('p.tier', { text: `Boss · tier ${setup.tier}` }),
    bossSprite(bossId, isPhone() ? 4 : 5),
    h('h2', { text: b.name }), h('p.title2', { text: b.title }),
    h('p.taunt', { text: `“${b.taunt}”` }),
    h('div.flag', {}, shipPic(b.flagship, 12)),
    h('ul.traits', {}, ...traits.map((t) => h('li', { text: t }))),
    h('div.row', {}, btn('Fight!', () => { m.close(); go(); }, 'gold'), btn('Not yet', () => { m.close(); onEnd(null); }, 'ghost')),
  ), { sticky: true, cls: 'boss' });
  sfx.warn();
  startBoss.go = () => { m.close(); return go(); };
  const frameWas = cur.frame;
  cur.frame = (t) => { frameWas?.(t); tickSprites(t); };
  function go() {
    const bplaces = autoPlace(g, setup.fleet, makeRng(seedNow()), { touch: rules.touch }) || autoPlace(g, [setup.fleet[0]], makeRng(seedNow()), { touch: true });
    const bfleet = bplaces.length === setup.fleet.length ? setup.fleet : [setup.fleet[0]];
    return startLocal({ mode: 'boss', world, rules: { ...rules, phases: S.bossPhases }, boss: setup,
      seats: [{ kind: 'human', captain: cap, fleet, places }, { kind: 'ai', captain: null, bossId, level: setup.level, fleet: bfleet, places: bplaces }], onEnd });
  }
}

let run = null; // a Gauntlet run: { n, cap }
function gauntletStart() {
  const all = unlockedCaptains(P, S.bossFrequency, allUnlocked());
  captainScreen({ world: null, ids: all, mode: 'gauntlet', title: 'Gauntlet: pick your captain', onBack: titleScreen, onPick: (cap) => { run = { n: 0, cap }; gauntletNext(); } });
}
function gauntletNext() {
  const { boss, tier } = gauntletBoss(run.n, S.bossStartTier);
  const w = worldById(boss.world), fleet = fleetFor(w.id, run.cap, 0, null), rules = rulesFor('gauntlet');
  placeScreen({ world: w, fleet, rules, captain: run.cap, title: `Boss ${run.n + 1}: ${boss.name}`, onBack: () => { run = null; titleScreen(); }, onDone: (places) => {
    startBoss({ world: w, bossId: boss.id, tier, cap: run.cap, fleet, places, rules, onEnd: (won, stats) => {
      if (won === null) { titleScreen(); return; }
      const got = { captains: [], world: null, marker: null };
      if (won) {
        run.n++;
        if (run.n > P.gauntlet.best) P.gauntlet.best = run.n;
        const mk = gauntletReward(run.n);
        if (mk && !P.markers.includes(mk)) { P.markers.push(mk); got.marker = mk; }
        save();
      }
      const n = run.n;
      if (!won) run = null;
      resultScreen({ won, stats, seats: [won ? stats.cap : stats.cap, `boss-${boss.id}`], got, tier, gauntlet: n,
        next: won ? ['Next boss', gauntletNext] : null, again: won ? null : gauntletStart, back: titleScreen });
    } });
  } });
}

// =====================================================================
// Quick match / same device: world and rules
// =====================================================================
function setupScreen(mode) {
  const rules = rulesFor(mode);
  let worldId = P.rules?.[`${mode}World`] && worldById(P.rules[`${mode}World`]) ? P.rules[`${mode}World`] : WORLDS[0].id;
  const grid = h('div.worldpick');
  const preview = h('div.wprev');
  function paintPick() {
    grid.replaceChildren(...WORLDS.map((w) => {
      const b = h(`button.wchip${w.id === worldId ? '.on' : ''}`, { type: 'button', on: { click: () => { worldId = w.id; cur.world = w; paintPick(); } } }, h('b', { text: w.name }), h('small', { text: hazardsOf(w).slice(0, 2).join(' · ') || 'Open water' }));
      b.style.setProperty('--wc', w.pal.accent); b.style.setProperty('--wb', w.pal.bg2);
      return b;
    }));
    const w = worldById(worldId);
    preview.replaceChildren(h('b', { text: w.name }), h('p', { text: w.blurb }), h('p.haz', { text: `${w.grid[0].length}×${w.grid.length} · ${w.factions.map((f) => f.name).join(' vs ')}` }));
  }
  paintPick();
  const rows = h('div.rules');
  function paintRules() {
    rows.replaceChildren(...MODE_RULES.filter((d) => d.modes.includes(mode)).map((d) => settingRow(d, rules[d.key], (v) => { rules[d.key] = v; P.rules = { ...P.rules, [mode]: { ...rules } }; save(); paintRules(); })));
  }
  paintRules();
  const go = () => {
    P.rules = { ...P.rules, [`${mode}World`]: worldId }; save();
    const w = worldById(worldId);
    if (rules.fleet === 'mine' && (!P.fleet.length || !fleetFits(P.fleet, openCount(makeGrid(w))))) { toast(P.fleet.length ? 'Your fleet is too big for this world: trim it in the fleet editor.' : 'Your fleet is empty: build it in the fleet editor first.'); return; }
    if (mode === 'quick') quickFlow(w, rules); else hotseatFlow(w, rules);
  };
  const el = h('div.screen.setup', {}, header(MODE_NAMES[mode], titleScreen),
    h('section', {}, h('h3', { text: 'World' }), grid, preview),
    h('section', {}, h('h3', { text: 'Rules' }), rows),
    h('div.row.sticky', {}, btn('Next: captains', go, 'gold')));
  show(mode, el, { world: worldById(worldId) });
}

function quickFlow(w, rules) {
  captainScreen({ world: w, mode: 'quick', title: 'Pick your captain', onBack: () => setupScreen('quick'), onPick: (cap) => {
    const fleet = fleetFor(w.id, cap, 0, rules.fleet === 'mine' ? P.fleet : null);
    placeScreen({ world: w, fleet, rules, captain: cap, title: 'Place your fleet', onBack: () => quickFlow(w, rules), onDone: (places) => {
      const rival = rivalFor(w.id, cap);
      const play = () => startLocal({ mode: 'quick', world: w, rules, seats: [{ kind: 'human', captain: cap, fleet, places }, { kind: 'ai', captain: rival, level: rules.ai, fleet: fleetFor(w.id, rival, 1, rules.fleet === 'mine' ? P.fleet : null) }],
        onEnd: (won, stats) => resultScreen({ won, stats, seats: [cap, rival], again: () => quickFlow(w, rules), back: () => setupScreen('quick') }) });
      play();
    } });
  } });
}

function hotseatFlow(w, rules) {
  const seats = [];
  const pick = (s) => captainScreen({ world: w, mode: 'hotseat', title: `Player ${s + 1}: pick a captain`, onBack: () => setupScreen('hotseat'), onPick: (cap) => {
    const fleet = fleetFor(w.id, cap, s, rules.fleet === 'mine' ? P.fleet : null);
    placeScreen({ world: w, fleet, rules, captain: cap, title: `Player ${s + 1}: place your fleet`, onBack: () => pick(s), onDone: (places) => {
      seats[s] = { kind: 'human', captain: cap, fleet, places };
      if (s === 0) hideScreen('Pass the device to player 2', 'Player 1, look away!', () => pick(1));
      else {
        // the coin is flipped here, so the hide screen can say who fires first
        const first = rules.first === 'random' ? (rng() < 0.5 ? 0 : 1) : rules.first;
        hideScreen(`Pass the device to player ${first + 1}`, `Player ${first + 1} fires first. Player ${2 - first}, look away!`, () => startLocal({ mode: 'hotseat', world: w, rules: { ...rules, first }, seats,
          onEnd: (won, stats) => resultScreen({ won, stats, seats: [seats[0].captain, seats[1].captain], hotseat: true, again: () => hotseatFlow(w, rules), back: () => setupScreen('hotseat') }) }));
      }
    } });
  } });
  pick(0);
}

/** Covers everything until the next player taps (same-device games). */
function hideScreen(title, sub, then) {
  if (!S.hideScreen) { then(); return; }
  const el = h('div.screen.hide', {}, h('div.hidebox', {}, h('h2', { text: title }), h('p', { text: sub }), btn('I am ready', then, 'gold big')));
  show('hide', el);
}

// =====================================================================
// Captain select
// =====================================================================
function captainScreen({ world, ids = null, mode, title, onBack, onPick }) {
  const list = ids || captainChoices(world.id, mode);
  let sel = list[0];
  const grid = h('div.capgrid');
  const detail = h('div.capdetail');
  function paint() {
    grid.replaceChildren(...list.map((id) => {
      const c = captainById(id);
      // mouse / touch: first tap shows the captain, second tap picks; keyboard / controller: focus shows, Enter picks
      const b = h(`button.capcard${id === sel ? '.on' : ''}`, { type: 'button', on: {
        pointerdown: () => { b._was = sel === id; },
        click: (e) => { if (e.detail === 0 || b._was) { sfx.click(); onPick(id); } else { sel = id; sfx.move(); paint(); grid.querySelector('.capcard.on')?.focus(); } b._was = false; },
        focus: () => { if (sel !== id) { sel = id; paintDetail(); grid.querySelectorAll('.capcard').forEach((x) => x.classList.toggle('on', x === b)); } } } },
        capSprite(id, 2), h('b', { text: c.name }), h('small', { text: powerById(c.power).name }));
      if (world && c.world !== world.id) b.classList.add('guest');
      return b;
    }));
    paintDetail();
  }
  function paintDetail() {
    const c = captainById(sel), p = powerById(c.power), w = worldById(c.world);
    detail.replaceChildren(
      h('div.big', {}, capSprite(sel, isPhone() ? 3 : 5)),
      h('div.txt', {}, h('h3', { text: c.name }), h('p.title2', { text: `${c.title} · ${w.factions.find((f) => f.id === c.faction)?.name || ''} of ${w.name}` }), h('p.quote', { text: `“${c.line}”` }),
        h('div.pwbox', {}, h('b', { text: p.name }), h('p', { text: p.desc }), h('small', { text: `Needs ${p.cost} charge · rests ${p.cool} turn${p.cool === 1 ? '' : 's'} after use` })),
        world && c.world !== world.id ? h('p.note', { text: `A guest here: sails with ${world.factions[0].name}'s fleet.` }) : null,
        btn('Choose', () => { sfx.click(); onPick(sel); }, 'gold')),
    );
  }
  paint();
  const el = h('div.screen.captains', {}, header(title, onBack), h('div.capwrap', {}, grid, detail));
  show('captains', el, { world: world || cur.world, frame: tickSprites });
}

// =====================================================================
// Fleet placement
// =====================================================================
function placeScreen({ world, fleet, rules, captain, title, onBack, onDone }) {
  const g = makeGrid(world);
  const places = fleet.map(() => null);
  let sel = 0, r = 0, f = 0, cursor = [Math.floor(g.w / 2), Math.floor(g.h / 2)], hover = null;
  const tray = h('div.tray');
  // the grid itself takes the focus first, so arrows move the cursor and Enter places (not a tray button)
  const cv = h('canvas.grid', { tabindex: '0', 'data-first': '', 'aria-label': 'Your waters: arrows move, Enter places, R turns, F flips' });
  const wrap = h('div.cv', {}, cv);
  const board = createBoard(cv, { onCell: (x, y) => tapCell(x, y), onHover: (c) => { hover = c; if (c) cursor = c; } });
  const status = h('p.status');
  const cellsOf = (i, p) => placeCells(g, fleet[i], p);
  function anchorFor(i, x, y) {
    // the shape's middle cell lands on the cell you point at
    const shape = transform(shipById(fleet[i]).cells, r, f);
    const mx = Math.round(shape.reduce((a, c) => a + c[0], 0) / shape.length - 0.01), my = Math.round(shape.reduce((a, c) => a + c[1], 0) / shape.length - 0.01);
    return { x: x - mx, y: y - my, r, f };
  }
  function fitsAt(i, p) {
    const c = cellsOf(i, p);
    if (!c) return false;
    const test = places.map((q, j) => (j === i ? p : q));
    const idxs = test.map((q, j) => (q ? j : -1)).filter((j) => j >= 0);
    return checkFleet(g, idxs.map((j) => fleet[j]), idxs.map((j) => test[j]), rules.touch).ok;
  }
  function tapCell(x, y) {
    unlock();
    const hit = places.findIndex((p, i) => p && cellsOf(i, p)?.some(([a, b]) => a === x && b === y));
    if (hit >= 0 && (sel === null || places[sel] || hit !== sel)) { // pick a placed ship back up
      places[hit] = null; sel = hit; r = 0; f = 0; sfx.move(); paintTray(); return;
    }
    if (sel === null) return;
    const p = anchorFor(sel, x, y);
    if (!fitsAt(sel, p)) { sfx.bad(); toast(rules.touch ? 'It doesn\'t fit there.' : 'It doesn\'t fit there (ships need a gap).'); return; }
    places[sel] = p; sfx.place(); vibrate(8);
    sel = places.findIndex((q) => !q); if (sel < 0) sel = null;
    r = 0; f = 0; paintTray();
  }
  function auto() {
    const fixed = places.map((p) => p);
    const out = autoPlace(g, fleet, makeRng(seedNow()), { touch: rules.touch, fixed: sel === null && places.every(Boolean) ? [] : fixed }) || autoPlace(g, fleet, makeRng(seedNow()), { touch: rules.touch });
    if (!out) { toast('Could not fit the fleet: try Clear first.'); return; }
    out.forEach((p, i) => { places[i] = p; });
    sel = null; sfx.place(); paintTray();
  }
  function clear() { places.fill(null); sel = 0; paintTray(); }
  function paintTray() {
    tray.replaceChildren(...fleet.map((id, i) => {
      const s = shipById(id);
      const b = h(`button.tship${i === sel ? '.on' : ''}${places[i] ? '.placed' : ''}`, { type: 'button', on: { click: () => { if (places[i]) places[i] = null; sel = i; r = 0; f = 0; sfx.move(); paintTray(); } } },
        shipPic(id, isPhone() ? 11 : 14), h('small', { text: `${s.name} · ${s.size}` }));
      return b;
    }));
    const left = places.filter((p) => !p).length;
    status.textContent = left ? `${left} to place · tap the grid${sel !== null ? ` for ${shipById(fleet[sel]).name}` : ''}` : 'All placed. Tap a ship to move it.';
    readyBtn.disabled = left > 0;
  }
  const rotBtn = btn(h('span', {}, 'Rotate', h('span.key', { text: ' (R)' })), () => { r = (r + 1) % 4; sfx.move(); }, '');
  const flipBtn = btn(h('span', {}, 'Flip', h('span.key', { text: ' (F)' })), () => { f = 1 - f; sfx.move(); }, '');
  const readyBtn = btn('Ready!', () => { if (places.every(Boolean)) { sfx.click(); onDone(places.map((p) => ({ ...p }))); } }, 'gold');
  const cap = captainById(captain);
  const el = h('div.screen.place', {}, header(title, onBack),
    h('div.placewrap', {},
      h('div.gridbox', {}, wrap, status),
      h('div.side', {},
        cap ? h('div.who', {}, capSprite(captain, 2), h('div', {}, h('b', { text: cap.name }), h('small', { text: powerById(cap.power).name }))) : null,
        tray,
        h('div.row.tools', {}, rotBtn, flipBtn, btn('Auto', auto), btn('Clear', clear, 'ghost')),
        h('div.row.go', {}, readyBtn))));
  paintTray();
  el.style.setProperty('--ar', String((g.h + 0.9) / (g.w + 0.9)));
  const resize = () => board.fit(world, S.labels);
  show('place', el, { world, frame: (t) => {
    tickSprites(t);
    const ships = [];
    places.forEach((p, i) => { if (p) ships.push({ id: fleet[i], cells: cellsOf(i, p) }); });
    let aimOk = true;
    if (sel !== null && cursor) {
      const p = anchorFor(sel, cursor[0], cursor[1]);
      const c = cellsOf(sel, p);
      aimOk = fitsAt(sel, p);
      if (c) ships.push({ id: fleet[sel], cells: c, ghost: true, ok: aimOk });
    }
    board.draw({ side: 'place', t, placing: { ships }, cursor: hover || cursor, aimOk, markers: S.markers, anim: S.anim, speed: S.animSpeed });
  }, keys: (e) => {
    const k = e.key;
    if (k.startsWith('Arrow') && document.activeElement?.closest?.('.tray, .tools, header')) return false;
    if (k === 'ArrowLeft') { cursor = [Math.max(0, cursor[0] - 1), cursor[1]]; hover = null; return true; }
    if (k === 'ArrowRight') { cursor = [Math.min(g.w - 1, cursor[0] + 1), cursor[1]]; hover = null; return true; }
    if (k === 'ArrowUp') { cursor = [cursor[0], Math.max(0, cursor[1] - 1)]; hover = null; return true; }
    if (k === 'ArrowDown') { cursor = [cursor[0], Math.min(g.h - 1, cursor[1] + 1)]; hover = null; return true; }
    if (k === 'r' || k === 'R') { r = (r + 1) % 4; sfx.move(); return true; }
    if (k === 'f' || k === 'F') { f = 1 - f; sfx.move(); return true; }
    if (k === 'a' || k === 'A') { auto(); return true; }
    if (k === 'Tab' || k === 'n' || k === 'N') { const n = fleet.length; for (let s = 1; s <= n; s++) { const j = ((sel ?? -1) + (e.shiftKey ? -s : s) + n * 2) % n; if (!places[j]) { sel = j; break; } } paintTray(); return true; }
    if (k === 'Enter' || k === ' ') { if (document.activeElement?.tagName === 'BUTTON' && !e.fromPad) return false; if (places.every(Boolean)) readyBtn.click(); else tapCell(cursor[0], cursor[1]); return true; }
    return false;
  } });
  cur.resize = resize;
  requestAnimationFrame(resize);
}

// =====================================================================
// The battle
// =====================================================================
/**
 * A local match (vs the computer, a boss, or two players on one device).
 * seats: [{ kind: 'human' | 'ai', captain, fleet, places?, level?, bossId? }, ...]
 */
function startLocal({ mode, world, rules, seats, boss = null, onEnd }) {
  const g = makeGrid(world);
  const places = seats.map((s) => s.places || autoPlace(g, s.fleet, makeRng(seedNow()), { touch: rules.touch }));
  const match = createMatch({ world: world.id, fleets: seats.map((s) => s.fleet), captains: seats.map((s) => s.captain), places, rules, seed: seedNow(), boss });
  const aiRng = makeRng(seedNow());
  const session = {
    mode, world, rules, seats, boss,
    seat: mode === 'hotseat' ? match.turn : 0, // whose eyes we look through (same device: whoever fires first)
    view: null,
    act(a) {
      const by = match.turn;
      const res = act(match, by, a);
      if (!res.ok) return res;
      battle.play(res.events, by);
      return res;
    },
    refresh() { session.view = viewFor(match, session.seat); },
    names: seats.map((s) => (s.bossId ? bossById(s.bossId).name : captainById(s.captain)?.name || 'Captain')),
    afterPlay() {
      if (match.over) return;
      const next = seats[match.turn];
      if (next.kind === 'ai') battle.aiTurn(() => { const v = viewFor(match, match.turn); const a = aiNext(v, next.level, aiRng); if (a) session.act(a); });
      else if (mode === 'hotseat' && match.turn !== session.seat) {
        battle.lock(true);
        setTimeout(() => {
          const s = match.turn;
          hideOverlay(`Player ${s + 1}'s turn`, `Pass the device to player ${s + 1}.`, () => { session.seat = s; session.refresh(); battle.lock(false); battle.redraw(); battle.onTurnStart(); });
        }, 900 / S.animSpeed);
      }
    },
    over: () => match.over,
    winnerIsMe: () => match.winner === 0,
    final: () => match,
    // giving up: on one device, whoever is looking gives up and the other player wins
    quit: () => { onEnd(false, { ...battle.stats(), winner: mode === 'hotseat' ? 1 - session.seat : 1, cap: seats[0].captain }, true); },
    finish: () => onEnd(match.winner === 0 || (mode === 'hotseat' ? match.winner : false), { ...battle.stats(), winner: match.winner, cap: seats[0].captain }),
  };
  session.refresh();
  const battle = battleScreen(session);
  battle.onTurnStart();
  if (seats[match.turn].kind === 'ai') session.afterPlay();
  return session;
}

function hideOverlay(title, sub, then) {
  if (!S.hideScreen) { then(); return; }
  const m = modal(h('div.hidebox', {}, h('h2', { text: title }), h('p', { text: sub }), btn('Show my waters', () => { m.close(); then(); }, 'gold big')), { sticky: true, cls: 'hide' });
}

const LOGMAX = 60;
function battleScreen(session) {
  const world = session.world, g = makeGrid(world);
  let tab = 'foe', cursor = [Math.floor(g.w / 2), Math.floor(g.h / 2)], hover = null, armed = null, powerMode = false, rot = 0, locked = false, aiTimer = null;
  const log = [];
  const stats = { shots: [0, 0], hits: [0, 0], powers: [0, 0] };
  const v = () => session.view;
  const myTurn = () => !locked && v().mine && !session.over();

  // ----- top bar -----
  const meChip = h('div.chip.me'), foeChip = h('div.chip.foe');
  const turnBox = h('div.turnbox');
  const pauseBtn = btn('❚❚', () => pause(), 'ghost icon');
  pauseBtn.setAttribute('aria-label', 'Pause');
  // ----- grids -----
  // the enemy grid takes the focus first: arrows aim, Enter fires (the pause button used to get it, so Enter paused)
  const foeCv = h('canvas.grid', { tabindex: '0', 'data-first': '', 'aria-label': 'Enemy waters: arrows aim, Enter fires, P power, Tab switches grid' }), meCv = h('canvas.grid');
  const foeFleet = h('div.fleetlist'), myFleet = h('div.fleetlist');
  const foeWrap = h('section.gw.foe', {}, h('h3', { text: 'Enemy waters' }), h('div.cv', {}, foeCv), foeFleet);
  const meWrap = h('section.gw.me', {}, h('h3', { text: 'Your fleet' }), h('div.cv', {}, meCv), myFleet);
  const tabs = h('div.tabs', {}, btn('Enemy waters', () => setTab('foe'), 'tab'), btn('Your fleet', () => setTab('me'), 'tab'));
  const foeBoard = createBoard(foeCv, { onCell: (x, y) => tapFoe(x, y), onHover: (c) => { hover = c; if (c) cursor = c; }, onSwipe: (d) => S.swipe && setTab(d > 0 ? 'me' : 'foe') });
  const meBoard = createBoard(meCv, { onSwipe: (d) => S.swipe && setTab(d > 0 ? 'me' : 'foe') });
  // ----- controls -----
  const powerBtn = h('button.btn.power', { type: 'button', on: { click: () => togglePower() } });
  const rotBtn = btn(h('span', {}, 'Turn', h('span.key', { text: ' (R)' })), () => { rot = 1 - rot; sfx.move(); }, 'ghost');
  const fireBtn = btn('Fire!', () => fireArmed(), 'gold fire');
  const logBox = h('div.log', { 'aria-live': 'polite' });
  const el = h('div.screen.battle', {},
    h('header.bar', {}, meChip, turnBox, foeChip, pauseBtn),
    tabs,
    h('div.grids', {}, foeWrap, meWrap),
    h('div.controls', {}, powerBtn, rotBtn, fireBtn),
    logBox,
  );

  function setTab(t) { if (tab === t) return; tab = t; el.dataset.tab = t; sfx.move(); requestAnimationFrame(fit); }
  el.dataset.tab = tab;
  el.style.setProperty('--ar', String((g.h + 0.9) / (g.w + 0.9)));
  function fit() { foeBoard.fit(world, S.labels); meBoard.fit(world, S.labels); }

  function chip(box, seat, isMe) {
    const vv = v();
    const side = isMe ? vv.me : vv.foe;
    const capId = side.captain;
    const bossId = !isMe && vv.boss ? vv.boss.id : null;
    const pw = powerById(side.power);
    const name = bossId ? bossById(bossId).name : captainById(capId)?.name || '—';
    if (!box._spr || box._spr !== (bossId || capId)) {
      box.replaceChildren(bossId ? bossSprite(bossId, 2) : capId ? capSprite(capId, 2) : h('span'), h('div.ci', {}, h('b.nm'), h('small.pw'), h('div.meter', {}, h('i'))));
      box._spr = bossId || capId;
    }
    box.querySelector('.nm').textContent = name;
    box.querySelector('.pw').textContent = bossId ? (isPhone() ? `Phase ${vv.boss.phase} · T${vv.boss.tier}` : `Phase ${vv.boss.phase} · tier ${vv.boss.tier}`) : pw ? pw.name : 'No power';
    const fill = bossId ? (vv.boss.pending ? 1 : 1 - Math.max(0, vv.boss.next) / Math.max(1, bossSetupEvery())) : pw && vv.rules.powers ? Math.min(1, side.charge / side.need) : 0;
    box.querySelector('.meter i').style.width = `${Math.round(fill * 100)}%`;
    box.classList.toggle('ready', !!(isMe && vv.me.canPower));
    box.classList.toggle('active', vv.turn === (isMe ? vv.seat : 1 - vv.seat) && !vv.over);
  }
  const bossSetupEvery = () => session.boss?.every || 5;

  function paintHud() {
    const vv = v();
    chip(meChip, vv.seat, true); chip(foeChip, 1 - vv.seat, false);
    const mine = vv.mine && !locked;
    turnBox.replaceChildren(
      h('b', { text: vv.over ? (vv.winner === vv.seat ? 'Victory!' : 'Defeat') : mine ? 'Your turn' : session.mode === 'hotseat' ? `Player ${vv.turn + 1}` : 'Their turn' }),
      h('span.shots', {}, ...Array.from({ length: Math.min(8, mine ? vv.shotsLeft : 0) }, () => h('i'))),
    );
    const pw = powerById(vv.me.power);
    powerBtn.replaceChildren(h('b', { text: pw ? pw.name : 'No power' }), h('small', { text: !pw ? '' : !vv.rules.powers ? 'Powers are off' : vv.me.cool ? `Resting ${vv.me.cool}` : vv.me.used ? 'Used this turn' : vv.me.canPower ? (powerMode ? 'Pick a target · Esc to cancel' : 'Ready! (P)') : `${vv.me.charge}/${vv.me.need}` }));
    powerBtn.disabled = !vv.me.canPower || !mine;
    powerBtn.classList.toggle('on', powerMode);
    powerBtn.title = pw ? pw.desc : '';
    rotBtn.hidden = !(powerMode && pw?.rot);
    fireBtn.hidden = !S.confirm || powerMode;
    fireBtn.disabled = !mine || !armed;
    const fl = (box, list) => box.replaceChildren(...list.map((s) => h(`span.fs${s.sunk ? '.sunk' : ''}`, { title: `${s.name}${s.sunk ? ' (sunk)' : ''}` }, shipPic(s.id, isPhone() ? 9 : 10))));
    fl(foeFleet, vv.foe.fleet);
    fl(myFleet, vv.me.ships);
  }

  function pushLog(text, cls = '') {
    log.unshift({ text, cls });
    if (log.length > LOGMAX) log.pop();
    // as many whole lines as the box holds (phones give it the rest of the screen)
    const fits = isPhone() ? Math.max(2, Math.floor((logBox.clientHeight - 14) / 19)) : 4;
    logBox.replaceChildren(...log.slice(0, fits || 4).map((l) => h(`p${l.cls ? `.${l.cls}` : ''}`, { text: l.text })));
  }
  const cellName = (x, y) => `${'ABCDEFGHIJKLMNOP'[x]}${y + 1}`;
  // on one device both players read the same log, so it names them (P1 Ottoline, P2 Hollis) instead of 'You'
  const shared = session.mode === 'hotseat';
  const who = (by) => (shared ? `P${by + 1} ${session.names[by].split(' ')[0]}` : by === session.seat ? 'You' : session.names[by]);

  // ----- doing things -----
  function aimCells(x, y) {
    if (!powerMode) return [[x, y]];
    const pw = powerById(v().me.power);
    const m = { world: world.id };
    if (pw.mech === 'fire' || pw.mech === 'reveal') return patternAt(m, pw.pattern, x, y, rot);
    if (pw.mech === 'torpedo' || pw.mech === 'count') { const out = []; const len = rot ? g.h : g.w; for (let t = 0; t < len; t++) { const cx = rot ? x : t, cy = rot ? t : y; if (isOpen(g, cx, cy)) out.push([cx, cy]); } return out; }
    return [[x, y]];
  }
  function tapFoe(x, y) {
    unlock();
    if (!myTurn()) { if (!v().over) toast('Wait for your turn.'); return; }
    cursor = [x, y]; hover = null;
    if (tab !== 'foe') return;
    if (powerMode) {
      if (S.confirm && (!armed || armed[0] !== x || armed[1] !== y)) { armed = [x, y]; sfx.move(); paintHud(); return; }
      usePower(x, y); return;
    }
    if (!canFireAt(v().me.board[idx(g, x, y)]) || !isOpen(g, x, y)) { sfx.bad(); toast(v().me.board[idx(g, x, y)] === K.FADED ? 'You fired there already (the fog hid it).' : 'Already fired there.'); return; }
    if (S.confirm && (!armed || armed[0] !== x || armed[1] !== y)) { armed = [x, y]; sfx.move(); paintHud(); return; }
    doFire(x, y);
  }
  function fireArmed() { if (armed && myTurn()) { if (powerMode) usePower(armed[0], armed[1]); else doFire(armed[0], armed[1]); } }
  function doFire(x, y) { armed = null; sfx.fire(); send({ t: 'fire', x, y }); }
  function togglePower() {
    if (!myTurn() || !v().me.canPower) return;
    const pw = powerById(v().me.power);
    if (['decoy', 'repair', 'veil', 'mines', 'double', 'random'].includes(pw.mech)) { usePower(0, 0); return; }
    powerMode = !powerMode; armed = null; setTab('foe'); sfx.click(); paintHud();
  }
  function usePower(x, y) { powerMode = false; armed = null; sfx.power(); send({ t: 'power', x, y, r: rot }); }
  function send(a) {
    const res = session.act(a);
    if (res && res.ok === false) { sfx.bad(); toast(res.why === 'tried' ? 'Already fired there.' : res.why); }
    paintHud();
  }

  // ----- events coming back -----
  function play(events, by) {
    session.refresh();
    let delay = 0;
    const step = 110 / S.animSpeed;
    let turnChanged = false;
    for (const e of events) {
      const mineSide = e.by === session.seat;
      const boardFor = mineSide ? foeBoard : meBoard;
      const at = delay;
      if (e.k === 'shot') {
        stats.shots[e.by]++;
        if (['hit', 'sunk', 'dent'].includes(e.res)) stats.hits[e.by]++;
        setTimeout(() => {
          boardFor.effect(e.res === 'sunk' ? 'sunk' : e.res === 'hit' ? 'hit' : e.res === 'dent' ? 'dent' : e.res === 'deflect' ? 'deflect' : e.res === 'pop' ? 'pop' : e.res === 'mine' ? 'mine' : 'miss', e.x, e.y, e.res === 'sunk' ? 1000 : 700);
          if (e.res === 'sunk') for (const [cx, cy] of e.cells || []) boardFor.effect('hit', cx, cy, 900);
          (sfx[e.res === 'pop' ? 'hit' : e.res === 'mine' ? 'hit' : e.res] || sfx.miss)();
          if (e.res === 'hit' || e.res === 'sunk') { vibrate(e.res === 'sunk' ? 60 : 25); if (S.padVibe) pad.rumble?.(); }
        }, at);
        const txt = {
          miss: `${who(e.by)} fired at ${cellName(e.x, e.y)}${e.drift ? ' (it drifted)' : ''}: miss.`,
          hit: `${who(e.by)} hit something at ${cellName(e.x, e.y)}!`,
          dent: `${who(e.by)} dented armour at ${cellName(e.x, e.y)}: hit it again.`,
          sunk: shared ? `${who(e.by)} sank ${who(1 - e.by)}'s ${e.ship}!` : `${who(e.by)} sank ${mineSide ? 'their' : 'your'} ${e.ship}!`,
          deflect: `A shot at ${cellName(e.x, e.y)} bounced off a cloak.`,
          pop: `${who(e.by)} popped a decoy at ${cellName(e.x, e.y)}. It was never real!`,
          mine: `${who(e.by)} hit a mine at ${cellName(e.x, e.y)}! Turn over.`,
        }[e.res];
        pushLog(txt, e.res === 'sunk' ? 'big' : e.res === 'miss' ? 'dim' : '');
        if (e.phase === 2) pushLog(`${session.names[1]} enters phase 2!`, 'warn');
        delay += step;
      } else if (e.k === 'power') {
        stats.powers[e.by]++;
        const pw = powerById(e.id);
        pushLog(`${who(e.by)} used ${pw.name}!`, 'pw');
        setTimeout(() => { sfx.power(); if (Number.isInteger(e.x) && pw.pattern !== 'single') for (const [cx, cy] of patternAt({ world: world.id }, pw.pattern, e.x, e.y, e.r || 0)) boardFor.effect('fire', cx, cy, 400); }, at);
        delay += step;
      } else if (e.k === 'reveal') {
        setTimeout(() => { for (const [cx, cy] of e.cells) boardFor.effect('reveal', cx, cy, 900); }, at);
        if (mineSide) pushLog(`Scan: ${e.cells.filter((c) => c[2]).length} ship cell(s) seen.`);
      } else if (e.k === 'count') pushLog(`${who(e.by)} counted ${e.n} unhit ship cell(s) in ${e.axis === 'row' ? `row ${e.i + 1}` : `column ${'ABCDEFGHIJKLMNOP'[e.i]}`}.`);
      else if (e.k === 'torpedo') { setTimeout(() => { e.path.forEach(([cx, cy], k) => setTimeout(() => boardFor.effect('fire', cx, cy, 300), k * 30)); }, at); if (e.stop) pushLog('The torpedo hit a rock.', 'dim'); }
      else if (e.k === 'heal' || e.k === 'regen') { const bd = mineSide ? meBoard : foeBoard; setTimeout(() => bd.effect('heal', e.x, e.y, 900), at); pushLog(e.k === 'regen' ? `${session.names[e.by]} regrew a cell of ${e.ship} at ${cellName(e.x, e.y)}!` : `${who(e.by)} patched a hole at ${cellName(e.x, e.y)}.`, 'warn'); }
      else if (e.k === 'decoy') pushLog(mineSide && !shared ? 'Your decoy hull is out there now.' : `${who(e.by)} launched a decoy somewhere.`);
      else if (e.k === 'veil') pushLog(mineSide && !shared ? 'Your biggest ship is hidden for 2 enemy turns.' : `${who(e.by)} hid a ship!`);
      else if (e.k === 'unveil') pushLog(shared ? `${who(e.by)}'s hidden ship is back in sight.` : e.by === session.seat ? 'Your hidden ship is visible again.' : 'Their hidden ship is back in sight.', 'dim');
      else if (e.k === 'mines') pushLog(mineSide && !shared ? `${e.n} mines hidden in your waters.` : `${who(e.by)} hid ${e.n} mines. Careful!`);
      else if (e.k === 'shots') pushLog(`${who(e.by)} get${e.by === session.seat && !shared ? '' : 's'} ${e.n} more shots!`);
      else if (e.k === 'spawn') pushLog(`${session.names[e.by]} hatched a ${e.name}!`, 'warn');
      else if (e.k === 'moved') pushLog(`${session.names[e.by]} moved its ${e.name}!`, 'warn');
      else if (e.k === 'warn') { if (S.bossWarn) setTimeout(() => sfx.warn(), at); pushLog(`Warning: ${powerById(e.id).name} lands in ${e.turns} turn${e.turns > 1 ? 's' : ''}${S.bossWarn ? ' (marked on your grid)' : ''}!`, 'warn'); }
      else if (e.k === 'turn') turnChanged = true;
    }
    paintHud();
    if (session.over()) {
      setTimeout(() => { (session.winnerIsMe() ? sfx.win : sfx.lose)(); session.finish(); }, delay + 1200 / S.animSpeed);
      locked = true;
      return;
    }
    if (turnChanged) setTimeout(() => onTurnStart(), delay);
    setTimeout(() => session.afterPlay(), delay + 60);
    void by;
  }
  function onTurnStart() {
    paintHud();
    if (!isPhone() || !S.autoSwitch) return;
    if (v().mine) setTimeout(() => setTab('foe'), 350 / S.animSpeed);
    else setTab('me');
  }
  function aiTurn(fn) {
    clearTimeout(aiTimer);
    aiTimer = setTimeout(() => { if (!paused && cur.name === 'battle') fn(); else if (cur.name === 'battle') aiTurn(fn); }, Math.max(120, S.aiSpeed + 150));
  }

  // ----- pause -----
  let paused = false;
  function pause() {
    paused = true;
    const m = modal(h('div.pause', {}, h('h2', { text: 'Paused' }),
      btn('Resume', () => m.close(), 'gold'),
      btn('How to play', () => { m.close(); paused = true; howtoModal(() => { paused = false; }); }),
      btn('Settings', () => { m.close(); paused = true; settingsModal(() => { paused = false; fit(); }); }),
      btn('Give up', () => { m.close(); clearTimeout(aiTimer); session.quit(); }, 'ghost'),
    ), { onClose: () => { paused = false; } });
  }

  // ----- keys -----
  function keys(e) {
    const k = e.key;
    if (k === 'Escape') { if (powerMode) { powerMode = false; armed = null; paintHud(); return true; } pause(); return true; }
    if (k === 'Tab') { setTab(tab === 'foe' ? 'me' : 'foe'); return true; }
    if (k.startsWith('Arrow')) {
      if (document.activeElement?.closest?.('.controls, header') && !e.fromPad) return false;
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
      cursor = [(cursor[0] + d[0] + g.w) % g.w, (cursor[1] + d[1] + g.h) % g.h]; hover = null; armed = null; sfx.move(); return true;
    }
    if (k === 'Enter' || k === ' ') { if (document.activeElement?.tagName === 'BUTTON' && !e.fromPad) return false; if (S.confirm && armed && armed[0] === cursor[0] && armed[1] === cursor[1]) fireArmed(); else tapFoe(cursor[0], cursor[1]); return true; }
    if (k === 'p' || k === 'P') { togglePower(); return true; }
    if (k === 'r' || k === 'R') { rot = 1 - rot; sfx.move(); return true; }
    return false;
  }

  function frame(t) {
    tickSprites(t);
    const vv = v();
    const at = hover || cursor;
    const showFoe = !isPhone() || tab === 'foe', showMe = !isPhone() || tab === 'me';
    const mine = myTurn();
    let aim = null, aimOk = true;
    if (mine && at) {
      aim = aimCells(at[0], at[1]);
      if (!powerMode) aimOk = isOpen(g, at[0], at[1]) && canFireAt(vv.me.board[idx(g, at[0], at[1])]);
    }
    const common = { t, markers: S.markers, anim: S.anim, speed: S.animSpeed };
    if (showFoe) foeBoard.draw({ ...common, side: 'foe', view: vv, cursor: mine ? (armed || at) : null, aim: mine ? (armed ? aimCells(armed[0], armed[1]) : aim) : null, aimOk, dim: !mine && !vv.over });
    if (showMe) meBoard.draw({ ...common, side: 'me', view: vv, warn: S.bossWarn && vv.boss?.pending ? vv.boss.pending.cells : null });
  }

  show('battle', el, { world, frame, keys, leave: () => clearTimeout(aiTimer) });
  cur.resize = fit;
  requestAnimationFrame(fit);
  pushLog(`${session.names[0]} against ${session.names[1]} in ${world.name}.`);
  if (session.boss) pushLog(`Sink ${session.names[1]}'s flagship to win. Armoured cells take two hits.`, 'warn');
  paintHud();
  return { play, redraw: paintHud, lock: (on) => { locked = on; paintHud(); }, aiTurn, onTurnStart, stats: () => stats, refreshView: () => { session.refresh(); paintHud(); } };
}

// =====================================================================
// Results
// =====================================================================
function resultScreen({ won, stats, seats, got = null, tier = null, next = null, again = null, back, hotseat = false, gauntlet = null, online = null }) {
  if (won === null) { back(); return; }
  const winner = hotseat ? stats.winner : won ? 0 : 1;
  const title = hotseat ? `Player ${winner + 1} wins!` : won ? 'Victory!' : 'Defeated';
  const spr = (id) => (id && id.startsWith('boss-') ? bossSprite(id.slice(5), 3) : id ? capSprite(id, 3) : h('span'));
  const acc = (s) => (stats.shots[s] ? Math.round((stats.hits[s] / stats.shots[s]) * 100) : 0);
  const rewards = [];
  if (got?.captains?.length) rewards.push(`New captains for every mode: ${got.captains.map((c) => captainById(c).name).join(', ')}`);
  if (got?.world) rewards.push(`New world open: ${worldById(got.world).name}`);
  if (got?.marker) rewards.push(`New hit marker style: ${got.marker} (Settings › Look)`);
  if (tier && won && S.bossScaling && !gauntlet) rewards.push(`Boss tier is now ${S.bossStartTier + P.tier}`);
  if (gauntlet !== null) rewards.push(won ? `Gauntlet: ${gauntlet} boss${gauntlet === 1 ? '' : 'es'} down (best ${P.gauntlet.best})` : `Run over after ${gauntlet} boss${gauntlet === 1 ? '' : 'es'} (best ${P.gauntlet.best})`);
  const el = h('div.screen.result', {},
    h(`h1.${won || hotseat ? 'win' : 'lose'}`, { text: title }),
    h('div.duo', {}, h(`div.side${winner === 0 ? '.won' : ''}`, {}, spr(seats[0])), h('span.vs', { text: 'vs' }), h(`div.side${winner === 1 ? '.won' : ''}`, {}, spr(seats[1]))),
    h('table.stats', {}, h('tr', {}, h('th'), h('th', { text: hotseat ? 'P1' : 'You' }), h('th', { text: hotseat ? 'P2' : 'Them' })),
      h('tr', {}, h('td', { text: 'Shots' }), h('td', { text: stats.shots[0] }), h('td', { text: stats.shots[1] })),
      h('tr', {}, h('td', { text: 'Hits' }), h('td', { text: stats.hits[0] }), h('td', { text: stats.hits[1] })),
      h('tr', {}, h('td', { text: 'Aim' }), h('td', { text: `${acc(0)}%` }), h('td', { text: `${acc(1)}%` })),
      h('tr', {}, h('td', { text: 'Powers' }), h('td', { text: stats.powers[0] }), h('td', { text: stats.powers[1] }))),
    rewards.length ? h('ul.rewards', {}, ...rewards.map((r) => h('li', { text: r }))) : null,
    h('div.row', {}, next ? btn(next[0], next[1], 'gold') : null, again ? btn(online ? 'Rematch' : 'Play again', again, next ? '' : 'gold') : null, btn(online ? 'Leave room' : 'Back', back, 'ghost')),
  );
  show('result', el, { frame: tickSprites });
}

// =====================================================================
// Settings, how to play, fleet editor
// =====================================================================
function settingRow(d, value, set) {
  const b = h('button.val', { type: 'button', on: { click: (e) => { set(nextChoice(d, value, e.shiftKey ? -1 : 1)); sfx.click(); }, keydown: (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { set(nextChoice(d, value, e.key === 'ArrowLeft' ? -1 : 1)); e.stopPropagation(); e.preventDefault(); setTimeout(() => document.querySelector(`[data-key="${d.key}"] .val`)?.focus(), 0); } } } }, choiceLabel(d, value));
  if (d.type === 'toggle') b.classList.toggle('on', !!value);
  return h('div.setrow', { 'data-key': d.key }, h('div.lab', {}, h('b', { text: d.label }), h('small', { text: d.desc })), b);
}
function settingsBody(onChange) {
  const body = h('div.settings');
  let tabSel = 'game';
  function paint() {
    const tabsRow = h('div.stabs', {}, btn('Game', () => { tabSel = 'game'; paint(); }, tabSel === 'game' ? 'on' : ''), ...MODES.map((m) => btn(MODE_NAMES[m], () => { tabSel = m; paint(); }, tabSel === m ? 'on' : '')));
    const rows = [];
    if (tabSel === 'game') {
      let group = '';
      for (const d of SETTINGS) {
        if (d.group !== group) { group = d.group; rows.push(h('h4', { text: group })); }
        const dd = d.key === 'markers' ? { ...d, choices: d.choices.filter(([c]) => P.markers.includes(c) || c === S.markers) } : d;
        rows.push(settingRow(dd, S[d.key], (v) => { S[d.key] = v; save(); applySettings(); onChange?.(); paint(); }));
      }
      rows.push(h('h4', { text: 'Saved data' }), h('div.setrow', {}, h('div.lab', {}, h('b', { text: 'Wipe progress' }), h('small', { text: 'Forget campaign progress, unlocks, the Gauntlet best, your fleet and all settings on this device.' })),
        btn('Wipe…', () => { const m = modal(h('div.pause', {}, h('h2', { text: 'Wipe everything?' }), h('p', { text: 'This can\'t be undone.' }), btn('Yes, wipe it', () => { wipeProgress(); P = newProgress(); S = cleanSettings({}); applySettings(); m.close(); toast('Wiped.'); paint(); }, 'gold'), btn('No', () => m.close(), 'ghost'))); }, 'ghost')));
    } else {
      const r = rulesFor(tabSel);
      rows.push(h('p.hint', { text: `Rules for ${MODE_NAMES[tabSel]}${tabSel === 'online' ? ' (the host\'s rules are the ones used)' : ''}.` }));
      for (const d of MODE_RULES.filter((x) => x.modes.includes(tabSel))) rows.push(settingRow(d, r[d.key], (v) => { r[d.key] = v; P.rules = { ...P.rules, [tabSel]: { ...r } }; save(); paint(); }));
    }
    body.replaceChildren(tabsRow, ...rows);
  }
  paint();
  return body;
}
function settingsScreen(back) {
  show('settings', h('div.screen.settingsS', {}, header('Settings', back), settingsBody()));
}
function settingsModal(onClose) { const m = modal(h('div.setmodal', {}, h('h2', { text: 'Settings' }), settingsBody(), btn('Done', () => m.close(), 'gold')), { onClose }); }

function howtoBody() {
  const sec = (t, ...p) => h('section', {}, h('h3', { text: t }), ...p.map((x) => (typeof x === 'string' ? h('p', { text: x }) : x)));
  return h('div.howto', {},
    sec('The idea', 'Both sides hide a fleet on a grid. Take turns firing at the other side\'s hidden grid. Sink every ship to win. You never see their ships until you hit them.'),
    sec('Placing', 'Pick a ship in the tray, then tap the grid. Rotate (R) and Flip (F) turn it. Tap a placed ship to pick it up. Auto places the rest for you. Ships can be any shape: lines, L, T, plus, rings, and big odd beasts.'),
    sec('Firing', 'Tap a cell in the enemy\'s waters. With "Confirm shots" on, the first tap aims and the second (or Fire!) shoots. Markers: dot = miss, X = hit, dark X = sunk, ring = a scan saw a ship, bounce = a cloak, plus = a mended cell.'),
    sec('Captain powers', 'Every captain has one power. It charges as you fire, land hits and take hits. When the bar is full press the power button (P), aim if it needs a target (R turns row/column powers), and use it. After using it, it rests a turn or two before charging again. Defence powers (decoys, mines, cloaks, repairs) work at once.'),
    sec('Worlds', 'Each world has its own grid shape, factions, captains, fleets and powers. Some have rocks (no ships, no shots), holes (not part of the grid), wrapping edges (ships and shots go off one side and come back on the other), fog (your misses fade from your chart), currents (a missed shot drifts one cell on and lands again), and gravity wells (a miss two cells from a well is pulled in one cell).'),
    sec('Bosses', 'Every world ends with a boss. Sink its big flagship to win: it has armoured cells (they take two hits) and escorts round it, and tricks: regrowing cells (not while you keep hitting the flagship), hatching new small ships, moving a ship in phase 2, and a big power that is announced a turn ahead with its target marked red on your grid. Each boss you beat raises the boss tier. The Gauntlet is boss after boss, harder each time.'),
    sec('Controls', 'Mouse / touch: tap cells and buttons. Phone: swipe on the grid or use the tabs to switch grids. Keyboard: arrows move, Enter/Space fire, P power, R turn, Tab switch grid, Esc pause. Controller: d-pad/stick move, A fire, X power, Y turn, LB/RB switch grid, Start pause, B back.'),
  );
}
function howtoScreen(back) { show('howto', h('div.screen.howtoS', {}, header('How to play', back), howtoBody())); }
function howtoModal(onClose) { const m = modal(h('div.setmodal', {}, howtoBody(), btn('Got it', () => m.close(), 'gold')), { onClose }); }

function fleetEditor(back) {
  const fleet = [...P.fleet];
  const total = () => fleet.reduce((a, id) => a + shipById(id).size, 0);
  const sum = h('div.fsum');
  const list = h('div.flist');
  function paint() {
    const fits = WORLDS.filter((w) => fleetFits(fleet, openCount(makeGrid(w))));
    sum.replaceChildren(h('b', { text: `${fleet.length} ship${fleet.length === 1 ? '' : 's'} · ${total()} cells` }),
      h('small', { text: fleet.length ? `Fits ${fits.length} of ${WORLDS.length} worlds${fits.length < WORLDS.length ? ` (too big for: ${WORLDS.filter((w) => !fits.includes(w)).map((w) => w.name).join(', ')})` : ''}` : 'Add ships below. Use it with Rules › Fleet: My fleet.' }),
      h('div.pics', {}, ...fleet.map((id, i) => h('button.fs', { type: 'button', title: `Remove ${shipById(id).name}`, on: { click: () => { fleet.splice(i, 1); P.fleet = [...fleet]; save(); paint(); } } }, shipPic(id, 12)))));
    let wid = '';
    list.replaceChildren(...FLEET_SHIPS.flatMap((s) => {
      const out = [];
      if (s.world !== wid) { wid = s.world; out.push(h('h4', { text: worldById(wid).name })); }
      const n = fleet.filter((x) => x === s.id).length;
      out.push(h('div.fitem', {}, shipPic(s.id, 14), h('div.lab', {}, h('b', { text: s.name }), h('small', { text: `${s.size} cell${s.size > 1 ? 's' : ''} · ${s.blurb}` })),
        btn('−', () => { const i = fleet.lastIndexOf(s.id); if (i >= 0) { fleet.splice(i, 1); P.fleet = [...fleet]; save(); paint(); } }, 'ghost sq'),
        h('span.n', { text: String(n) }),
        btn('+', () => { if (fleet.length >= 12) { toast('12 ships at most.'); return; } fleet.push(s.id); P.fleet = [...fleet]; save(); paint(); }, 'sq')));
      return out;
    }));
  }
  paint();
  show('fleet', h('div.screen.fleetS', {}, header('Fleet editor', back), h('p.hint', { text: `${FLEET_SHIPS.length} ships and creatures to pick from (${SHIPS.length - FLEET_SHIPS.length} boss flagships stay with their bosses).` }), sum, list));
}

// =====================================================================
// Online 1v1
// =====================================================================
let net = null;
function onlineScreen(prefill = '') {
  const server = serverFor();
  const nick = h('input.inp', { type: 'text', maxlength: 16, placeholder: 'Nickname (optional)', value: P.nick || '', autocomplete: 'off' });
  const code = h('input.inp.code', { type: 'text', maxlength: 5, placeholder: 'CODE', value: prefill, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false });
  code.addEventListener('input', () => { code.value = cleanCode(code.value); });
  const keepNick = () => { P.nick = nick.value.slice(0, 16); save(); };
  const el = h('div.screen.online', {}, header('Online 1v1', titleScreen),
    server ? null : h('p.warnbox', { text: 'Online play only works on the game\'s own website. Everything else works offline.' }),
    h('section', {}, h('h3', { text: 'Your name' }), nick),
    h('section', {}, h('h3', { text: 'Start a room' }), h('p', { text: 'You get a 5-letter code to give your friend. You pick the world and rules.' }), btn('Create a room', () => { keepNick(); connect('/new'); }, 'gold')),
    h('section', {}, h('h3', { text: 'Join a room' }), h('div.row', {}, code, btn('Join', () => { keepNick(); if (!isCode(code.value)) { toast('A room code is 5 letters/numbers.'); return; } connect(`/${code.value}`); }))),
    h('p.hint', { text: 'No accounts. The server keeps both fleets hidden and checks every shot, and forgets the room when you leave.' }));
  show('online', el);
  function connect(path) {
    if (!server) { toast('Online play only works on the game\'s own website.'); return; }
    net?.close();
    const room = { meta: null, view: null };
    let session = null, battle = null, placed = false;
    net = { link: null, close() { this.link?.close(); net = null; } };
    const link = createLink({ base: server, on: {
      msg(m) {
        if (m.t === 'room') { room.meta = m; route(); }
        else if (m.t === 'state') {
          room.view = m.view;
          if (!session) startBattle();
          session.view = m.view;
          battle.play(m.events, -1);
        } else if (m.t === 'nope') toast(m.why);
        else if (m.t === 'left') { toast('The other player left.'); }
        else if (m.t === 'gone') toast('The other player dropped: waiting for them…');
        else if (m.t === 'back') toast('They are back.');
      },
      state(s) { toast(s === 'retrying' ? 'Connection lost: trying again…' : 'Connected again.'); },
      fail(why) { toast({ unreachable: navigator.onLine === false ? 'You are offline: online play needs a connection.' : 'Can\'t reach the room server.', tryagain: 'The room server is busy: try again.', lost: 'Lost the connection.', nosuch: 'No room with that code.', full: 'That room is full.', busy: 'That room is already playing.', badcode: 'That code isn\'t right.', replaced: 'This room is open in another tab or window now.', notin: 'You are no longer in that room.', flood: 'Too many messages: the room closed the line.', slow: 'Too many tries: wait a minute, then try again.' }[why] || `Online: ${why}`, 3500); net = null; onlineScreen(); },
    } });
    net.link = link;
    link.open(`${path}?nick=${encodeURIComponent(P.nick || '')}`);
    function route() {
      const r = room.meta;
      if (r.phase === 'lobby' || (r.phase === 'over' && !session)) { session = null; placed = false; lobby(); }
      else if (r.phase === 'setup' && !placed && cur.name !== 'captains' && cur.name !== 'place') setup();
      else if (r.phase === 'setup' && placed) waiting();
      else if (r.phase === 'over' && session && cur.name === 'battle') { /* the battle screen shows the end, then results */ }
      else if (cur.name === 'lobby') lobby();
    }
    function lobby() {
      const r = room.meta, w = worldById(r.world);
      const seatsRow = h('div.seats', {}, ...r.seats.map((s, i) => h(`div.seat${s ? '' : '.empty'}`, {}, h('b', { text: s ? `${s.nick || `Player ${i + 1}`}${i === r.you ? ' (you)' : ''}` : 'Waiting…' }), h('small', { text: s ? (s.here ? (s.ready ? 'Ready' : 'Not ready') : 'Dropped…') : 'Share the code' }))));
      const hostBox = h('div');
      if (r.host) {
        const rules = { ...rulesFor('online'), ...r.rules };
        const send = (world, rl) => link.send({ t: 'set', world, rules: rl, fleet: rulesFor('online').fleet === 'mine' && P.fleet.length ? P.fleet : null });
        hostBox.append(h('h3', { text: 'World' }), h('div.worldpick', {}, ...WORLDS.map((x) => { const b = h(`button.wchip${x.id === r.world ? '.on' : ''}`, { type: 'button', on: { click: () => send(x.id, rules) } }, h('b', { text: x.name })); b.style.setProperty('--wc', x.pal.accent); b.style.setProperty('--wb', x.pal.bg2); return b; })),
          h('h3', { text: 'Rules' }), h('div.rules', {}, ...MODE_RULES.filter((d) => d.modes.includes('online')).map((d) => settingRow(d, d.key === 'fleet' ? rulesFor('online').fleet : rules[d.key], (v) => {
            if (d.key === 'fleet') { P.rules = { ...P.rules, online: { ...rulesFor('online'), fleet: v } }; save(); send(r.world, rules); return; }
            rules[d.key] = v; P.rules = { ...P.rules, online: { ...rulesFor('online'), [d.key]: v } }; save(); send(r.world, rules);
          }))));
      } else hostBox.append(h('p', { text: `World: ${w.name}. Shots a turn: ${r.rules.shots}. Powers: ${r.rules.powers ? 'on' : 'off'}. The host picks.` }));
      const me = r.seats[r.you];
      const el2 = h('div.screen.lobby', {}, header('Room', () => { net?.close(); onlineScreen(); }),
        h('div.codebox', {}, h('small', { text: 'Room code' }), h('b', { text: r.code })),
        r.wins.some(Boolean) ? h('p.hint', { text: `Score: ${r.wins[r.you]} – ${r.wins[1 - r.you]}` }) : null,
        seatsRow, hostBox,
        h('div.row.sticky', {}, btn(me?.ready ? 'Not ready' : 'Ready!', () => link.send({ t: 'ready', on: !me?.ready }), 'gold')));
      show('lobby', el2, { world: w, leave: null });
    }
    function setup() {
      const r = room.meta, w = worldById(r.world), rules = r.rules;
      captainScreen({ world: w, mode: 'online', title: 'Pick your captain', onBack: () => { net?.close(); onlineScreen(); }, onPick: (cap) => {
        const fleet = fleetFor(w.id, cap, r.you, r.fleet);
        placeScreen({ world: w, fleet, rules, captain: cap, title: 'Place your fleet', onBack: setup, onDone: (places) => { placed = true; link.send({ t: 'fleet', captain: cap, places }); waiting(); } });
      } });
    }
    function waiting() { show('waiting', h('div.screen.hide', {}, h('div.hidebox', {}, h('h2', { text: 'Fleet sent' }), h('p', { text: 'Waiting for the other captain to place theirs…' }), btn('Leave', () => { net?.close(); onlineScreen(); }, 'ghost')))); }
    function startBattle() {
      const r = room.meta, w = worldById(r.world);
      session = {
        mode: 'online', world: w, rules: r.rules, seats: [], boss: null, seat: room.view.seat, view: room.view,
        names: [0, 1].map((s) => { const nk = r.seats[s]?.nick; const c = captainById(s === room.view.seat ? room.view.me.captain : room.view.foe.captain); return s === room.view.seat ? (c?.name || 'You') : `${c?.name || 'Rival'}${nk ? ` (${nk})` : ''}`; }),
        act(a) { if (!link.send(a)) return { ok: false, why: 'Not connected right now.' }; return { ok: true }; },
        refresh() { session.view = room.view; },
        afterPlay() {},
        over: () => room.view.over,
        winnerIsMe: () => room.view.winner === room.view.seat,
        quit: () => { net?.close(); onlineScreen(); },
        finish: () => {
          const st = battle.stats(), me = room.view.seat;
          const mine = { shots: [st.shots[me], st.shots[1 - me]], hits: [st.hits[me], st.hits[1 - me]], powers: [st.powers[me], st.powers[1 - me]] };
          const won = room.view.winner === me;
          session = null; placed = false;
          resultScreen({ won, stats: mine, seats: [room.view.me.captain, room.view.foe.captain], online: true, again: () => { link.send({ t: 'ready', on: true }); lobby(); }, back: () => { net?.close(); onlineScreen(); } });
        },
      };
      battle = battleScreen(session);
    }
  }
}

// ---------- start ----------
document.getElementById('boot')?.remove();
const q = new URLSearchParams(location.search);
if (q.get('demo')) import('./demo.js').then((d) => d.runDemo(q.get('demo'), { startLocal, placeScreen, captainScreen, campaignScreen, titleScreen, worldCard, resultScreen, startBoss, settingsScreen, fleetEditor, howtoScreen, onlineScreen, setupScreen, P, S, save })).catch((e) => console.error(e));
else if (/^#room=/.test(location.hash)) onlineScreen(cleanCode(location.hash.slice(6)));
else titleScreen();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
