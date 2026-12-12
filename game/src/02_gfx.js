// ============================================================================
// 02 GFX: shared geometry, material cache, canvas textures, low-poly models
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

// merge every single-material mesh under root into one mesh per material (far fewer draw calls)
const _nonIdx = new WeakMap();
function mergeStatic(root, cast = true) {
  root.updateMatrixWorld(true);
  const buckets = new Map(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  root.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    let b = buckets.get(o.material);
    if (!b) { b = { pos: [], nor: [], uv: [] }; buckets.set(o.material, b); }
    let g = o.geometry;
    if (g.index) { let n = _nonIdx.get(g); if (!n) { n = g.toNonIndexed(); _nonIdx.set(g, n); } g = n; }
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); b.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); b.nor.push(v.x, v.y, v.z);
      b.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    }
  });
  const out = new THREE.Group();
  for (const [mat, b] of buckets) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    const m = new THREE.Mesh(g, mat);
    const glow = mat.isMeshBasicMaterial || mat.transparent;
    m.castShadow = cast && !glow; m.receiveShadow = !glow;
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
function drawBrick(ctx, x, y, w, h, base, bw = 9, bh = 4) {
  ctx.fillStyle = base; ctx.fillRect(x, y, w, h);
  for (let r = 0, yy = y; yy < y + h; yy += bh, r++) {
    for (let xx = x - (r % 2) * bw / 2; xx < x + w; xx += bw) {
      const t = Math.random();
      if (t < 0.3) { ctx.fillStyle = t < 0.15 ? 'rgba(0,0,0,0.13)' : 'rgba(255,220,180,0.1)'; ctx.fillRect(Math.max(x, xx), yy, Math.min(bw, x + w - xx), bh); }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x, yy, w, 1);
  }
}
const LIT = ['#ffd27a', '#ffe2a0', '#ffc061', '#fff0c8', '#9fd6ff'];
function windowPane(a, e, x, y, w, h, pLit = 0.4, frame = '#e8e4da') {
  a.fillStyle = frame; a.fillRect(x - 1, y - 1, w + 2, h + 2);
  if (Math.random() < pLit) {
    const col = pick(LIT); a.fillStyle = col; a.fillRect(x, y, w, h); e.fillStyle = col; e.fillRect(x, y, w, h);
    if (Math.random() < 0.5) { const cw = w * (0.2 + Math.random() * 0.25); a.fillStyle = e.fillStyle = 'rgba(60,30,20,0.55)'; a.fillRect(x, y, cw, h); e.fillRect(x, y, cw, h); }
  } else {
    a.fillStyle = '#1a232e'; a.fillRect(x, y, w, h);
    a.fillStyle = 'rgba(255,255,255,0.07)'; a.fillRect(x, y, w, h * 0.4);
    if (Math.random() < 0.3) { a.fillStyle = pick(['#6b7a86', '#8a7f72', '#51606b']); a.fillRect(x, y, w * 0.5, h); }
  }
}
function tag(a, text, x, y, size, col, rot = 0) {
  a.save(); a.translate(x, y); a.rotate(rot); a.font = size + 'px ' + FONT_M; a.fillStyle = col; a.globalAlpha = 0.85; a.fillText(text, 0, 0); a.restore();
}

