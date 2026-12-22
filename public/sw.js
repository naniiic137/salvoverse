// Offline support. Online: the page and its files come from the network, so
// opening the game always shows the newest version. Offline (or no answer within
// WAIT): the kept copy, and then that page's files come from the kept copy too,
// so a page and its files are always one version. The kept copy is one whole
// version, saved in one go when this file changes.
// Bump VERSION (here AND in js/version.js) with every release. test/pwa.test.js checks FILES.

const VERSION = 'salvoverse-v3';
const WAIT = 3000;
const FILES = ['./', 'index.html', 'css/style.css', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png',
  'js/main.js', 'js/version.js', 'js/rules.js', 'js/ai.js', 'js/boss.js', 'js/board.js', 'js/sprites.js', 'js/audio.js', 'js/ui.js', 'js/net.js', 'js/settings.js', 'js/progress.js', 'js/demo.js', 'js/explain.js', 'js/kit.js', 'js/scenes.js', 'js/shipart.js', 'js/practice.js', 'js/aim.js', 'js/qr.js', 'js/rulespanel.js', 'js/setup.js', 'js/gallery.js', 'js/fleetview.js',
  'js/data/ships.js', 'js/data/worlds.js', 'js/data/captains.js', 'js/data/powers.js', 'js/data/bosses.js',
  'fonts/silkscreen.woff2', 'fonts/vt323.woff2'];
/** A clean copy to keep: a followed redirect (Cloudflare sends /index.html -> / with a 308) can't be served for a page later. */
async function keepable(res) {
  if (!res.redirected) return res;
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers });
}

// Save the whole version or nothing: every file straight from the server (not the browser's own cache).
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const got = await Promise.all(FILES.map(async (f) => {
      const res = await fetch(new Request(f, { cache: 'reload' }));
      if (!res.ok) throw new Error(`${f}: ${res.status}`);
      return [f, await keepable(res)];
    }));
    const cache = await caches.open(VERSION);
    await Promise.all(got.map(([f, res]) => cache.put(f, res)));
    await self.skipWaiting();
  })());
});

// Drop older copies, take over open pages, and tell them which version is here now
// (the page does not act on it yet: an open page keeps running the version it started with).
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
    for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ type: 'sw-version', version: VERSION });
  })());
});

// Pages that were opened from the kept copy: their files come from the kept copy too.
const kept = new Set(), fresh = new Set();
let keptAt = 0; // a browser without resultingClientId: the files of the page it just opened from the kept copy

const scopePath = () => new URL(self.registration.scope).pathname;
/** Is this a visit to the game's page itself (not a file opened on its own)? */
const isPage = (req, url) => req.mode === 'navigate' && (url.pathname === scopePath() || url.pathname === `${scopePath()}index.html`);

async function page(e) {
  const cache = await caches.open(VERSION);
  const copy = await cache.match('./');
  const net = fetch(e.request);
  if (!copy) return net; // nothing kept yet (the first visit): just wait for the network
  const timer = new Promise((ok) => setTimeout(ok, WAIT, null));
  const res = await Promise.race([net.catch(() => null), timer]);
  // a real answer (or the redirect to follow) is the newest page; a server error opens the kept copy
  if (res && (res.ok || res.type === 'opaqueredirect')) { if (e.resultingClientId) fresh.add(e.resultingClientId); return res; }
  net.catch(() => {}); // keeps going in the background; nobody waits for it
  if (e.resultingClientId) kept.add(e.resultingClientId); else keptAt = Date.now();
  return copy;
}

async function file(e) {
  const cache = await caches.open(VERSION);
  const id = e.clientId;
  if (id && !kept.has(id) && !fresh.has(id) && keptAt && Date.now() - keptAt < 15000) kept.add(id);
  if (id && kept.has(id)) return (await cache.match(e.request, { ignoreSearch: true })) || fetch(e.request);
  try {
    return await fetch(e.request);
  } catch {
    return (await cache.match(e.request, { ignoreSearch: true })) || Response.error();
  }
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // only this site's own files: never the room server (online 1v1) or anything else
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || url.protocol === 'ws:' || url.protocol === 'wss:') return;
  e.respondWith(isPage(e.request, url) ? page(e) : file(e));
});
