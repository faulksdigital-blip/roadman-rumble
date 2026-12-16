// Small objective rings and floating models are reused across rematches.
// Only the host changes state. The map, markers and guests read G.route.
function yardRing(radius,ink,inside=.87){
  const m=new THREE.Mesh(new THREE.RingGeometry(radius*inside,radius,64),
    new THREE.MeshBasicMaterial({color:ink,transparent:true,depthWrite:false}));
  m.rotation.x=-Math.PI/2;m.renderOrder=2;return m;
}
function streetPickupsTick(arena,clock) {
  const b=W.blocks,r=G.route,a=r.radio;
  const gold=0xffcf36,cyan=0x45f3ff;
  if(!b.pickups){
    const root=b.pickups=new THREE.Group();
    W.scenery.add(root);
    b.stations=[...RADIO_PADS,...FIZZ_PADS].map((p,i)=>{
      const radio=i<RADIO_PADS.length,ink=radio?gold:cyan,radius=radio?RADIO_RADIUS:.96;
      const model=makeStreetPickup(radio?'radio':'fizz');
      const edge=yardRing(radius,ink,.93), pad=yardRing(radius-.08,ink,0);
      edge.position.y=.089;pad.position.y=.079;
      const node=grp(model,edge,pad);
      node.position.set(p.x,p.y||0,p.z);
      root.add(node);return {node,model,edge,pad};
    });
    b.sweetSpot=grp(yardRing(1.62,gold,.93),yardRing(1.26,gold,.974));
    root.add(b.sweetSpot);
  }
  b.pickups.visible=!G.over;
  if(G.over)return;
  for(let i=0;i<b.stations.length;i++){
    const {node,model,edge,pad}=b.stations[i],radio=i<RADIO_PADS.length;
    node.visible=radio?i===a.site&&G.time>=a.ready:G.time>=r.fizz[i-RADIO_PADS.length];
    if(!node.visible)continue;
    const beat=Math.sin(clock*3.9+i);
    model.position.y=.11*beat;
    model.rotation.y=clock*(radio?1.44:1.85)+i;
    edge.material.opacity=.82+.18*beat;
    pad.material.opacity=(radio?.19:.13)+.055*beat;
    if(radio){
      const ink=a.taking<0?gold:gangOf(a.taking).color;
      pad.material.color.setHex(ink);edge.material.color.setHex(ink);
      if(a.progress>0)pad.material.opacity+=.25*a.progress;
    }
  }
  const spot=b.sweetSpot;
  spot.visible=r.tie>.15 && radioOwner()<0;
  if(spot.visible){
    const z=G.zones[1],k=Math.max(0,1-r.tie/TIE_TIME);
    spot.position.set(arena.root.position.x,.112,arena.root.position.z);
    spot.scale.setScalar(1+k*1.5+.045*Math.sin(clock*7));
    for(const child of spot.children)child.material.color.setHex(z.owner<0?gold:gangOf(z.owner).color);
  }
}

function drawSideGoals(ctx,u,w,h,sc) {
  const r=G.route,a=r.radio,owner=radioOwner();
  if(!u.alive || G.time<.75 || G.over)return;
  ctx.save();
  const gold='#ffd354',cyan='#6bfaff',dark='#09121b';
  // Small printed captions share the same treatment as the street signs.
  function plate(x,y,text,ink,sub='',progress=-1){
    ctx.save();
    ctx.translate(x,y);ctx.scale(sc,sc);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 17px "Barlow Condensed",sans-serif';
    const b=Math.max(ctx.measureText(text).width+20,sub?sub.length*6.4+12:0);
    ctx.fillStyle=dark;ctx.fillRect(-b*.5-2,-15,b+4,sub?50:30);
    ctx.fillStyle=ink;ctx.fillRect(-b*.5,-13,b,26);
    ctx.fillStyle=dark;ctx.fillText(text,0,0);
    if(sub){
      ctx.fillStyle='#fff';ctx.font='bold 15px "Barlow Condensed",sans-serif';
      ctx.fillText(sub,0,23);
    }
    if(progress>=0) {
      const y=sub?35:15;
      ctx.fillStyle='#0d1721';ctx.fillRect(-b*.5-2,y,b+4,6);
      ctx.fillStyle=ink;ctx.fillRect(-b*.5,y,b*clamp(progress,0,1),4);
    }
    ctx.restore();
  }
  const left=owner<0?0:Math.ceil(a.until-G.time);
  if(owner>=0 || r.breakout) {
    const tint=owner<0?gold:gangOf(owner).css;
    const text=owner<0?'BREAKAWAY':(owner===MT?'OUR':'THEIR')+' RADIO   '+left+'s';
    plate(108*sc,55*sc,text,tint,owner<0?'Faster pushes':'Wins ties',owner<0?-1:(a.until-G.time)/RADIO_DURATION);
  }
  if(G.time>=a.ready) {
    const p=RADIO_PADS[a.site],dx=p.x-u.x,dz=p.z-u.z,d=hyp(dx,dz);
    if(d<=26) {
      const near=d<=RADIO_RADIUS && u.y<1.55;
      const v=HUD.v.set(p.x,2.85,p.z).project(G.camera);
      const on=v.z>0 && v.z<1 && Math.abs(v.x)<.85;
      const angle=Math.sin(CAM.yaw)*dz-Math.cos(CAM.yaw)*dx;
      const sign=angle<0?-1:1;
      const taking=a.progress>0,busy=taking && a.taking!==MT;
      const ink=busy?gangOf(a.taking).css:gold;
      const title=near?(busy?'CONTESTED':'GOING ON AIR'): (on?'':sign<0?'‹  ':'')+'RADIO  '+Math.ceil(d)+'m'+(!on&&sign>0?'  ›':'');
      const sub=near?(busy?'Clear the pad':'Hold for one second'):d<12 || r.tie>.1 || r.breakout?'Win ties for 8s':'';
      let x=near?w/2:on?(1+v.x)*w/2:sign<0?92*sc:w-92*sc;
      const y=near?h*.69:on?clamp((1-v.y)*h/2-14*sc,.255*h,.61*h):h*.36;
      // Never cover the reticle or put two pointers in the same place.
      if(!near && Math.abs(x-w/2)<90*sc && y>.32*h && y<.59*h)x+=sign*123*sc;
      if(!on && !near)ctx.globalAlpha=.83;
      if(!IN.alt || near || busy)plate(x,y,title,ink,sub,taking?a.progress:-1);
      ctx.globalAlpha=1;
    }
  }
  if(!IN.alt)for(let i=0;i<FIZZ_PADS.length;i++){
    const p=FIZZ_PADS[i];
    if(G.time<r.fizz[i] || hyp(p.x-u.x,p.z-u.z)>11)continue;
    if(!losClear(CAM.pos.x,CAM.pos.y,CAM.pos.z,p.x,p.y+1.6,p.z))continue;
    const v=HUD.v.set(p.x,p.y+2.48,p.z).project(G.camera);
    if(v.z<0 || v.z>1 || Math.abs(v.x)>.82 || Math.abs(v.y)>.6)continue;
    const x=(1+v.x)*w/2;
    plate(x,Math.min((1-v.y)*h/2,h*.38),'FIZZ',cyan,'Health + special');
  }
  ctx.restore();
}