const _fac = new Map();
// style: tower | slab | terrace | garage | blank. Returns a lit material with glowing windows.
function facadeMat(style, wM, hM, variant = 0) {
  const key = style + '_' + Math.round(wM) + '_' + Math.round(hM) + '_' + variant;
  if (_fac.has(key)) return _fac.get(key);
  const bay = style === 'terrace' ? 5.4 : style === 'garage' ? 3.0 : 3.1;
  const fl = style === 'garage' ? hM : 2.95;
  const cols = Math.max(1, Math.round(wM / bay)), floors = Math.max(1, Math.round(hM / fl));
  const U = style === 'terrace' ? 64 : 40, V = 40;
  const W = cols * U, H = floors * V;
  const ca = mkCanvas(W, H), ce = mkCanvas(W, H), a = ca.getContext('2d'), e = ce.getContext('2d');
  e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
  if (style === 'tower') {
    const base = ['#8e897f', '#7f8388', '#96897a'][variant % 3], accent = ['#3f6e8c', '#a6523c', '#5c7a4c'][variant % 3];
    a.fillStyle = base; a.fillRect(0, 0, W, H);
    speckle(a, 0, 0, W, H, W * H / 40, ['#000', '#fff', '#5a4a3a'], 0.12, 4);
    for (let f = 0; f < floors; f++) {
      const y0 = H - (f + 1) * V;
      a.fillStyle = 'rgba(0,0,0,0.25)'; a.fillRect(0, y0 + V - 2, W, 2);
      for (let c = 0; c < cols; c++) {
        const x0 = c * U;
        if (f === 0) {
          if (c % 3 === 1) { a.fillStyle = '#2a3138'; a.fillRect(x0 + 10, y0 + 8, 20, 30); e.fillStyle = '#6f7f66'; e.fillRect(x0 + 13, y0 + 11, 14, 10); a.fillStyle = '#9fb093'; a.fillRect(x0 + 13, y0 + 11, 14, 10); }
          else if (Math.random() < 0.5) tag(a, pick(BANTER.graffiti), x0 + 2, y0 + 30, 9, pick(['#e23', '#18f', '#fff', '#111', '#f5d']), -0.1);
          continue;
        }
        windowPane(a, e, x0 + 7, y0 + 5, 26, 15, 0.42);
        a.fillStyle = (c + f) % 2 ? accent : 'rgba(255,255,255,0.18)'; a.fillRect(x0 + 3, y0 + 24, 34, 11);
        a.fillStyle = 'rgba(0,0,0,0.3)'; a.fillRect(x0 + 3, y0 + 35, 34, 1);
        const r = Math.random();
        if (r < 0.1) { a.fillStyle = '#ddd'; a.beginPath(); a.arc(x0 + 30, y0 + 23, 4, 0, TAU); a.fill(); }
        else if (r < 0.2) { a.fillStyle = '#fff'; a.fillRect(x0 + 8, y0 + 25, 16, 9); a.fillStyle = '#d22'; a.fillRect(x0 + 15, y0 + 25, 2, 9); a.fillRect(x0 + 8, y0 + 29, 16, 2); }
        else if (r < 0.34) { for (let k = 0; k < 3; k++) { a.fillStyle = pick(['#e9e2d0', '#c9463c', '#3b6ea5', '#e0b32e', '#eee']); a.fillRect(x0 + 6 + k * 9, y0 + 26, 7, 7); } }
      }
    }
  } else if (style === 'slab') {
    const brick = ['#7a4f3e', '#6f5546', '#845243'][variant % 3];
    drawBrick(a, 0, 0, W, H, brick);
    const doors = ['#1f5d8c', '#8c2a25', '#2f6b45', '#3a3a3a', '#b88a1e'];
    for (let f = 0; f < floors; f++) {
      const y0 = H - (f + 1) * V;
      for (let c = 0; c < cols; c++) {
        const x0 = c * U;
        if (f === 0 && c % 4 === 2) { a.fillStyle = '#20262c'; a.fillRect(x0 + 6, y0 + 6, 28, 34); continue; }
        a.fillStyle = pick(doors); a.fillRect(x0 + 4, y0 + 7, 10, 21);
        windowPane(a, e, x0 + 19, y0 + 8, 16, 12, 0.4);
      }
      if (f > 0) {
        a.fillStyle = '#d9d5c9'; a.fillRect(0, y0 + 28, W, 9);
        a.fillStyle = 'rgba(0,0,0,0.22)'; a.fillRect(0, y0 + 37, W, 3);
        for (let x = 0; x < W; x += 5) { a.fillStyle = 'rgba(0,0,0,0.18)'; a.fillRect(x, y0 + 28, 1, 9); }
        if (Math.random() < 0.6) { for (let k = 0; k < 4; k++) { a.fillStyle = pick(['#e9e2d0', '#c9463c', '#3b6ea5', '#eee', '#222']); a.fillRect(Math.random() * (W - 10), y0 + 29, 8, 7); } }
      } else if (Math.random() < 0.9) tag(a, pick(BANTER.graffiti), Math.random() * Math.max(1, W - 90), y0 + 36, 10, pick(['#f33', '#3bf', '#fff', '#fd3']), -0.06);
    }
  } else if (style === 'terrace') {
    const brick = ['#a58c62', '#8b4c3b', '#9a8a70'][variant % 3];
    drawBrick(a, 0, 0, W, H, brick);
    const doors = ['#143b5e', '#7c1e1e', '#1e4d33', '#222', '#c9a227', '#5b2a6b'];
    for (let c = 0; c < cols; c++) {
      const x0 = c * U;
      a.fillStyle = 'rgba(0,0,0,0.25)'; a.fillRect(x0, 0, 1, H);
      for (let f = 0; f < floors; f++) {
        const y0 = H - (f + 1) * V;
        if (f === 0) {
          a.fillStyle = '#e8e4da'; a.fillRect(x0 + 7, y0 + 6, 17, 34); a.fillStyle = pick(doors); a.fillRect(x0 + 9, y0 + 9, 13, 31);
          a.fillStyle = '#ffd27a'; a.fillRect(x0 + 11, y0 + 11, 9, 5); e.fillStyle = '#ffd27a'; e.fillRect(x0 + 11, y0 + 11, 9, 5);
          windowPane(a, e, x0 + 32, y0 + 9, 24, 20, 0.45);
        } else { windowPane(a, e, x0 + 9, y0 + 9, 16, 22, 0.35); windowPane(a, e, x0 + 37, y0 + 9, 16, 22, 0.35); }
      }
    }
    a.fillStyle = '#3b3f45'; a.fillRect(0, 0, W, 4);
  } else if (style === 'garage') {
    drawBrick(a, 0, 0, W, H, '#6e625a');
    const cs = ['#3d6a8a', '#7d8a8f', '#8a3a33', '#d9d5c9', '#3f6b4a'];
    for (let c = 0; c < cols; c++) {
      const x0 = c * U; a.fillStyle = pick(cs); a.fillRect(x0 + 3, 9, U - 6, V - 9);
      for (let y = 12; y < V; y += 5) { a.fillStyle = 'rgba(0,0,0,0.2)'; a.fillRect(x0 + 3, y, U - 6, 1); }
      if (Math.random() < 0.7) tag(a, pick(BANTER.graffiti), x0 + 4, 30, 8, pick(['#111', '#fff', '#f33', '#3bf']), -0.12);
    }
    a.fillStyle = '#2c2f33'; a.fillRect(0, 0, W, 5);
  } else {
    drawBrick(a, 0, 0, W, H, ['#7a4f3e', '#a58c62', '#6f5546'][variant % 3]);
    for (let f = 1; f < floors; f++) for (let c = 0; c < cols; c++) if (Math.random() < 0.35) windowPane(a, e, c * U + 12, H - (f + 1) * V + 10, 14, 14, 0.4);
    for (let k = 0; k < Math.max(1, cols / 2); k++) tag(a, pick(BANTER.graffiti), Math.random() * Math.max(1, W - 100), H - 6 - Math.random() * 14, 11 + Math.random() * 5, pick(['#f33', '#3bf', '#fff', '#fd3', '#f6c']), -0.08 + Math.random() * 0.1);
  }
  const m = new THREE.MeshLambertMaterial({ map: texFrom(ca), emissiveMap: texFrom(ce), emissive: 0xffffff, emissiveIntensity: 1.25 });
  _fac.set(key, m); return m;
}

// a parade of shops with daft names; one bay per shop
function shopsMat(shops, variant = 0) {
  const U = 160, H = 216, W = shops.length * U;
  const ca = mkCanvas(W, H), ce = mkCanvas(W, H), a = ca.getContext('2d'), e = ce.getContext('2d');
  e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
  drawBrick(a, 0, 0, W, 104, ['#8b4c3b', '#a58c62'][variant % 2], 10, 5);
  shops.forEach((s, i) => {
    const x0 = i * U;
    for (let k = 0; k < 3; k++) windowPane(a, e, x0 + 18 + k * 46, 26, 30, 44, 0.4);
    a.fillStyle = s[1]; a.fillRect(x0 + 2, 104, U - 4, 36);
    a.textAlign = 'center'; a.textBaseline = 'middle';
    let fs = fitFont(a, s[0], U - 18, 30, FONT_D);
    a.fillStyle = '#fff'; a.fillText(s[0], x0 + U / 2, 119);
    e.font = a.font; e.textAlign = 'center'; e.textBaseline = 'middle'; e.fillStyle = '#fff'; e.fillText(s[0], x0 + U / 2, 119);
    fs = fitFont(a, s[2].toUpperCase(), U - 30, 11, FONT_B); a.fillStyle = 'rgba(255,255,255,0.8)'; a.fillText(s[2].toUpperCase(), x0 + U / 2, 134);
    const shut = Math.random() < 0.35;
    if (shut) {
      a.fillStyle = '#8b9096'; a.fillRect(x0 + 6, 142, U - 12, 74);
      for (let y = 144; y < H; y += 4) { a.fillStyle = 'rgba(0,0,0,0.2)'; a.fillRect(x0 + 6, y, U - 12, 1); }
      a.textAlign = 'left'; tag(a, pick(BANTER.graffiti), x0 + 14, 190, 20, pick(['#e23', '#18f', '#111', '#f5d']), -0.1); a.textAlign = 'center';
    } else {
      const g = pick(['#ffe2a0', '#fff0c8', '#bfe6ff', '#ffd27a']);
      a.fillStyle = '#20262c'; a.fillRect(x0 + 6, 142, U - 12, 74);
      a.fillStyle = g; a.fillRect(x0 + 10, 146, U - 62, 62); e.fillStyle = g; e.fillRect(x0 + 10, 146, U - 62, 62);
      a.fillStyle = e.fillStyle = 'rgba(40,20,10,0.5)';
      for (let k = 0; k < 4; k++) { const bx = x0 + 14 + k * 22, bh = 14 + Math.random() * 26; a.fillRect(bx, 208 - bh, 16, bh); e.fillRect(bx, 208 - bh, 16, bh); }
      a.fillStyle = g; a.fillRect(x0 + U - 46, 150, 34, 66); e.fillStyle = g; e.globalAlpha = 0.7; e.fillRect(x0 + U - 46, 150, 34, 66); e.globalAlpha = 1;
      a.fillStyle = '#20262c'; a.fillRect(x0 + U - 30, 150, 2, 66);
    }
    a.textBaseline = 'alphabetic'; a.textAlign = 'left';
  });
  return new THREE.MeshLambertMaterial({ map: texFrom(ca), emissiveMap: texFrom(ce), emissive: 0xffffff, emissiveIntensity: 1.3 });
}

