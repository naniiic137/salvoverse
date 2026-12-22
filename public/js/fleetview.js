// The remaining-fleet panel under each grid in battle: every ship drawn large with its own
// art (hits shown on the hull), a big SUNK stamp on sunk ones, and a line under each ship
// ("2/4 hit", "4 cells", "Sunk"). Your ships show where they were hit; enemy ships only
// show what you really know (afloat or sunk), never which one you hit.
// The ships are sized to fill the room they are given (fleetLayout), and canvases are only
// redrawn when a ship changes or the room does.

import { h } from './ui.js';
import { shipById } from './data/ships.js';
import { drawShip } from './shipart.js';

/** A ship's cells, turned so it is never taller than wide (a 2×3 lies down as 3×2): smaller rows, bigger art. */
export function flatCells(cells) {
  const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0 + 1, hh = Math.max(...ys) - y0 + 1;
  const norm = cells.map(([x, y]) => [x - x0, y - y0]);
  return hh > w ? { cells: norm.map(([x, y]) => [y, x]), cols: hh, rows: w } : { cells: norm, cols: w, rows: hh };
}

/**
 * What each card says. list: your ships (view.me.ships: hp, max, sunk) or the enemy's (view.foe.fleet: size, sunk).
 * Your ships say how many of their cells were hit (only once hit); enemy ships only their size, as you never learn
 * which one you hit. → [{ id, name, size, hits, sunk, label, tip }] (hits is null for enemy ships).
 */
export function fleetCards(list, mine, short = false) {
  return (list || []).map((s) => {
    const size = mine ? s.cells?.length || s.hp?.length || 1 : s.size || s.cells?.length || 1;
    const hits = mine ? (s.hp || []).filter((v, i) => v < (s.max?.[i] ?? 1)).length : null;
    const name = s.name || shipById(s.id)?.name || 'Ship';
    // short (phones): "2/4", "4", "Sunk"; long: "2/4 hit", "4 cells", "Sunk"
    const cellsText = short ? `${size}` : `${size} cell${size === 1 ? '' : 's'}`;
    const label = s.sunk ? 'Sunk' : mine && hits ? `${hits}/${size}${short ? '' : ' hit'}` : cellsText;
    const tip = s.sunk ? `${name}: sunk` : mine ? `${name}: ${hits} of ${size} cells hit` : `${name}: ${size} cells, still afloat`;
    return { id: s.id, name, size, hits, sunk: !!s.sunk, label, tip };
  });
}

/**
 * The biggest cell size that fits every ship card in a box. items: [{ cols, rows, labW }] (labW = the label's
 * width in px); o: { maxW, maxH, min, max, gap, labH, pad }. Cards wrap into lines like flex-wrap does.
 * → { fc, lines, height, fits }.
 */
export const ROWS_CAP = 3;
/** A ship's own cell size: the panel's, or smaller for a very tall one (a boss flagship) so it never sets the panel's height. */
export const cellFor = (fc, rows) => (rows > ROWS_CAP ? Math.max(2, Math.floor((fc * ROWS_CAP) / rows)) : fc);
export function fleetLayout(items, { maxW, maxH, min = 6, max = 22, gap = 8, labH = 16, pad = 4 } = {}) {
  let last = null;
  for (let fc = max; fc >= min; fc--) {
    const lines = [];
    let line = null, used = 0;
    for (const it of items) {
      const w = Math.max(it.cols * cellFor(fc, it.rows), it.labW) + pad * 2;
      if (!line || used + gap + w > maxW) { line = { w: 0, rows: 0, n: 0 }; lines.push(line); used = -gap; }
      used += gap + w; line.w = used; line.rows = Math.max(line.rows, Math.min(it.rows, ROWS_CAP)); line.n++;
    }
    const height = lines.reduce((a, l) => a + l.rows * fc + labH + pad * 2, 0) + Math.max(0, lines.length - 1) * gap;
    last = { fc, lines: lines.length, height, fits: height <= maxH && lines.every((l) => l.w <= maxW) };
    if (last.fits) return last;
  }
  return last || { fc: min, lines: 0, height: 0, fits: true };
}

/** A pixel X filling a cell (with a dark edge so it reads on any hull). */
function crossAt(ctx, x0, y0, cs, col) {
  const t = Math.max(2, Math.round(cs / 6)), m = Math.round(cs * 0.18), n = cs - 2 * m;
  for (const [c, o] of [['#1a0a04', 1], [col, 0]]) {
    ctx.fillStyle = c;
    for (let i = 0; i < n; i += 1) {
      ctx.fillRect(x0 + m + i + o, y0 + m + i + o, t, t);
      ctx.fillRect(x0 + cs - m - i - t + o, y0 + m + i + o, t, t);
    }
  }
}

