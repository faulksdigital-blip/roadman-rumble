// ============================================================================
// 01 AUDIO: everything is synthesised with WebAudio, no sample files
// ============================================================================
const AU = { ctx: null, master: null, sfx: null, mus: null, muted: false, musicOn: true, noise: null, last: {}, lx: 0, lz: 0, voice: true, lastSay: 0 };

function auInit() {
  if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume().catch(() => {}); return; }
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    AU.ctx = new C();
    AU.master = AU.ctx.createGain(); AU.master.gain.value = 0.8;
    const comp = AU.ctx.createDynamicsCompressor();
    AU.master.connect(comp); comp.connect(AU.ctx.destination);
    AU.sfx = AU.ctx.createGain(); AU.sfx.gain.value = 0.9; AU.sfx.connect(AU.master);
    AU.mus = AU.ctx.createGain(); AU.mus.gain.value = 0.2; AU.mus.connect(AU.master);
    const len = AU.ctx.sampleRate * 1.5;
    AU.noise = AU.ctx.createBuffer(1, len, AU.ctx.sampleRate);
    const d = AU.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { AU.ctx = null; }
}

function auTone(type, f0, f1, dur, vol, when = 0, dest) {
  const c = AU.ctx, t = c.currentTime + when;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(Math.max(20, f0), t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest || AU.sfx);
  o.start(t); o.stop(t + dur + 0.03);
}

function auNoise(dur, vol, type, f0, f1, when = 0, q = 1, dest) {
  const c = AU.ctx, t = c.currentTime + when;
  const s = c.createBufferSource(); s.buffer = AU.noise; s.loop = true;
  const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest || AU.sfx);
  s.start(t, Math.random()); s.stop(t + dur + 0.03);
}

