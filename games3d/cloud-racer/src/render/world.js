// Sky course scenery: gradient sky, cloud sea, instanced cloud puffs, floating islands, course ribbon, rings, peaches, rocks, thunderclouds.
import * as THREE from 'three';

const Q = { low: { puffs: 900, islands: 24, shadow: 1024 }, medium: { puffs: 1800, islands: 36, shadow: 2048 }, high: { puffs: 2800, islands: 48, shadow: 2048 }, ultra: { puffs: 4500, islands: 64, shadow: 4096 } };
const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.85, flatShading: true }, o));
function rng(a) { return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; }

export function buildWorld(scene, track, race, quality = 'high') {
  const q = Q[quality] || Q.high, rnd = rng(42), V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  const minY = Math.min(...Array.from({ length: track.N / 10 }, (_, i) => track.P[i * 30 + 1]));
  scene.fog = new THREE.Fog(0xc8d4ec, 320, 1900);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: new THREE.Vector3(0.5, 0.25, -0.8).normalize() } },
    vertexShader: 'varying vec3 vd; void main(){ vd = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 sun; varying vec3 vd; void main(){ float h = vd.y; vec3 top = vec3(0.16,0.32,0.66), hor = vec3(1.0,0.78,0.62), low = vec3(0.98,0.86,0.8);
      vec3 c = h > 0.0 ? mix(hor, top, pow(h, 0.55)) : mix(hor, low, min(1.0, -h * 4.0)); float s = max(0.0, dot(vd, sun));
      c += vec3(1.0,0.8,0.5) * pow(s, 300.0) * 3.0 + vec3(1.0,0.6,0.35) * pow(s, 8.0) * 0.35; gl_FragColor = vec4(c, 1.0); }`
  }));
  scene.add(sky);
  scene.add(new THREE.HemisphereLight(0xcfe4ff, 0xf0b890, 1.1));
  const sun = new THREE.DirectionalLight(0xffe2c0, 2.4);
  sun.castShadow = true; sun.shadow.mapSize.set(q.shadow, q.shadow);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 400 }); sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);
  // Cloud sea
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000, 1, 1), new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, fogColor: { value: new THREE.Color(0xc8d4ec) } }, transparent: false,
    vertexShader: 'varying vec2 w; void main(){ vec4 p = modelMatrix * vec4(position,1.0); w = p.xz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform float t; uniform vec3 fogColor; varying vec2 w;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){ vec2 p = w * 0.006 + vec2(t * 0.01, 0.0); float v = n(p)*0.5 + n(p*2.1)*0.25 + n(p*4.3)*0.125;
        vec3 c = mix(vec3(0.93,0.74,0.7), vec3(1.0,0.97,0.94), smoothstep(0.3,0.8,v)); float d = length(w - cameraPosition.xz);
        gl_FragColor = vec4(mix(c, fogColor, smoothstep(600.0, 2600.0, d)), 1.0); }`
  }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = minY - 90; scene.add(sea);
  // Cloud puffs
  const puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), std(0xf2f2f8, { roughness: 1, emissive: 0xffe8e0, emissiveIntensity: 0.04 }), q.puffs);
  const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3();
  for (let i = 0, c = 0; i < q.puffs; c++) {
    const s = rnd() * track.L, f = track.frame(s), side = rnd() < 0.5 ? -1 : 1, lat = side * (70 + rnd() * 260), dn = -35 - rnd() * 140;
    const cx = f.p[0] + f.r[0] * lat, cy = f.p[1] + dn * (rnd() < 0.2 ? -0.6 : 1), cz = f.p[2] + f.r[2] * lat, size = 6 + rnd() * 14;
    for (let k = 0; k < 6 && i < q.puffs; k++, i++) {
      sc.setScalar(size * (0.5 + rnd() * 0.6)); sc.y *= 0.6;
      m4.compose(new THREE.Vector3(cx + (rnd() - 0.5) * size * 2.4, cy + rnd() * size * 0.4, cz + (rnd() - 0.5) * size * 2.4), qt, sc); puff.setMatrixAt(i, m4);
    }
  }
  scene.add(puff);
  return finishWorld({ scene, track, race, q, rnd, sky, sun, sea, std, V, minY });
}

