// Race HUD (position, laps, timer, speed, boost, leaderboard, minimap) plus menus reused from Staff Legend's data-driven menu UI.
import { UI as MenuUI } from '../../staff-legend/src/ui.js';
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };

export class RaceUI {
  constructor(root, track) {
    const hud = document.createElement('div'); hud.className = 'hud'; root.appendChild(hud);
    hud.innerHTML = `<div class="speedlines"></div><div class="pos"></div><div class="lap"></div><div class="time"></div><div class="board"></div>
      <canvas class="map" width="340" height="340"></canvas><div class="speed"><b>0</b><span>里/时</span></div>
      <div class="boostLabel">仙气</div><div class="boost"><i></i></div><div class="center"></div><div class="toast"></div><div class="fps"></div>`;
    const q = (s) => hud.querySelector(s);
    this.el = { hud, pos: q('.pos'), lap: q('.lap'), time: q('.time'), board: q('.board'), map: q('.map'), speed: q('.speed b'), boost: q('.boost'), boostI: q('.boost i'),
      center: q('.center'), toast: q('.toast'), fps: q('.fps'), lines: q('.speedlines') };
    const mroot = document.createElement('div'); root.appendChild(mroot);
    this.menu = new MenuUI(mroot); this.menu.showHud(false);
    this.track = track; this.toastT = 0; this.centerT = 0; this.mapBase = this.drawBase();
  }
  drawBase() {
    const tr = this.track; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < tr.N; i += 8) { const x = tr.P[i * 3], z = tr.P[i * 3 + 2]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const sc = 300 / Math.max(x1 - x0, z1 - z0), ox = 170 - ((x0 + x1) / 2) * sc, oz = 170 - ((z0 + z1) / 2) * sc;
    this.mp = (x, z) => [ox + x * sc, oz + z * sc];
    const c = document.createElement('canvas'); c.width = c.height = 340; const g = c.getContext('2d');
    g.strokeStyle = 'rgba(255,240,200,.85)'; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath();
    for (let i = 0; i <= tr.N; i += 6) { const k = i % tr.N, [x, y] = this.mp(tr.P[k * 3], tr.P[k * 3 + 2]); i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.closePath(); g.stroke(); return c;
  }
  showHud(on) { this.el.hud.style.opacity = on ? 1 : 0; }
  center(text, t = 0.9) { this.el.center.textContent = text; this.el.center.style.opacity = 1; this.centerT = t; }
  toast(text, t = 1.4) { this.el.toast.textContent = text; this.el.toast.style.opacity = 1; this.toastT = t; }
  update(dt, race) {
    const e = this.el, p = race.player;
    if ((this.centerT -= dt) <= 0) e.center.style.opacity = 0;
    if ((this.toastT -= dt) <= 0) e.toast.style.opacity = 0;
    // DOM and minimap writes are throttled to ~12 Hz; per-frame innerHTML churn costs more than the 3D frame.
    this.hudT = (this.hudT || 0) - dt;
    e.boostI.style.width = p.boost + '%'; e.lines.style.opacity = p.boosting ? 1 : p.draft > 0.4 ? 0.45 : 0;
    if (this.hudT > 0) return;
    this.hudT = 0.08;
    e.pos.innerHTML = `${p.rank}<small>/ ${race.racers.length}</small>`;
    e.lap.textContent = `第 ${Math.min(race.laps, p.lap + 1)} / ${race.laps} 圈`;
    e.time.innerHTML = `${fmt(p.finished ? p.finishT : race.time)}<div>${p.best ? '最快单圈 ' + fmt(p.best) : '&nbsp;'}</div>`;
    e.speed.textContent = Math.round(p.v * 3.6);
    e.boost.classList.toggle('full', p.boost > 99);
    const sorted = [...race.racers].sort((a, b) => a.rank - b.rank);
    e.board.innerHTML = sorted.map((r) => `<div class="${r.isPlayer ? 'me' : ''}">${r.rank}. ${r.name}</div>`).join('');
    const g = e.map.getContext('2d'); g.clearRect(0, 0, 340, 340); g.drawImage(this.mapBase, 0, 0);
    for (const r of [...race.racers].reverse()) {
      const w = race.track.frame(r.s).p, [x, y] = this.mp(w[0], w[2]);
      g.fillStyle = '#' + r.color.toString(16).padStart(6, '0'); g.beginPath(); g.arc(x, y, r.isPlayer ? 11 : 7, 0, 7); g.fill();
      if (r.isPlayer) { g.strokeStyle = '#000'; g.lineWidth = 3; g.stroke(); }
    }
  }
}
export { fmt };
