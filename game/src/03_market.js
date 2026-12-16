// The covered market is a dogleg between the junction and each shop.
// Geometry, painted brick, shutters and route lights are shared by both ends.
function marketAtlas() {
  const sheet=mkCanvas(1024,1024), a=sheet.getContext('2d');
  const box=(...args)=>artBox(a,...args);
  const text=(str,x,y,size,ink,font=FONT_D)=>{
    a.font=size+'px '+font; a.textAlign='center'; a.textBaseline='middle';
    a.fillStyle=ink; a.fillText(str,x,y);
  };
  let seed=1583;
  const roll=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
  // A black enamel sign with the market's rising sun and riveted brass edges.
  artFade(a,0,0,1024,248,'#282533','#110f1a');
  for(const y of [12,225]) {
    box('#df8225',11,y,1002,8);box('#ffe7b0',11,y+2,1002,2);
    for(let j=28;j<=1000;j+=78)box('#3f2a20',j,y+2,4,4);
  }
  for(const x of [108,916]) {
    a.save();a.translate(x,131);
    for(let i=-4;i<=4;i++){
      a.save();a.rotate(.31*i);
      box('#ffad31',-3,-74,6,i%2?24:34);a.restore();
    }
    a.fillStyle='#ffbf42';a.beginPath();a.arc(0,0,27,Math.PI,2*Math.PI);a.fill();
    for(let i=0;i<3;i++)box('#fd922a',-43+8*i,9+11*i,86-16*i,5);
    a.restore();
  }
  a.shadowColor='#ff8400';a.shadowBlur=15;
  text('MARKET',512,125,189,'#ffac31','Anton');
  a.shadowBlur=0;
  text('MARKET',512,120,189,'#ffebad','Anton');
  // Rolled steel with faded tags and rivets at each end of the slats.
  for(let y=256;y<640;y+=16) {
    artFade(a,0,y,500,16,'#55576a','#28303d');
    box('#131d27',0,y,500,2);box('#9a9894',0,y+2,500,1);
    for(const x of [20,480])box('#151826',x,y+6,3,3);
  }
  artPool(a,250,252,310,292,'#f7841c8d');
  artFade(a,0,538,500,102,'#05051400','#02050ad7');
  // Give each trader a different rolled shutter. Reuse the unpainted ribs.
  const booths=mkCanvas(512,768), q=booths.getContext('2d');
  for(let n=0;n<2;n++){
    const y=n*384;
    q.drawImage(sheet,0,256,500,384,0,y,512,384);
    artBox(q,n?'#05402d3e':'#56182143',0,y,512,384);
    for(let i=0;i<330;i++) artBox(q,'#e3bd7a45',roll()*512,y+roll()*348,1.5,roll()*32);
    q.save();q.translate(256,y+195);q.globalAlpha=.56;
    q.strokeStyle='#e7d8b8';q.lineWidth=6;
    if(n){
      // Halved orange with a spray of leaves.
      q.beginPath();q.arc(0,2,69,0,Math.PI);q.closePath();q.stroke();
      for(let j=1;j<6;j++){
        q.beginPath();q.moveTo(0,2);q.lineTo(58*Math.cos(j*Math.PI/6),2+58*Math.sin(j*Math.PI/6));q.stroke();
      }
      for(const k of [-1,1]) {
        q.beginPath();q.ellipse(30*k,-39,34,13,-k*.51,0,TAU);q.stroke();
      }
    } else {
      // A barber's pole.
      q.rotate(.26);
      q.beginPath();q.rect(-35,-75,70,150);q.clip();
      for(let j=-5;j<=4;j++) {
        q.fillStyle=j%2?'#f8cc8a':'#c34138';
        q.beginPath();q.moveTo(-42,j*28+20);q.lineTo(42,j*28-20);
        q.lineTo(42,j*28+8);q.lineTo(-42,j*28+48);q.fill();
      }
    }
    q.restore();
    for(let j=0;j<384;j+=16)artBox(q,'#10132470',0,y+j,512,2);
  }
  const secondary=new THREE.MeshBasicMaterial({map:texFrom(booths)});
  a.save();a.translate(233,507);a.rotate(-.21);a.globalAlpha=.68;
  text('SE69',2,3,96,'#121220',FONT_M); text('SE69',0,0,96,'#d8d3b2',FONT_M);a.restore();
  // Hand-bonded brick wall and tile kick plate.
  box('#4d4145',514,256,510,384);
  for(let row=0;row<19;row++)for(let col=-1;col<10;col++){
    const x=516+col*53+25*(row%2),y=256+row*20;
    if(x<514) continue;
    box(['#734537','#60392d','#694137','#553534','#68312d'][Math.floor(5*roll())],x,y,51,18);
    box('#f8b98235',x,y,49,1); box('#21172a92',x,y+16,50,2);
  }
  artPool(a,765,280,273,298,'#faa12373');
  artFade(a,514,450,510,190,'#07092200','#141221d5');
  for(let y=560;y<640;y+=20)for(let x=514;x<1024;x+=28) {
    box('#20353b',x,y,27,19);box('#98a1a344',x,y,27,1);
  }
  // Three permanent trader fascias, plus a peeling gig poster.
  for(const [i,name] of ['SOLE TRADER','CURL UP & DYE','ON THE RIND'].entries()) {
    const y=650+122*i;
    box(['#123544','#8f2e29','#295037'][i],0,y,730,118);
    box('#efd6a9',0,y+9,730,3);box('#efd6a9',0,y+106,730,3);
    for(const x of [59,668]){
      a.save();a.translate(x,y+59);a.rotate(Math.PI/4);box('#fbcc76',-12,-12,24,24);a.restore();
    }
    text(name,365,y+61,70,'#ffdfac',FONT_S);
  }
  box('#e09334',742,650,282,374);
  for(let i=0;i<14;i++) {
    a.save();a.translate(885,769);a.rotate(TAU*i/14);box('#1c1821',-10,0,20,104);a.restore();
  }
  text('BASS',882,778,85,'#ffdf73','Anton');
  text('NIGHT',882,928,89,'#161526','Anton');
  text('FRI   /   FREE ENTRY',882,996,24,'#171521',FONT_D);
  for(let i=0;i<12300;i++)box(roll()<.5?'#0e050a43':'#fffbbc28',1024*roll(),1024*roll(),roll()*2.2+1,roll()*2+1);
  const mat=new THREE.MeshBasicMaterial({map:texFrom(sheet)});
  // Two shared atlases batch the signs, posters and shutters.
  return (parent,kind,w,h,x,y,z,yaw=0)=>{
    const [l,t,r,b]={
      pole:[6,5,1018,505],orange:[6,518,1018,1014],
      market:[6,6,1018,239], shutter:[3,260,497,636], brick:[518,260,1020,635],
      fish:[3,652,726,764],barber:[3,774,726,886],fruit:[3,896,726,1008],poster:[747,655,1020,1019]
    }[kind];
    const g=GEO.plane.clone(), uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,lerp(l,r,uv.getX(i))/1024,1-lerp(b,t,uv.getY(i))/1024);
    const p=new THREE.Mesh(g,kind==='pole'||kind==='orange'?secondary:mat);
    p.scale.set(w,h,1);p.position.set(x,y,z);p.rotation.y=yaw;parent.add(p);
    return p;
  };
}

