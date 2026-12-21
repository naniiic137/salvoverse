// Salvoverse's online 1v1 rooms: a Worker and one Durable Object per room code.
//   wss://<this worker>/create        make a room (the code is made here) and take its first seat
//   wss://<this worker>/join/CODE     join a room (?seat=TOKEN takes back your seat after a dropped connection)
// The rules are in room.js (the server holds both fleets and checks every shot). Nothing is logged, and nothing personal is kept.

import { DurableObject } from 'cloudflare:workers';
import * as R from './room.js';

const rnd32 = () => crypto.getRandomValues(new Uint32Array(1))[0];
const makeId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
const makeSeed = () => (rnd32() & 0x7fffffff) || 1;

/** A socket that only says why it can't come in, then closes (the browser can read a message, not an HTTP status). */
function refuse(why) {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.send(JSON.stringify({ t: 'error', why }));
  server.close(4000, why);
  return new Response(null, { status: 101, webSocket: client });
}

// per Worker instance, in memory only: no address is ever stored. Coming back to your seat after a drop
// retries every 1.5 s, so it gets a wider gate (a made-up seat token only buys the wider gate, never a seat).
const gate = R.createGate(), backGate = R.createGate({ per: 60 });

export default {
  async fetch(req, env) {
    if (!R.originOk(req.headers.get('Origin'))) return new Response('not allowed', { status: 403 });
    if ((req.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') return new Response('websockets only', { status: 426 });
    const url = new URL(req.url);
    const back = /^[0-9a-f]{24}$/.test(url.searchParams.get('seat') || '');
    if (!(back ? backGate : gate).allow(req.headers.get('CF-Connecting-IP') || '', Date.now())) return refuse('slow');
    const nick = R.cleanNick(url.searchParams.get('nick') || '');
    if (url.pathname === '/create') {
      for (let i = 0; i < 6; i++) { // a code already in use: try another
        const code = R.makeCode(crypto.getRandomValues(new Uint8Array(24)));
        if (!code) continue;
        const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
        const res = await stub.fetch(new Request(`https://room/${code}?make=1&nick=${encodeURIComponent(nick)}`, req));
        if (res.status !== 409) return res;
      }
      return new Response('busy, try again', { status: 503 });
    }
    const m = url.pathname.match(/^\/join\/([^/]{1,12})$/);
    if (m) {
      const code = m[1].toUpperCase();
      if (!R.isCode(code)) return refuse('badcode');
      const seat = /^[0-9a-f]{24}$/.test(url.searchParams.get('seat') || '') ? url.searchParams.get('seat') : '';
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      return stub.fetch(new Request(`https://room/${code}?seat=${seat}&nick=${encodeURIComponent(nick)}`, req));
    }
    return new Response('not found', { status: 404 });
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.room = undefined; // the room, kept in memory while the object is awake (storage has it too)
    this.limits = new Map(); // socket id → its rate limiter (forgotten when the object sleeps: that's fine)
    // pings are answered without waking the object
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
  }
  async load() { if (this.room === undefined) this.room = (await this.ctx.storage.get('room')) || null; return this.room; }
  async keep() { if (this.room) await this.ctx.storage.put('room', this.room); }
  async schedule() {
    const at = this.room && R.nextAlarm(this.room);
    if (at) await this.ctx.storage.setAlarm(at); else await this.ctx.storage.deleteAlarm();
  }
  /** Sends each { to: seat, msg } to that seat's live socket. */
  deliver(out) {
    for (const { to, msg } of out) {
      const sid = this.room?.seats[to]?.sid;
      for (const ws of this.ctx.getWebSockets(String(to))) {
        if (ws.deserializeAttachment()?.sid !== sid) continue;
        try { ws.send(JSON.stringify(msg)); } catch { /* it just closed */ }
      }
    }
  }
  async fetch(req) {
    const url = new URL(req.url), code = url.pathname.slice(1), now = Date.now();
    let room = await this.load();
    if (url.searchParams.get('make')) {
      if (room) return new Response('taken', { status: 409 });
      room = this.room = R.newRoom(code, now);
    } else if (!room) return refuse('nosuch');
    const res = R.join(room, url.searchParams.get('seat') || '', now, makeId, url.searchParams.get('nick') || '');
    if (res.error) return refuse(res.error);
    // that seat's old socket (a connection that dropped) is replaced
    for (const old of this.ctx.getWebSockets(String(res.seat))) { try { old.close(4001, 'replaced'); } catch { /* gone */ } }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [String(res.seat)]);
    server.serializeAttachment({ seat: res.seat, sid: res.sid });
    await this.keep();
    this.deliver(res.out);
    await this.schedule();
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, raw) {
    const att = ws.deserializeAttachment();
    if (!att) return;
    let lim = this.limits.get(att.sid);
    if (!lim) { lim = R.createLimiter(); this.limits.set(att.sid, lim); }
    const p = R.parse(raw);
    const verdict = lim.take(Date.now(), p.ok ? 1 : 5); // a broken message costs more
    if (verdict === 'close') { try { ws.close(1008, 'too many messages'); } catch { /* gone */ } return; }
    if (verdict === 'drop' || !p.ok) return;
    const room = await this.load();
    if (!room || room.seats[att.seat]?.sid !== att.sid) { try { ws.close(4002, 'not in the room'); } catch { /* gone */ } return; }
    const now = Date.now();
    let out, save;
    if (p.msg.t === 'leave') { out = R.leave(room, att.seat, now); save = true; try { ws.close(1000, 'bye'); } catch { /* gone */ } }
    else ({ out, save } = R.message(room, att.seat, p.msg, now, makeSeed));
    this.deliver(out);
    if (save) { await this.keep(); await this.schedule(); }
  }
  async gone(ws) {
    const att = ws.deserializeAttachment();
    this.limits.delete(att?.sid);
    const room = await this.load();
    if (!att || !room || room.seats[att.seat]?.sid !== att.sid) return; // replaced, or already left
    this.deliver(R.drop(room, att.seat, Date.now()));
    await this.keep(); await this.schedule();
  }
  async webSocketClose(ws) { try { ws.close(1000, 'bye'); } catch { /* already closed */ } await this.gone(ws); }
  async webSocketError(ws) { await this.gone(ws); }
  async alarm() {
    const room = await this.load();
    if (!room) return;
    const now = Date.now();
    const out = R.expire(room, now);
    if (R.ended(room, now)) { this.room = null; await this.ctx.storage.deleteAll(); return; } // nobody for 20 min: the room is gone
    this.deliver(out);
    await this.keep(); await this.schedule();
  }
}
