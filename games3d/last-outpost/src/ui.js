// Last Outpost HUD: crosshair with hit markers, wave tally, points with floating gains, ammo/grenades, perks, power-up timers, interaction prompt, damage vignette and menus.
import { UI as MenuUI } from '../../staff-legend/src/ui.js';
import { WEAPONS, PERKS, POWERUPS } from './sim/data.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
export class OutpostUI {
  constructor(root) {
    const hud = document.createElement('div'); hud.className = 'hud'; root.appendChild(hud);
    hud.innerHTML = `<div class="blood"></div><div class="cross"><i></i><i></i><i></i><i></i></div><div class="hitm"></div>
      <div class="wave"><b>1</b><span></span></div><div class="pts"><b>500</b><div class="gains"></div></div>
      <div class="ammo"><div class="wn"></div><div class="mg"><b>8</b><span>/ 64</span></div><div class="gr"></div></div>
      <div class="perks"></div><div class="pows"></div><div class="prompt"></div><div class="toast"></div><div class="banner"></div><div class="hp"><s></s></div><div class="fps"></div>`;
    const q = (s) => hud.querySelector(s);
    this.el = { hud, blood: q('.blood'), cross: q('.cross'), hitm: q('.hitm'), wave: q('.wave b'), waveS: q('.wave span'), pts: q('.pts b'), gains: q('.gains'), wn: q('.ammo .wn'), mag: q('.mg b'), res: q('.mg span'), gr: q('.gr'),
      perks: q('.perks'), pows: q('.pows'), prompt: q('.prompt'), toast: q('.toast'), banner: q('.banner'), hp: q('.hp s'), fps: q('.fps') };
    const mroot = document.createElement('div'); mroot.className = 'mroot'; root.appendChild(mroot); this.menu = new MenuUI(mroot);
    this.hitT = 0; this.toastT = 0; this.bannerT = 0; this.sig = ''; this.shownPts = 500;
  }
  showHud(on) { this.el.hud.style.opacity = on ? 1 : 0; }
  hit(head, kill) { const e = this.el.hitm; e.className = 'hitm on' + (head ? ' head' : '') + (kill ? ' kill' : ''); this.hitT = 0.18; }
  gain(n) { if (!n) return; const d = document.createElement('div'); d.textContent = '+' + n; this.el.gains.appendChild(d); setTimeout(() => d.remove(), 900); }
  toast(t, dur = 2.2) { this.el.toast.innerHTML = t; this.el.toast.style.opacity = 1; this.toastT = dur; }
  banner(t, sub = '', dur = 3) { this.el.banner.innerHTML = `<b>${t}</b>${sub ? `<small>${sub}</small>` : ''}`; this.el.banner.style.opacity = 1; this.bannerT = dur; }
  update(dt, sim, spread) {
    const e = this.el; this.hitT -= dt; if (this.hitT <= 0) e.hitm.className = 'hitm';
    if ((this.toastT -= dt) <= 0) e.toast.style.opacity = 0; if ((this.bannerT -= dt) <= 0) e.banner.style.opacity = 0;
    if (!sim) return; const P = sim.p, s = P.slots[P.cur], W = WEAPONS[s.w];
    this.shownPts += (sim.points - this.shownPts) * Math.min(1, dt * 10); if (Math.abs(sim.points - this.shownPts) < 1) this.shownPts = sim.points; e.pts.textContent = Math.round(this.shownPts);
    e.wave.textContent = Math.max(1, sim.wave); e.waveS.textContent = sim.phase === 'break' ? `下一波 ${Math.ceil(sim.breakT)} 秒` : `剩余 ${sim.toSpawn + sim.zombies.filter((z) => z.state !== 'dead').length}`;
    e.wn.textContent = W.name + (P.reloadT > 0 ? ' · 换弹中' : ''); e.mag.textContent = s.mag; e.mag.className = s.mag === 0 ? 'empty' : s.mag <= W.mag * 0.25 ? 'low' : ''; e.res.textContent = '/ ' + s.reserve;
    e.gr.textContent = '手雷 ' + '●'.repeat(P.grenades) + '○'.repeat(Math.max(0, 4 - P.grenades));
    const gap = 6 + spread * 420; e.cross.style.setProperty('--g', gap + 'px'); e.cross.style.opacity = P.ads || P.sprinting ? 0 : 1;
    const k = 1 - P.hp / P.maxHp; e.blood.style.opacity = Math.min(0.9, k * 1.1 + (P.hurtT < 0.3 ? 0.35 : 0)); e.hp.style.width = (P.hp / P.maxHp) * 100 + '%';
    const sig = Object.keys(P.perks).join() + '|' + (sim.doubleT > 0 ? Math.ceil(sim.doubleT) : 0) + '|' + (sim.instaT > 0 ? Math.ceil(sim.instaT) : 0);
    if (sig !== this.sig) {
      this.sig = sig; e.perks.innerHTML = Object.keys(P.perks).map((p) => `<i style="background:${hex(PERKS[p].color)}">${PERKS[p].name}</i>`).join('');
      e.pows.innerHTML = (sim.doubleT > 0 ? `<i style="color:${hex(POWERUPS.double.color)}">双倍积分 ${Math.ceil(sim.doubleT)}</i>` : '') + (sim.instaT > 0 ? `<i style="color:${hex(POWERUPS.insta.color)}">一击必杀 ${Math.ceil(sim.instaT)}</i>` : '');
    }
    const pr = sim.prompt(); const t = pr ? pr.text + (pr.cost ? ` <em class="${pr.ok ? '' : 'no'}">$${pr.cost}</em>` : '') : '';
    if (e.prompt.innerHTML !== t) e.prompt.innerHTML = t; e.prompt.style.opacity = t ? 1 : 0;
  }
}
