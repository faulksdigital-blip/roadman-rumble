// Take the Ends and Push the Trolley. Rasterise the street once per round, after fitting the
// shop gates. The largest fighter has a .55 m radius. Leave a little room
// beyond that so steering never depends on pushing through a corner.
let streetGrid;
function resetEndsNavigation() { streetGrid=null; }
function endsGrid() {
  if(streetGrid) return streetGrid;
  const width=233, rows=273, count=width*rows, centre=count>>1;
  const xOf=id=>((id%width)-(width>>1))*.5;
  const zOf=id=>(Math.floor(id/width)-(rows>>1))*.5;
  const cell=(x,z)=>centre+Math.round(x*2)+width*Math.round(z*2);
  const solid=new Uint8Array(count), prev=new Int32Array(count), queue=new Int32Array(count);
  const steps=[1,-1,width,-width,1+width,1-width,width-1,-width-1];
  for(let id=0;id<count;id++) {
    if(Math.abs(xOf(id))>56 || Math.abs(zOf(id))>67) solid[id]=1;
  }
  for(const c of W.colliders) {
    if(c.ghost || c.h<=.45) continue;
    const x0=Math.max(-112,Math.ceil((c.minX-.63)*2)), x1=Math.min(112,Math.floor((c.maxX+.63)*2));
    const z0=Math.max(-134,Math.ceil((c.minZ-.63)*2)), z1=Math.min(134,Math.floor((c.maxZ+.63)*2));
    if(x0>x1)continue;
    for(let i=z0;i<=z1;i++)solid.fill(1,centre+i*width+x0,centre+i*width+x1+1);
  }
  // A launch or blink can land on a parked car. Join the nearest walkable
  // cell before starting the regular path. No warping or snapping the actor.
  function nearest(x,z) {
    const id=cell(clamp(x,-56,56),clamp(z,-67,67));
    if(!solid[id])return id;
    let best=-1,d=Infinity;
    for(let r=1;r<=24 && best<0;r++) for(let a=-r;a<=r;a++) {
      for(const v of [id+a+width*r,id+a-width*r,id+r+width*a,id-r+width*a]){
        if(solid[v]!==0 || Math.abs(xOf(v)-xOf(id))>r*.5) continue;
        const e=(xOf(v)-x)**2+(zOf(v)-z)**2;
        if(e<d){d=e; best=v;}
      }
    }
    return best;
  }
  // Shared scratch buffers. Search only when a bot changes destination or
  // gets knocked off course. Don't squeeze diagonally past van corners.
  function route(u,to) {
    const start=nearest(u.x,u.z);
    if(start<0 || to<0)return [];
    prev.fill(-1);
    queue[0]=prev[start]=start;
    let n=1;
    for(let i=0;i<n && prev[to]===-1;i++){
      const here=queue[i];
      for(let j=0;j<8;j++){
        const v=here+steps[j];
        if(solid[v] || prev[v]!==-1)continue;
        if(j>=4) {
          const dz=steps[j]>0 ? width : -width;
          if(solid[here+dz] || solid[v-dz])continue;
        }
        queue[n++]=v; prev[v]=here;
      }
    }
    if(prev[to]===-1)return [];
    const path=[];
    for(let id=to;id!==start;id=prev[id])path.push(id);
    path.push(start);
    return path;
  }
  // A short look-ahead cuts straight roads and takes a smooth line around
  // angled cover. Test the whole fighter width in the nearby collision bins.
  function clear(u,to) {
    const dx=xOf(to)-u.x, dz=zOf(to)-u.z, n=Math.ceil(hyp(dx,dz)*3.5);
    const radius=u.r+.025;
    for(let i=1;i<=n;i++){
      const x=u.x+dx*i/n,z=u.z+dz*i/n;
      for(const box of colsNear(x,z)) {
        if(box.h<=u.y+.45 || box.ghost)continue;
        const a=x-clamp(x,box.minX,box.maxX), b=z-clamp(z,box.minZ,box.maxZ);
        if(a*a+b*b<radius*radius)return false;
      }
    }
    return true;
  }
  streetGrid={xOf,zOf,cell,nearest,solid,route,clear,crews:[{},{}]};
  return streetGrid;
}

