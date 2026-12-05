// Procedural canvas textures: brick, concrete, dirt, wood, rusted metal, chalk wall-buy outlines and a starry night sky.
import * as THREE from 'three';

const rnd = (() => { let s = 1234567; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
function speckle(g, w, h, n, a, dark = true) { for (let i = 0; i < n; i++) { const v = dark ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${rnd() * a})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3); } }
export const TEX = {
  brick: () => canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#5a463c'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) for (let c = -1; c < 4; c++) { const x = c * 72 + (r % 2) * 36, y = r * 32, k = rnd(); g.fillStyle = `rgb(${96 + k * 40 | 0},${56 + k * 22 | 0},${46 + k * 16 | 0})`; g.fillRect(x + 3, y + 3, 66, 26); }
    speckle(g, w, h, 2500, 0.25); speckle(g, w, h, 600, 0.12, false);
    for (let i = 0; i < 6; i++) { const x = rnd() * w, gr = g.createLinearGradient(x, 0, x, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(10,6,4,.35)'); g.fillStyle = gr; g.fillRect(x, rnd() * 80, 6 + rnd() * 18, h); }
  }),
  concrete: () => canvas(256, 256, (g, w, h) => { g.fillStyle = '#6a6862'; g.fillRect(0, 0, w, h); speckle(g, w, h, 5000, 0.18); speckle(g, w, h, 1500, 0.1, false); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); for (let i = 0; i < 5; i++) { g.beginPath(); let x = rnd() * w, y = rnd() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 40; y += (rnd() - 0.5) * 40; g.lineTo(x, y); } g.lineWidth = 1; g.stroke(); } for (let i = 0; i < 4; i++) { g.fillStyle = `rgba(20,14,10,${0.1 + rnd() * 0.15})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 10 + rnd() * 30, 6 + rnd() * 20, rnd() * 3, 0, 7); g.fill(); } }),
  dirt: () => canvas(256, 256, (g, w, h) => { g.fillStyle = '#3a3428'; g.fillRect(0, 0, w, h); speckle(g, w, h, 7000, 0.3); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${90 + rnd() * 40 | 0},${80 + rnd() * 30 | 0},${50 | 0},${rnd() * 0.4})`; g.fillRect(rnd() * w, rnd() * h, 2, 6 + rnd() * 6); } }),
  wood: () => canvas(128, 128, (g, w, h) => { g.fillStyle = '#8a6a44'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 2) { g.fillStyle = `rgba(60,36,18,${rnd() * 0.25})`; g.fillRect(0, y, w, 1); } g.fillStyle = 'rgba(30,20,10,.6)'; g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3); g.fillStyle = '#2a2a2a'; g.fillRect(8, 56, 5, 5); g.fillRect(w - 13, 60, 5, 5); }),
  metal: (hue = '#4a5866') => canvas(128, 128, (g, w, h) => { g.fillStyle = hue; g.fillRect(0, 0, w, h); speckle(g, w, h, 1200, 0.25); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(110,50,20,${rnd() * 0.35})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 2 + rnd() * 8, 0, 7); g.fill(); } for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, 0, 2, h); } }),
  chalk: (title, cost) => canvas(512, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(245,240,220,.92)'; g.fillStyle = 'rgba(245,240,220,.95)'; g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round';
    const jit = (x) => x + (rnd() - 0.5) * 3; g.beginPath(); g.moveTo(jit(70), jit(70)); g.lineTo(jit(400), jit(70)); g.lineTo(jit(440), jit(88)); g.lineTo(jit(400), jit(108)); g.lineTo(jit(250), jit(108)); g.lineTo(jit(230), jit(150)); g.lineTo(jit(190), jit(150)); g.lineTo(jit(200), jit(108)); g.lineTo(jit(130), jit(108)); g.lineTo(jit(80), jit(150)); g.lineTo(jit(40), jit(140)); g.lineTo(jit(70), jit(70)); g.stroke();
    g.font = 'bold 50px "Microsoft YaHei", sans-serif'; g.textAlign = 'center'; g.fillText(title, w / 2, 210); g.font = 'bold 34px sans-serif'; g.fillText('$' + cost, w - 70, 50);
  }),
  label: (text, col) => canvas(256, 64, (g, w, h) => { g.fillStyle = col; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.font = 'bold 40px "Microsoft YaHei", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2); }),
  sky: () => canvas(64, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#02030a'); gr.addColorStop(0.55, '#0b1226'); gr.addColorStop(0.8, '#1d2238'); gr.addColorStop(1, '#2a2430'); g.fillStyle = gr; g.fillRect(0, 0, w, h); })
};
export function stars(n = 1500) {
  const p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2, y = 0.12 + rnd() * 0.88, r = Math.sqrt(1 - y * y); p.set([Math.cos(a) * r * 300, y * 300, Math.sin(a) * r * 300], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.3, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 }));
}
