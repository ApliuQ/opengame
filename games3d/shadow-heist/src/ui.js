// Shadow Heist HUD: level card, objectives (exit / gem / par), inventory, contextual tip, key help, toasts and the shared menu.
import { UI as MenuUI } from '../../staff-legend/src/ui.js';

export class HeistUI {
  constructor(root) {
    const hud = document.createElement('div'); hud.className = 'hud'; root.appendChild(hud);
    hud.innerHTML = `<div class="lv card"><span class="n"></span><b></b></div><div class="stat card"></div><div class="tip card"></div>
      <div class="keys card">WASD / 方向键 移动 · 空格 等待<br>R 投掷石子 · Z 撤销 · H 提示 · Esc 暂停</div><div class="toast card"></div><div class="center"></div><div class="fps"></div>`;
    const q = (s) => hud.querySelector(s);
    this.el = { hud, n: q('.lv .n'), name: q('.lv b'), stat: q('.stat'), tip: q('.tip'), toast: q('.toast'), center: q('.center'), fps: q('.fps') };
    const mroot = document.createElement('div'); mroot.className = 'mroot'; root.appendChild(mroot); this.menu = new MenuUI(mroot);
    // The shared menu also builds an action-game HUD; keep only its menu layer visible.
    const keep = this.menu.el.menu; for (const c of mroot.querySelectorAll('*')) if (!c.contains(keep) && !keep.contains(c)) c.style.display = 'none';
    this.toastT = 0; this.centerT = 0; this.sig = '';
  }
  showHud(on) { this.el.hud.style.opacity = on ? 1 : 0; }
  toast(t, d = 2.2) { this.el.toast.textContent = t; this.el.toast.style.opacity = 1; this.toastT = d; }
  center(t, d = 1.6) { this.el.center.textContent = t; this.el.center.style.opacity = 1; this.centerT = d; }
  tip(t) { this.el.tip.textContent = t; this.el.tip.style.display = t ? 'block' : 'none'; }
  update(dt, s, extra = {}) {
    const e = this.el;
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) e.toast.style.opacity = 0;
    if (this.centerT > 0 && (this.centerT -= dt) <= 0) e.center.style.opacity = 0;
    if (!s) return;
    const sig = [s.level, s.moves, s.rocks, s.keys, s.gem, s.phase, extra.aim].join('|'); if (sig === this.sig) return; this.sig = sig;
    e.n.textContent = `第 ${s.level + 1} 层`; e.name.textContent = s.name;
    const mark = (ok) => (ok ? '<span class="ok">✔</span>' : '○');
    e.stat.innerHTML = `${mark(s.phase === 'won')} 从出口逃脱<br>${s.hasGem ? `${mark(s.gem)} 偷走宝石<br>` : ''}${mark(s.phase === 'won' && s.moves <= s.par)} 步数 <b>${s.moves}</b>/ ${s.par}<br>`
      + `石子 <b>${s.rocks}</b> · 钥匙 <b>${s.keys}</b>${extra.aim ? '<br><span class="ok">投掷模式：点击黄色格子</span>' : ''}`;
  }
}
