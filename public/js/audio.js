// Little sound blips made on the spot with WebAudio (no sound files, no music).

let ctx = null, master = null, on = true, vol = 0.5;

function ensure() {
  if (ctx || !on) return ctx;
  try {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = vol * 0.35; master.connect(ctx.destination);
  } catch { ctx = null; }
  return ctx;
}
export function setSound(enabled, volume) {
  on = !!enabled; vol = Math.max(0, Math.min(1, (Number(volume) || 0) / 100));
  if (master) master.gain.value = vol * 0.35;
}
/** Browsers only allow sound after a tap or key press: call this from one. */
export function unlock() { const c = ensure(); if (c && c.state === 'suspended') c.resume().catch(() => {}); }

function tone(freq, dur, { type = 'square', slide = 0, delay = 0, gain = 0.5 } = {}) {
  const c = ensure();
  if (!c || !on) return;
  const t0 = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur, { delay = 0, gain = 0.5, low = 900 } = {}) {
  const c = ensure();
  if (!c || !on) return;
  const n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  f.type = 'lowpass'; f.frequency.value = low; g.gain.value = gain;
  s.buffer = b; s.connect(f); f.connect(g); g.connect(master); s.start(c.currentTime + delay);
}

export const sfx = {
  click: () => tone(660, 0.05, { gain: 0.25 }),
  move: () => tone(440, 0.03, { gain: 0.12 }),
  fire: () => tone(320, 0.12, { slide: -200, gain: 0.3 }),
  miss: () => { noise(0.25, { gain: 0.35, low: 1600 }); tone(180, 0.15, { type: 'sine', slide: -80, gain: 0.2, delay: 0.02 }); },
  hit: () => { noise(0.35, { gain: 0.6, low: 700 }); tone(110, 0.3, { slide: -60, gain: 0.4 }); },
  sunk: () => { noise(0.6, { gain: 0.7, low: 500 }); [392, 330, 262, 196].forEach((f, i) => tone(f, 0.16, { delay: i * 0.1, gain: 0.3 })); },
  dent: () => tone(900, 0.08, { type: 'triangle', gain: 0.35 }),
  deflect: () => tone(1200, 0.12, { type: 'triangle', slide: 600, gain: 0.25 }),
  power: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.1, { delay: i * 0.05, gain: 0.25 })),
  warn: () => [220, 0, 220].forEach((f, i) => f && tone(f, 0.15, { delay: i * 0.18, type: 'sawtooth', gain: 0.25 })),
  place: () => tone(520, 0.06, { type: 'triangle', gain: 0.3 }),
  bad: () => tone(140, 0.12, { type: 'sawtooth', gain: 0.25 }),
  win: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.18, { delay: i * 0.12, gain: 0.3 })),
  lose: () => [392, 349, 311, 262].forEach((f, i) => tone(f, 0.25, { delay: i * 0.18, type: 'triangle', gain: 0.3 })),
  turn: () => tone(880, 0.07, { type: 'sine', gain: 0.2 }),
};
