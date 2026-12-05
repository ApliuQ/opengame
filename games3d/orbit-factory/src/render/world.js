// Orbit Factory world: deep-space backdrop (stars, gas giant with rings, nebula sky), the asteroid build plateau with a shader grid, ore patches, rocks, the hub and the warp gate.
import * as THREE from 'three';
import { W, H, HUB, PATCHES, ROCKS, ITEMS, MILESTONES } from '../sim/data.js';

export const wx = (x) => x - W / 2 + 0.5, wz = (z) => z - H / 2 + 0.5;
export function buildWorld(scene, quality) {
  scene.background = new THREE.Color(0x05060f); scene.fog = new THREE.Fog(0x070a18, 60, 160);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vD; float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
      void main(){ vec3 d = normalize(vD); float n = sin(d.x*3.1+d.y*2.3)*sin(d.z*2.7-d.y*1.7)*0.5+0.5;
        vec3 c = mix(vec3(0.015,0.02,0.06), vec3(0.16,0.05,0.22), smoothstep(0.45,1.0,n)*0.8) + vec3(0.02,0.09,0.14)*smoothstep(0.6,1.0,sin(d.x*5.0-d.z*4.0)*0.5+0.5);
        vec3 g = floor(d*260.0); float s = step(0.9965, h(g)); c += vec3(0.9,0.95,1.0)*s*(0.5+0.5*h(g+1.0));
        gl_FragColor = vec4(c,1.0); }` }));
  scene.add(sky);
  const planet = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 32), new THREE.ShaderMaterial({ fog: false, uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix*normal); vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform float uT; varying vec3 vN; varying vec3 vP; void main(){ float b = sin(vP.y*0.22 + sin(vP.x*0.05+uT*0.02)*2.0)*0.5+0.5;
      vec3 c = mix(vec3(0.85,0.45,0.25), vec3(0.95,0.78,0.55), b); c = mix(c, vec3(0.55,0.25,0.35), smoothstep(0.7,1.0,sin(vP.y*0.6)*0.5+0.5)*0.4);
      float l = clamp(dot(vN, normalize(vec3(-0.6,0.3,0.7))), 0.0, 1.0); float rim = pow(1.0-abs(vN.z), 3.0);
      gl_FragColor = vec4(c*(0.08+l*1.1) + vec3(1.0,0.6,0.4)*rim*0.35, 1.0); }` }));
  planet.position.set(-150, 40, -230); scene.add(planet);
  const ring = new THREE.Mesh(new THREE.RingGeometry(80, 120, 96, 1), new THREE.MeshBasicMaterial({ color: 0xd8b088, transparent: true, opacity: 0.35, side: THREE.DoubleSide, fog: false, depthWrite: false }));
  ring.position.copy(planet.position); ring.rotation.set(-1.25, 0.25, 0.35); scene.add(ring);
  scene.add(new THREE.HemisphereLight(0x8fb4ff, 0x2a1a30, 0.9));
  const sun = new THREE.DirectionalLight(0xfff0e0, 2.4); sun.position.set(18, 30, 14); sun.castShadow = quality !== 'low';
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 24, bottom: -24, near: 1, far: 90 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target);
  // Plateau: grid floor + thick rocky base.
  const U = { uT: { value: 0 } };
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x3a3f52, roughness: 0.9, metalness: 0.1 });
  floorMat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = U.uT;
    sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWp = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = 'uniform float uT; varying vec3 vWp;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 g = abs(fract(vWp.xz) - 0.5); float line = 1.0 - smoothstep(0.455, 0.49, max(g.x, g.y));
      float n = fract(sin(dot(floor(vWp.xz*3.0), vec2(12.9898,78.233)))*43758.5453);
      diffuseColor.rgb *= 0.9 + n*0.12; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.45,0.55,0.75), (1.0-line)*0.35);`);
  };
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.4, H + 0.2), floorMat); floor.position.y = -0.2; floor.receiveShadow = true; scene.add(floor);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.55, 1, 9, 2), new THREE.MeshStandardMaterial({ color: 0x2a2630, roughness: 1, flatShading: true }));
  base.scale.set(W * 0.78, 9, H * 0.86); base.position.y = -4.9; scene.add(base);
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x1c2032, emissive: 0x2a6aff, emissiveIntensity: 0.6, roughness: 0.6 });
  for (const [sx, sz, lx, lz] of [[0, -H / 2 - 0.1, W + 0.4, 0.12], [0, H / 2 + 0.1, W + 0.4, 0.12], [-W / 2 - 0.1, 0, 0.12, H + 0.4], [W / 2 + 0.1, 0, 0.12, H + 0.4]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(lx, 0.1, lz), edgeMat); e.position.set(sx, 0.02, sz); scene.add(e); }
  // Ore patches: tinted tiles with chunky ore lumps or crystals.
  const lump = new THREE.DodecahedronGeometry(0.16, 0), gem = new THREE.OctahedronGeometry(0.16, 0); gem.scale(0.7, 1.8, 0.7);
  for (const [item, x0, z0, w, h] of PATCHES) {
    const c = ITEMS[item].color, isGem = item === 'crystal';
    const pad = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.04, h - 0.06), new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(0.35), roughness: 0.95, emissive: isGem ? c : 0x000000, emissiveIntensity: isGem ? 0.12 : 0 }));
    pad.position.set(wx(x0) + (w - 1) / 2, 0.02, wz(z0) + (h - 1) / 2); pad.receiveShadow = true; scene.add(pad);
    const m = new THREE.InstancedMesh(isGem ? gem : lump, new THREE.MeshStandardMaterial({ color: c, roughness: isGem ? 0.2 : 0.7, metalness: isGem ? 0.1 : 0.5, flatShading: true, emissive: isGem ? c : 0x000000, emissiveIntensity: isGem ? 0.5 : 0 }), w * h * 3);
    const o = new THREE.Object3D(); let k = 0;
    for (let x = x0; x < x0 + w; x++) for (let z = z0; z < z0 + h; z++) for (let i = 0; i < 3; i++) {
      const r = Math.sin((x * 7.1 + z * 3.3 + i) * 12.9) * 0.5 + 0.5, r2 = Math.sin((x * 1.7 + z * 9.1 + i * 3) * 7.3) * 0.5 + 0.5;
      o.position.set(wx(x) + (r - 0.5) * 0.7, 0.08, wz(z) + (r2 - 0.5) * 0.7); o.rotation.set(r * 3, r2 * 6, 0); o.scale.setScalar(0.6 + r * 0.6); o.updateMatrix(); m.setMatrixAt(k++, o.matrix);
    }
    m.castShadow = true; scene.add(m);
  }
  const rockGeo = new THREE.DodecahedronGeometry(0.55, 0), rockMat = new THREE.MeshStandardMaterial({ color: 0x5a5060, roughness: 1, flatShading: true });
  for (const [x, z] of ROCKS) { const r = new THREE.Mesh(rockGeo, rockMat); r.position.set(wx(x), 0.3, wz(z)); r.rotation.set(x, z, x * z); r.scale.set(1, 0.75, 1); r.castShadow = r.receiveShadow = true; scene.add(r); }
  // Hub: armored platform, glowing intake rim, spinning ring and beacon.
  const hub = new THREE.Group(); hub.position.set(wx(HUB.x + 1), 0, wz(HUB.z + 1)); scene.add(hub);
  const metal = new THREE.MeshStandardMaterial({ color: 0x5a6378, roughness: 0.45, metalness: 0.7 }), glow = new THREE.MeshStandardMaterial({ color: 0x1a2a40, emissive: 0x38d8ff, emissiveIntensity: 0.8 });
  const hb = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.5, 2.9), metal); hb.position.y = 0.25; hb.castShadow = hb.receiveShadow = true; hub.add(hb);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.08, 3.0), glow); rim.position.y = 0.52; hub.add(rim);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 1.8, 8), metal); tower.position.y = 1.3; tower.castShadow = true; hub.add(tower);
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshStandardMaterial({ color: 0x80eaff, emissive: 0x38d8ff, emissiveIntensity: 1.1, flatShading: true })); core.position.y = 2.55; hub.add(core);
  const hring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 8, 40), glow); hring.position.y = 2.55; hub.add(hring);
  const hring2 = hring.clone(); hring2.scale.setScalar(0.75); hub.add(hring2);
  const hubLight = new THREE.PointLight(0x58d8ff, 3, 9, 2); hubLight.position.y = 2.6; hub.add(hubLight);
  // Warp gate beyond the north edge: one light per milestone, a swirling portal when finished.
  const gate = new THREE.Group(); gate.position.set(0, 0, -H / 2 - 7); scene.add(gate);
  const gRing = new THREE.Mesh(new THREE.TorusGeometry(6, 0.55, 10, 64), new THREE.MeshStandardMaterial({ color: 0x404a62, roughness: 0.4, metalness: 0.8 })); gRing.position.y = 4; gRing.castShadow = true; gate.add(gRing);
  const pylon = new THREE.Mesh(new THREE.BoxGeometry(3, 2.4, 1.6), metal); pylon.position.y = -1.6; gate.add(pylon);
  const lights = [];
  for (let i = 0; i < MILESTONES.length; i++) {
    const a = Math.PI / 2 + (i / MILESTONES.length) * Math.PI * 2, m = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 1.3), new THREE.MeshStandardMaterial({ color: 0x202430, emissive: 0xb060ff, emissiveIntensity: 0 }));
    m.position.set(Math.cos(a) * 6, 4 + Math.sin(a) * 6, 0); m.rotation.z = a; gate.add(m); lights.push(m);
  }
  const portalMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uA: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform float uT; uniform float uA; varying vec2 vU; void main(){ vec2 p = vU*2.0-1.0; float r = length(p), a = atan(p.y,p.x);
      float s = sin(a*5.0 + r*14.0 - uT*4.0)*0.5+0.5; vec3 c = mix(vec3(0.35,0.1,0.8), vec3(0.4,0.95,1.0), s) * (1.4 - r);
      gl_FragColor = vec4(c, uA * smoothstep(1.0, 0.85, r)); }` });
  const portal = new THREE.Mesh(new THREE.CircleGeometry(5.5, 48), portalMat); portal.position.y = 4; gate.add(portal);
  const gateLight = new THREE.PointLight(0xa070ff, 0, 30, 2); gateLight.position.set(0, 4, 3); gate.add(gateLight);
  let pulse = 0;
  return {
    sun, hub,
    pulse() { pulse = 1; },
    update(dt, time, ms, won) {
      U.uT.value = time; planet.material.uniforms.uT.value = time; portalMat.uniforms.uT.value = time;
      core.rotation.y += dt * 0.8; core.rotation.x += dt * 0.3; hring.rotation.x = time * 0.9; hring.rotation.y = time * 0.5; hring2.rotation.y = -time * 1.3; hring2.rotation.x = Math.PI / 2;
      pulse = Math.max(0, pulse - dt * 3); core.scale.setScalar(1 + pulse * 0.25); hubLight.intensity = 3 + pulse * 6; glow.emissiveIntensity = 0.8 + pulse * 1.0;
      for (let i = 0; i < lights.length; i++) lights[i].material.emissiveIntensity += ((i < ms ? 2.2 + Math.sin(time * 3 + i) * 0.3 : 0) - lights[i].material.emissiveIntensity) * Math.min(1, dt * 3);
      portalMat.uniforms.uA.value += ((won ? 0.95 : ms >= MILESTONES.length - 1 ? 0.18 : 0) - portalMat.uniforms.uA.value) * Math.min(1, dt * 1.5);
      gateLight.intensity = portalMat.uniforms.uA.value * 40; gRing.rotation.z = won ? time * 0.4 : 0;
    }
  };
}
