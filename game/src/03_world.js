// ============================================================================
// 03 WORLD: Dodgy Lane. One long street, three estate blocks, a shop at each end.
// Team 0 lives at +Z and pushes toward -Z. The N69 crosses at Z = 0.
// ============================================================================
const W = {
  minX: -56.5, maxX: 56.5, minZ: -124, maxZ: 124, CELL: 10,
  colliders: [], grid: new Map(),
  zones: [{ i: 0, x: 0, z: 56, r: 14 }, { i: 1, x: 0, z: 0, r: 14 }, { i: 2, x: 0, z: -56, r: 14 }],
  hqFrontZ: 109, spawnZ: 99,
  hqMesh: [null, null], hqCol: [null, null], hqTrim: [null, null], banners: [[], [], []], bannerMats: {}, rings: [], fills: [],
  sun: null, rain: null,
  power: { value:1 }, frost: { value:0 },
};
const _EMPTY = [];
const cellKey = (cx, cz) => (cx + 64) * 256 + (cz + 64);

function addCol(cx, cz, w, d, h, o) {
  const c = Object.assign({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, h, unit: null, ghost: false }, o);
  W.colliders.push(c);
  const m = 1.6, C = W.CELL;
  for (let ix = Math.floor((c.minX - m) / C); ix <= Math.floor((c.maxX + m) / C); ix++) {
    for (let iz = Math.floor((c.minZ - m) / C); iz <= Math.floor((c.maxZ + m) / C); iz++) {
      const k = cellKey(ix, iz); let a = W.grid.get(k); if (!a) { a = []; W.grid.set(k, a); } a.push(c);
    }
  }
  return c;
}
function colsNear(x, z) { return W.grid.get(cellKey(Math.floor(x / W.CELL), Math.floor(z / W.CELL))) || _EMPTY; }
function pointBlocked(x, y, z) {
  const cs = colsNear(x, z);
  for (let i = 0; i < cs.length; i++) { const c = cs[i]; if (x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ && y < c.h) return c; }
  return null;
}
// height of whatever you could be standing on at (x,z) given your feet are at y
function groundAt(x, z, y) {
  const cs = colsNear(x, z); let g = 0;
  for (let i = 0; i < cs.length; i++) { const c = cs[i]; if (c.h <= 2.7 && c.h > g && y >= c.h - 0.45 && x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ) g = c.h; }
  return g;
}
// push a circle (unit) out of walls. returns true if it touched something
function resolveCircle(u) {
  let hit = false;
  const cs = colsNear(u.x, u.z), r = u.r;
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i];
    if (c.h <= u.y + 0.45) continue; // low enough to step or stand on
    const nx = clamp(u.x, c.minX, c.maxX), nz = clamp(u.z, c.minZ, c.maxZ);
    let dx = u.x - nx, dz = u.z - nz; const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    hit = true;
    if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; u.x += dx * k; u.z += dz * k; }
    else { // centre is inside the box: leave by the nearest face
      const l = u.x - c.minX, rr = c.maxX - u.x, b = u.z - c.minZ, t = c.maxZ - u.z, m = Math.min(l, rr, b, t);
      if (m === l) u.x = c.minX - r; else if (m === rr) u.x = c.maxX + r; else if (m === b) u.z = c.minZ - r; else u.z = c.maxZ + r;
    }
  }
  if (u.x < W.minX) { u.x = W.minX; hit = true; } else if (u.x > W.maxX) { u.x = W.maxX; hit = true; }
  if (u.z < W.minZ) { u.z = W.minZ; hit = true; } else if (u.z > W.maxZ) { u.z = W.maxZ; hit = true; }
  return hit;
}
// ray against every wall + the ground. returns distance (or maxD)
function rayWorld(ox, oy, oz, dx, dy, dz, maxD) {
  let best = maxD;
  if (dy < -1e-6) { const t = -oy / dy; if (t > 0 && t < best) best = t; }
  const cs = W.colliders, ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i]; if (c.ghost) continue;
    let t1 = (c.minX - ox) * ix, t2 = (c.maxX - ox) * ix, tmin = Math.min(t1, t2), tmax = Math.max(t1, t2);
    t1 = (c.minZ - oz) * iz; t2 = (c.maxZ - oz) * iz; tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
    if (tmax < tmin) continue;
    t1 = (0 - oy) * iy; t2 = (c.h - oy) * iy; tmin = Math.max(tmin, Math.min(t1, t2)); tmax = Math.min(tmax, Math.max(t1, t2));
    if (tmax >= Math.max(tmin, 0) && tmin < best) best = Math.max(tmin, 0);
  }
  return best;
}
function losClear(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d < 0.5) return true;
  return rayWorld(ax, ay, az, dx / d, dy / d, dz / d, d) >= d - 0.3;
}

// One repeating bank of noise, painted once and shared by the clouds and the street.
// R is the water depth field, G is grit and B is fine surface variation.
function laneNoise(random) {
  const n = 512, canvas = mkCanvas(n, n), ctx = canvas.getContext('2d');
  const bytes = ctx.createImageData(n, n);
  const field = new Float32Array(n * n);
  for (let size = 4, amplitude = .43; size <= 256; size *= 2, amplitude *= .58) {
    const grid = Float32Array.from({length: size * size}, () => random() - .5);
    for (let row = 0; row < n; row++) {
      const y = row * size / n, r0 = Math.floor(y) * size, r1 = (r0 + size) % grid.length;
      let v = y - Math.floor(y); v *= v * (3 - 2 * v);
      for (let col = 0; col < n; col++) {
        const x = col * size / n, c0 = Math.floor(x), c1 = (c0 + 1) % size;
        let u = x - c0; u *= u * (3 - 2 * u);
        field[row * n + col] += amplitude * lerp(lerp(grid[r0+c0], grid[r0+c1], u), lerp(grid[r1+c0], grid[r1+c1], u), v);
      }
    }
  }
  for (let i = 0; i < field.length; i++) {
    const p = i * 4;
    bytes.data[p] = 128 + 410 * field[i];
    bytes.data[p + 1] = 255 * random();
    bytes.data[p + 2] = 128 + 640 * (field[i] - field[(i + 4) % field.length]) + 38 * (random() - .5);
    bytes.data[p + 3] = 255;
  }
  ctx.putImageData(bytes, 0, 0);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return { field, texture: t };
}