// gang HQ shopfront: big lit sign
function hqFrontMat(gang) {
  const W = 640, H = 256, ca = mkCanvas(W, H), ce = mkCanvas(W, H), a = ca.getContext('2d'), e = ce.getContext('2d');
  e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
  drawBrick(a, 0, 0, W, 96, '#6f5546', 10, 5);
  for (let k = 0; k < 8; k++) windowPane(a, e, 26 + k * 76, 22, 40, 50, 0.6);
  for (const c of [a, e]) {
    c.fillStyle = gang.css; c.fillRect(0, 96, W, 64);
    c.fillStyle = gang.ink; c.textAlign = 'center'; c.textBaseline = 'middle';
    fitFont(c, gang.hq.toUpperCase(), W - 60, 44, FONT_S); c.fillText(gang.hq.toUpperCase(), W / 2, 122);
    fitFont(c, gang.hqSub, W - 80, 15, FONT_B); c.fillText(gang.hqSub, W / 2, 149);
  }
  a.fillStyle = '#1b2026'; a.fillRect(0, 160, W, 96);
  for (const c of [a, e]) {
    c.fillStyle = '#ffe9b8'; c.fillRect(14, 168, 250, 80); c.fillRect(376, 168, 250, 80);
    c.fillStyle = 'rgba(30,15,5,0.55)';
    for (let k = 0; k < 9; k++) { const bh = 18 + Math.random() * 40; c.fillRect(22 + k * 27, 248 - bh, 20, bh); c.fillRect(384 + k * 27, 248 - bh, 20, bh); }
    c.fillStyle = '#fff3d6'; c.fillRect(282, 166, 76, 90);
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(319, 166, 2, 90);
  }
  a.textAlign = 'left'; a.textBaseline = 'alphabetic';
  return new THREE.MeshLambertMaterial({ map: texFrom(ca), emissiveMap: texFrom(ce), emissive: 0xffffff, emissiveIntensity: 1.5 });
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
  const w = 160, h = 400, c = mkCanvas(w, h), a = c.getContext('2d');
  a.fillStyle = gang ? gang.css : '#c9c4b6'; a.fillRect(0, 0, w, h);
  a.fillStyle = gang ? gang.ink : '#222'; a.fillRect(0, 0, w, 10); a.fillRect(0, h - 10, w, 10);
  a.save(); a.translate(w / 2, h / 2); a.rotate(-Math.PI / 2); a.textAlign = 'center'; a.textBaseline = 'middle';
  const t = gang ? gang.code : 'TO LET';
  fitFont(a, t, h - 60, 120, FONT_S); a.fillText(t, 0, -8);
  a.font = '20px ' + FONT_B; a.fillText(gang ? 'THIS BLOCK IS OURS · ' + gang.manor.toUpperCase() : 'MAY CONTAIN OPPS · NO DSS · NO DOGS', 0, 58);
  a.restore();
  return new THREE.MeshLambertMaterial({ map: texFrom(c), side: THREE.DoubleSide, emissive: gang ? gang.color : 0x000000, emissiveIntensity: gang ? 0.25 : 0 });
}

