// 场景：地形、天空、光照、植被与建筑（全部程序化生成）。
import * as THREE from 'three';
import { groundY, pathInfo, fbm, hash, ARENA, BRIDGE, PATH } from '../sim/terrain.js';
import { SHRINES } from '../sim/data.js';
import { mat } from './rig.js';

const Q = { low: { seg: 0.9, trees: 500, grass: 0, shadow: 1024 }, medium: { seg: 1.4, trees: 1100, grass: 6000, shadow: 2048 }, high: { seg: 2, trees: 1800, grass: 16000, shadow: 2048 }, ultra: { seg: 2.6, trees: 2600, grass: 30000, shadow: 4096 } };
export const BOUNDS = { x0: -90, x1: 90, z0: -340, z1: 45 };

function skyDome() {
  const g = new THREE.SphereGeometry(900, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x2b3a5a) }, mid: { value: new THREE.Color(0xd08a54) }, bot: { value: new THREE.Color(0x3a2a2a) }, sun: { value: new THREE.Vector3(-0.3, 0.25, -1).normalize() }, time: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec3 sun; uniform float time; varying vec3 vDir;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float y = vDir.y; vec3 c = y > 0.0 ? mix(mid, top, pow(clamp(y*1.6,0.,1.),0.7)) : mix(mid, bot, clamp(-y*3.,0.,1.));
        float s = max(dot(vDir, sun), 0.0); c += vec3(1.0,0.7,0.4) * pow(s, 400.0) * 6.0 + vec3(1.0,0.55,0.3) * pow(s, 8.0) * 0.45;
        vec2 uv = vDir.xz / max(0.08, vDir.y) * 0.6 + vec2(time*0.004, 0.0);
        float cl = smoothstep(0.55, 0.85, n(uv*1.3)*0.6 + n(uv*3.1)*0.3 + n(uv*7.0)*0.1);
        c = mix(c, mix(vec3(0.9,0.6,0.45), vec3(0.35,0.3,0.4), 0.5 - s*0.4), cl * smoothstep(0.02, 0.25, y) * 0.75);
        gl_FragColor = vec4(c, 1.0); }`
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = -1; mesh.frustumCulled = false;
  return mesh;
}

function terrain(q) {
  const W = BOUNDS.x1 - BOUNDS.x0, D = BOUNDS.z1 - BOUNDS.z0;
  const sx = Math.round(W * q.seg * 0.5), sz = Math.round(D * q.seg * 0.5);
  const g = new THREE.PlaneGeometry(W, D, sx, sz);
  g.rotateX(-Math.PI / 2);
  g.translate((BOUNDS.x0 + BOUNDS.x1) / 2, 0, (BOUNDS.z0 + BOUNDS.z1) / 2);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
  const cPath = new THREE.Color(0x7a6448), cGrass = new THREE.Color(0x56602f), cGrass2 = new THREE.Color(0x8a6a2a), cRock = new THREE.Color(0x5a554e), cStone = new THREE.Color(0x8a8378), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = groundY(x, z);
    pos.setY(i, y);
    const p = pathInfo(x, z);
    const off = Math.max(0, p.d - p.w);
    const ad = Math.hypot(x - ARENA.x, z - ARENA.z);
    const nn = fbm(x * 0.15, z * 0.15, 3);
    c.copy(cGrass).lerp(cGrass2, Math.min(1, nn * 1.3));
    if (p.d < p.w * 0.6) c.lerp(cPath, Math.min(1, (p.w * 0.6 - p.d) / 2) * 0.85);
    if (off > 4) c.lerp(cRock, Math.min(1, (off - 4) / 10));
    if (ad < ARENA.r) c.lerp(cStone, ad < ARENA.r - 1 ? 0.9 : 0.4);
    if (y < -6) c.lerp(cRock, 0.7);
    c.multiplyScalar(0.85 + hash(x, z) * 0.2);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true;
  return mesh;
}

// 植被：针叶树与红枫（InstancedMesh），岩石
function vegetation(q, scene) {
  const n = q.trees;
  const trunkG = new THREE.CylinderGeometry(0.18, 0.3, 3, 6); trunkG.translate(0, 1.5, 0);
  const pineG = new THREE.ConeGeometry(1.6, 4.5, 7); pineG.translate(0, 4.6, 0);
  const pine2 = new THREE.ConeGeometry(1.2, 3.4, 7); pine2.translate(0, 6.4, 0);
  const mapleG = new THREE.IcosahedronGeometry(2.1, 1); mapleG.translate(0, 4.4, 0);
  const trunk = new THREE.InstancedMesh(trunkG, mat(0x3a2a1e), n);
  const pine = new THREE.InstancedMesh(pineG, mat(0x24361f, { roughness: 0.9 }), n);
  const pineTop = new THREE.InstancedMesh(pine2, mat(0x2c4025, { roughness: 0.9 }), n);
  const maple = new THREE.InstancedMesh(mapleG, mat(0xffffff, { roughness: 0.85, flatShading: true }), n);
  const rockG = new THREE.DodecahedronGeometry(1, 0);
  const rocks = new THREE.InstancedMesh(rockG, mat(0x6a645c, { flatShading: true }), Math.round(n * 0.5));
  const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  const red = [new THREE.Color(0xb8401e), new THREE.Color(0xd8742a), new THREE.Color(0x9a2a18), new THREE.Color(0xc89a30)];
  let ti = 0, mi = 0, ri = 0, guard = 0;
  while ((ti < n * 0.65 || mi < n * 0.35) && guard++ < n * 40) {
    const x = BOUNDS.x0 + Math.random() * (BOUNDS.x1 - BOUNDS.x0), z = BOUNDS.z0 + Math.random() * (BOUNDS.z1 - BOUNDS.z0);
    const p = pathInfo(x, z), off = p.d - p.w;
    if (off < 1.5 || off > 45 || Math.hypot(x - ARENA.x, z - ARENA.z) < ARENA.r + 3) continue;
    if (z < BRIDGE.z0 + 4 && z > BRIDGE.z1 - 4) continue;
    const y = groundY(x, z);
    const s = 0.7 + Math.random() * 0.8;
    e.set(0, Math.random() * 6.28, (Math.random() - 0.5) * 0.08); qq.setFromEuler(e); sc.set(s, s * (0.8 + Math.random() * 0.5), s); ps.set(x, y - 0.2, z);
    m4.compose(ps, qq, sc);
    const isMaple = Math.random() < 0.38 && mi < n * 0.35;
    if (isMaple) { trunk.setMatrixAt(ti + mi, m4); maple.setMatrixAt(mi, m4); maple.setColorAt(mi, red[mi % 4]); mi++; }
    else if (ti < n * 0.65) { trunk.setMatrixAt(ti + mi, m4); pine.setMatrixAt(ti, m4); pineTop.setMatrixAt(ti, m4); ti++; }
    if (ri < rocks.count && Math.random() < 0.5) {
      const rx = x + (Math.random() - 0.5) * 6, rz = z + (Math.random() - 0.5) * 6, rp = pathInfo(rx, rz);
      if (rp.d - rp.w > 0.6) {
        const rs = 0.4 + Math.random() * 1.6;
        e.set(Math.random() * 3, Math.random() * 3, 0); qq.setFromEuler(e); sc.set(rs, rs * 0.7, rs * 1.2); ps.set(rx, groundY(rx, rz), rz);
        m4.compose(ps, qq, sc); rocks.setMatrixAt(ri++, m4);
      }
    }
  }
  trunk.count = ti + mi; pine.count = ti; pineTop.count = ti; maple.count = mi; rocks.count = ri;
  for (const im of [trunk, pine, pineTop, maple, rocks]) { im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); }
  if (maple.instanceColor) maple.instanceColor.needsUpdate = true;
  if (q.grass) {
    const bg = new THREE.PlaneGeometry(0.12, 0.6, 1, 2); bg.translate(0, 0.3, 0);
    const gm = new THREE.MeshStandardMaterial({ color: 0x8a8a3a, side: THREE.DoubleSide, roughness: 1 });
    const grass = new THREE.InstancedMesh(bg, gm, q.grass);
    let gi = 0, gg = 0;
    while (gi < q.grass && gg++ < q.grass * 20) {
      const x = -30 + Math.random() * 60, z = BOUNDS.z0 + 20 + Math.random() * (BOUNDS.z1 - BOUNDS.z0 - 30);
      const p = pathInfo(x, z);
      if (p.d < p.w * 0.55 || p.d > p.w + 6 || Math.hypot(x - ARENA.x, z - ARENA.z) < ARENA.r) continue;
      if (z < BRIDGE.z0 && z > BRIDGE.z1) continue;
      e.set((Math.random() - 0.5) * 0.4, Math.random() * 6.28, 0); qq.setFromEuler(e); const s = 0.6 + Math.random() * 0.9; sc.set(s, s, s); ps.set(x, groundY(x, z), z);
      m4.compose(ps, qq, sc); grass.setMatrixAt(gi++, m4);
    }
    grass.count = gi; grass.receiveShadow = true; grass.frustumCulled = false; scene.add(grass);
  }
}

const box = (w, h, d, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; return o; };
const cyl = (r0, r1, h, m, x, y, z, seg = 10) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
function roof(w, d, m) {
  const g = new THREE.Group();
  const geo = new THREE.ConeGeometry(Math.max(w, d) * 0.78, 1.6, 4, 1, true); geo.rotateY(Math.PI / 4);
  const r = new THREE.Mesh(geo, m); r.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d)); r.castShadow = true; g.add(r);
  return g;
}
function fireLight(scene, fires, x, y, z, s = 1) {
  const l = new THREE.PointLight(0xff8a3a, 18 * s, 14 * s, 1.8); l.position.set(x, y + 0.8, z); scene.add(l);
  fires.push({ x, y: y + 0.5, z, s, light: l });
}

function structures(scene, fires) {
  const stone = mat(0x8a8276, { roughness: 0.9 }), dark = mat(0x3a332c), wood = mat(0x5a2a1a, { roughness: 0.7 }), red = mat(0x8a2018, { roughness: 0.6 }), tile = mat(0x2e2a2a, { roughness: 0.7 }), gold = mat(0xc89a3a, { metalness: 0.7, roughness: 0.35 });
  const g = new THREE.Group(); scene.add(g); scene.userData.structures = g;
  // 石桥
  const by = groundY(0, -105);
  g.add(box(8.8, 0.8, BRIDGE.z0 - BRIDGE.z1 + 2, stone, 0, by - 0.4, (BRIDGE.z0 + BRIDGE.z1) / 2));
  for (const x of [-4.2, 4.2]) {
    g.add(box(0.4, 0.9, BRIDGE.z0 - BRIDGE.z1, stone, x, by + 0.45, (BRIDGE.z0 + BRIDGE.z1) / 2));
    for (let z = BRIDGE.z1; z <= BRIDGE.z0; z += 5) g.add(cyl(0.3, 0.3, 1.4, stone, x, by + 0.7, z, 6));
  }
  for (const z of [-97, -105, -113]) g.add(box(3, 20, 3, stone, 0, by - 10.8, z));
  // 雾谷
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(200, 40), new THREE.MeshBasicMaterial({ color: 0xb8a8a0, transparent: true, opacity: 0.35, depthWrite: false }));
  mist.rotation.x = -Math.PI / 2; mist.position.set(0, -7, -105); g.add(mist);
  // 狼营：帐篷 + 篝火
  for (const [x, z, r] of [[16, -40, 0.4], [3, -52, -0.6], [18, -62, 1.2], [-2, -82, 0.2]]) {
    const y = groundY(x, z);
    const t = new THREE.Mesh(new THREE.ConeGeometry(2.2, 2.8, 6), mat(0x6a5a42, { flatShading: true })); t.position.set(x, y + 1.4, z); t.rotation.y = r; t.castShadow = t.receiveShadow = true; g.add(t);
  }
  for (const [x, z] of [[10, -48], [8, -77]]) { const y = groundY(x, z); for (let i = 0; i < 6; i++) g.add(box(0.2, 0.2, 1.2, wood, x + Math.cos(i) * 0.4, y + 0.1, z + Math.sin(i) * 0.4, i)); fireLight(scene, fires, x, y, z); }
  // 古寺
  const tx = -4, tz = -158, ty = groundY(tx, tz - 14);
  g.add(box(16, 1, 9, stone, tx, ty, tz - 16));
  for (const x of [-6, -2, 2, 6]) { g.add(cyl(0.38, 0.42, 6, red, tx + x, ty + 3.5, tz - 12.5)); if (x !== 6) g.add(cyl(0.38, 0.42, 6, red, tx + x, ty + 3.5, tz - 19.5)); }
  g.add(box(15, 0.6, 9, wood, tx, ty + 6.8, tz - 16));
  const rf = roof(18, 11, tile); rf.position.set(tx, ty + 7.8, tz - 16); g.add(rf);
  g.add(box(13, 6, 0.5, dark, tx, ty + 3.5, tz - 20.2));
  // 残墙与石灯
  for (const [x, z, l, ry] of [[-13, -138, 8, 0.2], [10, -142, 6, -0.3], [-14, -170, 7, 1.2], [12, -172, 9, 1.4]]) g.add(box(l, 2.2 + Math.random() * 1.6, 0.8, stone, x, groundY(x, z) + 1, z, ry));
  for (const [x, z] of [[-8, -136], [6, -136], [-8, -176], [6, -176]]) { const y = groundY(x, z); g.add(box(0.6, 1.6, 0.6, stone, x, y + 0.8, z)); g.add(box(0.9, 0.5, 0.9, stone, x, y + 1.8, z)); fireLight(scene, fires, x, y + 1.2, z, 0.5); }
  // 土地庙
  for (const s of SHRINES) {
    const y = groundY(s.x, s.z);
    const sg = new THREE.Group(); sg.position.set(s.x - 2.2, y, s.z - 0.5); g.add(sg);
    sg.add(box(1.8, 0.6, 1.4, stone, 0, 0.3, 0)); sg.add(box(1.3, 1.3, 1.0, red, 0, 1.25, 0)); sg.add(box(0.7, 0.8, 0.1, dark, 0, 1.2, 0.51));
    const r2 = roof(2.2, 1.8, tile); r2.position.y = 2.1; r2.scale.setScalar(0.6); sg.add(r2);
    const inc = cyl(0.25, 0.3, 0.4, gold, 0.9, 0.2, 1.2); sg.add(inc);
    const glow = new THREE.PointLight(0xffc070, 10, 8, 2); glow.position.set(0.9, 1, 1.2); sg.add(glow);
    fires.push({ x: s.x - 1.3, y: y + 0.5, z: s.z + 0.7, s: 0.25, incense: true });
  }
  // 雾门牌坊
  const gz = -236, gy = groundY(0, gz);
  for (const x of [-5, 5]) g.add(cyl(0.5, 0.55, 8, red, x, gy + 4, gz));
  g.add(box(13, 0.8, 1.2, tile, 0, gy + 8.2, gz)); g.add(box(11, 0.5, 0.8, red, 0, gy + 6.8, gz)); g.add(box(3, 1.2, 0.3, gold, 0, gy + 7.5, gz + 0.5));
  // Boss 场地：火盆与石像
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + 0.2, x = ARENA.x + Math.sin(a) * (ARENA.r + 1.5), z = ARENA.z + Math.cos(a) * (ARENA.r + 1.5);
    if (Math.abs(x) < 7 && z > ARENA.z) continue;
    const y = groundY(x, z);
    g.add(cyl(0.5, 0.35, 1.4, dark, x, y + 0.7, z, 8)); g.add(cyl(0.8, 0.5, 0.4, dark, x, y + 1.5, z, 8));
    fireLight(scene, fires, x, y + 1.4, z, 1.1);
  }
  const statue = new THREE.Group(); statue.position.set(0, groundY(0, ARENA.z - ARENA.r - 6), ARENA.z - ARENA.r - 6); g.add(statue);
  statue.add(box(6, 3, 6, stone, 0, 1.5, 0)); statue.add(cyl(1.8, 2.4, 7, stone, 0, 6.5, 0, 8));
  const hd = new THREE.Mesh(new THREE.SphereGeometry(1.9, 12, 10), stone); hd.position.y = 11.5; hd.castShadow = true; statue.add(hd);
  return g;
}

// 封门火墙
function gateWall() {
  const g = new THREE.CylinderGeometry(ARENA.r + 0.5, ARENA.r + 0.5, 7, 64, 1, true);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, k: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float time; uniform float k; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 p = vec2(vUv.x*90.0, vUv.y*4.0 - time*1.6); float f = n(p) * 0.6 + n(p*2.3) * 0.4;
        float a = smoothstep(0.0, 0.9, (1.0 - vUv.y) * (0.5 + f)) * k; gl_FragColor = vec4(vec3(1.0, 0.45, 0.12) * a * 1.6, a); }`
  });
  const mesh = new THREE.Mesh(g, m); mesh.position.set(ARENA.x, groundY(ARENA.x, ARENA.z) + 3.2, ARENA.z); mesh.visible = false;
  return mesh;
}

