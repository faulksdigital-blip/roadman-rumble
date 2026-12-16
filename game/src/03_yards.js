// Pirate radio sound yards. A single atlas carries the marquees, cabinet
// fronts, flight-case stickers and the crowd rail on both sides of the bus.
function buildYards(stat, solid) {
  const art=mkCanvas(1024,1024), q=art.getContext('2d');
  const black='#101320', gold='#ffcd40', cream='#ffefbc';
  const sign=[0,0,1024,224], bass=[0,232,256,256], horn=[264,232,488,148];
  const tape=[264,389,488,99], flyer=[764,232,260,344], wrap=[0,592,1024,279];
  const vent=[0,877,1024,147];
  const text=(word,x,y,w,px,ink,font='Anton')=>{
    q.fillStyle=ink;q.textAlign='center';q.textBaseline='middle';
    fitFont(q,word,w,px,font);q.fillText(word,x,y,w);
  };
  function dot(x,y,r,ink){
    q.beginPath();q.arc(x,y,r,0,TAU);q.fillStyle=ink;q.fill();
  }
  function panel(rect,draw){
    const [x,y,w,h]=rect;
    q.save();q.translate(x,y);q.beginPath();q.rect(0,0,w,h);q.clip();
    artBox(q,black,0,0,w,h);draw(w,h);q.restore();
  }
  function flash(x,y,s,ink){
    q.save();q.translate(x,y);q.scale(s,s);q.fillStyle=ink;
    q.fill(new Path2D('M-6 -32H19L4 -8H21L-13 34L-5 5H-22Z'));q.restore();
  }
  panel(sign,(w,h)=>{
    artFade(q,0,0,w,h,'#ffdf5f','#ef9c10');
    for(let i=0;i<6;i++)artPool(q,i*188+39,2,135,196,'#fffdaaac');
    artBox(q,black,7,7,213,210);dot(114,112,80,gold);dot(114,112,69,black);
    flash(114,110,1.83,cream);
    q.transform(1,0,-.105,1,11,0);
    text('PIRATE RADIO',613,115,726,154,black);
    for(const x of [236,997])for(const y of [16,h-16])dot(x,y,4,'#875d24');
  });
  panel(bass,()=>{
    artFade(q,0,0,256,256,'#373844','#151922');
    for(const [r,ink] of [[121,'#111119'],[117,'#ef8815'],[110,'#0b0d18'],[103,'#47434c'],[99,'#1a1b23']])
      dot(128,128,r,ink);
    const cone=q.createRadialGradient(128,139,28,128,120,101);
    cone.addColorStop(0,'#19131d');cone.addColorStop(.66,'#40404d');cone.addColorStop(1,'#101320');
    dot(128,128,95,cone);
    for(let i=0;i<5;i++) {
      q.strokeStyle='#1c1d2b';q.lineWidth=3;q.beginPath();q.arc(128,128,54+i*7,0,TAU);q.stroke();
    }
    dot(128,128,45,'#101421');artPool(q,128,104,32,15,'#68575d');
    flash(128,128,.83,gold);
    for(const x of [13,243])for(const y of [13,243])dot(x,y,4,'#908d8b');
  });
  panel(horn,(w,h)=>{
    artFade(q,0,0,w,h,'#4c4854','#181c25');
    for(let i=0;i<9;i++)artBox(q,i%2?'#181a22':'#2d2a35',12+i*17,7+i*6,w-24-i*34,h-14-i*12);
    artBox(q,'#090915',172,61,144,26);
    for(let i=0;i<20;i++)artBox(q,i<15?gold:'#ff4b2b',175+i*7,64,4,18);
  });
  panel(tape,(w,h)=>{
    q.transform(1,0,-.51,1,0,0);
    for(let x=0;x<w+h;x+=80)artBox(q,gold,x,0,39,h);
  });
  panel(flyer,(w,h)=>{
    artFade(q,0,0,w,h,'#ea5329','#8f1c2d');
    text('REWIND',128,55,w-26,77,cream);
    for(let j=0;j<5;j++)dot(130,177,79-j*12,j%2?'#ffab41':black);
    flash(130,177,1.18,cream);
    text('FRIDAY NIGHT',130,292,w-26,45,black);
    artBox(q,'#ffd961',12,315,w-24,6);
  });
  panel(wrap,(w,h)=>{
    artFade(q,0,0,w,h,'#3d3046','#181728');
    for(let i=0;i<12;i++) {
      const x=62+i*84;
      for(let j=0;j<8;j++)artBox(q,j%2?'#a42737':'#e04832',x+j*8,240-j*25,57,19);
    }
    for(let i=0;i<32;i++)dot(186+i*21,145+Math.sin(i)*27,74,black);
    q.save();q.translate(508,136);q.rotate(-.074);q.transform(1,0,-.18,1,0,0);
    q.lineJoin='round';q.lineWidth=18;q.strokeStyle=black;
    fitFont(q,'BASSLINE',696,186,FONT_M);q.textAlign='center';q.textBaseline='middle';
    q.strokeText('BASSLINE',0,7,696);q.fillStyle='#ed4e23';q.fillText('BASSLINE',-6,10,696);
    q.fillStyle=cream;q.fillText('BASSLINE',0,0,696);
    q.fillStyle=gold;q.fill(new Path2D('M-343 85 Q-20 51 370 82 L310 88 Q-133 62 -324 104Z'));
    q.restore();
    for(const x of [88,937]){dot(x,129,62,black);flash(x,129,1.4,gold);}
    for(let y=0;y<h;y+=21)artBox(q,'#13131b75',0,y,w,2);
  });
  panel(vent,(w,h)=>{
    for(let y=5;y<h;y+=16)for(let x=7;x<w;x+=16)dot(x,y,6,'#42414b');
    artBox(q,black,298,0,428,h);text('S E 6 9   F M',512,74,386,83,gold,FONT_B);
  });
  speckle(q,0,0,1024,1024,25000,['#110e19','#ffdc92','#fdfbef'],.19,2.5);
  const print=new THREE.MeshBasicMaterial({map:texFrom(art)});
  function decal(group,rect,w,h,x,y,z,yaw=0) {
    const [u,v,a,b]=rect, g=GEO.plane.clone(), uv=g.attributes.uv;
    for(let i=0;i<4;i++)uv.setXY(i,(u+1+uv.getX(i)*(a-2))/1024,1-(v+1+(1-uv.getY(i))*(b-2))/1024);
    const p=new THREE.Mesh(g,print);
    p.scale.set(w,h,1);p.position.set(x,y,z);p.rotation.y=yaw;group.add(p);
  }
  // Painted court lines, contact shadows and amber spill stay on the pavement
  // when the pickup is off air. The actual active ring belongs to the mode.
  const floor=mkCanvas(768,768), f=floor.getContext('2d');
  artPool(f,435,196,377,304,'#ff94194f');
  for(let i=0;i<95;i++) f.clearRect(0,rnd(768),768,rnd(.5,2));
  f.strokeStyle='#e7a638b8';f.lineWidth=5;
  f.beginPath();f.moveTo(120,723);f.lineTo(120,38);f.lineTo(728,38);f.lineTo(728,723);f.closePath();f.stroke();
  f.strokeStyle='#f9e3a782';f.beginPath();f.arc(718,364,295,1.65,4.64);f.stroke();
  f.setLineDash([24,20]);f.beginPath();f.arc(472,364,106,0,TAU);f.stroke();
  f.setLineDash([]);f.strokeRect(472,229,256,270);
  f.globalCompositeOperation='destination-out';
  speckle(f,0,0,768,768,19800,['#000'],.9,4.8);
  f.globalCompositeOperation='source-over';
  // The plane spans x=13..22.6, z=-13.35..-3.75 at 80 pixels per metre.
  f.filter='blur(13px)';
  for(const [x,z,w,d] of [[20.72,-6.12,1.34,3.28],[15.28,-8.62,2.16,1.08],[19.9,-11.6,4.45,.57]])
    artBox(f,'#080711e0',(x-13-w/2)*80-5,(z+13.35-d/2)*80-5,w*80+10,d*80+10);
  const court=new THREE.MeshBasicMaterial({map:texFrom(floor),transparent:true,depthWrite:false});
  const glow=mkCanvas(128,64);artPool(glow.getContext('2d'),64,32,64,32,'#ff8a1c8e');
  const halo=new THREE.MeshBasicMaterial({map:texFrom(glow),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  const steel=0x595863,ink=0x111421,amber=0xf99f15,led=MB(0xffc123),bulb=MB(0xffeb96);
  const yard=grp(),ground=PL(9.6,9.6,court,17.8,.064,-8.55);
  ground.rotation.x=-Math.PI/2;yard.add(ground);
  // Festival PA, facing across the junction. The front is readable from the
  // adjacent bus lane and the back signals the way out from behind the stack.
  const stage=grp();
  stage.position.set(20.72,0,-6.12);stage.rotation.y=-Math.PI/2;
  yard.add(stage);
  stage.add(B(3.24,3.32,1.22,ink,0,1.7,0), B(3.42,.18,1.3,steel,0,.1,0),
    B(3.28,.096,1.3,amber,0,3.304,0),B(3.83,.94,.41,ink,0,3.94,.21));
  for(const side of [-1,1]) {
    stage.add(B(.082,3.3,1.29,steel,side*1.583,1.69,0),
      B(.047,3.03,.046,led,side*1.581,1.72,.641),
      B(.081,.64,.22,steel,side*1.48,3.51,0));
    decal(stage,sign,3.71,.807,0,3.94,.21+side*.215,side===1?0:Math.PI);
    decal(stage,flyer,.91,1.19,side*1.631,2.23,0,side*Math.PI/2);
    stage.add(B(.987,.16,.046,steel,side*.75,1.55,-.63));
    for(let i=0;i<8;i++)stage.add(B(.94,.031,.05,steel,side*.75,.5+i*.096,-.626));
  }
  const spill=PL(5.25,2.32,halo,0,3.94,.445);stage.add(spill);
  for(const x of [-1,0,1])for(const y of [.718,1.754]){
    stage.add(B(.995,1,.046,steel,x,y,.629));
    decal(stage,bass,.974,.974,x,y,.655);
  }
  for(const x of [-.75,.75])decal(stage,horn,1.46,.58,x,2.609,.623);
  decal(stage,vent,2.98,.33,0,3.10,.626);
  decal(stage,wrap,3.01,.94,0,2.46,-.619,Math.PI);
  // Two climbable bass bins and a stencilled crowd barrier. The gaps between
  // the speakers, rail and lamp are wide enough to run through in either way.
  yard.add(B(2.15,.97,1.02,ink,15.28,.522,-8.62),B(2.15,.069,1.055,steel,15.28,1,-8.62),
    B(4.43,1.21,.44,ink,19.9,.624,-11.60));
  for(const s of [-1,1]){
    const yaw=s>0?0:Math.PI;
    for(const j of [-1,1])decal(yard,bass,.959,.883,15.28+j*.522,.512,-8.62+s*.521,yaw);
    decal(yard,tape,.884,.182,15.28+s*1.081,.78,-8.62,s*Math.PI*.5);
    decal(yard,wrap,4.23,1.058,19.9,.657,-11.60+s*.225,yaw);
    yard.add(B(.074,1.29,.546,steel,19.9+2.17*s,.655,-11.6),
      B(.085,.04,1.05,amber,15.28+.92*s,1.034,-8.62));
  }
  for(const h of [.086,1.254])yard.add(B(4.44,.112,.55,steel,19.9,h,-11.6));
  yard.add(B(4.4,.041,.569,led,19.9,1.268,-11.6));
  // A sagging festoon climbs from the booth to the pirate transmitter.
  const wire=t=>[lerp(17.76,20.81,t),lerp(5.36,6.1,t)-2.8*t*(1-t),lerp(-11.6,-4.62,t)];
  for(const [x,y,z] of [wire(0),wire(1)]) {
    yard.add(CY(.044,y,steel,x,y/2,z),CY(.061,.32,ink,x,y-.11,z),SP(.069,bulb,x,y+.09,z));
  }
  for(let i=0;i<14;i++){
    const a=wire(i/14),b=wire((i+1)/14),[x,y,z]=a;
    metalRod(yard,a,b,.017,ink);
    yard.add(B(.058,.115,.058,ink,x,y-.056,z),SP(.071,i%3?bulb:led,x,y-.171,z));
  }
  for(let i=-1;i<=1;i++)yard.add(B(.065,.045,1.12-i*.18,steel,20.81,5.74+i*.27,-4.62));
  for(const s of [1,-1]){
    const group=s===1?yard:yard.clone();
    group.rotation.y=s>0?0:Math.PI;stat.add(group);
    solid(s*20.72,-s*6.12,1.34,3.28,4.42);
    solid(s*15.28,-s*8.62,2.16,1.08,1.04);
    solid(s*19.9,-s*11.6,4.45,.57,1.32);
    solid(s*17.76,-s*11.6,.095,.095,5.36);
  }
}

// Pickups are shared prototypes. Both models have a ground pivot so the
// active marker can bob and turn without rotating away from its footprint.
const streetPickupModels=new Map();
function makeStreetPickup(type){
  if(streetPickupModels.has(type))return streetPickupModels.get(type).clone();
  const g=grp(),ink=MB(0x151829);
  if(type==='radio'){
    const gold=MB(0xffbd12),lamp=MB(0xfff4ac);
    g.add(B(1.17,.659,.358,gold,0,1.282,0),B(1.183,.57,.348,0xc17512,0,1.264,0),
      B(.779,.082,.114,lamp,0,1.797,0),B(.218,.05,.087,ink,0,1.632,.086));
    for(const s of [-1,1]){
      g.add(B(.079,.228,.113,gold,s*.35,1.693,0),B(.033,.59,.376,lamp,s*.566,1.286,0));
      const face=grp();face.rotation.y=s>0?0:Math.PI;g.add(face);
      face.add(B(1.106,.563,.035,ink,0,1.286,.187),
        B(1.061,.054,.035,lamp,0,1.526,.207),
        B(.234,.359,.044,gold,0,1.234,.212));
      for(const e of [-1,1]){
        for(const [r,z,m] of [[.197,.217,gold],[.164,.232,ink],[.104,.244,0x444357],[.072,.258,lamp]]){
          const d=CY(r,.025,m,e*.322,1.241,z);
          d.rotation.x=Math.PI*.5;face.add(d);
        }
      }
      // Recessed bolt on the cassette door.
      for(const [x,y,w,h,a] of [[-.021,1.295,.064,.167,-.52],[0,1.234,.135,.052,0],[.023,1.174,.064,.153,-.54]]){
        const slash=B(w,h,.02,ink,x,y,.24);slash.rotation.z=a;face.add(slash);
      }
    }
  }else{
    const label=mkCanvas(512,288),c=label.getContext('2d');
    artFade(c,0,0,512,288,'#073375','#08d7e9');
    for(let i=0;i<2;i++){
      c.save();c.translate(128+i*256,144);
      c.fillStyle='#16edff';
      c.fill(new Path2D('M -48 -144 H 94 L 26 -45 H 90 L -77 144 L -38 23 L -102 23 Z'));
      c.rotate(-.18);c.transform(1,0,-.14,1,0,0);
      c.font='103px Anton';c.textAlign='center';c.textBaseline='middle';
      c.lineJoin='round';c.lineWidth=17;c.strokeStyle='#0d1943';
      c.strokeText('FIZZ',0,7,185);c.fillStyle='#fff';c.fillText('FIZZ',0,7,185);
      c.fillStyle='#102349';c.font='24px Anton';c.fillText('FULL CHARGE',0,85,158);c.restore();
    }
    for(let i=0;i<50;i++) {
      c.strokeStyle='#ffffff8d';c.lineWidth=2;c.beginPath();
      c.arc(rnd(512),i%2?rnd(0,58):rnd(238,288),rnd(1,6),0,TAU);c.stroke();
    }
    for(let i=0;i<4;i++)artPool(c,252*i-1,104,25,215,'#ffffffb0');
    const wrap=new THREE.Mesh(new THREE.CylinderGeometry(.316,.316,.878,24,1,true),
      new THREE.MeshBasicMaterial({map:texFrom(label)}));
    wrap.position.y=1.35;g.add(wrap);
    const cyan=MB(0x4cf9ff),alloy=MB(0xc3e3ef);
    for(const s of [-1,1]){
      g.add(CY(.302,.057,cyan,0,1.35+s*.455),CY(.279,.04,alloy,0,1.35+s*.502),
        CY(.287,.027,MB(0xe7ffff),0,1.35+s*.531));
    }
    g.add(CY(.251,.014,0x788694,0,1.899),CY(.062,.013,ink,0,1.911,.122),
      B(.104,.026,.188,alloy,0,1.918,-.023),B(.052,.007,.083,ink,0,1.934,-.046));
  }
  const model=mergeStatic(g,false);
  streetPickupModels.set(type,model);
  return model.clone();
}
