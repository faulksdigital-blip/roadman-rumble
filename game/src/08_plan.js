// Hold Tab for a crew-relative plan. The scene remains live beneath it.
// Print the neighbourhood once, then draw only moving marks and the score.
let endsPlanCache;
function drawEndsPlan(ctx,w,h){
  if(!backstreets())return;
  const W0=1040,H0=680, scale=Math.min(w*.956/W0,h*.94/H0);
  const px=Math.round((w-W0*scale)/2),py=Math.round((h-H0*scale)/2);
  const panelW=Math.ceil(W0*scale),panelH=Math.ceil(H0*scale);
  const side=sideOf(MT), m=6.7;
  const coal='#09151e', paper='#f6f4e6', lime='#dcff38', amber='#ffbb42', cyan='#57ddfa',
    red='#ff7064', white='#f8fcff', gray='#abc1c8', line='#32454e', gold='#ffdc63';
  const route=G.route,zone=G.zones[1],shop=route.phase==='shop', defend=shop && route.attack!==MT;
  const trolley=G.mode==='trolley', radio=route.radio;
  const col=defend?red:shop?lime:gold;
  // A broken shelter is no longer cover, even if the player keeps the map open.
  const panes=shelterPanes.reduce((n,p)=>2*n+Number(p.wall.ghost),0);
  function label(c,text,x,y,size,ink=white,align='left',title=false,maxWidth=450){
    c.textAlign=align; c.textBaseline='middle';
    c.font=title?'400 '+size+'px Anton':'700 '+size+'px '+FONT_B;
    c.fillStyle=ink; c.fillText(text,x,y,maxWidth);
  }
  function rect(c,x,y,b,d,ink){
    c.fillStyle=ink; c.fillRect(x,y,b,d);
  }
  function lineTo(c,pts,color,size=1){
    c.beginPath();
    for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);
    c.strokeStyle=color;c.lineWidth=size;c.stroke();
  }
  function disk(c,x,y,r,ink,stroke,width=1){
    c.beginPath();c.arc(x,y,r,0,TAU);
    if(ink){c.fillStyle=ink;c.fill();}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
  }
  function hatching(c,x,y,b,d,ink,gap=6){
    c.save();c.beginPath();c.rect(x,y,b,d);c.clip();c.beginPath();
    for(let i=-d;i<b;i+=gap){c.moveTo(x+i,y+d);c.lineTo(x+i+d,y);}
    c.lineWidth=1.5;c.strokeStyle=ink;c.stroke();c.restore();
  }
  function cover(c,x,y,b,d,low){
    rect(c,x,y,b,d,low?'#516674':'#dae5dc');
    if(low) hatching(c,x,y,b,d,'#d7e4e6',4.5);
    c.lineWidth=1.2;c.strokeStyle=low?'#b7c9cc':'#13202b';c.strokeRect(x,y,b,d);
  }
  // The equipment glyphs are the same on the street and in the key.
  function radioMark(c,x,y,r,ink){
    c.save();c.translate(x,y);c.scale(r/14,r/14);
    disk(c,0,0,14,ink,coal,2);
    lineTo(c,[-7,-4,4,-9],coal,1.7);
    rect(c,-9,-4.7,18,11.7,coal);
    disk(c,-3.3,1.1,3.5,ink);disk(c,-3.3,1.1,1.7,coal);
    rect(c,2,-2.4,5,1.6,ink);
    for(const j of [3,6])disk(c,j,3,1.1,ink);
    c.restore();
  }
  function fizzMark(c,x,y,r,ink){
    c.save();c.translate(x,y);c.scale(r/14,r/14);
    disk(c,0,0,14,ink,coal,2);
    c.rotate(.18);
    rect(c,-5.5,-9,11,1.5,coal);rect(c,-5.5,8,11,1.5,coal);
    rect(c,-6.4,-6.5,12.8,13.5,coal);
    c.beginPath();c.moveTo(.5,-5);c.lineTo(-4,1);c.lineTo(-.75,1);
    c.lineTo(-2,5);c.lineTo(4,-1.2);c.lineTo(.75,-1.2);c.lineTo(2.7,-5);
    c.fillStyle=ink;c.fill();c.restore();
  }
  function cartMark(c,x,y,ink){
    c.save();c.translate(x,y);
    disk(c,0,0,13,coal,ink,2);
    lineTo(c,[-8,-7,-5,-7,-2,3,6,3,8,-4,-4,-4],ink,2);
    for(const j of [-1,5])disk(c,j,6,1.5,ink);
    c.restore();
  }
  function printStreet(c){
    c.save();c.translate(W0/2,H0/2);
    c.beginPath();c.rect(-262,-H0/2,524,H0);c.clip();
    rect(c,-262,-340,524,680,'#152630');
    // The asphalt, paving, zebra crossings and yellow box follow the 3D street.
    rect(c,-10*m,-340,20*m,680,'#334852');
    rect(c,-262,-12*m,524,24*m,'#334852');
    rect(c,-6.14*m,-340,12.28*m,680,'#1f3440');
    rect(c,-262,-6*m,524,12*m,'#1f3440');
    for(const f of [-1,1]){
      c.save();c.scale(f,f);
      for(let i=-5;i<=5;i++)rect(c,(i-.22)*m,40.6*m,.45*m,2.8*m,'#627378');
      lineTo(c,[6.14*m,6*m,6.14*m,340],'#82959a',1);
      lineTo(c,[6.14*m,-6*m,262,-6*m],'#82959a',1);
      c.setLineDash([7,9]);
      lineTo(c,[0,35*m,0,340],'#78858c',1.4);
      lineTo(c,[6*m,0,262,0],'#78858c',1.4);
      c.restore();
    }
    hatching(c,-6*m,-6*m,12*m,12*m,'#ae935f6e',15);
    c.save();c.scale(1,-1);hatching(c,-6*m,-6*m,12*m,12*m,'#ae935f6e',15);c.restore();
    c.lineWidth=1.2;c.strokeStyle='#ae935f89';c.strokeRect(-6*m,-6*m,12*m,12*m);
    for(const s of [-1,1]){
      c.save();c.scale(side,s);
      rect(c,-16*m,17*m,6*m,22.8*m,'#614322');
      rect(c,-10*m,17*m,3.7*m,22.8*m,'#453c33');
      c.restore();
    }
    // Draw the real footprints in the broadphase. The climbable deck is
    // intentionally distinguished from solid walls of the same height.
    c.save();c.scale(side,side);
    for(const o of W.colliders) {
      if(o.ghost||o.h<.45||o.minX>39||o.maxX<-39||o.minZ>51||o.maxZ<-51)continue;
      const x=o.minX*m,y=o.minZ*m,b=Math.max(2.5,(o.maxX-o.minX)*m),d=Math.max(2.5,(o.maxZ-o.minZ)*m);
      if(o.h>4 && b>5*m && d>4*m){
        rect(c,x,y,b,d,'#0d1c26');
        hatching(c,x,y,b,d,'#263844',8);
        c.strokeStyle='#51626c';c.lineWidth=1.5;c.strokeRect(x,y,b,d);
      }else if(o.highWalk){
        rect(c,x,y,b,d,o.h>1.7?'#186681':'#244358');
        if(o.h<1.7) hatching(c,x,y,b,d,'#52bdd6',6);
        c.lineWidth=1.4;c.strokeStyle=cyan;c.strokeRect(x,y,b,d);
      }else cover(c,x,y,b,d,o.h<1.55);
    }
    // Sample the same track as the trolley and the painted road arrows.
    // The complete line also shows players on foot where to turn next.
    const track=[];
    for(let z=-SHOP_Z;z<=SHOP_Z;z+=.25)track.push(m*streetX(z),m*z);
    lineTo(c,track,'#0c1b25',7);
    lineTo(c,track,'#899ca9',4.5);
    c.setLineDash([7,7]);lineTo(c,track,paper,3);c.setLineDash([]);
    for(const f of [-1,1]){
      disk(c,0,f*SHOP_Z*m,5,f===side?lime:red,coal,2);
      for(const d of [9,21]) {
        const x=streetX(f*d)*m, y=f*d*m;
        lineTo(c,[x-5,y+side*3,x,y-side*2,x+5,y+side*3],coal,5);
        lineTo(c,[x-5,y+side*3,x,y-side*2,x+5,y+side*3],paper,2.5);
      }
    }
    c.restore();
    // The amber trace follows the staggered market stalls. Cyan chevrons
    // indicate the pairs of landing pads rather than a path through a wall.
    for(const s of [-1,1]){
      c.save();c.scale(side*m,s*m);
      const cut=[-5.45,16.6,-6.5,17.8,-8.8,19.15,-12.15,20.5,-12.15,25.7,-14.65,27.5,-14.65,31.5,-13.6,32.7,-6.7,32.7];
      c.setLineDash([.82,.52]);lineTo(c,cut,amber,.39);c.setLineDash([]);
      disk(c,cut[0],cut[1],.46,amber);disk(c,cut[cut.length-2],cut[cut.length-1],.46,amber);
      for(const z of [19,31.2])for(const x of [10.5,11.5])
        lineTo(c,[x-.22,z-.68,x+.32,z,x-.22,z+.68],cyan,.3);
      for(const z of [7.4,8.5])lineTo(c,[8.2,z-.24,8.9,z+.31,9.6,z-.24],cyan,.3);
      c.restore();
    }
    for(let i=-7;i<=7;i++)lineTo(c,[i*5*m,-340,i*5*m,340],'#b6d7e00d');
    for(let i=-10;i<=10;i++)lineTo(c,[-262,i*5*m,262,i*5*m],'#b6d7e00d');
    // Enamel street labels are always upright, including for the other crew.
    for(const s of [-1,1]){
      for(const e of [-1,1]){
        const market=e===-side, ink=market?amber:cyan,x=e*121;
        c.save();c.translate(x,s*26.6*m);c.rotate(e*Math.PI/2);
        label(c,market?'MARKET':'HIGH WALK',0,0,15,ink,'center',true);c.restore();
      }
      const ink=s<0?red:lime;
      label(c,s<0?'THEIR SHOP':'OUR SHOP',0,s*316,17,ink,'center',true);
      lineTo(c,[-25,s*299,0,s*292,25,s*299],ink,2);
    }
    lineTo(c,[74,0,133,0,145,-11,156,-11],paper,1.5);
    label(c,'JUNCTION',163,-11,17,paper,'left',true);
    // Tiny printed stop and lane marks on the cross street.
    lineTo(c,[-228,13,-126,13],gray,1);
    label(c,'N69   /   BUS LANE',-228,-4,15,gray);
    for(const s of [-1,1]){
      lineTo(c,[262*s,-340,262*s,340],line,2);
      for(let z=-45;z<=45;z+=5){
        const n=z%10===0?10:5;
        lineTo(c,[262*s,z*m,(262-n)*s,z*m],'#627985');
      }
    }
    c.restore();
  }
  function printSheet(c){
    c.lineJoin='round';c.lineCap='round';
    rect(c,0,0,W0,H0,coal);
    printStreet(c);
    // A borough street plate, with a red postcode and screen-printed edges.
    c.save();c.translate(23,30);c.rotate(-.035);
    rect(c,0,0,211,90,paper);
    c.lineWidth=2;c.strokeStyle=coal;c.strokeRect(4,4,203,82);
    label(c,trolley?'PUSH THE TROLLEY':'TAKE THE ENDS',14,20,15,coal);
    label(c,'SE69',195,20,15,'#bb372a','right',true);
    lineTo(c,[14,32,197,32],coal,1.4);
    label(c,'DODGY LANE',105,58,36,coal,'center',true);
    c.restore();
    for(const y of [146,332,427])rect(c,26,y,204,1,line);
    label(c,'TIED FOR '+TIE_TIME+' SECONDS?',26,359,19,paper,'left',true);
    label(c,'Closest to the centre wins',26,387,18,gray,'left',false,206);
    label(c,'the tie unless radio is on.',26,408,18,gray,'left',false,206);
    label(c,'MAP KEY',26,453,19,paper,'left',true);
    const keys=['Your crew',trolley?'Trolley':'Capture zone','Main route','Hard cover','Low cover'];
    for(const [i,key] of keys.entries()){
      const y=484+i*28;
      if(i===0)disk(c,39,y,6,lime,coal,1);
      if(i===1){
        if(trolley)cartMark(c,39,y,gold);else disk(c,39,y,10,'#ffc0001a',gold,2.5);
      }
      if(i===2){
        lineTo(c,[28,y,50,y],'#899ca9',4.5);
        c.setLineDash([6,6]);lineTo(c,[28,y,50,y],paper,3);c.setLineDash([]);
      }
      if(i>2)cover(c,29,y-6,20,12,i===4);
      label(c,key,66,y,18,gray);
    }
    const y=625;
    lineTo(c,[26,y-7,26,y,26+m*10,y,26+m*10,y-7],gray,2);
    rect(c,26+m*5,y-5,1,5,gray);
    label(c,'10 m',26+m*5,y+18,15,gray,'center');
    const x=809;
    label(c,'SIDE STREETS',x,53,32,paper,'left',true);
    rect(c,x,83,203,1,line);
    const rows=[
      [118,'PIRATE RADIO',gold,'Hold the pad for 1s. Win ties','and push faster for '+RADIO_DURATION+'s.'],
      [255,'FIZZ',cyan,'Grab a can to heal up','and recharge Q instantly.'],
      [372,'MARKET',amber,'Slip behind the stalls.','Exit beside the shop.'],
      [489,'HIGH WALK',cyan,'Jump twice to climb.','Drop into the ring.']
    ];
    for(const [i,[y,title,ink,s1,s2]] of rows.entries()){
      c.save();c.translate(x,y-14);
      if(i===0)radioMark(c,12,14,15,ink);
      else if(i===1)fizzMark(c,12,14,15,ink);
      else if(i===2){
        for(let j=0;j<4;j++){
          rect(c,j*7,2,5,9,ink);
          disk(c,j*7+2.5,11,2.5,ink);
        }
        lineTo(c,[3,17,3,25,23,25,23,17],ink,3);
      }else{
        lineTo(c,[0,25,8,25,8,17,16,17,16,9,24,9,24,1],ink,3.6);
      }
      c.restore();
      label(c,title,x+39,y,23,ink,'left',true,164);
      label(c,s1,x,y+32,18,white,'left',false,203);
      label(c,s2,x,y+54,18,white,'left',false,203);
      rect(c,x,y+(i?82:106),203,1,line);
    }
    label(c,'Release',x,604,19,gray);
    rect(c,x+62,589,43,29,paper);label(c,'TAB',x+83,604,16,coal,'center');
    label(c,'to close',x+115,604,19,gray);
    disk(c,x+4,635,4,red);
    label(c,'MATCH STILL LIVE',x+16,635,16,gray);
    c.strokeStyle=line;c.lineWidth=2;c.strokeRect(1,1,W0-2,H0-2);
  }
  if(!endsPlanCache||endsPlanCache.width!==panelW||endsPlanCache.height!==panelH||endsPlanCache.mode!==G.mode||
     endsPlanCache.round!==APP.round||endsPlanCache.team!==MT||endsPlanCache.panes!==panes){
    const layer=mkCanvas(panelW,panelH);
    const c=layer.getContext('2d');
    c.scale(scale,scale);printSheet(c);
    endsPlanCache={layer,width:panelW,height:panelH,round:APP.round,team:MT,panes,mode:G.mode};
  }
  ctx.save();
  ctx.clearRect(0,0,w,h);
  rect(ctx,0,0,w,h,'#020b14ab');
  ctx.drawImage(endsPlanCache.layer,px,py);
  ctx.translate(px,py);ctx.scale(scale,scale);
  ctx.lineCap='round';ctx.lineJoin='round';
  const title=trolley?(G.sudden?'PUSH 4 METRES':'PUSH THE TROLLEY'):
    defend?'DEFEND OUR SHOP':shop?'TAKE THEIR SHOP':G.sudden?'HOLD 3 SECONDS':'TAKE THE JUNCTION';
  const clock=Math.max(0,Math.ceil((shop?Math.min(route.until,STREET_LIMIT):STREET_LIMIT)-G.time));
  const surge=trolley && route.breakout && !G.sudden;
  label(ctx,shop?'PUSH ENDS IN':surge?'BREAKAWAY':'OBJECTIVE',26,174,17,surge?gold:gray);
  label(ctx,G.sudden?'OT':Math.floor(clock/60)+':'+String(clock%60).padStart(2,'0'),227,174,18,paper,'right');
  label(ctx,title,26,209,24,col,'left',true,206);
  if(trolley){
    // The track is longer than the separation of the shops. Match the
    // HUD by measuring travel around the bends, from our crew's end.
    const goal=G.sudden?4:cartMetres(SHOP_Z), pos=side*cartMetres(route.cart);
    const end=Math.round(goal), gap=clamp(Math.round(pos),1-end,end-1);
    const progress=clamp(.5-pos/(2*goal),0,1);
    const ink=zone.owner<0?gold:zone.owner===MT?lime:red;
    label(ctx,G.sudden?'OUR LINE':'OUR SHOP',26,250,16,lime);
    label(ctx,G.sudden?'THEIR LINE':'THEIR SHOP',227,250,16,red,'right');
    rect(ctx,26,277,201,4,line);
    rect(ctx,126,272,1.5,14,gray);
    cartMark(ctx,26+201*progress,279,ink);
    label(ctx,(end-gap)+' m',26,310,20,white);
    label(ctx,(end+gap)+' m',227,310,20,white,'right');
  }else for(const t of [MT,1-MT]){
    const y=t===MT?249:291;
    if(shop&&route.attack!==t){
      label(ctx,defend?'Keep them out of the ring':'Stay in the ring to capture',26,y,18,gray,'left',false,204);continue;
    }
    const fill=clamp(route.progress[t]/(shop?SHOP_SECONDS:G.sudden?3:MID_SECONDS),0,1);
    const ink=t===MT?lime:red;
    label(ctx,t===MT?'US':'THEM',26,y,16,ink);
    label(ctx,Math.floor(100*fill+.00001)+'%',227,y,17,ink,'right');
    rect(ctx,26,y+13,201,5,line);rect(ctx,26,y+13,201*fill,5,ink);
  }
  const onAir=radio.team>=0 && G.time<radio.until;
  const ready=G.time>=radio.ready && !onAir;
  const mark=onAir?(radio.team===MT?lime:red):ready?gold:gray;
  const status=onAir?(radio.team===MT?'OUR CREW':'THEIR CREW')+' ON AIR':
    ready?(radio.taking<0?'PAD READY':'TUNING IN'):'NEXT BROADCAST';
  const seconds=Math.ceil((onAir?radio.until:radio.ready)-G.time);
  disk(ctx,814,201,4,mark);label(ctx,status,827,201,16,mark);
  if(seconds>0)label(ctx,seconds+'s',1012,201,17,mark,'right');
  else if(ready && radio.taking>=0)label(ctx,Math.floor(100*radio.progress)+'%',1012,201,17,mark,'right');
  ctx.translate(W0/2,H0/2);
  // The regular bus warning is behind the paper while Tab is held.
  if(G.busT<=3.25 || G.chaos==='bus'){
    ctx.save();
    const lane=(G.chaos==='bus'?1:-1)*G.busDir*side*1.2*m;
    rect(ctx,-261,lane-10,522,20,'#ff8d163f');
    hatching(ctx,-261,lane-10,522,20,'#ffc43399',10);
    rect(ctx,-235,-18,127,29,coal);
    label(ctx,'N69 INCOMING',-225,-3,17,amber,'left',true);
    ctx.restore();
  }
  const zx=zone.x*side*m,zy=zone.z*side*m;
  disk(ctx,zx,zy,m*zone.r,col+'16',col,3.1);
  disk(ctx,zx,zy,m*zone.r+4+Math.sin(G.time*3),null,col+'66',1.5);
  if(trolley)cartMark(ctx,zx,zy,col);
  for(let i=0;i<FIZZ_PADS.length;i++){
    const pad=FIZZ_PADS[i],available=G.time>=route.fizz[i];
    fizzMark(ctx,side*m*pad.x,side*m*pad.z,available?11:7,available?cyan:'#688391');
  }
  for(let i=0;i<RADIO_PADS.length;i++){
    const pad=RADIO_PADS[i],x=side*m*pad.x,y=side*m*pad.z;
    const live=ready && i===radio.site;
    if(live){
      disk(ctx,x,y,18.5+1.5*Math.sin(G.time*4),null,gold+'bb',2.5);
      if(radio.progress>0 && radio.taking>=0){
        ctx.beginPath();ctx.arc(x,y,18,-Math.PI/2,TAU*radio.progress-Math.PI/2);
        ctx.strokeStyle=radio.taking===MT?lime:red;ctx.lineWidth=4;ctx.stroke();
      }
    }
    radioMark(ctx,x,y,live?14:10,live?gold:'#688391');
  }
  for(const h of G.heroes){
    if(h.team!==MT || !h.alive || h===G.player)continue;
    disk(ctx,clamp(h.x*m*side,-255,255),clamp(h.z*m*side,-333,333),6,lime,coal,2.5);
  }
  const u=G.player;
  const ux=clamp(u.x*side*m,-240,240),uy=clamp(u.z*side*m,-320,320);
  ctx.translate(ux,uy);
  if(u.alive) {
    ctx.save();ctx.rotate(Math.atan2(side*Math.sin(CAM.yaw),-side*Math.cos(CAM.yaw)));
    ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,51,-Math.PI*.65,-Math.PI*.35);
    ctx.closePath();ctx.fillStyle='#e2ff4566';ctx.fill();
    ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(10,10);ctx.lineTo(0,5);ctx.lineTo(-10,10);ctx.closePath();
    ctx.strokeStyle=coal;ctx.lineWidth=6;ctx.lineJoin='round';ctx.stroke();
    ctx.fillStyle=white;ctx.fill();ctx.restore();
  } else disk(ctx,0,0,7,coal,white,2);
  // Put the label behind the arrow so it doesn't cover the next turn.
  const y=Math.abs(uy)>291?(uy<0?28:-28):side*Math.cos(CAM.yaw)>0?-28:28;
  const pin=u.alive?'YOU':'BACK IN '+Math.max(1,Math.ceil(u.respawnT))+'s';
  const half=u.alive?19:38;
  rect(ctx,-half,y-10,half*2,20,coal);
  label(ctx,pin,0,y,16,white,'center');
  ctx.restore();
}
