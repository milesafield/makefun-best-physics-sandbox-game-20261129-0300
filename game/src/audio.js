// Beamworks audio — every sound is synthesized with the Web Audio API.
// No audio files, no network. The context resumes on the first user gesture.

let ctx = null;
let master = null;

export function ensureAudio() {
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, vol, slideTo = null, delay = 0) {
  if (!ensureAudio()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, vol, filterFreq, delay = 0) {
  if (!ensureAudio()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t0);
}

// UI click when a toolbar part is picked.
export function sfxClick() { tone(660, 0.06, 'triangle', 0.25, 880); }
// A soft thud, louder and lower the harder the landing (speed in px/s).
export function sfxThud(speed) {
  const v = Math.min(1, speed / 900);
  if (v < 0.12) return;
  noise(0.09, 0.25 * v + 0.08, 320 + 500 * v);
  tone(110, 0.1, 'sine', 0.3 * v, 55);
}
// A wooden snap when a beam or crate joint breaks.
export function sfxSnap() {
  noise(0.07, 0.5, 2400);
  tone(190, 0.08, 'square', 0.18, 90);
}
// Metal on metal: the steel ball, the anvil, the wheel hub.
export function sfxClank(speed) {
  const v = Math.min(1, speed / 900);
  if (v < 0.15) return;
  tone(1240, 0.12, 'triangle', 0.2 * v, 620);
  tone(830, 0.1, 'sine', 0.15 * v, 410);
}
// A short win chime: three rising notes.
export function sfxWin() {
  tone(523, 0.16, 'triangle', 0.3);
  tone(659, 0.16, 'triangle', 0.3, null, 0.12);
  tone(784, 0.3, 'triangle', 0.32, null, 0.24);
}
// A low fail thud.
export function sfxFail() { tone(220, 0.35, 'sawtooth', 0.16, 110); }