const SFX = {
  wing: (v) => { auNoise(0.06, 0.25 * v, 'bandpass', 2600, 900, 0, 2); auTone('square', 520, 180, 0.05, 0.08 * v); },
  cd: (v) => { auTone('triangle', 1800, 2600, 0.09, 0.12 * v); auNoise(0.05, 0.12 * v, 'highpass', 5000, 5000); },
  eel: (v) => { auNoise(0.28, 0.6 * v, 'lowpass', 1800, 150); auTone('sine', 140, 40, 0.22, 0.5 * v); },
  slipper: (v) => { auNoise(0.16, 0.3 * v, 'bandpass', 700, 2400, 0, 1.5); auTone('sine', 300, 120, 0.1, 0.2 * v, 0.02); },
  rocket: (v) => { auNoise(0.35, 0.3 * v, 'bandpass', 900, 3800, 0, 3); auTone('sawtooth', 500, 1700, 0.3, 0.07 * v); },
  hoop: (v) => { auTone('triangle', 1250, 1500, 0.16, 0.14 * v); auTone('sine', 2500, 2900, 0.12, 0.06 * v); },
  egg: (v) => { auNoise(0.05, 0.14 * v, 'bandpass', 1500, 600, 0, 1.2); },
  thwack: (v) => { auNoise(0.07, 0.35 * v, 'lowpass', 2600, 500); auTone('sine', 190, 70, 0.08, 0.3 * v); },
  hit: (v) => { auTone('square', 950, 620, 0.045, 0.1 * v); },
  hurt: (v) => { auNoise(0.12, 0.35 * v, 'lowpass', 900, 200); auTone('sawtooth', 160, 70, 0.14, 0.2 * v); },
  boom: (v) => { auNoise(0.7, 0.9 * v, 'lowpass', 2200, 70); auTone('sine', 110, 28, 0.6, 0.8 * v); },
  pop: (v) => { auNoise(0.25, 0.5 * v, 'bandpass', 1800, 500, 0, 0.8); auTone('sine', 240, 60, 0.2, 0.4 * v); for (let i = 0; i < 4; i++) auNoise(0.05, 0.12 * v, 'highpass', 5000, 7000, 0.08 + i * 0.07 + Math.random() * 0.04); },
  bass: (v) => { auTone('sine', 82, 44, 0.35, 0.7 * v); auTone('square', 82, 44, 0.2, 0.08 * v); },
  horn: (v) => { [466, 587, 698].forEach((f) => { auTone('sawtooth', f * 0.985, f, 0.42, 0.16 * v); auTone('square', f * 1.5, f * 1.5, 0.42, 0.03 * v); }); },
  bus: (v) => { auTone('sawtooth', 311, 311, 0.7, 0.2 * v); auTone('sawtooth', 392, 392, 0.7, 0.2 * v); },
  dash: (v) => { auNoise(0.3, 0.3 * v, 'bandpass', 500, 2500, 0, 1.2); },
  bell: (v) => { auTone('sine', 1760, 1760, 0.25, 0.14 * v); auTone('sine', 2217, 2217, 0.3, 0.1 * v, 0.07); },
  heal: (v) => { auTone('sine', 523, 784, 0.25, 0.14 * v); auTone('sine', 784, 1046, 0.25, 0.1 * v, 0.12); },
  coin: (v) => { auTone('square', 988, 988, 0.07, 0.07 * v); auTone('square', 1319, 1319, 0.18, 0.07 * v, 0.07); },
  build: (v) => { auNoise(0.12, 0.4 * v, 'lowpass', 1200, 200); auTone('square', 220, 330, 0.12, 0.12 * v, 0.05); auTone('square', 330, 440, 0.14, 0.12 * v, 0.14); },
  nope: (v) => { auTone('square', 170, 130, 0.16, 0.14 * v); },
  click: (v) => { auTone('square', 660, 880, 0.05, 0.08 * v); },
  reload: (v) => { auNoise(0.04, 0.2 * v, 'highpass', 3000, 3000); auNoise(0.05, 0.25 * v, 'highpass', 2000, 2000, 0.18); },
  capture: (v) => { [392, 523, 659, 784].forEach((f, i) => auTone('square', f, f, 0.16, 0.11 * v, i * 0.09)); },
  lost: (v) => { [392, 330, 262, 196].forEach((f, i) => auTone('sawtooth', f, f, 0.2, 0.1 * v, i * 0.11)); },
  merk: (v) => { auTone('square', 660, 660, 0.07, 0.1 * v); auTone('square', 880, 880, 0.07, 0.1 * v, 0.07); auTone('square', 1320, 1320, 0.16, 0.1 * v, 0.14); },
  dead: (v) => { auTone('sawtooth', 300, 50, 0.9, 0.28 * v); auNoise(0.5, 0.3 * v, 'lowpass', 800, 100); },
  ult: (v) => { auTone('sawtooth', 110, 880, 0.5, 0.18 * v); auNoise(0.5, 0.25 * v, 'bandpass', 400, 6000, 0, 2); },
  bark: (v) => { auTone('sawtooth', 300, 170, 0.09, 0.25 * v); auNoise(0.08, 0.2 * v, 'bandpass', 900, 500); },
  sizzle: (v) => { auNoise(0.2, 0.12 * v, 'highpass', 4000, 6500); },
  screech: (v) => { auTone('sawtooth', 900, 2400, 0.7, 0.2 * v); auTone('square', 1350, 3100, 0.7, 0.1 * v); auNoise(0.7, 0.2 * v, 'highpass', 3000, 6000); },
  win: (v) => { [523, 659, 784, 1046, 784, 1046, 1319].forEach((f, i) => auTone('square', f, f, 0.2, 0.12 * v, i * 0.13)); },
  shutter: (v) => { auNoise(0.06, 0.25 * v, 'bandpass', 3200, 2600, 0, 6); auTone('triangle', 2100, 1900, 0.06, 0.08 * v); },
};

