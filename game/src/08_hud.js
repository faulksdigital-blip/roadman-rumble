// 08 HUD: match state and hotkeys on the DOM, world labels and a tactical map on canvas.
const HUD = { el: {}, bannerT: 0, hintT: 0, hurtK: 0, hitT: 0, feed: [], v: new THREE.Vector3(), last: {}, mapBase: null };

// Single-colour stencils, one per ability. No symbol font or network dependency.
const hudPaths = {
  ball:'M2 12a10 10 0 1 1 20 0 10 10 0 1 1-20 0Zm10-5 5 4-2 5H9l-2-5 5-4Zm0 0V2M7 11 2 9m15 2 5-2M9 16l-3 4m9-4 3 4',
  scooter:'M4 16h15l2-7h-4m-6 7v-5H5L3 5m6 14a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm11 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM8 6h4M1 12h2',
  nan: 'M3 6l6 8h11v3H7L2 9m7 8-3 5m10-5 3 5M4 4v2h2V4zM9 4h11M15 1v10',
  fryer: 'M3 10h17l-3 10H6L3 10Zm16 2 4-6M6 7 5 3m5 4V2m4 5 1-4m2 4 1-2m-8 9v2m4-2v2',
  sound:'M5 2h14v20H5z M10 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M8 15a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  bin: 'M4 11h15l-2 10H6L4 11Zm-1 0h18M12 8V2M8 7 4 3m12 4 4-4M3 8H2m20 0h-1',
  bike: 'M2 16a4 4 0 1 0 8 0 4 4 0 1 0-8 0M14 16a4 4 0 1 0 8 0 4 4 0 1 0-8 0M6 16l4-8h6l-4 8H6l4-8-2-2H6m12 10L15 4h3',
  hood: 'M3 20 5 9a7 7 0 0 1 14 0l2 11-6 2H9l-6-2Zm5-9 1 2 3-1 3 1 1-2-4-1-4 1Zm3 6h2',
  rewind: 'M12 4 2 12l10 8V4Zm10 0-10 8 10 8V4Z',
  disc:'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M5 12a7 7 0 0 1 7-7m7 7a7 7 0 0 1-7 7',
  horn:'M3 9h6l8-5v16l-8-5H3V9Zm3 6 2 6h3l-1-5M21 9v6M9 9v6',
  shout:'M2 10h3v4H2zM9 9q2 3 0 6m5-9q4 6 0 12m5-16q6 10 0 20',
  shield:'M12 2 3 5v6q0 7 9 11 9-4 9-11V5l-9-3Zm-4 9 3 3 5-6',
  motor:'M3 11 6 4h12l3 7v8H3v-8Zm0 0h18M6 15h2m8 0h2M5 19v2m14-2v2',
  brew:'M3 10h14v4a7 7 0 0 1-14 0v-4Zm14 1h2a3 3 0 0 1 0 6h-2M3 21h14M7 6q2-2 0-4m6 4q2-2 0-4',
  bingo:'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M9 9a3 3 0 1 0 6 0 3 3 0 1 0-6 0m0 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  roast:'M2 18h20M4 18a8 8 0 0 1 16 0M10 7h4m-2 0v3M6 21h12M5 3l1 3m13-3-1 3M12 1v2',
  paw:'M6 19c-2-3 4-9 6-9s8 6 6 9-4 0-6 0-4 3-6 0ZM8 4v2m8-2v2M3 9v2m18-2v2',
  can:'M7 3h10m-9 0L6 7v12l2 2h8l2-2V7l-2-4M6 10l12-3M6 17l12-3',
  spark:'M12 8V1m4 9 5-5M8 10 3 5m12 9 6 1M9 14l-6 1m9-3v10m4-4 2 3m-10-3-2 3',
  pram:'M2 6h3l2 8q5 5 12 0l3-5H6m7 0V2a8 8 0 0 1 8 7M6 20a2 2 0 1 0 4 0 2 2 0 1 0-4 0m9 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  smoke:'M8 18H5a4 4 0 0 1 0-8 7 7 0 0 1 13-1 5 5 0 0 1 1 10h-5M8 13h8m-5 4h2M4 22h7'
};
const hudKit = {
  mealdeal: ['bike', 'hood', 'sound'], pullup: ['rewind', 'disc', 'horn'],
  arry: ['shout', 'shield', 'motor'], doris: ['brew', 'bingo', 'roast'],
  dazza: ['paw', 'can', 'spark'], shazza: ['pram', 'smoke', 'shout']
};
function hudIcon(id) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + hudPaths[id] + '"/></svg>';
}
function setText(key, el, text) { if (HUD.last[key] !== text) { HUD.last[key] = text; el.textContent = text; } }
function setStyle(key, el, prop, val) { if (HUD.last[key] !== val) { HUD.last[key] = val; el.style.setProperty(prop, val); } }

function hudInit() {
  const E = HUD.el;
  const ids = ['hud', 'hq0n', 'hq0b', 'hq1n', 'hq1b', 'hq0s', 'hq1s', 'plates', 'clock', 'banner', 'feed', 'minimap', 'money', 'income', 'vname', 'vcode', 'hpb', 'hpt', 'abQ', 'abE', 'abF', 'ammo', 'build', 'cross', 'hit', 'hint', 'dead', 'overlay', 'fx-hurt', 'fx-vape', 'towers'];
  for (const id of ids) E[id] = document.getElementById(id);
  E.minimap.width = 280; E.minimap.height = 550;
  HUD.ovx = E.overlay.getContext('2d'); HUD.mmx = E.minimap.getContext('2d');
  const timing = document.createElement('div');
  timing.id = 'r-time'; E.clock.before(timing);
  E.wave = document.createElement('span'); E.wave.id = 'r-wave';
  timing.append(E.clock, E.wave);
  $('#wallet .wl').textContent = 'Defences';
  E.build.innerHTML = TOWERS.map((t, i) =>
    '<div class="bd" data-id="' + t.id + '"><div>' + hudIcon(t.id) + '<kbd>' + (i + 1) + '</kbd></div><span class="bn">' +
    ['Nan', 'Fryer', 'Sound', 'Bin'][i] + '</span><b>' + quid(t.cost) + '</b></div>').join('');
  HUD.bds = $$('#build .bd');
  E.hpt.innerHTML = '<b></b><small></small>';
  E.state = document.createElement('span'); E.state.id = 'r-state'; E.hpt.after(E.state);
  E.ammo.innerHTML = '<span></span><div><kbd>R</kbd><b></b><small></small></div><i></i>';
  E.mag = E.ammo.querySelector('b'); E.magFill = E.ammo.querySelector('i');
  E.cross.innerHTML = '<i></i><b></b><em></em>';
  E.hit.innerHTML = '<i></i><b></b>';
  E.hud.insertAdjacentHTML('beforeend', '<div id="r-capture" hidden><span></span><div><i></i></div></div>');
  E.cap = $('#r-capture'); E.capBar = E.cap.querySelector('i');
  initKingHud(E);
}