// The player can always call a flank by taking the amber lane themselves.
// Only one teammate uses it, and only if there is time left for a wide push.
function endsPlan(u){
  const home=sideOf(u.team), siege=G.route.phase==='shop';
  const crew=G.heroes.filter(h=>h.team===u.team).sort((a,b)=>a.x-b.x || a.id-b.id);
  const flank=crew.find(h=>!h.human);
  const lane=crew.indexOf(u);
  const taking=siege && G.route.attack===u.team;
  const freeMarket=taking && !crew.some(h=>h.human && h.alive && h.x<-6);
  const via=[];
  if(freeMarket && u===flank && G.route.until-G.time>14 && u.z*home>-17 && u.stats.deaths===u.ai.pushDeaths){
    // Cut through the moving gaps between stalls. Coming back from a KO
    // goes straight to the shop instead of retracing the entire detour.
    for(const [x,d] of [[-12,20],[-12,26.75],[-14.5,26.75],[-14.5,32.5],[-7,32.5]])
      via.push([x,-home*d]);
  }
  const wing=via.length || lane===0 ? -1 : lane===crew.length-1 ? 1 : 0;
  return {phase:G.route.phase,until:G.route.until,life:u.stats.deaths,via,wing,path:[],planAt:0,
    x:u.x,z:u.z,check:G.time+.65,stuck:0};
}

// One decision per crew, separate from the individual path searches.
// A teammate already making for a pickup gets first refusal. Don't draw
// defenders off the point during a final hold or in sudden death.
function streetRoles(team,ring,grid){
  const r=G.route, now=G.time, roles=grid.crews[team], radio=r.radio;
  if(roles.next>now && roles.phase===r.phase)return roles;
  roles.phase=r.phase;roles.next=now+.22;
  const crew=G.heroes.filter(h=>h.team===team && h.alive);
  const distance=(h,p)=>hyp(h.x-p.x,h.z-p.z);
  const claimed=p=>crew.some(h=>{
    if(!h.human)return false;
    const d=distance(h,p);
    return d<6 || (d<15 && (p.x-h.x)*h.vx+(p.z-h.z)*h.vz>3*d);
  });
  const cover=crew.filter(h=>distance(h,ring)<=ring.r);
  const late=G.sudden || G.time>STREET_LIMIT-6 || Math.abs(ring.z)>SHOP_Z-6 ||
    (r.phase==='mid' && r.progress[1-team]>MID_SECONDS-3.8);
  const pad=RADIO_PADS[radio.site];
  const canRun=!late && radio.ready<=now && Math.abs(ring.z)<19 &&
    !claimed(pad) && !crew.some(h=>h.human && distance(h,ring)>ring.r+3 && distance(h,pad)<11);
  const busy=roles.runner && crew.includes(roles.runner) && roles.end>now &&
    roles.runner.stats.deaths===roles.life && !G.sudden;
  const keep=busy && (roles.pad===pad ? canRun :
    roles.fizz>=0 && now>=r.fizz[roles.fizz] && !claimed(roles.pad));
  if(!keep){
    if(roles.runner)roles.retry=now+1.5;
    roles.runner=null;roles.pad=null;roles.fizz=-1;
    if(!late && !(roles.retry>now) && cover.length){
      let best=Infinity;
      // Make a new signal available to humans first. A bot can slip out
      // only if another crew member can still hold the circle.
      const wait=G.diff.id==='soft'?2.6:1.25;
      for(const h of crew){
        if(h.human || h.dash || h.stunT>0 || (cover.length===1 && cover[0]===h))continue;
        if(canRun && now>=radio.ready+wait && h.hp>h.maxHp*.3){
          const cost=distance(h,pad)+(cover.includes(h)?1.5:0);
          if(cost<22 && cost<best){
            best=cost;roles.runner=h;roles.pad=pad;roles.fizz=-1;
          }
        }
        // A drink is worth a short diversion on the market flank. Leave
        // the rooftop cans for players who actually made the two jumps.
        if(h.hp>h.maxHp*.65 && h.cdQ<5)continue;
        for(let i=0;i<FIZZ_PADS.length;i++){
          const can=FIZZ_PADS[i];
          if(can.y>.45 || now<r.fizz[i] || distance(h,can)>8 || claimed(can))continue;
          const cost=distance(h,can)+distance(can,ring)-distance(h,ring);
          if(cost<8 && cost<best){
            best=cost;roles.runner=h;roles.pad=can;roles.fizz=i;
          }
        }
      }
      if(roles.runner){
        roles.life=roles.runner.stats.deaths;
        roles.end=now+(roles.fizz>=0?2.5:5.5);
      }
    }
  }
  // During a sustained tie, send the nearest free fighter to the centre
  // and keep the others spaced out. No knowledge of hidden opponents.
  roles.inside=null;
  if(r.tie>(G.diff.id==='soft'?2.55:1.65) && now>=radio.until){
    let best=Infinity;
    for(const h of crew){
      if(h===roles.runner || h.human || h.stunT>0)continue;
      const d=distance(h,ring);
      if(d<best){roles.inside=h;best=d;}
    }
  }
  return roles;
}

