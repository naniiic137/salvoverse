// Online: where the other player is aiming, live. Your hovered / focused cell on
// Enemy waters (and a power's area) goes out as a tiny 'aim' message, at most
// 10 a second and only when it changes; theirs is drawn on Your fleet as a
// reticle in their colour that glides between cells and fades when idle.
// No screen code here (the board draws it), so the tests can check the timing.

/**
 * Sends aim updates no faster than one per `gap` ms, and only when they change.
 * send({ t: 'aim', cell, area? }); cell: a cell index or null (left the grid).
 */
export function createAimThrottle(send, { gap = 100, now = () => performance.now(), schedule = (fn, ms) => setTimeout(fn, ms), cancel = (id) => clearTimeout(id) } = {}) {
  let sent = '"none"', lastAt = -1e9, pending = null, timer = null, off = false;
  const key = (m) => JSON.stringify([m.cell, m.area || null]);
  function flush() {
    timer = null;
    if (!pending || off) return;
    const m = pending; pending = null;
    if (key(m) === sent) return;
    sent = key(m); lastAt = now();
    send(m);
  }
  return {
    /** The cell you point at now (null: off the grid), and the cells a power would cover. */
    update(cell, area = null) {
      if (off) return;
      const m = { t: 'aim', cell: Number.isInteger(cell) ? cell : null };
      if (m.cell !== null && Array.isArray(area) && area.length > 1) m.area = area.slice(0, 40);
      if (key(m) === sent) { pending = null; return; }
      pending = m;
      const wait = gap - (now() - lastAt);
      if (wait <= 0) { if (timer !== null) { cancel(timer); timer = null; } flush(); }
      else if (timer === null) timer = schedule(flush, wait);
    },
    /** Stop sending (setting switched off, or the battle ended): one last "left the grid" if needed. */
    stop() { if (timer !== null) cancel(timer); timer = null; pending = null; if (sent !== JSON.stringify([null, null]) && sent !== '"none"') send({ t: 'aim', cell: null }); sent = '"none"'; off = true; },
  };
}

/** Where their reticle is drawn right now: it glides from the last cell to the new one in `dur` ms. */
export function aimTween(from, to, sinceMs, dur = 120) {
  if (!to) return null;
  if (!from || dur <= 0 || sinceMs >= dur) return [to[0], to[1]];
  const f = Math.max(0, sinceMs / dur), e = f * f * (3 - 2 * f);
  return [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e];
}
/** How visible their reticle is after `idleMs` without news: full, then it fades out by 1.5 s. */
export function aimAlpha(idleMs) {
  if (idleMs <= 1000) return 1;
  if (idleMs >= 1500) return 0;
  return 1 - (idleMs - 1000) / 500;
}

/** Keeps the other player's aim for drawing: got(msg) on each message, at(now) → what to draw or null. */
export function createRemoteAim({ tween = true } = {}) {
  let cur = null, from = null, at = 0, area = null;
  return {
    got(msg, w, now = performance.now()) {
      if (!msg || msg.cell === null || !Number.isInteger(msg.cell)) { cur = null; area = null; return; }
      const to = [msg.cell % w, Math.floor(msg.cell / w)];
      from = cur && tween ? (aimTween(from, cur, now - at) || cur) : null;
      cur = to; at = now;
      area = Array.isArray(msg.area) ? msg.area.filter(Number.isInteger).map((i) => [i % w, Math.floor(i / w)]) : null;
    },
    at(now = performance.now()) {
      if (!cur) return null;
      const alpha = aimAlpha(now - at);
      if (alpha <= 0) return null;
      const p = aimTween(tween ? from : null, cur, now - at);
      return { x: p[0], y: p[1], cell: cur, area, alpha };
    },
  };
}
