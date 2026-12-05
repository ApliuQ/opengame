// Player trawler (hull, wheelhouse, crane, mast lamp), foam wake particles, fishing line and the night stalker.
import * as THREE from 'three';

export function makeBoat(scene) {
  const g = new THREE.Group();
  const s = new THREE.Shape(); s.moveTo(0, 3.4); s.quadraticCurveTo(1.6, 1.8, 1.5, -1.6); s.lineTo(1.3, -2.6); s.lineTo(-1.3, -2.6); s.lineTo(-1.5, -1.6); s.quadraticCurveTo(-1.6, 1.8, 0, 3.4);
  const hullGeo = new THREE.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.15, bevelSegments: 2, curveSegments: 16 });
  hullGeo.rotateX(Math.PI / 2); hullGeo.translate(0, 0.9, 0);
  const red = new THREE.MeshStandardMaterial({ color: 0x8a2a1e, roughness: 0.6 }), white = new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.5 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.8 }), dark = new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 0.5, metalness: 0.4 });
  const hull = new THREE.Mesh(hullGeo, red); hull.castShadow = true; g.add(hull);
  const deck = new THREE.Mesh(new THREE.ShapeGeometry(s), wood); deck.rotation.x = -Math.PI / 2; deck.position.y = 0.92; deck.scale.setScalar(0.92); g.add(deck);
  const stripe = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: false, curveSegments: 16 }), white); stripe.geometry.rotateX(Math.PI / 2); stripe.position.y = 0.75; stripe.scale.set(1.02, 1, 1.02); g.add(stripe);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2, 1.5, 1.7), white); cab.position.set(0, 1.7, -0.9); cab.castShadow = true; g.add(cab);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.15, 2), dark); roof.position.set(0, 2.5, -0.9); g.add(roof);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 0.05), new THREE.MeshStandardMaterial({ color: 0x223344, emissive: 0xffb860, emissiveIntensity: 0.4, roughness: 0.1 })); glass.position.set(0, 1.95, -0.04); g.add(glass);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.4), dark); mast.position.set(0, 4.1, -1.2); g.add(mast);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd890, toneMapped: false })); bulb.position.set(0, 5.8, -1.2); g.add(bulb);
  const lamp = new THREE.PointLight(0xffc878, 30, 34, 1.5); lamp.position.copy(bulb.position); g.add(lamp);
  const spot = new THREE.SpotLight(0xffe0b0, 0, 60, 0.45, 0.6, 1.2); spot.position.set(0, 2.6, 0.2); spot.target.position.set(0, 0, 18); g.add(spot, spot.target);
  const crane = new THREE.Group(); crane.position.set(0.9, 1, 1.2); g.add(crane);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 3.2), new THREE.MeshStandardMaterial({ color: 0xd8a020, roughness: 0.5 })); arm.position.set(0, 1.4, 1); arm.rotation.x = -0.6; crane.add(arm);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.2), dark); post.position.y = 0.6; crane.add(post);
  for (const x of [-1.5, 1.5]) { const tire = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.12, 8, 16), dark); tire.position.set(x, 0.8, 0.2); tire.rotation.y = Math.PI / 2; g.add(tire); }
  const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 })); line.frustumCulled = false; line.visible = false; scene.add(line);
  const bob = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3a2a, toneMapped: false })); bob.visible = false; scene.add(bob);
  scene.add(g);

  const WN = 420, wp = new Float32Array(WN * 3), wl = new Float32Array(WN), wv = new Float32Array(WN * 3); let wi = 0;
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(wp, 3));
  const dot = document.createElement('canvas'); dot.width = dot.height = 32; const dc = dot.getContext('2d'), gr = dc.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); dc.fillStyle = gr; dc.fillRect(0, 0, 32, 32);
  const wake = new THREE.Points(wg, new THREE.PointsMaterial({ color: 0xe8f6ff, size: 1.6, map: new THREE.CanvasTexture(dot), transparent: true, opacity: 0.55, depthWrite: false })); wake.frustumCulled = false; scene.add(wake);
  for (let i = 0; i < WN; i++) wp[i * 3 + 1] = -99;
  return {
    g, lamp, spot, line, bob,
    update(dt, b, y, roll, pitch, fishing, cast, night, lampLv) {
      g.position.set(b.x, y - 0.35, b.z); g.rotation.set(pitch, b.h, roll, 'YXZ');
      lamp.intensity = (night ? 40 : 0) * (0.7 + lampLv * 0.3); lamp.distance = 30 + lampLv * 10; spot.intensity = night ? 90 + lampLv * 50 : 0;
      crane.rotation.y = fishing ? Math.sin(performance.now() / 900) * 0.15 + 0.6 : 0;
      line.visible = bob.visible = !!fishing;
      if (fishing) { const tip = new THREE.Vector3(0.9, 3.3, 3.6).applyMatrix4(g.matrixWorld); const p = lineGeo.attributes.position; p.setXYZ(0, tip.x, tip.y, tip.z); p.setXYZ(1, cast.x, cast.y, cast.z); p.needsUpdate = true; bob.position.copy(cast); }
      const sp = Math.abs(b.v);
      for (let k = 0; k < Math.min(6, sp * 0.6); k++) {
        const side = k % 2 ? 1 : -1, back = -2.4 - Math.random() * 0.8, cx = b.x + Math.sin(b.h) * back + Math.cos(b.h) * side * 1.2, cz = b.z + Math.cos(b.h) * back - Math.sin(b.h) * side * 1.2;
        wp[wi * 3] = cx; wp[wi * 3 + 1] = y + 0.05; wp[wi * 3 + 2] = cz; wl[wi] = 1.6 + Math.random(); const sp2 = 0.8 + Math.random() * 1.6; wv[wi * 3] = Math.cos(b.h) * side * sp2; wv[wi * 3 + 2] = -Math.sin(b.h) * side * sp2; wi = (wi + 1) % WN;
      }
      for (let i = 0; i < WN; i++) { if (wl[i] <= 0) continue; wl[i] -= dt; wp[i * 3] += wv[i * 3] * dt; wp[i * 3 + 2] += wv[i * 3 + 2] * dt; if (wl[i] <= 0) wp[i * 3 + 1] = -99; }
      wg.attributes.position.needsUpdate = true;
    }
  };
}

