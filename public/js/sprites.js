// All the art, drawn in code: chibi captains (big heads, flat colour blocks, one or
// two shades, no outlines), ships and creatures on the grid, and the moving
// backdrops of each world. Nothing here is loaded from a file.

// ---------- colour helpers ----------
function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const toHex = (r, g, b) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
/** Lighter (amt > 0) or darker (amt < 0) version of a hex colour. */
export function shade(hex, amt) {
  const [r, g, b] = hexToRgb(hex);
  return amt >= 0 ? toHex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt) : toHex(r * (1 + amt), g * (1 + amt), b * (1 + amt));
}
export function mix(a, b, t) { const x = hexToRgb(a), y = hexToRgb(b); return toHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); }
function hsl(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return toHex(255 * f(0), 255 * f(8), 255 * f(4));
}
const hash = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };

// ---------- captains: a 24 × 36 chibi on a pixel buffer ----------
export const SPRITE_W = 24, SPRITE_H = 36;
function buf() { return Array.from({ length: SPRITE_H }, () => new Array(SPRITE_W).fill(null)); }
function rect(b, x, y, w, h, c) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (j >= 0 && j < SPRITE_H && i >= 0 && i < SPRITE_W) b[j][i] = c; }
const px = (b, x, y, c) => rect(b, x, y, 1, 1, c);

/** The outfit a captain wears when their look doesn't name one: by kind, else picked from their colours (stable). */
function bodyFor(look) {
  const sp = look.species || 'human';
  if (sp === 'robot' || sp === 'golem' || sp === 'insect') return 'armor';
  if (sp === 'void' || sp === 'glass' || sp === 'crystal') return 'robe';
  if (sp === 'yeti') return 'cloak';
  if (sp === 'fish') return 'vest';
  if (look.hat === 'fur' || look.hat === 'witch') return look.hat === 'fur' ? 'cloak' : 'robe';
  const key = `${look.coat}${look.hair}${look.skin}${look.style}`;
  let n = 0;
  for (const ch of key) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return ['coat', 'cloak', 'vest', 'robe', 'coat', 'armor'][Math.floor(hash(n) * 6)];
}

