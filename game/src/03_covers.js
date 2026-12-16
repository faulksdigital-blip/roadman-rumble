// Take the Ends. Small mobile kitchens break the sightline across the box
// junction. The gap between each trailer and its low roadblock is walkable.
// One sheet carries the light boxes, hatch recesses and contractor markings.
function buildJunctionCover(stat, solid) {
  const art=mkCanvas(1024,1024), g=art.getContext('2d');
  const print=new THREE.MeshBasicMaterial({map:texFrom(art)});
  const ink=0x161923, tin=0x92999f, alloy=0xd3d0c8, tyre=0x101216;
  const warm=MB(0xffd886), amber=MB(0xff9e25);
  function decal(group,rect,w,h,x,y,z,rot=0,mat=print) {
    const [a,b,c,d]=rect, geometry=GEO.plane.clone(), uv=geometry.attributes.uv;
    for(let i=0;i<4;i++) {
      const u=(a+1+(c-2)*uv.getX(i))/1024;
      const v=1-(b+d-1-(d-2)*uv.getY(i))/1024;
      uv.setXY(i,u,v);
    }
    const plane=new THREE.Mesh(geometry,mat);
    plane.position.set(x,y,z);plane.scale.set(w,h,1);plane.rotation.y=rot;group.add(plane);
    return plane;
  }
  function text(x,y,w,size,str,col,font='Anton, '+FONT_D){
    fitFont(g,str,w,size,font);g.textAlign='center';g.textBaseline='middle';g.fillStyle=col;g.fillText(str,x,y,w);
  }
  function silhouette(col,outline){
    g.fillStyle=col;g.fill(new Path2D(outline));
  }
  function checker(y,n,w,col,alt){
    for(let i=0;i<n;i++)for(let row=0;row<2;row++)
      artBox(g,(i+row)%2?col:alt,i*w,y+w*row,w,w);
  }
  // Hand-painted chicken leg and doner emblems on backlit enamel.
  const menus=[['WING IT','HOT WINGS','FRIES','GRAVY','#aa2123','#5d131e',0x91232d],
               ['KEBABYLON','DÖNER','SHISH','FALAFEL','#116359','#0c2834',0x11544c]];
  for(let i=0;i<2;i++) {
    const [title,a,b,c,color,rim]=menus[i];
    g.save();g.translate(0,i*128);
    artFade(g,0,0,1024,120,color,rim);
    for(let k=0;k<5;k++)artPool(g,k*220+70,34,140,90,'#ffb75352');
    for(const y of [6,109])artBox(g,'#ffe6a4',0,y,1024,3);
    for(const side of [-1,1]){
      g.save();g.translate(512+side*407,59);g.scale(-side,1);
      g.fillStyle='#fff0ca';g.beginPath();g.arc(0,0,42,0,TAU);g.fill();
      if(i===0) {
        silhouette('#631521','M-25 16 L-10 4 Q-10 -24 16 -26 C43 -26 30 20 -3 12 L-14 24 Q-16 37 -25 27 Q-37 25 -25 16');
        silhouette('#ee721c','M-5 8 Q-5 -20 17 -21 C35 -21 24 14 -5 8');
        silhouette('#fff09d','M-3 -5 Q7 -23 18 -18 Q7 -16 -3 -5');
      }else{
        artBox(g,'#14232b',-2,-35,4,69);
        for(let j=0;j<6;j++) {
          const w=25-j*2;artBox(g,j%2?'#6c2015':'#ef7416',-w,-24+j*8,w*2,7);
        }
        artBox(g,'#14232b',-20,26,40,4);
      }
      for(let k=0;k<3;k++)artBox(g,'#ffd65b',67+k*11,15,7,-(k+1)*16);
      g.restore();
    }
    g.save();g.translate(512,63);g.transform(1,0,-.13,1,0,0);
    const word=i?title:title+' CHICKEN';
    text(4,6,560,82,word,'#301923');text(0,0,560,82,word,'#fff2cb');
    g.restore();g.restore();
    g.save();g.translate(i*208,256);
    artFade(g,0,0,200,190,'#3c2b29','#191829');
    text(100,29,156,24,'MEAL DEALS','#ffdc77'); artBox(g,'#f3d89289',13,49,174,2);
    for(const [j,item] of [a,b,c].entries()){
      text(65,73+j*41,104,22,item,'#fff6d8',FONT_B);
      text(154,73+j*41,54,21,'£'+(i?7-j:4-j)+'.50','#ffbe63',FONT_B);
    }
    g.restore();
  }
  // A lit galley with steel backsplash, extractor, tiles and small appliances.
  g.save();g.translate(0,464);
  artFade(g,0,0,1024,230,'#452e26','#b47536');
  for(let j=1;j<7;j++)for(let k=-1;k<18;k++)
    artBox(g,'#e2c07358',k*60+((j%2)*30),j*30,58,28);
  for(let j=0;j<4;j++)artPool(g,100+218*j,20,184,207,'#ffc365af');
  for(let i=0;i<18;i++)artBox(g,'#332d28c4',18+i*19,14,11,29);
  artBox(g,'#564840',68,103,283,9);
  for(let i=0;i<13;i++){
    const x=84+i*19;
    artFade(g,x,66,13,36,i%3?'#fff3bc':'#ad5028','#854920');
    artBox(g,'#493431',x,63,13,6);
  }
  artFade(g,568,66,203,170,'#61534a','#2e262b');artBox(g,'#302327',589,79,151,131);
  for(let i=0;i<7;i++)artBox(g,'#f77424',602,94+i*13,125,5);
  artPool(g,667,130,120,117,'#ff7f2455');
  artFade(g,0,0,1024,28,'#201229e5','#27142600');
  artFade(g,0,172,1024,58,'#22142400','#251824ba');
  g.restore();
  const stripes=[432,256,592,190];
  g.save();g.translate(432,256);g.beginPath();g.rect(0,0,592,190);g.clip();
  artBox(g,'#fff286',0,0,592,190);
  for(let i=-3;i<8;i++){
    g.save();g.translate(i*98,0);g.transform(1,0,-.62,1,0,0);
    artBox(g,'#a12828',0,0,49,190);g.restore();
  }
  g.restore();
  g.save();g.translate(0,704);
  artFade(g,0,0,1024,236,'#8e8e86','#5f6065');
  for(let j=0;j<50;j++)artBox(g,'#252c371a',rnd(1024),0,rnd(2,10),rnd(20,200));
  artBox(g,'#edb630',0,2,1024,48);
  for(let k=0;k<18;k++){
    g.save();g.translate(k*62,4);g.transform(1,0,-.54,1,0,0);artBox(g,'#25262c',0,0,29,45);g.restore();
  }
  for(const x of [28,480,983])for(const y of [69,204]){
    g.fillStyle='#3d4248';g.beginPath();g.arc(x,y,8,0,TAU);g.fill();
  }
  text(800,140,252,46,'SE69   •   02','#d6d4c4');
  speckle(g,0,0,1024,236,15300,['#2f3236','#090d14','#ecebdc'],.45,3);
  g.restore();
  checker(955,64,16,'#fff1b6','#291f26');
  speckle(g,0,0,1024,1024,18200,['#302318','#150f13','#f8ebd7'],.14,2);
  print.map.needsUpdate=true;

  const shade=mkCanvas(256,128), sc=shade.getContext('2d');
  sc.filter='blur(11px)';artBox(sc,'#050610ea',24,20,208,88);
  const shadow=new THREE.MeshBasicMaterial({map:texFrom(shade),transparent:true,depthWrite:false});
  const reflection=mkCanvas(256,128), rc=reflection.getContext('2d');
  artPool(rc,128,64,126,64,'#ff8933a0');
  for(let i=0;i<40;i++) rc.clearRect(0,rnd(128),256,rnd(.2,1.5));
  const pool=new THREE.MeshBasicMaterial({map:texFrom(reflection),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  function ground(root,w,d,material,x=0,z=0) {
    const m=PL(w,d,material,x,.065,z);m.rotation.x=-Math.PI/2;root.add(m);
  }
  function kiosk(index) {
    const shell=grp(), paint=menus[index][6], cream=0xe8dec0;
    const lower=grp(
      bodyShell(ink,[[.185,.76,-2.33,2.33],[.265,.95,-2.43,2.43],[.43,.95,-2.43,2.43]]),
      bodyShell(paint,[[.38,.948,-2.39,2.39],[.48,.98,-2.46,2.46],[.891,.98,-2.46,2.46]],.15),
      bodyShell(cream,[[.88,.974,-2.46,2.46],[.94,.97,-2.46,2.46],[1.74,.97,-2.46,2.46],[1.85,.97,-2.45,2.45]],.15),
      bodyShell(ink,[[1.81,1,-2.47,2.47],[2.16,1,-2.47,2.47],[2.22,.93,-2.42,2.42]]),
      bodyShell(tin,[[2.219,.984,-2.454,2.454],[2.261,.95,-2.42,2.42]]),
      B(.65,.083,.89,0x555965,0,2.3,.51));
    lower.rotation.y=Math.PI*.5;
    shell.add(lower);
    for(const s of [-1,1]) {
      for(const z of [-.405,.405]) roadWheel(lower,s*.951,.337,z,.99);
      // The service hatches face each approach. Decorative trim stays
      // behind the collider lip so the player can run right past it.
      const face=grp();
      shell.add(face);face.rotation.y=s===1?0:Math.PI;
      face.add(B(4.61,.389,.05,alloy,0,1.996,.999),
        B(4.414,.79,.032,ink,0,1.365,.969),
        B(4.57,.065,.21,tin,0,.98,.985),
        B(4.57,.022,.06,alloy,0,1.003,1.061),
        B(4.42,.116,.155,paint,0,1.757,1.004),
        B(4.33,.027,.045,warm,0,1.698,1.068),
        B(4.66,.042,.1,0x393736,0,.397,.959));
      decal(face,[0,128*index,1024,120],4.55,.345,0,1.998,1.028);
      decal(face,[0,464,1024,230],3.414,.676,.43,1.351,.993);
      decal(face,[208*index,256,200,190],.79,.68,-1.737,1.352,.998);
      decal(face,[0,955,1024,32],4.47,.109,0,.82,.984);
      for(const x of [-2.17,-1.29,.46,2.17]){
        face.add(B(.053,.692,.055,tin,x,1.36,1.017),B(.018,.69,.024,cream,x+.01,1.36,1.04));
      }
      // The rail and the steel heater sit in front of the printed galley.
      for(let n=0;n<3;n++){
        const x=-1.03+n*.145;
        face.add(CY(.048,.155,n===1?0xffc637:0xce2c13,x,1.085,1.047),
          CO(.032,.075,cream,x,1.195,1.047));
      }
      for (const x of [-.33,.045]) {
        face.add(B(.318,.114,.079,0x574233,x,1.07,1.04),B(.332,.028,.086,tin,x,1.135,1.043));
        for(let i=-1;i<=1;i++){
          const drum=bodyOval(.054,.045,.042,0xee8a35,x+.088*i,1.163,1.047);
          drum.rotation.z=i*.37; face.add(drum);
        }
      }
      face.add(CY(.017,.667,alloy,1.2,1.35,1.047),B(.5,.042,.068,tin,1.2,1.048,1.041));
      if(index) {
        for(let i=0;i<7;i++){
          const cut=CY(.1+i*.011,.068,i%2?0x9a371f:0xca5a29,1.2,1.141+.066*i,1.036);
          cut.scale.z=.114;face.add(cut);
        }
      } else {
        for(let i=-1;i<=1;i++) {
          const bucket=CY(.104,.147,cream,1.2+i*.26,1.145,1.037);
          bucket.scale.z=.1;face.add(bucket,B(.18,.054,.024,paint,1.2+i*.26,1.152,1.086));
        }
      }
      for(const x of [-2.19,2.19]){
        face.add(CY(.042,.31,ink,x,.201,.832),B(.28,.079,.225,tyre,x,.071,.832),
          B(.136,.041,.028,amber,x,.492,.989));
      }
      for(let k=0;k<5;k++) face.add(B(.018,.067,.338,0x45494f,2.46,1.115+.098*k,.114));
      face.add(B(.029,1.346,.66,0x918d84,2.46,1.141,-.449),
        B(.025,1.286,.615,cream,2.48,1.141,-.449),B(.025,.28,.445,ink,2.49,1.478,-.449),
        B(.028,.05,.135,ink,2.49,1.036,-.252));
      for(const z of [-.8,.8])face.add(B(.069,.088,.138,MB(0xf83527),2.458,.537,z));
      ground(shell,5.3,2.56,pool,0,s*1.395);
    }
    ground(shell,6.67,3.25,shadow);
    return shell;
  }
  function roadblock() {
    // Trapezoidal, cast-concrete foot with two forklift slots.
    const g=grp(
      bodyShell(0x686b70,[[.037,.5,-1.685,1.685],[.21,.49,-1.7,1.7],
        [.48,.239,-1.7,1.7],[.97,.235,-1.7,1.7],[1.039,.202,-1.64,1.64]],.078));
    g.rotation.y=Math.PI/2;
    g.add(B(.423,.03,3.204,0xffce37,0,1.04,0));
    for(const s of [-1,1]){
      decal(g,[0,704,1024,236],3.248,.51,s*.243,.721,0,s*Math.PI/2);
      g.add(B(.12,.14,.46,0x202127,.435,.111,s*.91),
        B(.12,.14,.46,0x202127,-.435,.111,s*.91),
        B(.28,.112,.028,0x302d26,0,.866,s*1.7),
        B(.21,.074,.032,amber,0,.875,s*1.707));
      const hoop=TO(.055,ink,0,1.05,s*1.12);
      hoop.rotation.y=Math.PI/2;g.add(hoop);
    }
    ground(g,1.65,4.65,shadow);
    return g;
  }
  function utilities() {
    const van=carModel(0xd6dadc,'van');
    // Replace the removal firm's decals with red/amber contractor markings.
    for(const o of van.children.slice()) if(o.geometry===GEO.plane && o.scale.x>2.5) van.remove(o);
    van.add(B(2.05,.046,.225,ink,0,2.083,.12),
      B(1.244,.026,.204,0x433f39,0,2.106,.12),
      B(.034,.928,.041,ink,0,1.48,-2.47),
      B(1.67,.073,.077,0x0f3953,0,.978,-2.487));
    for(const s of [-1,1]){
      const rear=decal(van,stripes,.842,.352,s*.445,1.25,-2.47,Math.PI);
      if(s<0) {
        const uv=rear.geometry.attributes.uv;
        for(let i=0;i<4;i++) uv.setX(i, (432*2+592)/1024-uv.getX(i));
      }
      van.add(B(.78,.396,.025,ink,s*.435,1.691,-2.454),
        B(.73,.341,.027,autoFinish(0x14212d,.16),s*.435,1.691,-2.462),
        CY(.099,.086,amber,s*.744,2.141,.122),
        B(.013,.184,3.045,0x0f3953,s*.978,1.234,-.894),
        B(.016,.034,2.999,0xe08d27,s*.979,1.36,-.894),
        B(.028,.412,.034,0x444650,s*.975,1.62,-1.603));
      decal(van,stripes,1.262,.382,s*.98,1.602,-.036,s*Math.PI/2);
      for (let j=0;j<5;j++) van.add(B(.022,.043,.771,0x475569,s*.978,1.487+j*.076,-2.005));
    }
    van.scale.set(1.121,.956,.888);
    van.rotation.y=Math.PI;
    ground(van,2.85,6.66,shadow);
    return van;
  }
  function freight() {
    // A pair of blue, ribbed streetworks stores. Separate framing, keeps,
    // piano hinges and lock bars are visible from both end-on approaches.
    const g=grp(), dark=0x122b3a, colour=0x235375, lip=0x486980;
    for(const s of [-1,1]){
      const unit=grp(
        B(2.318,1.97,2.062,dark,0,1.046,0),
        B(2.38,.048,2.122,lip,0,2.056,0));
      unit.position.z=s*1.113;
      if(s<0)unit.rotation.y=Math.PI;
      for (const side of [-1,1]) {
        for (let j=-5;j<=5;j++)unit.add(B(.057,1.841,.123,colour,side*1.174,1.063,j*.174));
        for (const y of [.172,1.983]) {
          unit.add(B(.071,.132,2.129,lip,side*1.165,y,0));
          for(const z of [-1,1])unit.add(B(.12,.185,.174,0x0b1719,side*1.141,y,z));
        }
        for(const z of [-.948,.948])unit.add(B(.092,1.762,.09,0x2e6380,side*1.164,1.057,z));
        const x=side*.577;
        unit.add(B(1.074,1.846,.04,colour,x,1.061,1.047),
          B(.92,1.61,.04,dark,x,1.054,1.059));
        for(let j=0;j<6;j++)unit.add(B(.886,.175,.044,0x244664,x,.417+.254*j,1.067));
        for(const j of [-.314,.314]){
          unit.add(CY(.027,1.75,tin,x+j,1.077,1.103));
          for(const y of [.46,1,1.763]) unit.add(B(.104,.056,.084,lip,x+j,y,1.093));
        }
        unit.add(B(.32,.047,.036,tin,x,1.035,1.103));
        decal(unit,stripes,.386,.147,x,.623,1.095);
      }
      g.add(unit);
    }
    ground(g,3.37,6.04,shadow);
    return g;
  }
  for(const side of [1,-1]){
    const add=(model,x,z,w,d,h)=>{
      model.position.set(side*x,0,side*z);
      stat.add(model);
      solid(side*x,side*z,w,d,h);
    };
    add(kiosk(side===1?0:1),1.9,5.9,5,2.2,2.2);
    add(roadblock(),-5.25,5.9,3.4,1,1.05);
    add(side===1?utilities():freight(),-3.1,14.7,2.42,4.5,2.1);
  }
}