// A shared action strip, teach-in and score for the four street modes.
const kingIcons = { mealdeal:'bike', pullup:'sound', arry:'ball', doris:'scooter', dazza:'smoke', shazza:'pram' };
function initKingHud(E) {
  E.hud.insertAdjacentHTML('beforeend', `
    <div id="k-play">
      <div id="k-score">
        <div class="k-side" id="k-us"><span>Us</span><b>0</b><i></i></div>
        <div id="k-clock"><b>1:30</b><span>First to 30</span></div>
        <div class="k-side" id="k-them"><span>Them</span><b>0</b><i></i></div>
      </div>
      <div id="k-order"><i></i><b></b><span></span></div>
      <div id="k-count" hidden><b></b><span>Outnumber them in the circle to score</span></div>
      <div id="k-teach">
        <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span>Move</span></div>
        <div><svg viewBox="0 0 24 24"><rect x="5" y="1" width="14" height="22" rx="7"/><path d="M12 1v9m-7 0h14"/><path d="M12 1v9H5Q5 1 12 1Z" fill="currentColor"/></svg><span>Aim &amp; hold to attack</span></div>
        <div class="peek-key"><kbd>RMB</kbd><span>Focus</span></div>
        <div class="peek-key"><kbd>C</kbd><span>Swap shoulder</span></div>
        <div class="map-key"><kbd>Tab</kbd><span>Routes</span></div>
      </div>
      <div id="k-dodge" hidden><svg viewBox="0 0 20 20"><path d="m2 4 6 6-6 6m9-12 6 6-6 6"/></svg><span></span><i></i></div>
      <div id="k-power"><i></i><kbd>Q</kbd><div><b></b><span></span></div><em></em></div>
      <div id="k-ko" hidden>KO!</div>
      <div id="k-reload" hidden>Reloading</div>
    </div>`);
  E.vitals = $('#vitals');
  E.vitals.insertAdjacentHTML('beforeend', '<div id="k-face"><div class="face"></div></div>');
  for (const id of ['us','them','clock','order','count','teach','power','ko','reload','face','dodge']) E['k'+id] = $('#k-'+id);
  E.kScores = [E.kus, E.kthem].map(el => ({ el, number:el.querySelector('b'), fill:el.querySelector('i') }));
  E.kName = E.kpower.querySelector('b'); E.kReady = E.kpower.querySelector('span');
  E.kSeconds = E.kclock.querySelector('b'); E.kRule = E.kclock.querySelector('span');
  initStreetScore(E);
}
function setupKingHud(E,d) {
  E.hud.classList.toggle('k-active', !!G.king);
  E.hud.classList.toggle('k-start', !!G.king);
  E.hud.classList.remove('k-double','r-golden');
  if (!G.king) { HUD.carrier=null; return; }
  const idx = Object.keys(HEROES).indexOf(d.id);
  E.kface.style.setProperty('--pos', (idx%3*50)+'% '+(idx>2?100:0)+'%');
  E.kpower.lastElementChild.innerHTML = hudIcon(kingIcons[d.id]);
  E.kName.textContent = KING_SPECIAL[d.id].name;
  E.hud.dataset.mode=G.mode;
  E.kcount.lastChild.textContent=streetTips[G.mode];
  E.kko.hidden=E.kdodge.hidden=true; HUD.dodgeReadyAt=-10;
  HUD.kWarning=HUD.carrier=null;HUD.turn=0;
  HUD.kUsed = false; HUD.kPrompt = false; HUD.kKoT = 0;
  for (const side of E.kScores) side.number.textContent = '0';
}
function kingPop(el,frames,duration) {
  if (el && APP.set.shake && el.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.animate(frames, {duration, easing:'ease-out'});
  }
}
// All street modes share one call to action. Only the comparison either side of
// the clock changes. Keep the player's crew on the left on either network side.
const streetTips = {
  king:'Outnumber them in the circle to score',
  ends:'Take the junction, then capture their shop',
  trolley:'Outnumber them around the trolley to push it into their shop',
  crown:'Grab the crown and run it to their shop. First to three wins.'
};
function initStreetScore(E) {
  const crown = '<svg viewBox="0 0 24 20"><path d="M2 5 8 9 12 2 16 9 22 5 19 16H5Z"/><path d="M6 19h12"/></svg>';
  for (const side of E.kScores) {
    side.title = side.el.querySelector('span');
    side.el.insertAdjacentHTML('beforeend','<div class="k-jewels" aria-hidden="true">'+crown.repeat(3)+'</div>');
    side.jewels = side.el.lastChild.children;
  }
  E.kclock.parentNode.insertAdjacentHTML('beforeend', `
    <div id="k-track" aria-hidden="true">
      <i></i><i></i><i></i><div><svg viewBox="0 0 24 24">
        <path d="M1 3h3l3.5 13h11l3-10H5M11 7l1 8m4-8-1 8"/>
        <circle cx="9" cy="20" r="1.25"/><circle cx="18" cy="20" r="1.25"/>
      </svg></div>
    </div>`);
  E.kcart = $('#k-track div');
}
function scoreCell(i,title,score,fill,active) {
  const side=HUD.el.kScores[i];
  setText('k-label'+i,side.title,title);
  setText('k-score'+i,side.number,score);
  setStyle('k-fill'+i,side.fill,'transform','scaleX('+clamp(fill,0,1).toFixed(3)+')');
  side.el.classList.toggle('winning',active);
}
function streetScore(E,z,carrier) {
  const r=G.route, king=G.mode==='king', shop=G.mode==='ends' && r.phase==='shop';
  const remaining=Math.max(0,Math.ceil((king?KING_LIMIT:STREET_LIMIT)-G.time));
  const overtime=G.sudden || (king && !remaining && Math.floor(G.held[0])===Math.floor(G.held[1]));
  const time=Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');
  const rule=king ? (overtime?'Next point':remaining<=15?'2× points':'First to '+KING_GOAL)
    : G.mode==='crown' ? (overtime?'Next wins':'First to 3')
    : G.mode==='trolley' ? (overtime?'Push 4 m':'Trolley')
    : overtime ? 'Hold 3s' : shop ? 'Shop' : 'Junction';
  E.hud.classList.toggle('k-double',overtime || remaining<=(king?15:30));
  setText('k-clock',E.kSeconds,overtime?'OT':time);
  setText('k-rule',E.kRule,rule);
  if (HUD.last.phase!==rule) {
    if (HUD.last.phase) kingPop(E.kclock,[{scale:1.13},{scale:1}],260);
    HUD.last.phase=rule;
  }
  const line=overtime?4:G.mode==='trolley'?Math.round(cartMetres(SHOP_Z)):SHOP_Z;
  // Round the displacement only once. The two distances always add up to
  // the length of the street, even when the cart sits at a half metre.
  const cart=G.mode==='trolley'?clamp(Math.round(sideOf(MT)*cartMetres(r.cart)),-line+Number(!G.over),line-Number(!G.over)):0;
  for(let i=0;i<2;i++) {
    const t=i?1-MT:MT, team=i?'Them':'Us', side=E.kScores[i];
    if(king) {
      const value=clamp(G.held[t],0,KING_GOAL), score=Math.floor(value);
      if(score>(HUD.last['k-score'+i]||0)) kingPop(side.number,[{scale:1.28},{scale:1}],220);
      scoreCell(i,team,score,value/KING_GOAL,z.owner===t);
    } else if(G.mode==='ends') {
      if(shop && t!==r.attack) {
        const left=Math.max(0,Math.min(r.until,STREET_LIMIT)-G.time);
        scoreCell(i,i?'Time left':'Defend',Math.ceil(left)+'s',left/PUSH_SECONDS,z.owner===t);
      } else {
        const held=r.progress[t]/(shop?SHOP_SECONDS:overtime?3:MID_SECONDS);
        scoreCell(i,shop?(i?'Their push':'Our push'):team,Math.floor(clamp(held,0,1)*100+1e-5)+'%',held,z.owner===t);
      }
    } else if(G.mode==='trolley') {
      const gap=line+(i?cart:-cart);
      scoreCell(i,(i?'Their ':'Our ')+(overtime?'line':'shop'),gap+'m',0,false);
    } else {
      const n=r.deliveries[t];
      if (n>(HUD.last['k-score'+i]||0)) kingPop(side.jewels[n-1],[{scale:1.7},{scale:1}],370);
      if(HUD.last['k-score'+i]!==n) {
        for(let j=0;j<3;j++) side.jewels[j].classList.toggle('banked',j<n);
      }
      scoreCell(i,team,n,0,carrier?.team===t);
    }
  }
  if(G.mode==='trolley') {
    // A left-to-right readout from our doorstep to theirs, also for team B.
    const progress=clamp(.5-sideOf(MT)*cartMetres(r.cart)/((overtime?4:cartMetres(SHOP_Z))*2),0,1);
    setStyle('k-cart',E.kcart,'left',(100*progress).toFixed(2)+'%');
    setStyle('k-cart-tint',E.kcart,'--push',z.owner<0?'#ffce50':gangOf(z.owner).css);
  }
}
function streetOrder(E,u,z,carrier) {
  const r=G.route, shop=G.mode==='ends' && r.phase==='shop', crown=G.mode==='crown';
  const delivering=crown && carrier===u;
  const dx=(delivering?0:z.x)-u.x, dz=(delivering?sideOf(1-MT)*SHOP_Z:z.z)-u.z;
  const gap=hyp(dx,dz)-(delivering?5:crown&&carrier?0:z.r), inside=gap<=0;
  const mine=MT===0?z.p0:z.p1, opp=MT===0?z.p1:z.p0;
  const leading=mine>opp, tied=mine===opp, defending=shop && r.attack!==MT;
  let title, tint='#fff', summary=Math.max(0,Math.ceil(gap))+' m', arrow=!inside;
  if(crown) {
    if(!carrier && !r.returnAt && r.ready>G.time) {
      title='Back to the junction'; summary=Math.ceil(r.ready-G.time)+'s';
    } else if(!carrier) {
      title='Grab the crown';
    } else if(delivering) {
      title='Run to their shop'; tint='#ffdc57';
    } else {
      title=carrier.team===MT?'Protect our carrier':'Stop their carrier';
      tint=carrier.team===MT?'var(--mine)':'var(--theirs)';
      arrow=gap>2;
    }
  } else if(!inside) {
    title=G.mode==='king'?'Get in the circle':G.mode==='trolley'?'Get to the trolley':
      shop ? (defending?'Defend our shop':'Take their shop') : 'Take the junction';
    if(shop) tint=defending?'var(--theirs)':'var(--mine)';
  } else {
    summary=mine+' vs '+opp;
    tint=tied?'#ffcf51':leading?'var(--mine)':'var(--theirs)';
    title=tied ? 'Contested' : !leading ? 'Knock them out!' :
      G.mode==='trolley'?'Keep pushing!' : shop ? (defending?'Hold them off!':'Taking their shop') :
      G.mode==='ends'?'Taking the junction':'Hold it!';
  }
  if(backstreets() && inside && tied && mine>0) {
    if(radioOwner()>=0)title=z.owner===MT?'Our radio wins ties':'Outnumber them!';
    else if(r.tie<TIE_TIME-1e-6) {
      title='Get closer';summary='Tie breaks in '+Math.ceil(TIE_TIME-r.tie)+'s';
    }else{
      title=z.owner===MT?'Hold the centre':G.mode==='trolley'?'Hug the trolley':'Get to the centre';
      summary=z.owner<0?'Level':z.owner===MT?'We’re closest':'They’re closest';
    }
    tint=z.owner<0?'#ffcf51':z.owner===MT?'var(--mine)':'var(--theirs)';
  }else if(inside && r.breakout && leading)title='Breakaway!';
  if(backstreets() && inside && !tied && !leading && radioOwner()===MT)title='Even the numbers!';
  setStyle('k-color',E.korder,'--c',tint);
  setText('k-title',E.korder.children[1],title);
  setText('k-zone',E.korder.lastChild,summary);
  E.korder.firstChild.hidden=!arrow;
  if(arrow) {
    const angle=CAM.yaw-Math.atan2(dx,dz);
    setStyle('k-angle',E.korder.firstChild,'transform','rotate('+angle.toFixed(2)+'rad)');
  }
}

