// Salvoverse: the screens and how they connect. The rules are in rules.js, the
// computer captains in ai.js, the art in sprites.js, one grid on screen in board.js.

import { WORLDS, worldById, sizedId, LEVELS } from './data/worlds.js';
import { CAPTAINS, captainById, captainsOf } from './data/captains.js';
import { SHIPS, FLEET_SHIPS, shipById } from './data/ships.js';
import { powerById } from './data/powers.js';
import { BOSSES, BOSS_BY_WORLD, bossById } from './data/bosses.js';
import { K, makeGrid, makeRng, autoPlace, checkFleet, placeCells, createMatch, act, viewFor, finalBoards, patternAt, canFireAt, idx, isOpen, fleetFor, openCount, transform, shapeFleet } from './rules.js';
import { aiNext, aiPlace, recordShots, chooseShot } from './ai.js';
import { createAimThrottle, createRemoteAim } from './aim.js';
/** Where you shoot, game after game (this session only): the hard and brutal bots learn to hide elsewhere. */
const aiHistory = {};
import { bossSetup, fitBossFleet, gauntletBoss, gauntletReward } from './boss.js';
import { SETTINGS, SET_LAYOUT, MODE_RULES, MODES, MODE_NAMES, cleanSettings, cleanModeRules, nextChoice, choiceLabel } from './settings.js';
import { loadProgress, saveProgress, wipeProgress, saveMatch, loadMatch, clearMatch, newProgress, worldOpen, stageOf, hasBoss, unlockedCaptains, recordWin, fleetFits, worldCleared, firstTime } from './progress.js';
import { paintCaptain, headCanvas } from './sprites.js';
import { shipIcon } from './shipart.js';
import { createBoard } from './board.js';
import { sfx, setSound, unlock } from './audio.js';
import { h, btn, toast, modal, topModal, closeTop, moveFocus, focusFirst, createPad } from './ui.js';
import { createLink, serverFor, cleanCode, isCode, inviteLink, parseInvite, keepSeat, keptSeat, forgetSeat } from './net.js';
import { VERSION } from './version.js';
import { installSkins, detailsBar, icon, textCanvas, pixelLetter, powerCard, meterEl, controlsBar, speak, talkingNow, stopTalking, talkKey, tickKit, iconCanvas } from './kit.js';
import { createScene, titleShip, paintMap, MAP, paintThumb } from './scenes.js';
import { rulesPanel } from './rulespanel.js';
import { worldStrip, versusStage, pickCaptain, worldTile } from './setup.js';
import { galleryScreen } from './gallery.js';
import { fleetPanel } from './fleetview.js';
import { MECH_INFO, needsTarget, powerSentence, chargeInfo, powerResult, HAZARDS, hazardsIn, MARKER_LEGEND, TEXT_CPS, shotTimes, turnBanner, LESSONS, BOSS_LESSON, TUTORIAL_MATCH, createCoach, CHARGE_RULE } from './explain.js';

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
  document.documentElement.classList.toggle('still', S.anim === 'off' || S.motion === 'still');
  document.documentElement.classList.toggle('scan', S.pixelFilter === 'scanlines');
  document.documentElement.classList.toggle('noctl', !S.controlHints);
}
installSkins();
applySettings();
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const motion = () => (reduced() ? 'still' : S.motion);
/** A captain's portrait canvas for the text box. */
const face = (id) => { const c = id?.startsWith?.('boss-') ? bossSprite(id.slice(5), 2) : capSprite(id, 2); return c; };
const cps = () => TEXT_CPS[S.textSpeed] ?? 45;
/** A captain says something in the RPG text box (a promise). */
function say(capId, lines, name = null) {
  const c = capId?.startsWith?.('boss-') ? bossById(capId.slice(5)) : captainById(capId);
  return speak({ portrait: capId ? face(capId) : null, name: name || c?.name || '', lines, cps: cps() });
}
const allUnlocked = () => !!S.unlockAll;
const rng = makeRng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
const seedNow = () => (Math.floor(rng() * 0x7fffffff) || 1);

// ---------- screen plumbing ----------
const app = document.getElementById('app');
let cur = { name: '', keys: null, frame: null, leave: null, world: WORLDS[0] };
function show(name, el, { keys = null, frame = null, leave = null, world = null, calm = false, sceneExtra = null } = {}) {
  cur.leave?.();
  while (topModal()) topModal().close();
  if (talkingNow()) stopTalking();
  app.replaceChildren(el);
  cur = { name, keys, frame, leave, world: world || cur.world, calm, sceneExtra };
  document.body.dataset.screen = name;
  app.scrollTop = 0;
  app.classList.remove('scrolled');
  setTimeout(() => focusFirst(el), 0);
}
// once the page scrolls, the top bar gets its solid strip (so nothing slides under it unseen)
app.addEventListener('scroll', () => app.classList.toggle('scrolled', app.scrollTop > 2), { passive: true });
const vibrate = (ms) => { if (S.haptics) try { navigator.vibrate?.(ms); } catch { /* not here */ } };
const isPhone = () => innerWidth < 760;

// the layered pixel scene behind everything: lively on the title and the map, calm in battles
const bg = document.getElementById('bg');
const scene = createScene(bg);
const scan = h('div#scan', { 'aria-hidden': 'true' });
document.body.append(scan);
let bgLast = -1e9, bgWorld = null;
addEventListener('resize', () => { scene.resize(); bgWorld = null; cur.resize?.(); });