// Choose positions *inside* the objective, splitting the three approaches.
// Moving or reloading bots favour edges sheltered from the visible rival.
// A bot ready to throw will peek out for an angle rather than shoot a wall.
function endsPosition(u,ring,plan,grid){
  const home=sideOf(u.team),rival=u.ai.rival;
  const lane=plan.wing, reloading=u.reloadT>0 || u.hp<u.maxHp*.24;
  let id=-1,best=Infinity;
  const trolley=G.mode==='trolley', homeZ=ring.z;
  // Look through the next turn. Trying to follow only the trolley's last
  // position leaves slower crew members on the wrong side of the shops.
  const lead=trolley && ring.owner===u.team ? -home*1.85 : 0;
  const centreX=lead?streetX(homeZ+lead):ring.x;
  const aimX=centreX+lane*(ring.r*.49)+rnd(-1.05,1.05);
  // When a screen hides both sides of a tied ring, let the inside runner
  // circle around it. This decision uses the public tally, never hidden
  // enemy positions.
  const contest=ring.p0 && ring.p1 && ring.owner!==u.team;
  const push=contest && !rival && !reloading && !lane;
  const aimZ=homeZ+lead+home*(push ? -ring.r*.48 : rnd(-1,ring.r*.45));
  const offsets=[0,-1,1,-2,2,-3,3];
  for(const sx of offsets)for(const sz of offsets){
    const v=grid.cell(aimX+sx*1.45,aimZ+sz*1.45);
    if(grid.solid[v])continue;
    const x=grid.xOf(v), z=grid.zOf(v);
    if(hyp(x-ring.x,z-ring.z)>ring.r-1)continue;
    let cost=hyp(x-aimX,z-aimZ)+hyp(u.x-x,u.z-z)*.26;
    if(cost>=best)continue;
    for(const h of G.heroes)if(h!==u && h.alive && h.team===u.team && (x-h.x)**2+(z-h.z)**2<5)cost+=4;
    if(cost<best && rival?.alive) {
      const visible=losClear(x,1.3,z,rival.x,rival.y+1,rival.z);
      if(visible===reloading)cost+=reloading?6:3;
    }
    if(cost<best){best=cost;id=v;}
  }
  return id<0?grid.nearest(ring.x,ring.z):id;
}
function navigateEnds(u,ring,speed,dt,dist,rookie){
  const ai=u.ai, grid=endsGrid();
  let p=ai.road;
  const phaseChange=!p || p.phase!==G.route.phase || p.until!==G.route.until;
  if(phaseChange)ai.pushDeaths=u.stats.deaths;
  if(phaseChange || p.life!==u.stats.deaths)p=ai.road=endsPlan(u);

  const roles=streetRoles(u.team,ring,grid);
  const pad=roles.runner===u?roles.pad:null, inside=roles.inside===u;
  if(pad!==p.pad || inside!==p.inside){
    p.pad=pad;p.inside=inside;p.planAt=0;
    if(inside)p.via.length=0;
  }
  if(pad && hyp(u.x-pad.x,u.z-pad.z)<.7){
    p.planAt=0;u.vx=u.vz=0;return;
  }
  const moving=G.mode==='trolley' && !pad;
  if(moving && hyp(ring.x-p.goalX,ring.z-p.goalZ)>(inside ? .6 : 2.5))p.planAt=0;

  // A close contest takes priority over a detour. Don't leave the circle
  // merely because a special sent us through the shortcut faster than usual.
  if(p.via.length && (G.route.until-G.time<8 || dist<ring.r)) {
    p.via.length=0; p.planAt=0;
  }
  while(p.via.length && hyp(p.via[0][0]-u.x,p.via[0][1]-u.z)<1){
    p.via.shift();p.planAt=0;
  }
  if(G.time>=p.check){
    if(hyp(u.x-p.x,u.z-p.z)<.62 && (pad || dist>ring.r-.45)){
      p.planAt=0;
      if(++p.stuck>=2){
        p.via.length=0;
        if(u.onGround){u.vy=8.4; u.onGround=false;}
      }
    }else p.stuck=0;
    p.x=u.x;p.z=u.z;p.check=G.time+.65;
  }
  // A heavy shove can drop us on the far side of a wall.
  if(p.path.length && u.kbx*u.kbx+u.kbz*u.kbz>16 && G.time>=(p.recheck||0)){
    const next=p.path[p.path.length-1];
    if(!grid.clear(u,next))p.planAt=0;
    p.recheck=G.time+.25;
  }
  if(G.time>=p.planAt){
    const goal=pad ? grid.nearest(pad.x,pad.z) : inside ? grid.nearest(ring.x,ring.z) :
      p.via.length ? grid.nearest(...p.via[0]) : endsPosition(u,ring,p,grid);
    p.goalX=ring.x;p.goalZ=ring.z;
    p.path=grid.route(u,goal);
    p.planAt=G.time+(p.via.length || pad ? 1.7 : moving ? rnd(.72,1.15) : rnd(1.45,2.4));
  }
  const path=p.path;
  if(!path.length){
    if(dist<=ring.r-.5){u.vx=u.vz=0;return;}
    // A knockback may have moved a fighter after their previous arrival.
    p.planAt=0;steer(u,ring.x,ring.z,speed,dt);return;
  }
  for(let i=Math.max(0,path.length-12);i<path.length-1;i++){
    if(grid.clear(u,path[i])){path.length=i+1;break;}
  }
  const v=path[path.length-1], dx=grid.xOf(v)-u.x,dz=grid.zOf(v)-u.z, length=hyp(dx,dz);
  if(length<.24)path.pop();
  const opening=G.time<4, outside=dist>ring.r+.8;
  u.sprinting=!opening && !ai.rival && (pad ? hyp(u.x-pad.x,u.z-pad.z)>2.5 : dist>ring.r+4);
  const pace=u.sprinting ? 1.35 : rookie && opening ? .71 : outside || inside || pad ? 1 : G.diff.id==='soft' ? .57 : .8;
  const k=length>.01?Math.min(speed*pace/length,1/dt):0;
  u.vx=dx*k;u.vz=dz*k;
}
