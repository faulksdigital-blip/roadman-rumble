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
    AU.mus = AU.ctx.createGain(); AU.mus.gain.value = 0; AU.mus.connect(AU.master);
    // The trolley's speaker carries the top line. Keep the sub and drums central.
    AU.cart = AU.ctx.createBiquadFilter();
    AU.cart.type = 'lowpass'; AU.cart.Q.value = .52;
    AU.cartLevel = AU.ctx.createGain();
    if (AU.ctx.createStereoPanner) {
      AU.cartPan = AU.ctx.createStereoPanner();
      AU.cart.connect(AU.cartPan); AU.cartPan.connect(AU.cartLevel);
    } else AU.cart.connect(AU.cartLevel);
    AU.cartLevel.connect(AU.mus);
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
  dodge: (v) => {
    auNoise(.2,.27*v,'bandpass',4200,520,0,.85);
    auTone('triangle',380,152,.105,.09*v,.033);
    auNoise(.074,.23*v,'lowpass',1400,250,.113);
  },
  handoff: (v) => {
    auNoise(.042,.13*v,'bandpass',3000,1300);
    auTone('triangle',554,554,.13,.11*v);
    auTone('sine',1109,1109,.36,.096*v,.066);
    auTone('sine',1661,1661,.27,.046*v,.071);
  },
  delivery: (v) => {
    auTone('sine',128,46.25,.35,.31*v);
    [370,554,740,932,1109].forEach((f,i) => {
      auTone('triangle',f,f,.29,.102*v,.075*i);
      auTone('sine',f*2,f*2,.16,.031*v,.075*i+.015);
    });
    auTone('sine',1109,1109,.48,.046*v,.52);
  },
  push: (v) => {
    // A rolling shutter clack followed by the two-note call of the bassline.
    for (let i=0;i<3;i++) {
      auNoise(.073,.22*v,'bandpass',2600,660,i*.053,1.7);
      auTone('triangle',298-i*40,117,.092,.106*v,i*.053);
    }
    auTone('sine',92.5,92.5,.32,.25*v,.09);
    auTone('triangle',138.6,138.6,.46,.19*v,.26);
    auTone('sine',277,277,.4,.09*v,.266);
  },
  revive: (v) => {
    auTone('sine',185,370,.18,.13*v);
    auTone('triangle',370,370,.23,.099*v,.09);
    auTone('sine',554,554,.32,.086*v,.18);
  },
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

