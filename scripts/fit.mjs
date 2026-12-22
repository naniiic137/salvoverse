// Does every screen fit? Opens screens in a hidden (headless) Chrome at the given sizes and
// reports, for each: how far the page scrolls (down and sideways), the smallest text on screen
// (VT323 and Silkscreen apart), text cut short with "…", and buttons, plates or text strips that
// overlap one another. No packages: Chrome's debugging port with Node's own WebSocket. It starts
// its own copy of the local server (any free port). Nothing is sent anywhere else.
// Usage: node scripts/fit.mjs [--shots <folder>] name=query[@WxH][:ms][+bottom] ...
//   e.g. node scripts/fit.mjs title=@1920x922 practice=demo=practice@1366x768+bottom
//   +bottom: scroll the page to the bottom before checking (sticky bars over content).

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';

export const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// runs in the page: what fits and what does not
const PROBE = `(() => {
  const app = document.getElementById('app');
  // the part of an element that can be seen: cut by every scrolling or clipping box round it
  const clip = (el, r) => { let x0 = r.left, y0 = r.top, x1 = r.right, y1 = r.bottom; for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p); if (o.overflowX !== 'visible' || o.overflowY !== 'visible') { const q = p.getBoundingClientRect(); x0 = Math.max(x0, q.left); y0 = Math.max(y0, q.top); x1 = Math.min(x1, q.right); y1 = Math.min(y1, q.bottom); } } return { left: x0, top: y0, right: x1, bottom: y1, width: x1 - x0, height: y1 - y0 }; };
  const vis = (el) => { const r0 = el.getBoundingClientRect(); if (r0.width < 1 || r0.height < 1) return null; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0) return null; const r = clip(el, r0); return r.width < 1 || r.height < 1 ? null : r; };
  const hidden = (el) => el.closest('.sr, [aria-hidden="true"] canvas') || (el.closest('.setrow .lab small, .unlockcard .lab small.sr'));
  const top = [...document.querySelectorAll('.modal-back')].pop() || document.body;
  const scope = (el) => top === document.body || top.contains(el);
  const inView = (r) => r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  const name = (el) => (el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).join('.') : '')) + ' "' + (el.textContent || '').trim().slice(0, 24) + '"';
  const out = { scrollY: Math.max(0, app.scrollHeight - app.clientHeight), scrollX: Math.max(0, document.documentElement.scrollWidth - innerWidth, app.scrollWidth - app.clientWidth), min: { vt: 99, silk: 99 }, small: [], cut: [], overlaps: [] };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  while (w.nextNode()) {
    const t = w.currentNode, el = t.parentElement;
    if (!el || !t.textContent.trim() || seen.has(el) || hidden(el) || !scope(el)) continue;
    seen.add(el);
    const r = vis(el); if (!r || !inView(r)) continue;
    const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize), silk = /Silkscreen/.test(cs.fontFamily.split(',')[0]);
    const k = silk ? 'silk' : 'vt';
    if (fs < out.min[k]) out.min[k] = fs;
    if (fs < (silk ? 16 : 18)) out.small.push(fs + 'px ' + name(el));
    if ((cs.textOverflow === 'ellipsis' || cs.overflowX === 'hidden') && el.scrollWidth > el.clientWidth + 1) out.cut.push(name(el));
  }
  // the battle log shows whole messages only: none may straddle its foot
  const log = document.querySelector('.battle .log');
  if (log && log.scrollTop < 2) { const f = log.getBoundingClientRect().top + log.clientTop + log.clientHeight; for (const p of log.children) { const r = p.getBoundingClientRect(); if (getComputedStyle(p).visibility !== 'hidden' && r.top < f - 1 && r.bottom > f + 1) out.cut.push('log: ' + p.textContent.slice(0, 40)); } }
  const boxes = [...document.querySelectorAll('button:not(.mapnode), .plate, p.hint, .strip, .rchip, .chip2, .details, .vinfo, .ctlbar, header.top')].filter((el) => scope(el) && vis(el) && inView(vis(el)));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.contains(b) || b.contains(a)) continue;
    // floating layers (the cheat panel, a captain's text box) sit over the screen on purpose
    if (a.closest('.cheat, .talk') !== b.closest('.cheat, .talk')) continue;
    const p = vis(a), q = vis(b);
    const ox = Math.min(p.right, q.right) - Math.max(p.left, q.left), oy = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
    if (ox > 4 && oy > 4) out.overlaps.push(name(a) + ' x ' + name(b));
  }
  out.small = out.small.slice(0, 6); out.cut = out.cut.slice(0, 6); out.overlaps = out.overlaps.slice(0, 6);
  return JSON.stringify(out);
})()`;