function laneSky(scene, random, field) {
  // This strip covers only the visible half of the dome. Wrap the noise in azimuth
  // to avoid a hard edge when looking along the high street.
  const width = 2048, height = 512, c = mkCanvas(width, height), ctx = c.getContext('2d');
  const sky = ctx.createImageData(width, height), px = sky.data;
  for (let y = 0; y < height; y++) {
    const r = y / height, haze = Math.pow(r, 6.5);
    for (let x = 0; x < width; x++) {
      const a = x * TAU / width;
      const lamp = Math.pow(Math.max(0, Math.cos(a - 0.58)), 5) * haze;
      const flank = Math.pow(Math.max(0, Math.cos(a + 1.61)), 7) * haze;
      const p = (y * width + x) * 4;
      const noise = field[((y * 2 & 511) << 9) + (x & 511)] + field[((y & 511) << 9) + (x >> 2)];
      const cloud = clamp(0.49 + 2.15 * noise, 0, 1);
      const glow = (1.14 - .57 * cloud) * haze, edge = Math.max(0, .20 - Math.abs(noise + .04)) * haze;
      const base = r * (1 - .60 * cloud), grain = (random() - .5) * 2;
      px[p] = 6 + 19 * base + 74 * glow + edge * 52 + lamp * 122 + flank * 16 + grain;
      px[p + 1] = 13 + 43 * base + 87 * glow + edge * 57 + lamp * 39 + flank * 35 + grain;
      px[p + 2] = 27 + 61 * base + 92 * glow + edge * 71 - lamp * 9 + flank * 44 + grain;
      px[p + 3] = 255;
    }
  }
  ctx.putImageData(sky, 0, 0);
  // Two rows of hazy silhouettes, plant rooms, mast beacons and lit flats.
  for (const layer of [0, 1]) {
    for (let x = -1; x < width;) {
      const w = Math.floor(6 + random() * 21), h = 6 + Math.floor(random() * (layer ? 25 : 48) + (random() < .08 ? 36 : 0));
      const y = height - h;
      ctx.fillStyle = layer ? '#34465c' : '#485c73'; ctx.globalAlpha = layer ? .89 : .57;
      ctx.fillRect(x, y, w + 1, h); ctx.fillRect(x + w * .32, y - 3, w * .5, 3);
      if (h > 27 && random() < .37) {
        ctx.fillRect(x + 4, y - 13, 1, 13); ctx.fillStyle = '#ff5449'; ctx.fillRect(x + 4, y - 14, 1, 2);
      }
      for (let k = x + 2; k < x + w - 1; k += 3) for (let j = y + 2; j < height; j += 3) {
        if (random() < .27) { ctx.fillStyle = random() > .5 ? '#f2b375' : '#c0c4ce'; ctx.globalAlpha = .28 + random() * .44; ctx.fillRect(k,j,1.6,1); }
      }
      x += w;
    }
  }
  ctx.globalAlpha = 1;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(450, 64, 24, 0, TAU, 0, Math.PI * .507),
    new THREE.MeshBasicMaterial({ map: texFrom(c), side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.renderOrder = -9; scene.add(dome); W.dome = dome;
  scene.background = new THREE.Color(0x354862);
  scene.fog = new THREE.FogExp2(0x334e6d, .0087);
  scene.add(new THREE.HemisphereLight(0x9bcbff, 0x786776, 1.61));
  const sun = new THREE.DirectionalLight(0xa8cdff, 2.05);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sh = sun.shadow.camera; sh.left = -42; sh.right = 42; sh.top = 42; sh.bottom = -42; sh.near = 4; sh.far = 175;
  sun.shadow.bias = -0.00035; sun.shadow.normalBias = 0.035;
  sun.position.set(-48,60,30);
  const rim = new THREE.DirectionalLight(0xffa257, .94);
  rim.position.set(23, 9, -29);
  scene.add(sun, sun.target, rim); W.sun = sun;
}


// The expensive lights on the street are baked at load. Two height slices of
// emissive detail let us project broken reflections towards a moving camera,
// with no second world render or per-light fragment loops.
function laneRadiance(noise) {
  const chart = () => {
    const c = mkCanvas(512,1024), a = c.getContext('2d');
    a.fillStyle = '#000'; a.fillRect(0,0,c.width,c.height);
    a.setTransform(4,0,0,4,256,512);
    const t = new THREE.CanvasTexture(c); t.flipY = false;
    return { ctx: a, texture: t };
  };
  const diffuse = chart(), low = chart(), high = chart(), shade = chart();
  const a = shade.ctx;
  a.fillStyle = '#fff'; a.fillRect(-64,-128,128,256);
  function contact(x,z,w,d,h) {
    // Soft layered occlusion under the footprint. Applied to both diffuse and reflections.
    const r = h > 6 && w > 6 ? 2.4 : Math.min(w, d, 1.25) * .60;
    a.fillStyle = 'rgba(0,0,0,.215)';
    for (const k of [1.6,1,.65,.4,.25,.12,0,-.16]) {
      const m = k*r;
      a.fillRect(x-w*.5-m,z-d*.5-m,w+2*m,d+2*m);
    }
  }
  function spot(chart,x,z,w,d,color,power) {
    const c = chart.ctx;
    c.save(); c.translate(x,z); c.scale(w,d); c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color); g.addColorStop(.44, color+'74'); g.addColorStop(1,color+'00');
    c.globalAlpha = power; c.fillStyle = g; c.fillRect(-1,-1,2,2); c.restore();
  }
  function light(x,y,z,color,radius,brightness,w=1.25,d=1.25) {
    spot(diffuse,x,z,radius,radius,color,brightness);
    spot(y < 1.6 ? low : high,x,z,w,d,color,1);
    spot(y < 1.6 ? low : high,x,z,w*2,d*2,color,.32);
  }
  const time = { value:0 };
  function surface(map) {
    const mat = new THREE.MeshLambertMaterial({ map });
    mat.customProgramCacheKey = () => 'laneRain';
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, {
        laneWet:{ value:noise.texture }, laneTime:time, lanePower:W.power, laneFrost:W.frost,
        laneShade:{ value:shade.texture }, laneLight:{ value:diffuse.texture },
        laneLow:{ value:low.texture }, laneHigh:{ value:high.texture },
      });
      s.vertexShader = 'varying vec3 laneWorld;\n' + s.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nlaneWorld = (modelMatrix * vec4(transformed,1.)).xyz;');
      s.fragmentShader = `
        varying vec3 laneWorld;
        uniform sampler2D laneLight, laneWet, laneHigh, laneLow, laneShade;
        uniform float laneTime, lanePower, laneFrost;
      ` + s.fragmentShader.replace('#include <opaque_fragment>', `
        vec2 p = laneWorld.xz, delta = p - cameraPosition.xz;
        float eye = max(0.35, cameraPosition.y);
        vec2 scale = vec2(1./128.,1./256.), at = .5 + p*scale;
        vec3 water = texture2D(laneWet, p / 11.5).rgb;
        vec3 ripples = texture2D(laneWet, p / 4.75 + vec2(0.,laneTime*.0015)).rgb;
        float wet = smoothstep(.42,.68,water.r + .21 * (ripples.r-.50));
        vec2 jitter = vec2(water.b, ripples.b) - .5;
        jitter += vec2(water.g, ripples.g) * .18 - .09;
        float metres = length(delta);
        float fresnel = 1. - eye / length(vec3(delta,eye));
        float glass = mix(.17,.96,wet)*fresnel;
        vec2 bend = jitter * (.75 + (.25 - wet*.18)*min(30., metres));
        vec2 ray = delta / eye;
        float stretch = (.48 + ripples.g*.32 + water.b*.67);
        vec2 nearBounce = p + ray*.78*stretch + bend*.45;
        vec2 farBounce = p + ray*5.4*stretch + bend;
        vec3 refl = texture2D(laneLow,.5+nearBounce*scale,-.75).rgb * 1.14;
        refl += texture2D(laneHigh,.5+farBounce*scale,-.75).rgb;
        refl += texture2D(laneHigh,.5+(farBounce - ray * 2.45 + bend*.73)*scale).rgb * .61;
        vec3 light = texture2D(laneLight,at).rgb;
        float occ = texture2D(laneShade,at).r;
        float fleck = clamp(.83 + (water.g-.5)*.55 + (ripples.g-.5)*.7, .36, 1.3);
        outgoingLight *= (1.-.52*wet) * fleck;
        outgoingLight += light*light * (.23 + diffuseColor.rgb*2.45) * fleck * lanePower;
        vec3 skyTint = vec3(.052,.099,.162) * (.7+water.r*.5);
        outgoingLight += glass * fleck * (skyTint + refl*refl * 2.37) * lanePower;
        if(laneFrost>0.) {
          float ice = smoothstep(.27,.82,water.r + ripples.b*.21);
          outgoingLight += vec3(.12,.34,.6) * (.22 + ice * ice * fleck) * laneFrost;
        }
        outgoingLight *= occ;
        #include <opaque_fragment>
      `);
    };
    return mat;
  }
  return { surface,light,contact,time, spill:diffuse.texture };
}

