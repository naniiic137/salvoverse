// The setup screens, short and visual: the world as a picture, both captains as big portraits with
// their power cards (the other side on the left, you on the right, as in battle), every world as a
// small picture, and the rules as chips with an Edit rules sheet (rulespanel.js). Used by Quick match,
// Same device, the Gauntlet, Practice and the online lobby. main.js hands in what it owns (api).

import { WORLDS, worldById } from './data/worlds.js';
import { captainById } from './data/captains.js';
import { bossById } from './data/bosses.js';
import { powerById } from './data/powers.js';
import { h, btn, modal } from './ui.js';
import { icon, powerCard } from './kit.js';
import { paintThumb } from './scenes.js';
import { MECH_INFO, hazardsIn, HAZARDS } from './explain.js';

export const LEVEL_NAME = { easy: 'Easy', normal: 'Normal', hard: 'Hard', brutal: 'Brutal' };

/** A world as a small picture card: its scene, number, name and hazard icons. */
export function worldTile(w, { on = false, locked = false, onPick, compact = false } = {}) {
  const i = WORLDS.indexOf(w);
  const cv = paintThumb(h('canvas.wthumb', { 'aria-hidden': 'true' }), w, 80, 45);
  const hz = hazardsIn(w);
  const b = h(`button.wtile${on ? '.on' : ''}${locked ? '.locked' : ''}${compact ? '.compact' : ''}`, { type: 'button', 'aria-pressed': on ? 'true' : 'false', 'aria-label': `World ${i + 1}: ${w.name}${locked ? ' (locked)' : ''}`, on: { click: () => onPick?.(w) } },
    h('span.wpic', {}, cv, h('span.wnum', { text: String(i + 1) }), locked ? h('span.wlock', {}, icon('lock')) : null),
    h('b', { text: w.name }),
    h('span.wicons', { title: hz.map((k) => HAZARDS[k].name).join(', ') || 'Open water' }, ...(hz.length ? hz.slice(0, 4).map((k) => icon(HAZARDS[k].icon)) : [h('small', { text: 'Open water' })])));
  return b;
}
/** Every world as a picture, the chosen one lit. lockedFn(i): is world i locked? */
export function worldStrip({ selected, onPick, lockedFn = null, label = 'World' }) {
  const el = h('div.wstrip', { role: 'group', 'aria-label': label });
  const paint = (sel) => {
    el.replaceChildren(...WORLDS.map((w, i) => worldTile(w, { on: w.id === sel, locked: lockedFn ? lockedFn(i) : false, onPick: (x) => { if (lockedFn?.(i)) { onPick(x, true); return; } paint(x.id); onPick(x); } })));
    // a strip in one sliding row (phones, short PC windows): the picked world slides into view
    requestAnimationFrame(() => { const on = el.querySelector('.wtile.on'); if (on && el.scrollWidth > el.clientWidth + 2) el.scrollLeft = Math.max(0, on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2); });
  };
  paint(selected);
  el._paint = paint;
  return el;
}

/** The big picture behind the stage: the world's scene, sized to the stage (repainted on resize). */
function stageScene(el, world) {
  const cv = h('canvas.vbg', { 'aria-hidden': 'true' });
  const fit = () => {
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const k = r.width > 900 ? 5 : r.width > 500 ? 4 : 3;
    paintThumb(cv, world, Math.ceil(r.width / k), Math.ceil(r.height / k));
  };
  cv._fit = fit;
  return cv;
}

/**
 * One captain on the stage: big portrait, name, role, power card and a Change button.
 * who: captain id, 'boss-<id>', 'random', or null (an empty seat). side: 'foe' (left) or 'me' (right).
 */
function vsSide(api, side, who, { role, onChange = null, changeLabel = 'Change', note = null, phone = false, name: nameOver = null, power = null }) {
  const isBoss = typeof who === 'string' && who.startsWith('boss-');
  const c = isBoss ? null : captainById(who), b = isBoss ? bossById(who.slice(5)) : null;
  const size = phone ? 3 : innerHeight < 860 ? 4 : innerHeight < 1000 ? 5 : 6;
  let spr;
  if (b) spr = api.bossSprite(b.id, size, { pose: 'angry' });
  else if (c) spr = api.capSprite(c.id, size, { pose: side === 'me' ? 'wave' : '' });
  else spr = h('div.mystery', { 'aria-hidden': 'true' }, api.capSprite('ottoline', size, { shadow: true }), h('span', { text: '?' }));
  if (spr._spr && side === 'me') spr._spr.rest = 'wave';
  const name = nameOver || (b ? b.name : c ? c.name : who === 'random' ? 'Random rival' : 'Waiting…');
  const pid = power || (b ? b.power : c ? c.power : null);
  const info = h('div.vinfo', {},
    h('div.vname', {}, h(`span.plate${side === 'me' ? '.teal' : '.red'}`, { text: name }), h('small.vrole', { text: role })),
    pid && !phone ? powerCard(pid, { compact: true, boss: !!b }) : null,
    pid && phone ? h('small.vpow', {}, icon(MECH_INFO[powerById(pid).mech].icon), powerById(pid).name) : null,
    !pid && who === 'random' ? h('p.vnote', { text: 'A different captain each time, from this world.' }) : null,
    note ? h('p.vnote', { text: note }) : null,
    onChange ? btn(h('span.lab2', {}, icon('people'), changeLabel), onChange, 'ghost tiny vchange') : null);
  return h(`div.vside.${side}`, {}, h('div.vport', {}, spr), info);
}

