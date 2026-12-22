// The Captains gallery: every captain of every world (and every boss, in a tab of their own),
// each with a big animated portrait, name, world, faction and their power as a card (a plain
// sentence, an animated diagram of the cells it touches, and its charge cost). Filters by world,
// faction and power type. Captains not met yet show as silhouettes (or all, with Unlock everything).
// galleryEntries is plain logic (tested).

import { WORLDS, worldById } from './data/worlds.js';
import { CAPTAINS } from './data/captains.js';
import { BOSSES } from './data/bosses.js';
import { powerById } from './data/powers.js';
import { shipById } from './data/ships.js';
import { h, btn } from './ui.js';
import { icon, powerCard } from './kit.js';
import { MECH_INFO, powerSentence } from './explain.js';

/** The kinds of power, for the filter (Scout, Attack, Boost, Defence…). */
export const POWER_KINDS = [...new Set(Object.values(MECH_INFO).map((m) => m.kind))];

/**
 * Every captain (kind 'captain') or boss (kind 'boss') with what the gallery shows.
 * unlocked: captain ids you have met; openWorlds: world ids you can sail to (a boss shows once its world is open).
 */
export function galleryEntries({ kind = 'captain', unlocked = [], openWorlds = [], all = false } = {}) {
  const list = kind === 'boss' ? BOSSES : CAPTAINS;
  return list.map((x) => {
    const w = worldById(x.world), pw = powerById(x.power);
    const faction = kind === 'boss' ? w.factions[0] : w.factions.find((f) => f.id === x.faction) || w.factions[0];
    return {
      kind, id: x.id, sprite: kind === 'boss' ? `boss-${x.id}` : x.id, name: x.name, title: x.title, world: w.id, worldName: w.name, worldNo: WORLDS.indexOf(w) + 1,
      faction: faction.id, factionName: faction.name, power: pw.id, powerName: pw.name, powerKind: kind === 'boss' ? 'Boss power' : MECH_INFO[pw.mech].kind,
      powerText: powerSentence(pw), cost: pw.cost ?? null, line: kind === 'boss' ? x.taunt : x.line, flagship: kind === 'boss' ? shipById(x.flagship) : null,
      locked: !all && (kind === 'boss' ? !openWorlds.includes(w.id) : !unlocked.includes(x.id)),
    };
  });
}
/** The name a captain or boss not met yet shows (never their real name, never "null"). */
export const lockedName = (kind) => (kind === 'boss' ? 'Unknown boss' : 'Unknown captain');
/** The entries a filter lets through. f: { world: id | 'all', faction: id | 'all', type: kind | 'all' }. */
export function filterEntries(list, f) {
  return list.filter((e) => (f.world === 'all' || e.world === f.world) && (f.faction === 'all' || e.faction === f.faction) && (f.type === 'all' || e.powerKind === f.type));
}

/**
 * The gallery screen. api: { P, S, show, header, ctl, capSprite, bossSprite, head, isPhone, tickSprites, sfx,
 * unlocked, openWorlds, all, toSettings, back, shipPic, onResize }.
 */
