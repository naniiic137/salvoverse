// Small screen helpers: building elements, toasts, pop-up panels, moving the
// focus with arrow keys / a controller, and reading a controller as key presses.

/** h('div.card#id', { on: { click }, text, ...attributes }, ...children) */
export function h(spec, props = {}, ...kids) {
  const m = spec.match(/^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i);
  const el = document.createElement(m?.[1] || 'div');
  for (const part of (m?.[2] || '').match(/[.#][\w-]+/g) || []) { if (part[0] === '.') el.classList.add(part.slice(1)); else el.id = part.slice(1); }
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === 'text') el.textContent = v;
    else if (k === 'cls') el.className += ` ${v}`;
    else if (k === 'style') Object.assign(el.style, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}
export const btn = (label, onClick, cls = '') => h(`button.btn${cls ? `.${cls.split(' ').join('.')}` : ''}`, { type: 'button', on: { click: onClick } }, label);

let toastTimer = null;
export function toast(text, ms = 2200) {
  let t = document.getElementById('toast');
  if (!t) { t = h('div#toast', { role: 'status', 'aria-live': 'polite' }); document.body.append(t); }
  t.textContent = text; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

/** A panel over the screen. → { el, close }. Escape (or B on a controller) closes it unless sticky. */
const stack = [];
export function modal(content, { sticky = false, cls = '', onClose = null } = {}) {
  const back = h(`div.modal-back${cls ? `.${cls}` : ''}`);
  const box = h('div.modal', { role: 'dialog', 'aria-modal': 'true' }, content);
  back.append(box);
  document.body.append(back);
  const prev = document.activeElement;
  const entry = { el: back, sticky, close };
  function close() {
    const i = stack.indexOf(entry);
    if (i >= 0) stack.splice(i, 1);
    back.remove();
    onClose?.();
    if (prev && prev.isConnected) prev.focus?.();
  }
  stack.push(entry);
  setTimeout(() => focusFirst(box), 0);
  return entry;
}
export const topModal = () => stack[stack.length - 1] || null;
export const closeTop = () => { const m = topModal(); if (m && !m.sticky) { m.close(); return true; } return false; };

const FOCUSABLE = 'button:not([disabled]), [tabindex="0"], input, select';
export function focusFirst(root) {
  // never start on Back: Enter / A on a fresh screen would leave it at once
  const el = root.querySelector('[data-first]') || root.querySelector('.capcard.on, .wchip.on') || [...root.querySelectorAll(FOCUSABLE)].find((e) => !e.dataset.back) || root.querySelector(FOCUSABLE);
  // (the page does not jump to it: a screen always opens at its top)
  el?.focus?.({ preventScroll: true });
}
/** Moves the focus to the nearest button in a direction (arrow keys and controller in menus). */
export function moveFocus(root, dx, dy) {
  const all = [...root.querySelectorAll(FOCUSABLE)].filter((e) => e.offsetParent !== null);
  if (!all.length) return false;
  const cur = document.activeElement;
  if (!cur || !all.includes(cur)) { all[0].focus(); return true; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bestD = Infinity;
  for (const e of all) {
    if (e === cur) continue;
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const ddx = x - ax, ddy = y - ay;
    if (dx && Math.sign(ddx) !== dx) continue;
    if (dy && Math.sign(ddy) !== dy) continue;
    if (dx && Math.abs(ddx) < 4) continue;
    if (dy && Math.abs(ddy) < 4) continue;
    const d = dx ? Math.abs(ddx) + Math.abs(ddy) * 2.2 : Math.abs(ddy) + Math.abs(ddx) * 2.2;
    if (d < bestD) { bestD = d; best = e; }
  }
  if (best) { best.focus(); best.scrollIntoView?.({ block: 'nearest' }); return true; }
  return false;
}

/** Reads the first controller once a frame and turns its buttons into key names. */
const PAD_KEYS = { 0: 'Enter', 1: 'Escape', 2: 'p', 3: 'r', 4: 'Tab', 5: 'Tab', 8: 'Escape', 9: 'Escape', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight' };
export function createPad(onKey) {
  let prev = new Set(), repeatAt = 0;
  return {
    poll(now) {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const gp = [...pads].find((p) => p && p.connected);
      if (!gp) { prev = new Set(); return null; }
      const cur = new Set();
      gp.buttons.forEach((b, i) => { if (b?.pressed) cur.add(i); });
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      if (ax < -0.6) cur.add(14); if (ax > 0.6) cur.add(15); if (ay < -0.6) cur.add(12); if (ay > 0.6) cur.add(13);
      for (const i of cur) {
        if (!(i in PAD_KEYS)) continue;
        const fresh = !prev.has(i), dir = i >= 12 && i <= 15;
        if (fresh || (dir && now > repeatAt)) { onKey(PAD_KEYS[i], { shift: i === 4 }); if (dir) repeatAt = now + (fresh ? 380 : 120); }
      }
      prev = cur;
      return gp;
    },
  };
}

export function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