// ---------------------------------------------------------------- people
function makeHumanoid(s) {
  const g = new THREE.Group(), P = {}, body = new THREE.Group();
  g.add(body); P.body = body;
  const skin = s.skin, top = s.top, bot = s.bottom, shoe = s.shoes === undefined ? 0xf2f2f2 : s.shoes;
  const limb = (w, h, d, col, px, py) => { const p = new THREE.Group(); p.position.set(px, py, 0); p.add(B(w, h, d, col, 0, -h / 2, 0)); body.add(p); return p; };
  P.legL = limb(0.25, 0.92, 0.28, bot, -0.15, 0.92); P.legR = limb(0.25, 0.92, 0.28, bot, 0.15, 0.92);
  for (const L of [P.legL, P.legR]) {
    L.add(B(s.boots ? 0.3 : 0.27, s.boots ? 0.3 : 0.13, 0.4, shoe, 0, s.boots ? -0.78 : -0.86, 0.06));
    if (s.socks) L.add(B(0.26, 0.2, 0.29, s.socks, 0, -0.68, 0));
  }
  const tw = s.bulk ? 0.8 : 0.64, td = s.bulk ? 0.48 : 0.36;
  P.torso = B(tw, 0.7, td, top, 0, 1.27, 0); body.add(P.torso);
  if (s.belly) body.add(B(0.62, 0.42, 0.5, s.belly, 0, 1.12, 0.1));
  if (s.coat) body.add(B(tw + 0.05, 0.52, td + 0.05, s.coat, 0, 0.74, 0));
  if (s.collar) body.add(B(tw + 0.08, 0.17, td + 0.12, s.collar, 0, 1.6, 0));
  if (s.stripe) body.add(B(tw + 0.02, 0.09, td + 0.02, s.stripe, 0, 1.42, 0));
  if (s.vest) body.add(B(tw + 0.04, 0.52, td + 0.05, s.vest, 0, 1.3, 0));
  if (s.chain) body.add(B(0.3, 0.05, 0.03, 0xffd447, 0, 1.48, td / 2 + 0.03));
  if (s.bag) { body.add(B(0.26, 0.2, 0.1, 0x1c1c1c, 0.1, 1.28, td / 2 + 0.07)); const st = B(0.07, 0.84, 0.03, s.bag, 0, 1.3, td / 2 + 0.02); st.rotation.z = 0.7; body.add(st); }
  const ax = tw / 2 + 0.11;
  // a character facing +Z has their right hand at -X
  P.armL = limb(0.2, 0.68, 0.22, s.sleeve || top, ax, 1.58); P.armR = limb(0.2, 0.68, 0.22, s.sleeve || top, -ax, 1.58);
  for (const A of [P.armL, P.armR]) {
    A.add(B(0.18, 0.14, 0.2, skin, 0, -0.74, 0));
    if (s.band) A.add(B(0.23, 0.11, 0.25, s.band, 0, -0.2, 0));
    if (s.sleeveStripe) A.add(B(0.215, 0.6, 0.07, s.sleeveStripe, 0, -0.34, 0));
  }
  const head = new THREE.Group(); head.position.y = 1.64; body.add(head); P.head = head;
  head.add(B(0.38, 0.4, 0.38, s.bally ? 0x15161a : skin, 0, 0.2, 0));
  if (s.bally) head.add(B(0.3, 0.09, 0.03, skin, 0, 0.25, 0.185));
  head.add(B(0.07, 0.07, 0.03, 0x111111, -0.09, 0.25, 0.2)); head.add(B(0.07, 0.07, 0.03, 0x111111, 0.09, 0.25, 0.2));
  if (s.tache) head.add(B(0.2, 0.05, 0.04, s.tache, 0, 0.12, 0.2));
  if (s.glasses) head.add(B(0.42, 0.08, 0.03, 0x20242a, 0, 0.25, 0.215));
  const hc = s.hatColor === undefined ? 0x222222 : s.hatColor, hair = s.hair;
  if (hair !== undefined) { head.add(B(0.4, 0.1, 0.4, hair, 0, 0.43, 0)); head.add(B(0.4, 0.26, 0.08, hair, 0, 0.29, -0.18)); }
  switch (s.hat) {
    case 'hood': head.add(B(0.48, 0.1, 0.46, hc, 0, 0.46, -0.02)); head.add(B(0.48, 0.5, 0.09, hc, 0, 0.24, -0.22)); head.add(B(0.07, 0.48, 0.4, hc, -0.22, 0.24, 0)); head.add(B(0.07, 0.48, 0.4, hc, 0.22, 0.24, 0)); break;
    case 'cap': head.add(B(0.41, 0.14, 0.41, hc, 0, 0.46, 0)); head.add(B(0.36, 0.04, 0.2, hc, 0, 0.41, 0.28)); if (s.check) { head.add(B(0.42, 0.03, 0.42, s.check, 0, 0.44, 0)); head.add(B(0.42, 0.03, 0.42, s.check, 0, 0.5, 0)); } break;
    case 'capback': head.add(B(0.41, 0.14, 0.41, hc, 0, 0.46, 0)); head.add(B(0.36, 0.04, 0.2, hc, 0, 0.41, -0.28)); break;
    case 'flat': head.add(B(0.45, 0.09, 0.5, hc, 0, 0.44, 0.03)); head.add(B(0.4, 0.04, 0.12, hc, 0, 0.4, 0.3)); break;
    case 'bun': head.add(SP(0.11, hair, 0, 0.5, -0.14)); break;
    case 'topknot': head.add(SP(0.13, hair, 0, 0.6, -0.02)); break;
    case 'beanie': head.add(B(0.42, 0.2, 0.42, hc, 0, 0.42, 0)); break;
    default: break;
  }
  if (s.phones) { head.add(B(0.46, 0.05, 0.08, 0x222222, 0, 0.56, 0)); head.add(B(0.07, 0.17, 0.17, 0xff3b30, -0.225, 0.25, 0)); head.add(B(0.07, 0.17, 0.17, 0xff3b30, 0.225, 0.25, 0)); }
  if (s.hoops) { const h1 = TO(0.13, 0xffd447, -0.21, 0.08, 0); h1.rotation.y = Math.PI / 2; const h2 = TO(0.13, 0xffd447, 0.21, 0.08, 0); h2.rotation.y = Math.PI / 2; head.add(h1, h2); }
  if (s.tail) head.add(B(0.05, 0.3, 0.05, s.tail, 0, 0.05, -0.22));
  if (s.scooter) { // Nanna's mobility scooter: she sits, legs forward
    body.position.y = -0.3; P.legL.rotation.x = P.legR.rotation.x = -1.35; P.seated = true;
    const red = 0xc62828;
    g.add(B(0.62, 0.14, 1.3, red, 0, 0.3, 0.1), B(0.56, 0.5, 0.1, 0x222222, 0, 0.75, -0.4), B(0.56, 0.1, 0.5, 0x222222, 0, 0.52, -0.15),
      B(0.09, 0.75, 0.09, 0x777c82, 0, 0.7, 0.62), B(0.56, 0.06, 0.06, 0x222222, 0, 1.06, 0.6), B(0.38, 0.24, 0.26, 0xc9a36b, 0, 0.7, 0.84),
      wheelX(0.15, 0.1, -0.33, 0.15, 0.55), wheelX(0.15, 0.1, 0.33, 0.15, 0.55), wheelX(0.15, 0.1, -0.33, 0.15, -0.38), wheelX(0.15, 0.1, 0.33, 0.15, -0.38),
      B(0.03, 1.3, 0.03, 0xdddddd, 0.3, 1.2, -0.45), B(0.02, 0.2, 0.3, 0xff6a00, 0.3, 1.75, -0.6), SP(0.06, MB(0xfff3c0), 0, 0.5, 0.78));
  }
  if (s.scale) g.scale.setScalar(s.scale);
  g.userData.P = P;
  return g;
}

function animHumanoid(u, dt) {
  const P = u.mesh.userData.P; if (!P) return;
  const an = u.anim, sp = an.speed;
  an.phase += dt * (4 + sp * 1.5);
  const amt = clamp(sp / 5, 0, 1), sw = Math.sin(an.phase) * 0.75 * amt;
  if (!P.seated) { P.legL.rotation.x = sw; P.legR.rotation.x = -sw; P.body.position.y = Math.abs(Math.cos(an.phase)) * 0.05 * amt; }
  an.aimT = Math.max(0, an.aimT - dt);
  const aim = an.aimT > 0 || u.alwaysAim ? 1 : 0;
  an.aimK = lerp(an.aimK || 0, aim, Math.min(1, dt * 16));
  const pitch = u.aimPitch || 0;
  P.armR.rotation.x = lerp(-sw * 0.8, -Math.PI / 2 - pitch + (an.kick || 0), an.aimK);
  P.armL.rotation.x = an.cheer > 0 ? -2.7 + Math.sin(an.phase * 3) * 0.3 : sw * 0.8;
  an.kick = (an.kick || 0) * Math.max(0, 1 - dt * 12);
  an.cheer = Math.max(0, (an.cheer || 0) - dt);
  P.body.rotation.x = u.stunT > 0 ? 0.35 : 0;
  P.head.rotation.z = u.stunT > 0 ? Math.sin(G.time * 14) * 0.3 : 0;
}

