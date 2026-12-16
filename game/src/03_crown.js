// King of the Ends. The goldwork and cut stones are one mesh. Reflected
// bands of sky and shop lights keep the silhouette legible even in a blackout.
function makeKingCrown() {
  const pos = [], style = [], peaks = [], teeth = 6;
  const point = (a,y,r) => [Math.sin(a)*r,y,Math.cos(a)*r];
  function facet(a,b,c,finish) {
    pos.push(...a,...b,...c); style.push(finish,finish,finish);
  }
  function band(a,b,c,d,finish) {
    facet(a,b,c,finish); facet(c,d,a,finish);
  }
  // Rolled lower rims, recessed centre and flared, scalloped points.
  const edges = [];
  for(let i=0;i<=teeth*12;i++) {
    const angle = TAU * i/(teeth*12);
    const t = Math.pow(1-Math.abs(Math.sin(angle*teeth*.5)),1.25);
    const r = 1.09+.24*t, y = .09+.93*t;
    edges.push([
      [.002,-.68],[.89,-.68],[.92,-.78],[1,-.78],[1.07,-.72],
      [1.07,-.655],[1,-.61],[1.02,-.36],[1.09,-.32],[1.09,-.26],
      [1.04,-.22],[r,y-.065],[r+.012,y],[r-.075,y],[.93,-.43],[.002,-.43]
    ].map(([radius,h])=>point(angle,h,radius)));
  }
  const finishes = [4,3,1,2,1,2,0,1,2,1,0,2,1,3,4];
  for(let i=1;i<edges.length;i++) {
    const a=edges[i-1], b=edges[i];
    for(let j=0;j<finishes.length;j++) band(a[j],b[j],b[j+1],a[j+1],finishes[j]);
  }
  for(let k=0;k<teeth;k++) {
    const angle=TAU*k/teeth, tip=point(angle,1,1.33);
    peaks.push(tip);
    // Round gold finials and diamond-cut ruby settings.
    const ball=(i,j)=>{
      const a=TAU*i/8, b=Math.PI*(j/5-.5), r=Math.cos(b)*.113;
      return [tip[0]+r*Math.sin(a),tip[1]+Math.sin(b)*.113,tip[2]+r*Math.cos(a)];
    };
    for(let i=0;i<8;i++) for(let j=0;j<5;j++) {
      band(ball(i,j),ball(i+1,j),ball(i+1,j+1),ball(i,j+1),1);
    }
    const jewel=(k,s,h)=>point(angle+Math.cos(k*Math.PI/2)*.168*s,
      .048+Math.sin(k*Math.PI/2)*.257*s,1.093+h+Math.sin(k*Math.PI/2)*.063*s);
    for(let i=0;i<4;i++) {
      band(jewel(i,1.23,0),jewel(i+1,1.23,0),jewel(i+1,.90,.061),jewel(i,.90,.061),2);
      facet(jewel(i,.91,.061),jewel(i+1,.91,.061),jewel(i,0,.155),5);
    }
    for(let j=0;j<2;j++) {
      const a=angle+j*TAU/(teeth*2);
      const pin=(n)=>point(a+.087*Math.cos(n*TAU/8),-.49+.088*Math.sin(n*TAU/8),1.028);
      for(let i=0;i<8;i++)facet(pin(i),pin(i+1),point(a,-.49,1.093),2);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('finish',new THREE.Float32BufferAttribute(style,1));
  geometry.computeVertexNormals();
  const body = new THREE.Mesh(geometry,new THREE.ShaderMaterial({
    vertexShader:`
      attribute float finish;
      varying vec3 eye, n;
      varying float metal;
      void main() {
        vec4 v=modelViewMatrix*vec4(position,1.);
        n=normalMatrix*normal; metal=finish;
        eye=-v.xyz; gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec3 eye,n;
      varying float metal;
      void main() {
        vec3 norm=normalize(n);
        vec3 r=reflect(-normalize(eye),norm);
        float edge=1.-max(0.,dot(norm,normalize(eye)));
        float stripe=smoothstep(-.2,.12,r.y+.22*r.x);
        float bright=pow(max(0.,dot(r,vec3(-.55,.25,.796))),14.);
        float shine=pow(abs(r.x),8.);
        vec3 gold=mix(vec3(1.,.67,.085),vec3(1.,.887,.32),stripe);
        gold*=.79+.24*cos(9.*r.x+4.*r.y);
        if(metal>.5) gold+=vec3(.11,.13,.13);
        if(metal>1.5) gold=vec3(1.,.825,.23);
        if(metal>2.5) gold=vec3(.57,.237,.026) * (.79+.4*stripe);
        if(metal>3.5) gold=vec3(.31,.065,.021);
        if(metal>4.5) gold=mix(vec3(.56,.021,.045),vec3(1.,.063,.109),stripe);
        float glint=(bright+shine*.62)*step(metal,3.5);
        gl_FragColor=vec4(gold+vec3(.96,.89,.76)*(glint+edge*edge*.52),1.);
      }`
  }));
  // Billboard glints are anchored on the finials, not on screen pixels.
  const p=[], uv=[], phase=[];
  for(let i=-1;i<teeth;i++){
    for(const j of [0,1,2,0,2,3]){
      p.push(...(i<0?[0,0,0]:peaks[i]));
      uv.push(j===0||j===3?-1:1,j<2?-1:1);
      phase.push(i);
    }
  }
  const glints=new THREE.BufferGeometry();
  glints.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  glints.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  glints.setAttribute('seed',new THREE.Float32BufferAttribute(phase,1));
  const flares = new THREE.Mesh(glints,new THREE.ShaderMaterial({
    uniforms:{clockTime:W.laneClock}, transparent:true, depthWrite:false,
    blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute float seed;
      uniform float clockTime;
      varying vec2 v;
      varying float pulse;
      void main(){
        v=uv;
        vec4 centre=modelViewMatrix*vec4(position,1.);
        pulse=seed<0.? -1.:pow(max(0.,cos(clockTime*3.6+seed*2.718)),12.);
        centre.xy+=uv*(seed<0.?3.8:.3+.42*pulse);
        gl_Position=projectionMatrix*centre;
      }`,
    fragmentShader:`
      varying vec2 v;
      varying float pulse;
      void main(){
        float r=dot(v,v);
        float star=pow(max(0.,1.-abs(v.x*v.y)*7.),13.);
        float glow=star*max(0.,1.-r)+exp(-22.*r);
        if(pulse<0.) gl_FragColor=vec4(1.,.53,.1,.43*exp(-4.7*r));
        else gl_FragColor=vec4(1.,.97,.7,.13*glow+.95*pulse*glow);
      }`
  }));
  // A faint halo surrounds the gold, so a point of the crown can be read
  // against an unlit shop or the brightest patch of sky.
  flares.renderOrder=4;
  body.add(flares);
  return body;
}

// Stitch a low translucent curtain and a wide strip on the wet ground into
// one continuous circle. The centre stays clear for actors, trails and loot.
function makeKingRing() {
  const pos=[], uv=[], idx=[];
  const slices=144;
  for(let k=0;k<=slices;k++) {
    const a=k*TAU/slices;
    for(const [r,h] of [[.78,0],[1.17,0],[1,.012],[1,.93]]) {
      pos.push(r*Math.sin(a),h,r*Math.cos(a));
      uv.push(k/slices,h>0?2+h:r);
    }
    if(k===slices) continue;
    for(const i of [k*4,k*4+2]) idx.push(i,i+1,i+4,i+4,i+1,i+5);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); g.setIndex(idx);
  const mat=new THREE.ShaderMaterial({
    uniforms:{ time:W.laneClock, noiseMap:{value:W.water}, tint:{value:new THREE.Color(0xffbf32)}, outside:{value:1} },
    transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
    extensions:{derivatives:true},
    vertexShader:`
      varying vec2 st, ground;
      void main(){
        st=uv;
        vec4 p=modelMatrix*vec4(position,1.);
        ground=p.xz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 st, ground;
      uniform float time,outside;
      uniform vec3 tint;
      uniform sampler2D noiseMap;
      void main(){
        float sweep=.5+.5*sin(37.69911*st.x-time*3.);
        vec3 tone=tint;
        float alpha;
        if(st.y>2.){
          float h=st.y-2.;
          // Rim translucence tapers out before knee height.
          alpha=(.42 + .23*sweep)*pow(max(0.,1.-h),3.);
          alpha+=.11*(1.-smoothstep(.0,.04,abs(h-.22-.05*sweep)));
        }else{
          float d=1.-st.y;
          float edge=abs(d);
          float aa=clamp(fwidth(d)*.68,.0007,.024);
          float core=1.-smoothstep(.009-aa,.009+aa,edge);
          float trim=1.-smoothstep(.003-aa,.003+aa,abs(d-.029));
          float side=abs(fract(st.x*32.+.5)-.5);
          float dash=1.-smoothstep(.375,.414,side);
          float wear=texture2D(noiseMap,ground*.43).g;
          float glow=exp(-24.*edge)*(.34+.63*wear)*(1.-smoothstep(.115,.17,edge));
          // Every arrow points inwards. Stronger on approach than in the ring.
          float chevron=d+.11*side-.089-.016*sin(time*4.);
          float chevs=1.-smoothstep(.006-aa,.008+aa,min(abs(chevron),abs(chevron-.035)));
          chevs*=1.-smoothstep(.27,.31,side);
          alpha=glow+core+trim*dash+chevs*(.15+.57*outside);
          tone=mix(tint,vec3(1.),.32*core + .54*trim*dash + .31*chevs);
        }
        gl_FragColor=vec4(tone,clamp(alpha,0.,1.));
        #include <colorspace_fragment>
      }`
  });
  const ring = new THREE.Mesh(g,mat);
  ring.renderOrder=1;
  return ring;
}

function makeKingArena() {
  const ring=makeKingRing(), crown=makeKingCrown();
  const root=grp(ring,crown);
  G.scene.add(root);
  const lights=G.scene.children.filter(o=>o.isLight).map(o=>[o,o.intensity]);
  const materials = new Set([W.dome.material]);
  W.scenery.traverse(o=>{if(o.material?.isMeshBasicMaterial) materials.add(o.material);});
  const signs=Array.from(materials,m=>[m,m.color.clone()]);
  return {root,ring,crown,lights,signs,fog:G.scene.fog.color.clone(), tint:new THREE.Color(), owner:-2};
}
function setArenaPower(k) {
  if(W.power.value===k) return;
  W.power.value=k;
  const arena=W.arena;
  for(const [source,intensity] of arena.lights) source.intensity=intensity*(.12+.88*k);
  for(const [mat,colour] of arena.signs) mat.color.copy(colour).multiplyScalar(k);
  G.scene.fog.color.copy(arena.fog).multiplyScalar(.23+.77*k);
}
function resetArena() {
  if (!W.arena) return;
  resetParade(W.arena);
  W.arena.root.visible=false;
  W.frost.value=0;
  setArenaPower(1);
  for(const a of [W.rings,W.fills,...W.banners]) for(const o of a) o.visible=true;
}
function setupArena() {
  if (!G.king) { resetArena(); return; }
  const a=W.arena || (W.arena=makeKingArena());
  for(const group of [W.rings,W.fills,...W.banners]) for(const o of group) o.visible=false;
  const z=G.zones[1];
  a.root.visible=true;
  a.root.position.set(z.x,0,z.z);
  a.ring.position.y=.085;
  a.ring.scale.set(z.r,1,z.r);
  a.owner=-2;
  setupParade(a);
  arenaTick(0);
}
function arenaTick(dt) {
  const a=W.arena;
  if (!a || !a.root.visible) return;
  const t=W.laneClock.value, zone=G.zones[1], u=a.ring.material.uniforms;
  // The host sends the trolley position at the snapshot rate. Only its
  // visual follows smoothly. Capture tests always use the authoritative point.
  const follow=G.mode==='trolley' && NET.role==='guest' && dt && Math.abs(zone.z-a.root.position.z)<2.5;
  const shownZ=follow?lerp(a.root.position.z,zone.z,1-Math.exp(-dt*17)):zone.z;
  a.root.position.set(G.mode==='trolley'?streetX(shownZ):zone.x,0,shownZ);
  if(backstreets()) streetPickupsTick(a,t);
  a.ring.scale.set(zone.r,1,zone.r);
  const dx=zone.x-G.camera.position.x, dz=zone.z-G.camera.position.z;
  const d=Math.sqrt(dx*dx+dz*dz);
  // The marker fills the skyline on approach. Let the fight take priority
  // as the player walks underneath, including when looking up to aim.
  const scale=clamp((d-2)/15,.25,1);
  if(!a.parade?.carrier){
    a.crown.visible=d>2;
    a.crown.position.set(0,6.25+.145*Math.sin(2.5*t),0);
    a.crown.rotation.set(.17+.06*Math.cos(2*t),t*.72,.16*Math.sin(1.4*t),'ZXY');
    a.crown.scale.setScalar(1.16*scale);
  }
  u.outside.value=clamp((d-zone.r)/5,0,1);
  a.tint.setHex(zone.owner<0?0xffc339:zone.owner===MT?0xddff35:0xff534d);
  if(a.owner===-2) u.tint.value.copy(a.tint);
  else u.tint.value.lerp(a.tint,1-Math.exp(-dt*15));
  a.owner=zone.owner;
  paradeTick(a,dt,t,d);
  const change=1-Math.exp(-dt*14);
  const k=G.chaos==='dark' ? .055 : 1;
  setArenaPower(Math.abs(k-W.power.value)<.005?k:lerp(W.power.value,k,change));
  W.frost.value=lerp(W.frost.value,G.chaos==='ice'?1:0,change);
  if(W.frost.value<.005) W.frost.value=0;
}
