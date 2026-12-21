// The pictures behind the screens, drawn in code as layered pixel scenes: a sky
// (dithered bands), far and middle layers (islands, ice, volcanoes, stations,
// planets…) and a near layer (waves, lava, dust) that slide at different speeds,
// plus a few live particles (gulls, snow, embers, stars). Layers are painted once
// into wide strips and slid with drawImage, so a frame is cheap.
// motion: 'still' | 'gentle' | 'lively'. calm: battles (very slow, low contrast).
// Also the campaign world map.

import { mix, shade } from './sprites.js';
import { pixelText } from './kit.js';

const hash = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return [c, x]; };
const R = (x, X, Y, W, H, col) => { x.fillStyle = col; x.fillRect(Math.round(X), Math.round(Y), Math.round(W), Math.round(H)); };

// ---------------------------------------------------------------- what each world looks like
const SEA = (o) => ({ space: false, ...o });
const SPACE = (o) => ({ space: true, ...o });
export const LOOKS = {
  waves: SEA({ sky: ['#6fc0ec', '#8fd0f2', '#b8e4f6', '#e6f4f0', '#fde6b8'], sun: ['#fff6c8', 0.8, 0.18], clouds: '#ffffff', far: 'islands', farCol: '#4f9a6a', sea: ['#3d94c8', '#2f7cb2', '#246698', '#1c5684'], foam: '#e0f6ff', birds: true }),
  bubbles: SEA({ under: true, sky: ['#3fb0b0', '#2a9496', '#1f7a80', '#16606a', '#0e4450'], rays: true, far: 'kelp', farCol: '#1f6a50', sea: ['#14505a', '#10444e', '#0c3842', '#0a2c34'], foam: '#7fe0d0', bubbles: true }),
  gulls: SEA({ sky: ['#ff8f6a', '#ffa880', '#ffc496', '#ffd8a8', '#f4b8b0'], sun: ['#fff0b0', 0.3, 0.42], clouds: '#ffd8c8', far: 'spires', farCol: '#7a4a5a', sea: ['#4a6a9a', '#3a5a8a', '#2e4c7a', '#243e66'], foam: '#ffd8c8', birds: true }),
  snow: SEA({ sky: ['#24345a', '#34507a', '#5a7c9e', '#90b2c8', '#c4dce8'], aurora: true, far: 'bergs', farCol: '#d8ecf6', sea: ['#5a82a0', '#4a7090', '#3c5e7c', '#304e6a'], foam: '#f4fbff', floes: true, snow: true }),
  current: SEA({ sky: ['#3a4a5e', '#4a5c70', '#5e7082', '#788a98', '#94a4ae'], clouds: '#8a98a4', far: 'cliffs', farCol: '#3a4448', sea: ['#2c5e7c', '#244f6a', '#1e435c', '#18384e'], foam: '#c8e8f4', streaks: true }),
  embers: SEA({ sky: ['#1e0806', '#3a0e0a', '#5e1810', '#8a2812', '#b8441a'], far: 'volcanoes', farCol: '#2a1210', sea: ['#ff9a3d', '#e86a24', '#b8441a', '#7a2610'], foam: '#ffe2a0', lava: true, embers: true }),
  shimmer: SEA({ sky: ['#b8a0e8', '#cbb4f2', '#dcc8f8', '#ecdcfa', '#fbe4f2'], sun: ['#ffffff', 0.25, 0.25], clouds: '#f8eaff', far: 'glass', farCol: '#a890e0', sea: ['#a898dc', '#9686cc', '#8474ba', '#7262a8'], foam: '#ffffff', sparkle: true }),
  beam: SEA({ sky: ['#08121f', '#0c1a2c', '#12233a', '#1a2f4a', '#223c5a'], stars: true, moon: ['#fff3c4', 0.2, 0.2], far: 'lighthouse', farCol: '#0e1c2c', sea: ['#1c3654', '#162d48', '#11253c', '#0d1d30'], foam: '#ffe8a0', beam: true }),
  stars: SPACE({ sky: ['#05051a', '#08082a', '#0c0c36', '#121242', '#16164a'], stars: true, planet: ['#5a5ac8', 0.8, 0.3, 0.16], far: 'lattice', farCol: '#2a2a6a' }),
  asteroids: SPACE({ sky: ['#0e0a16', '#140e22', '#1c142e', '#241a3a', '#2a2040'], stars: true, planet: ['#c8783a', 0.2, 0.75, 0.32], far: 'rocks', farCol: '#3a3048', drift: true }),
  nebula: SPACE({ sky: ['#140616', '#240a2c', '#3a1044', '#521a5a', '#6a2470'], stars: true, nebula: true, far: 'clouds', farCol: '#8a3a8a', saucers: true }),
  streams: SPACE({ sky: ['#04141a', '#062028', '#0a2c36', '#0e3a44', '#124650'], stars: true, comets: true, far: 'none', farCol: '#0e3a44' }),
  vortex: SPACE({ sky: ['#040408', '#08060f', '#0e0a1a', '#140e24', '#1a1030'], stars: true, hole: true, far: 'none', farCol: '#1a1030' }),
  halo: SPACE({ sky: ['#080c1a', '#0e1428', '#141c38', '#1c2848', '#243258'], stars: true, ring: true, far: 'none', farCol: '#243258' }),
  hive: SPACE({ sky: ['#0c0804', '#1a1006', '#2a1a08', '#3a240a', '#4a2e0c'], stars: true, planet: ['#c88a2a', 0.5, 1.15, 0.6], far: 'hive', farCol: '#2a1806', swarm: true }),
};
export const lookOf = (world) => LOOKS[world?.backdrop] || LOOKS.waves;

