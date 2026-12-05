// Hex Hamlet HUD: score, tiles left, quest list, tile tray (current + upcoming drawn as 2D hexes), placement preview label, floating score pops and quest tags.
import { UI as MenuUI } from '../../staff-legend/src/ui.js';
import { TER } from './sim/sim.js';

const HEX = { g: '#86c454', f: '#4f9440', w: '#d8b84a', h: '#c8a070', r: '#3a98d8', t: '#9a8a70' };
export const QCOL = { f: '#3f8a3c', w: '#c8a030', h: '#c8703a', r: '#3a90d0', t: '#7a6a5a' };
export function drawHex(c, e, size, quest) {
  const ctx = c.getContext('2d'), W = c.width, cx = W / 2, cy = c.height / 2; ctx.clearRect(0, 0, W, c.height);
  const pt = (i, s) => { const a = (-i * Math.PI) / 3 + (s * Math.PI) / 6; return [cx + Math.cos(a) * size, cy + Math.sin(a) * size]; };
  for (let i = 0; i < 6; i++) {
    const [x1, y1] = pt(i, -1), [x2, y2] = pt(i, 1); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.closePath(); ctx.fillStyle = HEX[e[i]]; ctx.fill();
    if (e[i] === 'r' || e[i] === 't') { const a = (-i * Math.PI) / 3; ctx.strokeStyle = e[i] === 'r' ? '#bfe6ff' : '#4a4038'; ctx.lineWidth = size * 0.12; ctx.setLineDash(e[i] === 't' ? [size * 0.08, size * 0.06] : []); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * size * 0.85, cy + Math.sin(a) * size * 0.85); ctx.stroke(); ctx.setLineDash([]); }
  }
  ctx.beginPath(); for (let i = 0; i < 6; i++) { const [x, y] = pt(i, 1); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.closePath(); ctx.strokeStyle = quest ? QCOL[quest] : 'rgba(80,60,30,.55)'; ctx.lineWidth = quest ? 5 : 2; ctx.stroke();
}
export class HexUI {
  constructor(root) {
    const hud = document.createElement('div'); hud.className = 'hud'; root.appendChild(hud);
    hud.innerHTML = `<div class="score card"><span>得分</span><b>0</b></div><div class="left card">剩余地块<b>0</b></div>
      <div class="quests card"><h3>任务</h3><div class="ql"></div></div>
      <div class="tray card"><div><div class="cur"><canvas class="c0" width="150" height="150"></canvas></div><div class="hint">右键 / R 旋转</div></div><canvas class="c1" width="80" height="80"></canvas><canvas class="c2" width="80" height="80"></canvas></div>
      <div class="pv"></div><div class="tags"></div><div class="pops"></div><div class="toast card"></div><div class="center"></div><div class="fps"></div>`;
    const q = (s) => hud.querySelector(s);
    this.el = { hud, score: q('.score b'), left: q('.left'), leftB: q('.left b'), ql: q('.ql'), cur: q('.cur'), c: [q('.c0'), q('.c1'), q('.c2')], pv: q('.pv'), tags: q('.tags'), pops: q('.pops'), toast: q('.toast'), center: q('.center'), fps: q('.fps') };
    const mroot = document.createElement('div'); mroot.className = 'mroot'; root.appendChild(mroot); this.menu = new MenuUI(mroot);
    this.sig = ''; this.toastT = 0; this.centerT = 0; this.shown = 0; this.popList = [];
  }
  showHud(on) { this.el.hud.style.opacity = on ? 1 : 0; }
  toast(t, d = 2.2) { this.el.toast.textContent = t; this.el.toast.style.opacity = 1; this.toastT = d; }
  center(t, d = 1.6) { this.el.center.textContent = t; this.el.center.style.opacity = 1; this.centerT = d; }
  pop(x, y, text, color = '#fff') { const d = document.createElement('div'); d.className = 'pop'; d.textContent = text; d.style.color = color; this.el.pops.appendChild(d); this.popList.push({ d, x, y, t: 0 }); }
  preview(x, y, text) { const p = this.el.pv; if (text == null) { p.style.opacity = 0; return; } p.textContent = text; p.style.left = x + 'px'; p.style.top = y + 'px'; p.style.opacity = 1; }
  tags(list) { this.el.tags.innerHTML = list.map((t) => `<div class="qtag" style="left:${t.x}px;top:${t.y}px;background:${QCOL[t.ter]}">${TER[t.ter].name} ${t.size}/${t.target}</div>`).join(''); }
  update(dt, s) {
    const e = this.el;
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) e.toast.style.opacity = 0;
    if (this.centerT > 0 && (this.centerT -= dt) <= 0) e.center.style.opacity = 0;
    for (let i = this.popList.length - 1; i >= 0; i--) { const p = this.popList[i]; p.t += dt; p.d.style.left = p.x + 'px'; p.d.style.top = p.y - p.t * 50 + 'px'; p.d.style.opacity = Math.min(1, 2.4 - p.t * 2); if (p.t > 1.2) { p.d.remove(); this.popList.splice(i, 1); } }
    this.shown += (s.score - this.shown) * Math.min(1, dt * 8); if (Math.abs(s.score - this.shown) < 1) this.shown = s.score; e.score.textContent = Math.round(this.shown);
    const sig = [s.left, s.cur && s.cur.e.join(''), s.cur && s.cur.quest, s.queue.map((t) => t.e.join('') + (t.quest || '')).join(), s.quests.map((q) => q.size + '/' + q.target + q.done).join()].join('|');
    if (sig === this.sig) return; this.sig = sig;
    e.leftB.textContent = s.left; e.left.classList.toggle('low', s.left <= 5);
    if (s.cur) drawHex(e.c[0], s.cur.e, 62, s.cur.quest); else e.c[0].getContext('2d').clearRect(0, 0, 150, 150);
    const old = e.cur.querySelector('.qt'); if (old) old.remove();
    if (s.cur && s.cur.quest) { const t = document.createElement('div'); t.className = 'qt'; t.textContent = TER[s.cur.quest].name + '任务'; e.cur.appendChild(t); }
    for (let k = 0; k < 2; k++) { const t = s.queue[k]; if (t && s.left > k + 1) drawHex(e.c[k + 1], t.e, 32, t.quest); else e.c[k + 1].getContext('2d').clearRect(0, 0, 80, 80); }
    const act = s.quests.filter((q) => !q.done).concat(s.quests.filter((q) => q.done).slice(-2));
    e.ql.innerHTML = act.length ? act.map((q) => `<div class="q ${q.done ? 'done' : ''}"><i style="background:${QCOL[q.ter]}"></i>${TER[q.ter].name}<div class="bar"><s style="width:${Math.min(100, (q.size / q.target) * 100)}%"></s></div><em>${q.done ? '完成' : q.size + '/' + q.target}</em></div>`).join('') : '<div class="qempty">放下带彩色边框的地块会开启任务</div>';
  }
}
