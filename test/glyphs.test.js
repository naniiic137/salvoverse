// Every character the game shows must exist in its pixel fonts (Silkscreen for labels and
// buttons, VT323 for text): a missing one shows as an empty box. Arrows, pointers and keys are
// drawn as pixel icons instead. Ligatures are off (an 'fl' pair must stay two plain letters),
// and names drawn in the bitmap font (banners, the result title) only use letters it has.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fontChars } from './fontcmap.js';
import { canDraw } from '../public/js/kit.js';
import { CAPTAINS } from '../public/js/data/captains.js';
import { BOSSES } from '../public/js/data/bosses.js';
import { WORLDS } from '../public/js/data/worlds.js';
import { turnBanner } from '../public/js/explain.js';

const pub = (f) => new URL(`../public/${f}`, import.meta.url);
const silk = fontChars(pub('fonts/silkscreen.woff2')), vt = fontChars(pub('fonts/vt323.woff2'));

/** The text inside every string literal of a JS file (quotes and template parts; comments and regexes skipped). */
export function stringsOf(src) {
  const out = [];
  let i = 0, prev = '';
  const esc = () => {
    const c = src[++i];
    if (c === 'u' && src[i + 1] === '{') { const j = src.indexOf('}', i); const cp = parseInt(src.slice(i + 2, j), 16); i = j; return String.fromCodePoint(cp); }
    if (c === 'u') { const cp = parseInt(src.slice(i + 1, i + 5), 16); i += 4; return String.fromCharCode(cp); }
    if (c === 'x') { const cp = parseInt(src.slice(i + 1, i + 3), 16); i += 2; return String.fromCharCode(cp); }
    return { n: '\n', t: '\t', r: '\r', 0: '\0' }[c] ?? c;
  };
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) break; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 2; continue; }
    if (c === '/' && (!prev || '(,=:[!&|?{};+-*%<>~^'.includes(prev) || /\breturn$/.test(src.slice(Math.max(0, i - 8), i).trim()))) {
      // a regular expression: skip it (character classes may hold a slash)
      let cls = false;
      for (i++; i < src.length; i++) { const d = src[i]; if (d === '\\') { i++; continue; } if (d === '[') cls = true; else if (d === ']') cls = false; else if (d === '/' && !cls) break; }
      i++; prev = ')'; continue;
    }
    if (c === '\'' || c === '"') {
      let s = '';
      for (i++; i < src.length && src[i] !== c; i++) s += src[i] === '\\' ? esc() : src[i];
      out.push(s); i++; prev = ')'; continue;
    }
    if (c === '`') {
      let s = '', depth = 0;
      for (i++; i < src.length; i++) {
        const d = src[i];
        if (depth === 0 && d === '`') break;
        if (depth === 0 && d === '\\') { s += esc(); continue; }
        if (depth === 0 && d === '$' && src[i + 1] === '{') { depth = 1; i++; out.push(s); s = ''; continue; }
        if (depth > 0) { if (d === '{') depth++; else if (d === '}') depth--; continue; }
        s += d;
      }
      out.push(s); i++; prev = ')'; continue;
    }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return out;
}

const jsFiles = () => [...readdirSync(pub('js')).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`), ...readdirSync(pub('js/data')).map((f) => `js/data/${f}`)];
const missing = (text, set) => [...new Set([...text].filter((ch) => ch.codePointAt(0) > 31 && !set.has(ch.codePointAt(0))))];

test('the string reader finds strings and skips comments and regexes', () => {
  assert.deepEqual(stringsOf("const a = 'x→y'; // 'not → this'\n/* 'nor this' */ const r = /'[a-z]'/g; const b = `t${a}u`;"), ['x→y', 't', 'u']);
});

test('every character in the game\'s text exists in both pixel fonts', () => {
  const bad = [];
  for (const f of jsFiles()) {
    if (f === 'js/qr.js') continue; // QR data, never shown as text
    for (const s of stringsOf(readFileSync(pub(f), 'utf8'))) {
      const m = [...new Set([...missing(s, silk), ...missing(s, vt)])];
      if (m.length) bad.push(`${f}: ${JSON.stringify(s.slice(0, 60))} → ${m.map((ch) => `U+${ch.codePointAt(0).toString(16).toUpperCase()} ${ch}`).join(', ')}`);
    }
  }
  const html = readFileSync(pub('index.html'), 'utf8').replace(/<[^>]*>/g, ' ');
  for (const ch of missing(html, vt)) bad.push(`index.html: ${ch}`);
  // CSS content: only empty (drawn icons) or characters the fonts have
  for (const [, c] of readFileSync(pub('css/style.css'), 'utf8').matchAll(/content:\s*'([^']*)'/g)) for (const ch of missing(c, silk)) bad.push(`style.css content: ${ch}`);
  assert.deepEqual(bad, []);
});

test('ligatures are off everywhere and arrows are drawn, not typed', () => {
  const css = readFileSync(pub('css/style.css'), 'utf8');
  assert.match(css, /font-variant-ligatures:\s*none/);
  assert.match(css, /'liga' 0/);
  for (const f of jsFiles()) for (const s of stringsOf(readFileSync(pub(f), 'utf8'))) assert.doesNotMatch(s, /[←↑→↓▶◀▼▲✚✓▾▴]/, `${f}: ${s}`);
});

test('names and banners only use letters the bitmap font can draw', () => {
  for (const x of [...CAPTAINS, ...BOSSES, ...WORLDS]) assert.ok(canDraw(x.name), x.name);
  for (const c of CAPTAINS) {
    for (const mode of ['quick', 'hotseat', 'online']) for (const mine of [true, false]) assert.ok(canDraw(turnBanner({ mine, over: false, won: false, foeName: c.name, mode, turnSeat: 1 }).big), c.name);
  }
  for (const won of [true, false]) assert.ok(canDraw(turnBanner({ over: true, won }).big));
  for (const t of ['Victory!', 'Defeated', 'Player 1 wins!', 'Player 2 wins!']) assert.ok(canDraw(t), t);
});