export function galleryScreen(api) {
  const isPhone = api.isPhone;
  const st = { tab: api.P.galleryTab === 'boss' ? 'boss' : 'captain', world: 'all', faction: 'all', type: 'all', sel: null };
  const top = h('div.galtop'), filters = h('div.galfilters'), grid = h('div.galgrid', { role: 'list' }), detail = h('aside.galdetail');
  const entries = () => galleryEntries({ kind: st.tab, unlocked: api.unlocked, openWorlds: api.openWorlds, all: api.all });
  function paint() {
    const all = entries(), list = filterEntries(all, st);
    if (!list.some((e) => e.id === st.sel)) st.sel = list[0]?.id ?? null;
    const met = all.filter((e) => !e.locked).length;
    top.replaceChildren(...[
      h('div.stabs2', { role: 'tablist' }, ...[['captain', 'people', `Captains (${CAPTAINS.length})`], ['boss', 'crown', `Bosses (${BOSSES.length})`]].map(([id, ic, label]) => {
        const b = btn(h('span.lab2', {}, icon(ic), label), () => { st.tab = id; api.P.galleryTab = id; st.world = 'all'; st.faction = 'all'; st.type = 'all'; st.sel = null; api.sfx?.move?.(); paint(); }, st.tab === id ? 'tab on' : 'tab');
        b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', st.tab === id ? 'true' : 'false'); return b;
      })),
      h('span.galcount', { text: api.all ? 'Everything unlocked' : `${met} of ${all.length} met` }),
      api.all ? null : btn(h('span.lab2', {}, icon('key'), 'Unlock all worlds & captains'), () => api.toSettings(), 'ghost tiny unlockbtn')].filter(Boolean));
    const chip = (on, label, fn, extra = null) => btn(extra ? h('span.lab2', {}, extra, label) : label, () => { fn(); api.sfx?.move?.(); paint(); }, on ? 'on tiny' : 'ghost tiny');
    const w = st.world === 'all' ? null : worldById(st.world);
    filters.replaceChildren(...[
      h('div.frow', {}, h('b', { text: 'World' }), chip(st.world === 'all', 'All', () => { st.world = 'all'; st.faction = 'all'; }),
        ...WORLDS.map((x, i) => { const b = chip(st.world === x.id, String(i + 1), () => { st.world = x.id; st.faction = 'all'; }); b.title = x.name; b.setAttribute('aria-label', x.name); return b; })),
      h('div.frow', {}, h('b', { text: st.tab === 'boss' ? 'Power' : 'Power type' }), chip(st.type === 'all', 'All', () => { st.type = 'all'; }),
        ...(st.tab === 'boss' ? [] : POWER_KINDS.map((k) => chip(st.type === k, k, () => { st.type = k; })))),
      w && st.tab === 'captain' && w.factions.length > 1 ? h('div.frow', {}, h('b', { text: 'Faction' }), chip(st.faction === 'all', 'Both', () => { st.faction = 'all'; }), ...w.factions.map((f) => chip(st.faction === f.id, f.name, () => { st.faction = f.id; }))) : null].filter(Boolean));
    grid.replaceChildren(...(list.length ? list.map((e) => {
      const spr = e.kind === 'boss' ? api.bossSprite(e.id, isPhone() ? 2 : 3, { shadow: e.locked }) : api.capSprite(e.id, isPhone() ? 2 : 3, { shadow: e.locked });
      const b = h(`button.galcard${e.id === st.sel ? '.on' : ''}${e.locked ? '.locked' : ''}`, { type: 'button', role: 'listitem', 'aria-label': e.locked ? `Not met yet (world ${e.worldNo})` : `${e.name}, ${e.worldName}`,
        on: { click: () => { st.sel = e.id; api.sfx?.move?.(); paint(); grid.querySelector('.galcard.on')?.focus(); }, focus: () => { if (st.sel !== e.id) { st.sel = e.id; paintDetail(list); grid.querySelectorAll('.galcard').forEach((x) => x.classList.toggle('on', x === b)); } } } },
        h('span.gport', {}, spr), h('b', { text: e.locked ? lockedName(e.kind) : e.name }),
        h('small', {}, e.locked ? icon('lock') : icon(e.kind === 'boss' ? 'crown' : MECH_INFO[powerById(e.power).mech].icon), e.locked ? `World ${e.worldNo}` : e.powerName));
      return b;
    }) : [h('p.hint', { text: 'Nobody here with those filters.' })]));
    paintDetail(list);
  }
  function paintDetail(list) {
    const e = list.find((x) => x.id === st.sel);
    if (!e) { detail.replaceChildren(); return; }
    const big = e.kind === 'boss' ? api.bossSprite(e.id, isPhone() ? 3 : 6, { pose: e.locked ? '' : 'angry', shadow: e.locked }) : api.capSprite(e.id, isPhone() ? 3 : 6, { pose: e.locked ? '' : 'wave', shadow: e.locked });
    if (big._spr && !e.locked) big._spr.rest = e.kind === 'boss' ? '' : 'wave';
    detail.replaceChildren(...[
      h('div.gstage', {}, big, e.kind === 'boss' && !e.locked ? h('div.gflag', {}, api.shipPic(e.flagship.id, isPhone() ? 10 : 14, true)) : null),
      h('h3', {}, h(`span.plate${e.kind === 'boss' ? '.red' : ''}`, { text: e.locked ? lockedName(e.kind) : e.name })),
      h('p.title2', { text: e.locked ? (e.kind === 'boss' ? 'A boss you have not reached yet.' : 'A captain you have not met yet.') : e.title }),
      h('div.chips', {}, h('span.chip2', {}, icon('map'), `${e.worldNo}. ${e.worldName}`), h('span.chip2', {}, icon(e.kind === 'boss' ? 'crown' : 'people'), e.kind === 'boss' ? `Boss of ${e.factionName}` : e.factionName)),
      e.locked ? null : h('p.quote', { text: `“${e.line}”` }),
      e.locked ? h('p.note', {}, `Clear world ${e.worldNo - (e.kind === 'boss' ? 1 : 0) || 1} in the campaign to ${e.kind === 'boss' ? 'reach' : 'meet'} them, or unlock everything in Settings.`)
        : powerCard(e.power, { boss: e.kind === 'boss', need: e.cost }),
      e.locked && !api.all ? btn(h('span.lab2', {}, icon('key'), 'Unlock everything (Settings)'), () => api.toSettings(), 'ghost') : null,
      e.kind === 'boss' && !e.locked ? h('p.hint', { text: `Flagship: ${e.flagship.name}, ${e.flagship.size} cells.` }) : null,
    ].filter(Boolean));
  }
  paint();
  const el = h('div.screen.galleryS', {}, api.header('Captains', api.back), top, filters, h('div.galwrap', {}, grid, detail),
    api.ctl([[['Arrows'], 'Look', 'dpad'], [['Enter'], 'Show', 'A'], [['Esc'], 'Back', 'B']], [['Tap', 'Show']]));
  api.show('gallery', el, { frame: api.tickSprites });
}
