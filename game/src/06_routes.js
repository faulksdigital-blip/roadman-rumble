// One authoritative objective. The ring, bots and guest views use the same world coordinates.
const MODE_NAMES = {ends:'Take the Ends', trolley:'Push the Trolley', crown:'Snatch the Crown',
  king:'King of the Ends', war:'Turf War'};
const STREET_LIMIT = 180, SHOP_Z = 34;
const MID_SECONDS = 8, SHOP_SECONDS = 10, PUSH_SECONDS = 28, CROWN_GOAL = 3;
const INTRO_LINES = {
  ends:'Take the junction, then take their shop.',
  trolley:'Get behind that trolley and put it through their shutters!',
  crown:'Grab the crown and run it to their shop. First to three.',
  king:'Get in the circle. Thirty points wins.'
};

function spawnLine() { return G.king ? 24 : W.spawnZ; }
function streetSpawn(team) {
  const side=sideOf(team), r=G.route;
  // An attacking crew can reinforce from the junction it just won.
  if(r.phase==='shop') return r.attack===team ? -side*9 : side*(SHOP_Z+12);
  if(r.phase==='trolley') return clamp(r.cart+side*21,-46,46);
  if(r.phase==='crown') {
    const carrier=G.heroes.find(h=>h.id===r.carrier);
    if(carrier && carrier.team!==team && carrier.z*side>3) return side*(SHOP_Z+11);
  }
  return side*spawnLine();
}
function moveObjective(x,z,radius) {
  if(G.route && backstreets()){
    G.route.tie=0;G.route.closest=-1;
  }
  Object.assign(G.zones[1],{x,z,r:radius,owner:-1,prog:0,p0:0,p1:0,delta:0});
}
function initRoute() {
  G.sudden=false;G.leadSound=0;G.cartRun=0;G.cartCrew=-1;
  G.route={phase:G.mode==='ends'?'mid':G.mode,attack:-1,progress:[0,0],until:0,
    carrier:-1,cart:0,ready:0,deliveries:[0,0],returnAt:0,pushes:[0,0],saved:[0,0],lastCall:0};
  if(backstreets())initBackstreets(G.route);
  if(G.king) moveObjective(0,0,({ends:10,trolley:8,crown:2.3,king:11})[G.mode]);
}
function countCircle(dt) {
  const z=G.zones[1], prev=z.owner;
  z.p0=z.p1=0;
  for(const h of G.heroes) {
    if(!h.alive || hyp(h.x-z.x,h.z-z.z)>z.r) continue;
    if(h.team===0)z.p0++;else z.p1++;
    h.stats.circle+=dt;
  }
  z.delta=z.p0-z.p1;
  z.owner=z.delta>0?0:z.delta<0?1:-1;
  if(backstreets())settleTie(z,dt,prev);
  z.prog=z.owner<0 ? 0 : sideOf(z.owner);
  if(z.owner>=0 && z.owner!==prev && (!backstreets() || G.time>=(G.leadSound||0))) {
    viewEv('lead',z.owner);
    G.leadSound=G.time+.85;
  }
  return z;
}
function awardCapture(t) {
  const z=G.zones[1];
  for (const h of G.heroes)
    if(h.team===t && h.alive && hyp(h.x-z.x,h.z-z.z)<=z.r) h.stats.caps++;
  fxRing(z.x,z.z,.5,z.r*1.6,gangOf(t).color,.58);
  fxBurst(z.x,.3,z.z,38,gangOf(t).color,9,.66,.17);
}
// Messages are interpreted from the local player's side, including on guests.
function streetCall(kind,team,uid) {
  const ours=team===MT, self=uid===myUid();
  const calls={
    bank:ours?['Halfway saved','Your next push starts at 50%.','revive']:
      ['They’ve reached halfway','Their next push starts at 50%.','bell'],
    attack:ours?['Take their shop',G.route.saved[team]?'Halfway saved. Hold for five more seconds.':'Hold the ring for 10 seconds before time runs out.','push','The junction’s ours! Take their shop!']:
      ['Defend our shop','Keep them out until time runs out.','lost','Get back! They’re after our shop!'],
    defend:ours?['Shop saved','Back to the junction.','revive','Shutters up. Back to the junction!']:
      ['Push stopped','Regroup at the junction.','lost','They held on. Take the junction back.'],
    pickup:self?['You’ve got it','Run into their shop with the crown.','handoff','You’ve got the crown. Run!']:
      ours?['Escort the crown','Clear a path to their shop.','handoff']:['Stop the runner','Knock them out to drop the crown.','lost'],
    score:ours?['Crown delivered','Next crown at the junction.','delivery']:['They scored','Next crown at the junction.','lost'],
    near:ours?['Nearly there','Keep the trolley moving.','push']:['Save the shop','Get more of us in the ring.','lost']
  };
  const line=calls[kind];if(!line) return;
  hudBanner(line[0],line[1],ours?'#ddff35':'#ff5853',kind==='pickup'?1.45:2.25);
  sfx(line[2]); if(line[3])say(line[3],kind==='attack'||kind==='defend');
}
function suddenStreet() {
  const r=G.route;
  G.sudden=true; G.busT=999; G.chaos='';
  r.breakout=false;
  let subtitle;
  if(G.mode==='ends'){
    r.phase='sudden'; r.progress=[0,0]; r.attack=-1; r.until=0;
    moveObjective(0,0,8);
    subtitle='Hold the junction for three seconds to win.';
  }else if(G.mode==='crown') subtitle='Next delivery wins.';
  else subtitle='Push four metres past halfway.';
  for(const h of G.heroes) h.cdQ=0;
  viewEv('banner','Sudden death',subtitle,'#ffd34c',3,'bell','Sudden death! '+subtitle);
}
function updateEnds(dt) {
  const r=G.route;
  const z=countCircle(dt), t=z.owner;
  const shop=r.phase==='shop', goal=G.sudden?3:shop?SHOP_SECONDS:MID_SECONDS;
  const cutoff=G.sudden?Infinity:shop?Math.min(r.until,STREET_LIMIT):STREET_LIMIT;
  if(t!==-1 && (!shop || r.attack===t)) {
    const old=r.progress[t];
    const earned=clamp(cutoff-(G.time-dt),0,dt)*(radioOwner()===t?1.25:1);
    r.progress[t]=Math.min(goal,old+earned);
    if(shop && r.progress[t]>=SHOP_SECONDS/2 && !r.saved[t]){
      r.saved[t]=SHOP_SECONDS/2;
      viewEv('route','bank',t);
    }
    if(Math.floor(old)<Math.floor(r.progress[t]))viewEv('point',t,Math.floor(r.progress[t]));
    if(r.progress[t]>=goal-1e-7){
      awardCapture(t);
      if(shop||G.sudden){viewEv('end',t);return;}
      if(G.time<STREET_LIMIT){
        r.attack=t; r.phase='shop'; r.progress=[0,0]; r.progress[t]=r.saved[t]; r.pushes[t]++;
        r.until=Math.min(G.time+PUSH_SECONDS,STREET_LIMIT);
        moveObjective(0,-sideOf(t)*SHOP_Z,8);
        viewEv('route','attack',t);
      }
    }
  }
  if(G.time>=STREET_LIMIT && !G.sudden){suddenStreet();return;}
  if(shop && G.time>=r.until){
    viewEv('route','defend',1-r.attack);
    r.phase='mid'; r.attack=-1; r.progress=[0,0]; r.until=0;
    moveObjective(0,0,10);
  }
}
function updateTrolley(dt) {
  const r=G.route,z=countCircle(dt), t=z.owner;
  // Winning the whole circle builds momentum. A single rival can slow
  // the trolley down again, so a last-second defence is still possible.
  const clear=t!==-1 && (!z.p0 || !z.p1);
  G.cartRun=clear?(G.cartCrew===t?G.cartRun+dt:dt):0;
  G.cartCrew=t;
  const metres=cartMetres(r.cart), surge=trolleySurge(r,z,metres,dt);
  if(t!==-1) {
    const momentum=1+clamp((G.cartRun-1)/2,0,1)*.58;
    // Follow the road at constant speed, including the two tight corners.
    const pace=Math.min(6.6,(2.45+.27*Math.max(0,Math.abs(z.delta)-1))*momentum*
      (G.sudden?1.8:G.time>=150?1.85:G.time>=90?1.5:G.time>=60?1.17:1)*
      Math.min(2.25,surge*(radioOwner()===t?1.48:1)));
    const old=r.cart, limit=G.sudden?4:cartMetres(SHOP_Z);
    r.cart=cartZ(clamp(metres-sideOf(t)*pace*dt,-limit,limit));
    z.z=r.cart;z.x=streetX(r.cart);
    if(Math.abs(old)<SHOP_Z-8 && Math.abs(r.cart)>=SHOP_Z-8 && G.time>=r.lastCall) {
      r.lastCall=G.time+12;viewEv('route','near',t);
    }
    if(Math.abs(cartMetres(r.cart))>=limit-1e-6){
      awardCapture(t);viewEv('end',t);return;
    }
  }
  if(!G.sudden && G.time>=STREET_LIMIT) {
    if(Math.abs(r.cart)>.005)viewEv('end',r.cart<0?0:1);
    else suddenStreet();
  }
}
function resetLooseCrown(delay) {
  const r=G.route;
  r.carrier=-1; r.ready=G.time+delay; r.returnAt=0;
  moveObjective(0,0,2.3);
}
function updateCrown(dt) {
  const r=G.route, z=G.zones[1], scores=r.deliveries;
  let h=G.heroes.find(u=>u.id===r.carrier);
  if(h && !h.alive){
    // Give nearby players a moment to see the dropped crown before it changes hands.
    r.carrier=-1; r.ready=G.time+.38; r.returnAt=G.time+10;
    const dropX=pointBlocked(h.x,.45,h.z)?clamp(h.x,-3,3):h.x;
    moveObjective(dropX,h.z,2.3);
    fxRing(h.x,h.z,.3,3.3,0xffcc30,.64);
    viewEv('banner','Crown loose','Grab it before they do.','#ffda55',1.15,'bell');
    h=null;
  }
  if(!h && r.returnAt && G.time>=r.returnAt) {
    resetLooseCrown(0);
    viewEv('banner','Crown returned','Head to the junction.','#ffda55',1.5,'bell');
  }
  if(!h && G.time>=r.ready) {
    let best=z.r;
    for (const u of G.heroes){
      if(!u.alive)continue;
      const d=hyp(u.x-z.x,u.z-z.z);
      if(d<=best){h=u;best=d;}
    }
    if(h){
      r.carrier=h.id;r.returnAt=0;
      fxRing(h.x,h.z,.4,3.5,0xffd44a,.42);
      viewEv('route','pickup',h.team,h.id);
    }
  }
  if(h){
    z.x=h.x;z.z=h.z;z.owner=h.team;
    h.stats.circle+=dt;
    if(Math.abs(h.z)>SHOP_Z+14 || Math.abs(h.x)>24){
      resetLooseCrown(1.5);
      viewEv('banner','Out of bounds','Crown back at the junction.','#ffda55',1.4,'bell');
    }else if(hyp(h.x,h.z+sideOf(h.team)*SHOP_Z)<=5) {
      h.stats.caps++; scores[h.team]++;
      fxBurst(h.x,1.25,h.z,55,0xffd74c,11,.8,.17);
      if(scores[h.team]>=CROWN_GOAL || G.sudden){viewEv('end',h.team);return;}
      viewEv('route','score',h.team);
      resetLooseCrown(3);
    }
  }
  if(!G.sudden && G.time>=STREET_LIMIT) {
    if(scores[0]!==scores[1])viewEv('end',scores[0]>scores[1]?0:1);
    else suddenStreet();
  }
}
function lateStreet() { return G.king && G.time>=(G.mode==='king'?75:150); }
function updateStreet(dt) {
  for (const h of G.heroes) if (!h.alive && (h.respawnT-=dt)<=0) respawnHero(h);
  if(G.mode==='king'){updateKing(dt);return;}
  if(backstreets())collectSideGoals(dt);
  if(G.mode==='ends')updateEnds(dt);
  else if(G.mode==='crown')updateCrown(dt);
  else updateTrolley(dt);
  if(!G.over && !G.sudden){
    if(G.time>=150 && G.time-dt<150){
      viewEv('banner','Last orders','Faster respawns. Bigger knockbacks.','#ffcc41',2.7,'push','Thirty seconds left!');
    }
    streetEvents();
  }
}