// ---------------------------------------------------------------- painting the layers (once)
function skyLayer(L, W, H) {
  const [c, x] = mk(W, H);
  const n = L.sky.length, band = H / n;
  for (let i = 0; i < n; i++) {
    R(x, 0, i * band, W, band + 1, L.sky[i]);
    // a dithered seam into the next band, like an old console sky
    if (i < n - 1) for (let yy = 0; yy < 2; yy++) for (let xx = (yy % 2); xx < W; xx += 2) R(x, xx, (i + 1) * band - 2 + yy, 1, 1, L.sky[i + 1]);
  }
  if (L.stars) for (let k = 0; k < (W * H) / 220; k++) { const sx = hash(k) * W, sy = hash(k + 999) * H * (L.space ? 1 : 0.55); R(x, sx, sy, 1, 1, k % 7 ? 'rgba(255,255,255,0.55)' : '#ffffff'); if (k % 23 === 0) { R(x, sx - 1, sy, 3, 1, 'rgba(255,255,255,0.5)'); R(x, sx, sy - 1, 1, 3, 'rgba(255,255,255,0.5)'); } }
  if (L.sun) disc(x, L.sun[1] * W, L.sun[2] * H, Math.max(8, Math.round(W * 0.045)), L.sun[0], 'rgba(255,255,255,0.18)');
  if (L.moon) { disc(x, L.moon[1] * W, L.moon[2] * H, Math.max(6, Math.round(W * 0.03)), L.moon[0], 'rgba(255,240,200,0.1)'); disc(x, L.moon[1] * W + 3, L.moon[2] * H - 2, Math.max(5, Math.round(W * 0.026)), L.sky[0]); }
  if (L.planet) { const [col, px, py, r] = L.planet, rr = Math.round(r * Math.min(W, H) * (py > 1 ? 2.2 : 1)); disc(x, px * W, py * H, rr, col); disc(x, px * W - rr * 0.25, py * H - rr * 0.25, Math.round(rr * 0.7), shade(col, 0.12)); for (let k = 0; k < 6; k++) R(x, px * W - rr + hash(k + 40) * rr * 1.6, py * H - rr * 0.5 + hash(k + 50) * rr, Math.max(2, rr * 0.25), 2, shade(col, -0.18)); }
  if (L.aurora) for (let k = 0; k < W; k += 2) { const y = H * 0.18 + Math.sin(k * 0.05) * H * 0.05; R(x, k, y, 2, H * 0.07, k % 4 ? 'rgba(120,255,200,0.16)' : 'rgba(160,120,255,0.14)'); }
  if (L.nebula) for (let k = 0; k < 9; k++) { const cx = hash(k + 7) * W, cy = hash(k + 17) * H * 0.8, r = (0.12 + hash(k + 27) * 0.18) * W; for (let d = 0; d < 4; d++) R(x, cx - r + d * 5, cy - r * 0.35 + d * 3, r * 2 - d * 10, r * 0.7 - d * 6, k % 2 ? 'rgba(255,143,208,0.07)' : 'rgba(178,141,255,0.08)'); }
  if (L.hole) { const cx = W * 0.5, cy = H * 0.38, r = Math.min(W, H) * 0.16; for (let a = 0; a < Math.PI * 2; a += 0.02) for (let q = 0; q < 3; q++) R(x, cx + Math.cos(a) * (r + q * 4) * 1.9, cy + Math.sin(a) * (r + q * 4) * 0.5, 2, 1, q ? 'rgba(255,140,90,0.35)' : '#ffb070'); disc(x, cx, cy, r, '#000000'); }
  if (L.ring) { const cx = W * 0.5, cy = H * 1.1, r = W * 0.75; for (let a = Math.PI * 1.08; a < Math.PI * 1.92; a += 0.006) { R(x, cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.62, 3, 3, '#9fd8ff'); R(x, cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6) * 0.62, 3, 2, '#5a7aaa'); } }
  if (L.rays) for (let k = 0; k < 5; k++) { const x0 = hash(k + 70) * W; for (let yy = 0; yy < H * 0.8; yy += 1) R(x, x0 + yy * 0.35, yy, 6 + yy * 0.04, 1, 'rgba(200,255,240,0.05)'); }
  return c;
}
function disc(x, cx, cy, r, col, halo = null) {
  if (halo) for (let yy = -r * 2; yy <= r * 2; yy++) { const w = Math.round(Math.sqrt(Math.max(0, r * r * 4 - yy * yy))); R(x, cx - w, cy + yy, w * 2, 1, halo); }
  for (let yy = -r; yy <= r; yy++) { const w = Math.round(Math.sqrt(Math.max(0, r * r - yy * yy))); R(x, cx - w, cy + yy, w * 2, 1, col); }
}
/** A strip of W×H that wraps sideways (things that cross the right edge come back on the left). */
function strip(W, H, fn) {
  const [c, x] = mk(W, H);
  const put = (X, Y, w, hh, col) => { R(x, X, Y, w, hh, col); if (X + w > W) R(x, X - W, Y, w, hh, col); if (X < 0) R(x, X + W, Y, w, hh, col); };
  fn(x, put);
  return c;
}
function cloudLayer(L, W, H) {
  if (!L.clouds) return null;
  return strip(W, H, (x, put) => {
    // round, puffy pixel clouds (SNES style): overlapping round puffs on a flat base, a shaded
    // underside and a bright rim on top, drawn row by row so the edges step like pixel art
    const lo = shade(L.clouds, -0.12), hi = shade(L.clouds, 0.35);
    const puff = (px, py, r, col) => { for (let yy = -r; yy <= r; yy++) { const w = Math.round(Math.sqrt(Math.max(0, r * r - yy * yy)) * 1.15); put(px - w, py + yy, w * 2, 1, col); } };
    for (let k = 0; k < Math.max(3, W / 70); k++) {
      const cx = hash(k + 300) * W, cy = Math.round(H * (0.08 + hash(k + 310) * 0.25)), s = 3 + Math.floor(hash(k + 320) * 4);
      const puffs = [[0, 0, s * 1.4], [s * 1.8, -s * 0.9, s * 1.9], [s * 3.8, -s * 0.2, s * 1.5], [s * 5.2, s * 0.4, s * 1.1]].map(([dx, dy, r]) => [Math.round(cx + dx), Math.round(cy + dy), Math.round(r)]);
      for (const [px, py, r] of puffs) puff(px, py + 2, r, lo); // the shaded underside peeks out below
      for (const [px, py, r] of puffs) puff(px, py, r, L.clouds);
      put(Math.round(cx - s * 1.2), cy + Math.round(s * 0.4), Math.round(s * 7.2), Math.round(s * 0.9), L.clouds); // a flat base
      put(Math.round(cx - s * 1.2), cy + Math.round(s * 1.3), Math.round(s * 7.2), 2, lo);
      for (const [px, py, r] of puffs) put(px - Math.round(r * 0.5), py - r + 1, Math.max(2, Math.round(r * 0.9)), 1, hi); // the sunny rim
    }
  });
}
/** The far layer: silhouettes standing on the horizon. */
function farLayer(L, W, H, hz) {
  const col = L.farCol, lit = shade(col, 0.14), dk = shade(col, -0.18);
  return strip(W, H, (x, put) => {
    const n = Math.max(3, Math.round(W / 90));
    for (let k = 0; k < n; k++) {
      const cx = (k + hash(k + 500) * 0.6) * (W / n), s = 0.6 + hash(k + 510) * 0.7;
      switch (L.far) {
        case 'islands': {
          const w = 50 * s, hh = 10 * s;
          for (let j = 0; j < hh; j++) put(cx - w / 2 + j * 1.6, hz - j, w - j * 3.2, 1, j < 2 ? '#e8d8a0' : j % 3 ? col : lit);
          if (k % 2 === 0) { put(cx + 4, hz - hh - 14 * s, 2, 14 * s, '#7a5a3a'); for (let q = -2; q <= 2; q++) put(cx + 5 + q * 3, hz - hh - 14 * s - Math.abs(q), 4, 2, '#3a7a4a'); }
          break;
        }
        case 'spires': { const w = 16 * s, hh = 40 * s; for (let j = 0; j < hh; j++) put(cx - w / 2 + j * 0.12, hz - j, w - j * 0.24, 1, j % 5 ? col : dk); put(cx - 1, hz - hh - 6, 2, 6, '#2a1a1a'); break; }
        case 'bergs': { const w = 60 * s, hh = 24 * s; for (let j = 0; j < hh; j++) { const ww = w * (1 - j / hh) ** 0.7; put(cx - ww / 2, hz - j, ww, 1, j > hh * 0.6 ? '#ffffff' : col); put(cx - ww / 2, hz - j, ww * 0.3, 1, '#a8cce0'); } break; }
        case 'cliffs': { const hh = 34 * s; for (let j = 0; j < hh; j++) put(cx - 30 * s + Math.sin(j * 0.4) * 2, hz - j, 60 * s - j * 0.6, 1, j % 6 ? col : lit); break; }
        case 'volcanoes': {
          const w = 80 * s, hh = 34 * s;
          for (let j = 0; j < hh; j++) put(cx - w / 2 + j * (w / 2 - 6) / hh, hz - j, w - j * 2 * (w / 2 - 6) / hh, 1, col);
          put(cx - 5, hz - hh, 10, 2, '#ff8a3d'); for (let j = 0; j < 10 * s; j++) put(cx - 2 + Math.sin(j) * 1.5, hz - hh + j * 1.5, 2, 2, j % 2 ? '#ff6a2a' : '#ffb03f');
          break;
        }
        case 'glass': { const hh = 30 * s; for (let q = 0; q < 3; q++) { const w = 6 * s, X = cx + q * 9 * s, HH = hh * (0.6 + q * 0.2); for (let j = 0; j < HH; j++) put(X - w / 2 + (j > HH - w ? (j - (HH - w)) / 2 : 0), hz - j, Math.max(1, w - (j > HH - w ? j - (HH - w) : 0)), 1, q % 2 ? col : lit); put(X - w / 2 + 1, hz - HH * 0.8, 1, HH * 0.5, '#ffffff'); } break; }
        case 'lighthouse': {
          if (k) { put(cx - 30 * s, hz - 8 * s, 60 * s, 8 * s, col); break; }
          put(cx - 40, hz - 18, 80, 18, col); put(cx - 5, hz - 58, 10, 40, '#d8d0c0'); for (let j = 0; j < 4; j++) put(cx - 5, hz - 52 + j * 10, 10, 4, '#c8483a'); put(cx - 6, hz - 64, 12, 6, '#2a2a2a'); put(cx - 4, hz - 63, 8, 4, '#ffe28a'); put(cx - 7, hz - 66, 14, 2, '#3a3a3a');
          break;
        }
        case 'kelp': for (let q = 0; q < 4; q++) { const X = cx + q * 7, hh = H * (0.25 + hash(k * 7 + q) * 0.3); for (let j = 0; j < hh; j += 2) put(X + Math.round(Math.sin(j * 0.12 + q) * 3), H - j, 3, 2, j % 6 ? col : lit); } break;
        case 'lattice': { const w = 40 * s, hh = 30 * s, Y = H * (0.25 + hash(k + 520) * 0.4); for (let q = 0; q <= 4; q++) { put(cx + (q * w) / 4, Y, 1, hh, col); put(cx, Y + (q * hh) / 4, w, 1, col); } put(cx + w / 2 - 3, Y + hh / 2 - 3, 6, 6, '#5ef2d6'); break; }
        case 'rocks': for (let q = 0; q < 3; q++) { const r = 3 + hash(k * 3 + q) * 7 * s, X = cx + hash(k * 3 + q + 5) * 60, Y = H * (0.15 + hash(k * 3 + q + 9) * 0.7); put(X - r, Y - r * 0.7, r * 2, r * 1.4, col); put(X - r * 0.6, Y - r * 0.7, r, 2, lit); put(X, Y + r * 0.3, r * 0.8, 2, dk); } break;
        case 'clouds': { const Y = H * (0.2 + hash(k + 530) * 0.6), w = 70 * s; for (let d = 0; d < 4; d++) put(cx - w / 2 + d * 6, Y + d * 3, w - d * 12, 6, d % 2 ? 'rgba(255,143,208,0.12)' : 'rgba(178,141,255,0.12)'); break; }
        case 'hive': { const w = 22 * s, hh = 46 * s; for (let j = 0; j < hh; j++) put(cx - w / 2 + Math.abs(Math.sin(j * 0.15)) * 3, hz - j, w - Math.abs(Math.sin(j * 0.15)) * 6, 1, j % 8 < 2 ? lit : col); for (let q = 0; q < 4; q++) put(cx - 2, hz - hh * 0.2 - q * hh * 0.2, 4, 3, '#ffb03f'); break; }
        default: break;
      }
    }
  });
}
/** The sea (or lava, or dust) at the bottom: bands with wave crests that wrap sideways. */
function seaLayer(L, W, H, hz) {
  if (!L.sea) return null;
  return strip(W, H, (x, put) => {
    const n = L.sea.length, bh = (H - hz) / n;
    for (let i = 0; i < n; i++) put(0, hz + i * bh, W, bh + 1, L.sea[i]);
    put(0, hz, W, 1, shade(L.sea[0], 0.25));
    for (let row = 0; row < 14; row++) {
      const y = hz + 3 + (row * row * 0.012 + row * 0.06) * (H - hz) * 0.9, gap = 14 + row * 4, len = 2 + row * 0.6;
      for (let X = hash(row + 900) * gap, k = 0; X < W; X += gap * (0.6 + hash(row * 31 + k++) * 0.8)) { put(X, y, len, 1, row < 3 ? shade(L.sea[0], 0.3) : L.foam); if (row > 6 && L.lava) put(X + 1, y - 1, 1, 1, '#ffe2a0'); }
    }
    if (L.floes) for (let k = 0; k < 7; k++) { const X = hash(k + 600) * W, Y = hz + 6 + hash(k + 610) * (H - hz - 14), w = 10 + hash(k + 620) * 18; put(X, Y, w, 3, '#e8f4fa'); put(X + 2, Y + 3, w - 2, 1, '#9ab8cc'); }
  });
}

