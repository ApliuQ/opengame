// Neon mahjong parlour: felt table with neon rim, rainy night-city window, flickering signs, hanging lamp and the tile wall.
import * as THREE from 'three';

function canvasTex(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function sign(text, color, size) {
  const tex = canvasTex(512, 256, (g, w, h) => { g.font = `bold ${size}px "KaiTi","SimHei",serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = color; g.shadowBlur = 30; g.fillStyle = color; g.fillText(text, w / 2, h / 2); g.shadowBlur = 0; g.fillStyle = '#fff'; g.globalAlpha = 0.85; g.fillText(text, w / 2, h / 2); });
  return new THREE.Mesh(new THREE.PlaneGeometry(4, 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
}

export function buildTable(scene, quality, W, H, D) {
  scene.background = new THREE.Color(0x07040f); scene.fog = new THREE.Fog(0x07040f, 22, 48);
  scene.add(new THREE.HemisphereLight(0x8a6cff, 0x10060a, 0.55));
  const key = new THREE.SpotLight(0xffe2b8, 150, 30, 0.75, 0.5, 1.6); key.position.set(0, 13, 1.5); key.target.position.set(0, 0, 1.5);
  key.castShadow = quality !== 'low'; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; scene.add(key, key.target);
  const pink = new THREE.PointLight(0xff3aa8, 40, 26, 1.6); pink.position.set(-9, 5, -6);
  const cyan = new THREE.PointLight(0x2ae0ff, 40, 26, 1.6); cyan.position.set(9, 5, -6); scene.add(pink, cyan);

  const felt = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#0d5a52'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '120,255,220'},${Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } g.strokeStyle = 'rgba(160,255,230,.12)'; g.lineWidth = 6; g.strokeRect(40, 40, w - 80, h - 80); });
  felt.wrapS = felt.wrapT = THREE.RepeatWrapping; felt.repeat.set(2, 1.4);
  const TW = 19, TD = 13, TZ = 1;
  const top = new THREE.Mesh(new THREE.BoxGeometry(TW, 0.4, TD), new THREE.MeshStandardMaterial({ map: felt, roughness: 0.95 }));
  top.position.set(0, -0.2, TZ); top.receiveShadow = true; scene.add(top);
  const wood = new THREE.MeshStandardMaterial({ color: 0x3a1410, roughness: 0.45, metalness: 0.1 });
  const neon = new THREE.MeshBasicMaterial({ color: 0xff3aa8, toneMapped: false });
  for (const [x, z, w, d] of [[0, TZ - TD / 2 - 0.35, TW + 1.4, 0.7], [0, TZ + TD / 2 + 0.35, TW + 1.4, 0.7], [-TW / 2 - 0.35, TZ, 0.7, TD], [TW / 2 + 0.35, TZ, 0.7, TD]]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(w, 0.7, d), wood); r.position.set(x, 0.05, z); r.castShadow = r.receiveShadow = true; scene.add(r);
    const n = new THREE.Mesh(new THREE.BoxGeometry(w > d ? w : 0.08, 0.06, w > d ? 0.08 : d), neon); n.position.set(x, 0.42, z + (w > d ? (z < TZ ? 0.33 : -0.33) : 0)); if (w <= d) n.position.x += x < 0 ? 0.33 : -0.33; scene.add(n);
  }
  const legs = new THREE.Mesh(new THREE.BoxGeometry(TW - 2, 6, TD - 2), new THREE.MeshStandardMaterial({ color: 0x14080c, roughness: 0.8 })); legs.position.set(0, -3.4, TZ); scene.add(legs);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0x120a16, roughness: 0.3, metalness: 0.4 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -6.4; scene.add(floor);

  const city = canvasTex(1024, 512, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#0a0620'); s.addColorStop(0.6, '#2a0f3a'); s.addColorStop(1, '#5a1a4a'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { const bw = 20 + Math.random() * 60, bh = 80 + Math.random() * 330, x = Math.random() * w; g.fillStyle = `rgb(${10 + Math.random() * 12},${8 + Math.random() * 10},${24 + Math.random() * 20})`; g.fillRect(x, h - bh, bw, bh);
      for (let y = h - bh + 8; y < h - 6; y += 12) for (let xx = x + 4; xx < x + bw - 4; xx += 9) if (Math.random() < 0.35) { g.fillStyle = ['#ffcf6a', '#ff5ab8', '#5ae8ff', '#fff2c0'][Math.floor(Math.random() * 4)]; g.globalAlpha = 0.5 + Math.random() * 0.5; g.fillRect(xx, y, 4, 6); g.globalAlpha = 1; } }
  });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(56, 24), new THREE.MeshBasicMaterial({ map: city, fog: false })); win.position.set(0, 6, -20); scene.add(win);
  const mull = new THREE.MeshStandardMaterial({ color: 0x0c0810, roughness: 0.6 });
  for (let i = -3; i <= 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.4, 24, 0.4), mull); b.position.set(i * 8, 6, -19.6); scene.add(b); }
  const signs = [[sign('雀神', '#ff3aa8', 150), -11, 9, -17], [sign('麻雀館', '#2ae0ff', 110), 11, 10, -17], [sign('發', '#3aff8a', 170), 0, 13, -18.5]];
  for (const [m, x, y, z] of signs) { m.position.set(x, y, z); m.scale.setScalar(x ? 1.5 : 1.2); scene.add(m); }

  const shade = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.4, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x1a0c08, side: THREE.DoubleSide, roughness: 0.6, emissive: 0x3a1a08 }));
  shade.position.set(0, 12.6, 1.5); scene.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff0c0, toneMapped: false })); bulb.position.set(0, 12, 1.5); scene.add(bulb);

  const RN = quality === 'low' ? 300 : 900, rp = new Float32Array(RN * 3);
  for (let i = 0; i < RN; i++) { rp[i * 3] = (Math.random() - 0.5) * 56; rp[i * 3 + 1] = Math.random() * 24 - 6; rp[i * 3 + 2] = -19 + Math.random() * 0.6; }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.Points(rg, new THREE.PointsMaterial({ color: 0x9ad8ff, size: 0.08, transparent: true, opacity: 0.55, fog: false })); scene.add(rain);

  const WN = 136, WS = 0.58, wallMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(W * WS, D * WS, H * WS), new THREE.MeshPhysicalMaterial({ color: 0x1f8a5a, roughness: 0.3, clearcoat: 0.6 }), WN);
  wallMesh.castShadow = true; const m4 = new THREE.Matrix4(), WC = -1.4, R = 17 * W * WS * 1.04 / 2 + H * WS * 0.6; let k = 0;
  for (let side = 0; side < 4; side++) for (let s2 = 0; s2 < 17; s2++) for (let l = 0; l < 2; l++) {
    const a = (s2 - 8) * W * WS * 1.04, y = (D * WS) / 2 + l * D * WS, rot = side * Math.PI / 2;
    const lx = a, lz = R; m4.makeRotationY(rot); m4.setPosition(WC * 0 + Math.cos(rot) * lx + Math.sin(rot) * lz, y, WC - Math.sin(rot) * lx + Math.cos(rot) * lz); wallMesh.setMatrixAt(k++, m4);
  }
  wallMesh.instanceMatrix.needsUpdate = true; scene.add(wallMesh);
  return {
    setWall(n) { wallMesh.count = Math.max(0, Math.min(WN, n)); },
    update(dt, t) {
      for (let i = 0; i < RN; i++) { rp[i * 3 + 1] -= dt * 14; if (rp[i * 3 + 1] < -6) rp[i * 3 + 1] += 24; }
      rg.attributes.position.needsUpdate = true;
      signs[0][0].material.opacity = Math.sin(t * 23) > 0.96 ? 0.25 : 1;
      signs[1][0].material.opacity = 0.85 + Math.sin(t * 2) * 0.15;
      neon.color.setHSL(0.9 + Math.sin(t * 0.4) * 0.05, 1, 0.6);
      pink.intensity = 36 + Math.sin(t * 3) * 6; cyan.intensity = 36 + Math.cos(t * 2.4) * 6;
    }
  };
}
