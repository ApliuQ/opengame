// Archipelago scene: sky dome with day/night cycle, sun/moon, stars, fog, islands with forests, docks with lanterns, lighthouse beam, fishing-ground ripples, relic buoys and night rain.
import * as THREE from 'three';
import { MAP, DOCKS, LIGHTHOUSE, RELICS, zoneAt } from '../sim/data.js';
import { waveHeight } from './ocean.js';

const ZC = { shallows: [0x6a8a4a, 0xd8c890], coral: [0x8aa860, 0xf0e0b0], mangrove: [0x2a4a2a, 0x6a5a3a], abyss: [0x4a5058, 0x3a3e44] };
const lerpC = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);
function noisy(geo, amp, seed) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 0.7 + seed) * Math.cos(z * 0.6 - seed) + Math.sin((x + z) * 1.3 + seed * 2) * 0.5; if (y > -0.4 * amp * 4) p.setXYZ(i, x * (1 + n * 0.12), y + n * amp, z * (1 + n * 0.12)); } geo.computeVertexNormals(); return geo; }

export function buildWorld(scene, quality) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, sunC: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bot; uniform vec3 sun; uniform vec3 sunC; varying vec3 vD; void main(){ float h = clamp(vD.y*1.6+0.15,0.0,1.0); vec3 c = mix(bot, top, h); float s = max(dot(vD, sun),0.0); c += sunC * (pow(s, 900.0)*6.0 + pow(s, 12.0)*0.35); gl_FragColor = vec4(c,1.0); }' }));
  scene.add(sky);
  const SN = 1400, sp = new Float32Array(SN * 3); for (let i = 0; i < SN; i++) { const a = Math.random() * Math.PI * 2, e = Math.random() * 1.3 + 0.12; sp.set([Math.cos(a) * Math.cos(e) * 850, Math.sin(e) * 850, Math.sin(a) * Math.cos(e) * 850], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false })); scene.add(stars);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(18, 24, 16), new THREE.MeshBasicMaterial({ color: 0xdfe8ff, fog: false, transparent: true })); scene.add(moon);
  const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x203038, 0.8); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.4); sun.castShadow = quality !== 'low'; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 }); sun.shadow.bias = -0.0005; scene.add(sun, sun.target);
  scene.fog = new THREE.FogExp2(0x9ab0b8, 0.004);

  const treeGeo = new THREE.ConeGeometry(1.4, 5, 7); treeGeo.translate(0, 2.5, 0);
  const trees = []; const rockMat = new THREE.MeshStandardMaterial({ color: 0x5a5a5e, roughness: 0.95, flatShading: true });
  MAP.islands.forEach((is, k) => {
    const zone = zoneAt(is.x, is.z), [top, sand] = ZC[zone];
    const geo = noisy(new THREE.CylinderGeometry(is.r * 0.45, is.r, is.h, 22, 5), is.h * 0.12, k * 1.7); geo.translate(0, is.h / 2 - 1.2, 0);
    const m = new THREE.Mesh(geo, is.rock ? rockMat : new THREE.MeshStandardMaterial({ color: top, roughness: 0.9, flatShading: true }));
    m.position.set(is.x, 0, is.z); m.castShadow = m.receiveShadow = true; scene.add(m);
    const beach = new THREE.Mesh(new THREE.CylinderGeometry(is.r * 1.06, is.r * 1.18, 1.4, 28), new THREE.MeshStandardMaterial({ color: sand, roughness: 1 })); beach.position.set(is.x, -0.2, is.z); beach.receiveShadow = true; scene.add(beach);
    if (!is.rock && !is.dock) for (let i = 0; i < Math.floor(is.r * 0.9); i++) { const a = i * 2.4 + k, d = (0.2 + ((i * 37) % 10) / 14) * is.r * 0.6; trees.push([is.x + Math.cos(a) * d, is.h * (1 - d / is.r * 0.9) - 1.4, is.z + Math.sin(a) * d, 0.7 + ((i * 13) % 7) / 10, zone]); }
  });
  const tm = new THREE.InstancedMesh(treeGeo, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), trees.length); tm.castShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3();
  trees.forEach(([x, y, z, s, zone], i) => { m4.compose(v.set(x, y, z), q, new THREE.Vector3(s, s * (zone === 'mangrove' ? 0.7 : 1), s)); tm.setMatrixAt(i, m4); tm.setColorAt(i, new THREE.Color(zone === 'mangrove' ? 0x1a3a1a : zone === 'abyss' ? 0x2a3a3a : 0x2a5a2a)); });
  scene.add(tm);

  const plank = new THREE.MeshStandardMaterial({ color: 0x6a4a30, roughness: 0.9 }), house = new THREE.MeshStandardMaterial({ color: 0xc8b8a0, roughness: 0.8 }), roofM = new THREE.MeshStandardMaterial({ color: 0x7a2a22, roughness: 0.7 });
  const lanterns = [];
  for (const d of DOCKS) {
    const isl = MAP.islands.find((i) => i.dock === d.id), dx = isl.x - d.x, dz = isl.z - d.z, ang = Math.atan2(dx, dz);
    const grp = new THREE.Group(); grp.position.set(d.x, 0, d.z); grp.rotation.y = ang; scene.add(grp);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4, 0.4, 14), plank); deck.position.set(0, 1, 5); deck.castShadow = deck.receiveShadow = true; grp.add(deck);
    for (let i = 0; i < 4; i++) for (const x of [-1.8, 1.8]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 4), plank); p.position.set(x, -0.8, i * 3.6 - 0.5); grp.add(p); }
    const hs = new THREE.Mesh(new THREE.BoxGeometry(6, 4, 5), house); hs.position.set(0, d.id === 'harbor' ? 6 : 4.5, 14); hs.castShadow = true; grp.add(hs);
    const rf = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.4, 4), roofM); rf.position.set(0, hs.position.y + 3.2, 14); rf.rotation.y = Math.PI / 4; grp.add(rf);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3), plank); post.position.set(1.8, 2.6, -1.5); grp.add(post);
    const lb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffc870, toneMapped: false })); lb.position.set(1.8, 4.2, -1.5); grp.add(lb);
    const pl = new THREE.PointLight(0xffb860, 0, 36, 1.4); pl.position.copy(lb.position); grp.add(pl); lanterns.push(pl);
  }
  const lh = new THREE.Group(); lh.position.set(LIGHTHOUSE.x, 0, LIGHTHOUSE.z); scene.add(lh);
  for (let i = 0; i < 5; i++) { const seg = new THREE.Mesh(new THREE.CylinderGeometry(1.9 - i * 0.18, 2.1 - i * 0.18, 3, 20), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xb02a22 : 0xeeeae0, roughness: 0.6 })); seg.position.y = 4 + i * 3; seg.castShadow = true; lh.add(seg); }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff2c0, toneMapped: false })); lamp.position.y = 18.6; lh.add(lamp);
  const beamPivot = new THREE.Group(); beamPivot.position.y = 18.6; lh.add(beamPivot);
  const beamGeo = new THREE.ConeGeometry(9, 110, 32, 1, true); beamGeo.translate(0, -55, 0); beamGeo.rotateX(-Math.PI / 2);
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  beam.rotation.x = 0.06; beamPivot.add(beam); const lhl = new THREE.PointLight(0xfff0c0, 0, 70, 1.2); lhl.position.y = 18; lh.add(lhl);

  const ringGeo = new THREE.RingGeometry(0.8, 1, 32); ringGeo.rotateX(-Math.PI / 2);
  const spots = MAP.spots.map((s) => { const g = new THREE.Group(); g.position.set(s.x, 0, s.z); const rs = [0, 1, 2].map(() => { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false })); g.add(m); return m; }); scene.add(g); return { s, g, rs }; });
  const relics = RELICS.map((r) => {
    const g = new THREE.Group(); g.position.set(r.x, 0, r.z);
    const buoy = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 2.2, 12), new THREE.MeshStandardMaterial({ color: 0xd83a2a, roughness: 0.5 })); buoy.position.y = 0.6; g.add(buoy);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 9), plank); mast.position.set(3, 2.5, 1); mast.rotation.z = 0.45; g.add(mast);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), new THREE.MeshBasicMaterial({ color: 0x7affd0, toneMapped: false })); glow.position.y = 2.1; g.add(glow);
    scene.add(g); return { r, g, glow };
  });
  const RN = quality === 'low' ? 600 : 2000, rp = new Float32Array(RN * 3);
  for (let i = 0; i < RN; i++) rp.set([(Math.random() - 0.5) * 120, Math.random() * 60, (Math.random() - 0.5) * 120], i * 3);
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.Points(rg, new THREE.PointsMaterial({ color: 0xaac8e0, size: 0.09, transparent: true, opacity: 0.5, depthWrite: false })); rain.frustumCulled = false; scene.add(rain);

  const env = { sunDir: new THREE.Vector3(), night: 0 }, tmp = new THREE.Color();
  return {
    env, spots, relics,
    update(dt, time, s, cam, panic) {
      const night = s.night() ? Math.min(1, env.night + dt * 0.4) : Math.max(0, env.night - dt * 0.4); env.night = night;
      const dusk = Math.max(0, 1 - Math.abs(s.t - 0.6) * 12) + Math.max(0, 1 - Math.abs(s.t - 0.98) * 12);
      const dayP = Math.min(1, s.t / 0.62), elev = 0.12 + 0.88 * Math.sin(dayP * Math.PI);
      env.sunDir.set(Math.cos(dayP * Math.PI) * 0.8, night > 0.5 ? 0.6 : Math.max(0.05, elev), -0.45).normalize();
      sun.position.set(cam.x + env.sunDir.x * 200, env.sunDir.y * 200, cam.z + env.sunDir.z * 200); sun.target.position.set(cam.x, 0, cam.z);
      sun.intensity = (1 - night) * 2.4 + night * 0.25; sun.color.copy(lerpC(0xfff0d8, 0xff9a5a, Math.min(1, dusk))).lerp(tmp.set(0x8aa0ff), night);
      hemi.intensity = 0.8 - night * 0.62; hemi.color.copy(lerpC(0xbfd8ff, 0x3a4a7a, night));
      const U = sky.material.uniforms;
      U.top.value.copy(lerpC(0x4a8ad0, 0x02040c, night)).lerp(tmp.set(0x5a4a8a), Math.min(1, dusk) * 0.6);
      U.bot.value.copy(lerpC(0xc8dce8, 0x0a1420, night)).lerp(tmp.set(0xff9a6a), Math.min(1, dusk) * 0.7);
      U.sun.value.copy(env.sunDir); U.sunC.value.copy(lerpC(0xfff2d0, 0x000000, night));
      sky.position.set(cam.x, 0, cam.z); stars.position.copy(sky.position); stars.material.opacity = night;
      moon.position.set(cam.x - 300, 380, cam.z - 600); moon.material.opacity = night;
      scene.fog.color.copy(lerpC(0xa8c0c8, 0x0a1218, night)).lerp(tmp.set(0x3a1a1a), (panic / 100) * night * 0.4);
      scene.fog.density = 0.0035 + night * 0.012 + (panic / 100) * night * 0.012;
      for (const l of lanterns) l.intensity = 8 + night * 50;
      beamPivot.rotation.y = time * 0.9; beam.material.opacity = 0.04 + night * 0.16; lhl.intensity = night * 120;
      for (const o of spots) {
        o.g.visible = s.stock[o.s.id] > 0 && Math.hypot(o.s.x - cam.x, o.s.z - cam.z) < 260; if (!o.g.visible) continue;
        o.g.position.y = waveHeight(o.s.x, o.s.z, time) + 0.08;
        o.rs.forEach((m, i) => { const k = (time * 0.5 + i / 3) % 1; m.scale.setScalar(1 + k * 4); m.material.opacity = (1 - k) * (0.4 + night * 0.4); m.material.color.setHex(o.s.zone === 'abyss' ? 0x9ad0ff : 0xffffff); });
      }
      for (const o of relics) { o.g.visible = !s.relicTaken.has(o.r.id); o.g.position.y = waveHeight(o.r.x, o.r.z, time) * 0.8; o.glow.scale.setScalar(1 + Math.sin(time * 3) * 0.25); }
      rain.visible = night > 0.3;
      if (rain.visible) { rain.position.set(cam.x, 0, cam.z); for (let i = 0; i < RN; i++) { rp[i * 3 + 1] -= dt * 40; if (rp[i * 3 + 1] < 0) rp[i * 3 + 1] += 60; } rg.attributes.position.needsUpdate = true; rain.material.opacity = (night - 0.3) * 0.8; }
      return night;
    }
  };
}
