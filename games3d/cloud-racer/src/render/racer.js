// Racer model: a rider standing on a somersault cloud, with a coloured cape and a boost flame trail.
import * as THREE from 'three';
const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.7, flatShading: true }, o));

export function makeRacer(color, isPlayer) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const cloudMat = std(0xffffff, { emissive: isPlayer ? 0xffe6a0 : 0xdde8ff, emissiveIntensity: 0.35, roughness: 1 });
  const puff = new THREE.IcosahedronGeometry(1, 1), cloud = new THREE.Group();
  [[0, 0, 0, 1.3], [0.9, 0.1, 0.5, 0.9], [-0.9, 0.1, 0.4, 0.95], [0.3, -0.1, 1.4, 0.8], [-0.4, 0, 1.9, 0.6], [0.1, 0.1, -1.1, 0.9]].forEach(([x, y, z, s]) => {
    const m = new THREE.Mesh(puff, cloudMat); m.position.set(x, y, z); m.scale.set(s, s * 0.55, s); m.castShadow = isPlayer; cloud.add(m);
  });
  body.add(cloud);
  const skin = std(isPlayer ? 0xc88a50 : 0xf0c8a0), cloth = std(color), dark = std(0x2a2020), gold = std(0xffc840, { metalness: 0.7, roughness: 0.3, emissive: 0x402000 });
  const rider = new THREE.Group(); rider.position.y = 0.7; body.add(rider);
  const add = (geo, mat, x, y, z, p = rider) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = isPlayer; p.add(m); return m; };
  add(new THREE.CylinderGeometry(0.16, 0.18, 0.8, 6), dark, -0.2, 0.4, 0); add(new THREE.CylinderGeometry(0.16, 0.18, 0.8, 6), dark, 0.2, 0.4, 0);
  add(new THREE.BoxGeometry(0.75, 0.85, 0.45), cloth, 0, 1.2, 0);
  add(new THREE.SphereGeometry(0.34, 10, 8), skin, 0, 1.9, 0);
  add(new THREE.TorusGeometry(0.33, 0.05, 6, 16), gold, 0, 2.02, 0).rotation.x = Math.PI / 2;
  const armL = add(new THREE.CylinderGeometry(0.1, 0.1, 0.75, 6), cloth, -0.5, 1.25, -0.1), armR = add(new THREE.CylinderGeometry(0.1, 0.1, 0.75, 6), cloth, 0.5, 1.25, -0.1);
  armL.rotation.x = armR.rotation.x = -0.9;
  const staff = add(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), gold, 0.55, 1.1, -0.4); staff.rotation.z = Math.PI / 2.4;
  const capeGeo = new THREE.PlaneGeometry(0.8, 1.3, 1, 6); capeGeo.translate(0, -0.65, 0);
  const cape = new THREE.Mesh(capeGeo, std(color, { side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.15 })); cape.position.set(0, 1.6, 0.26); rider.add(cape);
  const flameMat = new THREE.MeshBasicMaterial({ color: isPlayer ? 0xffb040 : color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.9, 5, 10, 1, true), flameMat); flame.rotation.x = Math.PI / 2; flame.position.z = 3.2; body.add(flame);
  root.rotation.order = 'YXZ';
  return {
    root,
    update(dt, time, r, speedK) {
      body.position.y = Math.sin(time * 3 + r.id) * 0.15;
      body.rotation.z += ((-r.vx * 0.05) - body.rotation.z) * Math.min(1, dt * 6);
      body.rotation.x += ((r.vy * 0.03) - body.rotation.x) * Math.min(1, dt * 6);
      rider.rotation.x = -0.15 - speedK * 0.25 + (r.stun > 0 ? Math.sin(time * 30) * 0.3 : 0);
      cape.rotation.x = 0.6 + speedK * 0.7 + Math.sin(time * 14 + r.id) * 0.08;
      flameMat.opacity += ((r.boosting ? 0.8 : r.draft > 0.4 ? 0.25 : 0) - flameMat.opacity) * Math.min(1, dt * 8);
      flame.scale.set(1, 1, 0.8 + Math.sin(time * 40) * 0.15 + (r.boosting ? 0.6 : 0));
    }
  };
}
