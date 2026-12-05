// Pulse Rails HUD: song info, score, progress, health, overdrive meter, combo, judgement text with timing offset, key caps and countdown.
import { UI as MenuUI } from '../../staff-legend/src/ui.js';

const JT = { perfect: 'PERFECT', great: 'GREAT', good: 'GOOD', miss: 'MISS', holdBreak: 'BREAK' };
export class PulseUI {
  constructor(root) {
    const hud = document.createElement('div'); hud.className = 'hud'; root.appendChild(hud);
    hud.innerHTML = `<div class="prog"><s></s></div><div class="song"><b></b><span></span></div><div class="score"><b>0</b><span></span></div>
      <div class="combo"><b>0</b><span>COMBO</span></div><div class="judge"></div><div class="offset"></div><div class="count"></div>
      <div class="hp"><div class="lbl">生命</div><div class="bar"><s></s></div></div><div class="od"><div class="lbl">超频</div><div class="bar"><s></s></div></div>
      <div class="keys"><i>D</i><i>F</i><i>J</i><i>K</i></div><div class="toast"></div><div class="fps"></div>`;
    const q = (s) => hud.querySelector(s);
    this.el = { hud, prog: q('.prog s'), song: q('.song b'), songSub: q('.song span'), score: q('.score b'), acc: q('.score span'), combo: q('.combo'), comboB: q('.combo b'), judge: q('.judge'), offset: q('.offset'), count: q('.count'),
      hp: q('.hp .bar s'), od: q('.od'), odB: q('.od .bar s'), odL: q('.od .lbl'), keys: [...hud.querySelectorAll('.keys i')], toast: q('.toast'), fps: q('.fps') };
    const mroot = document.createElement('div'); mroot.className = 'mroot'; root.appendChild(mroot); this.menu = new MenuUI(mroot);
    this.jT = 0; this.toastT = 0; this.shown = 0; this.cPulse = 0;
  }
  showHud(on) { this.el.hud.style.opacity = on ? 1 : 0; }
  setSong(name, sub) { this.el.song.textContent = name; this.el.songSub.textContent = sub; this.shown = 0; }
  toast(t, d = 2) { this.el.toast.textContent = t; this.el.toast.style.opacity = 1; this.toastT = d; }
  judge(j, d) {
    const e = this.el.judge; e.className = 'judge ' + (j === 'holdBreak' ? 'miss' : j); e.textContent = JT[j]; this.jT = 0.55; e.style.opacity = 1; e.style.transform = 'translate(-50%,-50%) scale(1.25)';
    if (d != null && j !== 'perfect') { this.el.offset.textContent = d < 0 ? `早 ${Math.round(-d * 1000)}ms` : `晚 ${Math.round(d * 1000)}ms`; this.el.offset.style.opacity = 1; } else this.el.offset.style.opacity = 0;
    if (j !== 'miss' && j !== 'holdBreak') this.cPulse = 1;
  }
  update(dt, s, pressed, count) {
    const e = this.el;
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) e.toast.style.opacity = 0;
    if (this.jT > 0) { this.jT -= dt; const k = Math.max(0, this.jT / 0.55); e.judge.style.opacity = Math.min(1, k * 2); e.judge.style.transform = `translate(-50%,-50%) scale(${1 + (k - 0.5) * 0.3})`; if (this.jT <= 0) e.offset.style.opacity = 0; }
    this.shown += (s.score - this.shown) * Math.min(1, dt * 12); if (Math.abs(s.score - this.shown) < 2) this.shown = s.score;
    e.score.textContent = String(Math.round(this.shown)).padStart(7, '0'); e.acc.textContent = `${(s.acc * 100).toFixed(2)}%`;
    e.prog.style.width = Math.max(0, Math.min(100, (s.t / s.dur) * 100)) + '%'; e.hp.style.width = s.hp + '%';
    e.odB.style.width = (s.odT > 0 ? (s.odT / 8) * 100 : s.od) + '%'; e.od.classList.toggle('ready', s.od >= 100 && s.odT <= 0); e.od.classList.toggle('on', s.odT > 0); e.odL.textContent = s.odT > 0 ? '超频中 ×2' : s.od >= 100 ? '超频就绪 · 空格' : '超频';
    this.cPulse = Math.max(0, this.cPulse - dt * 5); e.combo.style.opacity = s.combo >= 3 ? 1 : 0; e.comboB.textContent = s.combo; e.combo.style.transform = `translateX(-50%) scale(${1 + this.cPulse * 0.12})`;
    e.keys.forEach((k, i) => k.classList.toggle('on', !!pressed[i]));
    e.count.style.opacity = count ? 1 : 0; if (count) e.count.textContent = count;
  }
}
