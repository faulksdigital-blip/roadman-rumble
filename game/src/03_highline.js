// Scaffolding over the east pavement. All dimensions are shared by the
// rendered blocks and collision map. The two rises are below a normal jump.
function buildHighWalk(stat, solid) {
  const frame=0x172539, steel=0x85919c, band=0x00899c;
  const tube=MB(0x97ffff), rim=MB(0x18cef2);
  const surface=(w,h,draw,lit=false)=>{
    const c=mkCanvas(w,h);
    draw(c.getContext('2d'));
    const map=texFrom(c);
    return lit ? new THREE.MeshBasicMaterial({map}) : new THREE.MeshLambertMaterial({map});
  };
  const wear=(q,w,h)=>{
    speckle(q,0,0,w,h,w*h/19,['#fff1c8','#05263c','#050b12'],.38,2.5);
    for(let i=0;i<120;i++)
      artBox(q,i%3?'#07091657':'#ebfdfc4c',rnd(w),rnd(h),rnd(2,16),rnd(.4,1.6));
  };
  // Riveted corrugated steel risers, worn non-slip plywood and a raised
  // diamond plate. Repeat via face UVs, keeping one batch per finish.
  const container=surface(384,256,q=>{
    artFade(q,0,0,384,256,'#4e6b7d','#162236');
    for(let x=0;x<384;x+=32) {
      artBox(q,'#11233497',x,0,14,256);
      artBox(q,'#011125cb',x,0,3,256);
      artBox(q,'#98c8d996',x+14,0,4,256);
      for(let y of [17,239]) {
        artBox(q,'#151823',x+21,y,5,5);
        artBox(q,'#bfced8',x+21,y,4,2);
      }
    }
    artPool(q,195,0,280,165,'#00bcde57');
    weatherWall(q,384,256);
    wear(q,384,256);
  });
  const timber=surface(384,192,q=>{
    artFade(q,0,0,384,192,'#c99d69','#584939');
    for(let y=0;y<192;y+=32){
      artBox(q,'#080d16de',0,y,384,3);
      artBox(q,'#f2eca683',0,y+3,384,2);
      for(let i=0;i<25;i++) artBox(q,i%3?'#37221638':'#ebc08650',rnd(384),y+rnd(5,31),rnd(20,164),rnd(.6,2));
    }
    for(let x=0;x<384;x+=64){
      artBox(q,'#06192880',x+6,0,24,192);
      artFade(q,x+4,0,20,192,'#b3b5a8','#627480');
      for(let y of [15,171]){
        artBox(q,'#091827',x+10,y,8,8);
        artBox(q,'#cedae3',x+10,y,6,3);
      }
    }
    weatherWall(q,384,192); wear(q,384,192);
  });
  const grip=surface(384,384,q=>{
    artFade(q,0,0,384,384,'#607483','#384859');
    for(let y=0;y<384;y+=16)for(let x=0;x<384;x+=16){
      q.save();q.translate(x+8,y+8);q.rotate((x+y)%32?-.79:.79);
      artBox(q,'#172537be',-6,-1,14,5);
      artBox(q,'#9da7b7de',-7,-2,13,2);q.restore();
    }
    for(let y=0;y<384;y+=96){
      artBox(q,'#141e30',0,y,384,3);
      for(let x=16;x<384;x+=64) {
        artBox(q,'#192729',x,y+8,7,7);artBox(q,'#bbcdd6',x,y+8,7,3);
      }
    }
    wear(q,384,384);
  });
  const chevrons=(q,x,y,w,h)=>{
    for(const offset of [0,.43]) {
      q.beginPath();
      q.moveTo(x,y+h*(.33+offset));q.lineTo(x+w*.5,y+h*offset);
      q.lineTo(x+w,y+h*(.33+offset));q.lineTo(x+w,y+h*(.57+offset));
      q.lineTo(x+w*.5,y+h*(.24+offset));q.lineTo(x,y+h*(.57+offset));q.closePath();q.fill();
    }
  };
  const up=surface(256,168,q=>{
    artFade(q,0,0,256,168,'#113e58','#051523');
    artBox(q,'#39daed',0,0,9,168);artBox(q,'#39daed',247,0,9,168);
    q.fillStyle='#aefefc';chevrons(q,36,16,184,131);
    wear(q,256,168);
  },true);
  const sign=surface(704,144,q=>{
    artFade(q,0,0,704,144,'#143250','#08172c');
    artBox(q,'#42e9fa',0,0,151,144);
    q.fillStyle='#0c1e32';chevrons(q,28,28,96,87);
    q.font='105px Anton';q.fillStyle='#e7ffff';q.textAlign='center';
    q.shadowColor='#45ecff';q.shadowBlur=12;q.fillText('HIGH WALK',424,117,481);
    q.shadowBlur=0;
    for(const x of [9,693])for(const y of [9,133]) artBox(q,'#6e868f',x,y,5,5);
    speckle(q,0,0,704,144,2600,['#1c3351','#122840','#fff'],.21,2);
  },true);
  const haloMap=mkCanvas(128,128), hq=haloMap.getContext('2d');
  artPool(hq,64,64,64,64,'#ffffff');
  const glow= new THREE.MeshBasicMaterial({map:texFrom(haloMap),transparent:true,color:0x27deff,
    blending:THREE.AdditiveBlending,depthWrite:false,opacity:.62});
  const contact= new THREE.MeshBasicMaterial({map:glow.map,transparent:true,color:0x050710,
    depthWrite:false,opacity:.89});
  function plate(w,h,material,x,y,z,yaw,repeat){
    const face=PL(w,h,material,x,y,z);
    if(repeat){
      face.geometry=GEO.plane.clone();
      const uv=face.geometry.attributes.uv;
      for(let i=0;i<4;i++)uv.setXY(i,uv.getX(i)*repeat[0],uv.getY(i)*repeat[1]);
    }
    if(yaw===null)face.rotation.x=-Math.PI*.5;
    else face.rotation.y=yaw;
    stat.add(face);
    return face;
  }
  for(const m of [container,grip,timber])m.map.wrapS=m.map.wrapT=THREE.RepeatWrapping;
  for(const s of [1,-1]){
    const box=(w,h,d,c,x,y,z)=>stat.add(B(w,h,d,c,x,y,z*s));
    const bar=(x,y,z,x2,y2,z2,r,c)=>metalRod(stat,[x,y,z*s],[x2,y2,z2*s],r,c);
    const front=s>0?Math.PI:0;
    const inward=-Math.PI/2;
    function block(x0,x1,z0,z1,low=false){
      const y=low?1.2:2.45, x=(x0+x1)*.5, z=(z0+z1)*.5, w=x1-x0,d=z1-z0;
      solid(x,s*z,w,d,y);
      box(w-.04,y-.08,d-.04,frame,x,y*.5,z);
      const panel=low?timber:container;
      for(const e of [-1,1]){
        plate(w-.10,y-.18,panel,x,y*.5,(z+e*d*.5-e*.014)*s,s*e===1?0:Math.PI,[Math.max(1,Math.round(w/2.8)),1]);
        plate(d-.10,y-.18,panel,x+e*w*.5-e*.014,y*.5,z*s,e*Math.PI*.5,[Math.max(1,Math.round(d/2.8)),1]);
        for(const f of [-1,1]){
          box(.09,y-.06,.09,steel,x+e*(w*.5-.05),y*.5,z+f*(d*.5-.05));
        }
      }
      box(w-.008,.11,d-.008,frame,x,.073,z);
      box(w-.004,.096,d-.004,low?band:steel,x,y-.051,z);
      plate(w-.10,d-.10,grip,x,y+.002,z*s,null,[w/2.36,d/2.36]);
      // Floor contact wraps the footprints without a shadow light per riser.
      plate(w+2.48,d+2.9,contact,x,.071,z*s,null);
    }
    // Junction step, perch and return behind the corner market stall.
    block(7.84,9.90,6,9.8,true);
    block(6.10,7.84,9.8,14.3,true);
    block(7.84,9.90,9.8,14.3);
    block(7.84,15.90,14.3,17);
    // The second approach starts opposite the black cab. Either landing
    // admits a side jump from the pavement or a drop back towards the lane.
    block(12.3,15.90,17,34);
    block(10.05,12.30,17,21.5,true);
    block(10.05,12.30,21.5,28);
    block(10.05,12.30,28,34,true);
    block(12.3,15.90,34,38,true);
    // The lit nosing traces just the edges from which a jump is possible.
    function rise(x,z,w,y,orient,at=.5) {
      const dx=orient===0?1:0, dz=1-dx;
      const yaw=orient===0?inward:orient===-1?front:front+Math.PI;
      box(dz*w+dx*.055,.065,dx*w+dz*.055,rim,x-dx*.01,y-.055,z+orient*.01);
      const px=x-dx*.026+dz*w*(at-.5), pz=z+orient*.026+dx*w*(at-.5);
      const h=y-.59;
      box(dz*1.18+dx*.055,.80,dx*1.18+dz*.055,frame,px,h,pz);
      plate(1.11,.72,up,px-dx*.033,h,(pz+orient*.033)*s,yaw);
      plate(2.5,1.8,glow,px-dx*.064,h,(pz+orient*.064)*s,yaw);
      plate(1.35+dx*1.9,1.35+dz*1.9,glow,px-dx*.27,y-1.13,(pz+orient*.27)*s,null);
      // Stair nosings are visible from above, even when a landing is just
      // beyond the camera. Leave the centre clear for a foot or scooter.
      for(const e of [-1,1]) {
        const offset=e*(w*.5-.42);
        const ex=x+.14*dx+offset*dz, ez=z-.14*orient+offset*dx;
        box(.12*dx+.57*dz,.008,.12*dz+.57*dx,rim,ex,y+.009,ez);
        for(let j=-1;j<=1;j++)
          box(.14*dx+.039*dz,.008,.14*dz+.039*dx,frame,ex+.16*dz*j,y+.015,ez+.16*dx*j);
      }
    }
    rise(8.87,6,2,1.2,-1); rise(8.87,9.8,2,2.45,-1);
    rise(6.1,12.05,4.41,1.2,0); rise(7.84,12.05,4.41,2.45,0);
    for(const [z,w] of [[19.25,4.43],[31,5.93]]){
      rise(10.05,z,w,1.2,0);rise(12.3,z,w,2.45,0);
    }
    rise(14.1,38,3.5,1.2,1);rise(14.1,34,3.5,2.45,1);
    // Long horizontal frame, couplers and diagonal scaffold braces at
    // the back. Leave the street side open for launching back into play.
    for(const y of [2.62,4.93,7.18])bar(15.69,y,17,15.69,y,39.9,.057,steel);
    for(let i=0;i<=6;i++){
      const z=17+i*3.8;
      bar(15.68,1.2,z,15.68,7.81,z,.063,steel);
      for(const y of [2.62,4.93,7.18])box(.25,.17,.17,band,15.68,y,z);
      if(i<6){
        bar(15.64,i%2?2.62:4.93,z,15.64,i%2?4.93:2.62,z+3.8,.034,steel);
        bar(15.64,i%2?7.18:4.93,z,15.64,i%2?4.93:7.18,z+3.8,.034,steel);
      }
      if(i%2===0) {
        box(5.67,.15,.19,frame,12.84,7.31,z);
        for(const x of [10.18,15.68]) {
          box(.18,.42,.15,steel,x,7.56,z);
          box(.36,.08,.3,frame,x,7.77,z);
        }
        box(2.35,.16,.45,steel,13,7.18,z);
        box(2.25,.068,.38,tube,13,7.07,z);
        plate(5.3,5.9,glow,13,i===6?1.23:2.47,z*s,null);
        plate(5.4,3.2,glow,15.39,6.88,z*s,inward);
      }
    }
    box(.22,.21,22.95,steel,10.12,7.24,28.5);
    box(.068,.073,22.79,rim,10.01,7.19,28.5);
    // Longitudinal lamps below the fascia give a second read at a glance.
    for(let i=0;i<7;i++) {
      const z=17.28+i*3.69;
      box(.21,.29,.14,frame,10.09,7.22,z);
      if(i<6) box(.09,.05,2.14,tube,10.03,7.09,z+1.84);
    }
    // Suspended above the entry, high enough for a jumping fighter.
    box(5.58,1.34,.24,frame,12.94,6.57,17.07);
    box(5.52,.037,.28,tube,12.94,5.94,17.07);
    plate(5.34,1.09,sign,12.94,6.57,16.938*s,front);
    plate(5.34,1.09,sign,12.94,6.57,17.202*s,front+Math.PI);
    plate(7,3.55,glow,12.94,6.57,16.92*s,front);
    box(.24,1.24,5.32,frame,10.16,6.56,29.7);
    plate(5.18,1.06,sign,10.03,6.56,29.7*s,inward);
    plate(7.2,3.5,glow,10.01,6.56,29.7*s,inward);
    box(.27,.036,5.27,rim,10.16,5.97,29.7);
    // Galvanised cross-bracing along the bridge and the centre bay.
    for(const [x,z,w] of [[7.84,14.36,2.58],[10.05,21.59,3.08],[10.05,24.76,3.12]]) {
      bar(x-.03,.14,z,x-.03,2.32,z+w,.042,steel);
      bar(x-.06,.14,z+w,x-.06,2.32,z,.042,steel);
      box(.14,.22,.22,band,x-.04,1.24,z+w*.5);
    }
  }
}
