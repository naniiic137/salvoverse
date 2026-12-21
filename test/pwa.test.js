// The offline app: the service worker keeps every file the game needs, versions
// match, the page has no inline code (the strict security policy would block it),
// and the icons the manifest names are really there.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const pub = (f) => new URL(`../public/${f}`, import.meta.url);
const sw = readFileSync(pub('sw.js'), 'utf8');
const FILES = JSON.parse(sw.match(/const FILES = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));

test('the service worker keeps every file, and every kept file exists', () => {
  for (const f of FILES) if (f !== './') assert.ok(existsSync(pub(f)), f);
  const js = [...readdirSync(pub('js')).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`), ...readdirSync(pub('js/data')).map((f) => `js/data/${f}`)];
  for (const f of js) assert.ok(FILES.includes(f), `${f} is kept for offline`);
  assert.ok(FILES.includes('css/style.css') && FILES.includes('fonts/silkscreen.woff2'));
});

test('the version shows the same number everywhere', () => {
  const v = readFileSync(pub('js/version.js'), 'utf8').match(/VERSION = '([\d.]+)'/)[1];
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(v, pkg.version);
  assert.match(sw, /const VERSION = 'salvoverse-v\d+'/);
});

test('no inline scripts or styles; strict headers', () => {
  const html = readFileSync(pub('index.html'), 'utf8');
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/);
  assert.doesNotMatch(html, /\sstyle=/);
  assert.doesNotMatch(html, /<style/);
  const headers = readFileSync(pub('_headers'), 'utf8');
  assert.match(headers, /script-src 'self';/);
  assert.match(headers, /style-src 'self';/);
  assert.doesNotMatch(headers, /unsafe-inline|unsafe-eval/);
  for (const f of readdirSync(pub('js'))) if (f.endsWith('.js')) assert.doesNotMatch(readFileSync(pub(`js/${f}`), 'utf8'), /setAttribute\(\s*'style'|\beval\(|new Function\(/, f);
});

test('the manifest icons exist; no outside network addresses in the game', () => {
  const man = JSON.parse(readFileSync(pub('manifest.webmanifest'), 'utf8'));
  for (const i of man.icons) assert.ok(existsSync(pub(i.src)), i.src);
  for (const f of ['index.html', 'css/style.css', ...readdirSync(pub('js')).filter((x) => x.endsWith('.js')).map((x) => `js/${x}`)]) {
    const src = readFileSync(pub(f), 'utf8');
    assert.doesNotMatch(src, /https?:\/\/(?!127\.0\.0\.1|localhost)[a-z0-9.-]+\.[a-z]{2,}/i, `${f} loads nothing from outside`);
  }
});