const HERO_LOOKS = {
  mealdeal: { skin: 0xf2c9a7, top: 0x17181b, bottom: 0x5a5e66, shoes: 0xf3f3f3, hat: 'hood', hatColor: 0x17181b, hair: 0xd9621e, bag: 0xb9f227, stripe: 0xb9f227 },
  pullup: { skin: 0x8d5a3b, top: 0xff7a1a, bottom: 0x1b1c20, shoes: 0xffffff, hat: 'capback', hatColor: 0x1b1c20, bulk: true, chain: true, phones: true, stripe: 0xb9f227 },
  arry: { skin: 0xe8b796, top: 0xb27a3c, bottom: 0x2b2b33, shoes: 0x4a2f1c, hat: 'flat', hatColor: 0x6b5a48, bulk: true, coat: 0xb27a3c, collar: 0xf2e6c9, tache: 0x4a3a2a, chain: true },
  doris: { skin: 0x9a6a48, top: 0xb9a3e0, bottom: 0x3f7f72, shoes: 0xff9ebb, hair: 0xd9d9de, hat: 'bun', glasses: true, scooter: true, collar: 0xf0b429 },
  dazza: { skin: 0xf0a88a, top: 0xf4f4f4, bottom: 0x1d3f8f, shoes: 0xffffff, socks: 0xffffff, hat: 'cap', hatColor: 0xd9c39a, check: 0x8a5a3a, chain: true, sleeveStripe: 0xff4d9d, tail: 0x6b4a2b, stripe: 0xff4d9d },
  shazza: { skin: 0xe8914f, top: 0xff4d9d, bottom: 0x8a8d96, shoes: 0xc79b62, boots: true, hair: 0xf7e08a, hat: 'topknot', hoops: true, vest: 0xffffff },
};
function minionLook(gangId, big) {
  const g = GANGS[gangId], skin = pick([0xf2c9a7, 0xc68e6a, 0x8d5a3b, 0xe8b796, 0x6e4530]);
  if (gangId === 'mandem') return big ? { skin, top: 0x101114, bottom: 0x222328, hat: 'hood', hatColor: 0x101114, bulk: true, band: g.color, scale: 1.28, bally: true }
    : { skin, top: 0x1c1d21, bottom: 0x60646c, hat: 'hood', hatColor: 0x1c1d21, band: g.color, scale: 0.84 };
  if (gangId === 'firm') return big ? { skin, top: 0x14151a, bottom: 0x14151a, shoes: 0x111111, bulk: true, band: g.color, scale: 1.3, collar: 0x14151a }
    : { skin, top: 0xe9e4d6, bottom: 0x3a3a44, shoes: 0x3a2618, hat: 'flat', hatColor: 0x55504a, vest: 0x2f2f38, band: g.color, scale: 0.84 };
  return big ? { skin: 0xf0a08a, top: 0xf0a08a, bottom: 0xff4d9d, belly: 0xf0a08a, bulk: true, band: g.color, scale: 1.28, hair: 0x4a3a2a }
    : { skin, top: 0xf2f2f2, bottom: 0x8a8d96, hat: 'cap', hatColor: 0xff4d9d, band: g.color, scale: 0.84, socks: 0xffffff };
}

function heroWeaponProp(kind) {
  const g = new THREE.Group(); g.position.set(0, -0.78, 0.02);
  switch (kind) {
    case 'wing': g.add(B(0.24, 0.3, 0.26, 0xd32f2f, 0, 0, 0), B(0.25, 0.08, 0.27, 0xffffff, 0, 0.02, 0), B(0.08, 0.26, 0.08, 0xb5651d, 0.03, -0.22, 0), SP(0.07, 0xf3ead8, 0.03, -0.36, 0)); break;
    case 'cd': { const d = CY(0.17, 0.08, 0xdfe6ee, 0, -0.05, 0); d.rotation.x = Math.PI / 2; g.add(d, B(0.1, 0.1, 0.1, 0x333333, 0, -0.05, 0)); break; }
    case 'eel': g.add(B(0.1, 0.5, 0.14, 0x5a3a1f, 0, 0.1, 0), CY(0.06, 0.6, 0xb08d3c, 0, -0.42, 0)); { const f = CO(0.14, 0.24, 0xb08d3c, 0, -0.8, 0); g.add(f); } break;
    case 'slipper': g.add(B(0.14, 0.38, 0.09, 0xff9ebb, 0, -0.1, 0), SP(0.05, 0xffffff, 0, -0.24, 0.05)); break;
    case 'rocket': g.add(CY(0.1, 1.2, 0x7d848c, 0, -0.1, 0.08), CO(0.09, 0.22, 0xe53935, 0, -0.8, 0.08), B(0.05, 0.2, 0.1, 0x333333, 0, 0, -0.02)); break;
    case 'hoop': { const h = TO(0.24, 0xffd447, 0, -0.12, 0); g.add(h); break; }
    case 'egg': g.add(SP(0.08, 0xfdf6e3, 0, -0.02, 0.04)); break;
    case 'conebat': g.add(CO(0.16, 0.6, 0xff6a00, 0, -0.3, 0), B(0.34, 0.04, 0.34, 0xff6a00, 0, 0, 0)); g.children[0].rotation.x = Math.PI; break;
  }
  return g;
}

function makeDog() {
  const g = new THREE.Group(), tan = 0xb08a5a, P = { legs: [] };
  g.add(B(0.34, 0.32, 0.72, tan, 0, 0.46, 0), B(0.3, 0.28, 0.3, tan, 0, 0.58, 0.45), B(0.2, 0.14, 0.16, 0xe8d3b0, 0, 0.5, 0.64),
    B(0.08, 0.1, 0.06, tan, -0.11, 0.76, 0.42), B(0.08, 0.1, 0.06, tan, 0.11, 0.76, 0.42), B(0.36, 0.07, 0.1, 0xc62828, 0, 0.56, 0.28), B(0.06, 0.06, 0.24, tan, 0, 0.6, -0.45));
  for (const [x, z] of [[-0.12, 0.26], [0.12, 0.26], [-0.12, -0.26], [0.12, -0.26]]) {
    const p = new THREE.Group(); p.position.set(x, 0.32, z); p.add(B(0.1, 0.32, 0.1, tan, 0, -0.16, 0)); g.add(p); P.legs.push(p);
  }
  g.userData.P = P; return g;
}

