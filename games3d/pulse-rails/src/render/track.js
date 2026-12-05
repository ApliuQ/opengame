// Note highway: four glowing lanes running into space, instanced note gems and hold trails, receptors at the judgement line and hit bursts.
import * as THREE from 'three';
import { LANES } from '../sim/data.js';

export const LANE_W = 1.6, LANE_COL = [0x40e0ff, 0xff50c8, 0xffd040, 0x60ff90], KEYS = ['D', 'F', 'J', 'K'];
export const laneX = (l) => (l - (LANES - 1) / 2) * LANE_W;
export class Track {
  constructor(scene, quality) {
    this.scene = scene; this.speed = 18; this.len = 120;
    const floorMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uBeat: { value: 0 }, uOd: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uT; uniform float uBeat; uniform float uOd; varying vec2 vUv;
        void main(){ float x = vUv.x * 4.0; float lane = abs(fract(x) - 0.5); float edge = smoothstep(0.47, 0.5, lane);
          float z = vUv.y * 120.0 + uT; float grid = smoothstep(0.92, 1.0, fract(z / 4.0)) * 0.5;
          float fade = smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
          vec3 base = mix(vec3(0.02,0.03,0.09), vec3(0.12,0.02,0.1), uOd); vec3 lineC = mix(vec3(0.3,0.6,1.0), vec3(1.0,0.4,0.8), uOd);
          vec3 c = base + lineC * (edge * 0.9 + grid * (0.25 + uBeat * 0.5));
          gl_FragColor = vec4(c, (0.78 + edge * 0.2) * fade); }` });
    this.floorU = floorMat.uniforms;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W * LANES, this.len), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -this.len / 2 + 6); scene.add(floor);
    const railGeo = new THREE.BoxGeometry(0.08, 0.08, this.len); this.rails = [];
    for (let i = 0; i <= LANES; i++) { const m = new THREE.Mesh(railGeo, new THREE.MeshBasicMaterial({ color: i === 0 || i === LANES ? 0x80a0ff : 0x405080, toneMapped: false })); m.position.set((i - LANES / 2) * LANE_W, 0.04, -this.len / 2 + 6); scene.add(m); this.rails.push(m); }
    const line = new THREE.Mesh(new THREE.BoxGeometry(LANE_W * LANES + 0.4, 0.06, 0.12), new THREE.MeshBasicMaterial({ color: 0x6a90d0, toneMapped: false })); line.position.set(0, 0.05, 0); scene.add(line); this.line = line;
    this.recs = []; this.flash = [0, 0, 0, 0];
    for (let l = 0; l < LANES; l++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 8, 32), new THREE.MeshBasicMaterial({ color: LANE_COL[l], toneMapped: false, transparent: true, opacity: 0.55 }));
      r.rotation.x = -Math.PI / 2; r.position.set(laneX(l), 0.06, 0); scene.add(r);
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W * 0.9, 14), new THREE.MeshBasicMaterial({ color: LANE_COL[l], transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      beam.rotation.x = -Math.PI / 2; beam.position.set(laneX(l), 0.03, -7); scene.add(beam); this.recs.push({ r, beam });
    }
    const gem = new THREE.OctahedronGeometry(0.5, 0); gem.scale(1.25, 0.45, 0.7);
    this.gems = new THREE.InstancedMesh(gem, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.2, toneMapped: false }), 256);
    this.gems.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(256 * 3), 3); this.gems.frustumCulled = false; scene.add(this.gems);
    const tail = new THREE.BoxGeometry(0.5, 0.08, 1); tail.translate(0, 0, -0.5);
    this.tails = new THREE.InstancedMesh(tail, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, toneMapped: false }), 64);
    this.tails.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(64 * 3), 3); this.tails.frustumCulled = false; scene.add(this.tails);
    this.m4 = new THREE.Matrix4(); this.c = new THREE.Color(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3();
    this.bursts = []; this.sparkGeo = new THREE.BufferGeometry();
    const N = 600; this.spark = { pos: new Float32Array(N * 3), vel: new Float32Array(N * 3), life: new Float32Array(N), col: new Float32Array(N * 3), i: 0, N };
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.spark.pos, 3)); this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(this.spark.col, 3));
    this.sparks = new THREE.Points(this.sparkGeo, new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); this.sparks.frustumCulled = false; scene.add(this.sparks);
  }
  burst(lane, j) {
    const S = this.spark, n = j === 'perfect' ? 30 : j === 'great' ? 20 : 12; this.c.setHex(j === 'perfect' ? 0xffffff : LANE_COL[lane]); this.flash[lane] = 1;
    for (let k = 0; k < n; k++) {
      const i = S.i = (S.i + 1) % S.N, a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 5;
      S.pos.set([laneX(lane), 0.25, 0], i * 3); S.vel.set([Math.cos(a) * sp * 0.6, 2 + Math.random() * 5, Math.sin(a) * sp * 0.4], i * 3); S.life[i] = 0.5 + Math.random() * 0.4;
      const m = Math.random() < 0.5 ? 1 : 0.6; S.col.set([this.c.r * m, this.c.g * m, this.c.b * m], i * 3);
    }
  }
  update(dt, sim, t, pressed, beat, od) {
    this.floorU.uT.value = t * this.speed; this.floorU.uBeat.value = beat; this.floorU.uOd.value += ((od ? 1 : 0) - this.floorU.uOd.value) * Math.min(1, dt * 4);
    let gi = 0, ti = 0; const far = this.len - 8;
    if (sim) {
      const N = sim.notes;
      for (let i = Math.max(0, sim.next - 8); i < N.length; i++) {
        const n = N[i], dz = (n.t - t) * this.speed; if (dz > far) break;
        if (n.state !== 0 && n.state !== 3) continue;
        const z = n.state === 3 ? 0 : -dz, x = laneX(n.lane);
        if (n.len > 0 && ti < 64) {
          const zEnd = -(n.t + n.len - t) * this.speed, L = Math.max(0.01, z - zEnd);
          this.m4.compose(this.v.set(x, 0.05, z), this.q.identity(), this.s.set(n.state === 3 ? 1.3 : 1, 1, L)); this.tails.setMatrixAt(ti, this.m4); this.c.setHex(LANE_COL[n.lane]); this.tails.setColorAt(ti++, this.c);
        }
        if (n.state === 0 && z < 2.5 && gi < 256) {
          const near = Math.max(0, 1 - Math.abs(z) / 6), sc = 1 + near * 0.15; this.q.setFromAxisAngle(this.v.set(0, 0, 1), 0);
          this.m4.compose(this.v.set(x, 0.3, z), this.q, this.s.set(sc, sc, sc)); this.gems.setMatrixAt(gi, this.m4); this.c.setHex(LANE_COL[n.lane]); if (n.len > 0) this.c.lerp(new THREE.Color(0xffffff), 0.35); this.gems.setColorAt(gi++, this.c);
        }
      }
    }
    this.gems.count = gi; this.tails.count = ti; this.gems.instanceMatrix.needsUpdate = true; this.tails.instanceMatrix.needsUpdate = true;
    if (this.gems.instanceColor) this.gems.instanceColor.needsUpdate = true; if (this.tails.instanceColor) this.tails.instanceColor.needsUpdate = true;
    for (let l = 0; l < LANES; l++) {
      const f = this.flash[l] = Math.max(0, this.flash[l] - dt * 4), p = pressed[l] ? 1 : 0, R = this.recs[l];
      R.r.scale.setScalar(1 + f * 0.35 + p * 0.08); R.r.material.opacity = 0.5 + Math.max(f, p * 0.5) * 0.5; R.beam.material.opacity = p * 0.18 + f * 0.25;
    }
    this.line.scale.y = 1 + beat * 0.8;
    const S = this.spark;
    for (let i = 0; i < S.N; i++) { if (S.life[i] <= 0) { S.pos[i * 3 + 1] = -100; continue; } S.life[i] -= dt; S.vel[i * 3 + 1] -= 9 * dt; for (let k = 0; k < 3; k++) S.pos[i * 3 + k] += S.vel[i * 3 + k] * dt; }
    this.sparkGeo.attributes.position.needsUpdate = true; this.sparkGeo.attributes.color.needsUpdate = true;
  }
}
