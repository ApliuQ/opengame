// Survival HUD (XP bar, level, timer, kills, HP, skill list, boss bar, floating numbers) plus Staff Legend's data-driven menus.
import { UI as MenuUI } from '../../staff-legend/src/ui.js';
import { SKILLS, CFG } from './sim/sim.js';
export const fmt = (t) => { const m = Math.floor(t / 60), s = Math.floor(t - m * 60); return `${m}:${s < 10 ? '0' : ''}${s}`; };

export class HavocUI {
  constructor(root) {
    const hud = document.createElement('div'); hud.className = 'hud'; root.appendChild(hud);
    hud.innerHTML = `<div class="xp"><i></i><span></span></div><div class="clock"></div><div class="kills"></div><div class="skills"></div>
      <div class="hpw"><div class="hp"><i></i></div><span></span></div><div class="dash"><i></i><span>筋斗云</span></div>
      <div class="bossbar"><div class="name"></div><div class="bar"><i></i></div></div><div class="nums"></div><div class="center"></div><div class="toast"></div><div class="vig"></div><div class="fps"></div>`;
    const q = (s) => hud.querySelector(s);
    this.el = { hud, xp: q('.xp i'), lv: q('.xp span'), clock: q('.clock'), kills: q('.kills'), skills: q('.skills'), hp: q('.hp i'), hpT: q('.hpw span'), dash: q('.dash i'),
      boss: q('.bossbar'), bossName: q('.bossbar .name'), bossHp: q('.bossbar .bar i'), nums: q('.nums'), center: q('.center'), toast: q('.toast'), vig: q('.vig'), fps: q('.fps') };
    const mroot = document.createElement('div'); root.appendChild(mroot);
    this.menu = new MenuUI(mroot); this.menu.showHud(false);
    this.centerT = 0; this.toastT = 0; this.hudT = 0; this.nums = []; this.skillKey = '';
  }
  showHud(on) { this.el.hud.style.opacity = on ? 1 : 0; }
  center(text, t = 1.6) { this.el.center.textContent = text; this.el.center.style.opacity = 1; this.centerT = t; }
  toast(text, t = 1.6) { this.el.toast.textContent = text; this.el.toast.style.opacity = 1; this.toastT = t; }
  num(x, y, text, cls = '') {
    if (this.nums.length > 24) this.nums.shift().d.remove();
    const d = document.createElement('div'); d.className = 'num ' + cls; d.textContent = text; this.el.nums.appendChild(d); this.nums.push({ d, x, y, t: 0 });
  }
  update(dt, sim) {
    const e = this.el, p = sim.p;
    if ((this.centerT -= dt) <= 0) e.center.style.opacity = 0;
    if ((this.toastT -= dt) <= 0) e.toast.style.opacity = 0;
    for (const n of this.nums) { n.t += dt; n.d.style.transform = `translate(${n.x}px,${n.y - n.t * 50}px)`; n.d.style.opacity = Math.max(0, 1 - n.t / 0.9); }
    while (this.nums.length && this.nums[0].t > 0.9) this.nums.shift().d.remove();
    e.dash.style.width = (100 * (1 - p.dashCd / CFG.dashCd)).toFixed(0) + '%';
    if ((this.hudT -= dt) > 0) return;
    this.hudT = 0.08;
    e.xp.style.width = Math.min(100, (100 * p.xp) / p.need).toFixed(1) + '%'; e.lv.textContent = `Lv ${p.level}`;
    const left = CFG.bossAt - sim.time;
    e.clock.textContent = sim.boss ? fmt(sim.time) : `${fmt(sim.time)}  ·  真君降临 ${fmt(Math.max(0, left))}`;
    e.kills.textContent = `斩 ${sim.kills}`;
    e.hp.style.width = Math.max(0, (100 * p.hp) / p.maxHp).toFixed(1) + '%'; e.hpT.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
    e.vig.style.opacity = p.hp / p.maxHp < 0.3 ? 0.6 + Math.sin(sim.time * 8) * 0.25 : 0;
    const key = JSON.stringify(sim.skills);
    if (key !== this.skillKey) { this.skillKey = key; e.skills.innerHTML = Object.entries(sim.skills).map(([id, l]) => `<div class="${SKILLS[id].weapon ? 'w' : ''}">${SKILLS[id].name}<b>${'◆'.repeat(l)}${'◇'.repeat(SKILLS[id].max - l)}</b></div>`).join(''); }
    const b = sim.boss; e.boss.style.display = b && !b.dead ? 'block' : 'none';
    if (b && !b.dead) { e.bossName.textContent = b.def.name + (b.ph2 ? ' · 法天象地' : ''); e.bossHp.style.width = Math.max(0, (100 * b.hp) / b.maxHp).toFixed(1) + '%'; }
  }
}
