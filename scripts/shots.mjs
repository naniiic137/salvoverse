// Screenshots of the game in a hidden (headless) Chrome, for checking the look on a
// phone and a PC. Talks to Chrome over its debugging port with Node's own WebSocket
// (no packages). The page must already be served (npm start). Pictures go to OUT.
// Usage: node scripts/shots.mjs <out folder> name=query[@WxH][:ms] ...
//   e.g. node scripts/shots.mjs shots title= battle=demo=battle@390x844:6000

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = Number(process.env.CDP_PORT) || 9751;
const BASE = process.env.BASE || 'http://127.0.0.1:8791/';
const [out, ...jobs] = process.argv.slice(2);
const tmp = process.env.TEMP || process.env.TMP || '.';
const profile = process.env.PROFILE || join(tmp, `shots-profile-${process.pid}`);
mkdirSync(out, { recursive: true });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' });

async function target() {
  for (let i = 0; i < 50; i++) {
    try { const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p = list.find((t) => t.type === 'page'); if (p) return p.webSocketDebuggerUrl; } catch { /* not up yet */ }
    await wait(200);
  }
  throw new Error('chrome did not start');
}

try {
  const ws = new WebSocket(await target());
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value || a.description).join(' '));
  };
  const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  await send('Runtime.enable'); await send('Page.enable');
  for (const job of jobs) {
    const m = job.match(/^([\w-]+)=([^@:]*)(?:@(\d+)x(\d+))?(?::(\d+))?$/);
    if (!m) { console.log('bad job', job); continue; }
    const [, name, query, w = '1280', h = '800', ms = '3500'] = m;
    const mobile = Number(w) < 760;
    await send('Emulation.setDeviceMetricsOverride', { width: Number(w), height: Number(h), deviceScaleFactor: mobile ? 2 : 1, mobile });
    await send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
    errors.length = 0;
    await send('Page.navigate', { url: `${BASE}?${query}` });
    await wait(Number(ms));
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(out, `${name}.png`), Buffer.from(shot.result.data, 'base64'));
    const over = await send('Runtime.evaluate', { expression: 'JSON.stringify({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, aw: document.getElementById("app").scrollWidth})', returnByValue: true });
    console.log(name, `${w}x${h}`, over.result?.result?.value, errors.length ? `ERRORS: ${errors.join(' | ')}` : 'no errors');
  }
  ws.close();
} finally {
  chrome.kill();
  await wait(800);
  // KEEP_PROFILE=1 leaves the throwaway profile where it is (TEMP), for machines where nothing may be deleted
  if (!process.env.KEEP_PROFILE) try { rmSync(profile, { recursive: true, force: true }); } catch { /* chrome may hold it a moment */ }
}
