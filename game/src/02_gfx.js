// ============================================================================
// 02 GFX: geometry batching, street materials and procedural London façades
// Convention: every model faces local +Z. A unit's forward is (sin yaw, cos yaw).
// ============================================================================
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  sph: new THREE.SphereGeometry(0.5, 10, 8),
  cone: new THREE.ConeGeometry(0.5, 1, 10),
  plane: new THREE.PlaneGeometry(1, 1),
  torus: new THREE.TorusGeometry(0.5, 0.07, 6, 16),
  ring: new THREE.RingGeometry(0.92, 1, 56),
  disc: new THREE.CircleGeometry(1, 40),
};
const _mats = new Map();
function M(color, o) { // lit material, cached by colour + options
  const key = 'L' + color + (o ? JSON.stringify(o) : '');
  let m = _mats.get(key);
  if (!m) { m = new THREE.MeshLambertMaterial(Object.assign({ color }, o)); _mats.set(key, m); }
  return m;
}
function MB(color, o) { // unlit (glowing) material
  const key = 'B' + color + (o ? JSON.stringify(o) : '');
  let m = _mats.get(key);
  if (!m) { m = new THREE.MeshBasicMaterial(Object.assign({ color }, o)); _mats.set(key, m); }
  return m;
}
function B(w, h, d, color, x = 0, y = 0, z = 0, o) {
  const m = new THREE.Mesh(GEO.box, typeof color === 'object' ? color : M(color, o));
  m.scale.set(w, h, d); m.position.set(x, y, z); return m;
}
function CY(r, h, color, x = 0, y = 0, z = 0, o) {
  const m = new THREE.Mesh(GEO.cyl, typeof color === 'object' ? color : M(color, o));
  m.scale.set(r * 2, h, r * 2); m.position.set(x, y, z); return m;
}
function SP(r, color, x = 0, y = 0, z = 0, o) {
  const m = new THREE.Mesh(GEO.sph, typeof color === 'object' ? color : M(color, o));
  m.scale.setScalar(r * 2); m.position.set(x, y, z); return m;
}
function CO(r, h, color, x = 0, y = 0, z = 0, o) {
  const m = new THREE.Mesh(GEO.cone, typeof color === 'object' ? color : M(color, o));
  m.scale.set(r * 2, h, r * 2); m.position.set(x, y, z); return m;
}
function TO(r, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(GEO.torus, M(color)); m.scale.setScalar(r * 2); m.position.set(x, y, z); return m;
}
function PL(w, h, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(GEO.plane, mat); m.scale.set(w, h, 1); m.position.set(x, y, z); return m;
}
function grp(...kids) { const g = new THREE.Group(); for (const k of kids) if (k) g.add(k); return g; }
function wheelX(r, w, x, y, z, col = 0x15161a) { const m = CY(r, w, col, x, y, z); m.rotation.z = Math.PI / 2; return m; }