/** The pixels of a captain (or a boss) as rows of colours (null = see-through). */
export function captainPixels(look, { blink = false, boss = false, pose = '' } = {}) {
  const b = buf();
  const sp = look.species || 'human';
  const skin = look.skin, skinD = shade(skin, -0.18), hair = look.hair, hairD = shade(hair, -0.22), hairL = shade(hair, 0.18);
  const coat = look.coat, coatD = shade(coat, -0.22), coatL = shade(coat, 0.14), trim = look.coat2, belt = look.belt || '#4a3524';
  const eye = look.eye || '#231c1a';
  // legs and boots
  rect(b, 8, 30, 3, 3, shade(coat, -0.4)); rect(b, 13, 30, 3, 3, shade(coat, -0.4));
  rect(b, 7, 33, 4, 2, '#3a2a22'); rect(b, 13, 33, 4, 2, '#3a2a22');
  if (sp === 'robot') { rect(b, 8, 30, 3, 3, shade(skin, -0.3)); rect(b, 13, 30, 3, 3, shade(skin, -0.3)); rect(b, 7, 33, 4, 2, shade(skin, -0.45)); rect(b, 13, 33, 4, 2, shade(skin, -0.45)); }
  if (sp === 'golem' || sp === 'yeti') { rect(b, 7, 30, 4, 5, sp === 'yeti' ? hairD : shade(skin, -0.2)); rect(b, 13, 30, 4, 5, sp === 'yeti' ? hairD : shade(skin, -0.2)); }
  // body: one of five outfits, so a row of captains reads as different people, not one coat in new colours
  const outfit = boss ? 'cloak' : look.body || bodyFor(look);
  const gold = '#d9b45a';
  if (outfit === 'robe') {
    // a long robe down to the boots, a sash, wide sleeves
    rect(b, 6, 18, 12, 14, coat); rect(b, 5, 26, 14, 6, coat); rect(b, 5, 26, 1, 6, coatD); rect(b, 18, 26, 1, 6, coatD);
    rect(b, 6, 18, 2, 8, coatD); rect(b, 16, 18, 2, 8, coatD); rect(b, 8, 18, 1, 13, coatL);
    rect(b, 5, 31, 14, 1, trim); rect(b, 11, 18, 2, 4, trim); rect(b, 10, 18, 4, 1, trim);
    rect(b, 6, 23, 12, 2, belt); rect(b, 14, 25, 2, 4, belt);
    rect(b, 3, 19, 3, 7, coat); rect(b, 18, 19, 3, 7, coat); rect(b, 3, 25, 3, 1, trim); rect(b, 18, 25, 3, 1, trim);
    rect(b, 4, 26, 2, 2, skin); rect(b, 18, 26, 2, 2, skin);
  } else if (outfit === 'cloak') {
    // a cape behind, a fur or cloth collar, a tunic under it (bosses wear this, with shoulder plates)
    const cape = shade(coat, -0.38);
    rect(b, 4, 18, 16, 14, cape); rect(b, 3, 22, 1, 10, cape); rect(b, 20, 22, 1, 10, cape);
    rect(b, 7, 18, 10, 12, coat); rect(b, 7, 18, 1, 12, coatD); rect(b, 16, 18, 1, 12, coatD); rect(b, 9, 18, 1, 11, coatL);
    rect(b, 7, 28, 10, 2, coatD); rect(b, 7, 24, 10, 2, belt); rect(b, 11, 24, 2, 2, gold);
    rect(b, 5, 17, 14, 2, trim); rect(b, 6, 19, 2, 1, trim); rect(b, 16, 19, 2, 1, trim); px(b, 11, 19, gold); px(b, 12, 19, gold);
    rect(b, 4, 20, 2, 6, cape); rect(b, 18, 20, 2, 6, cape);
    rect(b, 4, 26, 2, 2, skin); rect(b, 18, 26, 2, 2, skin);
    if (boss) { rect(b, 3, 17, 4, 3, trim); rect(b, 17, 17, 4, 3, trim); rect(b, 3, 17, 4, 1, shade(trim, 0.3)); rect(b, 17, 17, 4, 1, shade(trim, 0.3)); }
  } else if (outfit === 'armor') {
    // a plated chest, shoulder pads, a plain belt
    rect(b, 6, 18, 12, 12, coat); rect(b, 6, 18, 2, 12, coatD); rect(b, 16, 18, 2, 12, coatD); rect(b, 6, 28, 12, 2, coatD);
    const plate = shade(trim, -0.1);
    rect(b, 8, 19, 8, 5, plate); rect(b, 8, 19, 8, 1, shade(plate, 0.3)); rect(b, 8, 23, 8, 1, shade(plate, -0.25));
    px(b, 9, 21, shade(plate, -0.35)); px(b, 14, 21, shade(plate, -0.35));
    rect(b, 6, 25, 12, 1, belt);
    rect(b, 3, 18, 4, 3, plate); rect(b, 17, 18, 4, 3, plate); rect(b, 3, 18, 4, 1, shade(plate, 0.3)); rect(b, 17, 18, 4, 1, shade(plate, 0.3));
    rect(b, 4, 21, 2, 5, coat); rect(b, 18, 21, 2, 5, coat);
    rect(b, 4, 26, 2, 2, skin); rect(b, 18, 26, 2, 2, skin);
  } else if (outfit === 'vest') {
    // a shirt with rolled sleeves and an open vest
    const shirt = shade(trim, 0.15);
    rect(b, 6, 18, 12, 12, shirt); rect(b, 6, 18, 4, 11, coat); rect(b, 14, 18, 4, 11, coat); rect(b, 6, 18, 1, 11, coatD); rect(b, 17, 18, 1, 11, coatD);
    rect(b, 10, 18, 4, 2, shade(shirt, -0.12)); px(b, 11, 21, shade(shirt, -0.3)); px(b, 11, 23, shade(shirt, -0.3));
    rect(b, 6, 25, 12, 2, belt); rect(b, 11, 25, 2, 2, gold); rect(b, 6, 27, 12, 3, shade(coat, -0.3));
    rect(b, 4, 19, 2, 4, shirt); rect(b, 18, 19, 2, 4, shirt); rect(b, 4, 23, 2, 3, skin); rect(b, 18, 23, 2, 3, skin);
    rect(b, 4, 26, 2, 2, skin); rect(b, 18, 26, 2, 2, skin);
  } else {
    // the long coat with a centre trim, a belt and a buckle
    rect(b, 6, 18, 12, 12, coat); rect(b, 6, 18, 2, 12, coatD); rect(b, 16, 18, 2, 12, coatD);
    rect(b, 11, 18, 2, 12, trim); rect(b, 8, 18, 1, 12, coatL);
    rect(b, 6, 28, 12, 2, coatD);
    rect(b, 6, 24, 12, 2, belt); rect(b, 11, 24, 2, 2, gold);
    rect(b, 4, 19, 2, 7, coat); rect(b, 18, 19, 2, 7, coat); rect(b, 4, 19, 1, 7, coatD); rect(b, 19, 19, 1, 7, coatD);
    rect(b, 4, 26, 2, 2, skin); rect(b, 18, 26, 2, 2, skin);
  }
  if (sp === 'yeti') { rect(b, 4, 19, 2, 7, hair); rect(b, 18, 19, 2, 7, hair); }
  // head
  const hx = 5, hy = 3, hw = 14, hh = 15;
  rect(b, hx, hy + 2, hw, hh - 3, skin); rect(b, hx + 1, hy + 1, hw - 2, 1, skin); rect(b, hx + 1, hy + hh - 1, hw - 2, 1, skin);
  rect(b, hx, hy + hh - 4, hw, 2, skinD); // jaw shade
  if (sp === 'alien' || sp === 'insect') { rect(b, hx - 1, hy + 3, hw + 2, 8, skin); rect(b, hx - 1, hy + 9, 1, 2, skinD); }
  if (sp === 'robot') { rect(b, hx, hy + 1, hw, hh - 1, skin); rect(b, hx, hy + 1, hw, 2, shade(skin, 0.2)); rect(b, hx, hy + hh - 2, hw, 2, shade(skin, -0.25)); px(b, hx + 1, hy + 4, shade(skin, -0.35)); px(b, hx + hw - 2, hy + 4, shade(skin, -0.35)); }
  if (sp === 'golem') { for (let k = 0; k < 6; k++) px(b, hx + 1 + Math.floor(hash(k + 3) * (hw - 2)), hy + 3 + Math.floor(hash(k + 11) * (hh - 6)), hair); rect(b, hx, hy + 1, hw, 2, shade(skin, 0.12)); }
  if (sp === 'crystal' || sp === 'glass') { rect(b, hx + 2, hy + 2, 3, 2, shade(skin, 0.4)); rect(b, hx + hw - 4, hy + hh - 5, 2, 2, shade(skin, -0.15)); }
  if (sp === 'fish') { rect(b, hx - 2, hy + 6, 2, 5, shade(skin, -0.12)); rect(b, hx + hw, hy + 6, 2, 5, shade(skin, -0.12)); px(b, hx - 2, hy + 6, shade(skin, 0.2)); px(b, hx + hw + 1, hy + 6, shade(skin, 0.2)); for (let k = 0; k < 4; k++) px(b, hx + 3 + k * 3, hy + 3, skinD); }
  if (sp === 'void') rect(b, hx + 2, hy + 5, hw - 4, 8, shade(skin, -0.35));
  // hair
  const st = look.style || 'short';
  if (sp !== 'robot' && st !== 'none') {
    if (st === 'bald') { rect(b, hx, hy + 5, 2, 4, hair); rect(b, hx + hw - 2, hy + 5, 2, 4, hair); }
    else if (st === 'hood') { rect(b, hx - 1, hy - 1, hw + 2, 5, hair); rect(b, hx - 1, hy, 2, hh, hair); rect(b, hx + hw - 1, hy, 2, hh, hair); rect(b, hx, hy - 1, hw, 1, hairL); rect(b, 5, 17, 14, 2, hair); }
    else if (st === 'shaggy') { rect(b, hx - 1, hy - 1, hw + 2, 6, hair); rect(b, hx - 1, hy, 2, hh - 2, hair); rect(b, hx + hw - 1, hy, 2, hh - 2, hair); for (let k = 0; k < 7; k++) px(b, hx + k * 2, hy + 5, hair); rect(b, hx + 1, hy - 1, 5, 1, hairL); }
    else if (st === 'flame') { rect(b, hx + 1, hy - 1, hw - 2, 3, hair); for (let k = 0; k < 5; k++) rect(b, hx + 1 + k * 3, hy - 3 + (k % 2), 2, 2, k % 2 ? hairL : hair); }
    else {
      rect(b, hx, hy, hw, 4, hair); rect(b, hx + 1, hy - 1, hw - 2, 1, hair); rect(b, hx + 2, hy - 1, 4, 1, hairL);
      rect(b, hx, hy + 3, 2, 5, hair); rect(b, hx + hw - 2, hy + 3, 2, 5, hair); rect(b, hx + 2, hy + 4, 4, 1, hairD);
      if (st === 'long') { rect(b, hx - 1, hy + 3, 2, 13, hair); rect(b, hx + hw - 1, hy + 3, 2, 13, hair); rect(b, hx - 1, hy + 10, 1, 6, hairD); }
      if (st === 'bun') { rect(b, hx + 4, hy - 4, 6, 4, hair); rect(b, hx + 5, hy - 4, 2, 1, hairL); }
      if (st === 'braids') { rect(b, hx - 1, hy + 6, 2, 11, hair); rect(b, hx + hw - 1, hy + 6, 2, 11, hair); for (let k = 0; k < 5; k++) { px(b, hx - 1, hy + 7 + k * 2, hairD); px(b, hx + hw, hy + 7 + k * 2, hairD); } }
      if (st === 'curly') { for (let k = 0; k < 8; k++) rect(b, hx - 1 + k * 2, hy - 2 + (k % 2), 2, 2, k % 3 ? hair : hairL); rect(b, hx - 1, hy + 3, 2, 7, hair); rect(b, hx + hw - 1, hy + 3, 2, 7, hair); }
      if (st === 'spiky') { for (let k = 0; k < 5; k++) rect(b, hx + k * 3, hy - 3, 2, 3, k % 2 ? hairL : hair); }
      if (st === 'ponytail') { rect(b, hx + hw, hy + 2, 3, 3, hair); rect(b, hx + hw + 1, hy + 5, 2, 7, hair); rect(b, hx + hw + 1, hy + 9, 2, 3, hairD); }
      if (st === 'bob') { rect(b, hx - 1, hy + 3, 2, 9, hair); rect(b, hx + hw - 1, hy + 3, 2, 9, hair); rect(b, hx, hy + 4, hw, 1, hairD); }
    }
  }
  // eyes
  const ey = hy + 8;
  if (blink) { rect(b, hx + 3, ey + 1, 2, 1, skinD); rect(b, hx + hw - 5, ey + 1, 2, 1, skinD); }
  else if (sp === 'robot') { rect(b, hx + 2, ey - 1, hw - 4, 3, '#1a1e26'); rect(b, hx + 3, ey, 3, 1, eye); rect(b, hx + hw - 6, ey, 3, 1, eye); }
  else if (sp === 'alien' || sp === 'insect') { rect(b, hx + 1, ey - 1, 4, 3, eye); rect(b, hx + hw - 5, ey - 1, 4, 3, eye); px(b, hx + 2, ey - 1, '#ffffff'); px(b, hx + hw - 4, ey - 1, '#ffffff'); }
  else if (sp === 'fish') { rect(b, hx + 2, ey - 1, 3, 3, '#f4f4f0'); rect(b, hx + hw - 5, ey - 1, 3, 3, '#f4f4f0'); rect(b, hx + 3, ey, 2, 2, eye); rect(b, hx + hw - 4, ey, 2, 2, eye); }
  else if (sp === 'void') { rect(b, hx + 3, ey, 2, 1, eye); rect(b, hx + hw - 5, ey, 2, 1, eye); }
  else { rect(b, hx + 3, ey, 2, 2, eye); rect(b, hx + hw - 5, ey, 2, 2, eye); }
  // cheeks, mouth
  if (sp === 'human' || sp === 'glass' || sp === 'crystal') { px(b, hx + 2, ey + 3, shade(skin, -0.08)); px(b, hx + hw - 3, ey + 3, shade(skin, -0.08)); rect(b, hx + 6, ey + 4, 2, 1, shade(skin, -0.3)); }
  if (sp === 'fish') rect(b, hx + 4, ey + 4, 6, 1, shade(skin, -0.4));
  if (sp === 'insect') { rect(b, hx + 4, ey + 4, 2, 2, shade(skin, -0.35)); rect(b, hx + 8, ey + 4, 2, 2, shade(skin, -0.35)); }
  if (sp === 'golem') rect(b, hx + 4, ey + 4, 6, 1, hair);
  if (sp === 'robot') { for (let k = 0; k < 3; k++) px(b, hx + 5 + k * 2, ey + 4, shade(skin, -0.4)); }
  // beard / whiskers
  const bd = look.beard || 'none', beardC = sp === 'yeti' ? shade(hair, 0.05) : hair;
  if (bd === 'full') { rect(b, hx, ey + 2, 2, 5, beardC); rect(b, hx + hw - 2, ey + 2, 2, 5, beardC); rect(b, hx + 1, ey + 4, hw - 2, 5, beardC); rect(b, hx + 3, ey + 9, hw - 6, 2, beardC); rect(b, hx + 5, ey + 4, 4, 1, shade(skin, -0.3)); rect(b, hx + 2, ey + 6, 3, 1, hairD); rect(b, hx + 8, ey + 7, 3, 1, hairD); }
  if (bd === 'mustache') { rect(b, hx + 3, ey + 3, 8, 1, beardC); px(b, hx + 3, ey + 4, beardC); px(b, hx + 10, ey + 4, beardC); }
  if (bd === 'goatee') { rect(b, hx + 5, ey + 5, 4, 3, beardC); rect(b, hx + 4, ey + 3, 6, 1, beardC); }
  if (bd === 'whiskers') { rect(b, hx - 2, ey + 3, 4, 1, shade(skin, -0.4)); rect(b, hx + hw - 2, ey + 3, 4, 1, shade(skin, -0.4)); rect(b, hx - 1, ey + 5, 3, 1, shade(skin, -0.4)); rect(b, hx + hw - 2, ey + 5, 3, 1, shade(skin, -0.4)); }
  // extras by species
  if (sp === 'robot') { rect(b, 11, 18, 2, 4, look.eye); rect(b, 7, 20, 2, 2, shade(skin, -0.2)); rect(b, 15, 20, 2, 2, shade(skin, -0.2)); }
  if (sp === 'golem') { px(b, 9, 21, hair); px(b, 14, 27, hair); px(b, 7, 26, hair); }
  // hats
  const hat = look.hat || 'none';
  if (hat === 'cap') { rect(b, hx, hy - 1, hw, 4, coatD); rect(b, hx + hw - 3, hy + 2, 5, 2, coatD); rect(b, hx + 5, hy, 3, 2, trim); }
  if (hat === 'tricorn') { rect(b, hx - 2, hy, hw + 4, 3, '#2a1e1e'); rect(b, hx + 1, hy - 3, hw - 2, 3, '#2a1e1e'); rect(b, hx - 2, hy + 2, hw + 4, 1, trim); }
  if (hat === 'bicorne') { rect(b, hx - 3, hy - 1, hw + 6, 3, '#1a1a2a'); rect(b, hx + 2, hy - 4, hw - 4, 3, '#1a1a2a'); rect(b, hx + 6, hy - 3, 2, 2, trim); }
  if (hat === 'captain') { rect(b, hx - 1, hy - 2, hw + 2, 4, '#f0f0ec'); rect(b, hx - 1, hy + 1, hw + 2, 2, '#1a1a2a'); rect(b, hx + 5, hy - 1, 4, 2, trim); }
  if (hat === 'witch') { rect(b, hx - 3, hy + 1, hw + 6, 2, coatD); rect(b, hx + 2, hy - 3, hw - 4, 4, coatD); rect(b, hx + 4, hy - 6, 6, 3, coatD); rect(b, hx + 8, hy - 8, 3, 2, coatD); rect(b, hx + 2, hy - 1, hw - 4, 1, trim); }
  if (hat === 'crown') { rect(b, hx + 2, hy - 3, hw - 4, 3, '#e8c040'); for (let k = 0; k < 4; k++) px(b, hx + 2 + k * 3, hy - 4, '#e8c040'); px(b, hx + 6, hy - 2, '#c83a5a'); }
  if (hat === 'bandana') { rect(b, hx, hy - 1, hw, 4, look.scarf && look.scarf !== 'none' ? look.scarf : '#b33a3a'); rect(b, hx + hw, hy + 1, 2, 3, '#8a2a2a'); for (let k = 0; k < 4; k++) px(b, hx + 2 + k * 3, hy + 1, '#f0e0d0'); }
  if (hat === 'knit') { rect(b, hx, hy - 2, hw, 5, '#5a6a8a'); rect(b, hx, hy + 2, hw, 1, '#3a4a6a'); rect(b, hx + 6, hy - 4, 2, 2, '#e0e0e0'); }
  if (hat === 'fur') { rect(b, hx - 1, hy - 2, hw + 2, 5, '#e8e4dc'); rect(b, hx - 1, hy + 2, hw + 2, 1, '#c8c0b0'); rect(b, hx - 2, hy + 3, 2, 8, '#e8e4dc'); rect(b, hx + hw, hy + 3, 2, 8, '#e8e4dc'); }
  if (hat === 'helmet') { rect(b, hx - 1, hy - 2, hw + 2, 5, '#8a8a6a'); rect(b, hx - 1, hy + 2, hw + 2, 1, '#5a5a4a'); rect(b, hx + 2, hy - 1, 3, 1, '#b8b89a'); }
  if (hat === 'minerhat') { rect(b, hx - 1, hy - 2, hw + 2, 5, '#e8b030'); rect(b, hx + 5, hy - 1, 4, 3, '#f8f0a0'); rect(b, hx - 1, hy + 2, hw + 2, 1, '#a87a20'); }
  if (hat === 'goggles') { rect(b, hx, hy + 3, hw, 2, '#3a2a22'); rect(b, hx + 2, hy + 2, 4, 3, '#7ac8e0'); rect(b, hx + 8, hy + 2, 4, 3, '#7ac8e0'); px(b, hx + 3, hy + 2, '#ffffff'); px(b, hx + 9, hy + 2, '#ffffff'); }
  if (hat === 'glasses') { rect(b, hx + 2, ey - 1, 4, 4, '#2a2a3a'); rect(b, hx + hw - 6, ey - 1, 4, 4, '#2a2a3a'); rect(b, hx + 3, ey, 2, 2, '#a8d0e8'); rect(b, hx + hw - 5, ey, 2, 2, '#a8d0e8'); rect(b, hx + 6, ey, hw - 12, 1, '#2a2a3a'); }
  if (hat === 'antenna') { rect(b, hx + 3, hy - 4, 1, 4, skinD); rect(b, hx + hw - 4, hy - 4, 1, 4, skinD); rect(b, hx + 2, hy - 6, 3, 2, look.eye); rect(b, hx + hw - 5, hy - 6, 3, 2, look.eye); }
  if (hat === 'dish') { rect(b, hx + 3, hy - 3, 8, 2, shade(skin, 0.2)); rect(b, hx + 6, hy - 1, 2, 2, shade(skin, -0.3)); px(b, hx + 7, hy - 5, look.eye); rect(b, hx + 7, hy - 4, 1, 1, shade(skin, -0.3)); }
  if (hat === 'dome') { rect(b, hx + 1, hy - 4, hw - 2, 1, '#b8e0f0'); rect(b, hx - 1, hy - 3, 2, 1, '#b8e0f0'); rect(b, hx + hw - 1, hy - 3, 2, 1, '#b8e0f0'); rect(b, hx - 2, hy - 2, 1, 9, '#b8e0f0'); rect(b, hx + hw + 1, hy - 2, 1, 9, '#b8e0f0'); rect(b, hx - 2, hy + 7, hw + 4, 1, '#8ab8c8'); px(b, hx + 1, hy - 3, '#ffffff'); px(b, hx, hy - 2, '#ffffff'); }
  // scarf
  if (look.scarf && look.scarf !== 'none' && hat !== 'bandana') { rect(b, 6, 17, 12, 2, look.scarf); rect(b, 14, 19, 2, 4, look.scarf); rect(b, 6, 18, 12, 1, shade(look.scarf, -0.2)); }
  // prop in the right hand (screen left)
  const prop = look.prop || 'none';
  const metal = '#b8b8c0', wood = '#8a5a2a';
  if (prop === 'spyglass') { rect(b, 1, 22, 2, 7, '#c8a040'); rect(b, 1, 21, 2, 1, '#5a4a2a'); }
  if (prop === 'net') { for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) if ((i + j) % 2) px(b, i, 21 + j, '#d8c8a0'); }
  if (prop === 'trident') { rect(b, 2, 13, 1, 17, '#e8c040'); rect(b, 0, 13, 5, 1, '#e8c040'); px(b, 0, 12, '#e8c040'); px(b, 4, 12, '#e8c040'); px(b, 2, 11, '#e8c040'); }
  if (prop === 'bag') { rect(b, 1, 24, 4, 5, '#8a6a3a'); rect(b, 1, 24, 4, 1, '#6a4a2a'); }
  if (prop === 'pistol') { rect(b, 1, 25, 4, 2, '#4a4a52'); rect(b, 2, 27, 2, 2, wood); }
  if (prop === 'sword') { rect(b, 2, 14, 1, 12, metal); rect(b, 1, 26, 3, 1, '#c8a040'); rect(b, 2, 27, 1, 2, wood); }
  if (prop === 'staff') { rect(b, 2, 10, 1, 24, wood); rect(b, 1, 8, 3, 3, look.eye); }
  if (prop === 'hammer') { rect(b, 2, 18, 1, 11, wood); rect(b, 0, 16, 5, 3, '#6a6a72'); }
  if (prop === 'wrench') { rect(b, 2, 19, 1, 9, metal); rect(b, 1, 18, 3, 2, metal); px(b, 2, 18, null); }
  if (prop === 'lantern') { rect(b, 1, 25, 4, 5, '#3a3a3a'); rect(b, 2, 26, 2, 3, '#ffd86a'); rect(b, 2, 24, 2, 1, '#3a3a3a'); }
  if (prop === 'orb') { rect(b, 1, 23, 4, 4, look.eye); px(b, 1, 23, null); px(b, 4, 23, null); px(b, 2, 23, '#ffffff'); }
  if (prop === 'book') { rect(b, 0, 24, 5, 5, '#7a2a2a'); rect(b, 1, 25, 3, 3, '#e8e0c8'); }
  if (prop === 'pick') { rect(b, 2, 17, 1, 13, wood); rect(b, 0, 16, 6, 2, metal); px(b, 0, 18, metal); }
  // poses: waving, cheering (a hit!), flinching (we got hit), angry (a ship sank)
  if (pose.startsWith('wave') || pose === 'cheer') {
    const f = pose === 'wave2' ? 1 : 0;
    const arm = (side) => {
      const ax = side > 0 ? 18 : 4;
      for (let j = 19; j < 29; j++) for (let i = ax; i < ax + 2; i++) b[j][i] = null;
      if (side > 0) { rect(b, 18, 15, 2, 4, coat); rect(b, 19, 12, 2, 4, coat); rect(b, 19 + f, 9, 3, 3, skin); }
      else { rect(b, 4, 15, 2, 4, coat); rect(b, 3, 12, 2, 4, coat); rect(b, 2, 9, 3, 3, skin); }
    };
    arm(1);
    if (pose === 'cheer') { arm(-1); rect(b, hx + 5, ey + 3, 4, 2, '#7a2a2a'); rect(b, hx + 6, ey + 4, 2, 1, '#e86a6a'); }
  }
  if (pose === 'flinch' || pose === 'angry') {
    rect(b, hx + 2, ey - 1, 4, 3, skin); rect(b, hx + hw - 6, ey - 1, 4, 3, skin);
    if (pose === 'flinch') { rect(b, hx + 2, ey, 3, 1, eye); px(b, hx + 4, ey + 1, eye); rect(b, hx + hw - 5, ey, 3, 1, eye); px(b, hx + hw - 5, ey + 1, eye); rect(b, hx + hw, hy + 4, 1, 2, '#9fd8ff'); px(b, hx + hw, hy + 3, '#d8f4ff'); }
    else { rect(b, hx + 3, ey, 2, 2, eye); rect(b, hx + hw - 5, ey, 2, 2, eye); px(b, hx + 2, ey - 2, hairD); px(b, hx + 3, ey - 1, hairD); px(b, hx + 4, ey - 1, hairD); px(b, hx + hw - 3, ey - 2, hairD); px(b, hx + hw - 4, ey - 1, hairD); px(b, hx + hw - 5, ey - 1, hairD); rect(b, hx + 5, ey + 4, 4, 1, shade(skin, -0.45)); rect(b, hx + hw - 2, hy + 2, 2, 1, '#e8483a'); rect(b, hx + hw - 1, hy + 1, 1, 3, '#e8483a'); }
  }
  if (boss) {
    // a spiked crown sitting right on top of whatever the head ends in (hair, hat, dome), never floating
    let top = 0;
    while (top < 12 && !b[top].slice(7, 17).some(Boolean)) top++;
    const y = Math.max(0, top - 2);
    rect(b, 6, y + 1, 12, 1, '#e0a820');
    for (let k = 0; k < 5; k++) rect(b, 6 + k * 3 - (k === 4 ? 1 : 0), y, 2, 1, '#ffd23f');
    px(b, 11, y + 1, '#ff4a6a'); px(b, 12, y + 1, '#ff4a6a');
  }
  return b;
}

