// King of the Ends. Only the host scores, drops food and rolls street events.
const KING_LIMIT=90, KING_GOAL=30;
const STREET_EVENTS = {
  bus: ['N69 incoming','Get clear of the amber lane!','bus'],
  food: ['Free chicken','Grab a bag to get your health back.','heal'],
  dark: ['Council cuts','Lights out. Follow the marker.','shutter'],
  reset: ['Absolute scenes','Everyone gets their special back.','ult'],
  ice: ['Slippery when wet','Mind the ice. Leave room to brake.','screech'],
  double: ['Last orders','Double points for the last 15 seconds.','bell']
};
function planKing() {
  if(G.mode!=='king'){
    // Let flanks earn the reset and heal in the two street modes.
    if(backstreets()){
      G.events=[{at:30,kind:'bus'},{at:62,kind:'dark'},{at:92,kind:'bus'},
        {at:121,kind:'ice'},{at:155,kind:'bus'}];
      G.nextEvent=0;G.busT=999;return;
    }
    const bag=[];
    G.events=[30,60,90,107,124,141,157,171].map((at,i)=>{
      if(!bag.length) bag.push('bus','food','ice','reset','dark');
      const index=i===0 && G.intro ? 0 : Math.floor(rnd(bag.length));
      return {at,kind:bag.splice(index,1)[0]};
    });
    G.nextEvent=0;G.busT=999;return;
  }
  const choices=['food','bus','dark','reset','ice'];
  // Put the bus in the opening round so the new player sees the lane warning.
  const draws=[];
  for (let i=0;i<3;i++) {
    const idx=G.intro && i===0 ? choices.indexOf('bus') : Math.floor(Math.random()*choices.length);
    draws.push({at:20*(i+1),kind:choices.splice(idx,1)[0]});
  }
  G.nextEvent=0; G.events=[...draws,{at:75,kind:'double'}];
  G.busT=999; G.sudden=false;
}
function kingMeal(x,z,delay) {
  const color=0xffcc52;
  addHazard({ mtype:'lunch', model:takeawayDrop(), x,z,r:1.58,life:8,every:.07,team:-1,color,alpha:.31,
    pulse(h){
      if(h.t<.78+delay) return;
      const winner=G.heroes.find(u=>u.alive && u.hp<u.maxHp && hyp(u.x-x,u.z-z)<h.r);
      if (!winner) return;
      h.life=0; winner.stats.meals++; const health=winner.hp;
      heal(winner, winner.maxHp*.48);
      fxBurst(x,.8,z,15,0xb2fc4b,4,.5,.13);
      sfxAt('heal',x,z);
      floatText(x,2,z,'+'+ Math.ceil(winner.hp-health),'#dfff6c',20,.78);
    }
  }).delay=delay;
}
function kingRain() {
  const angle=rnd(TAU);
  for(let i=0;i<6;i++) {
    const a=angle+TAU*i/6,r=i%2?6.2:10.8;
    const z=G.zones[1];
    const x=clamp(z.x+Math.sin(a)*r,-7,7), f=z.z+Math.cos(a)*r;
    kingMeal(pointBlocked(x,.5,f)?(backstreets()?streetX(f):0):x,f,i*.075);
  }
}
function kingEvent(kind) {
  G.chaos=kind; G.chaosEnd=G.time+(kind==='double'?15:kind==='food'?8:6);
  const [title,desc,sound]=STREET_EVENTS[kind];
  viewEv('banner',title,desc,'#ffdc4f',2.2,sound,title+'. '+desc);
  if(kind==='bus'){
    G.busDir=-G.busDir;
    const d=G.busDir;
    addVehicle({x:-d*79,z:d*1.2,dx:d,dz:0,speed:27,maxDist:158,len:5.2,hitR:1.45,
      dmg:125,knockF:29,team:-1,src:BUS_SRC,vtype:'bus',model:busModel(),
      frame(v){if(!v.honked && Math.abs(v.x)<27){v.honked=true;sfxAt('bus',v.x,v.z);}}});
  } else if(kind==='food') kingRain();
  else if(kind==='reset') for(const h of G.heroes) {
    h.cdQ=0; if(h.alive) fxRing(h.x,h.z,.2,1.7,gangOf(h.team).color,.48);
  }
}
function updateKing(dt) {
  const z=countCircle(dt);
  if(z.owner>=0){
    const t=z.owner;
    const prevPoints=G.held[t];
    // Keep partial seconds on a change of possession. Display whole points.
    const step=Math.min(dt, Math.max(0,KING_LIMIT-(G.time-dt)));
    const extra=clamp(Math.min(G.time,KING_LIMIT)-75,0,step);
    G.held[t]=Math.min(KING_GOAL,prevPoints+step+extra);
    if (Math.floor(prevPoints)<Math.floor(G.held[t])) viewEv('point',t,Math.floor(G.held[t]));
    if(G.held[t]>=KING_GOAL){viewEv('end',t);return;}
  }
  if(G.time>=KING_LIMIT){
    const a=Math.floor(G.held[0]), b=Math.floor(G.held[1]);
    if(a!==b){viewEv('end',a>b?0:1);return;}
    if(!G.sudden){
      G.sudden=true;
      viewEv('banner','Next point wins','Outnumber them in the circle.','#ffdc4f',2,'bell');
    }
    if(z.owner!==-1){
      G.held[z.owner]=a+1;viewEv('end',z.owner);
    }
    return;
  }
  streetEvents();
}
function streetEvents() {
  if (G.time>=G.chaosEnd) G.chaos='';
  const event=G.events[G.nextEvent];
  if(!event) return;
  const until=event.at-G.time;
  // The N69 crosses the junction. Don't warn about a distant bus during a siege.
  if(!event.warned && until<=3.25 && event.kind==='bus' && Math.abs(G.zones[1].z)>14) {
    if(backstreets()){G.nextEvent++;G.busT=999;return;}
    event.kind='food';
  }
  if(until<=0){
    G.nextEvent++; G.busT=999; kingEvent(event.kind);
  } else if(until<=3.25) {
    if (event.kind==='bus') G.busT=until;
    if(!event.warned){
      event.warned=true;
      const [label,desc]=STREET_EVENTS[event.kind];
      const hint=event.at===60 && G.mode!=='king' && event.kind!=='bus'?'Specials recharge faster from here.':desc;
      viewEv('banner',label+' in 3',hint,'#ffd250',2.6,'bell');
    }
  }
}
function kingReady(dt,guest) {
  if(!guest) G.countdown=Math.max(0,G.countdown-dt);
  const n=Math.ceil(G.countdown);
  if(n!==G.beat){
    G.beat=n; sfx(n?'click':'capture');
    if(!n) sfx('push',.4);
  }
  for(const h of G.heroes){
    h.mesh.position.set(h.x,h.y,h.z);h.mesh.rotation.y=h.yaw;
    animHumanoid(h,dt);
  }
  updateCamera(dt);
  const c=G.camera, p=G.player;
  if(APP.set.shake && G.countdown>0) {
    const k=G.countdown/3, fade=k*k*(3-2*k);
    c.position.lerp(new THREE.Vector3(p.x-4*sideOf(MT),8,p.z+sideOf(MT)*7.6),fade);
    const q=c.quaternion.clone();
    c.lookAt(0,1,0);
    c.quaternion.slerp(q,1-fade);
    c.updateMatrixWorld();
    CAM.pos.copy(c.position);
  }
  W.sun.position.set(p.x-48,60,p.z+30);W.sun.target.position.set(p.x,0,p.z);
  updateRain(dt,CAM.pos.x,CAM.pos.z);fxUpdate(dt);hudUpdate(dt);drawOverlay(dt);
  if(netLive()) netHostTick(dt);
}
function kingVisuals(dt) {
  arenaTick(dt);
  impactTick(dt);
  for (const h of NET.role==='guest'? NET.haz.values():G.hazards) {
    if(h.mtype!=='lunch'||!h.model)continue;
    const k=clamp((h.t-h.delay)/.78,0,1);
    h.model.position.y=.36+Math.max(0,1-k*k)*10+.13*Math.sin(h.t*5);
    h.model.rotation.y=h.t*1.9;
  }
}
function roundMVP() {
  const weight=h=>h.stats.kills*3+Math.round(h.stats.dmg)/300+(G.king?Math.round((h.stats.circle||0)*10)/10+h.stats.caps*(G.mode==='crown'?16:5):h.stats.caps*6+h.stats.youts*.25);
  return G.heroes.reduce((a,h)=>weight(h)>weight(a)?h:a);
}