// Fine surface relief is kept out of the gameplay collision grid.
function laneTarmac(scene, bake, random) {
  const tiles = mkCanvas(512,512), p = tiles.getContext('2d');
  p.fillStyle = '#202127'; p.fillRect(0,0,512,512);
  for (let row = 0; row < 12; row++) {
    for (let col = -1; col < 8; col++) {
      const x = 64*col + (row%2)*32, y = 512*row/12;
      const v = 70 + Math.floor(random()*15);
      p.fillStyle = 'rgb('+v+','+(v+2)+','+(v+5)+')'; p.fillRect(x+1,y+1,62,41);
      p.fillStyle = '#ffffff20'; p.fillRect(x+1,y+1,62,1);
      p.fillStyle = '#10121b56'; p.fillRect(x+1,y+40,62,2);
      if (random()<.12) { p.fillStyle='#19141a35'; p.fillRect(x+1,y+1,62,41); }
    }
  }
  speckle(p,0,0,512,512,17000,['#191e24','#090816','#a3a294'],.32,2.6);
  const ground = new THREE.Mesh(GEO.plane,bake.surface(texFrom(tiles,{repeat:[62,78]})));
  ground.scale.set(400,500,1); ground.rotation.x = -Math.PI/2; ground.receiveShadow = true; scene.add(ground);
  const road = mkCanvas(512,1536), rc = road.getContext('2d');
  rc.fillStyle = '#383a40'; rc.fillRect(0,0,512,1536);
  for (let j = 0; j < 18; j++) {
    rc.fillStyle = j%2 ? '#0000002b' : '#faf7ee0a';
    rc.fillRect(8 + random()*440,random()*1536,random()*80+16,random()*140+40);
  }
  for (const x of [0,86,164,348,426,512]) {
    const g = rc.createLinearGradient(x-36,0,x+36,0);
    g.addColorStop(0,'#08090d00'); g.addColorStop(.5,x%512?'#08090d4a':'#08090dba'); g.addColorStop(1,'#08090d00');
    rc.fillStyle=g; rc.fillRect(x-36,0,72,1536);
  }
  rc.fillStyle='#ecac30'; for (const x of [7,14,494,501]) rc.fillRect(x,0,4,1536);
  rc.fillStyle='#c5c4ba'; for (let y=0;y<1536;y+=192) rc.fillRect(253,y,6,112);
  for (let j=0;j<12;j++) {
    let x=random()*512,y=random()*1536;
    rc.strokeStyle='#10121895'; rc.lineWidth=1 + random(); rc.beginPath(); rc.moveTo(x,y);
    for (let i=0;i<14;i++) { x+=random()*16-8; y+=random()*12; rc.lineTo(x,y); } rc.stroke();
  }
  for (const [x,y] of [[146,340],[328,1376]]) {
    rc.fillStyle='#17191f'; rc.beginPath(); rc.arc(x,y,18,0,TAU); rc.fill();
    rc.lineWidth=2.2; rc.strokeStyle='#62656b'; rc.stroke(); rc.fillStyle='#47494d';
    for (let a=-10;a<=10;a+=4) rc.fillRect(x+a-1,y-10,2,20);
  }
  for (const x of [0,490]) for (const y of [220,948]) {
    rc.fillStyle='#111213';rc.fillRect(x,y,22,28);
    rc.fillStyle='#555456';for (let j=0;j<6;j++) rc.fillRect(x+2,y+3+j*4,18,1.4);
  }
  speckle(rc,0,0,512,1536,36000,['#090a14','#9e9782','#05060a'],.47,3);
  for (const [length,turn,height] of [[204,0,.02],[160,Math.PI/2,.025]]) {
    const m = new THREE.Mesh(GEO.plane,bake.surface(texFrom(road,{repeat:[1,length/36]})));
    m.scale.set(12,length,1); m.rotation.x = -Math.PI/2; m.rotation.z = turn;
    m.position.y = height; m.receiveShadow = true; scene.add(m);
  }
}


// Screen-facing soft flares, shafts and manhole steam, all in one draw. The
// centre positions are world space so lamps behind a solid wall stay hidden.
function laneFlares(scene, cards, time, texture) {
  const pos = [], tint = [], style = [], tex = [];
  for (const [x,y,z,w,h,hex,opacity,kind] of cards) {
    const c = new THREE.Color(hex);
    for (const corner of [0,1,2,0,2,3]) {
      const u = corner === 1 || corner === 2 ? 1 : 0, v = corner > 1 ? 1 : 0;
      pos.push(x, y, z); tint.push(c.r,c.g,c.b,opacity); style.push(w,h,kind); tex.push(u,v);
    }
  }
  const geo = new THREE.BufferGeometry();
  for (const [name,data,n] of [['position',pos,3],['tint',tint,4],['shape',style,3],['uv',tex,2]]) {
    geo.setAttribute(name, new THREE.Float32BufferAttribute(data,n));
  }
  const mat = new THREE.ShaderMaterial({
    uniforms:{ clockTime:time, field:{value:texture}, lanePower: W.power },
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute vec4 tint;
      attribute vec3 shape;
      varying vec2 coord; varying vec4 light; varying float kind;
      void main(){
        vec4 centre = viewMatrix * vec4(position,1.);
        coord = uv;
        light = tint;
        kind = shape.z;
        centre.xy += (uv-.5)*shape.xy;
        light.a *= smoothstep(.15,2.,-centre.z)*(1.-smoothstep(46.,140.,-centre.z));
        gl_Position = projectionMatrix * centre;
      }
    `,
    fragmentShader:`
      varying vec2 coord; varying vec4 light; varying float kind;
      uniform sampler2D field; uniform float clockTime, lanePower;
      void main(){
        vec2 q = 2.*coord-1.;
        float fade;
        if(kind < .5){
          float r = dot(q,q);
          fade = .48*exp(-5.*r)+.46*exp(-38.*r)+.72*exp(-390.*r);
        }else if(kind < 1.5){
          float t = 1.-coord.y;
          float beam = q.x / (.175+t);
          fade = exp(-5.*beam*beam)*pow(coord.y,.72)*smoothstep(0.,.055,t);
        }else{
          float plume = texture2D(field, coord*.65-vec2(.02,.14)*clockTime).r;
          float k = q.x + (plume-.5)*.57;
          fade = smoothstep(.23,.78,plume) * exp(-5.*k*k) * (1.-coord.y) * smoothstep(0.,.22,coord.y);
        }
        gl_FragColor = vec4(light.rgb, light.a * fade * lanePower);
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = new THREE.Mesh(geo,mat);
  mesh.renderOrder = 3; mesh.frustumCulled = false; scene.add(mesh);
}

// World-anchored rain, falling and wrapping on the GPU. Shorten and fade near
// the lens, rather than dragging an opaque curtain along with player motion.
function laneRain(scene, time, random) {
  const count = 1850, p = new Float32Array(count*6), stroke = new Float32Array(count*2);
  for (let i=0; i<count; i++) {
    const x = random()*46, y = random()*19, z = random()*46;
    p.set([x,y,z,x,y,z],6*i);
    stroke[2*i+1] = 1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p,3));
  geo.setAttribute('tail', new THREE.BufferAttribute(stroke,1));
  const mat = new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{ clockTime:time },
    vertexShader:`
      attribute float tail; uniform float clockTime; varying float alpha;
      void main(){
        float phase = fract(position.x*37.8+position.z*3.14159);
        vec3 p = position;
        float tick = mod(clockTime, 1024.);
        p.y = mod(p.y - tick*(14.+phase*6.),19.);
        p.xz = mod(p.xz - cameraPosition.xz + vec2(1.9,-.6)*tick,46.) - 23.;
        float d = length(p.xz);
        p.xz += cameraPosition.xz;
        p += vec3(.065,-.61,-.02) * tail * (.34+.66*phase);
        alpha = (.035+.13*phase) * (1.-.82*tail) * smoothstep(1.,5.5,d) * (1.-smoothstep(13.,22.,d));
        gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      varying float alpha;
      void main(){
        gl_FragColor=vec4(.67,.8,1.,alpha);
      }
    `
  });
  W.rain = new THREE.LineSegments(geo,mat);
  W.rain.frustumCulled = false; W.rain.renderOrder=4; scene.add(W.rain);
}

