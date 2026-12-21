// The "Game rules" panel every mode shares: a row of small chips that sum the rules up
// ("2 shots · Powers on · Ships may touch · Hazards on · You start · Normal bot"), and an
// Edit rules sheet with the rules in a few short groups. Each mode keeps its own rules
// (settings.js MODE_RULES); a few game-wide settings that matter for a mode (bot speed,
// campaign difficulty, boss tier…) show in its sheet too. Online: the guest sees the host's
// rules locked. rulesSummary and panelRules are plain logic (tested).

import { MODE_RULES, SETTINGS, choiceLabel } from './settings.js';
import { h, btn, modal } from './ui.js';
import { icon } from './kit.js';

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
  ['Shots', 'fire', ['shots', 'extra']],
  ['Powers', 'spark', ['powers', 'charge']],
  ['Board', 'grid', ['touch', 'hazards', 'first']],
  ['Opponent', 'sword', ['ai', 'campaignLevel', 'aiSpeed', 'bossStartTier', 'bossPhases']],
  ['Fleet and time', 'hammer', ['fleet', 'timer', 'hideScreen']],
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
  if ('fleet' in r) add('fleet', 'hammer', r.fleet === 'mine' ? 'My own fleet' : 'Faction fleets');
  if (mode === 'online') add('timer', 'timer', r.timer ? `${r.timer} s a shot` : 'No timer');
  return out;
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
      return h('div.rgroup', {}, h('h4', {}, icon(ic), title), ...mine.map(({ def, scope }) => o.settingRow(def, scope === 'mode' ? o.rules[def.key] : o.S[def.key], (v) => {
        if (scope === 'mode') { o.rules[def.key] = v; o.onRule?.(def.key, v); } else { o.S[def.key] = v; o.onSetting?.(def.key, v); }
        paint(); after?.();
      })));
    }).filter(Boolean));
  };
  paint();
  const m = modal(h('div.popexp.rsheetbox', {}, h('h2', {}, h('span.plate', { text: o.sheetTitle || 'Game rules' })),
    o.note ? h('p.hint', { text: o.note }) : null, body,
    h('div.row', {}, btn('Done', () => m.close(), 'gold'))), { cls: 'wide' });
  return m;
}
