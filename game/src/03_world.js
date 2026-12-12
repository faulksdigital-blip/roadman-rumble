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

function buildWorld(scene) {
  const stat = new THREE.Group();   // everything merged into a few meshes at the end
  const put = (model, x, z, rot = 0, col) => { model.position.x += x; model.position.z += z; model.rotation.y += rot; stat.add(model); if (col) addCol(x + (col[3] || 0), z + (col[4] || 0), col[0], col[1], col[2]); return model; };
  const building = (cx, cz, w, d, h, style, o = {}) => {
    const v = o.variant | 0, mx = facadeMat(o.styleX || style, d, h, v), mz = facadeMat(o.styleZ || style, w, h, v), roof = M(0x2a2c30);
    const mesh = new THREE.Mesh(GEO.box, [o.px || mx, o.nx || mx, roof, roof, o.pz || mz, o.nz || mz]);
    mesh.scale.set(w, h, d); mesh.position.set(cx, h / 2, cz); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
    const col = o.noCol ? null : addCol(cx, cz, w, d, h);
    return { mesh, col };
  };

  // ---- sky, haze, far skyline
  const sky = mkCanvas(4, 256), sc = sky.getContext('2d'), gr = sc.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#141a33'); gr.addColorStop(0.3, '#2f3358'); gr.addColorStop(0.44, '#7a5670'); gr.addColorStop(0.5, '#f29a6b'); gr.addColorStop(0.53, '#c98a76'); gr.addColorStop(1, '#6a5560');
  sc.fillStyle = gr; sc.fillRect(0, 0, 4, 256);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(520, 24, 16), new THREE.MeshBasicMaterial({ map: texFrom(sky), side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.renderOrder = -10; scene.add(dome); W.dome = dome;
  const sl = mkCanvas(2048, 160), sx = sl.getContext('2d');
  sx.fillStyle = '#3d3247';
  for (let x = 0; x < 2048;) { const w = 14 + Math.random() * 46, h = 14 + Math.random() * 50 + (Math.random() < 0.08 ? 50 : 0); sx.fillRect(x, 160 - h, w, h); x += w + Math.random() * 6; }
  for (const [x, w, h] of [[300, 40, 150], [1320, 26, 128]]) { sx.beginPath(); sx.moveTo(x, 160); sx.lineTo(x + w / 2, 160 - h); sx.lineTo(x + w, 160); sx.fill(); }  // pointy glass ones
  for (const x of [780, 1730]) { sx.beginPath(); sx.ellipse(x, 160, 22, 105, 0, Math.PI, TAU); sx.fill(); }                                                              // pickle-shaped ones
  sx.fillRect(1010, 30, 9, 130); sx.fillRect(1002, 50, 25, 26);                                                                                                           // telecom tower
  sx.fillStyle = '#ffd27a'; for (let i = 0; i < 900; i++) { sx.globalAlpha = 0.25 + Math.random() * 0.6; sx.fillRect(Math.random() * 2048, 70 + Math.random() * 88, 2, 2); }
  sx.globalAlpha = 1;
  const slTex = texFrom(sl); slTex.wrapS = THREE.RepeatWrapping; slTex.repeat.set(2, 1);
  const ringM = new THREE.Mesh(new THREE.CylinderGeometry(470, 470, 74, 48, 1, true), new THREE.MeshBasicMaterial({ map: slTex, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  ringM.position.y = 30; ringM.renderOrder = -9; scene.add(ringM);
  const sunM = new THREE.Mesh(GEO.disc, new THREE.MeshBasicMaterial({ color: 0xffd9a0, fog: false, transparent: true, opacity: 0.95, depthWrite: false }));
  sunM.scale.setScalar(26); sunM.position.set(-430, 34, 150); sunM.lookAt(0, 0, 0); sunM.renderOrder = -8; scene.add(sunM);
  scene.fog = new THREE.Fog(0xa87f78, 70, 330);

  scene.add(new THREE.HemisphereLight(0x93a4d8, 0x5a4638, 2.0));
  const sun = new THREE.DirectionalLight(0xffb27a, 3.1);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sh = sun.shadow.camera; sh.left = -46; sh.right = 46; sh.top = 46; sh.bottom = -46; sh.near = 10; sh.far = 220;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target); W.sun = sun;

  // ---- ground + roads
  const pave = mkCanvas(128, 128), pc = pave.getContext('2d');
  pc.fillStyle = '#5b5c60'; pc.fillRect(0, 0, 128, 128);
  speckle(pc, 0, 0, 128, 128, 900, ['#000', '#fff', '#4a3f38'], 0.12, 3);
  pc.strokeStyle = 'rgba(0,0,0,0.3)'; pc.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { pc.beginPath(); pc.moveTo(0, i * 32); pc.lineTo(128, i * 32); pc.stroke(); for (let j = 0; j < 4; j++) { const x = j * 32 + (i % 2) * 16; pc.beginPath(); pc.moveTo(x, i * 32); pc.lineTo(x, i * 32 + 32); pc.stroke(); } }
  for (let i = 0; i < 14; i++) { pc.fillStyle = 'rgba(20,20,20,' + (0.2 + Math.random() * 0.3) + ')'; pc.beginPath(); pc.arc(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 2, 0, TAU); pc.fill(); } // chewing gum
  const ground = new THREE.Mesh(GEO.plane, new THREE.MeshLambertMaterial({ map: texFrom(pave, { repeat: [100, 125] }) }));
  ground.scale.set(400, 500, 1); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  const road = mkCanvas(192, 640), rc = road.getContext('2d');
  rc.fillStyle = '#2b2d31'; rc.fillRect(0, 0, 192, 640);
  speckle(rc, 0, 0, 192, 640, 5000, ['#000', '#777', '#444'], 0.22, 2);
  for (let i = 0; i < 7; i++) { rc.fillStyle = 'rgba(0,0,0,' + (0.15 + Math.random() * 0.2) + ')'; rc.fillRect(Math.random() * 150, Math.random() * 600, 20 + Math.random() * 50, 20 + Math.random() * 60); } // council repairs
  for (let i = 0; i < 4; i++) { rc.fillStyle = 'rgba(0,0,0,0.5)'; rc.beginPath(); rc.ellipse(20 + Math.random() * 150, Math.random() * 640, 5 + Math.random() * 7, 4 + Math.random() * 5, Math.random(), 0, TAU); rc.fill(); } // potholes
  rc.fillStyle = '#d9b21c'; rc.fillRect(4, 0, 2, 640); rc.fillRect(8, 0, 2, 640); rc.fillRect(182, 0, 2, 640); rc.fillRect(186, 0, 2, 640);
  rc.fillStyle = '#d8d8d2'; for (let y = 0; y < 640; y += 80) rc.fillRect(95, y, 2, 44);
  const roadMat = new THREE.MeshLambertMaterial({ map: texFrom(road, { repeat: [1, 250 / 40] }) });
  const r1 = new THREE.Mesh(GEO.plane, roadMat); r1.scale.set(12, 250, 1); r1.rotation.x = -Math.PI / 2; r1.position.y = 0.02; r1.receiveShadow = true; scene.add(r1);
  const roadMat2 = new THREE.MeshLambertMaterial({ map: texFrom(road, { repeat: [1, 160 / 40] }) });
  const r2 = new THREE.Mesh(GEO.plane, roadMat2); r2.scale.set(12, 160, 1); r2.rotation.x = -Math.PI / 2; r2.rotation.z = Math.PI / 2; r2.position.y = 0.025; r2.receiveShadow = true; scene.add(r2);
  const flat = (w, d, mat, x, z, y = 0.04, rot = 0) => { const m = new THREE.Mesh(GEO.plane, mat); m.scale.set(w, d, 1); m.rotation.x = -Math.PI / 2; m.rotation.z = rot; m.position.set(x, y, z); m.receiveShadow = true; stat.add(m); return m; };
  // kerbs
  for (const s of [1, -1]) for (const [z0, z1] of [[6, 125], [-125, -6]]) stat.add(B(0.3, 0.12, z1 - z0, 0x8a8c90, s * 6.15, 0.06, (z0 + z1) / 2));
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
    flat(5, 1.6, paint('LOOK BOTH WAYS'), 0, s * 8.2, 0.055);
    flat(4.4, 1.5, paint(s > 0 ? 'SLOW' : 'SLOWER'), 3, s * 22);
    flat(4.6, 1.5, paint(s > 0 ? 'SLOWER' : 'SLOW'), 3, s * 19.6);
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
      building(e * 22, Z(28.5), 24, 23, 15, 'slab', { variant: v });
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
      blockSign(ZONE_NAMES[zi], e * 19.9, 4.2, Z(56), rotIn);
      const np = PL(3.6, 1.2, plate, e * 9.92, 3.1, Z(20)); np.rotation.y = rotIn; stat.add(np);
      const nb = PL(2.2, 0.95, noBall, e * 19.9, 2.2, Z(48.5)); nb.rotation.y = rotIn; stat.add(nb);
      // washing lines over the back alleys
      for (const z of [24, 31, 76, 84]) {
        stat.add(B(12, 0.03, 0.03, 0xdddddd, e * 40, 6.2, Z(z)));
        for (let k = 0; k < 6; k++) stat.add(B(0.7 + Math.random() * 0.5, 0.6 + Math.random() * 0.5, 0.03, pick([0xe9e2d0, 0xc9463c, 0x3b6ea5, 0xe0b32e, 0xf4f4f4, 0x222222, 0xff4d9d]), e * (35.5 + k * 1.8), 5.85, Z(z)));
      }
      // kerb-side cover (kept clear of the middle of the road so the youts and the bus get through)
      put(lampModel(e), e * 9.4, Z(22), 0, [0.4, 0.4, 6.6]); put(lampModel(e), e * 9.4, Z(69), 0, [0.4, 0.4, 6.6]); put(lampModel(e), e * 12, Z(95), 0, [0.4, 0.4, 6.6]);
      put(lampModel(-e), e * 35, Z(52), 0, [0.4, 0.4, 6.6]); put(lampModel(-e), e * 35, Z(88), 0, [0.4, 0.4, 6.6]);
      put(treeModel(), e * 14, Z(48), 0, [0.6, 0.6, 3.2]); put(treeModel(), e * 15, Z(64.5), 0, [0.6, 0.6, 3.2]); put(treeModel(), e * 24, Z(100), 0, [0.6, 0.6, 3.2]);
      put(wheelieBin(pick([0x2f5d3a, 0x1f4d7a, 0x5a3a2a])), e * 35.2, Z(30), 0, [0.7, 0.8, 1.1]); put(wheelieBin(0x2f5d3a), e * 35.2, Z(31.2), 0.2, [0.7, 0.8, 1.1]);
      put(wheelieBin(0x1f4d7a), e * 44.8, Z(72), 0, [0.7, 0.8, 1.1]);
      put(mattressModel(), e * 45.5, Z(58), e > 0 ? -Math.PI / 2 : Math.PI / 2, [0.6, 1.5, 2.0]);
      put(coneModel(), e * 7.2, Z(46), 0); put(coneModel(), e * 6.8, Z(12.5), 0);
    }
    // asymmetric dressing per half
    put(carModel(0xb3261e), 4.9, Z(30), s > 0 ? 0 : Math.PI, [1.95, 4.4, 1.5]);
    put(carModel(0, 'cab'), -4.9, Z(23), s > 0 ? Math.PI : 0, [1.95, 4.6, 1.85]);
    put(carModel(0xf2f2f2, 'van'), 4.9, Z(79), 0, [2.05, 5.1, 2.1]);
    put(carModel(0x2a5f9e), -4.9, Z(85), Math.PI, [1.95, 4.4, 1.5]);
    put(carModel(0x9aa0a6), -4.9, Z(36), 0, [1.95, 4.4, 1.5]);
    put(skipModel(), -9.2, Z(61), 0, [2.2, 3.6, 1.25]);
    put(benchModel(), 9, Z(51), -Math.PI / 2, [0.6, 1.9, 0.55]);
    put(phoneBox(), 8.8, Z(62), 0, [1.0, 1.0, 2.6]);
    put(shelterModel(), 8.6, Z(34), -Math.PI / 2, [0.3, 3.6, 2.5, 0.7, 0]);
    put(skipModel(), 40, Z(76), Math.PI / 2, [3.6, 2.2, 1.25]);
    put(carModel(0x3a3d44), -40, Z(44), Math.PI / 2, [4.4, 1.95, 1.5]);
    put(wheelieBin(0x5a3a2a), -8, Z(105), 0, [0.7, 0.8, 1.1]); put(wheelieBin(0x2f5d3a), 8, Z(105), 0, [0.7, 0.8, 1.1]);
    put(benchModel(), -17, Z(104), 0, [1.9, 0.6, 0.55]); put(benchModel(), 17, Z(104), 0, [1.9, 0.6, 0.55]);
    // the shop at the end of the road
    const hq = building(0, Z(115.5), 28, 13, 10.5, 'blank', { variant: 2 });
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
  put(carModel(0xe0b416), 26, -8.6, Math.PI / 2, [4.4, 1.95, 1.5]); put(carModel(0x5a2a6b), -30, 8.6, -Math.PI / 2, [4.4, 1.95, 1.5]);
  for (const e of [1, -1]) {
    put(barrierModel(), e * 53, -3, Math.PI / 2); put(barrierModel(), e * 53, 3, Math.PI / 2);
    put(lampModel(e), e * 18, 7.6, 0, [0.4, 0.4, 6.6]); put(lampModel(-e), e * 18, -7.6, 0, [0.4, 0.4, 6.6]);
    addCol(e * 58, 0, 2, 16, 60, { ghost: true }); // invisible end of the cross street
    // more skyline past the barriers
    building(e * 96, 20, 20, 26, 44, 'tower', { variant: e > 0 ? 1 : 2, noCol: true }); building(e * 92, -22, 18, 22, 30, 'slab', { variant: 1, noCol: true });
  }
  building(-30, -146, 30, 16, 52, 'tower', { variant: 1, noCol: true }); building(28, -150, 26, 18, 40, 'tower', { variant: 2, noCol: true });
  building(30, 146, 30, 16, 50, 'tower', { variant: 0, noCol: true }); building(-28, 150, 26, 18, 36, 'tower', { variant: 2, noCol: true });

  scene.add(mergeStatic(stat));

  // ---- capture rings
  for (const z of W.zones) {
    const ring = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.scale.setScalar(z.r); ring.position.set(z.x, 0.08, z.z); scene.add(ring); W.rings.push(ring);
    const fill = new THREE.Mesh(GEO.disc, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.13, depthWrite: false }));
    fill.rotation.x = -Math.PI / 2; fill.position.set(z.x, 0.07, z.z); fill.scale.setScalar(0.01); scene.add(fill); W.fills.push(fill);
  }

  // ---- drizzle, because London
  const N = 500, rp = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) { const x = rnd(-30, 30), y = rnd(0, 26), z = rnd(-30, 30); rp.set([x, y, z, x + 0.12, y - 0.9, z], i * 6); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  W.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xcfd8e6, transparent: true, opacity: 0.22, depthWrite: false }));
  W.rain.frustumCulled = false; scene.add(W.rain);
}

function updateRain(dt, cx, cz) {
  const a = W.rain.geometry.attributes.position, p = a.array;
  for (let i = 0; i < p.length; i += 6) {
    let y = p[i + 1] - dt * 24;
    if (y < 0) { y += 26; const x = rnd(-30, 30), z = rnd(-30, 30); p[i] = x; p[i + 2] = z; p[i + 3] = x + 0.12; p[i + 5] = z; }
    p[i + 1] = y; p[i + 4] = y - 0.9;
  }
  a.needsUpdate = true; W.rain.position.set(cx, 0, cz);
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