// ---------------------------------------------------------------- defences
function makeTowerModel(id, color) {
  const g = new THREE.Group(), head = new THREE.Group(); g.add(head);
  g.add(CY(1.15, 0.06, color, 0, 0.03, 0));
  const P = { head };
  if (id === 'nan') {
    head.add(B(0.06, 1.3, 0.06, 0xc9a36b, -0.42, 0.6, -0.2), B(0.06, 1.3, 0.06, 0xc9a36b, 0.42, 0.6, -0.2));
    const fab = B(0.8, 1.1, 0.05, 0xf4f4f4, 0, 0.62, -0.15); fab.rotation.x = -0.45; head.add(fab);
    for (let i = 0; i < 3; i++) { const s = B(0.14, 1.1, 0.06, color, -0.28 + i * 0.28, 0.62, -0.15); s.rotation.x = -0.45; head.add(s); }
    head.add(B(0.5, 0.5, 0.34, 0x8fb8a8, 0, 0.78, 0), B(0.22, 0.2, 0.6, 0x5b4a6b, -0.14, 0.52, 0.3), B(0.22, 0.2, 0.6, 0x5b4a6b, 0.14, 0.52, 0.3),
      B(0.2, 0.1, 0.3, 0xff9ebb, -0.14, 0.4, 0.66), B(0.2, 0.1, 0.3, 0xff9ebb, 0.14, 0.4, 0.66),
      B(0.34, 0.34, 0.34, 0xe0b090, 0, 1.24, 0.02), B(0.36, 0.1, 0.36, 0xdcdce2, 0, 1.44, 0.02), SP(0.1, 0xdcdce2, 0, 1.5, -0.1), B(0.38, 0.07, 0.03, 0x222222, 0, 1.28, 0.2));
    const arm = new THREE.Group(); arm.position.set(0.34, 1.0, 0); arm.add(B(0.14, 0.5, 0.16, 0x8fb8a8, 0, -0.25, 0), B(0.12, 0.34, 0.08, 0xff9ebb, 0, -0.6, 0.04)); head.add(arm); P.arm = arm;
    g.add(B(0.4, 0.7, 0.3, 0x9a2a2a, 0.85, 0.5, -0.2), B(0.42, 0.05, 0.32, 0x1d5a3a, 0.85, 0.6, -0.2), B(0.42, 0.05, 0.32, 0x1d5a3a, 0.85, 0.4, -0.2));
  } else if (id === 'fryer') {
    head.add(B(1.2, 1.0, 0.9, 0xb9bec4, 0, 0.55, 0), B(1.0, 0.06, 0.7, 0xd9a11e, 0, 1.06, 0), B(0.5, 0.3, 0.05, 0x444950, -0.2, 1.2, 0.2),
      CY(0.07, 0.9, 0x7d848c, 0.25, 1.3, 0.25), B(1.2, 0.26, 0.05, color, 0, 0.8, 0.46));
    const noz = CY(0.09, 0.7, 0x55595f, 0.25, 1.7, 0.55); noz.rotation.x = Math.PI / 2; head.add(noz);
    g.add(CY(0.24, 0.8, 0xe2671a, -0.95, 0.4, -0.3), CY(0.1, 0.12, 0x333333, -0.95, 0.86, -0.3));
  } else if (id === 'sound') {
    const spk = new THREE.Group(); head.add(spk); P.pulse = spk;
    for (let i = 0; i < 3; i++) {
      const w = 1.3 - i * 0.2;
      spk.add(B(w, 0.72, 0.8, 0x15161a, 0, 0.4 + i * 0.74, 0));
      const c1 = CY(0.26 - i * 0.03, 0.06, 0x3a3d44, -w / 4, 0.4 + i * 0.74, 0.41); c1.rotation.x = Math.PI / 2;
      const c2 = CY(0.26 - i * 0.03, 0.06, 0x3a3d44, w / 4, 0.4 + i * 0.74, 0.41); c2.rotation.x = Math.PI / 2; spk.add(c1, c2);
    }
    spk.add(B(0.9, 0.08, 0.05, MB(color), 0, 2.3, 0.4));
  } else if (id === 'bin') {
    head.add(B(0.78, 1.05, 0.86, 0x2f5d3a, 0, 0.62, 0), wheelX(0.13, 0.08, -0.36, 0.13, -0.36), wheelX(0.13, 0.08, 0.36, 0.13, -0.36), B(0.8, 0.1, 0.05, color, 0, 0.9, 0.44));
    const lid = B(0.8, 0.07, 0.9, 0x274e31, 0, 1.45, -0.5); lid.rotation.x = 1.1; head.add(lid);
    const tubes = new THREE.Group(); tubes.position.set(0, 1.15, 0); tubes.rotation.x = 0.5; head.add(tubes); P.tubes = tubes;
    for (const [x, z] of [[-0.2, 0.15], [0.2, 0.15], [0, -0.12], [-0.22, -0.2], [0.22, -0.2]]) { tubes.add(CY(0.07, 0.8, 0xe53935, x, 0.3, z), CO(0.08, 0.2, 0xffd447, x, 0.8, z)); }
  }
  g.userData.P = P; return g;
}

