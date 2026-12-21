// The rules of an online 1v1 room, as plain logic (no Workers runtime here, so
// Node tests can import it). index.js is the thin shell round it: it keeps the
// room in Durable Object storage and passes the sockets' messages through.
//
// Unlike a relay, this server holds the match: both fleets stay here, every shot
// and power is checked and worked out here (with the same rules.js the game uses),
// and each player is only ever sent viewFor(their seat) — never the other fleet.
// Nothing personal is kept: no addresses, no accounts, only an optional short
// nickname, and the room is wiped when it has been empty for a while.

import { cleanRules, checkFleet, createMatch, act, viewFor, eventsFor, makeGrid, fleetFor, isOpen, canFireAt, shapeFleet, fleetRoom } from '../../public/js/rules.js';
import { worldById, sizedId } from '../../public/js/data/worlds.js';
import { captainById } from '../../public/js/data/captains.js';
import { FLEET_SHIPS, shipById } from '../../public/js/data/ships.js';

export const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LEN = 5;
export const CODE_RE = /^[A-HJKMNP-Z2-9]{5}$/;
export const MAX_BYTES = 4096;
/** A player whose connection dropped keeps their seat this long (a phone that locks for a moment). */
export const GRACE_MS = 45_000;
/** A room nobody is in goes away after this. */
export const EMPTY_MS = 20 * 60_000;
export const DEFAULT_WORLD = 'brinewake';

