// Both street modes share this centreline. The compact network format still
// uses signed world Z, while movement and HUD distances are in road metres.
function backstreets(){return G.mode==='ends'||G.mode==='trolley';}
function streetX(z){
  const d=Math.abs(z), k=Math.sign(z)*4.85;
  const ease=t=>t*t*(3-2*t);
  if(d<5)return -k*ease(d/5);
  if(d<11.55)return -k;
  if(d<18.75)return k*(2*ease((d-11.55)/7.2)-1);
  if(d<24)return k;
  return d<32?k*(1-ease((d-24)/8)):0;
}
function streetSlope(z){return (streetX(z+.012)-streetX(z-.012))/.024;}
const TRACK_SCALE=40, trackLength=[];
function cartMetres(z){
  if(!trackLength.length) {
    trackLength.push(0);
    for(let i=1;i<=SHOP_Z*TRACK_SCALE;i++) {
      const x=streetX(i/TRACK_SCALE), dx=x-streetX((i-1)/TRACK_SCALE);
      trackLength.push(trackLength[i-1]+hyp(dx,1/TRACK_SCALE));
    }
  }
  const p=Math.min(Math.abs(z),SHOP_Z)*TRACK_SCALE, i=Math.floor(p);
  return Math.sign(z)*lerp(trackLength[i],trackLength[i+1]??trackLength[i],p-i);
}
function cartZ(m) {
  const end=cartMetres(SHOP_Z), d=Math.abs(m);
  if(d>=end)return Math.sign(m)*SHOP_Z;
  let lo=0,hi=trackLength.length-1;
  while(hi-lo>1){
    const mid=(lo+hi)>>1;
    if(trackLength[mid]<d)lo=mid;else hi=mid;
  }
  return Math.sign(m)*(lo+(d-trackLength[lo])/(trackLength[hi]-trackLength[lo]))/TRACK_SCALE;
}
function streetHeading(u) {
  if(!backstreets())return u.team===0?Math.PI:0;
  const s=sideOf(u.team), forward=u.z-6*s;
  // Face into the first bend rather than into a shop wall at spawn.
  return Math.atan2(streetX(forward)-u.x,-6*s);
}

const RADIO_PADS=[{x:-17,z:5.65},{x:17,z:-5.65}];
const FIZZ_PADS=[-1,1].flatMap(s=>[{x:-12.08,y:0,z:26.82*s},{x:13.7,y:2.45,z:26*s}]);
const RADIO_RADIUS=1.8, RADIO_DURATION=8, TIE_TIME=3;
function initBackstreets(r){
  r.radio={site:Math.random()<.5?0:1,ready:7,team:-1,until:0,taking:-1,progress:0};
  r.fizz=FIZZ_PADS.map(()=>0);
  r.tie=0;r.closest=-1;r.breakout=false;r.jam=0;r.front=[0,0];
}
function radioOwner(){
  const a=G.route.radio;
  return a && G.time<a.until ? a.team : -1;
}
function collectSideGoals(dt){
  const r=G.route,a=r.radio;
  if(a.team!==-1 && G.time>=a.until)a.team=-1;
  if(G.time>=a.ready){
    const p=RADIO_PADS[a.site];
    let mask=0;
    for(const h of G.heroes){
      if(h.alive && h.y<1.55 && hyp(h.x-p.x,h.z-p.z)<=RADIO_RADIUS)mask|=1<<h.team;
    }
    if(mask===1||mask===2){
      const t=mask-1;
      if(a.taking!==t){a.taking=t;a.progress=0;}
      a.progress=Math.min(1,a.progress+dt);
      if(a.progress>=1-1e-6){
        a.team=t;a.until=G.time+RADIO_DURATION;
        a.ready=G.time+23;a.site=1-a.site;a.progress=0;a.taking=-1;
        viewEv('radio',t,p.x,p.z);
      }
    }else if(mask===0){
      a.progress=Math.max(0,a.progress-dt*2);
      if(!a.progress)a.taking=-1;
    }
  }
  for(let i=0;i<FIZZ_PADS.length;i++){
    if(G.time<r.fizz[i])continue;
    const p=FIZZ_PADS[i];
    let player=null,nearest=1.23;
    for(const h of G.heroes) {
      if(!h.alive || Math.abs(h.y-p.y)>1.25 || (h.hp>=h.maxHp && h.cdQ<=0))continue;
      const d=hyp(h.x-p.x,h.z-p.z);
      if(d<nearest){player=h;nearest=d;}
    }
    if(!player)continue;
    heal(player,player.maxHp*.35);player.cdQ=0;
    r.fizz[i]=G.time+19;
    viewEv('fizz',player.id,i);
  }
}
function sideGoalEffect(kind,id,x,z){
  const radio=kind==='radio', p=radio?{x,y:0,z}:FIZZ_PADS[x];
  const colour=radio?0xffcc32:0x4ffbff;
  fxBurst(p.x,p.y+1,p.z,19,colour,5,.63,.16);
  fxRing(p.x,p.z,.3,2.4,colour,.4);
  if(radio){
    sfx('capture',.58);
    hudHint(id===MT?'Radio on air   /   We win ties for 8s':'Rivals on air   /   Outnumber them for 8s',2.1);
  }else if(id===myUid()){
    sfx('heal');hudHint('Fizz   /   Health up + special ready',1.6);
  }else sfxAt('heal',p.x,p.z,.27);
}

// Headcount always beats a radio or a closer opponent. For a genuine
// tie the inner spot opens after a short hold. A small hysteresis band
// stops a moving trolley swapping sides several times a second.
function settleTie(zone,dt,previous) {
  const r=G.route;
  if(!zone.p0 || zone.delta!==0) {
    r.tie=0;r.closest=-1;return;
  }
  r.tie=Math.min(TIE_TIME,r.tie+dt);
  const bonus=radioOwner();
  if(bonus>=0){zone.owner=bonus;return;}
  if(r.tie<TIE_TIME-1e-6)return;
  let a=Infinity,b=Infinity,pa=-1,pb=-1;
  for(const h of G.heroes){
    if(!h.alive)continue;
    const d=hyp(h.x-zone.x,h.z-zone.z);
    if(d>zone.r)continue;
    if(h.team===0 && d<a){a=d;pa=h.id;}
    if(h.team===1 && d<b){b=d;pb=h.id;}
  }
  if(Math.abs(a-b)<.13 && previous>=0)zone.owner=previous;
  else zone.owner=a===b?-1:a<b?0:1;
  r.closest=zone.owner===0?pa:zone.owner===1?pb:-1;
}
function trolleySurge(r,z,m,dt){
  // Reclaiming the same corner repeatedly should speed up play even
  // when the crews are shoving the trolley several metres each way.
  // Only genuinely new ground resets the clock for the next breakaway.
  const team=m<0?0:1, d=Math.abs(m);
  if(d>=r.front[team]+3.5){
    r.front[team]=d;r.jam=0;r.breakout=false;
  }
  if(z.p0||z.p1)r.jam=Math.min(8,r.jam+dt);
  if(r.jam>=8 && !G.sudden)r.breakout=true;
  return r.breakout?1.8:1;
}