function sfx(name, vol = 1) {
  if (!AU.ctx || AU.muted || !SFX[name]) return;
  const now = AU.ctx.currentTime;
  if (now - (AU.last[name] || 0) < 0.035) return;
  AU.last[name] = now;
  try { SFX[name](vol); } catch (e) { /* audio is never worth crashing over */ }
}
// positional: volume falls off with distance from the listener (the camera)
function sfxAt(name, x, z, vol = 1) {
  const d = hyp(x - AU.lx, z - AU.lz);
  const a = clamp(1 - d / 75, 0, 1);
  if (a < 0.04) return;
  sfx(name, vol * a * a);
}

// ---- a cheap grime loop: 140bpm, square bass, claps, skippy hats
const MUSIC = { on: false, step: 0, next: 0, timer: 0, bar: 0 };
const M_KICK = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0];
const M_CLAP = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];
const M_HAT = [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1];
const M_BASS = [
  [43.65, 0, 0, 43.65, 0, 0, 51.91, 0, 43.65, 0, 0, 65.41, 0, 58.27, 0, 0],
  [43.65, 0, 0, 43.65, 0, 0, 51.91, 0, 43.65, 0, 38.89, 0, 0, 41.2, 0, 0],
];
const M_LEAD = [698.5, 0, 0, 0, 0, 0, 830.6, 0, 0, 698.5, 0, 0, 622.3, 0, 0, 0];
function musicTick() {
  if (!AU.ctx || !MUSIC.on) return;
  const c = AU.ctx, stepLen = 60 / 140 / 4;
  while (MUSIC.next < c.currentTime + 0.12) {
    const w = Math.max(0, MUSIC.next - c.currentTime), s = MUSIC.step, d = AU.mus;
    if (AU.musicOn && !AU.muted) {
      if (M_KICK[s]) { auTone('sine', 150, 42, 0.22, 0.9, w, d); }
      if (M_CLAP[s]) { auNoise(0.14, 0.5, 'bandpass', 1900, 1500, w, 1.2, d); auNoise(0.1, 0.3, 'bandpass', 2400, 2000, w + 0.012, 1.2, d); }
      if (M_HAT[s]) auNoise(0.03, 0.16, 'highpass', 8000, 8000, w, 1, d);
      const b = M_BASS[MUSIC.bar % 4 === 3 ? 1 : 0][s];
      if (b) { auTone('square', b * 2, b * 2, 0.2, 0.22, w, d); auTone('sine', b, b, 0.24, 0.6, w, d); }
      if (MUSIC.bar % 4 >= 2 && M_LEAD[s]) auTone('triangle', M_LEAD[s], M_LEAD[s], 0.16, 0.12, w, d);
    }
    MUSIC.next += stepLen; MUSIC.step = (s + 1) % 16; if (MUSIC.step === 0) MUSIC.bar++;
  }
}
function musicStart() {
  if (!AU.ctx || MUSIC.on) return;
  MUSIC.on = true; MUSIC.next = AU.ctx.currentTime + 0.05; MUSIC.step = 0;
  MUSIC.timer = setInterval(musicTick, 40);
}

// posh text-to-speech announcer (optional, silently absent where the browser has none)
function say(text) {
  if (!AU.voice || AU.muted) return;
  try {
    const ss = window.speechSynthesis; if (!ss) return;
    const now = performance.now(); if (now - AU.lastSay < 5000) return; AU.lastSay = now;
    const u = new SpeechSynthesisUtterance(text);
    const vs = ss.getVoices();
    const v = vs.find((x) => /en[-_]GB/i.test(x.lang) && /male|daniel|george|arthur/i.test(x.name)) || vs.find((x) => /en[-_]GB/i.test(x.lang));
    if (!v) return; // only a British voice will do
    u.voice = v;
    u.lang = 'en-GB'; u.rate = 1.02; u.pitch = 0.9; u.volume = 0.8;
    ss.cancel(); ss.speak(u);
  } catch (e) { /* no voice, no problem */ }
}