const CUE_GAP = {dodge:.09, revive:.175, handoff:.16, delivery:.45, push:.37};
function sfx(name, vol = 1) {
  if (!AU.ctx || AU.muted || !SFX[name]) return;
  const now = AU.ctx.currentTime;
  if (now - AU.last[name] < (CUE_GAP[name] || .035)) return;
  AU.last[name] = now;
  if (name==='delivery'||name==='push'||name==='handoff') MUSIC.duckUntil = now+.41;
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

// The arrangement builds at the next downbeat. Hold tempo through the bar
// even when a carrier doubles back or a shop changes hands.
const MUSIC = { on:false, step:0, next:0, timer:0, bar:0, heat:0, mix:0,
  duckUntil:0, kick:-1, previousKick:-1, suddenBar:-1 };
const BASSLINE = [
  [0,null,null,null,null,null,0,null,null,null,7,null,null,3,null,null],
  [0,null,null,12,null,null,null,-2,null,null,null,3,null,null,5,null],
  [-4,null,null,null,null,3,null,null,null,null,-4,null,null,3,null,null],
  [-2,null,null,null,null,null,5,null,null,null,null,-2,null,null,-1,null]
];
const MUSIC_KEYS = [[12,15,19],[12,19,22],[8,12,15],[10,14,17]];
const MUSIC_HOOK = [
  {0:12, 3:19, 7:15, 13:14}, {2:12, 7:10, 10:7},
  {0:8, 3:12, 7:15, 13:12}, {1:7, 6:10, 10:14, 14:11}
];
function musicHeat() {
  if (!G.king) return G.lastOrders ? 2 : 0;
  if (G.sudden) return 4;
  if (G.mode==='king') {
    const points = Math.max(...G.held);
    return points>=25 || G.time>=75 ? 3 : points>=20 || G.time>=60 ? 2 : points>=12 ? 1 : 0;
  }
  const r=G.route;
  const base=G.time>=150 ? 3 : G.time>=90 ? 2 : G.time>=60 ? 1 : 0;
  let push=0;
  if (r.phase==='shop') {
    push = r.until-G.time < 7 || r.progress[r.attack]>=6 ? 3 : 2;
  } else if (r.phase==='trolley') {
    const remaining=SHOP_Z-Math.abs(r.cart);
    push = remaining<6 ? 3 : remaining<14 ? 2 : remaining<23 ? 1 : 0;
  } else if (r.phase==='crown' && r.carrier>=0) {
    const h=G.heroes.find(u=>u.id===r.carrier);
    if (h) {
      const remaining=SHOP_Z+h.z*sideOf(h.team);
      push = remaining<10 || r.deliveries[h.team]===2 ? 3 : remaining<20 ? 2 : 1;
    }
  }
  return Math.max(base,push);
}
function musicBeat() {
  if (!AU.ctx || !MUSIC.on || !AU.musicOn || AU.muted || G.over || G.paused || G.countdown>0) return 0;
  const now=AU.ctx.currentTime;
  const age=now-(now>=MUSIC.kick ? MUSIC.kick : MUSIC.previousKick);
  return age>=0 && age<.35 ? Math.exp(-12*age) : 0;
}
function musicMix(target) {
  if (MUSIC.mix===target) return;
  MUSIC.mix=target;
  AU.mus.gain.setTargetAtTime(target,AU.ctx.currentTime,target===0 ? .015 : .065);
}
function cartMix(now) {
  const x=-AU.lx, z=G.route.cart-AU.lz, d=hyp(x,z);
  const near=1-clamp((d-4)/38,0,1);
  AU.cartLevel.gain.setTargetAtTime(.07+.93*near*near,now,.1);
  AU.cart.frequency.setTargetAtTime(520+5200*near*near,now,.1);
  if (AU.cartPan) {
    const right=z*Math.sin(CAM.yaw)-x*Math.cos(CAM.yaw);
    AU.cartPan.pan.setTargetAtTime(.7*right/Math.max(d,5),now,.07);
  }
}
// A short attack leaves room for the kick. A slide into selected offbeats
// keeps the last bars moving without raising the overall level.
function musicSub(freq, len, when, slide) {
  const ctx=AU.ctx, t=ctx.currentTime+when;
  const voice=ctx.createOscillator(), amp=ctx.createGain();
  voice.frequency.setValueAtTime(slide ? freq*1.5 : freq,t);
  if (slide) voice.frequency.exponentialRampToValueAtTime(freq,t+.082);
  amp.gain.setValueAtTime(0,t);
  amp.gain.linearRampToValueAtTime(.52,t+.022);
  amp.gain.exponentialRampToValueAtTime(.28,t+len*.57);
  amp.gain.exponentialRampToValueAtTime(.0001,t+len);
  voice.connect(amp); amp.connect(AU.mus);
  voice.start(t); voice.stop(t+len+.01);
  auTone('triangle',freq*2,freq*2,len,.22,when,AU.mus);
}
function musicTick() {
  if (!AU.ctx || !MUSIC.on) return;
  const c = AU.ctx;
  if (!G.running || G.over) {
    musicMix(0);
    clearInterval(MUSIC.timer); MUSIC.on=false;
    return;
  }
  if (G.paused || G.countdown>0 || AU.muted || !AU.musicOn || document.hidden || c.state!=='running') {
    musicMix(0);
    MUSIC.next = c.currentTime + .04;
    return;
  }
  const cart=G.mode==='trolley', dark=G.chaos==='dark';
  if (cart) cartMix(c.currentTime);
  musicMix(c.currentTime<MUSIC.duckUntil ? .115 : dark ? .145 : .19);
  if (MUSIC.next < c.currentTime) MUSIC.next = c.currentTime;
  while (MUSIC.next < c.currentTime + .12) {
    const s = MUSIC.step, bar = MUSIC.bar % 16, part = bar % 4;
    const w = Math.max(0, MUSIC.next - c.currentTime) + (s % 2 ? .013 : 0), d = AU.mus;
    if (!s) {
      const heat=musicHeat();
      if (heat>MUSIC.heat) {
        auNoise(.72,.16,'highpass',4700,8800,w,.8,d);
        if (heat===4) MUSIC.suddenBar=MUSIC.bar;
      }
      MUSIC.heat=heat;
    }
    const heat=MUSIC.heat, step=15/(140+heat*4);
    const breakBar=MUSIC.bar===MUSIC.suddenBar;
    const drop=breakBar || ((bar===7 && s>7 || bar===15 && s>11) && heat<3);
    const bass = BASSLINE[part][s];
    // One heartbeat bar on entering sudden death, then the full kit returns.
    const kick=breakBar ? s%8===0 || s%8===2 :
      !drop && (s===0 || s===(part%2 ? 7 : 6) || (s===10 && (!part || heat>=2)) ||
        (s===13 && part===2) || (heat>=3 && s===3));
    if (kick) {
      MUSIC.previousKick=MUSIC.kick; MUSIC.kick=c.currentTime+w;
      auTone('sine', 161, 41, .235, .97, w, d);
      auNoise(.048, .18, 'bandpass', 1350, 620, w, .8, d);
    }
    if (!breakBar && (s === 4 || s === 12 || (bar === 15 || heat>=3 && part===3) && s>=14)) {
      const level = s > 12 ? .18 : .42;
      auTone('triangle', 212, 140, .119, level * .54, w, d);
      auNoise(.18, level, 'bandpass', 2150, 1110, w, .75, d);
      auNoise(.115, level * .54, 'highpass', 4800, 3600, w+.014, .9, d);
    }
    const hat=s%4===2 || s===3 || s===9 || (s===15 && bar%2) || (heat>=1 && s===7) || (heat>=2 && s%4===1);
    if (!drop && !dark && hat)
      auNoise(s===14 ? .118 : .047, s%2 ? .07 : .135, 'highpass', 8100, 6200, w, 1, d);
    if (!drop && heat>=2 && (s===5 || s===13)) {
      auTone('triangle',630,346,.073,.121,w,d);
      if (heat>=3) auNoise(.047,.075,'highpass',7000,5600,w+step/2,.8,d);
    }
    if (!drop && bass !== null) {
      const f = 46.25 * 2 ** (bass/12);
      const len = s===0 && part!==1 ? 4.3*step : 2.25*step;
      musicSub(f,len,w+.018,heat>=1 && s>10 && part%2);
    }
    if ((bar>=4 || heat>0) && (s===2 || s===11 && (part%2 || heat>=2)) && !drop && !dark) {
      for (const n of MUSIC_KEYS[part]) {
        const freq = 92.5 * 2**(n/12);
        auTone('triangle', freq, freq, .42, .078, w, d);
        if (bar >= 8 && !cart) auTone('sine', freq*2, freq*2, .55, .038, w + 3*step, d);
      }
    }
    // An offbeat lead and a dotted echo. On the trolley both come from its speakers.
    const hook=MUSIC_HOOK[part][s];
    if (!drop && !dark && hook!==undefined && (cart || heat>=3 || heat>=1 && bar%8>=4)) {
      const freq=185*2**(hook/12), out=cart ? AU.cart : d;
      const gain=cart ? .26 : .128;
      auTone('triangle',freq*1.01,freq,.3,gain,w,out);
      auTone('sine',freq*2,freq*2,.17,gain*.36,w,out);
      auTone('sine',freq,freq,.31,gain*.29,w+3*step,out);
    }
    MUSIC.next += step;
    MUSIC.step = (s + 1) % 16;
    if (!MUSIC.step) MUSIC.bar++;
  }
}
function musicStart() {
  if (!AU.ctx) return;
  AU.lastSay=0;
  musicMix(0);
  MUSIC.next=AU.ctx.currentTime+.05;
  MUSIC.step=MUSIC.bar=MUSIC.heat=MUSIC.duckUntil=0;
  MUSIC.kick=MUSIC.previousKick=MUSIC.suddenBar=-1;
  if (!MUSIC.on) MUSIC.timer=setInterval(musicTick,40);
  MUSIC.on=true;
}

// Shop changes, sudden death and results can interrupt routine banter.
function say(text, priority=false) {
  if (!AU.voice || AU.muted) return;
  try {
    const ss = window.speechSynthesis; if (!ss) return;
    const now = performance.now();
    const cue=priority || G.over || (G.sudden && AU.suddenRound!==APP.round);
    if (!cue && AU.lastSay && now - AU.lastSay < 4200) return;
    const u = new SpeechSynthesisUtterance(text);
    const vs = ss.getVoices();
    const british = vs.filter(x=>/^en[-_]GB/i.test(x.lang));
    const v = british.find(x=>x.localService && /daniel|george|arthur|ryan/i.test(x.name)) ||
      british.find(x=>x.localService) || british[0];
    if (!v) return; // only a British voice will do
    AU.lastSay = now; u.voice = v;
    if (G.sudden) AU.suddenRound=APP.round;
    if (cue && AU.ctx) MUSIC.duckUntil=AU.ctx.currentTime+1.25;
    u.lang = 'en-GB'; u.rate = G.king ? 1.11 : 1.02; u.pitch = 0.95; u.volume = APP.set.master;
    ss.cancel(); ss.speak(u);
  } catch (e) { /* no voice, no problem */ }
}