function updateRain(dt, cx, cz) {
  W.laneClock.value += dt;
  W.dome.position.set(cx,0,cz);
}



// Built details use the same static batches as the rest of the street.
function laneDetails(stat,bake,cards,random) {
  const steel = 0x30353d, iron = 0x181e26, coping = 0x898984, brass = 0x7a6653;
  function lamp(side) {
    const item = lampModel(side);
    item.userData.streetSide = side;
    return item;
  }
  function park(color,kind) {
    const item = carModel(color,kind);
    item.userData.parked = kind || 'car';
    return item;
  }
  function put(model,x,z,rot=0,col,straight=false) {
    model.position.x += x; model.position.z += z; model.rotation.y += rot; stat.add(model);
    if (col) {
      const [w,d,h,dx=0,dz=0] = col;
      addCol(x+dx,z+dz,w,d,h); if(!straight)bake.contact(x+dx,z+dz,w,d,h);
    }
    if (model.userData.streetSide) {
      const lx = x - model.userData.streetSide * 1.2;
      const led = Math.abs(z) === 69 || Math.abs(z) === 52;
      const color = led ? 0xffe9bb : 0xffab50;
      cards.push([lx,6.49,z,4,4,color,.62,0], [lx,6.48,z,3.5,.28,color,.44,0],
        [lx,3.25,z,6,6.4,color,.11,1]);
      bake.light(lx,6.49,z,led?'#ffd9a2':'#ffa043',10,.88,1.4,1.35);
    }
    if (model.userData.parked) {
      if(!straight)bake.contact(x,z,col[0]+.43,col[1]+.11,1.55);
      const side = Math.sin(rot), front = Math.cos(rot), len = model.userData.parked === 'van'?2.54:2.21;
      for (const direction of [-1,1]) for (const e of [-1,1]) {
        const dx = e*.72*front + direction*len*side, dz = direction*len*front-e*.72*side;
        const head = direction > 0;
        (straight?W.blocks.lights:cards).push([x+dx,.74,z+dz,head?1.45:1.28,head?1.15:.84,head?0xfff2d5:0xff3020,head ? .41 : .54,0]);
        if(!straight)bake.light(x+dx,.74,z+dz,head?'#ffe9c0':'#ff2717',head?3.4:2,head ? .49 : .65,.79,.84);
      }
    }
    return model;
  }
  const sill = (w,h,d,col,x,y,z) => stat.add(B(w,h,d,col,x,y,z));
  function brickwork(cx,cz,w,d,h,style,o) {
    if (o.noCol) return;
    bake.contact(cx,cz,w,d,h);
    const e = Math.sign(cx), s = Math.sign(cz);
    const xi = cx-e*w*.5, z0 = cz-d*.5;
    sill(w+.38,.24,d+.38,steel,cx,h+.08,cz);
    if (o.hq) {
      for (let i=-3; i<=3; i++) {
        const x = i*4;
        sill(3.1,.08,.14,MB(0xffe8be),x,3.69,s*107.32);
        cards.push([x,3.65,107.3*s,5.3,1.55,0xffad57,.28,0]);
        bake.light(x,3.7,107.3*s,'#ffb363',7,.7,3.3,1.5);
      }
      for (const side of [-1,1]) {
        sill(.2,3.9,.28,steel,13.48*side,1.95,s*108.84);
        sill(.11,3.9,.12,MB(0xffbd67),13.48*side,1.95,s*108.68);
        sill(.4,3.3,.4,steel,10.6*side,12,cz);
      }
      return;
    }
    if (style==='blank') {
      // Separate shop bays with an overhanging fascia and warm strip lighting.
      for (const j of [-1,0,1]) {
        const z = cz + j*6;
        const neon = j===0 ? 0x64d6ff : (e*j<0 ? 0xff6255 : 0xffc463);
        sill(.82,.125,5.94,steel,xi-e*.34,2.60,z);
        sill(.14,.11,5.57,MB(neon),xi-e*.71,2.54,z);
        sill(.38,.16,5.9,iron,xi-e*.18,3.92,z);
        sill(.24,.14,5.8,coping,xi-e*.12,4.35,z);
        cards.push([xi-e*.8,2.5,z,3.9,1.75,neon,.49,0]);
        bake.light(xi-e*.7,2.58,z,'#'+neon.toString(16),6,.75,1.4,4.6);
        // Projecting signs in painted metal frames. Lit on both faces.
        if (j!==0) {
          const x = xi-e*.8, zsign=z+j*2.65;
          sill(1.53,.08,.1,iron,x,4.42,zsign);
          sill(1.09,1.2,.17,steel,x,3.8,zsign);
          const title = j*e>0 ? (e*s>0? ['24','HRS']:['OPEN','TILL 4']) : (e>0?['HOT','FOOD']:['CASH','ATM']);
          const mat = labelMat(title,'#'+neon.toString(16),'#141923',160,176,FONT_D,true);
          for (const f of [-1,1]) {
            const face = PL(1,1.11,mat,x,3.8,zsign+.091*f); face.rotation.y=f>0?0:Math.PI; stat.add(face);
          }
        }
      }
      for (let i=0;i<4;i++) sill(.23,4,.15,iron,xi-e*.1,2,z0+i*6);
      for (const f of [-1,1]) {
        const len = 5.8;
        sill(.85,.85,.85,steel,xi+e*3,7.55,cz+f*6);
        for (let i=0;i<4;i++) sill(.91,.085,.91,iron,xi+e*3,7.25+i*.17,cz+f*6);
        sill(.15,h,.15,steel,xi+e*len,h/2,cz+f*(d/2+.07));
      }
      return;
    }
    if (style === 'terrace') {
      // Chimney pots and a simple pitched slate roof across each row of houses.
      const streetAlongZ = d>w, half = streetAlongZ ? w*.25 : d*.25;
      for (const f of [-1,1]) {
        const roof = B(streetAlongZ?half*2.33:w+.15,.23,streetAlongZ?d+.15:half*2.33,steel,
          cx+(streetAlongZ?f*half:0),h+.85,cz+(streetAlongZ?0:f*half));
        if (streetAlongZ) roof.rotation.z=-f*.33; else roof.rotation.x=f*.33;
        stat.add(roof);
      }
      for (let u=3;u<Math.max(d,w);u+=6.2) {
        const x=streetAlongZ?cx:cx-w/2+u, z=streetAlongZ?z0+u:cz;
        sill(1.1,2.95,.75,0x6a5048,x,h+1.3,z);
        sill(1.19,.18,.85,coping,x,h+2.8,z);
        for (let k=-1;k<=1;k++) stat.add(CY(.12,.5,brass,x+.32*k,h+3.02,z));
      }
      return;
    }
    // Tower and walk-up blocks. Leave the middle free for the ownership banner.
    const floors = Math.round(h/2.95), pitch = h/floors, tower = style==='tower';
    if (tower || style==='slab') {
      const bay = tower ? 6.9 : d-.3;
      for (let f=1;f<floors;f++) {
        const y = f*pitch;
        for (const side of tower ? [-1,1] : [0]) {
          const z = cz + side*(d-bay)*.5;
          sill(1.05,.19,bay,coping,xi-.47*e,y,z);
          sill(.1,.62,bay-.08,steel,xi-.95*e,y+.44,z);
          sill(.08,.07,bay,iron,xi-.95*e,y+1.02,z);
          for (let n=-bay*.5+.09;n<bay*.5;n+=2.3) sill(.08,1,.08,iron,xi-.95*e,y+.55,z+n);
          if (random()<.23) {
            const dish = SP(.40,0x969792,xi-e*1.18,y+1.17,z+1.3); dish.scale.x=.16; dish.rotation.z=e*.47; stat.add(dish);
          }
          if (random()<.38) {
            sill(.25,.11,1.4,MB(0xffdfa0),xi-.34*e,y-.13,z+1.2);
            cards.push([xi-.6*e,y-.25,z+1.2,2.7,1.4,0xffb968,.29,0]);
          }
        }
      }
      for (const f of [-1,1]) {
        sill(.16,h,.16,iron,xi-e*.11,h*.5,cz+f*(d*.5-.15));
        sill(.5,h+.3,.6,steel,xi+e*3,h*.5,cz+f*(d*.5+.15));
      }
      const rooftopX = xi+e*4;
      sill(.11,5.9,.12,iron,rooftopX,h+2.95,cz);
      for (let i=0;i<3;i++) sill(1.5-i*.2,.055,.07,steel,rooftopX,h+5.85-.36*i,cz);
      cards.push([rooftopX,h+5.9,cz,1.65,1.65,0xff3019,.84,0]);
      stat.add(SP(.105,MB(0xff4030),rooftopX,h+5.9,cz));
      for (let i=0;i<4;i++) bake.light(xi-e*1.7,3,z0+d*(i+.5)/4,'#db9b71',4,.33,.84,2);
    }
  }
  return { lamp, park, put, brickwork };
}