// ---------------------------------------------------------------- the scene object
/**
 * A scene on a canvas element (pixelated, scaled by whole numbers). draw(t, world, { motion, calm, extra }).
 * extra(ctx, W, H, t, hz): more things on top (the title's ship).
 */
export function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  let cache = null, W = 0, H = 0, scale = 2;
  let slow = 0, frames = 0, lite = false;
  function resize() {
    const vw = Math.max(1, canvas.clientWidth || innerWidth), vh = Math.max(1, canvas.clientHeight || innerHeight);
    scale = Math.max(2, Math.round(Math.max(vw / 330, vh / 330)));
    W = Math.ceil(vw / scale); H = Math.ceil(vh / scale);
    canvas.width = W; canvas.height = H;
    cache = null;
  }
  function build(world) {
    const L = lookOf(world), hz = Math.round(H * (L.under ? 0.98 : L.space ? 0.99 : 0.58));
    cache = { id: world.id, L, hz, sky: skyLayer(L, W, H), clouds: cloudLayer(L, W, H), far: L.far !== 'none' ? farLayer(L, W, H, hz) : null, sea: L.space ? null : seaLayer(L, W, H, hz) };
  }
  function slide(img, off, y = 0) { if (!img) return; const o = ((off % W) + W) % W; ctx.drawImage(img, Math.round(-o), y); ctx.drawImage(img, Math.round(W - o), y); }
  function draw(t, world, { motion = 'gentle', calm = false, extra = null } = {}) {
    if (!W) resize();
    if (!cache || cache.world !== world) { build(world); cache.world = world; }
    const t0 = performance.now();
    const { L, hz } = cache;
    const m = (motion === 'still' ? 0 : motion === 'lively' ? 1 : 0.4) * (calm ? 0.12 : 1);
    const s = (t / 1000) * m;
    ctx.drawImage(cache.sky, 0, 0);
    slide(cache.clouds, s * 3);
    slide(cache.far, s * (L.space ? 2 : 1.2));
    if (cache.sea) {
      if (lite || calm || !m) slide(cache.sea, s * 6);
      else for (let y = hz; y < H; y++) {
        // each row of the sea slides a little faster the nearer it is: parallax in the water itself
        const o = Math.floor(((s * (4 + ((y - hz) / (H - hz)) * 14)) % W + W) % W);
        ctx.drawImage(cache.sea, o, y, W - o, 1, 0, y, W - o, 1);
        if (o > 0) ctx.drawImage(cache.sea, 0, y, o, 1, W - o, y, o, 1);
      }
    }
    if (m > 0 && !lite) particles(L, s, t * m, hz, calm);
    extra?.(ctx, W, H, t * (m ? 1 : 0), hz, m);
    if (calm) { ctx.fillStyle = 'rgba(12,8,6,0.38)'; ctx.fillRect(0, 0, W, H); }
    // a slow device drops the particles and every other sea row (the "auto lite" mode)
    frames++; slow = slow * 0.95 + (performance.now() - t0) * 0.05;
    if (frames > 60 && slow > 7) lite = true;
  }
  function particles(L, s, t, hz, calm) {
    const k = calm ? 0.3 : 1;
    if (L.birds) for (let i = 0; i < 4 * k; i++) { const gx = ((hash(i) * W + s * (10 + i * 4)) % (W + 20)) - 10, gy = H * 0.12 + hash(i + 9) * H * 0.2 + Math.sin(s + i) * 3, f = Math.floor(t / 250 + i) % 2; R(ctx, gx, gy + f, 2, 1, '#f8f8f0'); R(ctx, gx + 3, gy + f, 2, 1, '#f8f8f0'); R(ctx, gx + 2, gy + 1 - f, 1, 1, '#f8f8f0'); }
    if (L.snow) for (let i = 0; i < 50 * k; i++) { const x = (hash(i) * W + Math.sin(s * 0.8 + i) * 4 + W) % W, y = (s * (8 + hash(i + 2) * 8) + hash(i + 5) * H) % H; R(ctx, x, y, 1, 1, '#ffffff'); }
    if (L.embers) for (let i = 0; i < 30 * k; i++) { const x = hash(i) * W + Math.sin(s * 2 + i) * 3, y = H - ((s * (10 + hash(i + 3) * 14) + hash(i + 7) * H) % H); R(ctx, x, y, 1, 1, i % 3 ? '#ffb03f' : '#ffe2a8'); }
    if (L.bubbles) for (let i = 0; i < 26 * k; i++) { const x = hash(i) * W + Math.sin(s + i) * 2, y = H - ((s * (8 + hash(i + 3) * 10) + hash(i + 7) * H) % H); R(ctx, x, y, 1 + (i % 2), 1 + (i % 2), 'rgba(200,255,240,0.7)'); }
    if (L.sparkle || L.stars) for (let i = 0; i < 12 * k; i++) { const tw = (Math.sin(t / 500 + i * 1.7) + 1) / 2; if (tw > 0.8) { const x = hash(i + 77) * W, y = hash(i + 88) * (L.sparkle ? H : hz * 0.8); R(ctx, x - 1, y, 3, 1, '#ffffff'); R(ctx, x, y - 1, 1, 3, '#ffffff'); } }
    if (L.beam) { const a = s * 0.5, bx = W * 0.12, by = hz - 61; ctx.fillStyle = 'rgba(255,240,180,0.10)'; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a) * W, by + Math.sin(a) * W * 0.2 - 14); ctx.lineTo(bx + Math.cos(a) * W, by + Math.sin(a) * W * 0.2 + 14); ctx.fill(); }
    if (L.comets) for (let i = 0; i < 14 * k; i++) { const x = ((hash(i) * W + s * 40 * (0.5 + hash(i + 1))) % (W + 30)) - 15, y = hash(i + 2) * H; R(ctx, x, y, 8 + (i % 3) * 4, 1, i % 4 ? 'rgba(79,240,255,0.5)' : '#d0ffff'); R(ctx, x + 8 + (i % 3) * 4, y, 2, 1, '#ffffff'); }
    if (L.saucers) for (let i = 0; i < 2; i++) { const x = ((hash(i + 40) * W + s * 6 * (i + 1)) % (W + 30)) - 15, y = H * (0.2 + i * 0.3) + Math.sin(s + i) * 4; R(ctx, x, y, 12, 3, '#9a8ad0'); R(ctx, x + 4, y - 3, 4, 3, '#bfe8ff'); R(ctx, x + 2 + (Math.floor(t / 300) % 3) * 3, y + 1, 1, 1, '#fff07a'); }
    if (L.drift) for (let i = 0; i < 6 * k; i++) { const r = 2 + hash(i + 3) * 5, x = ((hash(i) * W + s * (3 + hash(i + 1) * 5)) % (W + 12)) - 6, y = hash(i + 2) * H; R(ctx, x, y, r, r - 1, '#5a4a68'); R(ctx, x, y, r - 1, 1, '#7a6a88'); }
    if (L.swarm) for (let i = 0; i < 18 * k; i++) { R(ctx, (hash(i) * W + Math.sin(s * 2 + i) * 6 + s * 4) % W, (hash(i + 4) * H * 0.7 + Math.cos(s * 1.5 + i) * 4), 1, 1, '#9ccf4f'); }
    if (L.hole) for (let i = 0; i < 20 * k; i++) { const a = s * 1.2 + i * 0.6, r = 18 + (i % 10) * 6; R(ctx, W * 0.5 + Math.cos(a) * r * 1.9, H * 0.38 + Math.sin(a) * r * 0.5, 1, 1, '#ffd0a0'); }
  }
  return { resize, draw, get scale() { return scale; }, get size() { return [W, H]; } };
}

