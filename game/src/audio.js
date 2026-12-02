// Bloomfield — all sound is synthesised with WebAudio: no files, no network.
// The game stays silent until the first click or key (browsers demand a gesture),
// and shot mode never creates an AudioContext at all.
let ctx = null;
let muted = false;
let birdTimer = null;

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function ac() {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + when;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur, gain = 0.08, when = 0, filterFreq = 1800) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + when;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(c.destination);
  src.start(t0);
}

export const sfx = {
  plant() { tone(420, 0.12, 'triangle', 0.1); tone(640, 0.14, 'triangle', 0.08, 0.05); },
  water() { noise(0.35, 0.09, 0, 2400); tone(300, 0.2, 'sine', 0.04, 0.05); },
  harvest() { tone(523, 0.12, 'triangle', 0.1); tone(659, 0.12, 'triangle', 0.1, 0.07); tone(784, 0.2, 'triangle', 0.1, 0.14); },
  coin() { tone(988, 0.1, 'square', 0.05); tone(1319, 0.22, 'square', 0.05, 0.08); },
  buy() { tone(740, 0.1, 'triangle', 0.09); tone(880, 0.16, 'triangle', 0.09, 0.06); },
  error() { tone(160, 0.18, 'sawtooth', 0.06); },
  till() { noise(0.15, 0.07, 0, 900); },
  season() { tone(392, 0.25, 'triangle', 0.09); tone(523, 0.25, 'triangle', 0.09, 0.12); tone(659, 0.4, 'triangle', 0.09, 0.24); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, i * 0.13)); },
};

export function startBirdsong() {
  // A lazy birdsong loop: a soft chirp every few seconds while playing.
  if (birdTimer !== null) return;
  birdTimer = window.setInterval(() => {
    if (muted || document.hidden) return;
    const c = ac();
    if (!c) return;
    const base = 2200 + Math.random() * 800;
    tone(base, 0.08, 'sine', 0.025);
    tone(base * 1.2, 0.07, 'sine', 0.02, 0.09);
  }, 6000);
}