const spriteCache = new Map();
/** A small canvas with the captain drawn at 1 pixel per art pixel (cached). */
export function captainCanvas(id, look, opts = {}) {
  const key = `${id}|${opts.blink ? 1 : 0}|${opts.boss ? 1 : 0}|${opts.pose || ''}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const c = document.createElement('canvas');
  c.width = SPRITE_W; c.height = SPRITE_H;
  const ctx = c.getContext('2d');
  captainPixels(look, opts).forEach((row, y) => row.forEach((col, x) => { if (col) { ctx.fillStyle = col; ctx.fillRect(x, y, 1, 1); } }));
  spriteCache.set(key, c);
  return c;
}
/** Draws a captain into a canvas element sized for it, with an idle bob and blink at time t (ms). */
export function paintCaptain(canvas, id, look, t = 0, { boss = false, still = false, pose = '', flip = false } = {}) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const seed = [...id].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const blink = !still && !pose && ((t + seed * 97) % 3400) < 140;
  let bob = !still && Math.floor((t + seed * 31) / 520) % 2 ? 1 : 0;
  // poses move too: a wave swings the hand, a cheer hops, a flinch shakes
  let p = pose, dx = 0;
  if (pose === 'wave') p = still || Math.floor(t / 320) % 2 ? 'wave1' : 'wave2';
  if (pose === 'cheer' && !still) bob = Math.floor(t / 180) % 2 ? -2 : 0;
  if (pose === 'flinch' && !still) dx = Math.floor(t / 60) % 2 ? 1 : -1;
  const scale = Math.max(1, Math.floor(Math.min(canvas.width / SPRITE_W, canvas.height / (SPRITE_H + 3))));
  const w = SPRITE_W * scale, h = SPRITE_H * scale;
  const x = Math.floor((canvas.width - w) / 2) + dx * scale, y = Math.floor(canvas.height - h - scale) + bob * scale;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(Math.floor((canvas.width - w) / 2) + 5 * scale, canvas.height - scale * 2, 14 * scale, scale * 2);
  const img = captainCanvas(id, look, { blink, boss, pose: p });
  if (flip) { ctx.save(); ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0, w, h); ctx.restore(); }
  else ctx.drawImage(img, x, y, w, h);
}

// ---------- ships on the grid ----------
const LOOK_TONE = { ice: [205, 30, 78], glass: null, crystal: null, robot: null };
/** The three tones of a ship: base, light, dark. */
export function shipTones(ship) {
  if (ship.look === 'ice') return ['#cfe6f2', '#f4fbff', '#8fb8d0'];
  const s = ship.look === 'robot' ? 18 : ship.look === 'void' ? 28 : 38;
  const l = ship.look === 'void' ? 30 : ship.look === 'golem' ? 32 : 46;
  void LOOK_TONE;
  return [hsl(ship.hue, s, l), hsl(ship.hue, s, l + 14), hsl(ship.hue, s, l - 14)];
}

/**
 * Draws one ship. cells: grid cells [x, y]; cs: cell size in px; ox, oy: where the grid starts;
 * same(x, y): is that grid cell part of this ship (for joining cells); hp/max: damage per cell (optional);
 * alpha: see-through (placing, cloaked). wrapW/H: grid size (for neighbour checks across a wrap).
 */
export function drawShip(ctx, ship, cells, cs, ox, oy, { hp = null, max = null, alpha = 1, t = 0, gw = 99, gh = 99, wrap = false } = {}) {
  const [base, light, dark] = shipTones(ship);
  const u = Math.max(1, Math.floor(cs / 10));
  const keySet = new Set(cells.map(([x, y]) => `${x},${y}`));
  const has = (x, y) => { if (wrap) { x = (x + gw) % gw; y = (y + gh) % gh; } return keySet.has(`${x},${y}`); };
  ctx.save();
  ctx.globalAlpha = alpha;
  const mid = Math.floor(cells.length / 2);
  cells.forEach(([cx, cy], i) => {
    const x0 = ox + cx * cs, y0 = oy + cy * cs;
    const L = has(cx - 1, cy), R = has(cx + 1, cy), U = has(cx, cy - 1), D = has(cx, cy + 1);
    const inset = Math.max(1, Math.round(cs * 0.1));
    const x = x0 + (L ? 0 : inset), y = y0 + (U ? 0 : inset), w = cs - (L ? 0 : inset) - (R ? 0 : inset), h = cs - (U ? 0 : inset) - (D ? 0 : inset);
    const round = ['beast', 'shell', 'alien', 'hive', 'void', 'sub', 'saucer', 'glass'].includes(ship.look);
    ctx.fillStyle = base;
    ctx.fillRect(x, y, w, h);
    if (round) {
      // knock the outer corners off for a rounder, living look
      ctx.clearRect(0, 0, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,0)';
      if (!L && !U) { ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillRect(x, y, u * 2, u * 2); ctx.restore(); }
      if (!R && !U) { ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillRect(x + w - u * 2, y, u * 2, u * 2); ctx.restore(); }
      if (!L && !D) { ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillRect(x, y + h - u * 2, u * 2, u * 2); ctx.restore(); }
      if (!R && !D) { ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.fillRect(x + w - u * 2, y + h - u * 2, u * 2, u * 2); ctx.restore(); }
    }
    // light on top-left edges, shade on bottom-right edges (no outlines)
    ctx.fillStyle = light;
    if (!U) ctx.fillRect(x + u, y, w - 2 * u, u);
    if (!L) ctx.fillRect(x, y + u, u, h - 2 * u);
    ctx.fillStyle = dark;
    if (!D) ctx.fillRect(x + u, y + h - u, w - 2 * u, u);
    if (!R) ctx.fillRect(x + w - u, y + u, u, h - 2 * u);
    const cxp = x0 + cs / 2, cyp = y0 + cs / 2;
    const dot = (dx, dy, c, s = 1) => { ctx.fillStyle = c; ctx.fillRect(Math.round(cxp + dx * u - (s * u) / 2), Math.round(cyp + dy * u - (s * u) / 2), s * u, s * u); };
    switch (ship.look) {
      case 'hull':
        ctx.fillStyle = dark; ctx.fillRect(x + u, cyp - u / 2, w - 2 * u, u);
        if (i === mid) { dot(0, -1, '#efe6d0', 3); dot(0, -3, '#efe6d0', 2); dot(-1, 2, '#6a4a2a', 1); }
        else if (i === 0) { dot(-1, -1, '#e8d8a8', 2); dot(1, -1, '#e8d8a8', 2); }
        break;
      case 'sub':
        dot(0, 0, '#bfe8f0', 2); dot(0, 0, '#3a5a6a', 1);
        if (i === mid) { dot(0, -3, dark, 1); dot(1, -4, dark, 1); }
        break;
      case 'barge':
        ctx.fillStyle = dark; for (let k = 1; k < 4; k++) ctx.fillRect(x + u, y + (k * h) / 4, w - 2 * u, Math.max(1, u / 2));
        if (i === 0) { dot(0, 0, '#2a2a2a', 3); dot(1, -1, '#ffd23f', 1); }
        break;
      case 'beast': case 'shell': case 'alien': case 'hive': case 'void':
        if (i === 0) { dot(-2, -1, '#f4f4ec', 2); dot(2, -1, '#f4f4ec', 2); dot(-2, -1, '#1a1a1a', 1); dot(2, -1, '#1a1a1a', 1); dot(0, 2, dark, 2); }
        else if (ship.look === 'shell') { dot(-1, -1, light, 2); dot(2, 1, dark, 1); }
        else if (ship.look === 'hive') { dot(-2, -2, dark, 2); dot(2, 0, dark, 2); dot(-1, 2, dark, 2); }
        else if (ship.look === 'void') { dot(0, 0, '#ff6a8a', 1); dot(-2, 2, dark, 2); }
        else { dot(-2, 1, light, 1); dot(2, -2, light, 1); dot(1, 2, dark, 2); }
        break;
      case 'golem':
        ctx.fillStyle = '#ff8a3d';
        ctx.fillRect(x + w * 0.3, y + h * 0.25, u, h * 0.4); ctx.fillRect(x + w * 0.3, y + h * 0.6, w * 0.35, u);
        if (i === 0) { dot(-2, -2, '#ffd23f', 2); dot(2, -2, '#ffd23f', 2); }
        break;
      case 'ice':
        dot(-2, -2, '#ffffff', 2); dot(2, 2, '#a8cce0', 2);
        if (i === mid) { dot(0, -2, '#e84a4a', 2); dot(0, 0, '#5a5a6a', 1); }
        break;
      case 'glass':
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x + u, y + u, w / 3, u);
        dot(2, 2, light, 1);
        if (Math.floor(t / 400 + i) % 5 === 0) dot(-1, -1, '#ffffff', 1);
        break;
      case 'fort':
        if (!U) { ctx.fillStyle = dark; for (let k = 0; k < 3; k++) ctx.fillRect(x + u + k * (w / 3), y, u * 2, u * 2); }
        dot(0, 1, '#2a2a2a', 2);
        if (i === 0) { dot(0, -3, '#e8e0d0', 1); dot(1, -4, '#e84a4a', 2); }
        break;
      case 'robot':
        dot(-3, -3, dark, 1); dot(3, -3, dark, 1); dot(-3, 3, dark, 1); dot(3, 3, dark, 1);
        ctx.fillStyle = dark; ctx.fillRect(x + w * 0.3, y + h * 0.45, w * 0.4, u);
        if (i === 0) dot(0, -1, Math.floor(t / 500) % 2 ? '#4ff0ff' : '#2a9ab0', 2);
        break;
      case 'rocket':
        ctx.fillStyle = light; ctx.fillRect(x + u, cyp - u, w - 2 * u, u);
        if (i === 0) dot(0, 0, '#bfe8ff', 3);
        if (i === cells.length - 1 && cells.length > 1) dot(0, 0, Math.floor(t / 150) % 2 ? '#ffb84f' : '#ff6a3d', 2);
        break;
      case 'saucer':
        ctx.fillStyle = dark; ctx.fillRect(x + u, cyp + u, w - 2 * u, u);
        dot(-2, 1, Math.floor(t / 300 + i) % 2 ? '#fff07a' : '#7af0ff', 1); dot(2, 1, Math.floor(t / 300 + i + 1) % 2 ? '#fff07a' : '#7af0ff', 1);
        if (i === mid) dot(0, -2, '#bfe8ff', 3);
        break;
      case 'crystal':
        ctx.fillStyle = light; ctx.beginPath(); ctx.moveTo(x + u, y + u); ctx.lineTo(x + w / 2, y + u); ctx.lineTo(x + u, y + h / 2); ctx.fill();
        dot(2, 2, '#ffffff', 1);
        break;
      default: break;
    }
    // damage on this cell
    if (hp && max && hp[i] < max[i]) {
      if (hp[i] > 0) { ctx.fillStyle = 'rgba(30,20,20,0.55)'; ctx.fillRect(x0 + cs * 0.3, y0 + cs * 0.3, u * 2, u * 2); ctx.fillRect(x0 + cs * 0.55, y0 + cs * 0.5, u * 2, u); }
      else { ctx.fillStyle = 'rgba(25,18,18,0.6)'; ctx.fillRect(x, y, w, h); }
    }
    if (max && max[i] > 1 && (!hp || hp[i] > 0)) { // armour plate
      ctx.fillStyle = '#c8ccd8'; ctx.fillRect(x0 + cs - 4 * u, y0 + 2 * u, 2 * u, 2 * u);
    }
  });
  ctx.restore();
}

/** A small picture of a ship's shape, for lists (canvas sized here). */
export function shipIcon(canvas, ship, cell = 10) {
  const xs = ship.cells.map((c) => c[0]), ys = ship.cells.map((c) => c[1]);
  const w = Math.max(...xs) + 1, h = Math.max(...ys) + 1;
  canvas.width = w * cell; canvas.height = h * cell;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawShip(ctx, ship, ship.cells, cell, 0, 0, { max: ship.cells.map((_, i) => ((ship.armor || []).includes(i) ? 2 : 1)) });
}

// ---------- backdrops ----------
/**
 * Paints a world's backdrop on a small canvas (it is shown scaled up, pixelated).
 * style: from the world; pal: its colours; t: time in ms.
 */
export function paintBackdrop(ctx, W, H, world, t) {
  const p = world.pal, st = world.backdrop;
  // sky / sea bands
  const bands = 6;
  for (let i = 0; i < bands; i++) { ctx.fillStyle = mix(p.bg, p.bg2, i / (bands - 1)); ctx.fillRect(0, Math.floor((i * H) / bands), W, Math.ceil(H / bands) + 1); }
  const n = (k) => hash(k * 7919 + world.id.length * 131);
  const spaceLike = world.kind === 'space';
  if (spaceLike || st === 'nebula') {
    for (let k = 0; k < 70; k++) {
      const x = Math.floor(n(k) * W), y = Math.floor(n(k + 500) * H), tw = (Math.sin(t / 600 + k) + 1) / 2;
      ctx.fillStyle = tw > 0.7 ? p.glow : shade(p.line, -0.2);
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const sec = t / 1000;
  switch (st) {
    case 'waves': case 'gulls': case 'beam': case 'current':
      for (let row = 0; row < 9; row++) {
        const y = Math.floor(H * 0.25 + row * (H * 0.085)), off = (sec * (6 + row) * (st === 'current' ? 3 : 1)) % 24;
        ctx.fillStyle = shade(p.bg2, 0.1 + row * 0.02);
        for (let x = -24; x < W + 24; x += 24) { ctx.fillRect(Math.floor(x + off + (row % 2) * 12), y, 8, 1); ctx.fillRect(Math.floor(x + off + (row % 2) * 12) + 2, y - 1, 4, 1); }
      }
      if (st === 'gulls') for (let k = 0; k < 4; k++) {
        const gx = (n(k) * W + sec * (8 + k * 3)) % (W + 20) - 10, gy = H * 0.1 + n(k + 9) * H * 0.15, flap = Math.floor(sec * 4 + k) % 2;
        ctx.fillStyle = '#f4f4f0'; ctx.fillRect(Math.floor(gx), Math.floor(gy), 2, 1); ctx.fillRect(Math.floor(gx) + 3, Math.floor(gy), 2, 1); ctx.fillRect(Math.floor(gx) + 2, Math.floor(gy) + flap, 1, 1);
      }
      if (st === 'beam') {
        const a = sec * 0.6, bx = W * 0.85, by = H * 0.15;
        ctx.fillStyle = 'rgba(255,240,180,0.08)';
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a) * W * 1.2 - 12, by + Math.sin(a) * W * 1.2); ctx.lineTo(bx + Math.cos(a) * W * 1.2 + 12, by + Math.sin(a) * W * 1.2 + 12); ctx.fill();
        ctx.fillStyle = '#e8e0d0'; ctx.fillRect(Math.floor(bx) - 1, Math.floor(by), 3, 10); ctx.fillStyle = '#ffd86a'; ctx.fillRect(Math.floor(bx) - 1, Math.floor(by) - 2, 3, 2);
      }
      break;
    case 'bubbles':
      for (let k = 0; k < 30; k++) { const x = Math.floor(n(k) * W + Math.sin(sec + k) * 2), y = Math.floor(H - ((sec * (8 + n(k + 3) * 10) + n(k + 7) * H) % H)); ctx.fillStyle = shade(p.glow, -0.2); ctx.fillRect(x, y, 1 + (k % 2), 1 + (k % 2)); }
      for (let k = 0; k < 9; k++) { const bx = Math.floor(n(k + 40) * W); ctx.fillStyle = shade(p.line, -0.35); for (let y = 0; y < H * 0.35; y += 2) ctx.fillRect(bx + Math.round(Math.sin(sec * 1.4 + y * 0.15 + k) * 2), H - y, 2, 2); }
      break;
    case 'snow':
      for (let k = 0; k < 60; k++) { const x = Math.floor((n(k) * W + Math.sin(sec * 0.7 + k) * 4 + W) % W), y = Math.floor((sec * (6 + n(k + 2) * 8) + n(k + 5) * H) % H); ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 1, 1); }
      for (let k = 0; k < 5; k++) { ctx.fillStyle = '#dcecf6'; ctx.fillRect(Math.floor(n(k + 60) * W), Math.floor(H * 0.5 + n(k + 61) * H * 0.45), 12 + Math.floor(n(k + 62) * 14), 3); }
      break;
    case 'embers': case 'shimmer':
      for (let k = 0; k < 40; k++) { const x = Math.floor(n(k) * W + Math.sin(sec * 2 + k) * 3), y = Math.floor(H - ((sec * (10 + n(k + 3) * 14) + n(k + 7) * H) % H)); ctx.fillStyle = k % 3 ? p.accent : p.glow; ctx.fillRect(x, y, 1, 1); }
      for (let row = 0; row < 4; row++) { ctx.fillStyle = shade(p.line, -0.5 + row * 0.08); const y = Math.floor(H * 0.7 + row * 6); for (let x = 0; x < W; x += 4) ctx.fillRect(x, y + Math.round(Math.sin(sec * 1.5 + x * 0.1 + row) * 1.5), 4, 2); }
      break;
    case 'asteroids':
      for (let k = 0; k < 12; k++) { const s = 3 + Math.floor(n(k + 3) * 6), x = Math.floor((n(k) * W + sec * (2 + n(k + 1) * 4)) % (W + 10)) - 5, y = Math.floor(n(k + 2) * H); ctx.fillStyle = shade(p.bg2, 0.25); ctx.fillRect(x, y, s, s - 1); ctx.fillStyle = shade(p.bg2, 0.45); ctx.fillRect(x, y, s - 1, 1); }
      break;
    case 'nebula':
      for (let k = 0; k < 6; k++) { const cx = n(k) * W, cy = n(k + 20) * H, r = 14 + n(k + 30) * 22; ctx.fillStyle = k % 2 ? 'rgba(255,143,208,0.10)' : 'rgba(178,141,255,0.10)'; for (let d = 0; d < 3; d++) ctx.fillRect(Math.floor(cx - r + d * 4 + Math.sin(sec * 0.3 + k) * 3), Math.floor(cy - r / 2 + d * 3), Math.floor(r * 2 - d * 8), Math.floor(r - d * 6)); }
      break;
    case 'streams':
      for (let k = 0; k < 26; k++) { const x = Math.floor((n(k) * W + sec * 40 * (0.5 + n(k + 1))) % (W + 30)) - 15, y = Math.floor(n(k + 2) * H); ctx.fillStyle = k % 4 ? shade(p.line, -0.3) : p.glow; ctx.fillRect(x, y, 6 + (k % 3) * 3, 1); }
      break;
    case 'vortex':
      for (const [cx, cy] of [[W * 0.3, H * 0.35], [W * 0.72, H * 0.7]]) for (let k = 0; k < 36; k++) { const a = sec * 0.8 + k * 0.6, r = 3 + (k % 12) * 2.2; ctx.fillStyle = k % 3 ? shade(p.line, -0.3) : p.glow; ctx.fillRect(Math.floor(cx + Math.cos(a) * r), Math.floor(cy + Math.sin(a) * r * 0.6), 1, 1); }
      break;
    case 'halo': {
      const cx = W / 2, cy = H * 1.05, r = W * 0.7;
      for (let a = Math.PI * 1.05; a < Math.PI * 1.95; a += 0.01) { ctx.fillStyle = Math.floor(a * 40 + sec * 4) % 7 ? shade(p.line, -0.25) : p.glow; ctx.fillRect(Math.floor(cx + Math.cos(a) * r), Math.floor(cy + Math.sin(a) * r * 0.55), 2, 2); }
      break;
    }
    case 'hive':
      for (let y = 0; y < H; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < W; x += 8) { const g = (Math.sin(sec * 1.2 + x * 0.05 + y * 0.07) + 1) / 2; ctx.fillStyle = mix(p.bg, p.bg2, 0.3 + g * 0.5); ctx.fillRect(x, y, 6, 6); }
      for (let k = 0; k < 18; k++) { ctx.fillStyle = p.accent; ctx.fillRect(Math.floor((n(k) * W + Math.sin(sec + k) * 4)), Math.floor((n(k + 4) * H - sec * 5 + H * 2) % H), 1, 1); }
      break;
    default: break;
  }
}