// Inside the arcade, pool the light on the worn paving rather than lighting
// every prop independently. Reflections track the viewer as they turn a corner.
function marketPaving() {
  const c=mkCanvas(384,1472),a=c.getContext('2d');
  artBox(a,'#17161e',0,0,384,1472);
  for(let i=0;i<46;i++)for(let j=0;j<8;j++){
    const x=j*48,y=i*32,g=53+((i*37^j*211)%14);
    artBox(a,'rgb('+g+','+(g+2)+','+(g+11)+')',x+1,y+1,47,31);
    artBox(a,'#f9cbaa4f',x+1,y+1,47,1);
  }
  for(const x of [0,365]) {
    artBox(a,'#211a1d',x,0,19,1472);
    for(let y=0;y<1472;y+=8)artBox(a,'#40393a',x,y,17,3);
  }
  for(const [x,z] of [[-13.05,19.9],[-12.15,24.1],[-14.67,29.65],[-12.2,33.45],[-12.4,37.4]])
    artPool(a,(x+16)*64,(z-17)*64,195,202,'#ffa7366d');
  // Baked contact shadows under the shuttered stalls and wall piers.
  for(const [x,z,w,d] of [[-16,22.8,2.8,2.45],[-13.4,28.2,3.4,2.55],[-10.9,22.4,.9,3.2],[-11,35,1,5],[-16,39.5,6,.5]]) {
    const u=(x+16)*64,v=(z-17)*64;
    a.shadowColor='#030513';a.shadowBlur=42;
    artBox(a,'#04030c',u,v,w*64,d*64);
    a.shadowBlur=16;artBox(a,'#070614',u,v,w*64,d*64);
    a.shadowBlur=0;
  }
  // Worn yellow edging around the two public entrances.
  for(const [z,h] of [[17.7,4.55],[30.86,4.1]])for(let i=0;i<2;i++)
    artBox(a,'#bd873c',342+i*9,64*(z-17),4,64*h);
  speckle(a,0,0,384,1472,16500,['#161824','#151923','#e5c393'],.38,2);
  const mat=new THREE.MeshLambertMaterial({map:texFrom(c)});
  mat.customProgramCacheKey=()=> 'arcadeTiles';
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{arcadeNoise:{value:W.water},arcadePower:W.power,arcadeFrost:W.frost});
    s.vertexShader='varying vec3 tilePos;\n'+s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\ntilePos=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader='varying vec3 tilePos; uniform sampler2D arcadeNoise; uniform float arcadePower,arcadeFrost;\n'+
      s.fragmentShader.replace('#include <opaque_fragment>', `
        vec2 delta=tilePos.xz-cameraPosition.xz;
        float eye=max(.35,cameraPosition.y);
        vec3 wet=texture2D(arcadeNoise,tilePos.xz*.32).rgb;
        vec2 reflected=tilePos.xz+delta*(3.5/eye)+(wet.gb-.5)*1.35;
        float field=abs(reflected.y);
        vec2 nearLamp=vec2(reflected.x+12.9,mod(field-17.6,4.5)-2.25);
        float strip=exp(-dot(nearLamp,nearLamp)*.55);
        float gloss=smoothstep(.28,.72,wet.r)*smoothstep(15.,18.,field)*(1.-smoothstep(38.,41.,field));
        vec3 glow=vec3(.98,.43,.12)*gloss*strip*arcadePower;
        outgoingLight += diffuseColor.rgb*(.83+glow*3.)*arcadePower+glow*.37;
        outgoingLight += vec3(.05,.16,.23)*arcadeFrost;
        #include <opaque_fragment>
      `);
  };
  return mat;
}

