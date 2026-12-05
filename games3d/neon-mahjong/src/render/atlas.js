// Procedural mahjong tile-face atlas drawn on a canvas (9 columns x 4 rows: man, pin, sou, honors).
import * as THREE from 'three';

export const CW = 128, CH = 172;
const DIG = '一二三四五六七八九';
const POS = [null, [[.5, .5]], [[.5, .27], [.5, .73]], [[.25, .2], [.5, .5], [.75, .8]], [[.3, .27], [.7, .27], [.3, .73], [.7, .73]],
  [[.28, .22], [.72, .22], [.5, .5], [.28, .78], [.72, .78]], [[.3, .2], [.7, .2], [.3, .5], [.7, .5], [.3, .8], [.7, .8]],
  [[.22, .14], [.5, .25], [.78, .36], [.3, .6], [.7, .6], [.3, .85], [.7, .85]],
  [[.3, .15], [.7, .15], [.3, .38], [.7, .38], [.3, .62], [.7, .62], [.3, .85], [.7, .85]],
  [[.22, .18], [.5, .18], [.78, .18], [.22, .5], [.5, .5], [.78, .5], [.22, .82], [.5, .82], [.78, .82]]];
const HON = { E: ['東', '#16213a'], S: ['南', '#16213a'], W: ['西', '#16213a'], N: ['北', '#16213a'], C: ['中', '#c8202a'], F: ['發', '#15803d'] };
const FONT = '"KaiTi","STKaiti","SimSun","Songti SC",serif';

function face(g, x, y) {
  const grd = g.createLinearGradient(x, y, x, y + CH); grd.addColorStop(0, '#fffaf0'); grd.addColorStop(1, '#ece2c8');
  g.fillStyle = grd; g.fillRect(x, y, CW, CH);
  g.strokeStyle = 'rgba(120,100,60,.25)'; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, CW - 10, CH - 10);
}
function dot(g, cx, cy, r, col) {
  g.fillStyle = col; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(cx, cy, r * 0.72, 0, 7); g.fill();
  g.fillStyle = col; g.beginPath(); g.arc(cx, cy, r * 0.5, 0, 7); g.fill();
  g.fillStyle = '#c8202a'; g.beginPath(); g.arc(cx, cy, r * 0.22, 0, 7); g.fill();
}
function stick(g, cx, cy, h, col) {
  const w = 13; g.fillStyle = col; g.beginPath(); g.roundRect(cx - w / 2, cy - h / 2, w, h, 6); g.fill();
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(cx - 2, cy - h / 2 + 4, 3, h - 8);
  g.fillStyle = 'rgba(0,40,10,.55)'; g.fillRect(cx - w / 2, cy - 2, w, 4);
}
function draw(g, suit, rank, x, y) {
  face(g, x, y);
  const ix = x + 14, iy = y + 16, iw = CW - 28, ih = CH - 32;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (suit === 'm') {
    g.fillStyle = '#16213a'; g.font = `bold 58px ${FONT}`; g.fillText(DIG[rank - 1], x + CW / 2, y + 52);
    g.fillStyle = '#c8202a'; g.font = `bold 66px ${FONT}`; g.fillText('萬', x + CW / 2, y + 122);
  } else if (suit === 'p') {
    const r = rank === 1 ? 40 : rank <= 3 ? 20 : rank <= 6 ? 17 : 14;
    POS[rank].forEach(([u, v], i) => dot(g, ix + u * iw, iy + v * ih, r, rank === 1 ? '#1f5fbf' : ['#1f5fbf', '#15803d', '#c8202a'][(i + rank) % 3]));
  } else if (suit === 's') {
    if (rank === 1) {
      g.fillStyle = '#15803d'; g.beginPath(); g.ellipse(x + CW / 2, y + 96, 30, 40, 0, 0, 7); g.fill();
      g.fillStyle = '#c8202a'; g.beginPath(); g.moveTo(x + CW / 2 - 8, y + 46); g.lineTo(x + CW / 2 + 22, y + 34); g.lineTo(x + CW / 2 + 6, y + 64); g.fill();
      g.fillStyle = '#1f5fbf'; g.beginPath(); g.arc(x + CW / 2 + 4, y + 58, 14, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x + CW / 2 + 8, y + 54, 4, 0, 7); g.fill();
      g.strokeStyle = '#c8202a'; g.lineWidth = 6; g.beginPath(); g.moveTo(x + CW / 2, y + 130); g.lineTo(x + CW / 2 - 18, y + 150); g.moveTo(x + CW / 2, y + 130); g.lineTo(x + CW / 2 + 18, y + 150); g.stroke();
    } else {
      const h = rank <= 3 ? 52 : rank <= 6 ? 40 : 30;
      POS[rank].forEach(([u, v], i) => stick(g, ix + u * iw, iy + v * ih, h, (rank === 5 || rank === 9) && i === Math.floor(rank / 2) ? '#c8202a' : '#15803d'));
    }
  } else if (rank === 'P') {
    g.strokeStyle = '#1f5fbf'; g.lineWidth = 7; g.strokeRect(x + 26, y + 30, CW - 52, CH - 60);
    g.lineWidth = 2; g.strokeRect(x + 34, y + 38, CW - 68, CH - 76);
  } else {
    const [ch, col] = HON[rank]; g.fillStyle = col; g.font = `bold 92px ${FONT}`; g.fillText(ch, x + CW / 2, y + CH / 2 + 4);
  }
}
export function makeAtlas(renderer) {
  const c = document.createElement('canvas'); c.width = CW * 9; c.height = CH * 4;
  const g = c.getContext('2d');
  for (let r = 1; r <= 9; r++) ['m', 'p', 's'].forEach((s, row) => draw(g, s, r, (r - 1) * CW, row * CH));
  'ESWNCFP'.split('').forEach((h, i) => draw(g, 'z', h, i * CW, 3 * CH));
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const cell = (suit, rank) => (suit === 'z' ? ['ESWNCFP'.indexOf(rank), 3] : [rank - 1, 'mps'.indexOf(suit)]);
  return {
    tex, canvas: c,
    uv(suit, rank) { const [cx, cy] = cell(suit, rank); return [cx / 9, 1 - (cy + 1) / 4, (cx + 1) / 9, 1 - cy / 4]; }
  };
}