// The street is drawn in batches, including the separate faces of buildings.
// Preserve indices and only transform the vertex range of the requested face.
// Solid colours share two materials. Short depth cells let the camera and
// shadow frusta skip the blocks behind them without splitting every sign.
const _litBatch = new THREE.MeshLambertMaterial({ vertexColors: true });
const _glowBatch = new THREE.MeshBasicMaterial({ vertexColors: true });
const _smallPole = new THREE.CylinderGeometry(.5,.5,1,8);
const _smallBall = new THREE.SphereGeometry(.5,8,5);
// Thin street posts, roof fittings and decorative caps are usually only a
// few pixels across. Use lighter meshes here without changing animated actors.
function staticGeometry(o) {
  const g=o.geometry, r=o.scale;
  if(g===GEO.cyl && r.x<=.33 && r.z<=.33) return _smallPole;
  if(g===GEO.sph && Math.max(r.x,r.y,r.z)<=.69) return _smallBall;
  return g;
}
function mergeStatic(root, cast = true) {
  root.updateMatrixWorld(true);
  const batches = new Map(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  function collect(o, g, material, start, count, whole) {
    if (!material || !count) return;
    const index = g.index && g.index.array;
    const solid = !material.map && !material.transparent && !material.vertexColors &&
      material.side === THREE.FrontSide && material.fog && !material.alphaTest &&
      !material.userData.keepSeparate && (material.isMeshBasicMaterial ||
      (material.isMeshLambertMaterial && !material.emissiveMap && material.emissive.getHex() === 0));
    const batch = solid ? (material.isMeshLambertMaterial ? _litBatch : _glowBatch) : material;
    const z = o.matrixWorld.elements[14], cell = solid ? Math.floor((z + 24) / 48) : 0;
    const key = batch.id + '/' + cell;
    let b = batches.get(key);
    if (!b) {
      b = { parts: [], batch, solid, vertices: 0, indices: 0 };
      batches.set(key, b);
    }
    let lo = start, hi = start + count;
    if (index) {
      lo = 0; hi = g.attributes.position.count;
      if (!whole) {
        lo = Infinity; hi = 0;
        for (let i = start; i < start + count; i++) {
          lo = Math.min(lo, index[i]); hi = Math.max(hi, index[i] + 1);
        }
      }
    }
    b.parts.push({ g, index, start, count, lo, hi, mat: o.matrixWorld, color: material.color });
    b.vertices += hi - lo; b.indices += count;
  }
  root.traverse(o => {
    if (!o.isMesh) return;
    const g = staticGeometry(o);
    if (Array.isArray(o.material)) {
      for (const f of g.groups) collect(o, g, o.material[f.materialIndex], f.start, f.count, false);
    } else collect(o, g, o.material, 0, g.index ? g.index.count : g.attributes.position.count, true);
  });
  const out = new THREE.Group();
  for (const b of batches.values()) {
    const { batch, vertices, indices } = b, lit = !batch.isMeshBasicMaterial && !batch.isShaderMaterial;
    const pos = new Float32Array(vertices * 3), nor = new Float32Array(vertices * 3);
    const uv = b.solid ? null : new Float32Array(vertices * 2);
    const col = b.solid || batch.vertexColors ? new Float32Array(vertices * 3) : null;
    const idx = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
    let vert = 0, ptr = 0;
    for (const {g, index, start, count, lo, hi, mat, color} of b.parts) {
      const a = g.attributes;
      nm.getNormalMatrix(mat);
      for (let i = start; i < start + count; i++) idx[ptr++] = vert + (index ? index[i] : i) - lo;
      for (let i = lo; i < hi; i++, vert++) {
        const k = vert * 3;
        v.fromBufferAttribute(a.position, i).applyMatrix4(mat).toArray(pos, k);
        if (a.normal) v.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize().toArray(nor, k);
        if (uv && a.uv) { uv[vert*2] = a.uv.getX(i); uv[vert*2+1] = a.uv.getY(i); }
        if (col) {
          if (a.color && batch.vertexColors) v.fromBufferAttribute(a.color, i).toArray(col, k);
          else color.toArray(col, k);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, batch);
    m.castShadow = cast && lit && !batch.transparent;
    m.receiveShadow = lit && !batch.transparent;
    out.add(m);
  }
  return out;
}

// ---------------------------------------------------------------- canvas textures
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texFrom(c, o = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); }
  return t;
}
function fitFont(ctx, text, maxW, size, font) {
  let s = size;
  for (; s > 6; s--) { ctx.font = s + 'px ' + font; if (ctx.measureText(text).width <= maxW) break; }
  return s;
}
function speckle(ctx, x, y, w, h, n, cols, a = 0.25, max = 3) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = pick(cols); ctx.globalAlpha = Math.random() * a;
    const s = 1 + Math.random() * max; ctx.fillRect(x + Math.random() * w, y + Math.random() * h, s, s);
  }
  ctx.globalAlpha = 1;
}
// Painted at boot. Ambient occlusion, window recesses, grime, brick relief and
// interiors are baked separately from emitted light so the glass reads at night.
function artBox(a, ink, x, y, w, h) {
  a.fillStyle = ink; a.fillRect(x, y, w, h);
}
function artFade(a, x, y, w, h, top, bottom) {
  const g = a.createLinearGradient(x, y, x, y+h);
  g.addColorStop(0, top); g.addColorStop(1, bottom);
  artBox(a, g, x, y, w, h);
}
function artPool(a, x, y, w, h, color) {
  a.save(); a.translate(x, y); a.scale(w, h);
  const g = a.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color); g.addColorStop(1, '#0000');
  artBox(a, g, -1, -1, 2, 2); a.restore();
}
const _bondTiles = new Map();
function drawBrick(a, x, y, w, h, base, bw = 7, bh = 3) {
  const key = base + '/' + bw + '/' + bh;
  let tile = _bondTiles.get(key);
  if (!tile) {
    tile = mkCanvas(bw*23, bh*42);
    const t = tile.getContext('2d');
    artBox(t, base, 0, 0, tile.width, tile.height);
    for (let r = 0; r < 42; r++) {
      const yy = r*bh;
      artBox(t, '#d1b49550', 0, yy, tile.width, 0.8);
      artBox(t, '#281a1a50', 0, yy+bh-0.8, tile.width, 0.8);
      for (let xx = -(r%2)*bw/2; xx < tile.width; xx += bw) {
        artBox(t, pick(['#13090725','#342b2622','#ffd99821','#ed815819','#0019232b','#11090944','#edd5a615']), xx, yy, bw, bh);
        artBox(t, '#b7a3915b', xx, yy, 0.7, bh);
      }
    }
    speckle(t, 0, 0, tile.width, tile.height, tile.width*tile.height/4, ['#101922','#ffe0ab'], 0.23, 1.5);
    _bondTiles.set(key, tile);
  }
  artBox(a, a.createPattern(tile, 'repeat'), x, y, w, h);
}
function weatherWall(a, w, h) {
  for (let i=0; i<w/3; i++) artBox(a, pick(['#17121a13','#0a101917','#fffbe90a']), rnd(w), 0, rnd(1,7), rnd(h));
  for (let i=0; i<w/5; i++) artBox(a, '#12172132', rnd(w), h, rnd(1,5), -rnd(30));
  artFade(a, 0, 0, w, 15, '#090c13bb', '#090c1300');
  artFade(a, 0, h-45, w, 45, '#090c1300', '#090c13ab');
  const g = a.createLinearGradient(0,0,w,0);
  g.addColorStop(0, '#1623317f'); g.addColorStop(.05,'#06132400');
  g.addColorStop(.95,'#06132400'); g.addColorStop(1,'#1623317f'); artBox(a,g,0,0,w,h);
}
const LIT = ['#ffbd76', '#fadca4', '#ffa36f', '#ffe3ae', '#a9d3e8', '#6d9cb4'];
function windowPane(a, e, x, y, w, h, pLit = .36, frame = '#9b9b9d') {
  const lit = Math.random() < pLit, tint = pick(LIT), px = Math.max(1,Math.round(w/30));
  artBox(a,'#17191de0',x-2*px,y-2*px,w+4*px,h+5*px);
  artBox(a,frame,x-px,y-px,w+2*px,h+2*px);
  artFade(a,x,y,w,h,'#405467','#0c1220');
  if (lit) {
    artPool(e,x+w/2,y+h*.6,w,h,tint+'48');
    artFade(e,x,y,w,h,tint,tint+'52');
    artBox(e,'#fce1c274',x+w*.22,y+h*.12,w*.42,px);
    if (Math.random()<.4) {
      // Blinds across the top half.
      const stop = y+rnd(.25,.85)*h;
      for (let yy=y; yy<stop; yy+=px*3) artBox(e,'#241a1d85',x,yy,w,px*1.6);
    } else {
      const cw=w*rnd(.08,.32);
      for (let xx=0; xx<cw; xx+=px) {
        const col=pick(['#5d261887','#44231a8e','#44231ab0']);
        artBox(e,col,x+xx,y,px,h); artBox(e,col,x+w-px-xx,y,px,h);
      }
    }
    // Furnishings and plants breaking the light along the sill.
    for (let i=0; i<4; i++) artBox(e,'#13121b9a',x+rnd(.75*w),y+h,rnd(.06,.25)*w,-rnd(.04,.3)*h);
  } else {
    artBox(a,'#a6dfff2b',x,y,w,h*.25);
    artBox(a,'#090f1460',x,y,w*.32,h);
    if (Math.random()<.25) artBox(e,'#50799548',x+w*.38,y+h*.53,w*.46,h*.3);
  }
  for (const c of [a,e]) {
    const line = c===a ? '#565c64' : '#0f121a';
    artBox(c,line,x+Math.floor(w*.57),y,px,h);
    artBox(c,line,x,y+Math.floor(h*.28),w,px);
    artFade(c,x,y,w,h*.3,'#0a0c18b0','#0000');
  }
  artBox(a,'#b3af9e',x-2*px,y+h+px,w+4*px,px);
  artFade(a,x-2*px,y+h+2*px,w+4*px,px*3,'#050a10b0','#0000');
}
function tag(a, text, x, y, size, col, rot = 0) {
  a.save(); a.translate(x,y); a.rotate(rot); a.transform(1,0,-.16,1,0,0);
  a.textAlign='left'; a.textBaseline='alphabetic';
  a.font='bold '+size+'px '+FONT_M; a.fillStyle=col; a.globalAlpha=.82;
  a.lineJoin='round'; a.lineWidth=size*.17; a.strokeStyle='#0f1119'; a.strokeText(text,0,0); a.fillText(text,0,0);
  artBox(a,col,0,size*.14,a.measureText(text).width*.8,size*.08); a.restore();
}
function enamelDoor(a,e,x,y,w,h) {
  artBox(a,'#100e16',x-2,y-2,w+4,h+2);
  artBox(a,pick(['#8d3732','#136353','#2c4560','#534d4d']),x,y,w,h);
  artBox(a,'#1f2530',x+2,y+2,w-4,h*.3);
  artBox(e,pick(['#dfa569','#102d3f','#a5c3bf']),x+2,y+2,w-4,h*.26);
  artBox(a,'#e0c38a',x+3,y+h*.55,w-6,2);
  artBox(a,'#231d2170',x+2,y+h*.67,w-4,h*.28);
}
const _fac = new Map();
function finishFront(key, ca, ce) {
  const mat = new THREE.MeshLambertMaterial({ map: texFrom(ca), emissiveMap: texFrom(ce), emissive: 0xffffff });
  _fac.set(key, mat);
  return mat;
}
function facadeMat(style, wM, hM, variant = 0) {
  const tower=style==='tower', terrace=style==='terrace', garage=style==='garage', slab=style==='slab';
  // The visual pitch is shared with the balconies placed by buildWorld.
  const cols=Math.max(1,Math.round(wM/(terrace ? 5.4 : 3.1)));
  const floors=garage ? 1 : Math.max(1,Math.round(hM/2.95));
  const v=variant%3, key=[style,cols,floors,v].join('/');
  if (_fac.has(key)) return _fac.get(key);
  const U=terrace?112:tower?46:66, V=tower?46:66, w=U*cols, h=V*floors;
  const ca=mkCanvas(w,h), ce=mkCanvas(w,h), a=ca.getContext('2d'), e=ce.getContext('2d');
  artBox(e,'#000',0,0,w,h);
  if (tower) {
    artBox(a,['#655f55','#767372','#625b55'][v],0,0,w,h);
    speckle(a,0,0,w,h,w*h/45,['#161d22','#e0dbc4'],.23,4);
  } else drawBrick(a,0,0,w,h,['#854d3c','#8d795e','#745647'][v]);
  for(let f=0;f<floors;f++) {
    const y=h-(f+1)*V;
    for(let c=0;c<cols;c++) {
      const x=c*U;
      if (tower) {
        if (!f) {
          if (c%3===1) enamelDoor(a,e,x+14,y+8,19,38);
          else if (c%2===0) tag(a,pick(BANTER.graffiti),x+3,y+32,11,'#ddd8ae',-.12);
        } else {
          artBox(a,'#182230a0',x+3,y+2,U-5,V-2);
          artBox(a,['#4e6273','#72463c','#64695a'][v],x+4,y+29,U-7,13);
          windowPane(a,e,x+7,y+6,31,19,.32);
          artFade(a,x+3,y+28,U-6,14,'#0a121f62','#fdf8bc1f');
          if (c===1 && v===1) artBox(e,'#70a2af50',x+6,y+6,33,34);
        }
      } else if (terrace) {
        artBox(a,'#22232a',x,0,2,h);
        if (!f) {
          artBox(a,'#c6c1a7',x+11,y+10,32,56);
          enamelDoor(a,e,x+15,y+14,24,52);
          windowPane(a,e,x+57,y+13,39,36,.52);
        } else for (const dx of [14,62]) {
          artBox(a,'#b6ab97',x+dx-3,y+9,37,3);
          windowPane(a,e,x+dx,y+15,31,34,.4);
        }
      } else if (garage) {
        artBox(a,'#161e26',x+3,9,U-6,V-9);
        artBox(a,pick(['#315875','#844e3e','#576865','#858381']),x+5,11,U-10,V-11);
        for(let k=11;k<V;k+=3) artBox(a,'#151a2160',x+5,k,U-10,1);
        artFade(a,x+4,11,U-8,25,'#191d28b8','#03050a00');
        artBox(a,'#131515',x+29,42,9,3);
      } else if (slab) {
        if (!f && c%4===1) {
          artFade(a,x+2,y+6,U-4,60,'#0e121c','#1b1e27');
          enamelDoor(a,e,x+21,y+17,24,49);
          artPool(e,x+30,y+14,30,18,'#fdb36594');
          artBox(e,'#ffdd9b',x+21,y+10,20,2);
        } else {
          windowPane(a,e,x+11,y+12,43,30,.36);
          if (f) {
            artBox(a,'#7c7771',x+4,y+49,U-8,11);
            for (let k=5;k<U-4;k+=4) artBox(a,'#23303c70',x+k,y+49,1,11);
          }
        }
      } else if (f && c%3!==1) windowPane(a,e,x+18,y+15,28,29,.28);
    }
    if (tower || slab) {
      artFade(a,0,y,w,12,'#090f1caa','#090f1c00');
      artBox(a,'#b7b2a2',0,y+V-4,w,2);
      artBox(a,'#595655',0,y+V-2,w,2);
    }
  }
  for (let i=0;i<cols/3;i++) {
    const x=i*3*U+2;
    artBox(a,'#080d1587',x-2,0,7,h); artBox(a,'#2e333a',x,0,3,h);
    artBox(a,'#777978',x,0,1,h);
    for(let y=12;y<h;y+=V) artBox(a,'#17191b',x-1,y,5,2);
  }
  if (!terrace && !tower)
    tag(a,pick(BANTER.graffiti),rnd(.45*w)+8,h-12,15,pick(['#ccd9ed','#fdaf6a','#f08777']),-.12);
  weatherWall(a,w,h);
  return finishFront(key,ca,ce);
}

