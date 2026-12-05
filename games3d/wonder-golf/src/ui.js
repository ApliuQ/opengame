// Wonder Golf HUD: hole banner, player list with strokes and score to par, power meter, toasts, big call-outs and the scorecard table.
import { UI as MenuUI } from '../../staff-legend/src/ui.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
export const toParText = (d) => (d === 0 ? 'E' : d > 0 ? '+' + d : String(d));
export function callout(strokes, par, picked) {
  if (picked) return '捡球';
  if (strokes === 1) return '一杆进洞！'; const d = strokes - par;
  return d <= -3 ? '信天翁！' : d === -2 ? '老鹰球！' : d === -1 ? '小鸟球！' : d === 0 ? '标准杆' : d === 1 ? '柏忌' : d === 2 ? '双柏忌' : `+${d}`;
}
export function scorecard(g) {
  const hs = g.holes, cell = (s, par) => (s == null ? '<td>·</td>' : `<td class="${s < par ? 'under' : s > par ? 'over' : ''}">${s}</td>`);
  let h = '<table class="card"><tr><th>洞</th>' + hs.map((_, i) => `<th>${g.ids[i] + 1}</th>`).join('') + '<th>总</th></tr><tr><th>标准杆</th>' + hs.map((x) => `<td>${x.par}</td>`).join('') + `<td>${hs.reduce((a, x) => a + x.par, 0)}</td></tr>`;
  g.players.forEach((p, i) => { h += `<tr><th><i style="background:${hex(p.color)}"></i>${p.name}</th>` + hs.map((x, k) => cell(p.card[k], x.par)).join('') + `<td><b>${g.total(i)}</b></td></tr>`; });
  return h + '</table>';
}
export class GolfUI {
  constructor(root) {
    const hud = document.createElement('div'); hud.className = 'hud'; root.appendChild(hud);
    hud.innerHTML = `<div class="hole"><b></b><span></span></div><div class="players"></div><div class="tip"></div>
      <div class="power"><div class="lbl">力度</div><div class="bar"><s></s></div><em></em></div><div class="big"></div><div class="toast"></div><div class="help"></div><div class="fps"></div>`;
    const q = (s) => hud.querySelector(s);
    this.el = { hud, hole: q('.hole b'), holeSub: q('.hole span'), players: q('.players'), tip: q('.tip'), power: q('.power'), powerB: q('.power .bar s'), powerT: q('.power em'), big: q('.big'), toast: q('.toast'), help: q('.help'), fps: q('.fps') };
    const mroot = document.createElement('div'); mroot.className = 'mroot'; root.appendChild(mroot); this.menu = new MenuUI(mroot);
    this.toastT = 0; this.bigT = 0; this.key = '';
  }
  showHud(on) { this.el.hud.style.opacity = on ? 1 : 0; }
  toast(t, d = 2) { this.el.toast.textContent = t; this.el.toast.style.opacity = 1; this.toastT = d; }
  big(t, d = 2.2) { this.el.big.textContent = t; this.bigT = d; this.el.big.style.opacity = 1; }
  setHole(g) { const h = g.hole; this.el.hole.textContent = `第 ${g.ids[g.hi] + 1} 洞 · ${h.name}`; this.el.holeSub.textContent = `标准杆 ${h.par} · ${h.en}`; this.el.tip.textContent = h.tip; this.key = ''; }
  update(dt, g, aim) {
    const e = this.el;
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) e.toast.style.opacity = 0;
    if (this.bigT > 0) { this.bigT -= dt; const k = Math.min(1, this.bigT * 2); e.big.style.opacity = k; e.big.style.transform = `translate(-50%,-50%) scale(${1 + (1 - Math.min(1, (2.2 - this.bigT) * 4)) * 0.4})`; }
    const key = g.balls.map((b) => b.strokes + (b.holed ? 'h' : '')).join() + g.cur + g.phase + g.players.map((p) => p.card.length).join();
    if (key !== this.key) {
      this.key = key; const par = g.parSoFar();
      e.players.innerHTML = g.players.map((p, i) => { const b = g.balls[i], tot = g.total(i); return `<div class="pl${i === g.cur && g.phase !== 'holeDone' ? ' cur' : ''}${b.holed ? ' done' : ''}"><i style="background:${hex(p.color)}"></i><span class="n">${p.name}${p.bot != null ? ' · AI' : ''}</span><span class="s">${b.strokes} 杆${b.holed ? ' ✓' : ''}</span><span class="t">${toParText(tot - par)}</span></div>`; }).join('');
    }
    const human = g.phase === 'aim' && g.players[g.cur].bot == null && !aim.auto;
    e.power.style.opacity = g.phase === 'aim' ? 1 : 0.25; e.powerB.style.width = Math.round(aim.power * 100) + '%'; e.powerT.textContent = Math.round(aim.power * 100) + '%';
    e.help.textContent = human ? 'A/D 或 ←/→ 瞄准（Shift 微调）· 按住空格蓄力，松开击球 · 或鼠标左键向后拖拽击球 · 右键拖动转动瞄准方向 · Tab 俯瞰' : g.phase === 'aim' ? `${g.players[g.cur].name} 正在思考…` : '';
  }
}