// Bright silhouettes and asymmetry help orient the player early on either side.
function streetFurniture(stat,bake,cards,random,original) {
  const iron = 0x17202a, steel = 0x48525c;
  function cable(a,b,sag,width=.036,steps=16) {
    let p = new THREE.Vector3(...a);
    for (let n=1;n<=steps;n++) {
      const t=n/steps, q=new THREE.Vector3(lerp(a[0],b[0],t),lerp(a[1],b[1],t)-sag*4*t*(1-t),lerp(a[2],b[2],t));
      const line=B(width,width,q.distanceTo(p)+.02,iron);
      line.position.copy(p).lerp(q,.5); line.lookAt(q); stat.add(line); p=q;
    }
  }
  // Rough paint on the flanks of the shop parade. A separate stencil avoids
  // stamping the same lettering on the back of every shop.
  const stencil = (word, color) => {
    const c=mkCanvas(512,288), a=c.getContext('2d');
    a.translate(256,144); a.rotate(-.10); a.transform(1,0,-.19,1,0,0);
    a.fillStyle='#141721d0';
    for(let k=0;k<23;k++) {
      a.beginPath();a.ellipse(random()*380-190,random()*116-58,random()*46+35,random()*38+36,0,0,TAU);a.fill();
    }
    for(let k=0;k<5;k++) {
      a.fillStyle=color; a.fillRect(-190+random()*380,36,2+random()*3,36+random()*65);
    }
    a.textBaseline='middle'; a.textAlign='center'; a.lineJoin='round';
    fitFont(a,word,418,198,FONT_S);
    a.lineWidth=25;a.strokeStyle='#0b0d11';a.strokeText(word,-8,13);
    a.lineWidth=18;a.strokeStyle=color;a.strokeText(word,0,0);
    a.lineWidth=11;a.strokeStyle='#161628';a.strokeText(word,0,0);
    a.fillStyle='#ede8de';a.fillText(word,0,0);
    a.beginPath();a.moveTo(-201,83);a.quadraticCurveTo(7,52,221,55);a.lineTo(216,63);a.quadraticCurveTo(32,56,-191,91);a.fillStyle=color;a.fill();
    a.setTransform(1,0,0,1,0,0);a.globalCompositeOperation='destination-out';
    for(let j=0;j<288;j+=10) a.fillRect(0,j,512,1);
    speckle(a,0,0,512,288,3600,['#000'],1,4);
    return new THREE.MeshLambertMaterial({map:texFrom(c),alphaTest:.33});
  };
  const tags = [stencil('SE69','#ff6045'),stencil('CR4P','#ff7ca6'),stencil('E4 0I','#ffe157')];
  for (const s of [-1,1]) {
    // Telecoms lines with different sag and attachments on the two ends.
    cable([-10,7,s*89],[10,6.95,s*81.5],1.52,.035);
    cable([-10,7,s*89],[10,7.2,s*81.5],1.16,.048);
    cable([-10,7,s*89],[10,6.95,s*74.2],1.37,.031);
    cable([-10,10,s*33],[10,8,s*36],1.54,.042);
    cable([-10,10,s*33],[10,11,s*29],.92,.038);
    cable([-10,10,s*33],[10,8,s*36],1.01,.035);
    for (const e of [-1,1]) {
      const x=e*10.43, z=s*90.08;
      const tagMat=tags[(s+1+(e===1?1:0))%3];
      const tagMesh=PL(5.1,2.86,tagMat,e*13.06,1.72,z); tagMesh.rotation.y=s===1?0:Math.PI; stat.add(tagMesh);
      stat.add(CY(.088,7.2,steel,x,3.6,z+.04*s));
      for (let i=0;i<5;i++) stat.add(CY(.116,.095,iron,x,1.15+i*1.36,z+.04*s));
      for(let i=0;i<3;i++) {
        const xx = e*(10.9+i*.49), y=.22+random()*.05, zz=s*(90.45+random()*.51);
        const bag=SP(.34,iron,xx,y,zz);bag.scale.y=.43+random()*.20;bag.rotation.x=random()*.44;
        stat.add(bag,CO(.075,.11,steel,xx+.06,y*2+.08,zz));bake.contact(xx,zz,.7,.65,.55);
      }
      // A UK-style pedestrian crossing with a pair of glowing beacons.
      cards.push([e*6.6,2.75,s*42,2.3,2.3,0xff9409,.67,0]);
      bake.light(e*6.6,2.75,s*42,'#ff801c',5,.73,1.6,1.8);
      for (let j=0;j<5;j++) stat.add(CY(.08,.24,0xd8d3cd,e*6.6,.35+j*.49,s*42));
      for (const side of [-1,1]) for(let j=0;j<5;j++){
        const line=B(.115,.011,1.9,0xbdbdb3,e*3.5,.037,s*42+side*(2.4+j*1.74));
        line.rotation.y=(j%2 ? .39 : -.39);stat.add(line);
      }
      // Litter in the gullies and across the paving. Broken kerb joints.
      for(let k=0;k<78;k++) {
        const xx=e*(random()>.42?5.55+random()*.42:6.4+random()*2.6), zz=s*(8+random()*95);
        const paper=B(.08+random()*.12,.006,.075+random()*.23,[0xc7c1ad,0xaea180,0x983932,0x54412e][k%4],xx,.034,zz);
        paper.rotation.set(random()*.14,random()*TAU,random()*.13);stat.add(paper);
      }
      for(let i=8;i<109;i+=1.36) (i<30?original:stat).add(B(.31,.126,.028,steel,e*6.15,.06,s*i));
      // Recessed traffic lamps and the wash of red on a wet junction.
      const tx=e*6.93, tz=s*8.65;
      stat.add(CY(.076,3.84,iron,tx,1.92,tz), B(.43,1.17,.29,iron,tx,3.27,tz),
        B(.49,1.23,.16,steel,tx,3.27,tz-.1*s),B(.27,.46,.21,0xd79831,tx,1.34,tz+.14*s));
      for(let j=0;j<3;j++) {
        const lamp=SP(.139,j===0?MB(0xff382c):iron,tx,3.64-j*.37,tz+.137*s); lamp.scale.z=.094;
        stat.add(lamp,B(.31,.033,.25,steel,tx,3.79-j*.37,tz+.18*s));
      }
      cards.push([tx,3.64,tz+.26*s,1.95,1.95,0xff2718,.67,0]);
      bake.light(tx,3.64,tz,'#ff2315',4,.53,1.45,1.58);
      // The signal pole is solid. Its small collider keeps the corner navigable.
      addCol(tx,tz,.22,.22,3.8);
      bake.contact(tx,tz,.32,.32,3.8);
    }
    // A projecting illuminated red roundel against navy enamel, set off the
    // building on one side only. Face the approaching player at street level.
    const e=s, x=e*7.88, z=s*24.5;
    const station = PL(2.22,.53,labelMat(['DODGY LANE'],'#122350','#ffffff',448,96,FONT_D,true),x,5.15,z+.13*s);
    station.rotation.y=s===1?0:Math.PI;
    const hoop = TO(.99,0xff3429,x,5.15,z); hoop.material=MB(0xff3429);
    stat.add(hoop,station, B(2.42,.12,.12,iron,x+e*.79,6.3,z),B(.095,.76,.10,iron,x,5.97,z));
    const back = station.clone(); back.rotation.y+=Math.PI;back.position.z=z-.13*s;stat.add(back);
    cards.push([x,5.15,z,4.2,4.2,0xff3023,.17,0]);
    bake.light(x,5.15,z,'#ed2a29',5.2,.68,1.5,1.38);
    // The tarmac ends in a loading apron, short of the shop doors.
    for (let i=-5;i<=5;i++) stat.add(B(.76,.007,.23,0xbebbb0,i,.033,s*102.25));
    for (const e of [-1,1]) {
      stat.add(B(.18,1.47,8.05,iron,e*19.06,4.37,s*56));
      for (const side of [-1,1]) stat.add(B(.97,.11,.15,iron,e*19.52,4.37,s*56+side*2.32));
    }
    cards.push([8.8,2.3,s*62,2.7,1.4,0xff9154,.22,0]);
    bake.light(8.8,2.3,s*62,'#ff7049',4,.69,1.3,1.2);
    for (const [x0,z0] of [[-5.22,76],[5.55,44],[-6,9],[8,-4],[-4,95]]) {
      cards.push([x0*s,1.38,z0*s,2.7,2.8,0xb4d0e5,.30,2]);
    }
  }
  // A distant row of cranes breaks up the repeating tower block silhouettes.
  for (const s of [-1,1]) {
    const x = s>0 ? -7 : 6, z=s*132, h=s>0?32:43, r = 1.8;
    stat.add(B(.48,h,.56,iron,x,h*.5,z),B(38,.42,.56,steel,x+s*9,h,z),B(3.5,1.9,1.3,iron,x-s*8,h-1,z),
      B(1.4,1.6,1.9,iron,x,h-.94,z),B(.78,.78,1.96,MB(0xffc788),x,h-1,z),
      B(.34,8,.38,iron,x,h+4,z),B(.038,13,.046,iron,x+s*19,h-6.5,z));
    for (const f of [-1,1]) {
      stat.add(B(.18,h,.25,iron,x+f*r*.5,h*.5,z));
      const k=f>0?25:-8;
      cable([x,h+8,z],[x+s*k,h,z],.06,.085,1);
    }
    for(let j=1;j<h;j+=r) {
      const rod=B(.12,r*1.414,.15,steel,x,j,z);rod.rotation.z=Math.round(j/r)%2?-.78:.78;stat.add(rod);
    }
    stat.add(SP(.16,MB(0xff4030),x,h+8,z));
    cards.push([x,h+8,z,3,3,0xff3019,.98,0]);
  }
}

