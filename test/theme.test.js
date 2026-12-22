// The "sharp pixel RPG" theme (owner to-do 4–8): text is never tiny, and the title fits the window.
// The static checks always run. The window checks open a hidden Chrome (scripts/fit.mjs), so they
// only run when asked: SV_FIT=1 npm test (never in a normal run, to keep the PC light).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const css = readFileSync(new URL('../public/css/style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

test('type scale: body text never under 18 px, pixel headings never under 16 px, at any window size', () => {
  const decl = [...css.matchAll(/--(t-[a-z]+|h-[a-z]+):\s*(\d+)px/g)];
  assert.ok(decl.length >= 10, 'the type scale is declared');
  for (const [, name, px] of decl) assert.ok(Number(px) >= (name.startsWith('h-') ? 16 : 18), `--${name}: ${px}px is too small`);
});

test('no hard-coded font size under 18 px (16 px only for the Silkscreen pixel font)', () => {
  const bad = [];
  for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const body = rule[2];
    for (const m of body.matchAll(/(?:font-size|--fpfont):\s*(\d+(?:\.\d+)?)px/g)) if (Number(m[1]) < 18 && !(Number(m[1]) >= 16 && /var\(--pixel\)/.test(body))) bad.push(`${rule[1].trim()} ${m[0]}`);
    for (const m of body.matchAll(/font:\s*(?:\d+\s+)?(\d+(?:\.\d+)?)px(?:\/[\d.]+)?\s+([^;]+)/g)) if (Number(m[1]) < (/--pixel/.test(m[2]) ? 16 : 18)) bad.push(`${rule[1].trim()} ${m[0]}`);
  }
  assert.deepEqual(bad, []);
});

test('one frame style: no leftover wood or brass skins', () => {
  for (const old of ['--sk-wood', '--sk-brass', 'woodFrame', 'brassFrame']) assert.ok(!css.includes(old), `${old} is still used`);
});

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const live = process.env.SV_FIT === '1' && existsSync(CHROME);

test('title fits with no scroll, settings and practice fit the PC windows, text ≥ 18 px (hidden Chrome)', { skip: !live && 'set SV_FIT=1 to open a hidden Chrome' }, async () => {
  const { checkScreens } = await import('../scripts/fit.mjs');
  const sizes = ['1920x922', '1920x1080', '1366x768', '1280x720', '390x844', '360x640'];
  const pc = sizes.slice(0, 4);
  const jobs = [...sizes.map((s) => `title=@${s}`), ...pc.flatMap((s) => [`settings=demo=settings@${s}`, `practice=demo=practice@${s}`, `battle=demo=battle@${s}`])];
  const res = await checkScreens(jobs);
  for (const r of res) {
    assert.equal(r.scrollY, 0, `${r.name} ${r.size} scrolls ${r.scrollY}px`);
    assert.equal(r.scrollX, 0, `${r.name} ${r.size} scrolls sideways`);
    assert.ok(r.min.vt >= 18 && r.min.silk >= 16, `${r.name} ${r.size}: text ${r.min.vt}/${r.min.silk}px`);
    assert.deepEqual(r.cut, [], `${r.name} ${r.size}: cut text`);
    assert.deepEqual(r.overlaps, [], `${r.name} ${r.size}: overlaps`);
  }
});