/** The panel: { el, count, update(list, mine), fit(maxW, maxH, o) }. count is the "4 of 6 afloat" text. Call fit after update. */
export function fleetPanel(side, { short = () => false } = {}) {
  const el = h(`div.fleetpanel.${side}`, { role: 'list', 'aria-label': side === 'me' ? 'Your ships' : 'Enemy ships' });
  const count = h('span.fpcount');
  let key = '', cards = [], ships = [], fc = 0, sizeKey = '';
  const charW = () => (parseFloat(getComputedStyle(el).getPropertyValue('--fpfont')) || 18) * 0.5;
  function draw(card, s, mine) {
    const sh = shipById(s.id);
    if (!sh) return;
    const f = flatCells(sh.cells);
    const dpr = Math.min(2, Math.max(1, Math.round(globalThis.devicePixelRatio || 1)));
    const c1 = cellFor(fc, f.rows), cs = Math.max(4, c1 * dpr);
    const cv = card.querySelector('canvas');
    cv.width = f.cols * cs; cv.height = f.rows * cs;
    cv.style.width = `${f.cols * c1}px`; cv.style.height = `${f.rows * c1}px`;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    // your ships: real damage on the hull; enemy ships: whole, or the wreck once sunk
    const max = sh.cells.map((_, i) => ((sh.armor || []).includes(i) ? 2 : 1));
    const hp = mine && s.hp ? s.hp : null;
    drawShip(ctx, sh, f.cells, cs, 0, 0, { hp, max: mine && s.max ? s.max : max, sunk: s.sunk, shadow: false });
    // a clear red X on every hit cell of your own ships (orange on a dented armoured cell), as on the grid
    if (hp && !s.sunk) f.cells.forEach(([x, y], i) => { if (hp[i] < (s.max?.[i] ?? 1)) crossAt(ctx, x * cs, y * cs, cs, hp[i] <= 0 ? '#ff3a2a' : '#ffb84f'); });
  }
  function update(list, mine) {
    const data = fleetCards(list, mine, short());
    const k = `${short() ? 's' : 'l'}:${(list || []).map((s) => `${s.id}${s.sunk ? '!' : ''}${mine ? (s.hp || []).join('') : ''}`).join('|')}`;
    const afloat = data.filter((c) => !c.sunk).length;
    count.textContent = `${afloat} of ${data.length} afloat`;
    count.classList.toggle('low', afloat <= 1 && data.length > 1);
    if (k === key) return false;
    const rebuild = data.length !== cards.length || data.some((c, i) => c.id !== cards[i]?._id);
    key = k; ships = list || [];
    if (rebuild) {
      cards = data.map((c) => { const n = h('div.fpship', { role: 'listitem' }, h('canvas.fpart', { 'aria-hidden': 'true' }), h('span.fplab')); n._id = c.id; return n; });
      el.replaceChildren(...cards);
      sizeKey = '';
    }
    data.forEach((c, i) => {
      const n = cards[i];
      n.classList.toggle('sunk', c.sunk); n.classList.toggle('hurt', !c.sunk && !!c.hits);
      n.title = c.tip; n.setAttribute('aria-label', c.tip);
      n.lastChild.textContent = c.label;
    });
    update.mine = mine;
    return true;
  }
  /** Size the ships to the room: maxW × maxH px. Redraws only when the cell size changes. */
  function fit(maxW, maxH, o = {}) {
    if (!cards.length || !(maxW > 0)) return null;
    const cw = charW();
    const data = fleetCards(ships, update.mine, short());
    const items = ships.map((s, i) => { const f = flatCells(shipById(s.id)?.cells || [[0, 0]]); return { cols: f.cols, rows: f.rows, labW: Math.ceil(data[i].label.length * cw) }; });
    const lay = fleetLayout(items, { maxW, maxH, ...o });
    const sk = `${lay.fc}|${key}`;
    if (sk === sizeKey) return lay;
    sizeKey = sk; fc = lay.fc;
    el.style.setProperty('--fc', `${fc}px`);
    cards.forEach((n, i) => draw(n, ships[i], update.mine));
    return lay;
  }
  return { el, count, update, fit, get fc() { return fc; } };
}