function buildWorld(scene) {
  const stat = new THREE.Group();
  // Keep just the four affected frontages in a switchable batch.
  const original=new THREE.Group(), high=new THREE.Group();
  W.blocks={old:[],ends:[],lights:[],active:false};
  let seed = 0xd06e71;
  const random = () => { seed = (Math.imul(seed,1664525)+1013904223) >>> 0; return seed / 4294967296; };
  const noise = laneNoise(random), cards = [], bake = laneRadiance(noise);
  const { lamp, park, put, brickwork } = laneDetails(stat,bake,cards,random);
  W.laneSurface=bake.surface; W.laneClock = bake.time; W.spill = bake.spill; W.water = noise.texture;
  laneSky(scene, random, noise.field);
  laneTarmac(scene, bake, random);
  const building = (cx, cz, w, d, h, style, o = {}) => {
    const v = o.variant | 0, mx = facadeMat(o.styleX || style, d, h, v), mz = facadeMat(o.styleZ || style, w, h, v), roof = M(0x2a2c30);
    const mesh = new THREE.Mesh(GEO.box, [o.px || mx, o.nx || mx, roof, roof, o.pz || mz, o.nz || mz]);
    mesh.scale.set(w, h, d); mesh.position.set(cx, h / 2, cz); mesh.castShadow = mesh.receiveShadow = true; (o.hq ? scene : stat).add(mesh);
    brickwork(cx,cz,w,d,h,style,o);
    const col = o.noCol ? null : addCol(cx, cz, w, d, h);
    return { mesh, col };
  };

  const flat = (w, d, mat, x, z, y = 0.04, rot = 0) => { const m = new THREE.Mesh(GEO.plane, mat); m.scale.set(w, d, 1); m.rotation.x = -Math.PI / 2; m.rotation.z = rot; m.position.set(x, y, z); m.receiveShadow = true; stat.add(m); return m; };
  // Existing straight road and parked vehicles return in the other modes.
  for(const e of [1,-1]) for(const s of [1,-1]){
    original.add(B(.3,.12,24,0x8a8c90,e*6.15,.06,18*s));
    stat.add(B(.3,.12,95,0x8a8c90,e*6.15,.06,77.5*s));
  }
  function parkedOnStraight(...args){
    original.add(put(...args,true));
    W.blocks.old.push(W.colliders[W.colliders.length-1]);
  }
  // yellow box junction where the bus crosses
  const bj = mkCanvas(256, 256), bc = bj.getContext('2d'); bc.strokeStyle = '#d9b21c'; bc.lineWidth = 5; bc.strokeRect(4, 4, 248, 248); bc.lineWidth = 3;
  for (let i = -256; i < 512; i += 32) { bc.beginPath(); bc.moveTo(i, 0); bc.lineTo(i + 256, 256); bc.stroke(); bc.beginPath(); bc.moveTo(i + 256, 0); bc.lineTo(i, 256); bc.stroke(); }
  flat(12, 12, new THREE.MeshLambertMaterial({ map: texFrom(bj), transparent: true, opacity: 0.85 }), 0, 0, 0.05);
  // zebra crossings + painted warnings
  const zeb = mkCanvas(192, 48), zc = zeb.getContext('2d'); zc.fillStyle = '#e6e6e0'; for (let x = 6; x < 192; x += 24) zc.fillRect(x, 0, 12, 48);
  const zebMat = new THREE.MeshLambertMaterial({ map: texFrom(zeb), transparent: true, opacity: 0.9 });
  const paint = (t) => labelMat([t], null, '#e6e6e0', 256, 64, FONT_D);
  for (const s of [1, -1]) {
    flat(12, 3, zebMat, 0, s * 42);
    for (const sx2 of [1, -1]) { stat.add(CY(0.07, 2.6, 0x15161a, sx2 * 6.6, 1.3, s * 42), CY(0.07, 0.5, 0xf4f4f4, sx2 * 6.6, 1.3, s * 42), SP(0.22, MB(0xffa200), sx2 * 6.6, 2.75, s * 42)); }
    flat(5, 1.6, paint('BUS LANE'), -3, s * 72);
    original.add(flat(5, 1.6, paint('LOOK BOTH WAYS'), 0, s * 8.2, 0.055));
    original.add(flat(4.4, 1.5, paint(s > 0 ? 'SLOW' : 'SLOWER'), 3, s * 22));
    original.add(flat(4.6, 1.5, paint(s > 0 ? 'SLOWER' : 'SLOW'), 3, s * 19.6));
  }

  // ---- buildings (mirrored north/south)
  const shopList = BANTER.shops.slice(); let si = 0;
  const plate = plateMat('Dodgy Lane', 'SE69', 'Royal Borough of Gentrification');
  const noBall = labelMat(['NO BALL GAMES', 'NO FUN OF ANY KIND'], '#f4f2ea', '#c8102e', 256, 110, FONT_D);
  W.bannerMats = { neutral: bannerMat(null), t0: bannerMat(GANGS.mandem), t1: bannerMat(GANGS.firm) };
  const banner = (zi, x, y, z, w, h, rot) => { const p = PL(w, h, W.bannerMats.neutral, x, y, z); p.rotation.y = rot; scene.add(p); W.banners[zi].push(p); };
  const blockSign = (name, x, y, z, rot) => { const p = PL(8, 1.5, labelMat([name.toUpperCase(), 'FLATS 1–240 · LIFT OUT OF ORDER'], '#1d3f6b', '#ffffff', 384, 72, FONT_D), x, y, z); p.rotation.y = rot; stat.add(p); };
  for (const s of [1, -1]) {
    const Z = (z) => s * z, zi = s > 0 ? 0 : 2;
    for (const e of [1, -1]) {
      const v = (s > 0 ? 0 : 1) + (e > 0 ? 0 : 2);
      const face = e > 0 ? 'nx' : 'px', rotIn = e > 0 ? -Math.PI / 2 : Math.PI / 2;
      const three = [shopList[si++ % 12], shopList[si++ % 12], shopList[si++ % 12]];
      building(e * 22, Z(81), 24, 18, 7.2, 'blank', { variant: v, [face]: shopsMat(e * s > 0 ? three : three.reverse(), v) });
      building(e * 27, Z(56), 14, 22, 46 + (v % 2) * 6, 'tower', { variant: v });
      const start=stat.children.length;
      const block=building(e * 22, Z(28.5), 24, 23, 15, 'slab', { variant: v });
      W.blocks.old.push(block.col);
      const batch=stat.children.slice(start);
      original.add(...batch);
      for(const item of batch){
        if(item===block.mesh){
          // Retain the flats, but expose the shops below them.
          const top=item.clone();top.scale.y=7.2;top.position.y=11.4;
          const geo=top.geometry=GEO.box.clone(), uv=geo.attributes.uv;
          for(let j=0;j<uv.count;j++) uv.setY(j,.52+.48*uv.getY(j));
          high.add(top);
        }else if(item.position.y>=8.1)high.add(item.clone());
      }
      building(e * 51.5, Z(21.5), 11, 29, 9, 'terrace', { variant: v });
      building(e * 51.5, Z(51), 11, 30, 3.4, 'garage', { variant: v });
      building(e * 51.5, Z(81), 11, 30, 14.5, 'slab', { variant: v + 1 });
      building(e * 51.5, Z(110.5), 11, 29, 9, 'terrace', { variant: v + 1 });
      building(e * 35, Z(119.5), 44, 11, 9, 'terrace', { variant: v + 2 });
      // far backdrop, no collision
      building(e * 74, Z(40), 16, 24, 38 + v * 5, 'tower', { variant: v + 1, noCol: true });
      building(e * 78, Z(92), 18, 30, 26 + v * 6, 'slab', { variant: v, noCol: true });
      // rooftop clutter on the towers
      const th = 46 + (v % 2) * 6;
      stat.add(B(4, 2.4, 5, 0x55585e, e * 27, th + 1.2, Z(52)), B(0.1, 5, 0.1, 0x2c3036, e * 29, th + 2.5, Z(62)), B(14.4, 0.6, 22.4, 0x3a3c41, e * 27, th + 0.3, Z(56)));
      banner(zi, e * 19.86, 24, Z(56), 5.5, 14, rotIn);
      banner(1, e * 22, 9.4, Z(16.86), 3.6, 9, s > 0 ? Math.PI : 0);
      blockSign(ZONE_NAMES[zi], e * 18.93, 4.37, Z(56), rotIn);
      const np = PL(3.6, 1.2, plate, e * 9.83, 2.01, Z(20)); np.rotation.y = rotIn; original.add(np);
      const nb = PL(2.2, 0.95, noBall, e * 19.84, 2.2, Z(48.5)); nb.rotation.y = rotIn; stat.add(nb);
      // washing lines over the back alleys
      for (const z of [24, 31, 76, 84]) {
        stat.add(B(12, 0.03, 0.03, 0xdddddd, e * 40, 6.2, Z(z)));
        for (let k = 0; k < 6; k++) {
          const x=e*(35.45+k*1.8), col=pick([0xd8d2b9,0xac4032,0x315b8e,0xbb7e39,0xdddedf,0x222222,0x94395a]);
          const shirt=new THREE.Group();
          shirt.position.set(x,6.2,Z(z)); shirt.rotation.z=random()*.14-.07;
          shirt.rotation.x=random()*.38-.22;
          shirt.add(B(.63,.83,.027,col,0,-.42,0));
          for (const side of [-1,1]) {
            const arm=B(.23,.32,.029,col,side*.39,-.21,0);
            arm.rotation.z=side*.42; shirt.add(arm,B(.045,.11,.062,0x996846,side*.24,0,0));
          }
          stat.add(shirt);
        }
      }
      // kerb-side cover (kept clear of the middle of the road so the youts and the bus get through)
      put(lamp(e), e * 8.26, Z(22), 0, [0.4, 0.4, 6.6]); put(lamp(e), e * 9.4, Z(69), 0, [0.4, 0.4, 6.6]); put(lamp(e), e * 12, Z(95), 0, [0.4, 0.4, 6.6]);
      put(lamp(-e), e * 35, Z(52), 0, [0.4, 0.4, 6.6]); put(lamp(-e), e * 35, Z(88), 0, [0.4, 0.4, 6.6]);
      put(treeModel(), e * 14, Z(48), 0, [0.6, 0.6, 3.2]); put(treeModel(), e * 15, Z(64.5), 0, [0.6, 0.6, 3.2]); put(treeModel(), e * 24, Z(100), 0, [0.6, 0.6, 3.2]);
      put(wheelieBin(pick([0x2f5d3a, 0x1f4d7a, 0x5a3a2a])), e * 35.2, Z(30), 0, [0.7, 0.8, 1.1]); put(wheelieBin(0x2f5d3a), e * 35.2, Z(31.2), 0.2, [0.7, 0.8, 1.1]);
      put(wheelieBin(0x1f4d7a), e * 44.8, Z(72), 0, [0.7, 0.8, 1.1]);
      put(mattressModel(), e * 45.5, Z(58), e > 0 ? -Math.PI / 2 : Math.PI / 2, [0.6, 1.5, 2.0]);
      put(coneModel(), e * 7.2, Z(46), 0); original.add(put(coneModel(), e * 6.8, Z(12.5), 0));
    }
    // asymmetric dressing per half
    parkedOnStraight(park(0xb3261e), 4.9, Z(30), s > 0 ? 0 : Math.PI, [1.95, 4.4, 1.5]);
    parkedOnStraight(park(0, 'cab'), -4.9, Z(23), s > 0 ? Math.PI : 0, [1.95, 4.6, 1.85]);
    put(park(0xf2f2f2, 'van'), 4.9, Z(79), 0, [2.05, 5.1, 2.1]);
    put(park(0x2a5f9e), -4.9, Z(85), Math.PI, [1.95, 4.4, 1.5]);
    parkedOnStraight(park(0x9aa0a6), -4.9, Z(36), 0, [1.95, 4.4, 1.5]);
    put(skipModel(), -9.2, Z(61), 0, [2.2, 3.6, 1.25]);
    put(benchModel(), 9, Z(51), -Math.PI / 2, [0.6, 1.9, 0.55]);
    put(phoneBox(), 8.8, Z(62), -Math.PI/2, [1.0, 1.0, 2.6]);
    put(shelterModel(), 8.6, Z(26), -Math.PI / 2);
    // The bench, posts and timetable still provide cover after a pane breaks.
    addCol(9, Z(26), .44, 2.65, .6);
    for (const post of [-1.7,.32,1.7]) addCol(9.26, Z(26)+post, .14,.14,2.45);
    addCol(9.25, Z(26)+1.0,.1,1.22,2.33);
    bake.contact(9,Z(26),.56,3.4,1.7);
    installShelterGlass(scene, Z(26));
    put(skipModel(), 40, Z(76), Math.PI / 2, [3.6, 2.2, 1.25]);
    put(park(0x3a3d44), -40, Z(44), Math.PI / 2, [4.4, 1.95, 1.5]);
    put(wheelieBin(0x5a3a2a), -8, Z(105), 0, [0.7, 0.8, 1.1]); put(wheelieBin(0x2f5d3a), 8, Z(105), 0, [0.7, 0.8, 1.1]);
    put(benchModel(), -17, Z(104), 0, [1.9, 0.6, 0.55]); put(benchModel(), 17, Z(104), 0, [1.9, 0.6, 0.55]);
    // the shop at the end of the road
    const hq = building(0, Z(115.5), 28, 13, 10.5, 'blank', { variant: 2, hq: true });
    const t = s > 0 ? 0 : 1; W.hqMesh[t] = hq.mesh; W.hqCol[t] = hq.col;
    const trim = new THREE.Mesh(GEO.box, new THREE.MeshLambertMaterial({ color: 0xffffff })); trim.scale.set(28.4, 0.35, 2.6); trim.position.set(0, 3.9, Z(108.2)); trim.castShadow = true; scene.add(trim); W.hqTrim[t] = trim;
  }
  // ---- Bellend Junction (the middle)
  put(pigeonStatue(), -11.5, 11.5, Math.PI * 0.75, [2.1, 2.1, 1.5]);
  put(stallModel(0xd32f2f, 0xf4f4f4), 11.5, -11.5, Math.PI, [3.0, 1.5, 2.5]);
  put(stallModel(0x2e7d32, 0xf4f4f4), -24, -12, Math.PI, [3.0, 1.5, 2.5]);
  put(phoneBox(), 11, 11.5, 0, [1.0, 1.0, 2.6]); put(CY(0.3, 1.5, 0xc8102e, 0, 0.75, 0), 13, 11.5, 0, [0.6, 0.6, 1.6]); stat.add(CY(0.34, 0.14, 0xc8102e, 13, 1.56, 11.5));
  put(skipModel(), -11.5, -11.5, Math.PI / 2, [3.6, 2.2, 1.25]);
  for (const [x, z] of [[24, 12], [-24, 13], [36, -12], [-37, 12]]) put(treeModel(), x, z, 0, [0.6, 0.6, 3.2]);
  put(benchModel(), 20, 14.5, Math.PI, [1.9, 0.6, 0.55]); put(benchModel(), -30, -14.5, 0, [1.9, 0.6, 0.55]);
  put(park(0xe0b416), 26, -8.6, Math.PI / 2, [4.4, 1.95, 1.5]); put(park(0x5a2a6b), -30, 8.6, -Math.PI / 2, [4.4, 1.95, 1.5]);
  for (const e of [1, -1]) {
    put(barrierModel(), e * 53, -3, Math.PI / 2); put(barrierModel(), e * 53, 3, Math.PI / 2);
    put(lamp(e), e * 18, 7.6, 0, [0.4, 0.4, 6.6]); put(lamp(-e), e * 18, -7.6, 0, [0.4, 0.4, 6.6]);
    addCol(e * 58, 0, 2, 16, 60, { ghost: true }); // invisible end of the cross street
    // more skyline past the barriers
    building(e * 96, 20, 20, 26, 44, 'tower', { variant: e > 0 ? 1 : 2, noCol: true }); building(e * 92, -22, 18, 22, 30, 'slab', { variant: 1, noCol: true });
  }
  building(-30, -146, 30, 16, 52, 'tower', { variant: 1, noCol: true }); building(28, -150, 26, 18, 40, 'tower', { variant: 2, noCol: true });
  building(30, 146, 30, 16, 50, 'tower', { variant: 0, noCol: true }); building(-28, 150, 26, 18, 36, 'tower', { variant: 2, noCol: true });

  streetFurniture(stat,bake,cards,random,original);
  W.scenery = mergeStatic(stat);
  W.blocks.facade=mergeStatic(original);
  laneFlares(W.blocks.facade,W.blocks.lights,bake.time,noise.texture);
  W.blocks.upper=high;
  W.scenery.add(W.blocks.facade);
  scene.add(W.scenery);

  // Capture rings share the same reticle texture. Keep the road visible through
  // a captured area and concentrate the team colour in the edge markings.
  const mkDisc = (ring) => {
    const canvas=mkCanvas(512,512), a=canvas.getContext('2d');
    const g=a.createRadialGradient(256,256,0,256,256,256);
    g.addColorStop(0,ring?'#ffffff00':'#ffffff54');
    g.addColorStop(.84,ring?'#ffffff00':'#ffffff66');
    g.addColorStop(1,ring?'#ffffff77':'#ffffffff');
    a.fillStyle=g; a.fillRect(0,0,512,512);
    if (ring) {
      a.strokeStyle='#ffffff'; a.lineWidth=4;
      a.beginPath(); a.arc(256,256,252,0,TAU); a.stroke();
      a.lineWidth=7; a.setLineDash([22,9.9]);
      a.beginPath(); a.arc(256,256,244,0,TAU); a.stroke();
      a.setLineDash([]); a.fillStyle='#fff';
      a.translate(256,256);
      for (let k=0;k<16;k++) {
        a.fillRect(-2,224,4,11); a.rotate(TAU/16);
      }
    }
    return texFrom(canvas);
  };
  const ringTex=mkDisc(true), fillTex=mkDisc(false), disc=new THREE.CircleGeometry(1,104);
  for (const z of W.zones) {
    const ring = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ map:ringTex, transparent:true, opacity:.96, depthWrite:false }));
    ring.rotation.x = -Math.PI/2; ring.scale.setScalar(z.r); ring.position.set(z.x,.08,z.z); scene.add(ring); W.rings.push(ring);
    const fill = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ map:fillTex, transparent:true, opacity:.13, depthWrite:false }));
    fill.rotation.x = -Math.PI/2; fill.position.set(z.x,.07,z.z); fill.scale.setScalar(.01); scene.add(fill); W.fills.push(fill);
  }

  laneFlares(scene,cards,bake.time,noise.texture);
  laneRain(scene,bake.time,random);
}

// dress the world in the two gangs' colours for this match
function dressWorld(g0, g1) {
  const gs = [g0, g1];
  for (let t = 0; t < 2; t++) {
    W.hqMesh[t].material[t === 0 ? 5 : 4] = hqFrontMat(gs[t]);
    W.hqTrim[t].material.color.setHex(gs[t].color);
  }
  W.bannerMats.t0 = bannerMat(g0); W.bannerMats.t1 = bannerMat(g1);
}