/** Who may open a socket: the live site, and the PC for testing. */
export function originOk(origin) {
  return typeof origin === 'string' && /^(https:\/\/salvoverse\.pages\.dev|http:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?)$/.test(origin);
}
export function makeCode(bytes) {
  let out = '';
  const top = 256 - (256 % ALPHABET.length);
  for (const b of bytes) {
    if (b >= top) continue;
    out += ALPHABET[b % ALPHABET.length];
    if (out.length === CODE_LEN) return out;
  }
  return null;
}
export const isCode = (s) => typeof s === 'string' && CODE_RE.test(s);
export function cleanNick(raw) {
  if (typeof raw !== 'string') return '';
  return [...raw.replace(/[\u0000-\u001f\u007f-\u009f<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('');
}

const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const TYPES = new Set(['hi', 'set', 'ready', 'fleet', 'fire', 'power', 'leave', 'aim']);
const placeOk = (p) => p && typeof p === 'object' && int(p.x, 0, 40) && int(p.y, 0, 40) && int(p.r, 0, 3) && (p.f === 0 || p.f === 1);

/** A custom fleet sent by the host: known, non-boss ship ids, 1–12 of them. */
export function cleanFleet(f) {
  if (f === null || f === undefined) return null;
  if (!Array.isArray(f) || f.length < 1 || f.length > 12 || !f.every((id) => typeof id === 'string' && FLEET_SHIPS.some((s) => s.id === id))) return undefined;
  return [...f];
}

/** A message from a player, checked: { ok: true, msg } (only the fields that type may have) or { ok: false, why }. */
export function parse(raw) {
  if (typeof raw !== 'string') return { ok: false, why: 'not text' };
  if (raw.length > MAX_BYTES || new TextEncoder().encode(raw).length > MAX_BYTES) return { ok: false, why: 'too big' };
  let m;
  try { m = JSON.parse(raw); } catch { return { ok: false, why: 'not json' }; }
  if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.t !== 'string' || !TYPES.has(m.t)) return { ok: false, why: 'bad type' };
  const bad = { ok: false, why: `bad ${m.t}` };
  switch (m.t) {
    case 'hi': return { ok: true, msg: { t: 'hi', nick: cleanNick(m.nick) } };
    case 'set': {
      if (typeof m.world !== 'string' || !worldById(m.world) || worldById(m.world).base) return bad;
      const fleet = cleanFleet(m.fleet);
      if (fleet === undefined) return bad;
      return { ok: true, msg: { t: 'set', world: m.world, rules: cleanRules(m.rules || {}), fleet } };
    }
    case 'ready': if (m.on !== true && m.on !== false) return bad; return { ok: true, msg: { t: 'ready', on: m.on } };
    case 'fleet':
      if (typeof m.captain !== 'string' || !captainById(m.captain) || !Array.isArray(m.places) || m.places.length > 12 || !m.places.every(placeOk)) return bad;
      return { ok: true, msg: { t: 'fleet', captain: m.captain, places: m.places.map((p) => ({ x: p.x, y: p.y, r: p.r, f: p.f })) } };
    case 'fire': if (!int(m.x, 0, 40) || !int(m.y, 0, 40)) return bad; return { ok: true, msg: { t: 'fire', x: m.x, y: m.y } };
    case 'power': if (!int(m.x, 0, 40) || !int(m.y, 0, 40) || !int(m.r, 0, 1)) return bad; return { ok: true, msg: { t: 'power', x: m.x, y: m.y, r: m.r } };
    case 'leave': return { ok: true, msg: { t: 'leave' } };
    case 'aim': {
      // where the sender points on the other side's grid: a cell index (or null), and a power's area (cell indexes)
      if (m.cell !== null && !int(m.cell, 0, 40 * 40 - 1)) return bad;
      if (m.area !== undefined && (!Array.isArray(m.area) || m.area.length > 40 || !m.area.every((i) => int(i, 0, 40 * 40 - 1)))) return bad;
      return { ok: true, msg: { t: 'aim', cell: m.cell, ...(m.area && m.cell !== null ? { area: [...new Set(m.area)] } : {}) } };
    }
    default: return bad;
  }
}

/** How fast one socket may send: a bucket of `burst` messages refilling at `rate` a second. */
export function createLimiter({ rate = 12, burst = 30, strikes = 60 } = {}) {
  let tokens = burst, at = null, bad = 0;
  return {
    take(now, cost = 1) {
      if (at === null) at = now;
      tokens = Math.min(burst, tokens + ((now - at) / 1000) * rate); at = now;
      if (tokens >= cost) { tokens -= cost; bad = Math.max(0, bad - 0.05); return 'ok'; }
      bad += cost;
      return bad >= strikes ? 'close' : 'drop';
    },
  };
}

/**
 * How often one address may open rooms or try codes: `per` tries a minute. Codes are 5 of 31 characters
 * (28 million), so guessing one is slow already; this makes it hopeless. Kept in the Worker's memory
 * only (nothing stored), forgotten after a minute, and capped so it can never grow big.
 */
export function createGate({ per = 20, windowMs = 60_000, maxKeys = 5000 } = {}) {
  const seen = new Map();
  return {
    allow(key, now) {
      if (!key) return true;
      let e = seen.get(key);
      if (!e || now - e.at >= windowMs) { e = { at: now, n: 0 }; seen.delete(key); }
      e.n++;
      seen.set(key, e);
      if (seen.size > maxKeys) for (const [k, v] of seen) { if (now - v.at >= windowMs || seen.size > maxKeys) seen.delete(k); if (seen.size <= maxKeys) break; }
      return e.n <= per;
    },
  };
}

export function newRoom(code, now) {
  return { code, made: now, phase: 'lobby', host: 0, seats: [null, null], world: DEFAULT_WORLD, rules: cleanRules({}), fleet: null, match: null, wins: [0, 0], emptySince: now, deadline: 0 };
}
const here = (s) => !!s && !s.gone;
const anyoneHere = (room) => room.seats.some(here);

/** What one player is told about the room (never the other fleet). */
export function view(room, seat) {
  const s = room.seats[seat];
  return {
    t: 'room', code: room.code, you: seat, host: room.host === seat, token: s?.token || '', phase: room.phase,
    world: room.world, rules: { ...room.rules }, fleet: room.fleet ? [...room.fleet] : null, wins: [...room.wins],
    seats: room.seats.map((x) => (x ? { here: !x.gone, ready: x.ready, nick: x.nick, placed: !!x.setup, captain: room.phase === 'lobby' ? null : x.setup?.captain || null } : null)),
  };
}
const toAll = (room) => room.seats.map((s, i) => (s ? { to: i, msg: view(room, i) } : null)).filter(Boolean);
/** A battle state for one seat; timer: ms left for the shot now (the turn timer), 0 when there is none. */
const stateFor = (room, seat, events = [], now = 0) => ({ to: seat, msg: { t: 'state', view: viewFor(room.match, seat), events: eventsFor(events, seat), timer: room.deadline ? Math.max(0, room.deadline - now) : 0 } });
const statesAll = (room, events, now = 0) => room.seats.map((s, i) => (s ? stateFor(room, i, events, now) : null)).filter(Boolean);

/** The turn timer (rules.timer seconds for each shot): set again after every action, off outside a battle. */
function armTimer(room, now) {
  room.deadline = room.phase === 'battle' && room.match && !room.match.over && room.rules.timer ? now + room.rules.timer * 1000 : 0;
}
/** Time ran out: the server fires one random shot (at a cell that may be fired at) for the seat whose turn it is. */
export function timeoutShot(room, now) {
  if (room.phase !== 'battle' || !room.match || room.match.over || !room.deadline || now < room.deadline) return [];
  const m = room.match, seat = m.turn, g = makeGrid(worldById(m.world)), board = m.players[seat].board, free = [];
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (isOpen(g, x, y) && canFireAt(board[y * m.w + x])) free.push([x, y]);
  if (!free.length) { room.deadline = 0; return []; }
  const [x, y] = free[Math.floor(Math.abs(Math.sin(now / 977 + seat)) * free.length) % free.length];
  const res = act(m, seat, { t: 'fire', x, y });
  if (!res.ok) { room.deadline = 0; return []; }
  let out = room.seats.map((s, i) => (s ? { to: i, msg: { t: 'timeout', seat } } : null)).filter(Boolean);
  if (m.over) {
    room.wins[m.winner]++; room.phase = 'over'; room.deadline = 0;
    for (const s of room.seats) if (s) { s.ready = false; s.setup = null; }
    return out.concat(statesAll(room, res.events, now), toAll(room));
  }
  armTimer(room, now);
  out = out.concat(statesAll(room, res.events, now));
  return out;
}

export function join(room, token, now, makeId, nick = '') {
  let seat = token ? room.seats.findIndex((s) => s && s.token === token) : -1;
  const back = seat >= 0;
  if (!back) {
    seat = room.seats.findIndex((s) => !s);
    if (seat < 0) return { error: 'full' };
    if (room.phase !== 'lobby') return { error: 'busy' };
    room.seats[seat] = { token: makeId(), nick: cleanNick(nick), ready: false, gone: 0, sid: '', setup: null };
    if (!here(room.seats[room.host])) room.host = seat;
  }
  const s = room.seats[seat];
  s.gone = 0; s.sid = makeId(); room.emptySince = 0;
  const out = toAll(room);
  if (room.match) out.push(stateFor(room, seat, [], now));
  if (back && room.seats[1 - seat]) out.push({ to: 1 - seat, msg: { t: 'back' } });
  return { seat, sid: s.sid, out };
}

function free(room, seat, now) {
  const out = [], other = 1 - seat, playing = room.phase === 'setup' || room.phase === 'battle';
  room.seats[seat] = null;
  if (room.seats[other]) {
    if (playing && room.phase === 'battle') {
      room.wins[other]++;
      // the match ends here: the one who stayed wins and gets the final state (both fleets, see finalBoards)
      room.deadline = 0;
      if (room.match && !room.match.over) { room.match.over = true; room.match.winner = other; out.push(stateFor(room, other, [], now)); }
    }
    out.push({ to: other, msg: { t: 'left', match: playing } });
    room.host = other;
    room.seats[other].ready = false; room.seats[other].setup = null;
  }
  room.phase = 'lobby'; room.match = null; room.deadline = 0;
  if (!anyoneHere(room)) room.emptySince = now;
  return out.concat(toAll(room));
}
export function leave(room, seat, now) { return room.seats[seat] ? free(room, seat, now) : []; }
export function drop(room, seat, now) {
  const s = room.seats[seat];
  if (!s || s.gone) return [];
  s.gone = now; s.ready = false;
  if (!anyoneHere(room)) room.emptySince = now;
  return room.seats[1 - seat] ? [{ to: 1 - seat, msg: { t: 'gone' } }] : [];
}
export function expire(room, now) {
  let out = timeoutShot(room, now);
  room.seats.forEach((s, i) => { if (s && s.gone && now - s.gone >= GRACE_MS) out = out.concat(free(room, i, now)); });
  return out;
}
export function nextAlarm(room) {
  const times = room.seats.filter((s) => s && s.gone).map((s) => s.gone + GRACE_MS);
  if (!anyoneHere(room) && room.emptySince) times.push(room.emptySince + EMPTY_MS);
  if (room.deadline) times.push(room.deadline);
  return times.length ? Math.min(...times) : null;
}
export const ended = (room, now) => !anyoneHere(room) && !!room.emptySince && now - room.emptySince >= EMPTY_MS;

/** The grid a room's match is played on: its world at the rules' grid size. */
const roomGrid = (worldId, rules) => makeGrid(worldById(sizedId(worldId, rules.size)));
/** A seat's fleet under the room's rules: the captain's (or the host's own list), cut to the rules and the grid (shapeFleet). */
const roomFleet = (room, captain, seat) => shapeFleet(fleetFor(room.world, captain, seat, room.fleet), room.rules, roomGrid(room.world, room.rules));
/**
 * Can these settings make a match? A host's custom fleet must fit (at most 35% of the open water), and the
 * fleet rules must leave at least one ship. → null when fine, or the reason (sent back to the host).
 */
function setupProblem(fleet, worldId, rules) {
  const g = roomGrid(worldId, rules);
  if (fleet && fleet.reduce((a, id) => a + (shipById(id)?.size || 0), 0) > fleetRoom(g)) return 'fleet too big for this world';
  const w = worldById(worldId);
  const lists = fleet ? [fleet] : w.factions.map((f) => f.fleet);
  if (lists.some((l) => !shapeFleet(l, rules, g).length)) return 'these fleet rules leave no ship that fits: allow bigger or odd-shaped ships';
  return null;
}

/** A checked message from seat. → { out: [{ to, msg }], save }. makeSeed() deals the match's random seed. */
export function message(room, seat, msg, now, makeSeed) {
  const me = room.seats[seat], other = 1 - seat, them = room.seats[other];
  const none = { out: [], save: false };
  if (!me) return none;
  switch (msg.t) {
    case 'hi': me.nick = msg.nick; return { out: toAll(room), save: true };
    case 'set':
      if (room.host !== seat || (room.phase !== 'lobby' && room.phase !== 'over')) return none;
      { const why = setupProblem(msg.fleet, msg.world, msg.rules); if (why) return { out: [{ to: seat, msg: { t: 'nope', why } }], save: false }; }
      room.world = msg.world; room.rules = msg.rules; room.fleet = msg.fleet;
      for (const s of room.seats) if (s) s.ready = false;
      return { out: toAll(room), save: true };
    case 'ready': {
      if (room.phase !== 'lobby' && room.phase !== 'over') return none;
      me.ready = msg.on;
      if (here(me) && here(them) && me.ready && them.ready) {
        room.phase = 'setup'; room.match = null;
        for (const s of room.seats) { s.ready = false; s.setup = null; }
      }
      return { out: toAll(room), save: true };
    }
    case 'fleet': {
      if (room.phase !== 'setup') return none;
      const fleet = roomFleet(room, msg.captain, seat);
      const chk = checkFleet(roomGrid(room.world, room.rules), fleet, msg.places, room.rules.touch);
      if (!chk.ok) return { out: [{ to: seat, msg: { t: 'nope', why: `fleet: ${chk.why}` } }], save: false };
      me.setup = { captain: msg.captain, places: msg.places, fleet };
      if (them?.setup) {
        const seats = [room.seats[0].setup, room.seats[1].setup];
        room.match = createMatch({ world: sizedId(room.world, room.rules.size), fleets: seats.map((x) => x.fleet), captains: seats.map((x) => x.captain), places: seats.map((x) => x.places), rules: room.rules, seed: makeSeed() });
        room.phase = 'battle';
        armTimer(room, now);
        return { out: toAll(room).concat(statesAll(room, [], now)), save: true };
      }
      return { out: toAll(room), save: true };
    }
    case 'fire': case 'power': {
      if (room.phase !== 'battle' || !room.match) return none;
      const res = act(room.match, seat, msg.t === 'fire' ? { t: 'fire', x: msg.x, y: msg.y } : { t: 'power', x: msg.x, y: msg.y, r: msg.r });
      if (!res.ok) return { out: [{ to: seat, msg: { t: 'nope', why: res.why } }], save: false };
      armTimer(room, now);
      let out = statesAll(room, res.events, now);
      if (room.match.over) {
        room.wins[room.match.winner]++; room.phase = 'over'; room.deadline = 0;
        for (const s of room.seats) if (s) { s.ready = false; s.setup = null; }
        out = out.concat(toAll(room));
      }
      return { out, save: true };
    }
    case 'aim': {
      // relayed to the other seat only, during a battle, never stored, never echoed back
      if (room.phase !== 'battle' || !room.match || !here(them)) return none;
      const n = room.match.w * room.match.h;
      if (msg.cell !== null && msg.cell >= n) return none;
      if (msg.area && msg.area.some((i) => i >= n)) return none;
      return { out: [{ to: other, msg: { t: 'aim', cell: msg.cell, ...(msg.area ? { area: msg.area } : {}) } }], save: false };
    }
    default: return none;
  }
}

/** Aim updates have their own small budget (10 a second), apart from moves, so pointing never costs a shot. */
export const createAimLimiter = () => createLimiter({ rate: 10, burst: 12, strikes: 400 });
