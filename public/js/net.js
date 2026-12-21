// Online 1v1, the plain parts: where the rooms are, room codes and the connection
// with its reconnecting. The screens are in main.js.
//
// The rooms live on the game's own site (wss://<site>/rooms/...: a Pages Function hands the
// socket to the room server), so the game never talks to any other address.

/** The rooms' address on the site the game came from (ws:// on the PC, wss:// when published). */
export function serverFor(loc = globalThis.location) {
  if (!loc?.host || !/^https?:$/.test(loc.protocol || '')) return '';
  return `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}/rooms`;
}

const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** A typed code, cleaned: capitals, look-alike letters fixed (O→0 is not in the set, so O stays out). */
export function cleanCode(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').split('').filter((c) => ALPHA.includes(c)).join('').slice(0, 5);
}
export const isCode = (s) => /^[A-HJKMNP-Z2-9]{5}$/.test(s);

/**
 * The connection to the room server. on: { msg(m), state('retrying'|'open'), fail(why) }.
 * It pings, notices a dead line, and comes back to the same seat after a drop (for retryFor ms).
 */
export function createLink({ base, on, WS = globalThis.WebSocket, now = () => Date.now(), timers = globalThis, retryFor = 40000, pingEvery = 4000, deadAfter = 9000 }) {
  let ws = null, path = '', token = '', code = '', opened = false, done = false, droppedAt = 0, heard = 0, tick = null, retry = null;
  const stopTimers = () => { if (tick) timers.clearInterval(tick); if (retry) timers.clearTimeout(retry); tick = null; retry = null; };
  const quit = (why) => { if (done) return; done = true; stopTimers(); detach(); on.fail?.(why); };
  function detach() { if (!ws) return; const w = ws; ws = null; w.onopen = w.onmessage = w.onclose = w.onerror = null; try { w.close(); } catch { /* gone */ } }
  function connect() {
    if (done) return;
    const url = base + (token && code ? `/${code}?seat=${token}` : path);
    let w;
    try { w = new WS(url); } catch { dropped(); return; }
    ws = w;
    w.onopen = () => { heard = now(); };
    w.onmessage = (e) => {
      heard = now();
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (!m || typeof m !== 'object' || m.t === 'pong') return;
      if (m.t === 'error') { quit(String(m.why || 'error')); return; }
      if (m.t === 'room') {
        if (typeof m.token === 'string' && m.token) token = m.token;
        if (typeof m.code === 'string') code = m.code;
        const back = opened && droppedAt;
        opened = true; droppedAt = 0;
        if (back) on.state?.('open');
      }
      on.msg?.(m);
    };
    // 4001: this seat was taken over by another tab (coming back would only steal it back, again and again);
    // 4002: no longer in the room; 1008: too many messages. None of these is worth reconnecting for.
    w.onclose = (e) => {
      if (ws !== w) return;
      const why = { 4001: 'replaced', 4002: 'notin', 1008: 'flood' }[e?.code];
      if (why) quit(why); else dropped();
    };
    w.onerror = () => { /* onclose follows */ };
    if (!tick) tick = timers.setInterval(() => {
      if (!ws || done) return;
      if (ws.readyState === 1) { try { ws.send('{"t":"ping"}'); } catch { /* closing */ } }
      if (opened && !droppedAt && now() - heard > deadAfter) dropped(); // nothing heard for a while: the line is dead
    }, pingEvery);
  }
  function dropped() {
    detach();
    if (done) return;
    if (!opened) { quit('unreachable'); return; }
    if (!droppedAt) { droppedAt = now(); on.state?.('retrying'); }
    if (now() - droppedAt >= retryFor) { quit('lost'); return; }
    retry = timers.setTimeout(() => { retry = null; connect(); }, 1500);
  }
  return {
    open(p) { path = p; done = false; opened = false; token = ''; code = ''; connect(); },
    send(m) { if (ws && ws.readyState === 1 && !droppedAt) { try { ws.send(JSON.stringify(m)); return true; } catch { return false; } } return false; },
    /** You leave: say so, then close (no reconnecting). */
    close() { if (done) return; if (ws && ws.readyState === 1) { try { ws.send('{"t":"leave"}'); } catch { /* closing */ } } done = true; stopTimers(); detach(); },
    get up() { return !!ws && ws.readyState === 1 && opened && !droppedAt; },
    get retrying() { return !!droppedAt && !done; },
    get code() { return code; },
  };
}

// ---------- invite links: https://<site>/#join=ABCDE (a fragment, so the code never reaches any server's logs) ----------
/** The invite link for a room, on the site the game came from. */
export function inviteLink(code, loc = globalThis.location) {
  // the game's own address (no other site is ever named in the code)
  const base = loc?.origin && loc.origin !== 'null' ? `${loc.origin}${loc.pathname || '/'}` : String(loc?.href || '').split('#')[0];
  return `${base}#join=${cleanCode(code)}`;
}
/** The room code in an opened link's fragment (#join=ABCDE, or the older #room=ABCDE), or '' when there is none. */
export function parseInvite(hash = '') {
  const m = /^#(?:join|room)=([^&]*)/i.exec(String(hash));
  const raw = m ? m[1] : '';
  const code = /^[A-Za-z0-9]{5}$/.test(raw) ? cleanCode(raw) : '';
  return isCode(code) ? code : '';
}

// ---------- your seat, kept for this tab only (a refresh rejoins it within the server's grace time) ----------
const SEAT_KEY = 'salvoverse.seat';
const SEAT_MAX_MS = 30 * 60 * 1000;
export function keepSeat(code, token, store = globalThis.sessionStorage, now = Date.now()) {
  if (!isCode(code) || !/^[0-9a-f]{24}$/.test(token || '')) return;
  try { store.setItem(SEAT_KEY, JSON.stringify({ code, token, at: now })); } catch { /* private mode: no rejoin */ }
}
/** The kept seat → { code, token }, or null (none, broken, or too old). */
export function keptSeat(store = globalThis.sessionStorage, now = Date.now()) {
  try {
    const s = JSON.parse(store.getItem(SEAT_KEY) || 'null');
    if (!s || !isCode(s.code) || !/^[0-9a-f]{24}$/.test(s.token || '') || !(now - s.at < SEAT_MAX_MS)) return null;
    return { code: s.code, token: s.token };
  } catch { return null; }
}
export function forgetSeat(store = globalThis.sessionStorage) { try { store.removeItem(SEAT_KEY); } catch { /* nothing kept */ } }