export function makeStalker(scene) {
  const g = new THREE.Group(), skin = new THREE.MeshStandardMaterial({ color: 0x0a0d12, roughness: 0.35, metalness: 0.2 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(4, 24, 16), skin); head.scale.set(1, 0.7, 1.4); g.add(head);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3a1a, toneMapped: false });
  for (const x of [-1.6, 1.6]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), eyeMat); e.position.set(x, 1.2, 4.6); g.add(e); }
  const tents = [];
  for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.7, 9, 8), skin); t.position.set((i - 2.5) * 1.6, 2, 3); t.rotation.x = 0.7; g.add(t); tents.push(t); }
  const glow = new THREE.PointLight(0xff3a1a, 0, 40, 1.4); glow.position.set(0, 2, 5); g.add(glow);
  g.visible = false; scene.add(g);
  let k = 0;
  return {
    g,
    update(dt, b, warn, attack, time) {
      const target = attack > 0 ? 1 : warn ? 0.55 : 0; k += (target - k) * Math.min(1, dt * (target > k ? 2.5 : 0.8));
      g.visible = k > 0.02;
      if (!g.visible) return;
      const ang = b.h + 0.45, dist = 32 - k * 16;
      g.position.set(b.x + Math.sin(ang) * dist, -4.8 + k * 7.5 + Math.sin(time * 1.3) * 0.4, b.z + Math.cos(ang) * dist);
      g.lookAt(b.x, g.position.y, b.z);
      tents.forEach((t, i) => (t.rotation.x = 0.5 + Math.sin(time * 2 + i) * 0.35));
      glow.intensity = k * 60; eyeMat.color.setRGB(1, 0.2 + 0.2 * Math.sin(time * 8), 0.1);
    }
  };
}
