// Practice: a sandbox. Pick any world and switch each hazard on or off, any captain
// with ANY power, the bot's level and speed, extra ships, a boss; then play with a
// cheat panel (infinite charge, X-ray, shots a turn or free fire, god mode, undo,
// reveal a cell, step the bot one turn at a time, restart). Nothing here counts for
// the campaign, unlocks or the Gauntlet; its own settings are kept apart (P.practice).
// The pure parts (cleanPractice, practiceWorld, applyCheats, extraShips) are tested.

import { WORLDS, worldById, WORLD_BY_ID, LEVELS, sizedId } from './data/worlds.js';
import { CAPTAINS, captainById, captainsOf } from './data/captains.js';
import { POWERS, powerById } from './data/powers.js';
import { BOSSES, bossById } from './data/bosses.js';
import { shipById } from './data/ships.js';
import { K, makeGrid, autoPlace, makeRng, fleetFor, viewFor, idx, isOpen, canFireAt, shapeFleet } from './rules.js';
import { aiNext } from './ai.js';
import { bossSetup, fitBossFleet } from './boss.js';
import { hazardsIn, HAZARDS, MECH_INFO } from './explain.js';
import { worldStrip, versusStage, pickCaptain } from './setup.js';
import { detailsBar } from './kit.js';

const T = (key, label, desc, def) => ({ key, label, desc, type: 'toggle', def });
const CH = (key, label, desc, choices, def) => ({ key, label, desc, type: 'choice', choices, def });
/** Every practice option (kept in P.practice, never in the real settings). */
export const PRACTICE = [
  CH('world', 'World', 'Where to play.', WORLDS.map((w) => [w.id, w.name]), 'brinewake'),
  CH('size', 'Grid size', 'The world\'s own grid, or its layout on a square grid.', [['world', 'World\'s own'], [8, '8×8'], [10, '10×10'], [12, '12×12'], [14, '14×14']], 'world'),
  CH('scene', 'Scenery', 'The picture behind the grids.', [['world', 'The map\'s own'], ...WORLDS.map((w) => [w.id, w.name])], 'world'),
  T('hz_rocks', 'Rocks / asteroids', 'Keep the world\'s rocks.', true),
  T('hz_holes', 'Holes', 'Keep the holes (odd grid shapes).', true),
  T('hz_fog', 'Fog', 'Misses fade from your chart.', true),
  T('hz_currents', 'Currents', 'Misses drift along the arrows.', true),
  T('hz_wells', 'Gravity wells', 'Misses near a well are pulled in.', true),
  T('hz_wrap', 'Wrapping edges', 'Edges join up.', true),
  CH('captain', 'Your captain', 'Any captain.', CAPTAINS.map((c) => [c.id, c.name]), 'ottoline'),
  CH('power', 'Your power', 'Any power from any captain ("Own" keeps the captain\'s).', [['own', 'Own'], ...Object.values(POWERS).filter((p) => !p.boss).map((p) => [p.id, p.name])], 'own'),
  CH('foe', 'Opponent', 'A captain, or a boss.', [['captain', 'Captain'], ...BOSSES.map((b) => [`boss:${b.id}`, `Boss: ${b.name}`])], 'captain'),
  CH('tier', 'Boss tier', 'How strong a boss is.', [[1, '1'], [3, '3'], [5, '5'], [8, '8'], [12, '12'], [20, '20']], 1),
  CH('level', 'Bot level', 'How sharp the computer is.', LEVELS.map((l) => [l, l[0].toUpperCase() + l.slice(1)]), 'normal'),
  CH('botSpeed', 'Bot speed', 'How long the bot thinks.', [[0, 'Instant'], [250, 'Fast'], [700, 'Normal'], [1400, 'Slow']], 700),
  CH('shots', 'Shots a turn', '1 to 10, or fire freely without turns.', [...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => [n, String(n)]), ['free', 'Free fire']], 1),
  CH('mine', 'Your extra ships', 'Extra small ships for you.', [[0, '0'], [1, '1'], [2, '2'], [3, '3']], 0),
  CH('theirs', 'Their extra ships', 'Extra small ships for them.', [[0, '0'], [1, '1'], [2, '2'], [3, '3']], 0),
  T('placeFoe', 'Place their ships', 'Hide the enemy fleet yourself before the battle.', false),
  T('charge', 'Infinite power', 'Your power is always full and never rests.', false),
  T('xray', 'X-ray', 'See every enemy ship (faintly).', false),
  T('god', 'God mode', 'Your ships can\'t be sunk: every hit only dents.', false),
  T('pass', 'Bot passes', 'The bot never fires.', false),
  T('step', 'Step mode', 'The bot waits for the Step button each turn.', false),
  T('slow', 'Slow motion', 'Every blast and splash plays slowly.', false),
];
export const practiceDefaults = () => Object.fromEntries(PRACTICE.map((d) => [d.key, d.def]));
export function cleanPractice(raw) {
  const out = practiceDefaults();
  if (raw && typeof raw === 'object') for (const d of PRACTICE) {
    const v = raw[d.key];
    if (d.type === 'toggle' ? typeof v === 'boolean' : d.choices.some(([c]) => c === v)) out[d.key] = v;
  }
  return out;
}