const thumbs = new Map();
/**
 * A still picture of a world's scene, W×H scene pixels (sky, clouds, far layer, sea), made once and kept:
 * the world pickers and the versus stage show it scaled up.
 */
export function sceneThumb(world, W = 80, H = 45) {
  W = Math.max(8, Math.round(W)); H = Math.max(8, Math.round(H));
  const key = `${world.backdrop}|${W}x${H}`;
  if (thumbs.has(key)) return thumbs.get(key);
  const L = lookOf(world), hz = Math.round(H * (L.under ? 0.98 : L.space ? 0.99 : 0.62));
  const [c, x] = mk(W, H);
  x.drawImage(skyLayer(L, W, H), 0, 0);
  const cl = cloudLayer(L, W, H); if (cl) x.drawImage(cl, 0, 0);
  if (L.far !== 'none') x.drawImage(farLayer(L, W, H, hz), 0, 0);
  if (!L.space) { const s = seaLayer(L, W, H, hz); if (s) x.drawImage(s, 0, 0); }
  if (thumbs.size > 80) thumbs.clear();
  thumbs.set(key, c);
  return c;
}
/** Copies a world's still picture into a canvas element (the element keeps its own size). */
export function paintThumb(canvas, world, W, H) {
  const img = sceneThumb(world, W, H);
  canvas.width = img.width; canvas.height = img.height;
  const x = canvas.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0);
  return canvas;
}