/**
 * The versus stage. o: { world, foe, me, foeRole, meRole, onFoe, onMe, title, chips, blurb, phone, foeNote, meNote }.
 * → element with ._fit() (call on resize).
 */
export function versusStage(api, o) {
  const el = h('section.vstage', { 'aria-label': `${o.title || o.world.name}` });
  const bg = stageScene(el, o.world);
  const hz = hazardsIn(o.world);
  const chips = o.chips || [
    h('span.chip2', {}, icon('grid'), `${o.world.grid[0].length}×${o.world.grid.length}`),
    ...(hz.length ? hz.map((k) => h('span.chip2', {}, icon(HAZARDS[k].icon), HAZARDS[k].name)) : [h('span.chip2', { text: 'Open water' })]),
  ];
  el.append(bg,
    h('div.vcap', {}, h('h2', {}, h('span.plate', { text: o.title || o.world.name })), o.blurb === false ? null : h('p.vblurb', { text: o.blurb || o.world.blurb }), h('div.chips', {}, ...chips)),
    h('div.vrow', {},
      vsSide(api, 'foe', o.foe, { role: o.foeRole || 'Opponent', onChange: o.onFoe, phone: o.phone, note: o.foeNote, changeLabel: o.foeChange || 'Change', name: o.foeName, power: o.foePower }),
      h('span.vs', { text: 'VS' }),
      vsSide(api, 'me', o.me, { role: o.meRole || 'You', onChange: o.onMe, phone: o.phone, note: o.meNote, changeLabel: o.meChange || 'Change', name: o.meName, power: o.mePower })));
  el._fit = () => bg._fit();
  return el;
}

/**
 * What a captain not met yet shows instead of a name: never their real name, never "null".
 * → { name: 'Unknown captain', short: 'World 3', world: '3. Gullspire Isles', note }.
 */
export function lockedCaptain(id) {
  const c = captainById(id), w = c ? worldById(c.world) : null, n = w ? WORLDS.indexOf(w) + 1 : 0;
  return { name: 'Unknown captain', short: n ? `World ${n}` : 'Locked', world: w ? `${n}. ${w.name}` : '',
    note: w ? `From ${n}. ${w.name}. Clear world ${n} in the campaign to meet them (or Settings › Unlock everything).` : 'Locked: clear their world in the campaign (or Settings › Unlock everything).' };
}

/**
 * A captain picker in a pop-up: a grid of portraits (locked ones as silhouettes), the picked one big
 * with its power card. o: { ids, sel, random, title, lockedIds, onPick(id), api }.
 */
export function pickCaptain(api, { ids, sel = null, random = false, title = 'Pick a captain', lockedIds = [], onPick }) {
  let cur = sel && (ids.includes(sel) || sel === 'random') ? sel : ids[0];
  const grid = h('div.pkgrid'), detail = h('div.pkdetail');
  const all = random ? ['random', ...ids] : ids;
  const paint = () => {
    grid.replaceChildren(...all.map((id) => {
      const c = captainById(id), locked = lockedIds.includes(id);
      const face = id === 'random' ? h('span.pkq', { text: '?' }) : api.head(id, 2, { shadow: locked });
      const b = h(`button.pkcard${id === cur ? '.on' : ''}${locked ? '.locked' : ''}`, { type: 'button', 'aria-label': id === 'random' ? 'Random rival' : locked ? `${lockedCaptain(id).name}, ${lockedCaptain(id).short} (locked)` : c.name, on: {
        click: () => { if (cur === id && !locked) { m.close(); onPick(id); return; } cur = id; paint(); grid.querySelector('.pkcard.on')?.focus(); },
        focus: () => { if (cur !== id) { cur = id; paintDetail(); grid.querySelectorAll('.pkcard').forEach((x) => x.classList.toggle('on', x === b)); } } } },
        face, h('small', { text: id === 'random' ? 'Random' : locked ? lockedCaptain(id).short : c.name.split(' ').slice(-1)[0] }));
      return b;
    }));
    paintDetail();
  };
  const paintDetail = () => {
    const c = captainById(cur), locked = lockedIds.includes(cur);
    detail.classList.toggle('locked', locked);
    detail.replaceChildren(...(cur === 'random'
      ? [h('div.pkbig', {}, h('span.pkq.big', { text: '?' })), h('h3', { text: 'Random rival' }), h('p', { text: 'A captain from this world, different each match.' })]
      : [h('div.pkbig', {}, api.capSprite(cur, innerWidth < 760 ? 3 : 4, { pose: locked ? '' : 'wave', shadow: locked })), h('h3', { text: locked ? lockedCaptain(cur).name : c.name }),
        h('small', { text: locked ? lockedCaptain(cur).note : c.title }),
        locked ? null : powerCard(c.power, { compact: innerWidth < 760 })]).filter(Boolean),
      btn(h('span.lab2', {}, icon('check'), locked ? 'Locked' : 'Choose'), () => { if (locked) return; m.close(); onPick(cur); }, locked ? 'ghost' : 'gold'));
  };
  paint();
  const m = modal(h('div.pkbox', {}, h('h2', {}, h('span.plate', { text: title })), h('div.pkwrap', {}, grid, detail)), { cls: 'wide' });
  setTimeout(() => grid.querySelector('.pkcard.on')?.focus(), 0);
  return m;
}
