// Frame timing of a screen in a hidden (headless) Chrome: how smooth it runs and how busy
// the main thread is. No packages: Chrome's debugging port with Node's own WebSocket.
// The page must already be served (npm start). Nothing is sent anywhere else.
// Usage: node scripts/perf.mjs name=query[@WxH][:ms][%throttle] ...
//   e.g. node scripts/perf.mjs battle=demo=battle@1920x1080:6000 phone=demo=battle@390x844:6000%4
// Prints per job: frames, p50 / p95 / max frame time, long tasks (> 50 ms), main-thread busy %.

import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = Number(process.env.CDP_PORT) || 9741;
const BASE = process.env.BASE || 'http://127.0.0.1:8791/';
const SETTLE = Number(process.env.SETTLE) || 2500;
const jobs = process.argv.slice(2);
const tmp = process.env.TEMP || process.env.TMP || '.';
const profile = process.env.PROFILE || join(tmp, `perf-profile-${process.pid}`);
mkdirSync(profile, { recursive: true });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' });

async function target() {
  for (let i = 0; i < 50; i++) {
    try { const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p = list.find((t) => t.type === 'page'); if (p) return p.webSocketDebuggerUrl; } catch { /* not up yet */ }
    await wait(200);
  }
  throw new Error('chrome did not start');
}

// injected into the page: frame gaps from requestAnimationFrame and long tasks from the observer
const PROBE = `(() => { const f = []; let last = 0, on = true; const lt = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) lt.push(e.duration); }).observe({ type: 'longtask', buffered: false }); } catch {}
  const tick = (t) => { if (last) f.push(t - last); last = t; if (on) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  window.__perf = { stop() { on = false; return { f, lt }; } }; })()`;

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
  };
  const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Performance.enable');
  for (const job of jobs) {
    const m = job.match(/^([\w-]+)=([^@:%]*)(?:@(\d+)x(\d+))?(?::(\d+))?(?:%(\d+))?$/);
    if (!m) { console.log('bad job', job); continue; }
    const [, name, query, w = '1280', h = '800', ms = '5000', thr = '1'] = m;
    const mobile = Number(w) < 760;
    await send('Emulation.setDeviceMetricsOverride', { width: Number(w), height: Number(h), deviceScaleFactor: mobile ? 2 : 1, mobile });
    await send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
    await send('Emulation.setCPUThrottlingRate', { rate: Number(thr) });
    errors.length = 0;
    await send('Page.navigate', { url: `${BASE}?${query}` });
    await wait(SETTLE);
    const before = (await send('Performance.getMetrics')).result.metrics;
    await send('Runtime.evaluate', { expression: PROBE });
    // a trace of every thread (main, compositor, raster, GPU): the drawing work a frame costs, not only the script
    const trace = [];
    const done = new Promise((r) => { const prev = ws.onmessage; ws.onmessage = (e) => { const mm = JSON.parse(e.data); if (mm.method === 'Tracing.dataCollected') trace.push(...mm.params.value); if (mm.method === 'Tracing.tracingComplete') { ws.onmessage = prev; r(); } else prev(e); }; });
    await send('Tracing.start', { categories: 'toplevel,devtools.timeline,disabled-by-default-devtools.timeline', transferMode: 'ReportEvents' });
    const t0 = Date.now();
    await wait(Number(ms));
    await send('Tracing.end');
    await done;
    const res = (await send('Runtime.evaluate', { expression: 'JSON.stringify(window.__perf.stop())', returnByValue: true })).result.result.value;
    const after = (await send('Performance.getMetrics')).result.metrics;
    const names = {}, per = {};
    for (const e of trace) if (e.ph === 'M' && e.name === 'thread_name') names[`${e.pid}:${e.tid}`] = e.args.name;
    for (const e of trace) if (e.ph === 'X' && (e.name === 'ThreadControllerImpl::RunTask' || e.name === 'RunTask') && e.dur) { const n = (names[`${e.pid}:${e.tid}`] || 'other').replace(/\d+$/, ''); per[n] = (per[n] || 0) + e.dur / 1000; }
    // BREAKDOWN=1: where the page's main thread spends it (script, style, layout, paint…)
    if (process.env.BREAKDOWN) {
      const by = {};
      for (const e of trace) if (e.ph === 'X' && e.dur && names[`${e.pid}:${e.tid}`] === 'CrRendererMain' && ['FunctionCall', 'TimerFire', 'FireAnimationFrame', 'UpdateLayoutTree', 'Layout', 'Paint', 'PrePaint', 'Layerize', 'Commit', 'HitTest', 'EventDispatch', 'ParseHTML', 'UpdateLayer', 'CompositeLayers'].includes(e.name)) by[e.name] = (by[e.name] || 0) + e.dur / 1000;
      console.log('   main:', Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / ((Date.now() - t0) / 1000)).toFixed(1)}ms/s`).join(', '));
    }
    const el = (Date.now() - t0) / 1000;
    const get = (arr, k) => arr.find((x) => x.name === k)?.value || 0;
    const busy = ((get(after, 'TaskDuration') - get(before, 'TaskDuration')) / el) * 100;
    const { f, lt } = JSON.parse(res);
    const s = [...f].sort((a, b) => a - b), q = (p) => (s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1) : '-');
    console.log(`${name} ${w}x${h} cpu×${thr}: frames ${f.length} (${(f.length / el).toFixed(0)} fps) p50 ${q(0.5)} p95 ${q(0.95)} max ${q(1)} ms · long tasks ${lt.length} (${lt.length ? Math.max(...lt).toFixed(0) : 0} ms max) · main thread busy ${busy.toFixed(0)}% · threads ${Object.entries(per).filter(([k, v]) => v / el / 10 >= 0.5 && !k.startsWith('GpuVSync')).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / el / 10).toFixed(0)}%`).join(', ')}${errors.length ? ` ERRORS: ${errors.join(' | ')}` : ''}`);
  }
  await send('Emulation.setCPUThrottlingRate', { rate: 1 });
  ws.close();
} finally {
  chrome.kill();
  await wait(800);
  if (!process.env.KEEP_PROFILE) try { rmSync(profile, { recursive: true, force: true }); } catch { /* chrome may hold it a moment */ }
}