export function buildWorld(scene, quality = 'high') {
  const q = Q[quality] || Q.high;
  scene.fog = new THREE.FogExp2(0x9a7a6a, 0.0085);
  scene.background = new THREE.Color(0x9a7a6a);
  const sky = skyDome(); scene.add(sky);
  const hemi = new THREE.HemisphereLight(0xffd8b0, 0x3a3028, 0.9); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffc89a, 2.6);
  sun.castShadow = true; sun.shadow.mapSize.set(q.shadow, q.shadow);
  const sc = sun.shadow.camera; sc.left = -32; sc.right = 32; sc.top = 32; sc.bottom = -32; sc.near = 1; sc.far = 160;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun); scene.add(sun.target);
  const sunDir = new THREE.Vector3(-0.3, 0.55, -1).normalize();
  scene.add(terrain(q));
  vegetation(q, scene);
  const fires = [];
  structures(scene, fires);
  const wall = gateWall(); scene.add(wall);
  return {
    sky, sun, fires, wall, quality: q, occluders: [scene.userData.structures],
    setGate(on) { wall.visible = on || wall.material.uniforms.k.value > 0.01; wall.userData.on = on; },
    update(dt, time, px, py, pz, camPos) {
      sky.position.copy(camPos); sky.material.uniforms.time.value = time;
      sun.position.set(px + sunDir.x * 80, py + sunDir.y * 80, pz + sunDir.z * 80); sun.target.position.set(px, py, pz);
      const u = wall.material.uniforms; u.time.value = time;
      u.k.value += ((wall.userData.on ? 1 : 0) - u.k.value) * Math.min(1, dt * 2);
      wall.visible = u.k.value > 0.01;
      for (const f of fires) if (f.light) f.light.intensity = 18 * f.s * (0.8 + Math.sin(time * 13 + f.x) * 0.1 + Math.sin(time * 7.3 + f.z) * 0.1);
    }
  };
}
