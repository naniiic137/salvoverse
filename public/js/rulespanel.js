// The "Game rules" panel every mode shares: a row of small chips that sum the rules up
// ("2 shots · Powers on · Ships may touch · Hazards on · You start · Normal bot"), and an
// Edit rules sheet with the rules in a few short groups. Each mode keeps its own rules
// (settings.js MODE_RULES); a few game-wide settings that matter for a mode (bot speed,
// campaign difficulty, boss tier…) show in its sheet too. Online: the guest sees the host's
// rules locked. rulesSummary and panelRules are plain logic (tested).

import { MODE_RULES, SETTINGS, choiceLabel } from './settings.js';
import { h, btn, modal } from './ui.js';
import { icon, detailsBar } from './kit.js';
import { worldById } from './data/worlds.js';
import { powerById } from './data/powers.js';
import { paintThumb } from './scenes.js';
import { MECH_INFO } from './explain.js';

/** Game-wide settings shown in a mode's sheet (they are kept with the other settings, not per mode). */
export const PANEL_EXTRAS = {
  campaign: ['campaignLevel', 'aiSpeed'],
  quick: ['aiSpeed'],
  gauntlet: ['bossStartTier', 'bossPhases', 'aiSpeed'],
  hotseat: ['hideScreen'],
  online: [],
};
/** The groups of the sheet: [title, icon, keys]. */
export const RULE_GROUPS = [
  ['Shots', 'fire', ['shots', 'extra', 'first']],
  ['Powers', 'spark', ['powers', 'charge', 'pow0', 'pow1']],
  ['Board', 'grid', ['size', 'scene', 'touch', 'hazards', 'currents', 'wells', 'fog']],
  ['Fleet', 'hammer', ['fleet', 'ships', 'maxSize', 'odd']],
  ['Opponent', 'sword', ['ai', 'campaignLevel', 'aiSpeed', 'bossStartTier', 'bossPhases']],
  ['Time', 'timer', ['timer', 'hideScreen']],
];

/** Every rule a mode's panel can change: { def, scope: 'mode' | 'game' }. */
export function panelRules(mode) {
  const own = MODE_RULES.filter((d) => d.modes.includes(mode)).map((def) => ({ def, scope: 'mode' }));
  const extra = (PANEL_EXTRAS[mode] || []).map((k) => SETTINGS.find((d) => d.key === k)).filter(Boolean).map((def) => ({ def, scope: 'game' }));
  return [...own, ...extra];
}

const two = (mode) => mode === 'hotseat' || mode === 'online';
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
/**
 * The chips that sum up a mode's rules (r: that mode's rules; S: the game settings for the extras).
 * → [{ key, icon, text }], in a fixed order.
 */
export function rulesSummary(mode, r, S = {}) {
  const out = [];
  const add = (key, ic, text) => out.push({ key, icon: ic, text });
  add('shots', 'fire', r.shots === 'fleet' ? 'One shot per ship' : `${r.shots} shot${r.shots === 1 ? '' : 's'} a turn`);
  if (r.extra) add('extra', 'double', 'Extra shot on a hit');
  add('powers', 'spark', !r.powers ? 'Powers off' : r.charge && r.charge !== 'normal' ? `Powers on, ${r.charge} charge` : 'Powers on');
  add('touch', 'ship', r.touch ? 'Ships may touch' : 'Ships need a gap');
  add('hazards', 'current', r.hazards ? 'Hazards on' : 'Hazards off');
  add('first', 'turn', r.first === 'random' ? 'Coin flip starts' : two(mode) ? `Player ${r.first === 1 ? 2 : 1} starts` : r.first === 1 ? 'They start' : 'You start');
  if ('ai' in r) add('ai', 'sword', `${cap(r.ai)} bot`);
  if (mode === 'campaign' && S.campaignLevel) add('campaignLevel', 'sword', S.campaignLevel < 0 ? 'Bots a step easier' : 'Bots a step harder');
  if (mode === 'gauntlet' && S.bossStartTier && S.bossStartTier !== 1) add('bossStartTier', 'crown', `Bosses from tier ${S.bossStartTier}`);
  if ((PANEL_EXTRAS[mode] || []).includes('aiSpeed') && S.aiSpeed !== undefined && S.aiSpeed !== 500) add('aiSpeed', 'timer', `Bot speed: ${choiceLabel(SETTINGS.find((d) => d.key === 'aiSpeed'), S.aiSpeed)}`);
  if ('fleet' in r) add('fleet', 'hammer', r.fleet === 'mine' ? 'My own fleet' : r.fleet === 'host' ? 'The host\'s fleet' : r.fleet && r.fleet !== 'world' ? labelOf('fleet', r.fleet) : 'Faction fleets');
  // full control: a chip only for what differs from the usual
  if (r.size && r.size !== 'world') add('size', 'grid', `${r.size}×${r.size} grid`);
  if (r.scene && r.scene !== 'world') add('scene', 'map', `Scenery: ${labelOf('scene', r.scene)}`);
  if (r.hazards) for (const [k, t] of [['currents', 'No currents'], ['wells', 'No wells'], ['fog', 'No fog']]) if (r[k] === false) add(k, 'current', t);
  if (r.ships && r.ships !== 'all') add('ships', 'ship', `${r.ships} ships`);
  if (r.maxSize) add('maxSize', 'ship', `Ships up to ${r.maxSize} cells`);
  if (r.odd === false) add('odd', 'ship', 'Straight ships only');
  if (r.powers) for (const s of [0, 1]) {
    const v = r[`pow${s}`];
    if (!v || v === 'own') continue;
    const who = two(mode) ? `P${s + 1}` : s ? 'Rival' : 'You';
    add(`pow${s}`, 'spark', `${who}: ${v === 'random' ? 'random power' : labelOf(`pow${s}`, v)}`);
  }
  if (mode === 'online') add('timer', 'timer', r.timer ? `${r.timer} s a shot` : 'No timer');
  return out;
}
const labelOf = (key, v) => { const d = MODE_RULES.find((x) => x.key === key); return d ? choiceLabel(d, v) : String(v); };