// Interior show windows. Each bay has a separately lit back wall, hanging
// fittings, stocked shelves, lower panels, mullions and glass reflections.
function frontGlass(a,e,x,y,w,h,style) {
  const dark='#10151f', tall=style===2;
  const light=['#ffd591','#abe6ff','#ff9381','#ffd3e2'][style%4];
  artBox(a,dark,x,y,w,h);
  artFade(e,x,y,w,h,'#172236',light+'98');
  const units=Math.max(2,Math.round(w/h*2.1));
  for(let i=0;i<units;i++) {
    const u=w/units, xx=x+i*u;
    artFade(e,xx+3,y+h*.13,u-6,h*.59,'#4d4141','#151823');
    if ((style+i)%3!==0) {
      const tint=pick(['#c88559','#756465','#d8b587','#8aa7b0']);
      for(let row=0;row<4;row++) {
        const yy=y+h*(.26+row*.14);
        artBox(e,tint,xx+4,yy,u-8,1.5);
        for(let s=5;s<u-8;s+=6) {
          const bh=rnd(.05,.13)*h;
          artBox(e,pick(['#efbb68','#6c412f','#231c1b','#a57f66','#512c29','#769392']),xx+s,yy-bh,4,bh);
          artBox(e,'#ffecb783',xx+s,yy-bh,4,2);
        }
      }
    } else {
      artFade(e,xx+5,y+h*.18,u-10,h*.56,light+'bf','#141d28');
      const head=h*.062;
      e.fillStyle='#241c25';
      e.beginPath(); e.arc(xx+u*.38,y+h*.42,head,0,TAU); e.fill();
      e.beginPath(); e.ellipse(xx+u*.38,y+h*.69,head*2.1,head*3.7,0,0,TAU); e.fill();
    }
    artPool(e,xx+u/2,y+9,u*.69,h*.5,light+'bd');
    artBox(e,'#fff2d7',xx+6,y+7,u-12,3);
    if(i) artBox(e,'#151b24',xx-1,y,2,h);
  }
  artFade(e,x,y+h*.66,w,h*.34,'#181d2a','#0c1321');
  artBox(e,light+'bf',x,y+h*.65,w,2);
  // Diagonal reflection in the pane.
  e.fillStyle='#9ecbff25'; e.beginPath();
  e.moveTo(x+w*.38,y); e.lineTo(x+w*.52,y); e.lineTo(x+w*.27,y+h); e.lineTo(x+w*.13,y+h); e.closePath(); e.fill();
  artBox(e,'#101821',x,y+20,w,3);
  artBox(e,'#101821',x,y+h-5,w,5);
  artBox(a,'#90827b',x,y+h-5,w,2);
  if (w>110) {
    const bx=x+w*.67, by=y+h*.31;
    artBox(e,'#1a1d24',bx-2,by-2,41,23);
    e.strokeStyle=tall?'#ffc978':'#fc6462'; e.lineWidth=1.5; e.strokeRect(bx,by,37,19);
    e.fillStyle=tall?'#ffba39':'#ff866d'; e.font='bold 10px Arial'; e.fillText('OPEN',bx+4,by+13);
    artPool(e,bx+18,by+10,50,26,'#ff5e403a');
  }
}
function shopDoor(a,e,x,y,w,h) {
  artBox(a,'#222834',x,y,w,h);
  artFade(e,x+4,y+4,w-8,h-6,'#fbce87','#1d2633');
  artBox(e,'#181a1c',x+w/2-2,y,4,h);
  for (let i=0; i<2; i++) artBox(e,'#a4a891',x+w/2+(i?5:-8),y+h*.45,2,18);
  artBox(e,'#1d2833',x+4,y+17,w-8,3);
  artBox(e,'#141b2b',x,y+h*.8,w,h*.2);
  artBox(e,'#887d71',x,y+h-5,w,2);
}
function paintedSign(a,e,x,y,w,h,top,sub,color,font=FONT_D) {
  artBox(a,'#11151d',x,y,w,h);
  for (const c of [a,e]) {
    c.save();
    artBox(c,color+(c===a?'cc':'95'),x+3,y+3,w-6,h-6);
    artFade(c,x,y+2,w,h*.85,'#f8f5ff33','#0d122935');
    artBox(c,'#fff8d7ad',x+7,y+5,w-14,1.5);
    artBox(c,'#f5e2b590',x+7,y+h-6,w-14,1);
    c.textAlign='center'; c.textBaseline='middle';
    fitFont(c,top,w-28,h*.54,font);
    c.fillStyle='#1a1c28'; c.fillText(top,x+w/2+1,y+h*.432+2);
    c.fillStyle='#fff7df'; c.fillText(top,x+w/2,y+h*.432);
    fitFont(c,sub,w-22,h*.19,FONT_B); c.fillStyle='#eee3cc';
    c.fillText(sub,x+w/2,y+h*.775);
    c.restore();
  }
  for(let k=0;k<3;k++) artPool(e,x+w*(k+.5)/3,y+h*.2,w*.2,h*.72,'#fff5db33');
}
function shopsMat(shops,variant=0) {
  const key='shop/'+variant+'/'+shops.map(s=>s[0]).join('/');
  if(_fac.has(key)) return _fac.get(key);
  const u=288,h=360,w=shops.length*u;
  const ca=mkCanvas(w,h), ce=mkCanvas(w,h), a=ca.getContext('2d'), e=ce.getContext('2d');
  artBox(e,'#000',0,0,w,h);
  drawBrick(a,0,0,w,h,['#874a35','#916b57','#85523d','#796454'][variant%4],13,5);
  shops.forEach(([name,color,sub],i)=>{
    const x=i*u;
    for(let k=0;k<3;k++) {
      const left=x+29+k*84;
      artBox(a,'#ab9b8e',left-5,29,69,8);
      windowPane(a,e,left,42,59,84,.48);
    }
    artBox(a,'#22242b',x,0,6,h);
    artBox(a,'#777879',x+1,0,1,h);
    artBox(a,'#1e2531',x+10,206,u-20,154);
    artPool(e,x+u/2,158,u*.67,50,color+'6c');
    if((variant*2+i)%5===3) {
      artBox(a,'#586066',x+10,226,u-20,134);
      for(let yy=226;yy<360;yy+=5) artBox(a,'#171b22ac',x+10,yy,u-20,2);
      artFade(a,x+10,226,u-20,40,'#171e2adc','#2c383f00');
      tag(a,pick(BANTER.graffiti),x+27,332,34,'#f3d3b4',-.14);
      artPool(e,x+u*.48,222,u*.48,64,'#ffb87148');
    } else {
      frontGlass(a,e,x+14,234,186,120,(i+variant)%4);
      shopDoor(a,e,x+206,234,68,126);
    }
    paintedSign(a,e,x+3,169,u-6,57,name,sub.toUpperCase(),color,(variant+i)%4===1?FONT_S:FONT_D);
    artBox(a,'#131820',x,226,u,7);
    artBox(e,'#f7dfb5',x+25,229,u-50,2);
  });
  weatherWall(a,w,h);
  return finishFront(key,ca,ce);
}