const pad = createPad((key, o) => handleKey({ key, shiftKey: !!o.shift, preventDefault() {}, fromPad: true }));
let padWas = false;
function loop(t) {
  const gp = pad.poll(t);
  if (!!gp !== padWas) { padWas = !!gp; document.querySelectorAll('.ctlbar').forEach((b) => b._repaint?.()); }
  const mo = motion(), calm = !!cur.calm;
  // still: paint once per world; calm battles: twice a second is plenty (it barely moves);
  // gentle: 12 a second (its slowest layers move less than a pixel between); lively: 30 a second
  const every = mo === 'still' ? 1e9 : calm ? 500 : mo === 'lively' ? 33 : 83;
  if (t - bgLast > every || bgWorld !== cur.world) {
    bgLast = t; bgWorld = cur.world;
    scene.draw(mo === 'still' ? 0 : t, cur.world || WORLDS[0], { motion: mo, calm, extra: cur.sceneExtra || null });
  }
  tickKit(t, S.anim === 'off');
  try { cur.frame?.(t); } catch (e) { console.error(e); }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
/** The controls bar at the bottom of a screen: [[keys], label, padButton]. */
const ctl = (items, touch = []) => controlsBar(items, { touch });

function handleKey(e) {
  unlock();
  // a captain is talking: real keys are handled by the text box itself, controller buttons here
  if (e.fromPad && talkingNow()) { talkKey(e.key); return; }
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
function sprite(id, look, size = 3, { boss = false, pose = '', flip = false, shadow = false } = {}) {
  const c = h('canvas.sprite', { width: 24 * size, height: 39 * size, 'aria-hidden': 'true' });
  c._spr = { id, look, boss, pose, flip, shadow, until: 0 };
  liveSprites.add(c);
  paintCaptain(c, id, look, 0, { boss, still: true, pose, flip, shadow });
  return c;
}
/** Sets a captain's pose for a while (cheer on a hit, flinch when hit, angry when a ship sinks). */
function react(c, pose, ms = 1200) { if (!c?._spr) return; c._spr.pose = pose; c._spr.until = ms ? performance.now() + ms : 0; }
function tickSprites(t) {
  const still = S.anim === 'off';
  for (const c of liveSprites) {
    if (!c.isConnected) { liveSprites.delete(c); continue; }
    const s = c._spr;
    if (s.until && performance.now() > s.until) { s.pose = s.rest || ''; s.until = 0; }
    paintCaptain(c, s.id, s.look, still ? 0 : t, { boss: s.boss, still, pose: s.pose, flip: s.flip, shadow: s.shadow });
  }
}
const capSprite = (id, size, o = {}) => { const c = captainById(id); return sprite(id, c.look, size, o); };
/** A still head-and-shoulders portrait (captain id, or 'boss-<id>'), for ribbons, chips and lists. */
function head(id, scale = 2, o = {}) {
  const c = h('canvas.head', { 'aria-hidden': 'true' });
  if (typeof id === 'string' && id.startsWith('boss-')) { const b = bossById(id.slice(5)); if (b) headCanvas(c, id, b.look, { boss: true, scale, ...o }); }
  else { const cap = captainById(id); if (cap) headCanvas(c, id, cap.look, { scale, ...o }); }
  return c;
}
const bossSprite = (id, size, o = {}) => { const b = bossById(id); return sprite(`boss-${id}`, b.look, size, { boss: true, ...o }); };
function shipPic(id, cell = 8, water = false) { const c = h('canvas.shippic', { 'aria-hidden': 'true' }); shipIcon(c, shipById(id), cell, { water }); return c; }
const backBtn = (onClick, label = 'Back') => { const b = btn(h('span.lab2', {}, icon('back'), label), onClick, 'ghost'); b.dataset.back = '1'; return b; };
const header = (title, onBack) => h('header.top', {}, backBtn(onBack), h('h2', {}, h('span.plate', { text: title })), h('span.spacer'));
const backKeys = [['Esc'], 'Back', 'B'];
const powerText = (pid) => { const p = powerById(pid); return p ? `${p.name}: ${p.desc}` : 'No power.'; };
const levelName = (l) => ({ easy: 'Easy', normal: 'Normal', hard: 'Hard', brutal: 'Brutal' })[l] || l;
const shiftLevel = (l, d) => LEVELS[Math.max(0, Math.min(LEVELS.length - 1, LEVELS.indexOf(l) + d))];
const hazardsOf = (w) => [w.wrap && 'Edges wrap', w.fog && 'Fog', w.grid.some((r) => /[<>^v]/.test(r)) && 'Currents', w.grid.some((r) => r.includes('O')) && 'Gravity wells', w.grid.some((r) => r.includes('#')) && (w.kind === 'space' ? 'Asteroids' : 'Rocks'), w.grid.some((r) => r.includes('_')) && 'Odd shape'].filter(Boolean);

// =====================================================================
// Title
// =====================================================================
/** The game's name on a wooden sign, in the bitmap font. */
function logoSign() {
  // the name on a navy plate with a thin gold edge and cut pixel corners; whole-pixel sizes picked
  // from the window, so the title always fits without scrolling
  const s = isPhone() ? (innerHeight < 700 ? 3 : 4) : innerHeight < 760 ? 4 : innerHeight < 900 ? 5 : innerHeight < 1040 ? 6 : 7;
  const word = 'SALVOVERSE', tw = (word.length * 7 - 1) * s, W = tw + 14 * s, H = 7 * s + 10 * s;
  const c = h('canvas.ptext', { width: W + s, height: H + s, 'aria-label': 'Salvoverse', role: 'img' });
  const x = c.getContext('2d');
  const R = (a, b, w, hh, col) => { x.fillStyle = col; x.fillRect(a, b, w, hh); };
  R(s, s, W, H, 'rgba(4,8,18,0.45)');
  R(s, 0, W - 2 * s, H, '#060a14'); R(0, s, W, H - 2 * s, '#060a14');
  R(s, s, W - 2 * s, H - 2 * s, '#e2b04a');
  R(2 * s, 2 * s, W - 4 * s, H - 4 * s, '#121a30');
  R(2 * s, H - 4 * s, W - 4 * s, s, '#0c1224');
  // letters a little wider apart than the plain font, so each one reads
  [...word].forEach((ch, i) => {
    const gx = 7 * s + i * 7 * s, gy = 5 * s;
    pixelLetter(x, ch, gx + s, gy + s, s, '#060a14');
    pixelLetter(x, ch, gx, gy, s, '#f2c14e');
    pixelLetter(x, ch, gx, gy, s, '#fff0a8', 1);
  });
  return c;
}
function titleScreen() {
  const done = WORLDS.filter((_, i) => worldCleared(P, i, S.bossFrequency)).length;
  const item = (ic, title, sub, fn, cls = '') => btn(h('span.lab2', {}, icon(ic, 'big'), h('span.lab', {}, h('b', { text: title }), h('small', { text: sub }))), fn, cls);
  const hero = capSprite(P.tutorial ? CAPTAINS[Math.floor(rng() * 4)].id : 'ottoline', isPhone() ? 3 : innerWidth > 1500 ? 9 : 7, { pose: 'wave' });
  hero._spr.rest = 'wave';
  const greet = !P.tutorial ? 'New here? Try the tutorial!' : done ? `${done} world${done === 1 ? '' : 's'} cleared. Onward!` : 'Ready to set sail?';
  const firstGo = () => { if (!P.tutorial && S.tutorial) { tutorialOffer(() => campaignScreen()); return; } campaignScreen(); };
  const el = h('div.screen.title', {},
    h('div.logo', {}, logoSign(), h('p.sub', { text: 'Hide your fleet. Hunt theirs.' })),
    h('div.hero', {}, h('p.bubble', { text: greet }), hero),
    h('div.mainmenu.panel', {},
      h('nav.menu', {},
        item('map', 'Campaign', `${done} / ${WORLDS.length} worlds`, firstGo, 'gold'),
        item('sword', 'Quick match', 'You against the computer', () => setupScreen('quick')),
        item('trophy', 'Gauntlet', P.gauntlet.best ? `Best: ${P.gauntlet.best} bosses` : 'Boss after boss', () => gauntletStart()),
        item('people', 'Same device', 'Two players, one screen', () => setupScreen('hotseat')),
        item('globe', 'Online 1v1', 'Room code, no account', () => onlineScreen()),
        item('gear', 'Practice', 'A sandbox: try anything', () => practiceStart()),
      ),
      // Captains sits in the small row so the whole title fits a phone screen without scrolling
      h('nav.small', {},
        btn(h('span.lab2', {}, icon('book'), 'How to play'), () => howtoScreen(() => titleScreen()), 'ghost'),
        btn(h('span.lab2', { title: `All ${CAPTAINS.length} captains and ${BOSSES.length} bosses` }, icon('star'), 'Captains'), () => captainsGallery(), 'ghost'),
        btn(h('span.lab2', {}, icon('hammer'), 'Fleet'), () => fleetEditor(() => titleScreen()), 'ghost'),
        btn(h('span.lab2', {}, icon('gear'), 'Settings'), () => settingsScreen(() => titleScreen()), 'ghost'))),
    h('p.ver', { text: `v${VERSION}` }),
    ctl([[['Up', 'Down'], 'Choose', 'dpad'], [['Enter'], 'Select', 'A']], [['Tap', 'Choose']]),
  );
  show('title', el, { world: WORLDS[0], frame: tickSprites, sceneExtra: titleShip });
}
/** The Captains gallery (gallery.js): every captain and boss with their power. */
function captainsGallery() {
  galleryScreen({ P, S, show, header, ctl, capSprite, bossSprite, head, shipPic, isPhone, tickSprites, sfx, back: titleScreen,
    unlocked: unlockedCaptains(P, S.bossFrequency, false), openWorlds: WORLDS.filter((_, i) => worldOpen(P, i, S.bossFrequency, false)).map((w) => w.id), all: allUnlocked(),
    toSettings: () => settingsScreen(() => captainsGallery()) });
}
/** The first time: offer the guided battle (Settings › Offer the tutorial). */
function tutorialOffer(then) {
  const m = modal(h('div.pause', {}, h('h2', {}, h('span.plate', { text: 'First voyage?' })),
    h('div.row', {}, capSprite('ottoline', 3, { pose: 'wave' }), h('p', { text: 'Ottoline can show you the ropes in a short guided battle (about 3 minutes).' })),
    btn('Play the tutorial', () => { m.close(); tutorialStart(then); }, 'gold'),
    btn('Skip, I know how', () => { m.close(); P.tutorial = true; save(); then(); }, 'ghost')), { onClose: null });
}

// =====================================================================
// Campaign map and world card
// =====================================================================
let mapShipAt = 0; // which world the ship marker last stood at
/**
 * The world map: big island and planet pictures on one framed map, a ship marking where you are,
 * locked worlds greyed with a padlock, and the chosen world's card docked inside the frame (beside the
 * map on a PC, under it on a phone). First tap picks a world (the ship sails there), a second opens it.
 */
function campaignScreen(focusWorld = null) {
  const freq = S.bossFrequency;
  const nodes = WORLDS.map((w, i) => {
    const r = P.worlds[w.id] || {}, boss = hasBoss(i, freq);
    return { open: worldOpen(P, i, freq, allUnlocked()), boss, bossDone: !!r.boss, stars: (r.duel ? 1 : 0) + (boss && r.boss ? 1 : 0), max: boss ? 2 : 1 };
  });
  const next = WORLDS.findIndex((_, i) => nodes[i].open && stageOf(P, i, freq) !== 'done');
  if (next >= 0) nodes[next].next = true;
  let sel = Number.isInteger(focusWorld) ? focusWorld : next >= 0 ? next : mapShipAt;
  const wide = !isPhone() || innerWidth > innerHeight;
  const M = wide ? MAP.wide : MAP.tall;
  const cv = h('canvas.mapcv', { width: M.w, height: M.h, 'aria-hidden': 'true' });
  const ctx = cv.getContext('2d');
  const cell = h('div.mapcell', {}, cv);
  const side = h('div.worldside.parch');
  const frame = h(`div.mapframe${wide ? '.wide' : '.tall'}`, {}, cell, side);
  const box = h('div.mapbox', {}, frame);
  // the ship sails from where it last stood to the chosen world
  let from = mapShipAt, sailAt = 0, lastPaint = -1e9;
  const btns = WORLDS.map((w, i) => {
    // first tap picks the world (the ship sails there), a second tap (or Enter) opens it
    const b = h('button.mapnode', { type: 'button', 'aria-label': `World ${i + 1}: ${w.name}${nodes[i].open ? '' : ' (locked)'}`, on: {
      pointerdown: () => { b._was = sel === i; },
      click: (e) => { if ((e.detail === 0 || b._was) && nodes[i].open) worldCard(i); else pick(i); b._was = false; },
      focus: () => pick(i) } });
    if (!nodes[i].open) b.setAttribute('aria-disabled', 'true');
    if (i === sel) b.dataset.first = '';
    cell.append(b);
    return b;
  });
  function pick(i) {
    if (i !== sel) { from = sel; sailAt = performance.now(); sel = i; sfx.move(); paintSide(); if (!nodes[i].open) toast(`Locked: clear world ${i} first.`); }
  }
  function paintSide() {
    const w = WORLDS[sel], n = nodes[sel], stage = stageOf(P, sel, freq), boss = n.boss ? BOSS_BY_WORLD[w.id] : null, hz = hazardsIn(w);
    const thumb = paintThumbEl(w);
    side.replaceChildren(...[
      h('div.wpicbig', {}, thumb, h('span.wnum', { text: String(sel + 1) }), n.open ? null : h('span.wlock', {}, icon('lock', 'big'))),
      h('h2', { text: w.name }),
      h('p.blurb', { text: w.blurb }),
      h('div.chips', {}, h('span.chip2', {}, icon('sword'), `${levelName(w.level)}`), h('span.chip2', {}, icon('grid'), `${w.grid[0].length}×${w.grid.length}`), ...(hz.length ? hz.map((k) => h('span.chip2', {}, icon(HAZARDS[k].icon), HAZARDS[k].name)) : [h('span.chip2', { text: 'Open water' })])),
      LESSONS[w.id] ? h('p.hint', {}, icon('book'), ` New here: ${LESSONS[w.id].title}`) : null,
      h('div.stages2', {},
        h(`div.stage${P.worlds[w.id]?.duel ? '.ok' : ''}`, {}, icon(P.worlds[w.id]?.duel ? 'star' : 'staroff'), `Duel: ${w.factions.map((f) => f.name).join(' / ')}`),
        boss ? h(`div.stage${P.worlds[w.id]?.boss ? '.ok' : ''}`, {}, head(`boss-${boss.id}`, 1), `Boss: ${boss.name}${S.bossFrequency === 'off' ? '' : ` (tier ${S.bossStartTier + (S.bossScaling ? P.tier : 0)})`}`) : null),
      n.open ? btn(h('span.lab2', {}, icon(stage === 'boss' ? 'crown' : 'sword'), stage === 'boss' ? 'Fight the boss' : stage === 'done' ? 'Play again' : 'Set sail'), () => worldCard(sel), 'gold')
        : h('p.note', {}, icon('lock'), ` Clear world ${sel} to open this one.`),
      allUnlocked() ? null : btn(h('span.lab2', {}, icon('key'), 'Unlock all worlds & captains'), () => settingsScreen(() => campaignScreen(sel)), 'ghost tiny'),
    ].filter(Boolean));
    cur.world = w;
    lastPaint = -1e9;
  }
  function fit() {
    const r = box.getBoundingClientRect();
    const sideW = wide ? Math.min(340, Math.max(260, r.width * 0.26)) : 0;
    side.style.width = wide ? `${sideW}px` : '';
    // the map fills what is left inside the frame (whole steps when they fill it well: crisp pixels)
    const availW = r.width - 32 - sideW - (wide ? 12 : 0), availH = (wide ? r.height : r.height - side.offsetHeight - 12) - 32;
    const fitK = Math.max(0.3, Math.min(availW / M.w, availH / M.h));
    const k = fitK >= 2 && Math.floor(fitK) / fitK > 0.9 ? Math.floor(fitK) : Math.floor(fitK * 20) / 20;
    cv.style.width = `${M.w * k}px`; cv.style.height = `${M.h * k}px`;
    WORLDS.forEach((_, i) => { const b = btns[i]; b.style.left = `${M.at[i][0] * k}px`; b.style.top = `${M.at[i][1] * k}px`; b.style.width = `${Math.max(44, 72 * k)}px`; b.style.height = `${Math.max(44, 84 * k)}px`; });
    lastPaint = -1e9;
  }
  paintSide();
  const el = h('div.screen.campaign', {}, header('World map', titleScreen), h('div.mapwrap', {}, box),
    ctl([[['Arrows'], 'Choose a world', 'dpad'], [['Enter'], 'Open it', 'A'], backKeys], [['Tap', 'Pick a world'], ['Tap again', 'Open it']]));
  const still = () => motion() === 'still' || S.anim === 'off';
  show('campaign', el, { world: WORLDS[sel], keys: (e) => {
    if (!e.key.startsWith('Arrow') || !document.activeElement?.classList.contains('mapnode')) return false;
    // arrows walk the route: right/up = next world, left/down = back
    const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1;
    const j = Math.max(0, Math.min(WORLDS.length - 1, sel + d));
    btns[j].focus();
    return true;
  }, frame: (t) => {
    const f = Math.min(1, (performance.now() - sailAt) / 700);
    // while the ship sails: every frame; else a calm 10 frames a second (still: only when something changed)
    if (f >= 1 && t - lastPaint < (still() ? 1e9 : 100)) return;
    lastPaint = t;
    const a = M.at[from], b = M.at[sel], e = f * f * (3 - 2 * f);
    const ship = [Math.round(a[0] + (b[0] - a[0]) * e), Math.round(a[1] + (b[1] - a[1]) * e) - 14];
    if (f >= 1) mapShipAt = sel;
    paintMap(ctx, WORLDS, nodes, { wide, t, ship, sel, still: still() });
  } });
  cur.resize = fit;
  requestAnimationFrame(fit);
}
/** A world's still picture as a canvas element (the map card and others). */
function paintThumbEl(w) { return paintThumb(h('canvas.wthumb', { 'aria-hidden': 'true' }), w, 120, 50); }

function worldCard(i) {
  const w = WORLDS[i], stage = stageOf(P, i, S.bossFrequency), boss = hasBoss(i, S.bossFrequency) ? BOSS_BY_WORLD[w.id] : null;
  const caps = captainsOf(w.id);
  const capRow = h('div.caprow');
  for (const c of caps) capRow.append(h('div.capmini', {}, capSprite(c.id, 3), h('small', { text: c.name })));
  if (boss) capRow.append(h('div.capmini.boss', {}, bossSprite(boss.id, 3), h('small', { text: boss.name })));
  const fleets = h('div.fleetrow');
  for (const f of w.factions) fleets.append(h('div.fac', {}, h('b', { text: f.name }), h('div.pics', {}, ...[...new Set(f.fleet)].map((id) => shipPic(id, 14, true)))));
  const hz = hazardsIn(w);
  const play = (kind) => { m.close(); const go = () => campaignPlay(i, kind); lessonThen(w, kind, go); };
  const m = modal(h('div.worldcard', {},
    h('h2', {}, h('span.plate', { text: `${i + 1}. ${w.name}` })), h('p', { text: w.blurb }),
    h('div.chips', {}, h('span.chip2', {}, icon('sword'), levelName(w.level)), h('span.chip2', { text: `${w.grid[0].length}×${w.grid.length}` }), ...hz.map((k) => h('span.chip2', {}, icon(HAZARDS[k].icon), HAZARDS[k].name))),
    capRow, fleets,
    modeRules('campaign', rulesFor('campaign')),
    h('div.row', {},
      btn(stage === 'boss' ? 'Fight the boss' : stage === 'done' ? 'Play the duel again' : 'Start the duel', () => play(stage === 'boss' ? 'boss' : 'duel'), 'gold'),
      stage === 'done' && boss ? btn('Fight the boss again', () => play('boss')) : null,
      btn('Close', () => m.close(), 'ghost'),
    ),
  ));
}
/** The first time in a world (or the first boss): its one new idea, said by a captain of that world. */
function lessonThen(w, kind, go) {
  const L = kind === 'boss' ? BOSS_LESSON : LESSONS[w.id];
  const key = kind === 'boss' ? 'lesson:boss' : `lesson:${w.id}`;
  if (!S.hints || !L || !firstTime(P, key)) { go(); return; }
  save();
  say(captainsOf(w.id)[0].id, [`${L.title}!`, ...L.lines]).then(go);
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

// What happens when a match ends, per mode (also used when a kept match is continued after a refresh).
function duelEnd(i, cap, rival) {
  const w = WORLDS[i];
  return (won, stats) => {
    const got = won ? recordWin(P, w.id, 'duel', S.bossFrequency, stats.shots[0], S.bossScaling) : null;
    if (won) save();
    // a world without a boss (Settings › Boss fights) is done after its duel: offer the next world then
    const stage = stageOf(P, i, S.bossFrequency);
    const next = !won ? null : stage === 'boss' ? ['Face the boss', () => campaignPlay(i, 'boss')]
      : stage === 'done' && i + 1 < WORLDS.length ? ['Next world', () => { campaignScreen(); setTimeout(() => worldCard(i + 1), 60); }] : null;
    resultScreen({ won, stats, seats: [cap, rival], got, next, again: () => campaignPlay(i, 'duel'), back: campaignScreen });
  };
}
function campaignBossEnd(i, cap, tier) {
  const w = WORLDS[i];
  return (won, stats) => {
    const got = won ? recordWin(P, w.id, 'boss', S.bossFrequency, 0, S.bossScaling) : null;
    if (won) save();
    const nxt = won && i + 1 < WORLDS.length ? ['Next world', () => { campaignScreen(); setTimeout(() => worldCard(i + 1), 60); }] : null;
    resultScreen({ won, stats, seats: [cap, `boss-${BOSS_BY_WORLD[w.id].id}`], got, tier, next: nxt, again: () => campaignPlay(i, 'boss'), back: campaignScreen });
  };
}
function gauntletEnd(boss, tier) {
  return (won, stats) => {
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
    resultScreen({ won, stats, seats: [stats.cap, `boss-${boss.id}`], got, tier, gauntlet: n,
      next: won ? ['Next boss', gauntletNext] : null, again: won ? null : gauntletStart, back: titleScreen });
  };
}
const quickEnd = (w, rules, cap, rival, foe = 'random') => (won, stats) => resultScreen({ won, stats, seats: [cap, rival], again: () => quickFlow(w, rules, cap, foe), back: () => setupScreen('quick') });
const hotseatEnd = (w, rules, caps) => (won, stats) => resultScreen({ won, stats, seats: caps, hotseat: true, again: () => hotseatFlow(w, rules, caps), back: () => setupScreen('hotseat') });

function campaignPlay(i, kind) {
  const w = WORLDS[i];
  captainScreen({ world: w, mode: 'campaign', title: kind === 'boss' ? 'Who faces the boss?' : 'Pick your captain', onBack: campaignScreen, onPick: (cap) => {
    const fleet = fleetFor(w.id, cap, 0, null);
    const rules = rulesFor('campaign');
    placeScreen({ world: w, fleet, rules, captain: cap, title: 'Place your fleet', onBack: () => campaignPlay(i, kind), onDone: (places) => {
      if (kind === 'duel') {
        const rival = rivalFor(w.id, cap);
        startLocal({ mode: 'campaign', world: w, rules, seats: [{ kind: 'human', captain: cap, fleet, places }, { kind: 'ai', captain: rival, level: shiftLevel(w.level, S.campaignLevel), fleet: fleetFor(w.id, rival, 1, null) }],
          onEnd: duelEnd(i, cap, rival), resume: { kind: 'duel', i, cap, rival } });
      } else {
        const tier = S.bossStartTier + (S.bossScaling ? P.tier : 0);
        startBoss({ world: w, bossId: BOSS_BY_WORLD[w.id].id, tier, cap, fleet, places, rules, onEnd: campaignBossEnd(i, cap, tier), resume: { kind: 'cboss', i, cap, tier } });
      }
    } });
  } });
}

// =====================================================================
// Bosses and the Gauntlet
// =====================================================================
function startBoss({ world, bossId, tier, cap, fleet, places, rules, onEnd, resume = null }) {
  const g = makeGrid(world);
  let setup = bossSetup(bossId, tier, { scaling: S.bossScaling, phases: S.bossPhases });
  setup = fitBossFleet(setup, (f) => !!autoPlace(g, f, makeRng(1), { touch: rules.touch, tries: 60 }));
  const b = bossById(bossId);
  const traits = [
    `Sink the flagship to win: ${shipById(b.flagship).name} (${shipById(b.flagship).size} cells, ${(shipById(b.flagship).armor || []).length} armoured)`,
    `${setup.fleet.length - 1} escorts guard it${setup.armorExtra ? ' (each with an armoured bow)' : ''}`,
    `${powerById(setup.power).name} lands every ${setup.every + setup.warn} turns (red squares warn you ${setup.warn} turn${setup.warn === 1 ? '' : 's'} ahead)`,
    setup.regen ? `Heals a cell every ${setup.regen} turns, unless you hit the flagship the turn before` : null,
    setup.spawn ? `Hatches ${shipById(setup.spawn).name} every ${setup.spawnEvery} turns` : null,
    setup.move ? 'Moves a ship in phase 2' : null,
    setup.shotsBonus ? `+${setup.shotsBonus} shot${setup.shotsBonus > 1 ? 's' : ''} a turn` : null,
    `Thinks like: ${levelName(setup.level)}`,
  ].filter(Boolean);
  const icons = ['skull', 'cloak', 'blast', 'wrench', 'decoy', 'turn', 'double', 'eye'];
  const taunt = h('p.taunt');
  const m = modal(h('div.bossintro', {},
    h('p.tier', { text: `Boss · tier ${setup.tier}` }),
    h('div.stagebox', {}, bossSprite(bossId, isPhone() ? 4 : 6, { pose: 'angry' }), h('div.flag', {}, shipPic(b.flagship, isPhone() ? 14 : 24, true))),
    h('h2', {}, h('span.plate.red', { text: b.name })), h('p.title2', { text: b.title }),
    taunt,
    powerCard(setup.power, { compact: true, boss: true }),
    h('ul.traits', {}, ...traits.map((t, k) => h('li', {}, icon(k === 0 ? 'skull' : k === traits.length - 1 ? 'eye' : icons[Math.min(icons.length - 1, k)]), t))),
    h('div.row', {}, btn('Fight!', () => { m.close(); go(); }, 'gold'), btn('Not yet', () => { m.close(); onEnd(null); }, 'ghost')),
  ), { sticky: true, cls: 'boss' });
  // the taunt types out like a line of dialogue
  { const line = `“${b.taunt}”`; let k = 0; const step = () => { if (!taunt.isConnected && k) return; taunt.textContent = line.slice(0, ++k); if (k < line.length) setTimeout(step, cps() ? 1000 / cps() : 0); }; if (!cps()) taunt.textContent = line; else step(); }
  sfx.warn();
  startBoss.go = () => { m.close(); return go(); };
  const frameWas = cur.frame;
  cur.frame = (t) => { frameWas?.(t); tickSprites(t); };
  function go() {
    const bplaces = autoPlace(g, setup.fleet, makeRng(seedNow()), { touch: rules.touch }) || autoPlace(g, [setup.fleet[0]], makeRng(seedNow()), { touch: true });
    const bfleet = bplaces.length === setup.fleet.length ? setup.fleet : [setup.fleet[0]];
    return startLocal({ mode: 'boss', world, rules: { ...rules, phases: S.bossPhases }, boss: setup,
      seats: [{ kind: 'human', captain: cap, fleet, places }, { kind: 'ai', captain: null, bossId, level: setup.level, fleet: bfleet, places: bplaces }], onEnd, resume });
  }
}

let run = null; // a Gauntlet run: { n, cap }
/** The Gauntlet's start: your captain against the first boss, the order of the bosses, the rules, Start. */
function gauntletStart() {
  const all = unlockedCaptains(P, S.bossFrequency, allUnlocked());
  const rules = rulesFor('gauntlet');
  let cap = all.includes(P.rules?.gauntletCap) ? P.rules.gauntletCap : all[0];
  const holder = h('div.vholder');
  let stage = null;
  const paint = () => {
    const { boss, tier } = gauntletBoss(0, S.bossStartTier);
    stage = versusStage(setupApi(), { world: worldById(boss.world), foe: `boss-${boss.id}`, me: cap, phone: isPhone(), title: 'Gauntlet', foeRole: `First boss, tier ${tier}`,
      blurb: 'Boss after boss, each one a tier harder. How far can you sail?',
      chips: [h('span.chip2', {}, icon('trophy'), P.gauntlet.best ? `Best: ${P.gauntlet.best} boss${P.gauntlet.best === 1 ? '' : 'es'}` : 'No run yet'), h('span.chip2', {}, icon('crown'), `${BOSSES.length} bosses, then the laps`), h('span.chip2', {}, icon('star'), 'A new hit marker every 3 bosses')],
      onMe: () => pickCaptain(setupApi(), { ids: all, sel: cap, title: 'Your captain', onPick: (id) => { cap = id; P.rules = { ...P.rules, gauntletCap: id }; save(); paint(); } }) });
    holder.replaceChildren(stage);
    requestAnimationFrame(() => stage?._fit());
  };
  // the bosses in the order they come
  const order = h('div.bossrow', { 'aria-label': 'The bosses, in order' }, ...BOSSES.map((b, i) => h('div.bossi', { title: `${i + 1}. ${b.name} (${worldById(b.world).name})` }, head(`boss-${b.id}`, 2), h('small', { text: String(i + 1) }))));
  const start = btn(h('span.lab2', {}, icon('sword'), 'Start the run'), () => { run = { n: 0, cap }; gauntletNext(); }, 'gold go');
  start.dataset.first = '';
  const el = h('div.screen.setup2.gauntletS', {}, header('Gauntlet', titleScreen), holder,
    h('div.wsect', {}, h('h3.sect', {}, icon('crown'), 'The bosses, in order'), order),
    h('div.setfoot', {}, modeRules('gauntlet', rules, { onChange: paint }), start),
    ctl([[['Enter'], 'Start', 'A'], backKeys], [['Change', 'Captain']]));
  show('gauntlet', el, { world: worldById(gauntletBoss(0, S.bossStartTier).boss.world), frame: tickSprites });
  cur.resize = () => stage?._fit();
  paint();
}
function gauntletNext() {
  const { boss, tier } = gauntletBoss(run.n, S.bossStartTier);
  const w = worldById(boss.world), fleet = fleetFor(w.id, run.cap, 0, null), rules = rulesFor('gauntlet');
  placeScreen({ world: w, fleet, rules, captain: run.cap, title: `Boss ${run.n + 1}: ${boss.name}`, onBack: () => { run = null; titleScreen(); }, onDone: (places) => {
    startBoss({ world: w, bossId: boss.id, tier, cap: run.cap, fleet, places, rules, onEnd: gauntletEnd(boss, tier), resume: { kind: 'gauntlet', bossId: boss.id, tier, run: { ...run } } });
  } });
}

// =====================================================================
// Quick match / same device: world and rules
// =====================================================================
/** The world a match is played on: w's layout at the rules' grid size (rules.size; the same world when 'world'). */
const matchWorld = (w, rules) => worldById(sizedId(w.base || w.id, rules?.size)) || w;
/** The base fleet list the rules ask for: my own (fleet editor), another world's for both sides, or null (the captain's faction). */
const fleetChoice = (rules, seat) => (rules.fleet === 'mine' ? P.fleet : worldById(rules.fleet) ? worldById(rules.fleet).factions[seat ? worldById(rules.fleet).factions.length - 1 : 0].fleet : null);
/** A side's fleet for a match on world mw (from matchWorld): the chosen fleet cut to the rules and the grid (shapeFleet). */
const matchFleet = (mw, cap, seat, rules) => shapeFleet(fleetFor(mw.base || mw.id, cap, seat, fleetChoice(rules, seat)), rules, makeGrid(mw));
/** The scenery behind the grids: another world's when the rules pick one. */
const sceneOf = (world, rules) => (rules?.scene && rules.scene !== 'world' && worldById(rules.scene)) || world;
/** What the setup screens (setup.js) need from here. */
const setupApi = () => ({ capSprite, bossSprite, head });
/** Saves a mode's rules (and anything else kept with them, like its world and captains). */
const keepRules = (mode, rules, more = {}) => { P.rules = { ...P.rules, [mode]: { ...rules }, ...more }; save(); };
/** The shared rules panel for a mode: chips and an Edit rules sheet. */
function modeRules(mode, rules, { locked = false, note = null, onChange = null } = {}) {
  return rulesPanel({ mode, rules, S, settingRow, locked, note, sheetTitle: `Rules: ${MODE_NAMES[mode] || 'Practice'}`,
    onRule: () => { keepRules(mode, rules); onChange?.(); }, onSetting: () => { save(); applySettings(); onChange?.(); } });
}

/**
 * Quick match and Same device: one short screen. The world as a picture (pick another below), both
 * captains as big portraits with their power cards (the other side left, you right), the rules as chips.
 */
function setupScreen(mode) {
  const rules = rulesFor(mode);
  let w = worldById(P.rules?.[`${mode}World`]) || WORLDS[0];
  const picks = P.rules?.[`${mode}Picks`] || {};
  let me = picks.me, foe = picks.foe;
  const fixCaps = () => {
    const list = captainChoices(w.id, mode);
    if (!list.includes(me)) me = list[0];
    if (mode === 'quick') { if (foe !== 'random' && !list.includes(foe)) foe = 'random'; }
    else if (!list.includes(foe) || foe === me) foe = list.find((id) => id !== me) || list[0];
  };
  fixCaps();
  const keep = () => keepRules(mode, rules, { [`${mode}World`]: w.id, [`${mode}Picks`]: { me, foe } });
  const holder = h('div.vholder');
  let stage = null;
  const two = mode === 'hotseat';
  function paintStage() {
    const pw = (s) => (!rules.powers || rules[`pow${s}`] === 'own' || rules[`pow${s}`] === 'random' ? null : rules[`pow${s}`]);
    // the stage shows the match as the rules make it: the grid size, and a power picked for a side
    stage = versusStage(setupApi(), { world: matchWorld(w, rules), mePower: pw(0), foePower: pw(1), foeNote: rules.powers && rules.pow1 === 'random' ? 'Gets a random power.' : null, meNote: rules.powers && rules.pow0 === 'random' ? 'Gets a random power.' : null, foe, me, phone: isPhone(), foeRole: two ? 'Player 2' : 'Opponent', meRole: two ? 'Player 1' : 'You',
      onFoe: () => pick('foe'), onMe: () => pick('me'), foeChange: two ? 'Change' : 'Choose rival' });
    holder.replaceChildren(stage);
    requestAnimationFrame(() => stage?._fit());
  }
  function pick(side) {
    // every captain is shown: the ones not met yet as silhouettes (so you can see what is still to come)
    const can = captainChoices(w.id, mode);
    pickCaptain(setupApi(), { ids: [...can, ...CAPTAINS.map((c) => c.id).filter((id) => !can.includes(id))], lockedIds: CAPTAINS.map((c) => c.id).filter((id) => !can.includes(id)), sel: side === 'me' ? me : foe, random: side === 'foe' && !two,
      title: side === 'me' ? (two ? 'Player 1: captain' : 'Your captain') : two ? 'Player 2: captain' : 'Your rival',
      onPick: (id) => { if (side === 'me') me = id; else foe = id; sfx.click(); keep(); paintStage(); } });
  }
  const strip = worldStrip({ selected: w.id, onPick: (x) => { w = x; cur.world = x; sfx.move(); fixCaps(); keep(); paintStage(); } });
  const go = () => {
    keep();
    if (rules.fleet === 'mine' && (!P.fleet.length || !fleetFits(P.fleet, openCount(makeGrid(matchWorld(w, rules)))))) { toast(P.fleet.length ? 'Your fleet is too big for this world: trim it in the fleet editor.' : 'Your fleet is empty: build it in the fleet editor first.'); return; }
    if (!matchFleet(matchWorld(w, rules), me, 0, rules).length) { toast('These fleet rules leave no ship that fits: allow bigger or odd-shaped ships.'); return; }
    if (mode === 'quick') quickFlow(w, rules, me, foe); else hotseatFlow(w, rules, [me, foe]);
  };
  const sail = btn(h('span.lab2', {}, icon('ship'), 'Set sail'), go, 'gold go');
  sail.dataset.first = '';
  const el = h('div.screen.setup2', {}, header(MODE_NAMES[mode], titleScreen), holder,
    h('div.wsect', {}, h('h3.sect', {}, icon('map'), 'World'), strip),
    h('div.setfoot', {}, modeRules(mode, rules, { onChange: () => paintStage() }), sail),
    ctl([[['Arrows'], 'Choose', 'dpad'], [['Enter'], 'Pick', 'A'], backKeys], [['Tap a world', 'Pick it'], ['Change', 'Captains']]));
  show(mode, el, { world: w, frame: tickSprites });
  cur.resize = () => stage?._fit();
  paintStage();
}

function quickFlow(w, rules, cap = null, foe = 'random') {
  if (!cap || !captainById(cap)) { setupScreen('quick'); return; }
  const mw = matchWorld(w, rules), fleet = matchFleet(mw, cap, 0, rules);
  placeScreen({ world: mw, fleet, rules, captain: cap, title: 'Place your fleet', onBack: () => setupScreen('quick'), onDone: (places) => {
    const rival = foe && foe !== 'random' && captainById(foe) ? foe : rivalFor(w.id, cap);
    startLocal({ mode: 'quick', world: mw, rules, seats: [{ kind: 'human', captain: cap, fleet, places }, { kind: 'ai', captain: rival, level: rules.ai, fleet: matchFleet(mw, rival, 1, rules) }],
      onEnd: quickEnd(w, rules, cap, rival, foe), resume: { kind: 'quick', cap, rival } });
  } });
}

function hotseatFlow(w, rules, caps = null) {
  if (!caps || !caps.every((c) => captainById(c))) { setupScreen('hotseat'); return; }
  const seats = [], mw = matchWorld(w, rules);
  const place = (s) => {
    const cap = caps[s], fleet = matchFleet(mw, cap, s, rules);
    placeScreen({ world: mw, fleet, rules, captain: cap, title: `Player ${s + 1}: place your fleet`, onBack: () => setupScreen('hotseat'), onDone: (places) => {
      seats[s] = { kind: 'human', captain: cap, fleet, places };
      if (s === 0) hideScreen('Pass the device to player 2', 'Player 1, look away!', () => place(1));
      else {
        // the coin is flipped here, so the hide screen can say who fires first
        const first = rules.first === 'random' ? (rng() < 0.5 ? 0 : 1) : rules.first;
        hideScreen(`Pass the device to player ${first + 1}`, `Player ${first + 1} fires first. Player ${2 - first}, look away!`, () => startLocal({ mode: 'hotseat', world: mw, rules: { ...rules, first }, seats,
          onEnd: hotseatEnd(w, rules, caps), resume: { kind: 'hotseat', rules } }));
      }
    } });
  };
  place(0);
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
        capSprite(id, 3), h('b', { text: c.name }), h('small', {}, icon(MECH_INFO[powerById(c.power).mech].icon), powerById(c.power).name));
      if (world && c.world !== world.id) b.classList.add('guest');
      return b;
    }));
    paintDetail();
  }
  function paintDetail() {
    const c = captainById(sel), w = worldById(c.world);
    detail.replaceChildren(...[
      h('div.stage3', {}, capSprite(sel, isPhone() ? 4 : 6, { pose: 'wave' }), h('div.txt', {}, h('h3', { text: c.name }), h('p.title2', { text: `${c.title}` }), h('small', { text: `${w.factions.find((f) => f.id === c.faction)?.name || ''} · ${w.name}` }))),
      isPhone() ? null : h('p.quote', { text: `“${c.line}”` }),
      powerCard(c.power, { compact: isPhone() }),
      world && c.world !== world.id ? h('p.note', { text: `A guest here: sails with ${world.factions[0].name}'s fleet.` }) : null,
      btn(h('span.lab2', {}, icon('check'), `Choose ${c.name.split(' ')[0]}`), () => { sfx.click(); onPick(sel); }, 'gold'),
    ].filter(Boolean));
    detail.firstChild.firstChild._spr.until = performance.now() + 1500;
  }
  paint();
  const el = h('div.screen.captains', {}, header(title, onBack), h(`div.capwrap${list.length > 5 ? '.many' : ''}`, {}, grid, detail),
    ctl([[['Arrows'], 'Look at captains', 'dpad'], [['Enter'], 'Choose', 'A'], backKeys], [['Tap', 'Look'], ['Tap again', 'Choose']]));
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
        shipPic(id, isPhone() ? 12 : 20, true), h('small', { text: isPhone() ? s.name : `${s.name} · ${s.size}` }));
      return b;
    }));
    const left = places.filter((p) => !p).length;
    status.textContent = left ? `${left} to place · tap the grid${sel !== null ? ` for the ${shipById(fleet[sel]).name}` : ''}` : 'All placed! Tap a ship to move it, or press Ready!';
    readyBtn.disabled = left > 0;
    if (!left && !doneSaid) { doneSaid = true; coach?.('place-done'); }
  }
  let doneSaid = false;
  const coach = placeScreen.coach || null;
  const tool = (ic, label, key, fn, cls = '') => btn(h('span.lab2', {}, icon(ic), label, h('span.key', { text: ` ${key}` })), fn, cls);
  const rotBtn = tool('rotate', 'Rotate', 'R', () => { r = (r + 1) % 4; sfx.move(); });
  const flipBtn = tool('flip', 'Flip', 'F', () => { f = 1 - f; sfx.move(); });
  const readyBtn = btn(h('span.lab2', {}, icon('check'), 'Ready!'), () => { if (places.every(Boolean)) { sfx.click(); onDone(places.map((p) => ({ ...p }))); } }, 'gold');
  const cap = captainById(captain);
  const el = h('div.screen.place', {}, header(title, onBack),
    h('div.placewrap', {},
      h('div.gridbox.panel', {}, h('div.gwhead', {}, h('span.plate', { text: 'Your waters' })), wrap, isPhone() ? null : status),
      h('div.side.panel', {},
        cap ? h('div.who', {}, capSprite(captain, 2), h('div', {}, h('b', { text: cap.name }), h('small', { text: powerById(cap.power).name }))) : null,
        isPhone() ? status : null,
        tray,
        h('div.tools', {}, rotBtn, flipBtn, tool('auto', 'Auto-place', 'A', auto), tool('clear', 'Clear', '', clear, 'ghost')),
        h('div.row.go', {}, readyBtn))),
    ctl([[['Arrows'], 'Move', 'dpad'], [['Enter'], 'Place', 'A'], [['R'], 'Rotate', 'Y'], [['F'], 'Flip'], [['A'], 'Auto-place'], [['N'], 'Next ship', 'LB/RB'], backKeys], [['Tap ship', 'Pick it'], ['Tap grid', 'Place'], ['Tap placed', 'Lift it']]));
  paintTray();
  el.style.setProperty('--ar', String((g.h + 0.9) / (g.w + 0.9)));
  const resize = () => board.fit(world, S.labels);
  show('place', el, { world: sceneOf(world, rules), frame: (t) => {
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
  coach?.('place-start');
}

// =====================================================================
// The battle
// =====================================================================
/**
 * A local match (vs the computer, a boss, or two players on one device).
 * seats: [{ kind: 'human' | 'ai', captain, fleet, places?, level?, bossId? }, ...]
 */
function startLocal({ mode, world, rules, seats, boss = null, onEnd, coach = null, extras = null, resume = null, restore = null }) {
  const g = makeGrid(world);
  // the computer hides its fleet: hard and brutal steer away from where you usually shoot first (this session)
  const places = restore ? null : seats.map((s) => s.places || (s.kind === 'ai' && aiPlace(g, s.fleet, s.level, makeRng(seedNow()), { touch: rules.touch, history: aiHistory })) || autoPlace(g, s.fleet, makeRng(seedNow()), { touch: rules.touch }));
  // restore: a kept match continued after a refresh (its state as it was after the last shot)
  const match = restore ? restore.match : createMatch({ world: world.id, fleets: seats.map((s) => s.fleet), captains: seats.map((s) => s.captain), places, rules, seed: seedNow(), boss });
  // keep the match after every shot, so a refresh can carry on (resume: how to rebuild its ending; none for the tutorial)
  const keep = () => {
    if (!resume || !S.keepMatches) return;
    if (match.over) { clearMatch(); return; }
    saveMatch({ v: 1, mode, world: world.id, rules, boss, match, resume, seat: session.seat, stats: battle?.stats?.() || restore?.stats || null,
      seats: seats.map((x) => ({ kind: x.kind, captain: x.captain || null, level: x.level || null, bossId: x.bossId || null, fleet: x.fleet })) });
  };
  const aiRng = makeRng(seedNow());
  const session = {
    mode, world, rules, seats, boss, coach, extras, match,
    seat: mode === 'hotseat' ? match.turn : 0, // whose eyes we look through (same device: whoever fires first)
    view: null,
    act(a) {
      const by = match.turn;
      const res = act(match, by, a);
      if (!res.ok) return res;
      battle.play(res.events, by);
      keep();
      return res;
    },
    refresh() { session.view = viewFor(match, session.seat); },
    names: seats.map((s) => (s.bossId ? bossById(s.bossId).name : captainById(s.captain)?.name || 'Captain')),
    afterPlay() {
      if (match.over) return;
      const next = seats[match.turn];
      if (next.kind === 'ai') battle.aiTurn((pre) => {
        const seat = match.turn, v = viewFor(match, seat);
        const a = extras?.aiAct ? extras.aiAct(v, next, aiRng) : aiNext(v, next.level, aiRng);
        if (!a) { extras?.aiPass?.(); return; }
        // the crosshair shows on your grid first, then the shot lands
        setTimeout(() => { if (!match.over && match.turn === seat && cur.name === 'battle') session.act(a); }, pre(a));
      });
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
    quit: () => { clearMatch(); onEnd(false, { ...battle.stats(), winner: mode === 'hotseat' ? 1 - session.seat : 1, cap: seats[0].captain }, true); },
    finish: () => { clearMatch(); onEnd(match.winner === 0 || (mode === 'hotseat' ? match.winner : false), { ...battle.stats(), winner: match.winner, cap: seats[0].captain }); },
  };
  // same device: carry on through the eyes of whoever's turn it is (the hide screen came first)
  if (restore) { session.seat = mode === 'hotseat' ? match.turn : 0; session.restoredStats = restore.stats; }
  session.refresh();
  let battle = null;
  battle = battleScreen(session);
  session.battleApi = battle;
  keep();
  battle.onTurnStart();
  if (seats[match.turn].kind === 'ai') session.afterPlay();
  return session;
}

function hideOverlay(title, sub, then) {
  if (!S.hideScreen) { then(); return; }
  const m = modal(h('div.hidebox', {}, h('h2', { text: title }), h('p', { text: sub }), btn('Show my waters', () => { m.close(); then(); }, 'gold big')), { sticky: true, cls: 'hide' });
}

const LOGMAX = 60;
/** The last battle, for the final boards on the result screen (set by battleScreen, used once by resultScreen). */
let endBoards = null;
/**
 * The battle: enemy captain and Enemy waters on the left, your fleet and you on the right.
 * Every shot gets a beat (aim, splash or blast, a word over the cell, a log line); the
 * computer's turn is announced and its aim shown on your grid; powers are cards.
 */
function battleScreen(session) {
  const world = session.world, g = makeGrid(world), x = session.extras || {};
  let tab = 'foe', cursor = [Math.floor(g.w / 2), Math.floor(g.h / 2)], hover = null, armed = null, powerMode = false, rot = 0, locked = false, aiTimer = null, busyTill = 0;
  const log = [], myShots = [];
  const stats = { shots: [0, 0], hits: [0, 0], powers: [0, 0] };
  for (const k of ['shots', 'hits', 'powers']) if (Array.isArray(session.restoredStats?.[k])) stats[k] = session.restoredStats[k].map((n) => Number(n) || 0).slice(0, 2);
  const v = () => session.view;
  const myTurn = () => !locked && v().mine && !session.over() && performance.now() >= busyTill;
  const coach = session.coach || null;
  const P_ = () => shotTimes(S); // every beat of a shot, from Speed and its fine-tune rows (explain.js)
  // online: where you point goes out (throttled), where they point is drawn on Your fleet
  const aimTx = x.sendAim && S.shareAim ? createAimThrottle(x.sendAim) : null;
  const remote = createRemoteAim({ tween: S.anim !== 'off' && !reduced() });
  const beat = () => P_().beat;

  // ----- captains: the enemy on the left, you on the right -----
  const vv0 = v();
  const foeBossId = vv0.boss ? vv0.boss.id : null;
  const sprSize = isPhone() ? 2 : innerWidth > 1500 ? 7 : 6;
  const meSpr = vv0.me.captain ? capSprite(vv0.me.captain, sprSize) : h('span');
  const foeSpr = foeBossId ? bossSprite(foeBossId, sprSize) : vv0.foe.captain ? capSprite(vv0.foe.captain, sprSize) : h('span');
  const meName = h('span.plate.teal'), foeName = h('span.plate.red');
  const meMeter = meterEl('big'), foeMeter = meterEl('big.foe');
  const pwBtn = h('button.btn.pwbtn', { type: 'button', on: { click: () => powerTap() } });
  const foeInfo = h('button.btn.ghost.pwbtn.foeinfo', { type: 'button', on: { click: () => showPower(false) } });
  const meCap = h('div.bigcap.me', {}, h('div.namep', {}, meName, h('span.side2', { text: session.mode === 'hotseat' ? 'Looking now' : 'You' })), meSpr, h('div.powbox', {}, pwBtn));
  const foeCap = h('div.bigcap.foe', {}, h('div.namep', {}, foeName, h('span.side2', { text: foeBossId ? 'Boss' : 'Enemy captain' })), foeSpr, h('div.powbox', {}, foeInfo));

  // ----- top bar -----
  const turnBox = h('div.turnline');
  const pauseBtn = btn(icon('pause'), () => pause(), 'ghost icon');
  pauseBtn.setAttribute('aria-label', 'Pause');
  const helpBtn = btn(icon('help'), () => legend(), 'ghost icon');
  helpBtn.setAttribute('aria-label', 'Legend: markers, hazards and powers');
  // ----- grids -----
  const foeCv = h('canvas.grid', { tabindex: '0', 'data-first': '', 'aria-label': 'Enemy waters: arrows aim, Enter fires, P power, Tab switches grid' }), meCv = h('canvas.grid');
  // the ships left on each side, big, under each grid (fleetview.js)
  // short labels ("5", "2/4", "Sunk") everywhere, so the ships get the room (the full words are in each ship's tip)
  const foeFleet = fleetPanel('foe', { short: () => true }), myFleet = fleetPanel('me', { short: () => true });
  const foeWrap = h('section.gw.foe', {}, h('div.gwhead', {}, h('span.plate.red', { text: 'Enemy waters' }), foeFleet.count), h('div.cv', {}, foeCv), foeFleet.el);
  const meWrap = h('section.gw.me', {}, h('div.gwhead', {}, h('span.plate.teal', { text: 'Your fleet' }), myFleet.count), h('div.cv', {}, meCv), myFleet.el);
  function fitFleets() {
    for (const p of [foeFleet, myFleet]) {
      const cs = getComputedStyle(p.el), w = p.el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
      if (w > 0) p.fit(w, parseFloat(cs.getPropertyValue('--fph')) || 60, { min: isPhone() ? 5 : 8, max: parseFloat(cs.getPropertyValue('--fpmax')) || (isPhone() ? 14 : 22), labH: isPhone() ? 0 : parseFloat(cs.getPropertyValue('--fpfont')) || 16, gap: parseFloat(cs.columnGap) || (isPhone() ? 4 : 8), pad: 2 });
    }
  }
  const tabs = h('div.tabs', {}, btn('Enemy waters', () => setTab('foe'), 'tab'), btn('Your fleet', () => setTab('me'), 'tab'));
  const foeBoard = createBoard(foeCv, { onCell: (cx, cy) => tapFoe(cx, cy), onHover: (c) => { hover = c; if (c) cursor = c; }, onSwipe: (d) => S.swipe && setTab(d > 0 ? 'me' : 'foe') });
  const meBoard = createBoard(meCv, { onCell: (cx, cy) => x.tapMine?.(cx, cy), onSwipe: (d) => S.swipe && setTab(d > 0 ? 'me' : 'foe') });
  // ----- controls -----
  const rotBtn = btn(h('span.lab2', {}, icon('rotate'), 'Turn', h('span.key', { text: ' R' })), () => { rot = 1 - rot; sfx.move(); }, 'ghost');
  const fireBtn = btn(h('span.lab2', {}, icon('fire'), 'Fire!'), () => fireArmed(), 'gold fire');
  const cancelBtn = btn('Cancel', () => { powerMode = false; armed = null; paintHud(); }, 'ghost');
  const aimText = h('span');
  const aimBar = h('div.aimbar', { hidden: true }, icon('eye'), aimText);
  const logBox = h('div.log', { 'aria-live': 'polite' });
  const arena = h(`div.arena${S.battleCaptains ? '' : '.nocaps'}`, {}, foeCap, foeWrap, meWrap, meCap);
  const el = h('div.screen.battle', {},
    h('header.bar', {}, pauseBtn, turnBox, helpBtn),
    tabs, arena, aimBar,
    h('div.lower', {}, logBox, h('div.controls', {}, cancelBtn, rotBtn, fireBtn)),
    ctl([[['Arrows'], 'Aim', 'dpad'], [['Enter'], 'Fire', 'A'], [['P'], 'Power', 'X'], [['R'], 'Turn', 'Y'], [['Tab'], 'Switch grid', 'LB/RB'], [['Esc'], 'Pause', 'Start']], [['Tap', 'Aim'], ['Tap again', 'Fire'], ['Swipe', 'Switch']]),
  );
  x.mount?.(el);

  function setTab(t) { if (tab === t) return; tab = t; el.dataset.tab = t; sfx.move(); requestAnimationFrame(fit); }
  el.dataset.tab = tab;
  el.style.setProperty('--ar', String((g.h + 0.9) / (g.w + 0.9)));
  function fit() {
    foeBoard.fit(world, S.labels); meBoard.fit(world, S.labels);
    fitFleets();
    // the log grows into any room left above the controls bar (whole lines only, 2 to 7), so no empty band
    logBox.style.removeProperty('--lines');
    requestAnimationFrame(() => {
      const bar = el.querySelector('.ctlbar'), lower = el.querySelector('.lower');
      if (!bar || !lower || !logBox.isConnected) return;
      const lh = parseFloat(getComputedStyle(logBox).getPropertyValue('--lh')) || 22, base = parseFloat(getComputedStyle(logBox).getPropertyValue('--lines')) || 2;
      const spare = (bar.offsetParent ? bar.getBoundingClientRect().top : el.getBoundingClientRect().bottom) - lower.getBoundingClientRect().bottom - 10;
      const lines = Math.max(2, Math.min(7, base + Math.floor(spare / lh)));
      if (lines !== base) logBox.style.setProperty('--lines', String(lines));
      tidyLog();
    });
  }
  const perTurn = () => { const r = v().rules.shots; return r === 'fleet' ? Math.max(1, v().me.ships.filter((s) => !s.sunk).length) : r; };

  function paintHud() {
    const vv = v();
    const mine = vv.mine && !locked;
    const nm = (side, isMe) => (isMe ? captainById(side.captain)?.name : vv.boss ? bossById(vv.boss.id).name : captainById(side.captain)?.name) || 'Captain';
    meName.textContent = session.mode === 'hotseat' ? `P${session.seat + 1} ${nm(vv.me, true)}` : nm(vv.me, true);
    foeName.textContent = session.mode === 'hotseat' ? `P${2 - session.seat} ${nm(vv.foe, false)}` : session.names[1 - (session.seat || 0)] || nm(vv.foe, false);
    // whose turn: the banner line, the lit grid, the dimmed one
    const foeN = foeName.textContent;
    paintRibbon(vv, mine, foeN);
    foeWrap.classList.toggle('active', !vv.over && vv.mine); foeWrap.classList.toggle('idle', !vv.over && !vv.mine);
    meWrap.classList.toggle('active', !vv.over && !vv.mine); meWrap.classList.toggle('idle', !vv.over && vv.mine && !isPhone());
    // your power: icon, name, state in words, the segmented meter
    const pw = powerById(vv.me.power);
    const ci = x.charge ? x.charge(vv) : chargeInfo(vv.me, vv.rules, perTurn());
    const ready = vv.me.canPower && mine;
    pwBtn.replaceChildren(
      h('span.pwline', {}, pw ? icon(MECH_INFO[pw.mech].icon) : null, h('b', { text: pw ? pw.name : 'No power' }), h(`span.st${ready ? '.ready' : ''}`, { text: powerMode ? 'Aiming' : ready ? 'Ready!' : ci.short })),
      meMeter, h('span.sub', { text: powerMode ? 'Pick a cell in Enemy waters' : ready ? (needsTarget(pw) ? 'Tap to aim it' : 'Tap to use it now') : ci.text }));
    meMeter._set(ready ? 1 : ci.fill, pw ? Math.min(8, vv.me.need || pw.cost) : 1, ready ? 'ready' : ci.state);
    pwBtn.className = `btn pwbtn${ready ? ' gold ready' : powerMode ? ' teal' : ''}`;
    pwBtn.setAttribute('aria-label', pw ? `${pw.name}: ${ci.text}` : 'No power');
    // theirs
    const fpw = vv.boss ? powerById(session.boss?.power) : powerById(vv.foe.power);
    const fci = vv.boss ? { short: vv.boss.pending ? 'Next turn!' : `In ${Math.max(0, vv.boss.next)}`, fill: vv.boss.pending ? 1 : 1 - Math.max(0, vv.boss.next) / Math.max(1, session.boss?.every || 5), state: vv.boss.pending ? 'ready' : 'charging', text: vv.boss.pending ? 'It lands next turn: see the red squares on your grid.' : `Phase ${vv.boss.phase} · tier ${vv.boss.tier}` }
      : chargeInfo(vv.foe, vv.rules, perTurn());
    foeInfo.replaceChildren(h('span.pwline', {}, fpw ? icon(MECH_INFO[fpw.mech].icon) : null, h('b', { text: fpw ? fpw.name : 'No power' }), h('span.st', { text: fci.short })), foeMeter, h('span.sub', { text: !vv.boss && fci.state === 'ready' ? 'Ready: they can use it any turn' : fci.text }));
    foeMeter._set(fci.fill, fpw ? Math.min(8, vv.foe.need || fpw.cost || 5) : 1, fci.state);
    rotBtn.hidden = !(powerMode && pw?.rot);
    cancelBtn.hidden = !powerMode;
    fireBtn.hidden = !S.confirm && !powerMode;
    fireBtn.disabled = !myTurn() || !armed;
    fireBtn.querySelector('.lab2').lastChild.textContent = powerMode ? `Use ${pw?.name || 'power'}` : 'Fire!';
    aimBar.hidden = !powerMode;
    el.classList.toggle('aiming', powerMode);
    if (powerMode) aimText.textContent = isPhone()
      ? `${pw.name}: ${powerSentence(pw)} Tap a cell, then tap it again to use it${pw.rot ? ' · Turn switches row/column' : ''}.`
      : `${pw.name}: ${powerSentence(pw)} Pick a cell in Enemy waters${pw.rot ? ' · Turn (R) switches row/column' : ''} · Esc cancels.`;
    const a = foeFleet.update(vv.foe.fleet, false), b = myFleet.update(vv.me.ships, true);
    if (a || b) fitFleets();
    if (ready && !paintHud.saidReady) { paintHud.saidReady = true; coachSay('power-ready'); }
    if (!ready) paintHud.saidReady = false;
  }

  // the battle log: newest line on top, whole lines (the box is a whole number of lines tall), older ones scroll inside
  function pushLog(text, cls = '') {
    log.unshift({ text, cls });
    if (log.length > LOGMAX) log.pop();
    logBox.prepend(h(`p${cls ? `.${cls}` : ''}`, { text }));
    while (logBox.children.length > LOGMAX) logBox.lastChild.remove();
    logBox.scrollTop = 0; tidyLog();
  }
  /** Whole messages only: one that would be cut by the foot of the log waits until you scroll to it. */
  function tidyLog() {
    const H = logBox.clientHeight, top = logBox.scrollTop, atTop = top < 2, y0 = logBox.firstChild?.offsetTop || 0;
    for (const p of logBox.children) { const y = p.offsetTop - y0; p.classList.toggle('cutoff', atTop && y > 0 && y < H && y + p.offsetHeight > H + 1); }
  }
  logBox.addEventListener('scroll', tidyLog, { passive: true });
  const cellName = (cx, cy) => `${'ABCDEFGHIJKLMNOP'[cx]}${cy + 1}`;
  const shared = session.mode === 'hotseat';
  const who = (by) => (shared ? `P${by + 1} ${session.names[by].split(' ')[0]}` : by === session.seat ? 'You' : session.names[by]);
  function coachSay(trigger) {
    if (!coach) return;
    const step = coach.on(trigger);
    if (step) say(TUTORIAL_MATCH.captain, isPhone() && step.phone ? step.phone : step.lines);
  }

  // ----- doing things -----
  function aimCells(cx, cy) {
    if (!powerMode) return [[cx, cy]];
    const pw = powerById(v().me.power);
    const m = { world: world.id };
    if (pw.mech === 'fire' || pw.mech === 'reveal') return patternAt(m, pw.pattern, cx, cy, rot);
    if (pw.mech === 'torpedo' || pw.mech === 'count') { const out = []; const len = rot ? g.h : g.w; for (let t = 0; t < len; t++) { const ax = rot ? cx : t, ay = rot ? t : cy; if (isOpen(g, ax, ay)) out.push([ax, ay]); } return out; }
    return [[cx, cy]];
  }
  function tapFoe(cx, cy) {
    unlock();
    if (x.tapFoe?.(cx, cy)) return;
    if (!myTurn()) { if (!v().over) toast(v().mine ? 'One moment: the last shot is still landing.' : `Wait: it's ${foeName.textContent}'s turn.`); return; }
    cursor = [cx, cy]; hover = null;
    if (tab !== 'foe') return;
    if (powerMode) {
      if (!armed || armed[0] !== cx || armed[1] !== cy) { armed = [cx, cy]; sfx.move(); paintHud(); return; }
      usePower(cx, cy); return;
    }
    if (!canFireAt(v().me.board[idx(g, cx, cy)]) || !isOpen(g, cx, cy)) { sfx.bad(); toast(v().me.board[idx(g, cx, cy)] === K.FADED ? 'You fired there already (the fog hid it).' : 'Already fired there.'); return; }
    if (S.confirm && (!armed || armed[0] !== cx || armed[1] !== cy)) { armed = [cx, cy]; sfx.move(); paintHud(); return; }
    doFire(cx, cy);
  }
  function fireArmed() { if (armed && myTurn()) { if (powerMode) usePower(armed[0], armed[1]); else doFire(armed[0], armed[1]); } }
  function doFire(cx, cy) { armed = null; sfx.fire(); send({ t: 'fire', x: cx, y: cy }); }
  function powerTap() {
    const vv = v();
    // ready, but the last shot is still landing: say so instead of opening the card
    if (vv.mine && vv.me.canPower && !locked && !myTurn() && !vv.over) { toast('One moment: the last shot is still landing.'); return; }
    if (!myTurn() || !vv.me.canPower) { showPower(true); return; }
    togglePower();
  }
  function togglePower() {
    if (!myTurn() || !v().me.canPower) return;
    const pw = powerById(v().me.power);
    if (!needsTarget(pw)) { usePower(0, 0); return; }
    powerMode = !powerMode; armed = null; setTab('foe'); sfx.click(); paintHud();
  }
  function usePower(cx, cy) { powerMode = false; armed = null; sfx.power(); send({ t: 'power', x: cx, y: cy, r: rot }); }
  function send(a) {
    const res = session.act(a);
    if (res && res.ok === false) { sfx.bad(); toast(res.why === 'tried' ? 'Already fired there.' : res.why); }
    paintHud();
  }
  /** A power card in a pop-up, with how far it is from ready. */
  function showPower(mineSide) {
    const vv = v(), side = mineSide ? vv.me : vv.foe;
    const pid = !mineSide && vv.boss ? session.boss?.power : side.power;
    if (!pid) return;
    const ci = !mineSide && vv.boss ? null : chargeInfo(side, vv.rules, perTurn());
    const m = modal(h('div.pause', {}, h('h2', {}, h(`span.plate${mineSide ? '.teal' : '.red'}`, { text: mineSide ? 'Your power' : `${foeName.textContent}'s power` })),
      powerCard(pid, { boss: !mineSide && !!vv.boss, need: ci ? side.need : null }), ci ? h('p', { text: ci.text }) : null, ci ? h('p.chargerule', { text: CHARGE_RULE }) : null,
      btn('Got it', () => m.close(), 'gold')));
  }

  // ----- events coming back: one clear beat each -----
  function play(events, by) {
    session.refresh();
    const now = performance.now();
    let delay = 0;
    let turnChanged = false;
    const myAction = events.some((e) => e.by === session.seat);
    for (const e of events) {
      const mineSide = e.by === session.seat;
      const boardFor = mineSide ? foeBoard : meBoard;
      const at = delay;
      if (e.k === 'shot') {
        stats.shots[e.by]++;
        if (mineSide && !events.some((q) => q.k === 'power')) myShots.push(e.from ? [...e.from] : [e.x, e.y]);
        const good = ['hit', 'sunk', 'dent', 'pop'].includes(e.res);
        if (['hit', 'sunk', 'dent'].includes(e.res)) stats.hits[e.by]++;
        const kind = { sunk: 'sunk', hit: 'hit', dent: 'dent', deflect: 'deflect', pop: 'pop', mine: 'mine' }[e.res] || 'splash';
        if (e.drift && e.from) boardFor.effect('miss', e.from[0], e.from[1], 500, { at: now + at - beat() * 0.4 });
        boardFor.effect(kind, e.x, e.y, e.res === 'sunk' ? 1100 : 800, { at: now + at });
        if (e.res === 'miss') boardFor.effect('miss', e.x, e.y, 700, { at: now + at });
        const word = { hit: ['HIT!', '#ff6a4a'], sunk: ['SUNK!', '#ffd23f'], miss: ['MISS', '#d8f4ff'], dent: ['DENT', '#ffb84f'], deflect: ['BOUNCE', '#9fd8ff'], pop: ['DECOY!', '#e0e0ff'], mine: ['MINE!', '#ff6a4a'] }[e.res];
        if (word) boardFor.effect('float', e.x, e.y, P_().float, { at: now + at + 120, text: word[0], col: word[1] });
        if (e.res === 'sunk') for (const [cx, cy] of e.cells || []) boardFor.effect('sink', cx, cy, 1300, { at: now + at + 60 });
        setTimeout(() => {
          (sfx[e.res === 'pop' ? 'hit' : e.res === 'mine' ? 'hit' : e.res] || sfx.miss)();
          if (e.res === 'hit' || e.res === 'sunk') { vibrate(e.res === 'sunk' ? 60 : 25); if (S.padVibe) pad.rumble?.(); }
          // the captains react: cheer on a hit, flinch when hit, angry when a ship goes down
          const shooter = mineSide ? meSpr : foeSpr, target = mineSide ? foeSpr : meSpr;
          if (e.res === 'sunk') { react(shooter, 'cheer', 1500); react(target, 'angry', 1800); }
          else if (good) { react(shooter, 'cheer', 900); react(target, 'flinch', 700); }
          if (mineSide && !shared) coachSay(e.res === 'sunk' ? 'my-sunk' : good ? 'my-hit' : 'my-miss');
        }, at);
        const drift = e.drift && e.from ? ` (drifted from ${cellName(e.from[0], e.from[1])})` : '';
        const txt = {
          miss: `${who(e.by)} fired at ${cellName(e.x, e.y)}${drift}: miss.`,
          hit: `${who(e.by)} hit something at ${cellName(e.x, e.y)}${drift}!`,
          dent: `${who(e.by)} dented armour at ${cellName(e.x, e.y)}${mineSide || shared ? ': hit it again' : ''}.`,
          sunk: shared ? `${who(e.by)} sank ${who(1 - e.by)}'s ${e.ship}!` : `${who(e.by)} sank ${mineSide ? 'their' : 'your'} ${e.ship}!`,
          deflect: `A shot at ${cellName(e.x, e.y)} bounced off a cloak.`,
          pop: `${who(e.by)} popped a decoy at ${cellName(e.x, e.y)} and ${mineSide && !shared ? 'lose your' : 'loses the'} next turn.`,
          mine: `${who(e.by)} hit a mine at ${cellName(e.x, e.y)}! Turn over.`,
        }[e.res];
        // a sprung trap (mine or decoy) gives the shooter away: one of their ship parts shows to the other side
        const snagTxt = e.snag ? (shared ? `${who(1 - e.by)} spotted a ship part of ${who(e.by)}'s.` : mineSide ? `They spotted one of your ship parts at ${cellName(e.snag[0], e.snag[1])}.` : `You spotted a ship part at ${cellName(e.snag[0], e.snag[1])}: fire there!`) : '';
        if (snagTxt) setTimeout(() => pushLog(snagTxt, 'warn'), at + 200);
        setTimeout(() => { pushLog(txt, e.res === 'sunk' ? 'big' : e.res === 'miss' ? 'dim' : ''); if (e.phase === 2) pushLog(`${session.names[1]} enters phase 2: one more shot a turn!`, 'warn'); }, at + 150);
        delay += e.arc || events.some((q) => q.k === 'power') ? beat() * 0.45 : beat();
      } else if (e.k === 'power') {
        stats.powers[e.by]++;
        const pw = powerById(e.id);
        const result = powerResult(events, { mine: mineSide && !shared, user: shared ? who(e.by) : session.names[e.by] });
        setTimeout(() => {
          sfx.power();
          if (Number.isInteger(e.x) && pw.pattern !== 'single') for (const [cx, cy] of patternAt({ world: world.id }, pw.pattern, e.x, e.y, e.r || 0)) boardFor.effect('fire', cx, cy, 500);
          pushLog(`${who(e.by)} used ${pw.name}!`, 'pw');
        }, at);
        // after the power's shots have landed, say what it did in plain words
        setTimeout(() => { if (result) { pushLog(result, 'pw'); toast(result, Math.max(2600, P_().float * 2.6)); } if (mineSide) coachSay('power-used'); }, at + beat() * (1 + events.filter((q) => q.k === 'shot').length * 0.45));
        if (!mineSide) { react(foeSpr, 'cheer', 900); }
        delay += beat() * 0.6;
      } else if (e.k === 'reveal') {
        for (const [cx, cy] of e.cells) boardFor.effect('reveal', cx, cy, 1100, { at: now + at });
      } else if (e.k === 'count') { /* spelled out by powerResult */ }
      else if (e.k === 'torpedo') { e.path.forEach(([cx, cy], q) => boardFor.effect('fire', cx, cy, 300, { at: now + at + q * 45 })); delay += e.path.length * 45; }
      else if (e.k === 'heal' || e.k === 'regen') { const bd = mineSide ? meBoard : foeBoard; bd.effect('heal', e.x, e.y, 1000, { at: now + at }); setTimeout(() => pushLog(e.k === 'regen' ? `${session.names[e.by]} regrew a cell of ${e.ship} at ${cellName(e.x, e.y)}!` : `${who(e.by)} patched a hole at ${cellName(e.x, e.y)}.`, 'warn'), at); }
      else if (e.k === 'unveil') setTimeout(() => pushLog(shared ? `${who(e.by)}'s hidden ship is back in sight.` : e.by === session.seat ? 'Your hidden ship is visible again.' : 'Their hidden ship is back in sight.', 'dim'), at);
      else if (e.k === 'spawn') setTimeout(() => pushLog(`${session.names[e.by]} hatched a ${e.name}!`, 'warn'), at);
      else if (e.k === 'moved') setTimeout(() => pushLog(`${session.names[e.by]} moved its ${e.name}!`, 'warn'), at);
      else if (e.k === 'warn') { setTimeout(() => { if (S.bossWarn) sfx.warn(); pushLog(`Warning: ${powerById(e.id).name} lands in ${e.turns} turn${e.turns > 1 ? 's' : ''}${S.bossWarn && !isPhone() ? ': the red squares on your grid' : ''}!`, 'warn'); }, at); }
      else if (e.k === 'skip') setTimeout(() => pushLog(shared ? `${who(e.by)} loses this turn (the decoy).` : e.by === session.seat ? 'You lose this turn (the decoy).' : `${session.names[e.by]} loses this turn (the decoy).`, 'warn'), at);
      else if (e.k === 'turn') turnChanged = true;
    }
    busyTill = now + delay + (myAction ? P_().turn : 0);
    paintHud();
    setTimeout(paintHud, delay + 30);
    if (session.over()) {
      locked = true;
      if (['quick', 'campaign', 'boss', 'tutorial'].includes(session.mode)) recordShots(aiHistory, myShots);
      setTimeout(() => { const won = session.winnerIsMe(); (won ? sfx.win : sfx.lose)(); react(meSpr, won ? 'cheer' : 'angry', 0); react(foeSpr, won ? 'angry' : 'cheer', 0); showBanner(); if (won) coachSay('win'); }, delay + 200);
      setTimeout(() => { if (talkingNow()) { const wait = () => (talkingNow() ? setTimeout(wait, 300) : session.finish()); wait(); } else session.finish(); }, delay + 200 + P_().banner * 1.6);
      return;
    }
    if (turnChanged) setTimeout(() => onTurnStart(), delay + P_().turn);
    setTimeout(() => session.afterPlay(), delay + P_().turn + 60);
    void by;
  }
  /**
   * The turn ribbon above the grids (never over them): whose turn, that captain's little portrait,
   * a readable line inside, and your shots left. It slides in when the turn changes.
   */
  let ribbonKey = '';
  function paintRibbon(vv, mine, foeN) {
    const tb = turnBanner({ mine, over: vv.over, won: vv.winner === vv.seat, foeName: foeN, mode: session.mode, turnSeat: vv.turn, shots: vv.shotsLeft });
    const key = `${vv.over}|${vv.winner}|${vv.turn}|${mine}|${tb.big}`;
    const pips = h('span.shots', { 'aria-label': `${mine ? vv.shotsLeft : 0} shots left` }, ...Array.from({ length: Math.min(10, mine && !vv.over ? vv.shotsLeft : 0) }, () => h('i')));
    if (key === ribbonKey && turnBox.firstChild) { turnBox.querySelector('.shots')?.replaceWith(pips); turnBox.querySelector('.rib small').textContent = tb.small; return; }
    ribbonKey = key; timerShown = -1;
    // whose face: the side whose turn it is (on one device: the player whose turn it is)
    const faceSeat = vv.over ? (vv.winner === vv.seat ? 'me' : 'foe') : mine || (shared && vv.turn === session.seat) ? 'me' : 'foe';
    const faceId = faceSeat === 'me' ? vv.me.captain : vv.boss ? `boss-${vv.boss.id}` : vv.foe.captain;
    const tone = vv.over ? (vv.winner === vv.seat || shared ? 'gold' : 'red') : faceSeat === 'me' ? 'teal' : 'red';
    turnBox.replaceChildren(h(`div.rib.${tone}${vv.over ? '.end' : ''}`, { role: 'status' },
      faceId ? h('span.face', {}, head(faceId, isPhone() ? 1 : 2, { flip: faceSeat === 'foe' })) : null,
      h('span.words', {}, h('b', { text: tb.big }), h('small', { text: tb.small })), pips));
  }
  // online turn timer: the seconds left for this shot, in the ribbon
  let timerUntil = 0, timerShown = -1;
  function setTimer(ms) { timerUntil = ms > 0 ? performance.now() + ms : 0; timerShown = -1; turnBox.querySelector('.tmr')?.remove(); }
  function tickTimer() {
    if (!timerUntil || v().over) return;
    const left = Math.max(0, Math.ceil((timerUntil - performance.now()) / 1000));
    let t = turnBox.querySelector('.tmr');
    if (left === timerShown && t) return;
    timerShown = left;
    if (!t) { t = h('span.tmr', { 'aria-label': 'Seconds left for this shot' }, icon('timer'), h('b')); turnBox.querySelector('.rib')?.append(t); }
    t.lastChild.textContent = `${left}s`;
    t.classList.toggle('low', left <= 10);
  }
  /** The ribbon slides in again (a new turn or the end). */
  function showBanner() { ribbonKey = ''; paintHud(); }
  function onTurnStart() {
    paintHud();
    showBanner();
    const vv = v();
    if (!vv.mine) coachSay('their-turn');
    if (!isPhone() || !S.autoSwitch) return;
    if (vv.mine) setTimeout(() => setTab('foe'), P_().banner * 0.6);
    else setTab('me');
  }
  /** The computer's turn: it thinks, its crosshair closes in on your grid, then it fires. */
  function aiTurn(fn) {
    clearTimeout(aiTimer);
    const think = x.think ? x.think() : P_().think;
    aiTimer = setTimeout(() => {
      if (paused || talkingNow() || x.hold?.() || cur.name !== 'battle') { if (cur.name === 'battle') aiTurn(fn); return; }
      fn((a) => {
        // show where it aims before it fires
        const cells = a.t === 'power' && Number.isInteger(a.x) ? (() => { const pw = powerById(v().foe.power || session.boss?.power); return pw && (pw.mech === 'fire' || pw.mech === 'reveal') ? patternAt({ world: world.id }, pw.pattern, a.x, a.y, a.r || 0) : [[a.x, a.y]]; })() : a.t === 'fire' ? [[a.x, a.y]] : [];
        const aim = x.aim ? x.aim() : P_().aim;
        for (const [cx, cy] of cells) meBoard.effect('aim', cx, cy, aim + 150);
        if (a.t === 'power') { const pw = powerById(v().foe.power); if (pw) toast(`${foeName.textContent} uses ${pw.name}!`, aim + 1400); }
        return aim;
      });
    }, think);
  }

  // ----- pause, legend -----
  let paused = false;
  function pause() {
    paused = true;
    const rmode = { boss: 'gauntlet', tutorial: 'quick', practice: 'quick' }[session.mode] || session.mode;
    const m = modal(h('div.pause', {}, h('h2', {}, h('span.plate', { text: 'Paused' })),
      rulesPanel({ mode: rmode, rules: v().rules, S, locked: true, title: 'This match', note: 'Rules stay fixed until the match ends' }),
      btn('Resume', () => m.close(), 'gold'),
      btn('Legend and powers', () => { m.close(); paused = true; legend(() => { paused = false; }); }),
      btn('How to play', () => { m.close(); paused = true; howtoModal(() => { paused = false; }); }),
      btn('Settings', () => { m.close(); paused = true; settingsModal(() => { paused = false; arena.classList.toggle('nocaps', !S.battleCaptains); fit(); }); }),
      btn(session.mode === 'practice' ? 'Leave practice' : 'Give up', () => { m.close(); clearTimeout(aiTimer); session.quit(); }, 'ghost'),
    ), { onClose: () => { paused = false; } });
  }
  /** What every marker means, this world's hazards, and both powers. */
  function legend(onClose = null) {
    const vv = v(), hz = vv.rules.hazards ? hazardsIn(world) : [];
    const mk = (kind) => { const c = h('canvas', { width: 26, height: 26 }); legendSwatch(c, kind, world); return c; };
    // markers on the left, hazards and powers on the right (one under the other on a phone)
    const m = modal(h('div.popexp', {}, h('h2', {}, h('span.plate', { text: 'Legend' })), h('div.legcols', {},
      h('div', {}, h('h3', { text: 'Markers' }), h('div.legend', {}, ...MARKER_LEGEND.map(([k, name, txt]) => h('div.li', {}, mk(k), h('span', {}, h('b', { text: `${name}: ` }), txt))))),
      h('div', {}, h('h3', { text: hz.length ? `Hazards in ${world.name}` : `${world.name}: no hazards` }),
        ...hz.map((k) => h('div.hz', {}, icon(HAZARDS[k].icon, 'huge'), h('p', {}, h('b', { text: `${HAZARDS[k].name}: ` }), HAZARDS[k].text))),
        h('h3', { text: 'Powers' }), vv.me.power ? powerCard(vv.me.power, { compact: true }) : null, (vv.boss ? session.boss?.power : vv.foe.power) ? powerCard(vv.boss ? session.boss.power : vv.foe.power, { compact: true, boss: !!vv.boss }) : null,
        h('p.chargerule', { text: CHARGE_RULE }))),
      btn('Got it', () => m.close(), 'gold')), { onClose, cls: 'wide.leg' });
  }
  /** Hazards explained once, the first time you meet each. */
  function firstSight() {
    if (!S.hints || !v().rules.hazards) return;
    const fresh = hazardsIn(world).filter((k) => firstTime(P, `haz:${k}`));
    if (!fresh.length) return;
    save();
    paused = true;
    const m = modal(h('div.popexp', {}, h('h2', {}, h('span.plate', { text: fresh.length > 1 ? 'New hazards!' : 'New hazard!' })),
      ...fresh.map((k) => h('div.hz', {}, icon(HAZARDS[k].icon, 'huge'), h('p', {}, h('b', { text: `${HAZARDS[k].name}: ` }), HAZARDS[k].text))),
      h('p.hint', { text: 'The ? button at the top shows this again any time.' }),
      btn('Got it', () => m.close(), 'gold')), { onClose: () => { paused = false; } });
  }

  // ----- keys -----
  function keys(e) {
    const k = e.key;
    if (k === 'Escape') { if (powerMode) { powerMode = false; armed = null; paintHud(); return true; } pause(); return true; }
    if (k === 'Tab') { setTab(tab === 'foe' ? 'me' : 'foe'); return true; }
    if (k.startsWith('Arrow')) {
      if (document.activeElement?.closest?.('.controls, header, .powbox') && !e.fromPad) return false;
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
      cursor = [(cursor[0] + d[0] + g.w) % g.w, (cursor[1] + d[1] + g.h) % g.h]; hover = null; armed = null; sfx.move(); return true;
    }
    if (k === 'Enter' || k === ' ') { if (document.activeElement?.tagName === 'BUTTON' && !e.fromPad) return false; if (armed && armed[0] === cursor[0] && armed[1] === cursor[1]) fireArmed(); else tapFoe(cursor[0], cursor[1]); return true; }
    if (k === 'p' || k === 'P') { powerTap(); return true; }
    if (k === 'r' || k === 'R') { rot = 1 - rot; sfx.move(); return true; }
    return x.keys?.(e) || false;
  }

  function frame(t) {
    tickSprites(t);
    tickTimer();
    const vv = v();
    const at = hover || cursor;
    const showFoe = !isPhone() || tab === 'foe', showMe = !isPhone() || tab === 'me';
    const mine = myTurn();
    // data-ready: you may act right now (the last shot has landed); helps the screen checks and assistive tech
    if ((el.dataset.ready === '1') !== mine) el.dataset.ready = mine ? '1' : '';
    let aim = null, aimOk = true;
    if (mine && at) {
      aim = aimCells(at[0], at[1]);
      if (!powerMode) aimOk = isOpen(g, at[0], at[1]) && canFireAt(vv.me.board[idx(g, at[0], at[1])]);
    }
    const common = { t, markers: S.markers, anim: S.anim, speed: S.animSpeed };
    if (showFoe) foeBoard.draw({ ...common, side: 'foe', view: vv, cursor: mine ? (armed || at) : null, aim: mine ? (armed ? aimCells(armed[0], armed[1]) : aim) : null, aimOk, dim: !vv.mine && !vv.over, xray: x.xray?.() || null });
    if (aimTx) {
      const pointing = vv.mine && !vv.over && tab === 'foe' && (hover || armed || document.activeElement === foeCv) ? (armed || at) : null;
      const area = pointing && powerMode ? aimCells(pointing[0], pointing[1]).map(([ax, ay]) => idx(g, ax, ay)) : null;
      aimTx.update(pointing ? idx(g, pointing[0], pointing[1]) : null, area);
    }
    const ra = S.seeAim ? remote.at() : null;
    if (showMe) meBoard.draw({ ...common, side: 'me', view: vv, warn: S.bossWarn && vv.boss?.pending ? vv.boss.pending.cells : null, remote: ra ? { ...ra, style: S.aimStyle, name: foeName.textContent.split(' ')[0] } : null });
  }

  // the result screen that follows shows both fleets in full (local: from the match; online: the server's final state)
  endBoards = { world, seat: session.seat || 0, names: session.names, hotseat: shared, stats, mode: session.mode,
    get: () => (session.final ? finalBoards({ ...session.final(), over: true }) : (v().final || null)) };
  show('battle', el, { world: sceneOf(world, session.rules), frame, keys, calm: true, leave: () => { clearTimeout(aiTimer); aimTx?.stop(); x.leave?.(); } });
  cur.resize = fit;
  requestAnimationFrame(fit);
  pushLog(`${session.names[0]} against ${session.names[1]}${isPhone() ? '' : ` in ${world.name}`}.`);
  if (session.boss) pushLog(`Sink ${session.names[1]}'s flagship to win. Armoured cells take two hits.`, 'warn');
  paintHud();
  setTimeout(() => { firstSight(); coachSay('battle-start'); }, 300);
  return { play, redraw: paintHud, lock: (on) => { locked = on; paintHud(); }, aiTurn, onTurnStart, stats: () => stats, refreshView: () => { session.refresh(); paintHud(); }, log: pushLog, boards: { foe: foeBoard, me: meBoard },
    showAim: (m) => remote.got(m, g.w), stopAim: () => aimTx?.stop(), setTimer };
}
/** A marker drawn on a little water square, for the legend. */
function legendSwatch(c, kind, world) {
  const x = c.getContext('2d'), p = world.pal;
  x.fillStyle = p.grid; x.fillRect(0, 0, 26, 26);
  const R = (a, b, w, hh, col) => { x.fillStyle = col; x.fillRect(a, b, w, hh); };
  if (kind === 'miss') R(10, 10, 6, 6, '#d8f4ff');
  if (kind === 'hit' || kind === 'sunk') { if (kind === 'sunk') R(2, 2, 22, 22, 'rgba(20,10,10,0.45)'); for (let k = 4; k < 21; k += 2) { R(k, k, 3, 3, '#ff4a3a'); R(24 - k, k, 3, 3, '#ff4a3a'); } }
  if (kind === 'seen') { R(5, 5, 16, 2, '#ffd166'); R(5, 19, 16, 2, '#ffd166'); R(5, 5, 2, 16, '#ffd166'); R(19, 5, 2, 16, '#ffd166'); }
  if (kind === 'scan') R(11, 11, 4, 4, 'rgba(255,255,255,0.5)');
  if (kind === 'dent') { R(8, 12, 10, 2, '#ffb84f'); R(12, 8, 2, 10, '#ffb84f'); }
  if (kind === 'shield') { R(5, 5, 16, 2, '#9fd8ff'); R(5, 5, 2, 12, '#9fd8ff'); R(19, 5, 2, 12, '#9fd8ff'); }
  if (kind === 'heal') { R(11, 5, 4, 16, '#5ef2a0'); R(5, 11, 16, 4, '#5ef2a0'); }
}


// =====================================================================
// Results
// =====================================================================
/**
 * The final boards: both grids with every ship shown (wrecks for the sunk, a gold glow for the never found),
 * every shot, mines and decoys. fb: endBoards from the battle. → { boards, side(seat) } or null.
 */
function finalView(fb) {
  const boards = fb.get();
  if (!boards) return null;
  const world = fb.world, made = {};
  /** One board: seat's fleet with the shots fired at it. */
  const side = (seat) => {
    if (made[seat]) return made[seat];
    const b = boards[seat];
    const cv = h('canvas.grid', { 'aria-label': `${fb.names[seat]}'s fleet at the end` }), board = createBoard(cv);
    const lost = b.ships.filter((s) => s.sunk).length, left = b.ships.length - lost;
    const never = b.ships.filter((s) => !s.sunk && s.hp.every((x, k) => x >= s.max[k])).length; // not one hit
    const mine = !fb.hotseat && seat === fb.seat;
    const label = fb.hotseat ? `P${seat + 1}'s fleet` : mine ? 'Your fleet' : 'Their fleet';
    const view = { me: { ...b, ships: b.ships.map((s) => ({ ...s, cloaked: false })), cloak: null, notes: [] } };
    const el = h(`div.fboard.${mine || (fb.hotseat && seat === 0) ? 'me' : 'foe'}`, {}, h('div.gwhead', {}, h(`span.plate${mine || (fb.hotseat && seat === 0) ? '.teal' : '.red'}`, { text: label })),
      h('div.cv', {}, cv),
      h('p.fsum2', { text: `${lost} sunk · ${left ? `${left} still afloat${never ? ` (${never} never found)` : ''}` : 'none left afloat'}` }));
    made[seat] = { el, board, view };
    return made[seat];
  };
  const g = makeGrid(world);
  return {
    boards, side, ar: String((g.h + 0.9) / (g.w + 0.9)),
    fit: () => Object.values(made).forEach((s) => s.board.fit(world, S.labels)),
    draw: (t) => Object.values(made).forEach((s) => { if (s.el.offsetParent !== null) s.board.draw({ side: 'me', t, view: s.view, reveal: true, markers: S.markers, anim: S.anim, speed: S.animSpeed }); }),
  };
}
/**
 * The end of a match: the title, the two captains far left (the other side) and far right (you), each with
 * their own numbers under them, and both final boards between them, as in the battle. Buttons below.
 */
function resultScreen({ won, stats, seats, got = null, tier = null, next = null, again = null, back, hotseat = false, gauntlet = null, online = null }) {
  if (won === null) { back(); return; }
  const winner = hotseat ? stats.winner : won ? 0 : 1;
  const title = hotseat ? `Player ${winner + 1} wins!` : won ? 'Victory!' : 'Defeated';
  const big = isPhone() ? 3 : innerHeight < 860 ? 4 : 5;
  const spr = (id, s) => { const pose = s === winner ? 'cheer' : 'angry'; const c = id && id.startsWith('boss-') ? bossSprite(id.slice(5), big, { pose }) : id ? capSprite(id, big, { pose }) : h('span'); if (c._spr) c._spr.rest = pose; return c; };
  const rewards = [];
  if (got?.captains?.length) rewards.push(`New captains for every mode: ${got.captains.map((c) => captainById(c).name).join(', ')}`);
  if (got?.world) rewards.push(`New world open: ${worldById(got.world).name}`);
  if (got?.marker) rewards.push(`New hit marker style: ${got.marker} (Settings › Look)`);
  if (tier && won && S.bossScaling && !gauntlet) rewards.push(`Boss tier is now ${S.bossStartTier + P.tier}`);
  if (gauntlet !== null) rewards.push(won ? `Gauntlet: ${gauntlet} boss${gauntlet === 1 ? '' : 'es'} down (best ${P.gauntlet.best})` : `Run over after ${gauntlet} boss${gauntlet === 1 ? '' : 'es'} (best ${P.gauntlet.best})`);
  const good = won || hotseat;
  const fb = endBoards; endBoards = null;
  const finals = fb ? finalView(fb) : null;
  // stats are [you, them] (on one device: [player 1, player 2]); boards are by seat
  const meSeat = fb && !hotseat ? fb.seat : 0;
  const nameOf = (k) => { const id = seats[k]; return id?.startsWith?.('boss-') ? bossById(id.slice(5))?.name : captainById(id)?.name || (hotseat ? `Player ${k + 1}` : k ? 'Rival' : 'You'); };
  const sunkBy = (k) => { if (!finals) return null; const theirSeat = hotseat ? 1 - k : k === 0 ? 1 - meSeat : meSeat; return finals.boards[theirSeat].ships.filter((x) => x.sunk).length; };
  const statList = (k) => {
    const aim = stats.shots[k] ? Math.round((stats.hits[k] / stats.shots[k]) * 100) : 0, sunk = sunkBy(k);
    const row = (ic, label, val) => h('li', {}, icon(ic), h('span', { text: label }), h('b', { text: String(val) }));
    return h('ul.cstats', { 'aria-label': `${nameOf(k)}: numbers` }, row('fire', 'Shots', stats.shots[k]), row('blast', 'Hits', stats.hits[k]), row('eye', 'Aim', `${aim}%`),
      row('spark', 'Powers used', stats.powers[k]), sunk === null ? null : row('skull', 'Ships sunk', sunk));
  };
  const capCol = (k, side) => h(`div.rcap.${side}${winner === k ? '.won' : ''}`, {},
    h('div.namep', {}, h(`span.plate${side === 'me' ? '.teal' : '.red'}`, { text: nameOf(k) }), h('span.side2', { text: hotseat ? `Player ${k + 1}` : side === 'me' ? 'You' : online ? 'Rival' : 'Them' })),
    spr(seats[k], k), winner === k ? h('span.crown2', {}, icon('crown'), 'Winner') : null, statList(k));
  // the other side on the left, you on the right (on one device: player 2 left, player 1 right)
  const left = 1, right = 0;
  const boardFor = (k) => (finals ? finals.side(hotseat ? k : k === 0 ? meSeat : 1 - meSeat) : null);
  const bl = boardFor(left), br = boardFor(right);
  const tabs = finals && isPhone() ? h('div.tabs.rtabs', {}, btn(hotseat ? 'P2 fleet' : 'Their fleet', () => pick('foe'), 'tab'), btn(hotseat ? 'P1 fleet' : 'Your fleet', () => pick('me'), 'tab')) : null;
  const goBack = () => back();
  const backB = btn(h('span.lab2', {}, icon('back'), online ? 'Leave room' : 'Back'), goBack, 'ghost');
  backB.dataset.back = '1';
  const buttons = h('div.row.rbtns', {}, next ? btn(next[0], () => next[1](), 'gold') : null, again ? btn(online ? 'Rematch' : 'Play again', () => again(), next ? '' : 'gold') : null, backB);
  buttons.firstChild.dataset.first = '';
  const el = h('div.screen.result', {},
    h('div.rtitle', {}, textCanvas(title, { s: isPhone() ? 4 : innerHeight < 860 ? 5 : 6, col: good ? '#f2c14e' : '#ff7a5e', shadow: good ? '#6a3a12' : '#5a140e', outline: '#24140c' })),
    h(`div.rmain${finals ? '' : '.noboards'}`, {}, capCol(left, 'foe'), tabs, bl ? bl.el : null, br ? br.el : null, capCol(right, 'me')),
    rewards.length ? h('ul.rewards.panel', {}, ...rewards.map((r) => h('li', {}, icon('star'), r))) : null,
    buttons,
    isPhone() ? null : ctl([[['Arrows'], 'Choose', 'dpad'], [['Enter'], 'Select', 'A'], backKeys]),
  );
  if (finals) el.style.setProperty('--ar', finals.ar);
  function pick(t) { el.dataset.tab = t; sfx.move(); requestAnimationFrame(() => finals?.fit()); }
  el.dataset.tab = 'foe';
  show('result', el, { frame: (t) => { tickSprites(t); finals?.draw(t); } });
  if (finals) { cur.resize = finals.fit; requestAnimationFrame(finals.fit); }
}

// =====================================================================
// Settings, how to play, fleet editor
// =====================================================================
function settingRow(d, value, set) {
  // toggles are pixel switches; choices are steppers (arrow, value, arrow): tap steps on, Shift / the left end / Left steps back
  const inner = d.type === 'toggle' ? [h('span.sw2', {}, h('i'), h('b', { text: value ? 'On' : 'Off' }))] : [h('span.arr', {}, icon('tril')), h(`span.vt${choiceLabel(d, value).length > 12 ? '.long' : ''}`, { text: choiceLabel(d, value) }), h('span.arr', {}, icon('trir'))];
  const b = h(`button.val${d.type === 'toggle' ? '.toggle' : ''}`, { type: 'button', 'aria-label': `${d.label}: ${choiceLabel(d, value)}`, on: { click: (e) => {
    const r = b.getBoundingClientRect(), back = e.shiftKey || (d.type !== 'toggle' && e.clientX && e.clientX < r.left + r.width / 3);
    set(nextChoice(d, value, back ? -1 : 1)); sfx.click(); setTimeout(() => document.querySelector(`[data-key="${d.key}"] .val`)?.focus(), 0);
  }, keydown: (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { set(nextChoice(d, value, e.key === 'ArrowLeft' ? -1 : 1)); e.stopPropagation(); e.preventDefault(); setTimeout(() => document.querySelector(`[data-key="${d.key}"] .val`)?.focus(), 0); } } } }, ...inner);
  if (d.type === 'toggle') b.classList.toggle('on', !!value);
  return h('div.setrow', { 'data-key': d.key }, h('div.lab', {}, h('b', { text: d.label }), h('small', { text: d.desc })), b);
}
/** The settings in a few short tabs (each one screen, two columns on a PC). Match rules get their own tab. */
const SET_TABS = [
  ['look', 'eye', 'Look'],
  ['play', 'sound', 'Sound & play'],
  ['help', 'help', 'Help & keys'],
  ['online', 'globe', 'Online'],
  ['campaign', 'crown', 'Campaign'],
  ['rules', 'book', 'Match rules'],
  ['data', 'clear', 'Data'],
];
function settingsBody(onChange) {
  const body = h('div.settings');
  const details = detailsBar(body);
  let tabSel = SET_TABS.some(([id]) => id === settingsBody.last) ? settingsBody.last : 'look';
  let ruleMode = MODES.includes(settingsBody.mode) ? settingsBody.mode : 'quick';
  const setIt = (k, v) => { S[k] = v; save(); applySettings(); onChange?.(); paint(); };
  /** Unlock everything: always at the top, with a key; asks first, and can be turned off again (progress is kept). */
  const setUnlock = (v) => {
    if (!v) { setIt('unlockAll', false); toast('Back to your own progress.'); return; }
    const m = modal(h('div.pause', {}, h('h2', {}, h('span.plate', { text: 'Unlock everything?' })),
      h('div.row', {}, icon('key', 'huge'), h('p', { text: 'Every world, captain, boss fight, Gauntlet marker and mode opens in every mode.' })),
      h('p', { text: 'Your real progress is kept: turn this off any time to see it again.' }),
      btn(h('span.lab2', {}, icon('unlock'), 'Unlock everything'), () => { m.close(); setIt('unlockAll', true); }, 'gold'), btn('Not now', () => m.close(), 'ghost')));
  };
  function paint() {
    settingsBody.last = tabSel; settingsBody.mode = ruleMode;
    const uDef = SETTINGS.find((d) => d.key === 'unlockAll');
    const card = h(`div.unlockcard${S.unlockAll ? '.on' : ''}`, {}, icon(S.unlockAll ? 'unlock' : 'key', 'huge'),
      h('div.lab', {}, h('b', { text: 'Unlock everything' }), h('small', { text: S.unlockAll ? 'Everything is open. Your own progress is kept.' : 'Open every world, captain and boss now. Progress is kept.' })),
      settingRow(uDef, S.unlockAll, setUnlock).querySelector('.val'));
    card.dataset.key = 'unlockAll';
    const tabsRow = h('div.stabs2', { role: 'tablist' }, ...SET_TABS.map(([id, ic, label]) => { const b = btn(h('span.lab2', {}, icon(ic), h('span', { text: label })), () => { tabSel = id; paint(); body.querySelector('.stabs2 .on')?.focus(); }, tabSel === id ? 'tab on' : 'tab'); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', tabSel === id ? 'true' : 'false'); return b; }));
    const cols = SET_LAYOUT[tabSel];
    const content = [];
    if (cols) {
      const row = (key) => {
        const d = SETTINGS.find((x) => x.key === key);
        const dd = d.key === 'markers' ? { ...d, choices: d.choices.filter(([c]) => S.unlockAll || P.markers.includes(c) || c === S.markers) } : d;
        return settingRow(dd, S[d.key], (v) => setIt(d.key, v));
      };
      content.push(h('div.scols', {}, ...cols.map((groups) => h('div.scol', {}, ...groups.flatMap(([title, keys]) => [h('h4', { text: title }), ...keys.map(row)])))));
    } else if (tabSel === 'rules') {
      const r = rulesFor(ruleMode);
      content.push(h('div.modechips', { role: 'group', 'aria-label': 'Which mode' }, ...MODES.map((m) => btn(MODE_NAMES[m], () => { ruleMode = m; paint(); }, ruleMode === m ? 'on tiny' : 'ghost tiny'))),
        h('p.hint', { text: `Each mode keeps its own rules. These are for ${MODE_NAMES[ruleMode]}${ruleMode === 'online' ? ' (when you host)' : ''}; you can also change them on its start screen.` }),
        h('div.setgrid.many', {}, ...MODE_RULES.filter((x) => x.modes.includes(ruleMode)).map((d) => settingRow(d, r[d.key], (v) => { r[d.key] = v; keepRules(ruleMode, r); paint(); }))));
    } else {
      content.push(h('div.setgrid', {}, h('div.setrow', {}, h('div.lab', {}, h('b', { text: 'Wipe progress' }), h('small', { text: 'Forget campaign progress, unlocks, the Gauntlet best, your fleet and all settings on this device.' })),
        btn('Wipe…', () => { const m = modal(h('div.pause', {}, h('h2', { text: 'Wipe everything?' }), h('p', { text: 'This can\'t be undone.' }), btn('Yes, wipe it', () => { wipeProgress(); P = newProgress(); S = cleanSettings({}); applySettings(); m.close(); toast('Wiped.'); paint(); }, 'gold'), btn('No', () => m.close(), 'ghost'))); }, 'ghost'))));
    }
    // on a phone the tabs are one sliding row: keep its place, and the picked tab in view
    const slid = body.querySelector('.stabs2')?.scrollLeft || 0;
    body.replaceChildren(card, h('div.stabwrap', {}, tabsRow, h('div.sbody', {}, ...content)), details);
    const inView = () => { const on = tabsRow.querySelector('.on'); if (!on || tabsRow.scrollWidth <= tabsRow.clientWidth) return; tabsRow.scrollLeft = slid;
      if (on.offsetLeft < tabsRow.scrollLeft || on.offsetLeft + on.offsetWidth > tabsRow.scrollLeft + tabsRow.clientWidth) tabsRow.scrollLeft = on.offsetLeft - (tabsRow.clientWidth - on.offsetWidth) / 2; };
    if (tabsRow.isConnected) inView(); else requestAnimationFrame(inView);
  }
  paint();
  return body;
}
function settingsScreen(back) {
  show('settings', h('div.screen.settingsS', {}, header('Settings', back), settingsBody(),
    ctl([[['Up', 'Down'], 'Choose', 'dpad'], [['Left', 'Right'], 'Change', 'dpad'], [['Enter'], 'Change', 'A'], backKeys], [['Tap', 'Change'], ['Tap left end', 'Step back']])));
}
function settingsModal(onClose) { const m = modal(h('div.setmodal', {}, h('h2', {}, h('span.plate', { text: 'Settings' })), settingsBody(), btn('Done', () => m.close(), 'gold')), { onClose, cls: 'wide.setm' }); }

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
function howtoScreen(back) {
  const seenPowers = [...new Set(CAPTAINS.map((c) => c.power))];
  const showAll = h('div.pgrid');
  const more = btn('Show every captain power', () => { showAll.replaceChildren(...seenPowers.map((p) => powerCard(p))); more.remove(); }, 'ghost');
  show('howto', h('div.screen.howtoS', {}, header('How to play', back),
    h('section', {}, h('h3', { text: 'Learn by playing' }), h('p', { text: 'A short guided battle with Ottoline: place ships, fire, sink, use a power, win.' }), h('div.row', {}, btn(h('span.lab2', {}, icon('ship'), 'Play the tutorial'), () => tutorialStart(() => howtoScreen(back)), 'gold'))),
    h('section', {}, h('h3', { text: 'Hazards' }), ...Object.values(HAZARDS).filter((z, i, a) => a.findIndex((q) => q.text === z.text) === i).map((z) => h('div.popexp', {}, h('div.hz', {}, icon(z.icon, 'huge'), h('p', {}, h('b', { text: `${z.name}: ` }), z.text))))),
    h('section', {}, h('h3', { text: 'Powers' }), h('p', { text: CHARGE_RULE }), powerCard('fishfinder'), powerCard('railtorpedo'), powerCard('inkcloud'), more, showAll),
    howtoBody(),
    ctl([[['Up', 'Down'], 'Scroll'], backKeys])));
}
function howtoModal(onClose) { const m = modal(h('div.setmodal', {}, howtoBody(), btn('Got it', () => m.close(), 'gold')), { onClose }); }

/**
 * The fleet editor: your fleet on top (tap a ship to take it out), then the ships of one world at a time
 * (a strip of world tabs), each as a card with its picture, size and + / -. No long list.
 */
function fleetEditor(back) {
  const fleet = [...P.fleet];
  let wid = worldById(fleetEditor.world) ? fleetEditor.world : WORLDS[0].id;
  const total = () => fleet.reduce((a, id) => a + shipById(id).size, 0);
  const sum = h('div.fsum.panel'), tabs = h('div.ftabs', { role: 'tablist' }), list = h('div.fgrid');
  const keep = () => { P.fleet = [...fleet]; save(); };
  function paint() {
    fleetEditor.world = wid;
    const fits = WORLDS.filter((w) => fleetFits(fleet, openCount(makeGrid(w))));
    sum.replaceChildren(
      h('div.fhead', {}, h('b', { text: `Your fleet: ${fleet.length} ship${fleet.length === 1 ? '' : 's'} · ${total()} cells` }),
        h('small', { text: fleet.length ? `Fits ${fits.length} of ${WORLDS.length} worlds${fits.length < WORLDS.length ? ` (too big for ${WORLDS.length - fits.length})` : ''}. Use it with Rules › Fleet: My own fleet.` : 'Empty: add ships below. Use it with Rules › Fleet: My own fleet.' }),
        fleet.length ? btn('Clear all', () => { fleet.length = 0; keep(); paint(); }, 'ghost tiny') : null),
      h('div.pics', {}, ...(fleet.length ? fleet.map((id, i) => h('button.fs', { type: 'button', title: `Take out ${shipById(id).name}`, 'aria-label': `Take out ${shipById(id).name}`, on: { click: () => { fleet.splice(i, 1); keep(); paint(); } } }, shipPic(id, isPhone() ? 12 : 18, true))) : [h('small', { text: '12 ships at most.' })])));
    tabs.replaceChildren(...WORLDS.map((w, i) => {
      const n = fleet.filter((id) => shipById(id).world === w.id).length;
      const b = h(`button.ftab${w.id === wid ? '.on' : ''}`, { type: 'button', role: 'tab', 'aria-selected': w.id === wid ? 'true' : 'false', title: w.name, on: { click: () => { wid = w.id; sfx.move(); paint(); tabs.querySelector('.ftab.on')?.focus(); } } },
        paintThumb(h('canvas.wthumb', { 'aria-hidden': 'true' }), w, 40, 22), h('span', { text: `${i + 1}. ${w.name}` }), n ? h('i.fcount', { text: String(n) }) : null);
      return b;
    }));
    list.replaceChildren(...FLEET_SHIPS.filter((s) => s.world === wid).map((s) => {
      const n = fleet.filter((x) => x === s.id).length;
      return h(`div.fcard${n ? '.in' : ''}`, {}, h('div.fpic', {}, shipPic(s.id, isPhone() ? 18 : 36, true)),
        h('b', { text: s.name }), h('small.fsize', { text: `${s.size} cell${s.size > 1 ? 's' : ''}` }), h('small.fblurb', { text: s.blurb }),
        h('div.fbtns', {}, btn('-', () => { const i = fleet.lastIndexOf(s.id); if (i >= 0) { fleet.splice(i, 1); keep(); paint(); } }, 'ghost sq'),
          h('span.n', { text: String(n) }),
          btn('+', () => { if (fleet.length >= 12) { toast('12 ships at most.'); return; } fleet.push(s.id); keep(); paint(); }, 'sq')));
    }));
  }
  paint();
  show('fleet', h('div.screen.fleetS', {}, header('Fleet editor', back), sum, tabs, list,
    ctl([[['Arrows'], 'Choose', 'dpad'], [['Enter'], 'Add / remove', 'A'], backKeys], [['+ / -', 'Add or remove'], ['Tap a ship above', 'Take it out']])));
}

// =====================================================================
// The guided first battle, and Practice
// =====================================================================
function tutorialStart(then) {
  const T = TUTORIAL_MATCH, w = worldById(T.world), coach = createCoach();
  const fleet = fleetFor(w.id, T.captain, 0, null);
  const finish = () => { P.tutorial = true; save(); };
  placeScreen.coach = (trig) => { const s = coach.on(trig); if (s) say(T.captain, s.lines); };
  placeScreen({ world: w, fleet, rules: T.rules, captain: T.captain, title: 'Tutorial: hide your fleet', onBack: () => { placeScreen.coach = null; finish(); then(); }, onDone: (places) => {
    placeScreen.coach = null;
    // a gentle first opponent: plain shots only (no mines or tricks while you learn)
    // (it fires at random cells it has not tried and never chases, so a first battle is a win to learn from)
    // A learner must win, and gently: once half of your ships are down, this scripted opponent
    // (the tutorial only, never a real bot) keeps its shots off the rest. Real bots never see your fleet.
    let sess = null;
    const spare = () => {
      const ships = sess?.final?.()?.players[0].ships || [], afloat = ships.filter((s) => !s.sunk);
      return afloat.length <= Math.ceil(ships.length / 2) ? new Set(afloat.flatMap((s) => s.cells.map(([x, y]) => `${x},${y}`))) : new Set();
    };
    const extras = { aiAct: (v, seat, r) => {
      const free = [], keepOff = spare();
      v.me.board.forEach((k, i) => { const x = i % v.w, y = Math.floor(i / v.w); if (canFireAt(k) && isOpen(makeGrid(w), x, y) && !keepOff.has(`${x},${y}`)) free.push([x, y]); });
      if (!free.length) { const c = chooseShot(v, 'easy', r); return c ? { t: 'fire', x: c[0], y: c[1] } : null; }
      const [x, y] = free[Math.floor(r() * free.length)];
      return { t: 'fire', x, y };
    } };
    sess = startLocal({ mode: 'tutorial', world: w, rules: T.rules, coach, extras,
      seats: [{ kind: 'human', captain: T.captain, fleet, places }, { kind: 'ai', captain: T.rival, level: T.level, fleet: [...T.rivalFleet] }],
      onEnd: (won, stats) => { finish(); resultScreen({ won, stats, seats: [T.captain, T.rival], next: ['Continue', then], again: () => tutorialStart(then), back: then }); } });
  } });
}
function practiceStart() {
  import('./practice.js').then((m) => m.practiceScreen(practiceApi())).catch((e) => { console.error(e); toast('Practice could not start.'); });
}
const practiceApi = () => ({ P, S, save, show, header, ctl, startLocal, placeScreen, captainScreen, resultScreen, titleScreen, settingRow, powerCard, icon, toast, modal, btn, h, isPhone, capSprite, rng, seedNow, setupApi: setupApi(), tickSprites, sfx, onResize: (fn) => { cur.resize = fn; } });

/** The invite: a big share button (the phone's share sheet, or copy on a PC), the link itself and its QR code. */
function inviteBox(code) {
  const link = inviteLink(code);
  const qr = h('canvas.qr', { 'aria-label': `QR code of the invite link for room ${code}`, role: 'img' });
  import('./qr.js').then((m) => m.drawQR(qr, link, { scale: isPhone() ? 4 : 5 })).catch(() => qr.remove());
  const label = h('span', { text: 'Share invite link' });
  const field = h('input.inp.linkf', { type: 'text', readonly: true, value: link, 'aria-label': 'Invite link', on: { focus: (e) => e.target.select() } });
  const share = btn(h('span.lab2', {}, icon('globe'), label), async () => {
    const data = { title: 'Salvoverse', text: `Join my Salvoverse room: ${code}`, url: link };
    try { if (navigator.share && isPhone()) { await navigator.share(data); return; } } catch (e) { if (e?.name === 'AbortError') return; }
    let ok = false;
    try { await navigator.clipboard.writeText(link); ok = true; } catch { /* no clipboard here */ }
    if (!ok) { field.select(); try { ok = document.execCommand('copy'); } catch { ok = false; } }
    if (ok) { label.textContent = 'Copied!'; toast('Invite link copied.'); setTimeout(() => { label.textContent = 'Share invite link'; }, 2000); } else toast('Copy the link from the box.');
  }, 'gold big');
  return h('div.invite', {}, share, field, qr, h('small', { text: 'Your friend opens the link (or scans it) and lands in this room.' }));
}

/** Carries on a match kept from before a refresh (Settings › Keep matches after a refresh). */
function resumeMatch(saved) {
  const r = saved.resume, w = worldById(saved.world);
  if (r.kind === 'practice') { import('./practice.js').then((m) => m.practiceResume(practiceApi(), saved)).catch(() => { clearMatch(); titleScreen(); }); return; }
  if (!w) { clearMatch(); titleScreen(); return; }
  const seats = saved.seats.map((x) => ({ ...x }));
  let onEnd = null;
  if (r.kind === 'duel') onEnd = duelEnd(r.i, r.cap, r.rival);
  else if (r.kind === 'cboss') onEnd = campaignBossEnd(r.i, r.cap, r.tier);
  else if (r.kind === 'gauntlet') { run = { ...r.run }; onEnd = gauntletEnd(bossById(r.bossId), r.tier); }
  else if (r.kind === 'quick') onEnd = quickEnd(w, saved.rules, r.cap, r.rival);
  else if (r.kind === 'hotseat') onEnd = hotseatEnd(w, r.rules, seats.map((x) => x.captain));
  if (!onEnd) { clearMatch(); titleScreen(); return; }
  const mode = { duel: 'campaign', cboss: 'boss', gauntlet: 'boss', quick: 'quick', hotseat: 'hotseat' }[r.kind];
  const go = () => startLocal({ mode, world: w, rules: saved.rules, seats, boss: saved.boss, onEnd, resume: r, restore: saved });
  // same device: nobody sees a fleet until the player whose turn it is taps
  if (mode === 'hotseat') hideScreen(`Player ${saved.match.turn + 1}'s turn`, 'Your battle is back. Pass the device, then tap.', go);
  else go();
}
/** At start: a match was going when the page closed. Continue it, or start fresh. */
function offerKeptMatch() {
  const saved = S.keepMatches ? loadMatch() : null;
  if (!saved) return false;
  titleScreen();
  const w = worldById(saved.world), what = { duel: 'a campaign duel', cboss: 'a boss fight', gauntlet: 'a Gauntlet run', quick: 'a quick match', hotseat: 'a same-device match', practice: 'a practice match' }[saved.resume.kind] || 'a match';
  const m = modal(h('div.pause', {}, h('h2', {}, h('span.plate', { text: 'Continue your battle?' })),
    h('p', { text: `You were in ${what}${w ? ` in ${w.name}` : ''} when the page closed.` }),
    btn(h('span.lab2', {}, icon('sword'), 'Continue'), () => { m.close(); resumeMatch(saved); }, 'gold'),
    btn('New game', () => { m.close(); clearMatch(); }, 'ghost')), { onClose: null });
  return true;
}

// =====================================================================
// Online 1v1
// =====================================================================
let net = null;
/**
 * The room before a match: the code and invite on the left, the world as a picture with both players
 * (the other one left, you right), and the rules. The host picks the world and rules; the guest sees
 * them, locked, before pressing Ready. Nothing can change once the match is on (the server refuses).
 * r: the room as the server tells it; link: { send }; leave(): back out of the room.
 */
function lobbyScreen(r, link, leave) {
  const w = worldById(r.world), me = r.seats[r.you], them = r.seats[1 - r.you];
  const rules = r.host ? { ...rulesFor('online'), ...r.rules } : { ...r.rules, fleet: r.fleet ? 'host' : 'world' };
  // the host's fleet choice goes to the server as a list (both sides sail it): my own, or another world's
  const myFleet = () => { const f = rulesFor('online').fleet; return f === 'mine' ? (P.fleet.length ? P.fleet : null) : worldById(f) ? worldById(f).factions[0].fleet : null; };
  const send = (world = r.world) => link.send({ t: 'set', world, rules, fleet: myFleet() });
  const seatText = (x) => (!x ? 'Share the code' : !x.here ? 'Dropped: waiting…' : x.ready ? 'Ready!' : 'Not ready yet');
  const stage = versusStage(setupApi(), { world: w, foe: null, me: null, phone: isPhone(), title: w.name,
    foeName: them ? them.nick || `Player ${2 - r.you}` : 'Waiting for a friend…', foeRole: seatText(them), meName: me?.nick || 'You', meRole: me?.ready ? 'You: ready!' : 'You' });
  const main = h('div.lobbymain', {}, stage,
    r.host ? h('div.wsect', {}, h('h3.sect', {}, icon('map'), 'World (you pick)'), worldStrip({ selected: r.world, onPick: (x) => send(x.id) })) : null,
    r.host ? rulesPanel({ mode: 'online', rules, S, settingRow, sheetTitle: 'Rules: Online 1v1', note: 'Your friend sees these before the match; they stay fixed until it ends.',
      onRule: (k, v) => { P.rules = { ...P.rules, online: { ...rulesFor('online'), [k]: v } }; save(); send(); } })
      : rulesPanel({ mode: 'online', rules, S, locked: true, title: 'Host\'s rules', note: 'Set by the host, fixed for the match' }));
  const ready = btn(h('span.lab2', {}, icon(me?.ready ? 'clear' : 'check'), me?.ready ? 'Not ready' : 'Ready!'), () => link.send({ t: 'ready', on: !me?.ready }), me?.ready ? 'go' : 'gold go');
  ready.dataset.first = '';
  const side = h('div.lobbyside', {},
    h('div.codebox.panel', {}, h('small', { text: 'Room code' }), h('b', { text: r.code }), r.seats.some((x) => !x) ? inviteBox(r.code) : h('p.hint', { text: 'Both seats are taken.' }),
      r.wins.some(Boolean) ? h('p.score', { text: `Score: you ${r.wins[r.you]} – ${r.wins[1 - r.you]} them` }) : null),
    ready);
  const el = h('div.screen.lobby.setup2', {}, header(`Room ${r.code}`, leave), h('div.lobbywrap', {}, side, main),
    ctl([[['Enter'], 'Ready', 'A'], backKeys], [['Ready!', 'When you are set']]));
  show('lobby', el, { world: w, leave: null, frame: tickSprites });
  cur.resize = () => stage._fit();
  requestAnimationFrame(() => stage._fit());
}
function onlineScreen(prefill = '', { join = false, rejoin = null } = {}) {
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
  // an invite link (#join=CODE) goes straight into that room; a refresh mid-room rejoins the same seat
  if (rejoin && server) { toast('Reconnecting…', 4000); connect(`/${rejoin.code}?seat=${rejoin.token}`); }
  else if (join && isCode(prefill) && server) { toast(`Joining room ${prefill}…`); connect(`/${prefill}`); }
  function connect(path) {
    if (!server) { toast('Online play only works on the game\'s own website.'); return; }
    net?.close();
    const room = { meta: null, view: null };
    let session = null, battle = null, placed = false;
    // leaving on purpose forgets the seat (a refresh is not leaving: the seat is kept for this tab)
    net = { link: null, close() { forgetSeat(); this.link?.close(); net = null; } };
    const link = createLink({ base: server, on: {
      msg(m) {
        if (S.keepMatches && (m.t === 'room' || m.t === 'state')) keepSeat(room.meta?.code || m.code, room.meta?.token || m.token);
        if (m.t === 'room') { room.meta = m; route(); }
        else if (m.t === 'state') {
          room.view = m.view;
          if (!session) startBattle();
          session.view = m.view;
          battle.play(m.events, -1);
          battle.setTimer?.(m.view.over ? 0 : m.timer || 0);
        } else if (m.t === 'aim') { if (session && battle) battle.showAim?.(m); } // the other player's pointer
        else if (m.t === 'nope') toast(m.why);
        else if (m.t === 'timeout') toast(m.seat === room.view?.seat ? 'Time ran out: a random shot was fired for you.' : 'Their time ran out: a random shot was fired for them.', 3000);
        else if (m.t === 'left') { toast('The other player left.'); }
        else if (m.t === 'gone') toast('The other player dropped: waiting for them…');
        else if (m.t === 'back') toast('They are back.');
      },
      state(s) { toast(s === 'retrying' ? 'Connection lost: trying again…' : 'Connected again.'); },
      fail(why) { forgetSeat(); toast({ unreachable: navigator.onLine === false ? 'You are offline: online play needs a connection.' : 'Can\'t reach the room server.', tryagain: 'The room server is busy: try again.', lost: 'Lost the connection.', nosuch: 'No room with that code.', full: 'That room is full.', busy: 'That room is already playing.', badcode: 'That code isn\'t right.', replaced: 'This room is open in another tab or window now.', notin: 'You are no longer in that room.', flood: 'Too many messages: the room closed the line.', slow: 'Too many tries: wait a minute, then try again.' }[why] || `Online: ${why}`, 3500); net = null; onlineScreen(); },
    } });
    net.link = link;
    link.open(`${path}${path.includes('?') ? '&' : '?'}nick=${encodeURIComponent(P.nick || '')}`);
    function route() {
      const r = room.meta;
      // the match just ended (or the other player left mid-match): the battle shows the end, then the results and final boards
      if (session && room.view?.over && cur.name === 'battle') return;
      if (r.phase === 'lobby' || (r.phase === 'over' && !session)) { session = null; placed = false; lobby(); }
      else if (r.phase === 'setup' && !placed && cur.name !== 'captains' && cur.name !== 'place') setup();
      else if (r.phase === 'setup' && placed) waiting();
      else if (r.phase === 'over' && session && cur.name === 'battle') { /* the battle screen shows the end, then results */ }
      else if (cur.name === 'lobby') lobby();
    }
    let rulesSent = false;
    function lobby() {
      // a new room starts with the server's plain rules: the host's own saved Online rules go to it once, straight away
      if (room.meta.host && !rulesSent) {
        rulesSent = true;
        const mine = rulesFor('online'), f = mine.fleet;
        link.send({ t: 'set', world: room.meta.world, rules: mine, fleet: f === 'mine' ? (P.fleet.length ? P.fleet : null) : worldById(f) ? worldById(f).factions[0].fleet : null });
      }
      lobbyScreen(room.meta, link, () => { net?.close(); onlineScreen(); });
    }
    function setup() {
      const r = room.meta, rules = r.rules, w = matchWorld(worldById(r.world), rules);
      captainScreen({ world: worldById(r.world), mode: 'online', title: 'Pick your captain', onBack: () => { net?.close(); onlineScreen(); }, onPick: (cap) => {
        // the same cut of the fleet the server makes (rooms/src/room.js roomFleet)
        const fleet = shapeFleet(fleetFor(r.world, cap, r.you, r.fleet), rules, makeGrid(w));
        placeScreen({ world: w, fleet, rules, captain: cap, title: 'Place your fleet', onBack: setup, onDone: (places) => { placed = true; link.send({ t: 'fleet', captain: cap, places }); waiting(); } });
      } });
    }
    function waiting() { show('waiting', h('div.screen.hide', {}, h('div.hidebox', {}, h('h2', { text: 'Fleet sent' }), h('p', { text: 'Waiting for the other captain to place theirs…' }), btn('Leave', () => { net?.close(); onlineScreen(); }, 'ghost')))); }
    function startBattle() {
      const r = room.meta, w = matchWorld(worldById(r.world), r.rules);
      session = {
        mode: 'online', world: w, rules: r.rules, seats: [], boss: null, seat: room.view.seat, view: room.view,
        extras: { sendAim: (m) => link.send(m) },
        // the same captain on both sides (and no nickname): the other one is marked so the log reads clearly
        names: [0, 1].map((s) => { const nk = r.seats[s]?.nick; const c = captainById(s === room.view.seat ? room.view.me.captain : room.view.foe.captain); const same = room.view.me.captain === room.view.foe.captain; return s === room.view.seat ? (c?.name || 'You') : `${c?.name || 'Rival'}${nk ? ` (${nk})` : same ? ' (rival)' : ''}`; }),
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
if (q.get('demo')) import('./demo.js').then((d) => d.runDemo(q.get('demo'), { startLocal, placeScreen, captainScreen, campaignScreen, titleScreen, worldCard, resultScreen, startBoss, settingsScreen, fleetEditor, howtoScreen, onlineScreen, setupScreen, practiceStart, tutorialStart, say, P, S, save, lobbyScreen, gauntletStart, captainsGallery, setEndBoards: (fb) => { endBoards = fb; } })).catch((e) => console.error(e));
else if (parseInvite(location.hash)) { const code = parseInvite(location.hash); try { history.replaceState(null, '', location.pathname + location.search); } catch { /* fine */ } onlineScreen(code, { join: true }); }
else if (S.keepMatches && keptSeat()) onlineScreen('', { rejoin: keptSeat() });
else if (!offerKeptMatch()) titleScreen();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