function updateKingHud(E,u,dt) {
  const z=G.zones[1], count=Math.max(0,Math.ceil(G.countdown||0));
  HUD.carrier=G.mode==='crown' && G.route.carrier>=0 ? G.heroes.find(h=>h.id===G.route.carrier) : null;
  streetScore(E,z,HUD.carrier);
  if (HUD.kWarning && HUD.bannerT>0) {
    const remaining = clamp(Math.ceil(3.25-(HUD.kWarning.duration-HUD.bannerT)),1,3);
    setText('k-warn',E.banner.children[0],HUD.kWarning.title+' '+remaining);
  }
  // Count down over the empty court, then move the call to action under the score.
  const starting = count>0 || G.time<.65;
  E.kcount.hidden = !starting;
  E.hud.classList.toggle('k-start',starting);
  if (starting && HUD.last.kcount !== count) {
    setText('kcount',E.kcount.firstChild,count||'Go!');
    E.kcount.lastChild.hidden = !count;
    kingPop(E.kcount.firstChild,[{scale:1.32},{scale:1}],230);
  }
  // Direction stays visible through event announcements and changes of possession.
  E.korder.hidden=starting || !u.alive || G.over;
  if(!E.korder.hidden) streetOrder(E,u,z,HUD.carrier);
  const dodge=Math.max(0,u.dodgeCd||0);
  if(dodge) HUD.dodgeReadyAt=G.time+dodge;
  const teachDodge=G.time>=4 && G.time<9 && HUD.dodgeReadyAt<0;
  E.kdodge.hidden=!u.alive || G.over || (!teachDodge && G.time-HUD.dodgeReadyAt>.75);
  if(!E.kdodge.hidden) {
    setText('k-dodge',E.kdodge.children[1],dodge?'Dodge  '+dodge.toFixed(1)+'s':teachDodge?'Double-tap a direction to dodge':'Dodge ready');
    setStyle('k-dodge-fill',E.kdodge.lastChild,'transform','scaleX('+clamp(1-dodge/2.4,0,1).toFixed(2)+')');
  }
  const routes=backstreets(), peeking=routes && G.time>4;
  E.kteach.classList.toggle('show-routes',routes);
  E.kteach.classList.toggle('show-peek',peeking);
  E.kteach.hidden = G.time>(routes?8:4) || !u.alive || HUD.hintT>0 || G.over;
  const cd = Math.max(0,u.cdQ), skill=KING_SPECIAL[u.def.id];
  const ready = cd<=0 && u.alive && !count;
  if (cd>0) HUD.kUsed = true;
  if (ready && !HUD.kPrompt && G.time>1) { HUD.kPrompt=true; HUD.kPromptAt=G.time; }
  const nudge = ready && HUD.kPrompt && !HUD.kUsed && G.time-HUD.kPromptAt<7;
  E.kpower.classList.toggle('nudge',nudge);
  E.kpower.classList.toggle('ready',ready);
  setStyle('k-charge',E.kpower.firstChild,'transform','scaleX('+clamp(1-cd/skill.cd,0,1).toFixed(2)+')');
  const prompt = !ready ? (cd>0 ? 'Ready in '+Math.ceil(cd)+'s' : 'Special') : nudge ? 'Press Q' : 'Ready';
  setText('k-ready',E.kReady,prompt);
  E.kreload.hidden = !(u.reloadT>0 && u.alive && !G.over);
  if (HUD.kKoT>0 && (HUD.kKoT-=dt)<=0) E.kko.hidden=true;
}

