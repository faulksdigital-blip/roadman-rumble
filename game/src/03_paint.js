// A single road atlas for both halves, sampled by the original rain and
// street-light shader. The central box and both shop forecourts stay clear.
function buildStreetPaint(stat) {
  const width=14.4, length=24, scale=1280/length;
  const c=mkCanvas(768,1280), p=c.getContext('2d');
  let seed=0x4a194;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  p.setTransform(scale,0,0,scale,c.width/2,-6*scale);
  function box(x,z,w,h,col){p.fillStyle=col;p.fillRect(x,z,w,h);}

  // The cut-through joins the old pavements where the road bends away.
  box(-7.2,6,width,length,'#303339');
  for(let i=0;i<40;i++)for(let j=-8;j<8;j++){
    const x=j+.5*(i%2), z=6+i*.6, v=67+Math.floor(rand()*14);
    box(x+.013,z+.013,.974,.574,'rgb('+v+','+(v+2)+','+(v+5)+')');
    box(x+.01,z,.98,.018,'#aab0b431');
    box(x+.01,z+.57,.98,.019,'#0a0b1159');
  }

  // Stroke in metres along the centreline. Rounded joins keep the double
  // yellow lines continuous at the two tightest inside corners.
  const road=new Path2D();
  for(let i=-25;i<=275;i++){
    const z=6+i/10;
    road.lineTo(streetX(Math.max(5,z)),z);
  }
  p.lineJoin='round';
  function strip(w,color,pattern=[]){
    p.setLineDash(pattern);p.lineWidth=w;p.strokeStyle=color;p.stroke(road);
  }
  strip(4.66,'#262831');
  strip(4.6,'#676b70',[.97,.032]);
  strip(4.34,'#919092');
  strip(4.28,'#25252b');
  strip(4.12,'#eeb035');
  strip(3.96,'#2d2c30');
  strip(3.77,'#eeb035');
  strip(3.61,'#303137');
  strip(3.4,'#38393f');
  strip(2.75,'#34353b');
  strip(2.4,'#303137');
  strip(1.78,'#383a40');
  // Wheel tracks and small repairs break up the repeating markings.
  for(let i=0;i<29;i++){
    const z=6+rand()*24;
    p.save();p.translate(streetX(z),z);p.rotate(-Math.atan(streetSlope(z)));
    box(rand()*2.1-1.44,-.7,.28+rand()*.51,.55+rand()*1.4,i%3?'#080a1225':'#f4f6fb09');
    p.restore();
  }
  strip(.114,'#c9c8ba',[1.45,1.74]);
  p.setLineDash([]);
  for(const [x,z] of [[-4.85,9],[4.85,21.5]]){
    p.beginPath();p.arc(x+.7,z,.34,0,TAU);
    p.fillStyle='#15171f';p.fill();p.strokeStyle='#72747a';p.lineWidth=.038;p.stroke();
    for(let i=-2;i<=2;i++)box(x+.68+i*.083,z-.207,.037,.414,'#454856');
    box(x-1.73,z+.93,.35,.56,'#12141c');
    for(let i=0;i<7;i++)box(x-1.71,z+.96+i*.075,.31,.023,'#65666a');
  }
  // Worn paint and asphalt aggregate. All imperfections are baked once.
  p.resetTransform();
  for(let i=0;i<24000;i++){
    const x=rand()*c.width, y=rand()*c.height;
    box(x,y,.65+rand()*2,.75+rand()*2.4,i%4?'#05081647':'#aba59435');
    if(i%13===0)box(x,y,.55+rand()*2,3+rand()*9,'#13171e78');
  }
  const surface=W.laneSurface(texFrom(c));
  for(const s of [1,-1]){
    const plane=PL(width,length,surface,0,.035,18*s);
    plane.rotation.x=-Math.PI/2;
    if(s<0)plane.rotation.z=Math.PI;
    stat.add(plane);
  }
}
