// 特效：粒子池（火花/火焰/尘土/金光）、棍影拖尾、冲击环、危险预警圈。
import * as THREE from 'three';

export class Particles {
  constructor(scene, n = 5000) {
    this.n = n; this.i = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n);
    this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n); this.grav = new Float32Array(n); this.drag = new Float32Array(n); this.s0 = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { scale: { value: 600 } },
      vertexShader: 'attribute float size; attribute vec4 color; varying vec4 vC; uniform float scale; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec4 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)); gl_FragColor = vec4(vC.rgb * a * vC.a, a * vC.a); }'
    });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; scene.add(this.points);
    this.c = new THREE.Color();
  }
  spawn(x, y, z, vx, vy, vz, life, size, color, grav = 0, drag = 0) {
    const i = this.i; this.i = (this.i + 1) % this.n;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3);
    this.c.set(color); this.col.set([this.c.r, this.c.g, this.c.b, 1], i * 4);
    this.life[i] = this.max[i] = life; this.size[i] = this.s0[i] = size; this.grav[i] = grav; this.drag[i] = drag;
  }
  burst(x, y, z, n, o) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283, b = (Math.random() - 0.3) * Math.PI, sp = o.speed * (0.4 + Math.random() * 0.8);
      this.spawn(x, y, z, Math.cos(a) * Math.cos(b) * sp, Math.sin(b) * sp * (o.up || 1) + (o.lift || 0), Math.sin(a) * Math.cos(b) * sp,
        o.life * (0.6 + Math.random() * 0.6), o.size * (0.6 + Math.random() * 0.7), Array.isArray(o.color) ? o.color[k % o.color.length] : o.color, o.grav || 0, o.drag || 2);
    }
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { if (this.col[i * 4 + 3]) this.col[i * 4 + 3] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.max[i]);
      const d = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i * 3] *= d; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * d - this.grav[i] * dt; this.vel[i * 3 + 2] *= d;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.col[i * 4 + 3] = Math.min(1, k * 1.6);
      this.size[i] = this.s0[i] * (0.4 + 0.6 * k);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.size.needsUpdate = true;
  }
  sparks(x, y, z, n = 18, color = [0xffd27a, 0xff9a3a, 0xffffff]) { this.burst(x, y, z, n, { speed: 9, life: 0.35, size: 0.18, color, grav: 14, drag: 3 }); }
  blood(x, y, z, n = 10) { this.burst(x, y, z, n, { speed: 5, life: 0.5, size: 0.22, color: [0x9a1a10, 0x5a0a08], grav: 12, drag: 2 }); }
  dust(x, y, z, n = 14, s = 1) { this.burst(x, y + 0.2, z, n, { speed: 3.5 * s, up: 0.3, life: 0.9, size: 0.7 * s, color: [0x6a5a48, 0x4a4036], grav: -0.5, drag: 3 }); }
  gold(x, y, z, n = 40) { this.burst(x, y, z, n, { speed: 6, life: 0.9, size: 0.3, color: [0xffd75a, 0xffb020, 0xfff0b0], grav: -1, drag: 2.5 }); }
  heal(x, y, z) { for (let k = 0; k < 30; k++) this.spawn(x + (Math.random() - 0.5) * 1.2, y + Math.random() * 1.6, z + (Math.random() - 0.5) * 1.2, 0, 1.5 + Math.random(), 0, 1, 0.22, k % 2 ? 0x9affa0 : 0xe0ffb0, 0, 0.5); }
  fire(x, y, z, s = 1) {
    this.spawn(x + (Math.random() - 0.5) * 0.5 * s, y, z + (Math.random() - 0.5) * 0.5 * s, (Math.random() - 0.5) * 0.4, 1.8 * s + Math.random(), (Math.random() - 0.5) * 0.4, 0.5 + Math.random() * 0.3, 0.55 * s, Math.random() < 0.5 ? 0xff7a2a : 0xffb040, 0, 0.6);
    if (Math.random() < 0.15) this.spawn(x, y + 0.4 * s, z, (Math.random() - 0.5) * 1.5, 3 + Math.random() * 2, (Math.random() - 0.5) * 1.5, 1.4, 0.08, 0xffc060, -0.5, 0.3);
  }
}

// 棍影拖尾：记录兵器两端的历史位置，生成渐隐的条带
export class Trail {
  constructor(scene, len = 14, color = 0xffd890) {
    this.len = len; this.pts = [];
    const g = new THREE.BufferGeometry();
    this.p = new Float32Array(len * 2 * 3); this.a = new Float32Array(len * 2);
    const idx = [];
    for (let i = 0; i < len - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('alpha', new THREE.BufferAttribute(this.a, 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { color: { value: new THREE.Color(color) }, k: { value: 1 } },
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 color; uniform float k; varying float vA; void main(){ gl_FragColor = vec4(color * vA * k, vA * k); }' });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  update(on, tip, tail) {
    if (on) this.pts.unshift([tip.clone(), tail.clone()]); else if (this.pts.length) this.pts.pop();
    if (this.pts.length > this.len) this.pts.length = this.len;
    for (let i = 0; i < this.len; i++) {
      const q = this.pts[Math.min(i, this.pts.length - 1)];
      const k = this.pts.length > 1 ? 1 - i / (this.pts.length - 1 || 1) : 0;
      if (q) { this.p.set([q[0].x, q[0].y, q[0].z], i * 6); this.p.set([q[1].x, q[1].y, q[1].z], i * 6 + 3); }
      this.a[i * 2] = i < this.pts.length ? k * 0.85 : 0; this.a[i * 2 + 1] = i < this.pts.length ? k * 0.05 : 0;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.alpha.needsUpdate = true;
    this.mesh.visible = this.pts.length > 1;
  }
}

// 冲击环与预警圈
export class Rings {
  constructor(scene) { this.scene = scene; this.list = []; this.geo = new THREE.RingGeometry(0.85, 1, 48); this.geo.rotateX(-Math.PI / 2); }
  add(x, y, z, o) {
    const m = new THREE.MeshBasicMaterial({ color: o.color || 0xffc070, transparent: true, opacity: o.opacity || 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(this.geo, m); mesh.position.set(x, y + 0.08, z); this.scene.add(mesh);
    const r = Object.assign({ mesh, t: 0, life: 0.5, r0: 0.5, r1: 5 }, o); this.list.push(r); return r;
  }
  update(dt) {
    for (const r of this.list) {
      r.t += dt; const k = Math.min(1, r.t / r.life);
      const rad = r.follow ? r.follow() : r.r0 + (r.r1 - r.r0) * (1 - (1 - k) * (1 - k));
      r.mesh.scale.setScalar(rad);
      r.mesh.material.opacity = r.warn ? 0.35 + 0.45 * Math.abs(Math.sin(r.t * 12)) : (1 - k) * (r.opacity || 0.9);
      if (k >= 1 && !r.keep) { this.scene.remove(r.mesh); r.mesh.material.dispose(); r.dead = true; }
    }
    this.list = this.list.filter((r) => !r.dead);
  }
}