function finishWorld({ scene, track, race, q, rnd, sky, sun, sea, std, V }) {
  const g = new THREE.Group(); scene.add(g);
  const rock = std(0x8a6a5a), grass = std(0x7bbf5a), leaf = std(0x3f8a4a), red = std(0xb8322a), tile = std(0x2a3a48), gold = std(0xffc040, { emissive: 0xffa020, emissiveIntensity: 1.6, metalness: 0.6, roughness: 0.3 });
  const samples = []; for (let s = 0; s < track.L; s += 20) samples.push(track.world(s, 0, 0));
  // Keep islands out of the flight corridor, including where a bend brings another part of the course close.
  const clear = (x, y, z, r) => samples.every((p) => Math.hypot(p[0] - x, (p[1] - y) * 0.6, p[2] - z) > r * 1.3 + 32);
  for (let i = 0, tries = 0; i < q.islands && tries < q.islands * 20; tries++) {
    const s = (i / q.islands) * track.L + rnd() * 40, f = track.frame(s), r = 8 + rnd() * 18, lat = (rnd() < 0.5 ? -1 : 1) * (r * 1.3 + 40 + rnd() * 120);
    const ix = f.p[0] + f.r[0] * lat, iy = f.p[1] - 14 + (rnd() - 0.5) * 50, iz = f.p[2] + f.r[2] * lat;
    if (!clear(ix, iy, iz, r)) continue;
    i++;
    const isl = new THREE.Group(); isl.position.set(ix, iy, iz);
    const base = new THREE.Mesh(new THREE.ConeGeometry(r, r * 2.2, 7), rock); base.rotation.x = Math.PI; base.position.y = -r * 1.1; isl.add(base);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r, 1.6, 7), grass); top.receiveShadow = true; isl.add(top);
    for (let k = 0; k < 3 + r / 4; k++) {
      const a = rnd() * 6.28, d = rnd() * r * 0.75, h = 3 + rnd() * 5, tr = new THREE.Mesh(new THREE.ConeGeometry(h * 0.35, h, 6), leaf);
      tr.position.set(Math.cos(a) * d, 0.8 + h / 2, Math.sin(a) * d); isl.add(tr);
    }
    if (i % 4 === 0) for (let k = 0; k < 3; k++) {
      const w = 5 - k * 1.3, b = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 2.2, w * 0.7), red); b.position.y = 1.9 + k * 3; isl.add(b);
      const rf = new THREE.Mesh(new THREE.ConeGeometry(w * 0.85, 1.3, 4), tile); rf.rotation.y = Math.PI / 4; rf.position.y = 3.5 + k * 3; isl.add(rf);
    }
    isl.userData.spin = (rnd() - 0.5) * 0.04; g.add(isl);
  }
  // Course ribbon under the flight tube and lanterns marking its edges.
  const n = Math.floor(track.L / 4), pos = new Float32Array((n + 1) * 6), uv = new Float32Array((n + 1) * 4), ix = [];
  for (let i = 0; i <= n; i++) {
    const s = i * 4, a = track.world(s, -track.W, -track.H - 1.5), b = track.world(s, track.W, -track.H - 1.5);
    pos.set(a, i * 6); pos.set(b, i * 6 + 3); uv.set([0, s / 8, 1, s / 8], i * 4);
    if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); rg.setIndex(ix);
  const ribbonMat = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vu; void main(){ vu = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float t; varying vec2 vu; void main(){ float e = smoothstep(0.0,0.06,vu.x) * smoothstep(1.0,0.94,vu.x);
      float chev = step(0.75, fract(vu.y - t * 1.5 + abs(vu.x - 0.5) * 1.2)); float edge = smoothstep(0.08,0.0,min(vu.x,1.0-vu.x));
      gl_FragColor = vec4(mix(vec3(0.95,0.55,0.12), vec3(1.0,0.85,0.4), edge), e * (0.14 + chev * 0.32) + edge * 0.85); }` });
  const ribbon = new THREE.Mesh(rg, ribbonMat); ribbon.frustumCulled = false; scene.add(ribbon);
  const ln = Math.floor(track.L / 30), lant = new THREE.InstancedMesh(new THREE.SphereGeometry(0.7, 8, 6), std(0xff7040, { emissive: 0xff5020, emissiveIntensity: 2.2 }), ln * 2);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < ln; i++) for (const sd of [-1, 1]) { m4.makeTranslation(...track.world(i * 30, sd * (track.W + 1.5), -track.H + 1)); lant.setMatrixAt(i * 2 + (sd > 0), m4); }
  scene.add(lant);
  return placeItems({ scene, track, race, sky, sun, sea, ribbonMat, g, gold, std, rock, red, tile, V });
}

function placeItems({ scene, track, race, sky, sun, sea, ribbonMat, g, gold, std, rock, red, tile }) {
  const meshes = new Map(), ringGeo = new THREE.TorusGeometry(1, 0.09, 8, 32), peachGeo = new THREE.SphereGeometry(0.9, 12, 10), rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const peachMat = std(0xff8aa0, { emissive: 0xff4070, emissiveIntensity: 0.6, roughness: 0.5 }), leafMat = std(0x50c050), rockMat = std(0x4a3c44, { emissive: 0xc01818, emissiveIntensity: 0.7 });
  const up = new THREE.Vector3(0, 0, 1);
  for (const it of race.items) {
    const p = track.world(it.s, it.x, it.y), f = track.frame(it.s);
    let m;
    if (it.kind === 'ring') { m = new THREE.Mesh(ringGeo, gold); m.scale.setScalar(it.r); m.quaternion.setFromUnitVectors(up, new THREE.Vector3(...f.t)); }
    else if (it.kind === 'peach') { m = new THREE.Mesh(peachGeo, peachMat); const l = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 4), leafMat); l.position.y = 0.9; l.rotation.z = 0.6; m.add(l); }
    else { m = new THREE.Mesh(rockGeo, rockMat); m.scale.setScalar(it.r); m.rotation.set(it.s, it.x, it.y); }
    m.position.set(...p); m.userData.kind = it.kind; scene.add(m); meshes.set(it.id, m);
  }
  const zoneMeshes = [], puff = new THREE.IcosahedronGeometry(1, 1), zm4 = new THREE.Matrix4(), zq = new THREE.Quaternion(), zs = new THREE.Vector3(3.5, 2.4, 3.5), zp = new THREE.Vector3();
  for (const z of race.zones) {
    const pts = [];
    for (let s = z.s0; s < z.s1; s += 6) for (let k = 0; k < 3; k++) { const a = (s + k * 2.1) * 1.7; pts.push(track.world(s, z.x + Math.cos(a) * z.r * 0.8, z.y + Math.sin(a) * z.r * 0.6)); }
    const mat = std(0x4a4a60, { roughness: 1, emissive: 0x202040, emissiveIntensity: 0.3, transparent: true, opacity: 0.82, depthWrite: false });
    const im = new THREE.InstancedMesh(puff, mat, pts.length);
    pts.forEach((p, i) => im.setMatrixAt(i, zm4.compose(zp.set(...p), zq, zs)));
    im.userData.c = new THREE.Vector3(...track.world((z.s0 + z.s1) / 2, z.x, z.y)); im.userData.half = (z.s1 - z.s0) / 2 + z.r;
    scene.add(im); zoneMeshes.push(im);
  }
  const zoneLight = new THREE.PointLight(0x9ab8ff, 0, 70, 1.5); scene.add(zoneLight);
  // Start / finish gate (paifang)
  const gate = new THREE.Group(), f0 = track.frame(0), W = track.W + 3;
  for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 26, 8), red); p.position.set(sd * W, 0, 0); gate.add(p); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 6, 2.2, 1.6), red); beam.position.y = 11; gate.add(beam);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 9, 1, 3.4), tile); roof.position.y = 12.6; gate.add(roof);
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(8, 2.4, 0.4), gold); plaque.position.set(0, 9, 0.9); gate.add(plaque);
  gate.position.set(...f0.p); gate.lookAt(f0.p[0] - f0.t[0], f0.p[1], f0.p[2] - f0.t[2]); scene.add(gate);
  let flash = 0;
  return {
    meshes, sky, sun,
    hide(id, t = 1.6) { const m = meshes.get(id); if (m) { m.visible = false; m.userData.back = t; } },
    update(dt, time, focus) {
      sky.position.copy(focus); sea.position.x = focus.x; sea.position.z = focus.z; sea.material.uniforms.t.value = time; ribbonMat.uniforms.t.value = time;
      sun.position.set(focus.x + 120, focus.y + 160, focus.z - 80); sun.target.position.copy(focus);
      for (const m of meshes.values()) {
        if (m.userData.back > 0) m.userData.back -= dt;
        m.visible = m.userData.back <= 0 && m.position.distanceToSquared(focus) < 640000;
        if (m.userData.kind === 'peach') m.rotation.y = time * 2; else if (m.userData.kind === 'rock') m.rotation.x += dt * 0.3;
      }
      for (const c of g.children) c.rotation.y += c.userData.spin * dt;
      flash -= dt; if (flash < -1.5 - Math.sin(time * 7.3) * 0.8) flash = 0.12;
      let near = null, nd = Infinity;
      for (const zm of zoneMeshes) {
        // Fade thunderclouds the camera is inside or about to enter so they do not hide the racing line.
        const d = zm.userData.c.distanceTo(focus); if (d < nd) { nd = d; near = zm; }
        zm.material.opacity = 0.25 + 0.57 * Math.min(1, Math.max(0, (d - zm.userData.half * 0.6) / 80));
        zm.visible = d < 1500;
      }
      if (near) zoneLight.position.copy(near.userData.c);
      zoneLight.intensity = flash > 0 && nd < 300 ? 900 : 0;
    }
  };
}