/** Checks every job; → [{ name, size, scrollY, scrollX, min, small, cut, overlaps, errors }]. */
export async function checkScreens(jobs, { shots = null, port = Number(process.env.CDP_PORT) || 9771 } = {}) {
  const server = await startServer(0, true);
  const base = `http://127.0.0.1:${server.address().port}/`;
  const tmp = process.env.TEMP || process.env.TMP || '.';
  const profile = process.env.PROFILE || join(tmp, `fit-profile-${process.pid}`);
  mkdirSync(profile, { recursive: true });
  if (shots) mkdirSync(shots, { recursive: true });
  const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, 'about:blank'], { stdio: 'ignore' });
  const results = [];
  try {
    let url = null;
    for (let i = 0; i < 60 && !url; i++) {
      try { const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); url = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* not up yet */ }
      if (!url) await wait(200);
    }
    if (!url) throw new Error('chrome did not start');
    const ws = new WebSocket(url);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0;
    const pending = new Map(), errors = [];
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
    };
    const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
    await send('Runtime.enable'); await send('Page.enable');
    for (const job of jobs) {
      const m = job.match(/^([\w-]+)=([^@:+]*)(?:@(\d+)x(\d+))?(?::(\d+))?(\+bottom)?$/);
      if (!m) { results.push({ name: job, bad: true }); continue; }
      const [, name, query, w = '1280', h = '800', ms = '2500', bottom] = m;
      const mobile = Number(w) < 760;
      await send('Emulation.setDeviceMetricsOverride', { width: Number(w), height: Number(h), deviceScaleFactor: mobile ? 2 : 1, mobile });
      await send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
      errors.length = 0;
      await send('Page.navigate', { url: `${base}?${query}` });
      await wait(Number(ms));
      if (bottom) { await send('Runtime.evaluate', { expression: 'document.getElementById("app").scrollTop = 1e6' }); await wait(300); }
      const res = await send('Runtime.evaluate', { expression: PROBE, returnByValue: true });
      const r = JSON.parse(res.result?.result?.value || '{}');
      if (shots) { const shot = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(shots, `${name}-${w}x${h}.png`), Buffer.from(shot.result.data, 'base64')); }
      results.push({ name, size: `${w}x${h}`, ...r, errors: [...errors] });
    }
    ws.close();
  } finally {
    chrome.kill();
    await wait(800);
    server.close();
    if (!process.env.KEEP_PROFILE && !process.env.PROFILE) try { rmSync(profile, { recursive: true, force: true }); } catch { /* chrome may hold it a moment */ }
  }
  return results;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const si = args.indexOf('--shots');
  const shots = si >= 0 ? args.splice(si, 2)[1] : null;
  for (const r of await checkScreens(args, { shots })) {
    if (r.bad) { console.log('bad job', r.name); continue; }
    const flags = [r.scrollY ? `SCROLLS ${r.scrollY}px` : '', r.scrollX ? `SIDEWAYS ${r.scrollX}px` : '', r.small.length ? `SMALL ${r.small.join(' | ')}` : '', r.cut.length ? `CUT ${r.cut.join(' | ')}` : '', r.overlaps.length ? `OVERLAP ${r.overlaps.join(' | ')}` : '', r.errors.length ? `ERRORS ${r.errors.join(' | ')}` : ''].filter(Boolean);
    console.log(`${r.name} ${r.size}: text ≥ ${r.min.vt}px (VT323) / ${r.min.silk}px (Silkscreen)${flags.length ? `\n   ${flags.join('\n   ')}` : ' · fits'}`);
  }
}