function hqFrontMat(gang) {
  const key='hq/'+gang.id;
  if(_fac.has(key)) return _fac.get(key);
  const w=1152,h=432,ca=mkCanvas(w,h),ce=mkCanvas(w,h),a=ca.getContext('2d'),e=ce.getContext('2d');
  artBox(e,'#000',0,0,w,h);
  drawBrick(a,0,0,w,h,'#88584a',11,4);
  for(let i=0;i<10;i++) {
    windowPane(a,e,31+i*114,39,62,78,.4);
    artPool(e,62+i*114,170,118,74,gang.css+'63');
    artBox(a,'#241f26',i*114,0,5,166);
  }
  artBox(a,'#14161e',0,275,w,h-275);
  paintedSign(a,e,0,162,w,97,gang.hq.toUpperCase(),gang.hqSub,gang.css,FONT_S);
  for(let i=0;i<2;i++){
    const x=i?672:16;
    frontGlass(a,e,x,285,464,141,gang.id==='crap'?1:0);
    for(let k=1;k<=3;k++) {
      artBox(e,'#0f1016',x+116*k-4,285,8,141);
      artBox(a,'#595964',x+116*k-4,285,8,141);
    }
    const bx=i?w-100:100;
    for(const c of [a,e]){
      c.save();
      c.beginPath(); c.arc(bx,210,34,0,TAU); c.fillStyle='#12171e'; c.fill();
      c.strokeStyle='#fff6d3'; c.lineWidth=2; c.stroke(); c.fillStyle='#fff4e6'; c.textAlign='center';
      fitFont(c,gang.code,54,24,FONT_D); c.fillText(gang.code,bx,218);
      c.restore();
    }
  }
  shopDoor(a,e,501,285,150,147);
  artBox(e,gang.css,0,277,w,3);
  weatherWall(a,w,h);
  return finishFront(key,ca,ce);
}