function buildMarket(stat,solid) {
  const paint=marketAtlas(), tiles=marketPaving();
  const gold=MB(0xffb036), bulb=MB(0xffdfa2), iron=0x172331, brass=0xb06e36, trim=0x36474c;
  const glow=paradeSpill(1,1).material;
  glow.color.setHex(0xff9c30);glow.opacity=.21;
  const face=Math.PI/2;
  // Local front faces +Z. The elliptical vault has a recessed bronze band,
  // an overhead steel reveal, and a single amber tube around its inside.
  function arch(x,z,yaw,w,named) {
    const g=grp(), outer=[], rise=Math.min(1.21,w*.3);
    g.position.set(x,0,z);g.rotation.y=yaw;stat.add(g);
    const point=t=>[Math.sin(t)*w*.5,3.33+rise*Math.cos(t)];
    for(let i=0;i<20;i++){
      const [x0,y0]=point(Math.PI*(i/20-.5)),[x1,y1]=point(Math.PI*((i+1)/20-.5));
      outer.push(x0,y0,0,x1,y1,0,x1,5,0, x1,5,0,x0,5,0,x0,y0,0);
      const len=hyp(x1-x0,y1-y0)+.012;
      for(const [lift,depth,h,ink] of [[.08,-.175,.22,brass],[.025,.017,.046,gold]]){
        const rim=B(len,h,depth<0?.37:.032,ink,(x0+x1)*.5,(y0+y1)*.5+lift,depth);
        rim.rotation.z=Math.atan2(y1-y0,x1-x0);g.add(rim);
      }
    }
    const vault=new THREE.BufferGeometry();
    vault.setAttribute('position',new THREE.Float32BufferAttribute(outer,3));vault.computeVertexNormals();
    g.add(new THREE.Mesh(vault,M(iron)), B(w,1.5,.43,iron,0,5.75,-.21),
      B(w,.13,.56,brass,0,6.38,-.12),B(w,.035,.2,gold,0,4.98,-.085));
    for(const dir of [-1,1]){
      const xx=dir*(w*.5-.015);
      g.add(B(.124,3.34,.4,brass,xx,1.67,-.17),
        B(.042,3.22,.025,gold,xx,1.74,.045),
        B(.19,.23,.54,trim,xx,.115,-.17),
        B(.24,.148,.5,brass,xx,3.32,-.17));
    }
    if(named){
      const width=Math.min(w-.18,4.34);
      g.add(B(width+.15,1.14,.2,brass,0,5.59,.05));
      paint(g,'market',width,1.05,0,5.59,.155);
      g.add(PL(width*1.56,2.28,glow,0,5.59,.171));
    }else{
      for(let i=-3;i<=3;i++)g.add(B(.11,.13,.03,bulb,i*w/8,5.59,.02));
    }
  }

  for(const sign of [1,-1]){
    const Z=z=>sign*z, out=sign>0?Math.PI:0;
    const box=(x,z,w,d,h,ink)=>{
      solid(x,Z(z),w,d,h);
      stat.add(B(w,h,d,ink,x,h*.5,Z(z)));
    };
    const floor=PL(6,23,tiles,-13,.036,Z(28.5));
    floor.rotation.x=-face;
    if(sign<0){
      floor.geometry=GEO.plane.clone();
      const u=floor.geometry.attributes.uv;
      for(let i=0;i<u.count;i++) u.setY(i,1-u.getY(i));
    }
    stat.add(floor);
    // End wall and a street-facing line of piers. Leave a short exit between
    // the two main arches to let a player swap routes halfway through.
    box(-13,39.75,6,.5,6.5,iron);
    box(-10.33,17.31,.66,.62,6.5,iron);
    box(-10.45,24,.9,3.2,6.5,iron);
    box(-10.50,37.25,1,4.5,6.5,iron);
    box(-11.7,29.475,3.4,2.55,6.5,iron);
    box(-14.60,24.025,2.8,2.45,6.5,iron);
    arch(-13.33,Z(16.985),out,5.34,true);
    arch(-9.984,Z(20.01),face,4.78,true);
    arch(-9.984,Z(26.9),face,2.6,false);
    arch(-9.984,Z(32.875),face,4.25,true);
    const stall=(x,z,angle,w,kind)=>{
      const wall=grp();wall.position.set(x,0,Z(z));wall.rotation.y=angle;stat.add(wall);
      paint(wall,'brick',w,3.5,0,4.74,.003);
      paint(wall,kind==='fish'?'shutter':kind==='fruit'?'orange':'pole',w-.14,2.73,0,1.42,.012);
      paint(wall,kind,w-.04,.56,0,3.145,.055);
      wall.add(B(w,.16,.26,trim,0,2.79,.02),B(w,.09,.19,brass,0,.082,.013),
        B(w-.2,.029,.032,bulb,0,2.728,.161),B(w,.09,.47,trim,0,3.5,.078));
      for(const dir of [-1,1])wall.add(B(.1,3.5,.16,iron,dir*(w*.5-.05),1.75,.043));
    };
    stall(-9.991,24,face,3.2,'barber');
    stall(-9.991,29.475,face,2.55,'fish');
    stall(-9.991,37.25,face,4.5,'fruit');
    stall(-14.6,22.792,out,2.8,'fish');
    stall(-14.6,25.258,out+Math.PI,2.8,'fish');
    stall(-11.7,28.19,out,3.4,'fruit');
    stall(-11.7,30.76,out+Math.PI,3.4,'fruit');
    stall(-13.0,39.49,out,5.92,'barber');
    // Roll-down booths along the back become the second corner of the dogleg.
    for(let j=0;j<6;j++){
      const z=18.875+3.75*j;
      paint(stat,'brick',3.75,4.32,-15.979,2.16,Z(z),face);
      if(j!==2 && j!==3)stall(-15.951,z,face,3.7,['barber','fruit',null,null,'barber','fish'][j]);
    }
    for(const [x,z,dir,w] of [[-10.912,24,-1,3.2],[-13.41,29.475,-1,2.55],[-13.19,24.025,1,2.45],[-11.01,37.25,-1,4.5]]){
      paint(stat,'brick',w,4.55,x,2.275,Z(z),dir*face);
      if(dir>0 || z>35)paint(stat,'poster',.72,.96,x+.015*dir,1.68,Z(z+.27),dir*face).rotation.z=-.04;
      for(const edge of [-1,1])stat.add(B(.062,4.22,.08,brass,x,2.11,Z(z+edge*(w/2-.04))));
    }
    // Recessed amber kick lights mark the two turns through the stalls.
    for(const [x,z,d] of [[-13.16,24.025,2.32],[-13.44,29.475,2.38],[-10.94,24,3.05],[-11.04,37.2,4.2]]) {
      stat.add(B(.055,.035,d,gold,x,.31,Z(z)));
    }
    // Metal ceiling, exposed conduits, and a row of pendant lamps.
    stat.add(B(6,.14,22.5,0x29303a,-13,4.94,Z(28.25)));
    for(const x of [-14.54,-14.33,-11.84])stat.add(B(.106,.11,22.24,brass,x,4.83,Z(28.41)));
    for(const [x,z] of [[-13,19.85],[-12.06,24.35],[-14.62,28.85],[-12.7,33.35],[-13,37.85]]){
      stat.add(B(6,.16,.17,trim,-13,4.69,Z(z)),CY(.028,.83,iron,x,4.28,Z(z)),
        CY(.11,.2,brass,x,3.92,Z(z)),CO(.37,.28,iron,x,3.79,Z(z)),
        CY(.345,.043,bulb,x,3.65,Z(z)),SP(.102,bulb,x,3.612,Z(z)));
      // Crossed cards keep the warm falloff visible around corners.
      for(const rot of [0,face,Math.PI,face*3]){
        const p=PL(2.4,2,glow,x,3.62,Z(z));p.rotation.y=rot;stat.add(p);
      }
    }
    for(const z of [19.9,26.9,32.85]) {
      const p=PL(6.1,4.3,glow,-9.75,.048,Z(z));p.rotation.x=-face;stat.add(p);
    }
  }
}
