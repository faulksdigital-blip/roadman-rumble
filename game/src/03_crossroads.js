// Switch whole frontages together with their footprints. Other modes retain
// the original road, including its unbroken faces and static shadow casters.
function swapFrontages(outgoing,incoming) {
  function patch(list) {
    for(let i=list.length-1;i>=0;i--) if(outgoing.includes(list[i]))list.splice(i,1);
  }
  patch(W.colliders);
  for(const bucket of W.grid.values())patch(bucket);
  for(const c of incoming){
    W.colliders.push(c);
    for(let ix=Math.floor((c.minX-1.6)/W.CELL); ix<=Math.floor((c.maxX+1.6)/W.CELL); ix++)
      for(let iz=Math.floor((c.minZ-1.6)/W.CELL); iz<=Math.floor((c.maxZ+1.6)/W.CELL); iz++) {
        const key=cellKey(ix,iz);
        if(!W.grid.has(key))W.grid.set(key,[]);
        W.grid.get(key).push(c);
      }
  }
}
function resetCrossroads(){
  const b=W.blocks;
  if(!b?.active)return;
  b.active=false;
  if(b.pickups)b.pickups.visible=false;
  b.facade.visible=true;b.street.visible=false;
  swapFrontages(b.ends,b.old);
  resetEndsNavigation();
}
function setCrossroads(){
  const b=W.blocks;
  if(b.active)return;
  if(!b.street) {
    const stat=b.upper;
    const solid=(x,z,w,d,h)=>{
      const c=addCol(x,z,w,d,h,{crossroads:true});
      b.ends.push(c);return c;
    };
    buildEstateArches(stat,solid);
    buildCorners(stat,solid);
    buildYards(stat,solid);
    buildStreetPaint(stat);
    buildJunctionCover(stat,solid);
    buildMarket(stat,solid);
    buildHighWalk(stat,(...args)=>{solid(...args).highWalk=true;});
    buildShopCover(stat,solid);
    b.street=mergeStatic(stat);W.scenery.add(b.street);
    b.upper=null;
    swapFrontages(b.old,[]);
  }else swapFrontages(b.old,b.ends);
  b.facade.visible=false;b.street.visible=b.active=true;
}
function buildEstateArches(stat,solid) {
  const iron=0x17212a,steel=0x475361,concrete=0x797f80;
  const fascia=facadeMat('slab',18,7.8,3);
  const end=facadeMat('slab',23,7.8,1);
  for(const s of [-1,1])for(const e of [-1,1]){
    const x=25*e,z=s*28.5;
    solid(x,z,18,23,15);
    const walls=[end,end,M(iron),M(iron),fascia,fascia];
    stat.add(B(18,7.8,23,walls,x,3.9,z),B(24.3,.25,23.27,steel,22*e,7.69,z));
    // Load-bearing beams crossing the arcade and exposed service runs above the booths.
    const bottom=e<0?6.44:7.45;
    stat.add(B(6.04,7.82-bottom,23.02,steel,12.99*e,(7.82+bottom)*.5,z));
    for(const y of [bottom,7.63]) {
      stat.add(B(.24,.15,23.24,iron,9.96*e,y,z),B(6.14,.12,.15,iron,13*e,y,16.98*s));
    }
    for (const f of [-1,1]){
      stat.add(B(.4,7.6,.42,concrete,16.2*e,3.8,z+f*11.31),
        B(.15,15,.18,iron,16*e,7.5,z+f*11.54),
        B(.2,15,.2,steel,33.69*e,7.5,z+f*11.54));
    }
    if(e<0) {
      stat.add(B(6,.46,22.9,iron,-13,5.08,z));
      for(let i=0;i<9;i++) stat.add(B(.1,1.05,.16,iron,-10,6.98,(17.35+i*2.8)*s));
      for(let j=0;j<5;j++)stat.add(B(.15,.053,22.96,concrete,-9.98,6.6+j*.21,z));
    }
  }
}
// The entrance has a vaultable stack and a tall refrigeration cabinet.
// There is room behind the latter to hide and a clear angle from the flank.
function buildShopCover(stat,solid){
  const steel=0x3f4b56,iron=0x202a32, lip=0xffbf48, shade=0x10151a;
  const c=mkCanvas(256,128),q=c.getContext('2d');
  q.fillStyle='#233a4e';q.fillRect(0,0,256,128);
  q.save();q.translate(2,19);q.transform(1,0,-.13,1,14,0);
  q.fillStyle='#e4feff';q.font='68px Anton';q.textBaseline='top';q.fillText('FROST',18,-7);
  q.font='bold 18px Arial';q.letterSpacing='3px';q.fillStyle='#5ee7fa';q.fillText('COLD STORAGE',23,67);q.restore();
  const logo=new THREE.MeshBasicMaterial({map:texFrom(c)});
  const contact=mkCanvas(128,128),ctx=contact.getContext('2d');
  ctx.fillStyle='rgba(0,0,0,.09)';
  for(let n=1;n<=16;n++)ctx.fillRect(n,n,128-2*n,128-2*n);
  const mat=new THREE.MeshBasicMaterial({map:texFrom(contact),transparent:true,depthWrite:false});
  function shadow(x,z,w,d){
    const pad=PL(w+.66,d+.66,mat,x,.071,z);pad.rotation.x=-Math.PI/2;stat.add(pad);
  }
  for(const s of [-1,1]){
    const x=3.65*s,z=35.4*s;
    solid(x,z,2.3,1.5,2.05);shadow(x,z,2.3,1.5);
    stat.add(B(2.26,1.85,1.44,0x697e89,x,1.03,z),
      B(2.32,.13,1.52,0xb9c9c8,x,1.985,z),B(2.28,.17,1.49,iron,x,.15,z));
    for(const d of [-1,1]){
      const rail=x+1.13*d;
      stat.add(B(.062,1.83,1.48,steel,rail,1.04,z),
        B(.09,.075,1.46,lip,rail,.57,z));
      for(let j=0;j<9;j++)stat.add(B(.045,.036,1.1,iron,rail+.039*d,.92+j*.076,z));
      const face=z+.735*d;
      stat.add(B(2.15,1.6,.04,0x354e5a,x,1.11,face));
      const ad=PL(1.53,.762,logo,x,1.25,face+.03*d);ad.rotation.y=d>0?0:Math.PI;stat.add(ad);
      stat.add(B(1.7,.04,.078,MB(0x9cffff),x,1.72,face+.048*d));
      for(let n=0;n<6;n++)stat.add(B(1.91,.033,.065,shade,x,.422+n*.063,face+.022*d));
    }
    const a=-3.75*s,b=28.9*s;
    solid(a,b,3.5,1.2,1.15);shadow(a,b,3.5,1.2);
    for(let i=-1;i<=1;i++){
      const px=a+i*1.16;
      const col=i===0?0x43575b:0x754f32;
      stat.add(B(1.12,.13,1.16,iron,px,.13,b),B(1.115,.89,1.126,col,px,.63,b));
      for(const k of [-1,1]) {
        for(let l=0;l<3;l++){
          stat.add(B(1.14,.208,.056,col,px,.339+l*.27,b+k*.55),
            B(.052,.21,1.1,col,px+k*.55,.34+l*.27,b));
        }
        stat.add(B(1.145,.062,1.17,steel,px,.63+k*.421,b),
          B(.08,1.012,1.18,0x242d34,px+k*.356,.625,b),
          B(.65,.069,.048,lip,px,1.081,b+.59*k));
      }
      stat.add(B(1.15,.094,1.18,0x958265,px,1.096,b));
    }
    // A news kiosk on the edge of the market protects the cross-street exit.
    const kx=-9.94,kz=s*6.44;
    solid(kx,kz,2.6,2.1,2.27);shadow(kx,kz,2.6,2.1);
    stat.add(B(2.56,2.16,2.03,0x143d3b,kx,1.09,kz),B(2.7,.14,2.2,0x292f34,kx,2.21,kz));
    const sign=labelMat(['EVENING NEWS'],'#124541','#ffe292',384,56,FONT_D,true);
    for(const d of [-1,1]){
      const p=PL(2.49,.38,sign,kx,1.95,kz+1.034*d); p.rotation.y=d>0?0:Math.PI;stat.add(p);
      stat.add(B(2.31,1.46,.05,steel,kx,.96,kz+d*1.021));
      for(let i=0;i<13;i++)stat.add(B(2.32,.023,.064,iron,kx,.32+i*.11,kz+d*1.04));
      stat.add(B(.1,1.86,2.12,0x205451,kx+1.21*d,.9,kz),B(.06,.044,2.11,lip,kx+1.28*d,1.99,kz));
    }
  }
}