/** The practice copy of a world, with the chosen hazards taken out (registered as world 'practice'). */
export function practiceWorld(cfg) {
  const base = worldById(cfg.world) || WORLDS[0];
  const src = worldById(sizedId(base.id, cfg.size)) || base;
  const grid = src.grid.map((row) => [...row].map((ch) => {
    if (ch === '#' && !cfg.hz_rocks) return '.';
    if (ch === '_' && !cfg.hz_holes) return '.';
    if ('<>^v'.includes(ch) && !cfg.hz_currents) return '.';
    if (ch === 'O' && !cfg.hz_wells) return '.';
    return ch;
  }).join(''));
  const w = { ...base, id: 'practice', base: base.id, name: `${base.name} (practice)`, grid, fog: base.fog && cfg.hz_fog, wrap: base.wrap && cfg.hz_wrap };
  WORLD_BY_ID.practice = w;
  return w;
}
/** n small extra ships from the world's own fleets. */
export function extraShips(world, n) {
  const pool = [...new Set(world.factions.flatMap((f) => f.fleet))].map(shipById).filter(Boolean).sort((a, b) => a.size - b.size);
  return Array.from({ length: n }, (_, i) => pool[i % Math.min(3, pool.length)].id);
}
/**
 * The cheats that change the match itself, applied before each of your actions and after each of theirs.
 * Only seat 0 (you) is helped. → nothing (changes the match in place).
 */
export function applyCheats(m, cfg) {
  const me = m.players[0];
  if (cfg.power && cfg.power !== 'own' && powerById(cfg.power)) me.power = cfg.power;
  if (cfg.charge) { me.charge = 99; me.cool = 0; me.used = false; }
  if (cfg.god) for (const s of me.ships) if (!s.sunk) s.hp = s.hp.map((v) => (v > 0 ? Math.max(v, 50) : v));
  if (m.turn === 0 && !m.over) {
    if (cfg.shots === 'free') m.shotsLeft = Math.max(m.shotsLeft, 50);
  }
}

// ---------------------------------------------------------------- the screens
/**
 * Practice setup, short and visual: the world as a picture with you (right) against the opponent (left),
 * and the options in four tabs (World, You, Opponent, Cheats), each one screen of switches and steppers.
 */