function hudSetup() {
  const E = HUD.el, g0 = gangOf(MT), g1 = gangOf(1 - MT), u = G.player, d = u.def;
  HUD.last = {}; HUD.bannerT = HUD.hintT = HUD.hitT = HUD.hurtK = 0; HUD.feed = [];
  G.hurtAt = -99;
  document.documentElement.style.setProperty('--mine', g0.css);
  document.documentElement.style.setProperty('--theirs', g1.css);
  E.hq0n.textContent = g0.hq; E.hq1n.textContent = g1.hq;
  E.plates.innerHTML = ZONE_NAMES.map((n, i) => '<li class="plate" aria-label="' + n + '"><span>' + 'ABC'[i] + '</span><i></i></li>').join('');
  HUD.plates = $$('#plates .plate');
  // Keep A/B/C fixed to the world, but orient the shop fronts and route from home to away.
  E.plates.style.flexDirection = MT === 0 ? 'row' : 'row-reverse';
  E.vname.textContent = NET.inMatch ? u.name : d.name; E.vcode.textContent = g0.code;
  E.hpt.lastChild.textContent = '/ ' + u.maxHp;
  E.ammo.querySelector('small').textContent = d.weapon.mag ? '/ ' + d.weapon.mag : '';
  HUD.skills = [E.abQ, E.abE, E.abF].map((el, i) => {
    const skill = [d.q, d.e, d.ult][i];
    el.innerHTML = '<div class="sigil"><i class="cd"></i>' + hudIcon(hudKit[d.id][i]) +
      '<em></em></div><kbd>' + 'QEF'[i] + '</kbd><span class="an"></span>';
    el.lastChild.textContent = skill.name.replace('OI! What You Looking At?!', 'Oi!');
    return { el, cd: el.querySelector('.cd'), label: el.querySelector('em') };
  });
  E.feed.replaceChildren(); E.dead.hidden = E.cap.hidden = true;
  E.hit.className = ''; E.banner.classList.remove('show'); E.hint.classList.remove('show');
  HUD.mapBase = G.king ? null : drawMapBase();
  setupKingHud(E,d);
}

