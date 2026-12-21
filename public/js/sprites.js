// The chibi captains, drawn in code (big heads, flat colour blocks, one or two
// shades, no outlines), plus small colour helpers. Ships live in shipart.js and
// the world scenes in scenes.js. Nothing here is loaded from a file.

// ---------- colour helpers ----------
function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const toHex = (r, g, b) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
/** Lighter (amt > 0) or darker (amt < 0) version of a hex colour. */
const shades = new Map();
export function shade(hex, amt) {
  // remembered: the grids and ships ask for the same few shades every frame
  const key = `${hex}|${amt}`;
  let out = shades.get(key);
  if (out) return out;
  const [r, g, b] = hexToRgb(hex);
  out = amt >= 0 ? toHex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt) : toHex(r * (1 + amt), g * (1 + amt), b * (1 + amt));
  if (shades.size > 4000) shades.clear();
  shades.set(key, out);
  return out;
}
export function mix(a, b, t) { const x = hexToRgb(a), y = hexToRgb(b); return toHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); }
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
/**
 * A still head-and-shoulders portrait (rows 0..21 of the sprite) on a small canvas, for ribbons and chips.
 * shadow: a dark silhouette (a captain not unlocked yet).
 */
export function headCanvas(canvas, id, look, { boss = false, scale = 2, shadow = false, flip = false } = {}) {
  const top = 0, rows = 22;
  canvas.width = SPRITE_W * scale; canvas.height = rows * scale;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const img = captainCanvas(id, look, { boss });
  if (flip) { ctx.save(); ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(img, 0, top, SPRITE_W, rows, 0, 0, SPRITE_W * scale, rows * scale);
  if (flip) ctx.restore();
  if (shadow) { ctx.globalCompositeOperation = 'source-in'; ctx.fillStyle = '#1a1220'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.globalCompositeOperation = 'source-over'; }
  return canvas;
}
/** Draws a captain into a canvas element sized for it, with an idle bob and blink at time t (ms). */
export function paintCaptain(canvas, id, look, t = 0, { boss = false, still = false, pose = '', flip = false, shadow = false } = {}) {
  const seed = [...id].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const blink = !still && !pose && ((t + seed * 97) % 3400) < 140;
  let bob = !still && Math.floor((t + seed * 31) / 520) % 2 ? 1 : 0;
  // poses move too: a wave swings the hand, a cheer hops, a flinch shakes
  let p = pose, dx = 0;
  if (pose === 'wave') p = still || Math.floor(t / 320) % 2 ? 'wave1' : 'wave2';
  if (pose === 'cheer' && !still) bob = Math.floor(t / 180) % 2 ? -2 : 0;
  if (pose === 'flinch' && !still) dx = Math.floor(t / 60) % 2 ? 1 : -1;
  // nothing changed since the last paint (same blink, bob, pose, nudge): leave the canvas as it is
  const sig = `${id}|${blink ? 1 : 0}|${bob}|${p}|${dx}|${flip ? 1 : 0}|${boss ? 1 : 0}|${shadow ? 1 : 0}|${canvas.width}x${canvas.height}`;
  if (canvas._sig === sig) return;
  canvas._sig = sig;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const scale = Math.max(1, Math.floor(Math.min(canvas.width / SPRITE_W, canvas.height / (SPRITE_H + 3))));
  const w = SPRITE_W * scale, h = SPRITE_H * scale;
  const x = Math.floor((canvas.width - w) / 2) + dx * scale, y = Math.floor(canvas.height - h - scale) + bob * scale;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(Math.floor((canvas.width - w) / 2) + 5 * scale, canvas.height - scale * 2, 14 * scale, scale * 2);
  const img = captainCanvas(id, look, { blink, boss, pose: p });
  if (flip) { ctx.save(); ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0, w, h); ctx.restore(); }
  else ctx.drawImage(img, x, y, w, h);
  // a captain still locked: only their dark outline
  if (shadow) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = '#1a1220'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.globalCompositeOperation = 'source-over'; }
}