const _labels = new Map();
function labelMat(lines, bg, fg, w = 256, h = 128, font = FONT_D, glow = false) {
  const key = lines.join('|') + bg + fg + w + 'x' + h + font + glow;
  if (_labels.has(key)) return _labels.get(key);
  const c = mkCanvas(w, h), a = c.getContext('2d');
  if (bg) { a.fillStyle = bg; a.fillRect(0, 0, w, h); }
  a.fillStyle = fg; a.textAlign = 'center'; a.textBaseline = 'middle';
  const lh = h / (lines.length + 0.4);
  lines.forEach((t, i) => { fitFont(a, t, w - 16, lh * 0.9, font); a.fillText(t, w / 2, lh * (i + 0.7)); });
  const t = texFrom(c);
  const m = glow ? new THREE.MeshBasicMaterial({ map: t, transparent: !bg })
    : new THREE.MeshLambertMaterial({ map: t, transparent: !bg, side: THREE.DoubleSide });
  _labels.set(key, m); return m;
}
// white enamel London street nameplate
function plateMat(street, code, borough) {
  const w = 384, h = 128, c = mkCanvas(w, h), a = c.getContext('2d');
  a.fillStyle = '#f4f2ea'; a.fillRect(0, 0, w, h);
  a.strokeStyle = '#111'; a.lineWidth = 5; a.strokeRect(6, 6, w - 12, h - 12);
  a.fillStyle = '#111'; a.textBaseline = 'middle';
  a.font = '15px ' + FONT_B; a.fillText(borough.toUpperCase(), 20, 26);
  fitFont(a, street.toUpperCase(), w - 150, 62, FONT_D); a.fillText(street.toUpperCase(), 20, 80);
  a.fillStyle = '#c8102e'; a.textAlign = 'right'; a.font = '50px ' + FONT_D; a.fillText(code, w - 20, 82);
  return new THREE.MeshLambertMaterial({ map: texFrom(c) });
}
function bannerMat(gang) {
  const key='banner/'+(gang?gang.id:'neutral');
  if (_fac.has(key)) return _fac.get(key);
  const w=248,h=620,c=mkCanvas(w,h),a=c.getContext('2d');
  const ink='#121922', accent=gang?gang.css:'#dbcba9';
  artBox(a,ink,0,0,w,h);
  for(let i=-2;i<7;i++) {
    a.save(); a.translate(i*53,0); a.transform(1,0,-.6,1,0,0);
    artBox(a,accent,0,0,24,23); a.restore();
  }
  artBox(a,accent,0,h-25,w,25);
  a.save(); a.translate(w/2,h/2); a.rotate(-Math.PI/2);
  a.textAlign='center'; a.textBaseline='middle';
  const title=gang?gang.code:'TO LET';
  a.fillStyle=accent;
  fitFont(a,title,h-72,168,FONT_S); a.fillText(title,0,-14);
  a.fillStyle='#f8ecd2'; a.font='25px '+FONT_B;
  a.fillText(gang?'THIS BLOCK IS OURS  /  '+gang.manor.toUpperCase():'FLATS AVAILABLE  /  LIFT OUT OF ORDER',0,84,h-52);
  a.restore();
  // Creases and worn screen print.
  for(let x=0;x<w;x+=28) {
    const grad=a.createLinearGradient(x,0,x+28,0);
    grad.addColorStop(0,'#03071200'); grad.addColorStop(.45,'#04051150'); grad.addColorStop(1,'#f5eadc0b');
    artBox(a,grad,x,0,28,h);
  }
  speckle(a,0,0,w,h,2200,['#e3d4c2','#050515'],.29,3);
  const map=texFrom(c), m=new THREE.MeshLambertMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.28,side:THREE.DoubleSide});
  _fac.set(key,m); return m;
}