/** The title's ship: a little galleon bobbing across the sea (drawn on the scene). */
export function titleShip(ctx, W, H, t, hz) {
  const x = Math.round(W * (W > 260 ? 0.16 : 0.22) + Math.sin(t / 4000) * W * 0.04), y = Math.round(hz + (H - hz) * 0.35 + Math.sin(t / 600) * 1.2);
  const P = (dx, dy, w, hh, col) => R(ctx, x + dx, y + dy, w, hh, col);
  P(-22, 4, 46, 3, 'rgba(0,0,0,0.18)');
  P(-20, -2, 40, 6, '#7a4a28'); P(-18, 4, 36, 2, '#5a3018'); P(-20, -2, 40, 1, '#a86a3a'); P(20, -4, 4, 4, '#7a4a28'); P(-22, -5, 5, 4, '#6a3c20');
  for (let k = -16; k < 18; k += 6) P(k, 0, 2, 2, '#ffe28a');
  P(-2, -34, 2, 32, '#4a2a16'); P(-12, -30, 2, 26, '#4a2a16');
  P(-1, -32, 16, 12, '#f4ecd8'); P(-1, -20, 14, 10, '#e8dcc0'); P(-11, -28, 9, 9, '#f4ecd8'); P(-11, -19, 8, 7, '#e8dcc0');
  P(-2, -40, 10, 6, '#d8483a'); P(-2, -38, 10, 1, '#f2c14e');
  const f = Math.floor(t / 300) % 2;
  P(22 + f, 3, 3, 1, '#ffffff'); P(-26 - f, 4, 3, 1, '#e0f6ff');
}

