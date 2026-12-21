// The front door to the online rooms. It runs as a Pages Function on the game's own site
// (functions/rooms/[[path]].js), so players only ever talk to the address the game came
// from: the rooms Worker itself has no public address at all (workers_dev = false, no routes).
//   wss://<the game's site>/rooms/new          make a room (the code is made here) and take its first seat
//   wss://<the game's site>/rooms/CODE         join a room (?seat=TOKEN takes back your seat after a drop)
// env.ROOMS is the Durable Object binding to the Room class of the "salvoverse-rooms" Worker.
// Nothing is logged and nothing personal is kept.

import * as R from './room.js';

/** A socket that only says why it can't come in, then closes (the browser can read a message, not an HTTP status). */
export function refuse(why) {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.send(JSON.stringify({ t: 'error', why }));
  server.close(4000, why);
  return new Response(null, { status: 101, webSocket: client });
}

// per instance, in memory only: no address is ever stored. Coming back to your seat after a drop retries
// every 1.5 s, so it gets a wider gate (a made-up seat token only buys the wider gate, never a seat).
const gate = R.createGate(), backGate = R.createGate({ per: 60 });

/**
 * Handles one request to /rooms/... → a Response. o: { random(n) → Uint8Array, now() } (made swappable for the tests).
 */
export async function front(req, env, { random = (n) => crypto.getRandomValues(new Uint8Array(n)), now = () => Date.now(), deny = refuse } = {}) {
  if (!R.originOk(req.headers.get('Origin'))) return new Response('not allowed', { status: 403 });
  if ((req.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') return new Response('websockets only', { status: 426 });
  if (!env?.ROOMS) return deny('unreachable');
  const url = new URL(req.url);
  const seatRaw = url.searchParams.get('seat') || '';
  const back = /^[0-9a-f]{24}$/.test(seatRaw);
  if (!(back ? backGate : gate).allow(req.headers.get('CF-Connecting-IP') || '', now())) return deny('slow');
  const nick = R.cleanNick(url.searchParams.get('nick') || '');
  const m = url.pathname.match(/^\/rooms\/([^/]{1,12})\/?$/);
  if (!m) return new Response('not found', { status: 404 });
  if (m[1] === 'new') {
    for (let i = 0; i < 6; i++) { // a code already in use: try another
      const code = R.makeCode(random(24));
      if (!code) continue;
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      const res = await stub.fetch(new Request(`https://room/${code}?make=1&nick=${encodeURIComponent(nick)}`, req));
      if (res.status !== 409) return res;
    }
    return deny('tryagain');
  }
  const code = m[1].toUpperCase();
  if (!R.isCode(code)) return deny('badcode');
  const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
  return stub.fetch(new Request(`https://room/${code}?seat=${back ? seatRaw : ''}&nick=${encodeURIComponent(nick)}`, req));
}