export function practiceScreen(api) {
  const { P, save, show, header, ctl, h, btn, settingRow, titleScreen, icon, isPhone } = api;
  const cfg = cleanPractice(P.practice);
  let tab = ['world', 'you', 'foe', 'cheats'].includes(P.practiceTab) ? P.practiceTab : 'world';
  const keep = () => { P.practice = { ...cfg }; P.practiceTab = tab; save(); };
  const def = (k) => PRACTICE.find((d) => d.key === k);
  const row = (k) => settingRow(def(k), cfg[k], (v) => { cfg[k] = v; keep(); paintAll(); });
  const rivalOf = () => captainsOf(cfg.world).find((c) => c.id !== cfg.captain) || CAPTAINS.find((c) => c.id !== cfg.captain);
  const bossId = () => (String(cfg.foe).startsWith('boss:') ? cfg.foe.slice(5) : null);
  const holder = h('div.vholder');
  let stage = null;
  function paintStage() {
    const b = bossId(), pw = cfg.power !== 'own' ? cfg.power : null;
    stage = versusStage(api.setupApi, { world: worldById(cfg.world), foe: b ? `boss-${b}` : rivalOf().id, me: cfg.captain, mePower: pw, phone: isPhone(),
      foeRole: b ? `Boss, tier ${cfg.tier}` : `${cfg.level[0].toUpperCase()}${cfg.level.slice(1)} bot`, meRole: pw ? 'You, with any power' : 'You',
      blurb: 'Practice never counts: no campaign progress, no unlocks, no records.',
      onMe: () => pickCaptain(api.setupApi, { ids: CAPTAINS.map((c) => c.id), sel: cfg.captain, title: 'Your captain', onPick: (id) => { cfg.captain = id; keep(); paintAll(); } }),
      onFoe: () => pickFoe(), foeChange: 'Choose' });
    holder.replaceChildren(stage);
    requestAnimationFrame(() => stage?._fit());
  }
  /** The opponent: a captain of this world, or any boss. */
  function pickFoe() {
    const grid = h('div.pkgrid');
    const m = api.modal(h('div.pkbox', {}, h('h2', {}, h('span.plate', { text: 'Opponent' })), h('p.hint', { text: 'A captain of this world, or any boss.' }), grid,
      h('div.row', {}, btn('Close', () => m.close(), 'ghost'))), { cls: 'wide' });
    const card = (id, face, label) => h(`button.pkcard${cfg.foe === id ? '.on' : ''}`, { type: 'button', on: { click: () => { cfg.foe = id; keep(); m.close(); paintAll(); } } }, face, h('small', { text: label }));
    grid.append(card('captain', api.setupApi.head(rivalOf().id, 2), 'Captain'), ...BOSSES.map((b) => card(`boss:${b.id}`, api.setupApi.head(`boss-${b.id}`, 2), b.name.replace(/^(The|Old|Captain|Queen|King) /, ''))));
  }
  /** Any power for you (practice only). */
  function pickPower() {
    const grid = h('div.pgrid2');
    const m = api.modal(h('div.popexp', {}, h('h2', {}, h('span.plate', { text: 'Any power' })), h('p.hint', { text: 'Tap a card to sail with that power (practice only).' }),
      btn('Keep my captain\'s own power', () => { cfg.power = 'own'; keep(); m.close(); paintAll(); }, cfg.power === 'own' ? 'teal' : 'ghost'), grid, btn('Close', () => m.close(), 'ghost')), { cls: 'wide' });
    for (const p of Object.values(POWERS).filter((q) => !q.boss)) {
      const c = api.powerCard(p.id, { compact: true });
      if (cfg.power === p.id) c.classList.add('on');
      c.tabIndex = 0; c.setAttribute('role', 'button');
      const pick = () => { cfg.power = p.id; keep(); m.close(); paintAll(); };
      c.addEventListener('click', pick); c.addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(); });
      grid.append(c);
    }
  }
  const tabsRow = h('div.ptabs', { role: 'tablist' });
  const body = h('div.pbody');
  const TABS = [['world', 'map', 'World'], ['you', 'people', 'You'], ['foe', 'sword', 'Opponent'], ['cheats', 'spark', 'Cheats']];
  function paintTabs() {
    tabsRow.replaceChildren(...TABS.map(([id, ic, label]) => { const b = btn(h('span.lab2', {}, icon(ic), label), () => { tab = id; keep(); paintTabs(); paintBody(); }, tab === id ? 'tab on' : 'tab'); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', tab === id ? 'true' : 'false'); return b; }), startTop);
  }
  function paintBody() {
    const base = worldById(cfg.world), has = new Set(hazardsIn(base));
    const hz = { hz_rocks: has.has('rocks') || has.has('asteroids'), hz_holes: has.has('holes'), hz_fog: has.has('fog'), hz_currents: has.has('currents'), hz_wells: has.has('wells'), hz_wrap: has.has('wrap') };
    const grid = (...rows) => h('div.optgrid', {}, ...rows.filter(Boolean));
    if (tab === 'world') {
      const hzRows = Object.keys(hz).filter((k) => hz[k]).map(row);
      body.replaceChildren(worldStrip({ selected: cfg.world, onPick: (x) => { cfg.world = x.id; keep(); paintAll(); } }),
        grid(row('size'), row('scene')),
        hzRows.length ? h('div.pnote', {}, h('b', { text: `${base.name}: hazards` }), grid(...hzRows)) : h('p.hint', { text: `${base.name} has no hazards to switch off.` }));
    } else if (tab === 'you') {
      // your power as a row like the others (its card is on the stage above); the button opens every power
      const pw = powerById(cfg.power !== 'own' ? cfg.power : captainById(cfg.captain)?.power);
      const powRow = h('div.setrow', { 'data-label': 'Your power', 'data-desc': 'Sail with your captain\'s own power or any other captain\'s (practice only). Its card is on the stage above.' },
        h('div.lab', {}, h('b', { text: 'Your power' })),
        h('button.val.pickval', { type: 'button', 'aria-label': `Your power: ${pw ? pw.name : 'none'}`, on: { click: () => pickPower() } }, icon(pw ? MECH_INFO[pw.mech].icon : 'spark', 'big'),
          h(`span.vt${pw && pw.name.length > 12 ? '.long' : ''}`, { text: pw ? pw.name : 'None' }), h('span.arr', {}, icon('trir'))));
      body.replaceChildren(grid(powRow, row('shots'), row('mine')));
    } else if (tab === 'foe') {
      body.replaceChildren(grid(bossId() ? row('tier') : null, row('level'), row('botSpeed'), row('theirs'), row('placeFoe')));
    } else {
      body.replaceChildren(grid(row('charge'), row('xray'), row('god'), row('pass'), row('step'), row('slow')));
    }
  }
  function paintAll() { paintStage(); paintTabs(); paintBody(); api.sfx?.click?.(); }
  // Start sits beside the tabs on a PC (no scrolling), and at the bottom on a phone
  const start = btn(h('span.lab2', {}, icon('ship'), 'Start practice'), () => go(api, cfg), 'gold go');
  const startTop = btn(h('span.lab2', {}, icon('ship'), 'Start practice'), () => go(api, cfg), 'gold go top');
  startTop.dataset.first = '';
  const el = h('div.screen.setup2.practiceS', {}, header('Practice', titleScreen), holder,
    h('div.ppanel', {}, tabsRow, body, detailsBar(body, 'Point at an option, or move to it, to see what it does.')),
    h('div.setfoot.solo', {}, start),
    ctl([[['Arrows'], 'Choose', 'dpad'], [['Left', 'Right'], 'Change', 'dpad'], [['Esc'], 'Back', 'B']], [['Tap', 'Change']]));
  show('practice', el, { world: worldById(cfg.world), frame: api.tickSprites });
  api.onResize?.(() => stage?._fit());
  paintStage(); paintTabs(); paintBody();
}

/** A practice match kept from before a refresh: rebuilt from its own options, then carried on. */
export function practiceResume(api, saved) { go(api, cleanPractice(saved.resume.cfg), saved); }

function go(api, cfg, restore = null) {
  const { h, btn } = api;
  const w = practiceWorld(cfg), base = worldById(w.base);
  const g = makeGrid(w), rng = makeRng(api.seedNow());
  const rival = captainsOf(base.id).find((c) => c.id !== cfg.captain) || CAPTAINS.find((c) => c.id !== cfg.captain);
  // on a smaller grid the fleets are cut to fit (the biggest ships go first)
  const myFleet = shapeFleet([...fleetFor(base.id, cfg.captain, 0), ...extraShips(base, cfg.mine)], {}, g);
  const bossId = String(cfg.foe).startsWith('boss:') ? cfg.foe.slice(5) : null;
  let setup = null, foeFleet = shapeFleet([...fleetFor(base.id, rival.id, 1), ...extraShips(base, cfg.theirs)], {}, g);
  if (bossId) {
    setup = fitBossFleet(bossSetup(bossId, cfg.tier, { scaling: true, phases: true }), (f) => !!autoPlace(g, f, makeRng(1), { tries: 60 }));
    foeFleet = [...setup.fleet, ...extraShips(base, cfg.theirs)];
  }
  const rules = { shots: typeof cfg.shots === 'number' ? Math.min(3, cfg.shots) : 1, extra: false, powers: true, charge: 'normal', touch: true, hazards: true, first: 0, phases: true, scene: cfg.scene };
  const placeMine = () => api.placeScreen({ world: w, fleet: myFleet, rules, captain: cfg.captain, title: 'Practice: your fleet', onBack: () => practiceScreen(api), onDone: (mine) => {
    if (cfg.placeFoe) api.placeScreen({ world: w, fleet: foeFleet, rules, captain: bossId ? null : rival.id, title: 'Practice: hide THEIR fleet', onBack: placeMine, onDone: (theirs) => start(mine, theirs) });
    else start(mine, autoPlace(g, foeFleet, rng, {}) || autoPlace(g, foeFleet.slice(0, 1), rng, {}));
  } });
  if (restore) start(restore.resume.mine, restore.resume.theirs, restore);
  else placeMine();

  function start(mine, theirs, restore = null) {
    const foeShips = theirs.length === foeFleet.length ? foeFleet : foeFleet.slice(0, theirs.length);
    let session = null, undo = [], stepToken = false, revealNext = false;
    const animWas = api.S.animSpeed;
    if (cfg.slow) api.S.animSpeed = 0.4;
    const snap = () => { undo.push(structuredClone(session.match)); if (undo.length > 30) undo.shift(); };
    const perTurn = () => (cfg.shots === 'free' ? 50 : cfg.shots);
    const extras = {
      // X-ray: the enemy ships, faintly (only in practice, read from the match on this device)
      xray: () => (cfg.xray ? session.match.players[1].ships.filter((s) => !s.sunk).map((s) => ({ id: s.id, cells: s.cells })) : null),
      think: () => cfg.botSpeed, aim: () => Math.min(700, cfg.botSpeed),
      hold: () => cfg.step && !stepToken,
      aiAct: (v, seat, r) => { stepToken = false; if (cfg.pass) return null; return bossId ? aiNext(v, setup.level, r) : aiNext(v, cfg.level, r); },
      aiPass: () => { const m = session.match; m.turn = 0; m.turnNo++; m.shotsLeft = perTurn(); m.players[1].used = false; applyCheats(m, cfg); session.refresh(); battle().onTurnStart(); },
      tapFoe: (x, y) => {
        if (!revealNext) return false;
        revealNext = false;
        const m = session.match, me = m.players[0], i = idx(g, x, y);
        if (!isOpen(g, x, y) || !canFireAt(me.board[i])) { api.toast('Pick a cell you have not fired at.'); return true; }
        const ship = m.players[1].ships.some((s) => !s.sunk && s.cells.some(([a, b]) => a === x && b === y));
        me.board[i] = ship ? K.SEEN_SHIP : K.SEEN_EMPTY;
        session.refresh(); battle().redraw(); api.toast(ship ? 'A ship part is there.' : 'Only water there.');
        return true;
      },
      mount: (el) => el.append(panel()),
      leave: () => { api.S.animSpeed = animWas; },
    };
    const battle = () => session.battleApi;
    session = api.startLocal({ mode: 'practice', world: w, rules, boss: setup, extras, restore, resume: { kind: 'practice', cfg: { ...cfg }, mine, theirs },
      seats: [{ kind: 'human', captain: cfg.captain, fleet: myFleet, places: mine }, { kind: 'ai', captain: bossId ? null : rival.id, bossId, level: bossId ? setup.level : cfg.level, fleet: foeShips, places: theirs }],
      onEnd: (won, stats) => { api.S.animSpeed = animWas; api.resultScreen({ won, stats, seats: [cfg.captain, bossId ? `boss-${bossId}` : rival.id], again: () => start(mine, theirs), back: () => practiceScreen(api) }); } });
    // every action of yours: cheats first, a snapshot for Undo
    const act0 = session.act;
    session.act = (a) => {
      const m = session.match;
      if (m.turn === 0) { applyCheats(m, cfg); snap(); }
      const res = act0(a);
      applyCheats(m, cfg);
      return res;
    };
    const after0 = session.afterPlay;
    session.afterPlay = () => {
      const m = session.match;
      applyCheats(m, cfg);
      if (m.turn === 0 && !m.over && typeof cfg.shots === 'number' && m.shotsLeft > 0 && !m._topped) { m.shotsLeft = Math.max(m.shotsLeft, cfg.shots); m._topped = true; }
      if (m.turn === 1) m._topped = false;
      session.refresh();
      after0();
    };
    applyCheats(session.match, cfg);
    if (typeof cfg.shots === 'number' && !restore) { session.match.shotsLeft = cfg.shots; session.match._topped = true; }
    session.refresh();
    session.battleApi.redraw();

    function panel() {
      const box = h('div.cheat.panel.closed');
      const toggleBtn = btn(h('span.lab2', {}, 'Cheats', api.icon('trid')), () => { box.classList.toggle('closed'); toggleBtn.replaceChildren(h('span.lab2', {}, 'Cheats', api.icon(box.classList.contains('closed') ? 'trid' : 'triu'))); }, 'ghost tiny');
      const rows = h('div.cbody');
      const paintRows = () => {
        rows.replaceChildren(
          h('p.note2', { text: 'Practice only: nothing here counts for progress or unlocks.' }),
          ...PRACTICE.filter((d) => ['power', 'charge', 'xray', 'god', 'shots', 'level', 'botSpeed', 'pass', 'step', 'slow'].includes(d.key))
            .map((d) => api.settingRow(d, cfg[d.key], (v) => { cfg[d.key] = v; api.P.practice = { ...cfg }; api.save(); if (d.key === 'slow') api.S.animSpeed = v ? 0.4 : animWas; applyCheats(session.match, cfg); session.refresh(); session.battleApi?.redraw(); paintRows(); })),
          h('div.cgrid', {},
            btn('Pick a power…', () => powerPicker(), ''),
            btn('Undo last shot', () => { const s = undo.pop(); if (!s) { api.toast('Nothing to undo.'); return; } Object.keys(session.match).forEach((k) => delete session.match[k]); Object.assign(session.match, s); session.refresh(); session.battleApi?.redraw(); api.toast('Undone.'); }, ''),
            btn('Reveal a cell', () => { revealNext = true; api.toast('Tap a cell in Enemy waters.'); }, ''),
            btn('Step the bot', () => { stepToken = true; }, ''),
            bossId ? btn('Boss phase 2', () => { const b = session.match.boss; if (b) { b.phase = 2; session.refresh(); session.battleApi?.redraw(); } }, '') : null,
            btn('Restart', () => start(mine, theirs), 'gold'),
          ));
      };
      paintRows();
      box.append(h('div.chead', {}, h('b', { text: 'Practice' }), toggleBtn), rows, h('div.cbody', {}, detailsBar(rows, 'Point at a cheat to see what it does.')));
      return box;
    }
    function powerPicker() {
      const grid = h('div.pgrid2');
      const m = api.modal(h('div.popexp', {}, h('h2', {}, h('span.plate', { text: 'Any power' })), h('p.hint', { text: 'Tap a card to sail with that power (practice only).' }), grid, btn('Close', () => m.close(), 'ghost')));
      for (const p of Object.values(POWERS).filter((q) => !q.boss)) {
        const c = api.powerCard(p.id, { compact: true });
        if (cfg.power === p.id) c.classList.add('on');
        c.tabIndex = 0;
        c.setAttribute('role', 'button');
        const pick = () => { cfg.power = p.id; api.P.practice = { ...cfg }; api.save(); applyCheats(session.match, cfg); session.refresh(); session.battleApi?.redraw(); m.close(); api.toast(`${p.name} it is.`); };
        c.addEventListener('click', pick);
        c.addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(); });
        grid.append(c);
      }
    }
    void viewFor; void captainById; void bossById; void HAZARDS;
  }
}
