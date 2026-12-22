// The Captains gallery lists every captain and every boss with their power in plain words,
// shows the ones not met yet as locked (unless everything is unlocked), and its filters work.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { galleryEntries, filterEntries, POWER_KINDS } from '../public/js/gallery.js';
import { CAPTAINS } from '../public/js/data/captains.js';
import { BOSSES } from '../public/js/data/bosses.js';
import { WORLDS } from '../public/js/data/worlds.js';

test('every captain is in the gallery with world, faction and a power sentence', () => {
  const list = galleryEntries({ kind: 'captain', all: true });
  assert.equal(list.length, CAPTAINS.length);
  assert.deepEqual(new Set(list.map((e) => e.id)), new Set(CAPTAINS.map((c) => c.id)));
  for (const e of list) {
    assert.ok(e.name && e.worldName && e.factionName, e.id);
    assert.ok(e.powerName && e.powerText.length > 10, `${e.id} has a power in words`);
    assert.ok(POWER_KINDS.includes(e.powerKind), e.powerKind);
    assert.ok(Number.isFinite(e.cost) && e.cost > 0, `${e.id}: a charge cost`);
    assert.equal(e.locked, false);
  }
});

test('every boss is in its own tab, with its boss power and flagship', () => {
  const list = galleryEntries({ kind: 'boss', all: true });
  assert.equal(list.length, BOSSES.length);
  for (const e of list) {
    assert.equal(e.powerKind, 'Boss power');
    assert.ok(e.powerText.length > 10 && e.flagship && e.flagship.size >= 10, e.id);
    assert.ok(e.line, 'a taunt');
  }
});

test('locked: captains you have not met and bosses whose world is not open (unless everything is unlocked)', () => {
  const caps = galleryEntries({ kind: 'captain', unlocked: ['ottoline', 'hollis'] });
  assert.deepEqual(caps.filter((e) => !e.locked).map((e) => e.id).sort(), ['hollis', 'ottoline']);
  const bosses = galleryEntries({ kind: 'boss', openWorlds: [WORLDS[0].id] });
  assert.equal(bosses.filter((e) => !e.locked).length, 1);
  assert.ok(galleryEntries({ kind: 'boss', all: true }).every((e) => !e.locked));
});

test('filters: by world, by faction and by power type', () => {
  const list = galleryEntries({ kind: 'captain', all: true });
  const hive = filterEntries(list, { world: 'hivecrown', faction: 'all', type: 'all' });
  assert.equal(hive.length, CAPTAINS.filter((c) => c.world === 'hivecrown').length);
  const one = filterEntries(list, { world: 'hivecrown', faction: 'hive', type: 'all' });
  assert.ok(one.length > 0 && one.every((e) => e.faction === 'hive'));
  for (const k of POWER_KINDS) assert.ok(filterEntries(list, { world: 'all', faction: 'all', type: k }).every((e) => e.powerKind === k));
  assert.equal(filterEntries(list, { world: 'all', faction: 'all', type: 'all' }).length, CAPTAINS.length);
});

test('a captain not met yet shows a clean locked card: "Unknown captain" and its world, never "null" or the real name', async () => {
  const { lockedName } = await import('../public/js/gallery.js');
  const { lockedCaptain } = await import('../public/js/setup.js');
  assert.equal(lockedName('captain'), 'Unknown captain');
  assert.equal(lockedName('boss'), 'Unknown boss');
  for (const c of CAPTAINS) {
    const l = lockedCaptain(c.id), n = WORLDS.findIndex((w) => w.id === c.world) + 1;
    assert.equal(l.name, 'Unknown captain');
    assert.equal(l.short, `World ${n}`);
    for (const s of [l.name, l.short, l.world, l.note]) {
      assert.doesNotMatch(s, /null|undefined|NaN/, c.id);
      assert.ok(!s.includes(c.name) && !s.includes(c.name.split(' ').slice(-1)[0]), `${c.id}: the real name stays hidden`);
    }
    assert.ok(l.note.includes(WORLDS[n - 1].name), 'its world');
  }
});

test('no screen drops a null into the page: every spread list with a null in it is filtered first', async () => {
  // replaceChildren(null) / append(null) write the word "null" on screen (h() skips nulls, the DOM does not)
  const { readFileSync, readdirSync } = await import('node:fs');
  const dir = new URL('../public/js/', import.meta.url);
  const bad = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    for (const m of src.matchAll(/\.(replaceChildren|append|prepend)\(\.\.\./g)) {
      let depth = 0, i = m.index + m[0].length - 4, end = i;
      for (; end < src.length; end++) { if (src[end] === '(') depth++; else if (src[end] === ')' && --depth === 0) break; }
      const body = src.slice(i, end + 1);
      // a null that lands in the list itself: not inside a function body ({…}) nor inside a call like h(…), which skips nulls
      let braces = 0, top = false; const parens = [];
      for (let k = 1; k < body.length - 1; k++) {
        const ch = body[k];
        if (ch === '{') braces++; else if (ch === '}') braces--;
        else if (ch === '(') parens.push(/[\w$]$/.test(body.slice(0, k))); else if (ch === ')') parens.pop();
        else if (body.startsWith('null', k) && !/[\w$]/.test(body[k - 1]) && !/[\w$]/.test(body[k + 4]) && braces === 0 && !parens.includes(true)) top = true;
      }
      if (top && !body.includes(".filter(Boolean)")) bad.push(`${f}: ${body.slice(0, 80)}`);
    }
  }
  assert.deepEqual(bad, []);
});