/** A long choice as a button with a picture; it opens a pop-up grid of every choice (worlds as scenes, powers with icons). */
function pickRow(def, value, set) {
  const pic = (v) => {
    if (def.pick === 'world' && worldById(v)) return paintThumb(h('canvas.wthumb', { 'aria-hidden': 'true' }), worldById(v), 48, 27);
    if (def.pick === 'power' && powerById(v)) return icon(MECH_INFO[powerById(v).mech].icon, 'big');
    return icon(v === 'random' ? 'help' : v === 'mine' ? 'hammer' : def.pick === 'power' ? 'spark' : 'map', 'big');
  };
  const open = () => {
    const grid = h('div.pkgrid.rpick');
    const m = modal(h('div.pkbox', {}, h('h2', {}, h('span.plate', { text: def.label })), h('p.hint', { text: def.desc }), grid,
      h('div.row', {}, btn('Close', () => m.close(), 'ghost'))), { cls: 'wide' });
    grid.append(...def.choices.map(([v, label]) => h(`button.pkcard${v === value ? '.on' : ''}`, { type: 'button', 'aria-pressed': v === value ? 'true' : 'false',
      title: def.pick === 'power' && powerById(v) ? powerById(v).desc : label, on: { click: () => { m.close(); set(v); } } }, pic(v), h('small', { text: label }))));
    setTimeout(() => grid.querySelector('.pkcard.on')?.focus(), 0);
  };
  const b = h('button.val.pickval', { type: 'button', 'aria-label': `${def.label}: ${choiceLabel(def, value)}`, on: { click: open } }, pic(value), h(`span.vt${choiceLabel(def, value).length > 12 ? '.long' : ''}`, { text: choiceLabel(def, value) }), h('span.arr', {}, icon('trir')));
  return h('div.setrow', { 'data-key': def.key }, h('div.lab', {}, h('b', { text: def.label }), h('small', { text: def.desc })), b);
}

/**
 * The panel: a label, the chips, and Edit rules (or "Set by the host" when locked).
 * o: { mode, rules, S, settingRow, onRule(key, value), onSetting(key, value), locked, title, note }.
 */
export function rulesPanel(o) {
  const el = h('div.rulesbar', { role: 'group', 'aria-label': o.title || 'Game rules' });
  const paint = () => {
    el.replaceChildren(
      h('span.rlab', {}, icon(o.locked ? 'lock' : 'book'), o.title || 'Rules'),
      h('div.rchips', {}, ...rulesSummary(o.mode, o.rules, o.S).map((c) => h('span.rchip', { 'data-key': c.key }, icon(c.icon), c.text))),
      o.locked ? h('small.rlock', { text: o.note || 'Set by the host' }) : btn(h('span.lab2', {}, icon('edit'), 'Edit rules'), () => openSheet(o, paint), 'ghost edit'));
  };
  paint();
  el._paint = paint;
  return el;
}

/** The sheet: the mode's rules in a few groups, two columns on a PC. */
export function openSheet(o, after = null) {
  const body = h('div.rsheet');
  const paint = () => {
    const rows = panelRules(o.mode);
    body.replaceChildren(...RULE_GROUPS.map(([title, ic, keys]) => {
      const mine = rows.filter((x) => keys.includes(x.def.key));
      if (!mine.length) return null;
      return h('div.rgroup', {}, h('h4', {}, icon(ic), title), ...mine.map(({ def, scope }) => (def.pick ? pickRow : o.settingRow)(def, scope === 'mode' ? o.rules[def.key] : o.S[def.key], (v) => {
        if (scope === 'mode') { o.rules[def.key] = v; o.onRule?.(def.key, v); } else { o.S[def.key] = v; o.onSetting?.(def.key, v); }
        paint(); after?.();
      })));
    }).filter(Boolean));
  };
  paint();
  // short labels in the sheet; the row you point at, move to or tap explains itself in the foot line
  const done = btn('Done', () => m.close(), 'gold');
  const m = modal(h('div.popexp.rsheetbox', {}, h('h2', {}, h('span.plate', { text: o.sheetTitle || 'Game rules' })),
    o.note ? h('p.hint', { text: o.note }) : null, body,
    h('div.sheetfoot', {}, detailsBar(body), done)), { cls: 'wide' });
  return m;
}
