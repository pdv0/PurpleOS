// Game sounds, synthesised with Web Audio (no sound files). Settings -> "Game sounds".
let ac = null;
let enabled = true;
export function setSoundsEnabled(on) { enabled = on !== false; }

function ctx() {
  if (!ac) ac = new AudioContext();
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

/** Short filtered noise burst: wood knocks, card swishes, chip clicks. */
function noise({ dur = 0.08, freq = 1800, q = 1, gain = 0.5, type = 'bandpass', delay = 0, decay = 0.06 } = {}) {
  const a = ctx();
  const t = a.currentTime + delay;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = a.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + decay + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}

function tone({ f = 440, dur = 0.15, type = 'sine', gain = 0.18, delay = 0, slide = 0 } = {}) {
  const a = ctx();
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

const play = (fn) => { if (!enabled) return; try { fn(); } catch { /* audio unavailable */ } };

export const sfx = {
  // chess
  move: () => play(() => { noise({ freq: 900, q: 2.5, gain: 0.9, dur: 0.05, decay: 0.05 }); noise({ freq: 220, q: 1, gain: 0.5, dur: 0.04, type: 'lowpass' }); }),
  capture: () => play(() => { noise({ freq: 1200, q: 2, gain: 1, dur: 0.06 }); noise({ freq: 700, q: 2, gain: 0.8, dur: 0.06, delay: 0.05 }); }),
  castle: () => play(() => { noise({ freq: 900, q: 2.5, gain: 0.8, dur: 0.05 }); noise({ freq: 900, q: 2.5, gain: 0.8, dur: 0.05, delay: 0.12 }); }),
  check: () => play(() => { tone({ f: 880, dur: 0.12, type: 'triangle', gain: 0.14 }); tone({ f: 1175, dur: 0.18, type: 'triangle', gain: 0.12, delay: 0.1 }); }),
  illegal: () => play(() => tone({ f: 180, dur: 0.12, type: 'square', gain: 0.05 })),
  win: () => play(() => [523, 659, 784, 1047].forEach((f, i) => tone({ f, dur: 0.25, type: 'triangle', gain: 0.13, delay: i * 0.11 }))),
  lose: () => play(() => [392, 330, 262].forEach((f, i) => tone({ f, dur: 0.3, type: 'sine', gain: 0.13, delay: i * 0.15 }))),
  draw: () => play(() => { tone({ f: 440, dur: 0.25, gain: 0.1 }); tone({ f: 440, dur: 0.25, gain: 0.1, delay: 0.2 }); }),
  // poker
  deal: () => play(() => noise({ freq: 3200, q: 0.8, gain: 0.35, dur: 0.07, type: 'highpass', decay: 0.04 })),
  chips: () => play(() => { for (let i = 0; i < 3; i++) noise({ freq: 4200 + i * 500, q: 8, gain: 0.45, dur: 0.02, delay: i * 0.045, decay: 0.03 }); }),
  knock: () => play(() => { noise({ freq: 300, q: 3, gain: 0.9, dur: 0.04, type: 'lowpass' }); noise({ freq: 300, q: 3, gain: 0.9, dur: 0.04, type: 'lowpass', delay: 0.11 }); }),
  fold: () => play(() => noise({ freq: 1500, q: 0.6, gain: 0.3, dur: 0.18, decay: 0.08 })),
  click: () => play(() => noise({ freq: 2500, q: 4, gain: 0.25, dur: 0.02 })),
  // private messages (own switch: Settings -> "Message sound")
  message: () => { try { tone({ f: 784, dur: 0.12, type: 'sine', gain: 0.16 }); tone({ f: 1175, dur: 0.2, type: 'sine', gain: 0.14, delay: 0.09 }); } catch { /* audio unavailable */ } },
};