function hudBanner(title, sub, color = '#fff', dur = 3) {
  const b = HUD.el.banner; if (!b) return;
  HUD.kWarning = G.king && / in 3$/i.test(title) ? {title:title.slice(0,-2), duration:dur} : null;
  b.children[0].textContent = title; b.children[1].textContent = sub || ''; b.style.setProperty('--c', color);
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); HUD.bannerT = dur;
}
function hudHint(text, dur = 3) {
  const h = HUD.el.hint; if (!h) return;
  h.textContent = text; h.classList.add('show'); HUD.hintT = dur;
}
function hudFeed(html) {
  // Only the game's emphasis and team colours are markup. Player names remain plain text.
  const li = document.createElement('li');
  let run = li;
  for (const part of html.split(/(<b style="color:#[a-f0-9]{3,6}">|<\/?[bi]>)/gi)) {
    if (!part) continue;
    if (/^<b style="color:#[a-f0-9]{3,6}">$/i.test(part) || part === '<b>' || part === '<i>') {
      run = document.createElement(part[1] === 'i' ? 'i' : 'b');
      if (part.includes('#')) run.style.color = part.slice(part.indexOf('#'), -2);
      li.append(run);
    } else if (part === '</b>' || part === '</i>') run = li;
    else run.append(part.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
  }
  HUD.el.feed.append(li);
  HUD.feed.push({ li, t: 5 });
  if (HUD.feed.length > (G.king ? 2 : 4)) HUD.feed.shift().li.remove();
}
function hudHitmarker(kill) {
  const h = HUD.el.hit;
  if (!kill && HUD.hitT > 0 && h.classList.contains('kill')) return;
  h.className = kill ? 'kill' : 'on'; HUD.hitT = kill ? 0.42 : 0.12;
  if (G.king && kill) {
    HUD.el.kko.hidden=false; HUD.kKoT=.82;
    kingPop(HUD.el.kko,[{scale:1.55},{scale:1}],250);
  }
}
function hudHurt(amt) { HUD.hurtK = Math.min(1, HUD.hurtK + amt / 90); }
function hudDead(show, killer) {
  const d = HUD.el.dead; d.hidden = !show;
  if (show) { d.children[0].textContent = pick(BANTER.death); HUD.killer = killer || 'the street'; }
}

function updateSkill(i, left, total) {
  const { el, cd, label } = HUD.skills[i], ready = left <= 0;
  setStyle('cd' + i, cd, 'transform', 'scaleY(' + clamp(left / total, 0, 1).toFixed(2) + ')');
  setText('skill' + i, label, ready ? '' : i === 2 ? Math.floor(100 - left) + '%' : left < 10 ? left.toFixed(1) : String(Math.ceil(left)));
  el.classList.toggle('ready', ready);
}
function hudUpdate(dt) {
  const E = HUD.el, u = G.player, d = u.def, w = d.weapon;
  if (HUD.bannerT > 0 && (HUD.bannerT -= dt) <= 0) E.banner.classList.remove('show');
  if (HUD.hintT > 0 && (HUD.hintT -= dt) <= 0) E.hint.classList.remove('show');
  if (HUD.hitT > 0 && (HUD.hitT -= dt) <= 0) E.hit.className = '';
  for (let i = HUD.feed.length - 1; i >= 0; i--) {
    const f = HUD.feed[i]; f.t -= dt;
    if (f.t <= 0) { f.li.remove(); HUD.feed.splice(i, 1); }
  }
  HUD.hurtK = Math.max(0, HUD.hurtK - dt * 1.6);
  const hp = clamp(u.hp / u.maxHp, 0, 1), low = u.alive && hp < 0.3;
  setStyle('hurt', E['fx-hurt'], 'opacity', Math.max(HUD.hurtK, low ? 0.27 + 0.1 * Math.sin(G.time * 5) : 0).toFixed(2));
  setStyle('vape', E['fx-vape'], 'opacity', (u.alive && u.blindT > 0 ? Math.min(1, u.blindT * 2) * 0.7 : 0).toFixed(2));
  E.hud.classList.toggle('r-low', low);
  E.hud.classList.toggle('r-dead', !u.alive);
  E.hud.classList.toggle('r-build', !!IN.build);
  setStyle('hp', E.hpb, 'transform', 'scaleX(' + hp.toFixed(3) + ')');
  setText('hpt', E.hpt.firstChild, Math.ceil(Math.max(0, u.hp)));
  const burning = u.burnT > 0 || !!(u.flags & 64);
  const state = !u.alive ? '' : u.stunT > 0 ? 'Stunned' : u.blindT > 0 ? 'Vape cloud' : burning ? 'Burning' : u.buffs?.stealthT > 0 ? 'Hidden' : '';
  setText('status', E.state, state);
  E.state.classList.toggle('stealth', state === 'Hidden');
  E.cross.classList.toggle('hot', !!CAM.aimUnit);
  E.cross.classList.toggle('blocked',backstreets() && !!CAM.coverBlocked);
  setStyle('spread', E.cross, '--gap', Math.round(8 + (u.sprinting ? 4 : 0) + Math.min(8, CAM.recoil * 200) - CAM.zoomK * 4) + 'px');
  if (!u.alive) setText('deadt', E.dead.children[1], 'Merked by ' + HUD.killer + '  /  Back on road in ' + Math.max(1, Math.ceil(u.respawnT)) + 's');
  if (G.king) { updateKingHud(E,u,dt); return; }
  setText('money', E.money, quid(G.money[MT]));
  setText('inc', E.income, '+' + (+G.income[MT]).toFixed(1) + '/s');
  const overtime = G.time >= GOLDEN_START;
  const seconds = overtime ? Math.max(0, Math.ceil(GOLDEN_END - G.time)) : Math.floor(G.time);
  const m = Math.floor(seconds / 60), s = seconds % 60;
  setText('clock', E.clock, (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s);
  setText('wave', E.wave, overtime ? (seconds ? 'Overtime' : 'Tiebreak') : G.wave ? 'Wave ' + G.wave : 'Get ready');
  E.hud.classList.toggle('r-golden', overtime);
  for (let i = 0; i < 2; i++) {
    const t = i === 0 ? MT : 1 - MT, hq = G.hq[t], bar = i === 0 ? E.hq0b : E.hq1b;
    const pct = clamp(hq.hp / hq.maxHp, 0, 1);
    setStyle('hq' + i, bar, 'transform', 'scaleX(' + pct.toFixed(3) + ')');
    const open = hqVulnerable(t), bl = G.bleed[t], box = bar.parentNode.parentNode;
    setText('hqs' + i, i === 0 ? E.hq0s : E.hq1s, (open ? 'Exposed' : 'Shielded') + (bl ? '  −' + bl + '/s' : '') + '   ' + Math.ceil(100 * pct) + '%');
    box.classList.toggle('open', open || !!bl);
  }
  for (const z of G.zones) {
    const plate = HUD.plates[z.i], progress = Math.abs(z.prog);
    setStyle('pcol' + z.i, plate, '--c', z.owner < 0 ? '#c9cbd1' : gangOf(z.owner).css);
    setStyle('pw' + z.i, plate.lastChild, 'transform', 'scaleX(' + progress.toFixed(2) + ')');
    setStyle('pbc' + z.i, plate.lastChild, 'background', z.prog >= 0 ? gangOf(0).css : gangOf(1).css);
    plate.classList.toggle('goal', G.obj[MT] === z.i);
    plate.classList.toggle('fight', z.p0 > 0 && z.p1 > 0);
  }
  updateSkill(0, u.cdQ, d.q.cd); updateSkill(1, u.cdE, d.e.cd); updateSkill(2, 100 - u.ult, 100);
  const loading = u.reloadT > 0, ammo = w.mag ? u.ammo / w.mag : 1;
  E.ammo.classList.toggle('low', !loading && ammo <= 0.25);
  E.ammo.classList.toggle('reload', loading);
  setText('ammo', E.mag, w.mag ? u.ammo : '∞');
  setText('weapon', E.ammo.firstChild, loading ? 'Reloading' : w.name);
  setStyle('mag', E.magFill, 'transform', 'scaleX(' + clamp(loading ? 1 - u.reloadT / w.reload : ammo, 0, 1).toFixed(2) + ')');
  const n = towerCount(MT);
  setText('tw', E.towers, n + ' / ' + MAX_TOWERS);
  HUD.bds.forEach((b, i) => {
    const t = TOWERS[i];
    b.classList.toggle('sel', IN.build === t.id);
    b.classList.toggle('poor', G.money[MT] < t.cost || n >= MAX_TOWERS);
  });
  updateCapture(u);
}

function updateCapture(u) {
  const E = HUD.el, sg = sideOf(MT);
  let msg = '', pct = 0, col = '#fff';
  if (u.alive) for (const z of G.zones) {
    if (hyp(u.x - z.x, u.z - z.z) > z.r) continue;
    const pre = z.i - sg, name = ZONE_NAMES[z.i];
    if (z.locked && (z.p0 - z.p1) * sg > 0 && ZONE_NAMES[pre]) msg = 'Locked   /   Take ' + ZONE_NAMES[pre] + ' first';
    else if (z.p0 > 0 && z.p1 > 0 && !z.delta) { msg = 'Contested   /   ' + name; col = '#ffd447'; }
    else if (z.delta && Math.abs(z.prog) < 1) {
      const mine = z.delta * sg > 0;
      pct = z.prog * sg * (mine ? 1 : -1);
      const status = mine ? (pct < 0 ? 'Clearing' : z.owner === MT ? 'Securing' : 'Taking') : 'Losing';
      col = gangOf(mine ? MT : 1 - MT).css;
      if (pct < 0) pct += 1;
      msg = status + '   /   ' + name + '   ' + Math.floor(pct * 100) + '%';
    }
    break;
  }
  E.cap.hidden = !msg;
  if (msg) {
    setText('cap', E.cap.firstChild, msg);
    setStyle('capcol', E.cap, '--c', col);
    setStyle('capfill', E.capBar, 'transform', 'scaleX(' + pct.toFixed(2) + ')');
  }
}

// World-space marks. Project into CSS pixels using the latest camera, culling off-screen names.
function toScreen(x, y, z, w, h) {
  const v = HUD.v.set(x, y, z).project(G.camera);
  if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.12 || Math.abs(v.y) > 1.1) return null;
  return [(v.x + 1) * w / 2, (1 - v.y) * h / 2];
}
function hudLabel(x, text, px, py, size, color, strong = false) {
  x.font = (strong ? '400 ' : '700 ') + Math.round(size) + 'px ' +
    (strong ? 'Anton, Impact, sans-serif' : '"Barlow Condensed", "Arial Narrow", sans-serif');
  x.lineWidth = clamp(size * 0.17, 2, 4); x.strokeStyle = '#080a0dd9';
  x.strokeText(text, px, py); x.fillStyle = color; x.fillText(text, px, py);
}
function drawOverlay(dt) {
  const c = HUD.el.overlay, x = HUD.ovx, w = c.width, h = c.height, u = G.player;
  const sc = clamp(Math.min(h / 900, w / 1320), 0.76, 1.65);
  x.clearRect(0, 0, w, h);
  const plan = backstreets() && G.running && !G.over && !G.paused && !!IN.keys.Tab;
  HUD.el.hud.classList.toggle('plan-open',plan);
  if(plan) { x.save();drawEndsPlan(x,w,h);x.restore();return; }
  if (!G.running || G.over || (G.king && G.countdown>0)) return;
  G.camera.updateMatrixWorld();
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  // Reserve the sightline for the current target. Suppress overlapping
  // nameplates instead of stacking labels over the crown or the reticle.
  const labels = HUD.namePositions || (HUD.namePositions=[]); labels.length=0;
  const subjects = G.king && CAM.aimUnit ? [CAM.aimUnit,...G.units.filter(e=>e!==CAM.aimUnit)] : G.units;
  for (const e of subjects) {
    if (!e.alive || e.kind === 'hq') continue;
    const hero = e.kind === 'hero', dist = hyp(e.x - CAM.pos.x, e.z - CAM.pos.z);
    if (dist > (hero ? 68 : 38)) continue;
    const foe = e.team !== MT, bark = e.barkT > 0 && dist < 27 && (!G.king || e===u);
    if (foe && hero && e.buffs.stealthT > 0 && dist > 9) continue;
    const full = e.hp >= e.maxHp - 0.5, focus = CAM.aimUnit === e;
    const bar = e !== u && (hero || focus || !full || e.kind === 'tower' || (foe && dist < 20));
    if (!bar && !bark) continue;
    // Keep the overhead health bar clear of a worn crown and its finials.
    const carrier = e===HUD.carrier;
    const p = toScreen(e.x, e.y + (carrier ? 3.16 : e.h + (hero ? 0.43 : 0.25)), e.z, w, h);
    if (!p || p[1] < 0.12 * h || p[1] > h * 0.95) continue;
    // Prevent a long row of names visible through buildings.
    if (hero && foe && (!focus || backstreets()) && !losClear(CAM.pos.x, CAM.pos.y, CAM.pos.z, e.x, e.y + e.h, e.z)) continue;
    const k = clamp(24 / dist, 0.67, 1.04) * sc, col = gangOf(e.team).css;
    if (bar) {
      const bw = (hero ? 72 : e.kind === 'tower' ? 52 : e.big ? 45 : 26) * k;
      const bh = Math.max(2, Math.round((hero ? 5 : 3) * k)), bx = Math.round(p[0] - bw / 2), by = Math.round(p[1] - bh);
      if (G.king) {
        const half = focus || (dist<14&&!foe) ? Math.max(bw*.57, e.name.length*k*4.3) : bw*.55;
        if(labels.some(item=>Math.abs(item.x-p[0])<half+item.half+6 && Math.abs(item.y-by)<28*sc))continue;
        labels.push({x:p[0],y:by,half});
      }
      x.globalAlpha = focus ? 1 : clamp(1.22 - dist / 83, 0.48, 1);
      x.fillStyle = '#080a0de6'; x.fillRect(bx - 1.5, by - 1.5, bw + 3, bh + 3);
      x.fillStyle = col; x.fillRect(bx, by, bw * clamp(e.hp / e.maxHp, 0, 1), bh);
      if (hero && (dist < 36 || focus)) {
        if ((!carrier || dist<22) && (!G.king || focus || (dist<14 && !foe))) hudLabel(x, e.name.toUpperCase(), p[0], by - 12 * k, Math.max(11, 16 * k), G.king ? col : '#fff');
        if (foe) {
          x.beginPath(); x.moveTo(bx - 12 * k, by - 2 * k); x.lineTo(bx - 5 * k, by - 2 * k);
          x.lineTo(bx - 8 * k, by + 5 * k); x.fillStyle = '#ff5648'; x.fill();
        }
      }
      if (e.stunT > 0) hudLabel(x, 'STUNNED', p[0], by + bh + 10 * k, 14 * k, '#ffe14d');
      x.globalAlpha = 1;
    }
    if (bark && (!IN.alt || e === u)) {
      x.globalAlpha = Math.min(1, e.barkT * 2);
      hudLabel(x, e.barkText, p[0], p[1] - (e === u ? 12 : hero ? 42 : 18) * k, (hero ? 18 : 15) * sc, '#fff9d7');
      x.globalAlpha = 1;
    }
  }
  for (let i = G.texts.length - 1; i >= 0; i--) {
    const t = G.texts[i]; t.t += dt;
    if (t.t >= t.life) { G.texts.splice(i, 1); continue; }
    if (G.king && String(t.text).includes('£')) continue;
    const p = toScreen(t.x, t.y + t.t * 1.6, t.z, w, h); if (!p) continue;
    x.globalAlpha = clamp((1 - t.t / t.life) * 3, 0, 1);
    hudLabel(x, t.text, p[0], p[1], t.size * sc * (1 + Math.max(0, 0.15 - t.t) * 3), t.color, true);
  }
  x.globalAlpha = 1;
  if (!u.alive) return;
  if (G.hurtAt <= G.time && G.time - G.hurtAt < 0.85 && Number.isFinite(G.hurtDir)) {
    x.save(); x.translate(w * 0.5, h * 0.5); x.rotate(CAM.yaw - G.hurtDir - Math.PI / 2);
    x.globalAlpha = Math.min(1, (0.85 + G.hurtAt - G.time) * 2);
    x.beginPath(); x.arc(0, 0, 82 * sc, -0.44, 0.44); x.quadraticCurveTo(74 * sc, 0, 82 * sc * Math.cos(0.44), -82 * sc * Math.sin(0.44));
    x.fillStyle = '#ff4235'; x.fill(); x.restore();
  }
  if (IN.build && IN.ghost.visible) {
    const td = TOWER_BY_ID[IN.build];
    const t = IN.bOk ? td.name.toUpperCase() + '   ' + quid(td.cost) + '   /   CLICK TO PLACE' : IN.bWhy.toUpperCase();
    hudLabel(x, t, w / 2, h * 0.57, 18 * sc, IN.bOk ? '#ddff35' : '#ff8a73');
    hudLabel(x, 'RIGHT CLICK TO CANCEL', w / 2, h * 0.57 + 22 * sc, 14 * sc, '#fff');
    return;
  }
  if(backstreets())drawSideGoals(x,u,w,h,sc);
  if (G.king) drawStreetPin(x,u,w,h,sc);
  else drawObjective(x, u, w, h, sc);
}

// Bearing at the edge of the frame for blind turns and a distant crown.
// On the street the 3D props take over, leaving the reticle unobstructed.
function drawStreetPin(ctx,u,w,h,sc) {
  if(G.mode==='king' || G.time<.65) return;
  const z=G.zones[1], runner=HUD.carrier;
  const delivering=runner===u;
  const shop=delivering || G.route.phase==='shop';
  const ox=delivering?0:z.x, oz=delivering?sideOf(1-MT)*SHOP_Z:z.z;
  const dx=ox-u.x,dz=oz-u.z,dist=hyp(dx,dz);
  if(dist<=(delivering?5:z.r)) return;
  const crown=G.mode==='crown' && !delivering;
  const v=HUD.v.set(ox,runner&&!delivering?runner.y+3.9:4.25,oz).project(G.camera);
  const off=v.z>1 || v.z<0 || Math.abs(v.x)>.91;
  const tagged=crown && runner && !off &&
    (dist>22 || !losClear(CAM.pos.x,CAM.pos.y,CAM.pos.z,ox,runner.y+2.4,oz));
  const hidden=backstreets() && !off && dist>z.r+3 && !losClear(CAM.pos.x,CAM.pos.y,CAM.pos.z,ox,2.3,oz);
  if(!off && !tagged && !hidden) return;
  const turn=Math.sin(CAM.yaw)*dz-Math.cos(CAM.yaw)*dx;
  if(Math.abs(turn)>.1 || !HUD.turn) HUD.turn=turn<0?-1:1;
  const side=HUD.turn;
  const x=off ? (side<0 ? .065 : .935)*w : (1+v.x)*w*.5;
  const y=off ? .47*h : clamp((1-v.y)*h*.5-18*sc,h*.25,(hidden ? .385 : .79)*h);
  const tint=crown&&runner ? gangOf(runner.team).css :
    shop && G.route.attack===1-MT ? '#ff6358' : '#ffdb56';
  ctx.save();ctx.translate(x,y);ctx.scale(sc,sc);
  if(!off && (CAM.aimUnit || IN.alt)) ctx.globalAlpha=.86;
  ctx.lineCap='round';ctx.lineJoin='round';
  ctx.fillStyle='#07101af0';ctx.lineWidth=2;ctx.strokeStyle=tint;
  ctx.beginPath();ctx.arc(0,0,16,0,TAU);ctx.fill();ctx.stroke();
  ctx.fillStyle=tint;ctx.beginPath();
  if(off){
    ctx.moveTo(19*side,-8);ctx.lineTo(29*side,0);ctx.lineTo(19*side,8);
  }else{
    ctx.moveTo(-6,18);ctx.lineTo(0,25);ctx.lineTo(6,18);
  }
  ctx.fill();ctx.beginPath();
  if(crown) {
    ctx.moveTo(-10,-6);ctx.lineTo(-4,-2);ctx.lineTo(0,-8);ctx.lineTo(4,-2);
    ctx.lineTo(10,-6);ctx.lineTo(7,5);ctx.lineTo(-7,5);ctx.fill();
    ctx.fillRect(-7,6,14,2);
  } else if(shop) {
    ctx.moveTo(-8,-9);ctx.lineTo(8,-9);ctx.lineTo(10,-2);ctx.lineTo(-10,-2);ctx.fill();
    ctx.fillRect(-8,0,16,8);ctx.fillStyle='#07101a';ctx.fillRect(-3,2,6,6);
  } else if(G.mode==='trolley') {
    ctx.moveTo(-10,-8);ctx.lineTo(-7,-8);ctx.lineTo(-4,3);ctx.lineTo(6,3);ctx.lineTo(9,-5);
    ctx.lineTo(-6,-5);ctx.stroke();
    for(const tx of [-3,5]) {ctx.beginPath();ctx.arc(tx,7,1.8,0,TAU);ctx.fill();}
  } else {
    ctx.arc(0,0,8,0,TAU);ctx.stroke();ctx.beginPath();ctx.arc(0,0,3,0,TAU);ctx.fill();
  }
  ctx.restore();
}

function drawObjective(x, u, w, h, sc) {
  const i = G.obj[MT], base = i === 'hq', z = base ? null : G.zones[i];
  const ox = base ? 0 : z.x, oz = base ? sideOf(1 - MT) * (W.hqFrontZ - 2) : z.z;
  const dist = hyp(ox - u.x, oz - u.z);
  if (dist <= (base ? 12 : z.r)) return;
  const v = HUD.v.set(ox, 6, oz).project(G.camera);
  const side = Math.sin(CAM.yaw) * (oz - CAM.pos.z) - Math.cos(CAM.yaw) * (ox - CAM.pos.x);
  const off = v.z > 1 || Math.abs(v.x) > 0.86;
  const px = off ? (side < 0 ? 0.12 : 0.88) * w : clamp((v.x + 1) * w / 2, w * 0.12, w * 0.88);
  // Leave the reticle and advancing units visible beneath the objective.
  const py = off ? h * 0.52 : clamp((1 - v.y) * h / 2, h * 0.29, h * 0.365);
  const col = gangOf(MT).css;
  x.save(); x.translate(px, py); x.scale(sc, sc);
  if (IN.alt || CAM.aimUnit) x.globalAlpha = 0.48;
  x.save(); x.rotate(Math.PI / 4); x.fillStyle = '#101214df'; x.fillRect(-13, -13, 26, 26);
  x.strokeStyle = col; x.lineWidth = 2; x.strokeRect(-13, -13, 26, 26); x.restore();
  hudLabel(x, base ? 'HQ' : 'ABC'[i], 0, 1, base ? 13 : 17, '#fff', true);
  if (off) {
    const d = Math.sign(side) || 1;
    x.beginPath(); x.moveTo(23 * d, -6); x.lineTo(30 * d, 0); x.lineTo(23 * d, 6); x.fillStyle = col; x.fill();
  }
  const name = base ? 'HIT THEIR ' + gangOf(1 - MT).hqShort.toUpperCase() : (z.owner === MT ? 'HOLD ' : 'TAKE ') + ZONE_NAMES[i].toUpperCase();
  const m = Math.round(dist) + 'm';
  hudLabel(x, IN.alt || CAM.aimUnit || w < 840 ? m : name + '   /   ' + m, 0, 31, 16, '#fff');
  x.restore();
}

// Rotate both axes for team 1 so the local end always starts at the foot of the map.
const mapX = (x) => 70 + x * sideOf(MT) * 1.08;
const mapZ = (z) => 137.5 + z * sideOf(MT) * 1.08;
function drawMapBase() {
  const c = mkCanvas(280, 550), x = c.getContext('2d');
  x.scale(2, 2);
  x.fillStyle = '#0b1016'; x.fillRect(0, 0, 140, 275);
  x.fillStyle = '#232d36'; x.fillRect(9, 4, 122, 267);
  x.fillStyle = '#1a2128';
  x.fillRect(63, 0, 14, 275); x.fillRect(0, 131, 140, 13);
  for (const k of W.colliders) if (k.h > 1 && !k.ghost) {
    const x0 = mapX(k.minX), z0 = mapZ(k.minZ), dx = mapX(k.maxX) - x0, dz = mapZ(k.maxZ) - z0;
    x.fillStyle = k.h > 3 ? '#445360' : '#34434e'; x.fillRect(x0, z0, dx, dz);
    x.strokeStyle = '#10171e'; x.lineWidth = 0.9; x.strokeRect(x0, z0, dx, dz);
  }
  x.fillStyle = '#d3f2ff0d';
  for (let i = 0; i < 275; i += 20) { x.fillRect(0, i, 140, 0.7); x.fillRect(i, 0, 0.7, 275); }
  x.strokeStyle = '#c5e2f470'; x.setLineDash([3, 4]); x.beginPath(); x.moveTo(70, 16); x.lineTo(70, 260); x.stroke();
  return c;
}

function drawMinimap() {
  const x = HUD.mmx, u = G.player; if (!HUD.mapBase) return;
  x.setTransform(2, 0, 0, 2, 0, 0);
  x.drawImage(HUD.mapBase, 0, 0, 140, 275);
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 14px "Barlow Condensed",sans-serif';
  for (const z of G.zones) {
    const cx = mapX(z.x), cy = mapZ(z.z), r = z.r * 1.08;
    const col = z.owner < 0 ? '#dce2e7' : gangOf(z.owner).css;
    x.fillStyle = col + '30'; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
    x.strokeStyle = col; x.lineWidth = 1.3; x.stroke();
    if (Math.abs(z.prog) < 1 && z.prog !== 0) {
      x.strokeStyle = z.prog > 0 ? gangOf(0).css : gangOf(1).css; x.lineWidth = 2.5;
      x.beginPath(); x.arc(cx, cy, r - 3, -Math.PI / 2, -Math.PI / 2 + TAU * Math.abs(z.prog)); x.stroke();
    }
    x.fillStyle = col; x.fillText('ABC'[z.i], cx - 24, cy);
  }
  for (let t = 0; t < 2; t++) {
    const cy = mapZ(sideOf(t) * 115.5);
    x.fillStyle = gangOf(t).css; x.fillRect(52, cy - 6, 36, 12);
    x.fillStyle = '#111'; x.font = '800 10px "Barlow Condensed",sans-serif'; x.fillText('HQ', 70, cy + 0.5);
  }
  for (const e of G.units) {
    if (!e.alive || e.kind === 'hq' || e === u) continue;
    if (e.kind === 'hero' && e.team !== MT && e.buffs.stealthT > 0) continue;
    const px = mapX(e.x), py = mapZ(e.z); x.fillStyle = gangOf(e.team).css;
    x.strokeStyle = '#090e14'; x.lineWidth = 1.2;
    if (e.kind === 'tower') { x.fillRect(px - 3, py - 3, 6, 6); x.strokeRect(px - 3, py - 3, 6, 6); }
    else {
      x.beginPath(); x.arc(px, py, e.kind === 'hero' ? 4.6 : e.big ? 3 : 2, 0, TAU); x.fill(); x.stroke();
      if (e.kind === 'hero') { x.strokeStyle = '#fff'; x.lineWidth = 0.8; x.stroke(); }
    }
  }
  for (const v of (NET.role === 'guest' ? NET.veh.values() : G.vehicles)) {
    x.fillStyle = '#ff5145'; x.fillRect(mapX(v.x) - 6, mapZ(v.z) - 3, 12, 6);
  }
  for (const h of (NET.role === 'guest' ? NET.haz.values() : G.hazards)) if (h.model?.userData.takeaway) {
    const a = mapX(h.model.position.x), b = mapZ(h.model.position.z);
    x.fillStyle = '#ffc249'; x.fillRect(a - 5, b - 5, 10, 10); x.fillStyle = '#122019';
    x.fillRect(a - 3, b - 1, 6, 2); x.fillRect(a - 1, b - 3, 2, 6);
  }
  if (u.alive) {
    x.save(); x.translate(mapX(u.x), mapZ(u.z)); x.rotate(-CAM.yaw + (MT === 0 ? Math.PI : 0));
    x.fillStyle = '#ffffff30'; x.beginPath(); x.moveTo(0, 0); x.lineTo(-16, -30); x.lineTo(16, -30); x.fill();
    x.fillStyle = '#fff'; x.strokeStyle = '#06070a'; x.lineWidth = 1.6;
    x.beginPath(); x.moveTo(0, -9); x.lineTo(6, 6); x.lineTo(0, 3); x.lineTo(-6, 6); x.closePath(); x.fill(); x.stroke();
    x.restore();
  }
}
