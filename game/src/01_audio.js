// ============================================================================
// 01 AUDIO: everything is synthesised with WebAudio, no sample files
// ============================================================================
const AU = { ctx: null, master: null, sfx: null, mus: null, muted: false, musicOn: true, noise: null, last: {}, lx: 0, lz: 0, voice: true, lastSay: 0 };

function auInit() {
  if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume().catch(() => {}); return; }
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    AU.ctx = new C();
    AU.master = AU.ctx.createGain(); AU.master.gain.value = APP.set.master;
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
  o.connect(g); g.connect(dest || AU.bus || AU.sfx);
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
  s.connect(f); f.connect(g); g.connect(dest || AU.bus || AU.sfx);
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
  click: (v) => { auNoise(.04, .14*v, 'bandpass', 3100, 1300); auTone('triangle', 540, 146, .085, .2*v); },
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
  if (!AU.ctx || AU.muted) return;
  // Quantise the listener-relative direction so overlapping impacts share nine stereo buses.
  if (AU.ctx.createStereoPanner && d > .5) {
    const right = (z - AU.lz) * Math.sin(CAM.yaw) - (x - AU.lx) * Math.cos(CAM.yaw);
    const idx = Math.round(4 * right / d);
    AU.pans ||= new Map();
    if (!AU.pans.has(idx)) {
      const p = AU.ctx.createStereoPanner();
      p.pan.value = idx * .205;
      p.connect(AU.sfx);
      AU.pans.set(idx, p);
    }
    AU.bus = AU.pans.get(idx);
  }
  try { sfx(name, vol * a * a); } finally { AU.bus = null; }
}

// 140 bpm, swung hats, a pitched sub and a sixteen-bar call and response.
const MUSIC = { on: false, step: 0, next: 0, timer: 0, bar: 0 };
const BASSLINE = [
  [0,null,null,null,null,null,0,null,null,null,7,null,null,3,null,null],
  [0,null,null,12,null,null,null,-2,null,null,null,3,null,null,5,null],
  [-4,null,null,null,null,3,null,null,null,null,-4,null,null,3,null,null],
  [-2,null,null,null,null,null,5,null,null,null,null,-2,null,null,-1,null]
];
function musicTick() {
  if (!AU.ctx || !MUSIC.on) return;
  const c = AU.ctx, step = 60 / 140 / 4;
  if (!G.running || G.paused || G.over || AU.muted || !AU.musicOn || document.hidden) {
    MUSIC.next = c.currentTime + .04;
    return;
  }
  if (MUSIC.next < c.currentTime - step) MUSIC.next = c.currentTime;
  while (MUSIC.next < c.currentTime + .12) {
    const s = MUSIC.step, bar = MUSIC.bar % 16, part = bar % 4;
    const w = Math.max(0, MUSIC.next - c.currentTime) + (s % 2 ? .013 : 0), d = AU.mus;
    const drop = bar === 7 && s > 7 || bar === 15 && s > 11;
    const bass = BASSLINE[part][s];
    if (!drop && (s === 0 || s === (part % 2 ? 7 : 6) || s === 10 && !part || s === 13 && part === 2)) {
      auTone('sine', 161, 41, .235, .97, w, d);
      auNoise(.048, .18, 'bandpass', 1350, 620, w, .8, d);
    }
    if (s === 4 || s === 12 || bar === 15 && (s === 14 || s === 15)) {
      const level = s > 12 ? .18 : .42;
      auTone('triangle', 212, 140, .119, level * .54, w, d);
      auNoise(.18, level, 'bandpass', 2150, 1110, w, .75, d);
      auNoise(.115, level * .54, 'highpass', 4800, 3600, w+.014, .9, d);
    }
    if (!drop && (s%4===2 || s===3 || s===9 || s===15 && bar%2))
      auNoise(s===14 ? .118 : .047, s%2 ? .07 : .135, 'highpass', 8100, 6200, w, 1, d);
    if (!drop && bass !== null) {
      const f = 46.25 * 2 ** (bass/12);
      const len = s===0 ? .52 : .31;
      auTone('sine', f, f, len, .84, w+.018, d);
      auTone('triangle', f*2, f*2, len, .18, w+.018, d);
    }
    if (bar >= 4 && (s===2 || s===11 && part%2) && !drop) {
      const notes = [[12,15,19],[12,19,22],[8,12,15],[10,14,17]][part];
      for (const n of notes) {
        const freq = 92.5 * 2**(n/12);
        auTone('triangle', freq, freq, .42, .078, w, d);
        if (bar >= 8) auTone('sine', freq*2, freq*2, .55, .038, w + 3*step, d);
      }
    }
    MUSIC.next += step;
    MUSIC.step = (s + 1) % 16;
    if (!MUSIC.step) MUSIC.bar++;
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
    const now = performance.now(); if (AU.lastSay && now - AU.lastSay < 4200) return;
    const u = new SpeechSynthesisUtterance(text);
    const vs = ss.getVoices();
    const british = vs.filter(x=>/^en[-_]GB/i.test(x.lang));
    const v = british.find(x=>x.localService && /daniel|george|arthur|ryan/i.test(x.name)) ||
      british.find(x=>x.localService) || british[0];
    if (!v) return; // only a British voice will do
    AU.lastSay = now; u.voice = v;
    u.lang = 'en-GB'; u.rate = G.king ? 1.11 : 1.02; u.pitch = 0.95; u.volume = APP.set.master;
    ss.cancel(); ss.speak(u);
  } catch (e) { /* no voice, no problem */ }
}