// ---------------------------------------------------------------- the world map
/** Where each world sits on the map (in map pixels). wide: landscape map 640×360, else portrait 360×640. */
const AT_WIDE = [[42, 236], [100, 214], [158, 238], [216, 212], [274, 236], [332, 210], [390, 232], [446, 186], [404, 128], [344, 104], [286, 128], [226, 100], [166, 124], [106, 96], [50, 56]];
const AT_TALL = [[56, 448], [146, 446], [222, 408], [150, 378], [62, 352], [112, 312], [204, 296], [232, 248], [168, 214], [80, 200], [36, 156], [116, 138], [208, 118], [150, 72], [60, 40]];
// the first layout (480×270 / 270×480) stretched onto the bigger map, leaving room round the edges for the pictures
const fitAt = (a, [x0, xk, x1], [y0, yk, y1]) => a.map(([x, y]) => [Math.round(x0 + (x - x1) * xk), Math.round(y0 + (y - y1) * yk)]);
export const MAP = {
  wide: { w: 640, h: 360, hz: 188, at: fitAt(AT_WIDE, [0, 4 / 3, 0], [60, 250 / 182, 56]) },
  tall: { w: 360, h: 640, hz: 341, at: fitAt(AT_TALL, [48, 1.347, 36], [56, 1.284, 40]) },
};
/** One world's picture on the map, drawn at 1 dot per pixel into a small canvas (the map shows it at 2×). */
function mapIcon(x, cx, cy, w) {
  const P = (dx, dy, ww, hh, col) => R(x, cx + dx, cy + dy, ww, hh, col);
  const st = w.backdrop, p = w.pal, space = w.kind === 'space';
  // the ground it stands on: a sandy island ringed with shallows, or a small planet
  if (space) { for (let yy = -9; yy <= 9; yy++) { const ww = Math.round(Math.sqrt(81 - yy * yy) * 1.15); P(-ww, yy + 4, ww * 2, 1, yy < -3 ? shade(p.accent, 0.18) : yy > 5 ? shade(p.accent, -0.3) : p.accent); } P(-6, -3, 3, 2, 'rgba(255,255,255,0.5)'); }
  else { P(-15, 9, 30, 3, 'rgba(160,230,255,0.55)'); P(-13, 7, 26, 3, '#e8d8a0'); P(-11, 6, 22, 1, '#f4e8b8'); }
  switch (st) {
    case 'waves': P(-10, 1, 20, 6, '#5aa05a'); P(-8, 0, 16, 1, '#7ac07a'); P(-1, -13, 2, 14, '#7a5a3a'); P(-7, -15, 14, 3, '#3a8a4a'); P(-4, -17, 8, 2, '#4a9a5a'); P(4, 2, 4, 3, '#8a5a3a'); P(4, 1, 4, 1, '#c8483a'); break;
    case 'bubbles': P(-11, 2, 22, 6, '#2a9a8a'); P(-9, -6, 4, 10, '#ff8a9a'); P(-3, -11, 4, 15, '#ff9f6b'); P(4, -5, 4, 9, '#ffb0c0'); P(-12, -12, 2, 2, '#c8ffe8'); P(9, -15, 2, 2, '#c8ffe8'); P(7, -9, 1, 1, '#c8ffe8'); break;
    case 'gulls': P(-11, 2, 22, 6, '#8a7a6a'); P(-9, -10, 7, 14, '#7a6a5a'); P(2, -15, 8, 19, '#6a5a4a'); P(3, -17, 6, 2, '#f4f4f0'); P(-6, -19, 2, 1, '#ffffff'); P(-3, -20, 2, 1, '#ffffff'); P(-4, -19, 1, 1, '#ffffff'); break;
    case 'snow': P(-12, 2, 24, 6, '#dcecf6'); P(-8, -10, 16, 13, '#f4fbff'); P(-8, -10, 5, 13, '#a8cce0'); P(-2, -14, 6, 4, '#ffffff'); P(5, -4, 5, 7, '#c8e0f0'); break;
    case 'current': P(-12, -2, 6, 10, '#4a5458'); P(6, -4, 6, 12, '#4a5458'); P(-12, -3, 6, 1, '#6a7478'); P(6, -5, 6, 1, '#6a7478'); for (let k = 0; k < 3; k++) P(-5 + k * 4, 1 + k, 3, 1, '#c8e8f4'); P(-5, -9, 2, 7, '#3a4448'); P(-4, -10, 5, 3, '#e8e0d0'); break;
    case 'embers': P(-12, 2, 24, 6, '#3a1a14'); P(-10, -5, 20, 8, '#4a2018'); P(-6, -11, 12, 7, '#5a2818'); P(-2, -12, 4, 2, '#ff8a3d'); P(-1, -17, 2, 5, '#ffd23f'); P(-3, -14, 1, 2, '#ff6a2a'); P(2, -15, 1, 2, '#ff6a2a'); break;
    case 'shimmer': P(-11, 3, 22, 5, '#a898dc'); P(-1, -15, 2, 18, '#f4e8ff'); P(-6, -8, 4, 11, '#d3c2ff'); P(3, -10, 4, 13, '#c3b2f2'); P(-3, -12, 2, 4, '#ffffff'); break;
    case 'beam': P(-11, 3, 22, 5, '#3a3a4a'); P(-3, -15, 6, 18, '#e8e0d0'); P(-3, -11, 6, 3, '#c8483a'); P(-3, -4, 6, 3, '#c8483a'); P(-4, -19, 8, 4, '#ffe28a'); P(4, -18, 12, 2, 'rgba(255,240,180,0.7)'); break;
    case 'stars': for (let k = -2; k <= 2; k++) { P(k * 4, -8, 1, 14, '#9a9aff'); P(-8, k * 3 - 1, 17, 1, '#9a9aff'); } P(-2, -3, 5, 5, '#5ef2d6'); break;
    case 'asteroids': P(-9, -5, 9, 7, '#9a8aa8'); P(2, -1, 7, 6, '#7a6a88'); P(-3, -12, 5, 4, '#aa9ab8'); P(-8, -5, 3, 1, '#c8b8d8'); break;
    case 'nebula': P(-12, -6, 24, 10, 'rgba(255,143,208,0.6)'); P(-8, -10, 16, 6, 'rgba(178,141,255,0.7)'); P(-6, -2, 12, 3, '#9a8ad0'); P(-3, -5, 6, 3, '#bfe8ff'); break;
    case 'streams': for (let k = 0; k < 3; k++) P(-11 + k * 3, -8 + k * 5, 18, 2, k % 2 ? '#4ff0ff' : '#ffe04f'); P(5, -9, 4, 4, '#ffffff'); break;
    case 'vortex': for (let k = 0; k < 28; k++) { const a = k * 0.226; P(Math.round(Math.cos(a) * 11), Math.round(Math.sin(a) * 4) - 3, 2, 1, k % 2 ? '#ffb070' : '#ffd0a0'); } P(-4, -7, 8, 8, '#000000'); break;
    case 'halo': for (let k = 0; k < 30; k++) { const a = k * 0.21; P(Math.round(Math.cos(a) * 12), Math.round(Math.sin(a) * 5) - 3, 2, 2, '#9fd8ff'); } P(-3, -6, 6, 6, '#24345e'); break;
    case 'hive': P(-9, -12, 18, 20, '#6a4210'); for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) P(-7 + k * 5 + (j % 2) * 2, -10 + j * 6, 4, 4, '#ffb03f'); P(-11, 7, 22, 2, '#3a2208'); break;
    default: P(-8, -8, 16, 16, p.accent);
  }
}
const iconCache = new Map();
/** The picture of a world on the map: 40×40 dots (locked: dimmed and greyed), cached. */
function islandArt(w, locked) {
  const key = `${w.id}|${locked ? 1 : 0}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const [c, x] = mk(40, 40);
  mapIcon(x, 20, 24, w);
  if (locked) {
    // greyed and darkened, but the shape still reads
    const d = x.getImageData(0, 0, 40, 40), a = d.data;
    for (let i = 0; i < a.length; i += 4) { const g = (a[i] * 0.3 + a[i + 1] * 0.55 + a[i + 2] * 0.15) * 0.62 + 18; a[i] = g; a[i + 1] = g; a[i + 2] = g + 14; }
    x.putImageData(d, 0, 0);
  }
  iconCache.set(key, c);
  return c;
}
/** A tiny padlock (9×10) at x, y. */
function padlock(ctx, x, y) {
  R(ctx, x + 1, y, 7, 6, '#24140c'); R(ctx, x + 2, y + 1, 5, 4, '#24140c'); R(ctx, x + 3, y + 1, 3, 3, 'rgba(0,0,0,0)');
  R(ctx, x + 2, y + 1, 1, 4, '#c8c0d0'); R(ctx, x + 6, y + 1, 1, 4, '#c8c0d0'); R(ctx, x + 3, y, 3, 1, '#c8c0d0');
  R(ctx, x, y + 4, 9, 6, '#24140c'); R(ctx, x + 1, y + 5, 7, 4, '#f2c14e'); R(ctx, x + 4, y + 6, 1, 2, '#24140c');
}
/** The parts of the map that never move (sky, planet, sea, route, islands, plates): painted once per state. */
let mapBase = null, mapBaseKey = '';
function paintMapBase(worlds, nodes, M) {
  const key = `${M.w}|${nodes.map((n) => `${n.open ? 1 : 0}${n.stars}${n.bossDone ? 1 : 0}${n.boss ? 1 : 0}${n.next ? 1 : 0}`).join('')}`;
  if (mapBase && mapBaseKey === key) return mapBase;
  const W = M.w, H = M.h, hz = M.hz;
  const [c, ctx] = mk(W, H);
  // space above, sea below, a sunset glow at the horizon
  const sky = ['#0b0a24', '#141238', '#201a4a', '#3a2458', '#6a3a62', '#b8606a', '#f0a070'];
  const bh = hz / sky.length;
  sky.forEach((col, i) => { R(ctx, 0, i * bh, W, bh + 1, col); if (i) for (let xx = i % 2; xx < W; xx += 2) R(ctx, xx, i * bh, 1, 1, sky[i - 1]); });
  for (let k = 0; k < 200; k++) R(ctx, hash(k + 1) * W, hash(k + 2) * hz * 0.85, 1, 1, k % 9 ? 'rgba(255,255,255,0.45)' : '#ffffff');
  disc(ctx, W * 0.8, hz * 0.28, 18, '#5a5ac8'); disc(ctx, W * 0.8 - 5, hz * 0.28 - 5, 13, '#7a7ae0');
  const sea = ['#2f7cb2', '#2a72a6', '#246698', '#1f5c8c', '#1c5684'];
  const sh = (H - hz) / sea.length;
  sea.forEach((col, i) => R(ctx, 0, hz + i * sh, W, sh + 1, col));
  R(ctx, 0, hz, W, 2, '#ffd8a0');
  // the route: dashes between the worlds, gold where you can sail
  for (let i = 0; i + 1 < M.at.length && i + 1 < worlds.length; i++) {
    const [ax, ay] = M.at[i], [bx, by] = M.at[i + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 7);
    const done = nodes[i + 1]?.open;
    for (let k = 2; k < n - 1; k++) { const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n; R(ctx, x - 1, y - 1, 4, 4, '#24140c'); R(ctx, x - 1, y - 1, 3, 3, done ? '#f2c14e' : '#7a7088'); }
  }
  worlds.forEach((w, i) => {
    const [x, y] = M.at[i], n = nodes[i];
    ctx.drawImage(islandArt(w, !n.open), x - 40, y - 52, 80, 80);
    // the number on a round brass badge (grey when locked)
    const bx = x - 7, by = y + 26;
    R(ctx, bx - 1, by, 16, 12, '#24140c'); R(ctx, bx, by - 1, 14, 14, '#24140c');
    R(ctx, bx, by + 1, 14, 10, n.open ? '#e8b440' : '#6a6070'); R(ctx, bx + 1, by, 12, 12, n.open ? '#e8b440' : '#6a6070'); R(ctx, bx + 1, by, 12, 2, n.open ? '#ffe08a' : '#8a8090');
    pixelText(ctx, String(i + 1), x, by + 3, { s: 1, col: n.open ? '#24140c' : '#d8d0e0', align: 'center' });
    if (!n.open) padlock(ctx, x + 12, y - 6);
    else {
      // a boss still to beat: a small red pennant; beaten: a gold crown; the stars you have
      if (n.boss) {
        const fx = x + 18, fy = y - 30;
        R(ctx, fx, fy, 1, 16, '#4a2a16');
        if (n.bossDone) { R(ctx, fx - 4, fy - 4, 9, 4, '#f2c14e'); R(ctx, fx - 4, fy - 6, 1, 2, '#f2c14e'); R(ctx, fx, fy - 6, 1, 2, '#f2c14e'); R(ctx, fx + 4, fy - 6, 1, 2, '#f2c14e'); }
        else { R(ctx, fx + 1, fy, 8, 2, '#d8483a'); R(ctx, fx + 1, fy + 2, 6, 2, '#d8483a'); R(ctx, fx + 1, fy + 4, 3, 1, '#d8483a'); }
      }
      for (let s = 0; s < n.max; s++) { const sx = x - (n.max * 7) / 2 + s * 7 + 1, sy = y + 41; const col = s < n.stars ? '#f2c14e' : '#3a3048'; R(ctx, sx + 1, sy - 1, 3, 6, '#24140c'); R(ctx, sx - 1, sy + 1, 7, 2, '#24140c'); R(ctx, sx + 2, sy, 1, 4, col); R(ctx, sx, sy + 1, 5, 2, col); }
    }
  });
  mapBase = c; mapBaseKey = key;
  return c;
}
/**
 * Paints the map. nodes: [{ open, stars, max, boss, bossDone, next }], sel: the chosen world, ship: [x, y] (map px),
 * wide: which layout. The still parts come from a picture made once; only the waves, the twinkle, the ring round the
 * chosen world and the ship are drawn each time.
 */
export function paintMap(ctx, worlds, nodes, { wide, t = 0, ship = null, sel = -1, still = false }) {
  const M = wide ? MAP.wide : MAP.tall, W = M.w, H = M.h, hz = M.hz;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(paintMapBase(worlds, nodes, M), 0, 0);
  if (!still) {
    for (let k = 0; k < 14; k++) if (Math.sin(t / 700 + k * 1.7) > 0.7) { const x = hash(k + 300) * W, y = hash(k + 301) * hz * 0.8; R(ctx, x - 1, y, 3, 1, '#ffffff'); R(ctx, x, y - 1, 1, 3, '#ffffff'); }
  }
  for (let row = 0; row < 16; row++) { const y = hz + 8 + row * ((H - hz) / 16), off = still ? 0 : Math.floor(t / (300 + row * 40)) % 16; for (let x = (row * 5 + off) % 24; x < W; x += 24) R(ctx, x, y, 4, 1, 'rgba(224,246,255,0.4)'); }
  if (sel >= 0) {
    // the chosen world: a gold ring of corner marks that breathes
    const [x, y] = M.at[sel], r = 34 + (still ? 0 : Math.floor(t / 300) % 2 * 2);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const cx = x + sx * r, cy = y - 12 + sy * r; R(ctx, sx < 0 ? cx : cx - 8, cy - 1, 9, 3, '#f2c14e'); R(ctx, cx - 1, sy < 0 ? cy : cy - 8, 3, 9, '#f2c14e'); }
  }
  if (ship) {
    // you are here: a ship (a rocket above the horizon) with a YOU tag
    const [x, y] = ship, bob = still ? 0 : Math.round(Math.sin(t / 300));
    const space = y < hz;
    const S = (dx, dy, w, hh, col) => R(ctx, x + dx * 2, y + dy * 2 + bob, w * 2, hh * 2, col);
    S(-7, -2, 14, 4, space ? '#c8ccd8' : '#7a4a28'); S(-5, 2, 10, 2, space ? '#8a8ea8' : '#5a3018'); S(-7, -2, 14, 1, space ? '#e8ecf8' : '#a86a3a');
    S(-1, -13, 1, 11, '#4a2a16'); S(0, -12, 6, 6, '#f4ecd8'); S(0, -7, 5, 1, '#d8ccb0'); S(0, -15, 4, 2, '#d8483a');
    if (space) S(-9 - (Math.floor(t / 100) % 2), -1, 2, 2, '#ffb03f');
    else S(8 + (Math.floor(t / 300) % 2), 2, 2, 1, '#ffffff');
    const tx = x - 11, ty = y - 44 + bob;
    R(ctx, tx - 1, ty - 1, 24, 11, '#24140c'); R(ctx, tx, ty, 22, 9, '#4fd8c0'); R(ctx, x - 1, ty + 9, 3, 3, '#24140c');
    pixelText(ctx, 'YOU', x + 1, ty + 1, { s: 1, col: '#062a24', align: 'center' });
  }
}