// ---------------------------------------------------------------- street furniture + vehicles
function carModel(color, kind = 'car') {
  const g = new THREE.Group();
  if (kind === 'van') {
    g.add(B(2.0, 1.7, 5.0, color, 0, 1.2, 0), B(1.8, 0.7, 0.1, 0x1b2733, 0, 1.6, 2.5), B(2.02, 0.3, 5.02, 0x2a2d33, 0, 0.42, 0));
    const lab = PL(3.2, 0.9, labelMat(['DAVE’S REMOVALS', 'WE NICK IT, YOU KEEP IT'], '#ffffff', '#1d3f8f', 256, 80, FONT_D), 1.01, 1.3, -0.4); lab.rotation.y = Math.PI / 2; g.add(lab);
    const lab2 = PL(3.2, 0.9, lab.material, -1.01, 1.3, -0.4); lab2.rotation.y = -Math.PI / 2; g.add(lab2);
  } else if (kind === 'cab') {
    g.add(B(1.9, 0.8, 4.5, 0x101114, 0, 0.72, 0), B(1.8, 0.75, 2.8, 0x101114, 0, 1.45, -0.3), B(1.82, 0.4, 2.3, 0x1b2733, 0, 1.5, -0.3), B(0.5, 0.14, 0.2, MB(0xffb300), 0, 1.9, 0.6));
  } else {
    g.add(B(1.9, 0.72, 4.3, color, 0, 0.68, 0), B(1.7, 0.56, 2.2, 0x1b2733, 0, 1.3, -0.2), B(1.72, 0.08, 2.24, color, 0, 1.6, -0.2));
  }
  const L = kind === 'van' ? 1.6 : 1.4, wy = 0.34;
  g.add(wheelX(0.34, 0.26, -0.95, wy, L), wheelX(0.34, 0.26, 0.95, wy, L), wheelX(0.34, 0.26, -0.95, wy, -L), wheelX(0.34, 0.26, 0.95, wy, -L));
  const zf = kind === 'van' ? 2.51 : 2.16;
  g.add(B(0.4, 0.16, 0.05, MB(0xfff3c0), -0.6, 0.78, zf), B(0.4, 0.16, 0.05, MB(0xfff3c0), 0.6, 0.78, zf), B(0.4, 0.14, 0.05, MB(0xb3121a), -0.6, 0.8, -zf), B(0.4, 0.14, 0.05, MB(0xb3121a), 0.6, 0.8, -zf),
    B(0.6, 0.14, 0.03, 0xf2c200, 0, 0.5, -zf - 0.01));
  return g;
}
function busModel() {
  const g = new THREE.Group(), red = 0xd3121a;
  g.add(B(2.55, 4.1, 10.6, red, 0, 2.35, 0), B(2.57, 0.9, 9.6, 0x15202b, 0, 1.75, 0.2), B(2.57, 0.9, 10.2, 0x15202b, 0, 3.55, 0), B(2.3, 1.2, 0.1, 0x15202b, 0, 1.9, 5.3),
    B(2.58, 0.5, 10.62, 0x9d0d13, 0, 0.5, 0));
  g.add(PL(2.1, 0.6, labelMat(['N69  NOWHERE VIA EVERYWHERE'], '#111111', '#ffb300', 256, 64, FONT_D, true), 0, 2.85, 5.32));
  for (const z of [3.6, -3.4]) g.add(wheelX(0.5, 0.3, -1.2, 0.5, z), wheelX(0.5, 0.3, 1.2, 0.5, z));
  g.add(B(0.5, 0.22, 0.05, MB(0xfff3c0), -0.85, 0.9, 5.31), B(0.5, 0.22, 0.05, MB(0xfff3c0), 0.85, 0.9, 5.31));
  const side = labelMat(['THIS BUS IS ON DIVERSION. FOREVER.'], '#ffffff', '#d3121a', 512, 48, FONT_D);
  const s1 = PL(7, 0.6, side, 1.29, 2.65, 0); s1.rotation.y = Math.PI / 2; const s2 = PL(7, 0.6, side, -1.29, 2.65, 0); s2.rotation.y = -Math.PI / 2; g.add(s1, s2);
  return g;
}
function motorModel() { // the Firm's three-wheeler
  const g = new THREE.Group(), y = 0xf2c200;
  g.add(B(1.5, 1.0, 2.9, y, 0, 0.85, -0.1), B(1.4, 0.7, 1.5, y, 0, 1.6, -0.7), B(1.3, 0.5, 0.06, 0x1b2733, 0, 1.55, 0.08), wheelX(0.3, 0.2, 0, 0.3, 1.1), wheelX(0.3, 0.2, -0.75, 0.3, -1.1), wheelX(0.3, 0.2, 0.75, 0.3, -1.1),
    B(0.3, 0.14, 0.05, MB(0xfff3c0), -0.45, 0.9, 1.36), B(0.3, 0.14, 0.05, MB(0xfff3c0), 0.45, 0.9, 1.36));
  const m = labelMat(['DODGY & SONS', 'LONDON · PARIS · BASILDON'], '#f2c200', '#111111', 256, 96, FONT_D);
  const a = PL(2.4, 0.8, m, 0.76, 0.95, -0.2); a.rotation.y = Math.PI / 2; const b = PL(2.4, 0.8, m, -0.76, 0.95, -0.2); b.rotation.y = -Math.PI / 2; g.add(a, b);
  return g;
}
function bikeModel() {
  const g = new THREE.Group(), c = 0xc8f000;
  const w1 = TO(0.33, 0x15161a, 0, 0.33, 0.55), w2 = TO(0.33, 0x15161a, 0, 0.33, -0.55); w1.rotation.y = w2.rotation.y = Math.PI / 2;
  g.add(w1, w2, B(0.08, 0.1, 1.1, c, 0, 0.6, 0), B(0.08, 0.5, 0.08, c, 0, 0.8, -0.3), B(0.5, 0.06, 0.06, 0x222222, 0, 1.05, 0.5), B(0.07, 0.5, 0.07, c, 0, 0.8, 0.5), B(0.3, 0.2, 0.3, 0x3a3d44, 0, 0.95, 0.7));
  return g;
}
function pramModel() {
  const g = new THREE.Group();
  g.add(B(0.6, 0.4, 0.9, 0xff4d9d, 0, 0.7, 0.5), B(0.62, 0.3, 0.4, 0x222222, 0, 0.98, 0.3), B(0.5, 0.05, 0.05, 0x777c82, 0, 1.05, -0.05),
    wheelX(0.16, 0.06, -0.32, 0.16, 0.2), wheelX(0.16, 0.06, 0.32, 0.16, 0.2), wheelX(0.16, 0.06, -0.32, 0.16, 0.85), wheelX(0.16, 0.06, 0.32, 0.16, 0.85),
    CY(0.06, 0.16, 0xd8dde3, -0.12, 0.98, 0.6), CY(0.06, 0.16, 0xd8dde3, 0.1, 0.98, 0.7), CY(0.06, 0.16, 0xd8dde3, 0.0, 0.98, 0.5));
  return g;
}
let _poolMat = null;
function poolMat() { // soft sodium-orange puddle of light under each lamp
  if (_poolMat) return _poolMat;
  const c = mkCanvas(128, 128), a = c.getContext('2d'), g = a.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,170,70,0.5)'); g.addColorStop(0.5, 'rgba(255,150,60,0.2)'); g.addColorStop(1, 'rgba(255,140,50,0)');
  a.fillStyle = g; a.fillRect(0, 0, 128, 128);
  _poolMat = new THREE.MeshBasicMaterial({ map: texFrom(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  return _poolMat;
}
function lampModel(side = 1) {
  const g = new THREE.Group();
  g.add(CY(0.08, 6.6, 0x2c3036, 0, 3.3, 0), B(1.4, 0.08, 0.1, 0x2c3036, -0.65 * side, 6.6, 0), B(0.5, 0.1, 0.24, MB(0xffc56b), -1.2 * side, 6.52, 0));
  const pool = new THREE.Mesh(GEO.plane, poolMat());
  pool.rotation.x = -Math.PI / 2; pool.scale.setScalar(13); pool.position.set(-1.2 * side, 0.065, 0); g.add(pool);
  return g;
}
function treeModel() {
  const g = new THREE.Group();
  g.add(CY(0.2, 3.2, 0x4a3a2c, 0, 1.6, 0), SP(1.5, 0x5d6b2f, 0, 4.1, 0), SP(1.1, 0x76802f, 0.9, 3.6, 0.3), SP(1.0, 0x4c5a2a, -0.8, 3.7, -0.4), SP(0.9, 0x8a7a2a, 0.1, 5.0, 0.2),
    B(1.1, 0.06, 1.1, 0x2a2623, 0, 0.03, 0));
  return g;
}
function phoneBox() {
  return grp(B(0.95, 2.4, 0.95, 0xc8102e, 0, 1.2, 0), B(0.97, 1.5, 0.7, 0x1a232e, 0, 1.25, 0), B(0.7, 1.5, 0.97, 0x1a232e, 0, 1.25, 0), B(1.0, 0.22, 1.0, 0xf4f2ea, 0, 2.2, 0), B(0.9, 0.2, 0.9, 0xc8102e, 0, 2.5, 0));
}
function wheelieBin(c = 0x2f5d3a) { return grp(B(0.6, 0.95, 0.7, c, 0, 0.55, 0), B(0.64, 0.08, 0.76, c, 0, 1.06, 0), wheelX(0.1, 0.06, -0.28, 0.1, -0.3), wheelX(0.1, 0.06, 0.28, 0.1, -0.3)); }
function skipModel() {
  const g = grp(B(2.0, 1.1, 3.4, 0xe0b416, 0, 0.6, 0), B(2.2, 0.12, 3.6, 0xc99b0e, 0, 1.18, 0), B(1.7, 0.2, 3.0, 0x6b655d, 0, 1.2, 0), B(0.8, 0.5, 0.6, 0x8a7a66, 0.2, 1.4, 0.6), B(0.5, 0.3, 1.0, 0xd9d2c2, -0.4, 1.4, -0.6));
  return g;
}
function benchModel() { return grp(B(1.8, 0.08, 0.5, 0x6b4a2b, 0, 0.5, 0), B(1.8, 0.4, 0.07, 0x6b4a2b, 0, 0.85, -0.22), B(0.08, 0.5, 0.5, 0x2c3036, -0.8, 0.25, 0), B(0.08, 0.5, 0.5, 0x2c3036, 0.8, 0.25, 0)); }
function coneModel() { return grp(B(0.4, 0.04, 0.4, 0xff6a00, 0, 0.02, 0), CO(0.16, 0.6, 0xff6a00, 0, 0.34, 0), CY(0.1, 0.1, 0xffffff, 0, 0.32, 0)); }
function shelterModel() {
  return grp(B(3.6, 0.12, 1.5, 0xc8102e, 0, 2.5, 0), B(0.1, 2.5, 0.1, 0x2c3036, -1.7, 1.25, -0.65), B(0.1, 2.5, 0.1, 0x2c3036, 1.7, 1.25, -0.65),
    B(3.4, 1.7, 0.05, M(0x9fc4d6, { transparent: true, opacity: 0.35 }), 0, 1.4, -0.68), B(2.6, 0.08, 0.4, 0xc8102e, 0, 0.55, -0.4),
    B(0.08, 3.0, 0.08, 0x2c3036, 2.4, 1.5, 0), CY(0.32, 0.06, 0xc8102e, 2.4, 3.0, 0));
}
function mattressModel() { const m = B(1.4, 2.0, 0.26, 0xd9d2c2, 0, 0.98, 0); m.rotation.x = -0.22; return grp(m, B(0.5, 0.4, 0.02, 0xa8946e, 0.2, 1.2, 0.17)); }
function stallModel(c1, c2) {
  const g = grp(B(3.0, 0.9, 1.4, 0x6b4a2b, 0, 0.45, 0), B(0.08, 2.4, 0.08, 0x2c3036, -1.45, 1.2, -0.65), B(0.08, 2.4, 0.08, 0x2c3036, 1.45, 1.2, -0.65), B(0.08, 2.4, 0.08, 0x2c3036, -1.45, 1.2, 0.65), B(0.08, 2.4, 0.08, 0x2c3036, 1.45, 1.2, 0.65));
  for (let i = 0; i < 6; i++) g.add(B(0.52, 0.1, 1.7, i % 2 ? c1 : c2, -1.3 + i * 0.52, 2.45, 0));
  const fruit = [0xf28c28, 0xd32f2f, 0x7cb342, 0xfdd835, 0x8e24aa];
  for (let i = 0; i < 5; i++) g.add(B(0.5, 0.18, 1.0, fruit[i], -1.2 + i * 0.6, 1.0, 0));
  g.add(PL(1.6, 0.4, labelMat(['PAAAND A BOWL'], '#fdd835', '#111111', 256, 64, FONT_D), 0, 2.15, 0.72));
  return g;
}
function pigeonStatue() {
  const br = 0x6f8f7f;
  return grp(B(1.8, 1.5, 1.8, 0x8f8a80, 0, 0.75, 0), B(2.1, 0.2, 2.1, 0x7a756c, 0, 0.1, 0), SP(0.6, br, 0, 2.1, 0), SP(0.34, br, 0, 2.7, 0.4), CO(0.1, 0.3, 0xc9a227, 0, 2.7, 0.75),
    B(0.2, 0.5, 0.9, br, 0, 2.2, -0.7), B(0.08, 0.4, 0.08, br, -0.2, 1.65, 0), B(0.08, 0.4, 0.08, br, 0.2, 1.65, 0),
    PL(1.3, 0.5, labelMat(['THE UNKNOWN PIGEON', 'ATE A WHOLE KEBAB · 2009'], '#2a2623', '#d9c9a0', 256, 96, FONT_D), 0, 0.85, 0.91));
}
function barrierModel() {
  const g = grp(B(0.1, 1.1, 0.5, 0x2c3036, -1.4, 0.55, 0), B(0.1, 1.1, 0.5, 0x2c3036, 1.4, 0.55, 0));
  g.add(PL(3.0, 0.7, labelMat(['ROAD CLOSED', 'SINCE 2011'], '#c8102e', '#ffffff', 256, 64, FONT_D), 0, 0.85, 0.06));
  const b = PL(3.0, 0.7, g.children[2].material, 0, 0.85, -0.06); b.rotation.y = Math.PI; g.add(b);
  return g;
}
function speakerModel(color) {
  const g = new THREE.Group();
  g.add(B(1.6, 2.2, 1.2, 0x15161a, 0, 1.1, 0), B(1.4, 0.08, 0.05, MB(color), 0, 2.0, 0.61));
  const c1 = CY(0.5, 0.08, 0x3a3d44, 0, 0.7, 0.61), c2 = CY(0.3, 0.08, 0x3a3d44, 0, 1.55, 0.61); c1.rotation.x = c2.rotation.x = Math.PI / 2; g.add(c1, c2);
  return g;
}
function urnModel() { return grp(CY(0.32, 0.7, 0xc9ced4, 0, 0.6, 0), CY(0.34, 0.06, 0x8a8f96, 0, 0.97, 0), B(0.5, 0.25, 0.5, 0x6b4a2b, 0, 0.13, 0), B(0.08, 0.08, 0.16, 0x222222, 0, 0.4, 0.36), CY(0.1, 0.12, 0xf4f4f4, 0.5, 0.06, 0.2)); }
