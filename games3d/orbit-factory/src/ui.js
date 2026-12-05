// Orbit Factory HUD: credits and speed, production rates, milestone tracker, rush contract, clickable tool bar with recipe picker, upgrade panel, hover info, pops and toasts.
import { UI as MenuUI } from '../../staff-legend/src/ui.js';
import { ITEMS, BUILD, RECIPES, RECIPE_ORDER, MILESTONES, UPGRADES } from './sim/sim.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
export const sw = (k) => `<i class="sw" style="background:${hex(ITEMS[k].color)};color:${hex(ITEMS[k].color)}"></i>${ITEMS[k].name}`;
const TOOLS = ['belt', 'drill', 'smelter', 'assembler', 'splitter', 'bridge', 'erase'];
const fmtT = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export class FactoryUI {
  constructor(root) {
    const hud = document.createElement('div'); hud.className = 'hud'; root.appendChild(hud);
    hud.innerHTML = `<div class="bank card"><span>信用点</span><b>0</b><div class="row">时间 <t>0:00</t> · <a class="spd">1×</a></div></div>
      <div class="rates card"><h3>每分钟交付</h3><div class="rl"></div></div>
      <div class="ms card"><h3>里程碑</h3><div class="goal"></div><div class="bar"><s></s></div><div class="un"></div></div>
      <div class="ct card"><h3>加急订单</h3><div class="cb"></div><div class="bar"><s></s></div></div>
      <div class="recipes card"></div><div class="tools card"></div>
      <div class="ups card"><h3>升级 · 可用点数 <b>0</b></h3><div class="ul"></div></div>
      <div class="info card"></div><div class="pops"></div><div class="toast card"></div><div class="center"></div><div class="fps"></div>`;
    const q = (s) => hud.querySelector(s);
    this.el = { hud, credits: q('.bank b'), time: q('.bank t'), spd: q('.bank .spd'), rl: q('.rl'), msH: q('.ms h3'), goal: q('.ms .goal'), msBar: q('.ms .bar s'), un: q('.ms .un'), ct: q('.ct'), cb: q('.ct .cb'), ctBar: q('.ct .bar s'),
      recipes: q('.recipes'), tools: q('.tools'), upsH: q('.ups h3 b'), ul: q('.ul'), info: q('.info'), pops: q('.pops'), toast: q('.toast'), center: q('.center'), fps: q('.fps') };
    const mroot = document.createElement('div'); mroot.className = 'mroot'; root.appendChild(mroot); this.menu = new MenuUI(mroot);
    this.onTool = () => {}; this.onRecipe = () => {}; this.onUpgrade = () => {};
    this.el.tools.innerHTML = TOOLS.map((t) => `<div class="tool" data-t="${t}"><i>${BUILD[t].key}</i><b>${BUILD[t].name}</b><em>${BUILD[t].cost ? BUILD[t].cost + ' ¢' : '返还 80%'}</em></div>`).join('');
    this.el.tools.addEventListener('pointerdown', (e) => { const d = e.target.closest('.tool'); if (d) { e.stopPropagation(); this.onTool(d.dataset.t); } });
    this.el.recipes.addEventListener('pointerdown', (e) => { const d = e.target.closest('.rcp'); if (d) { e.stopPropagation(); this.onRecipe(d.dataset.r); } });
    this.el.ul.addEventListener('pointerdown', (e) => { const d = e.target.closest('.up'); if (d) { e.stopPropagation(); this.onUpgrade(d.dataset.k); } });
    this.sig = ''; this.toastT = 0; this.centerT = 0; this.shown = 0; this.popList = [];
  }
  showHud(on) { this.el.hud.style.opacity = on ? 1 : 0; this.el.hud.style.visibility = on ? 'visible' : 'hidden'; }
  toast(t, d = 2.4) { this.el.toast.textContent = t; this.el.toast.style.opacity = 1; this.toastT = d; }
  center(t, sub = '', d = 2.2) { this.el.center.innerHTML = t + (sub ? `<small>${sub}</small>` : ''); this.el.center.style.opacity = 1; this.centerT = d; }
  pop(x, y, text, color = '#ffd760') { if (this.popList.length > 40) return; const d = document.createElement('div'); d.className = 'pop'; d.textContent = text; d.style.color = color; this.el.pops.appendChild(d); this.popList.push({ d, x, y, t: 0 }); }
  setInfo(html) { this.el.info.style.opacity = html ? 1 : 0; if (html && this.el.info.innerHTML !== html) this.el.info.innerHTML = html; }
  update(dt, s, st) {
    const e = this.el;
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) e.toast.style.opacity = 0;
    if (this.centerT > 0 && (this.centerT -= dt) <= 0) e.center.style.opacity = 0;
    for (let i = this.popList.length - 1; i >= 0; i--) { const p = this.popList[i]; p.t += dt; p.d.style.left = p.x + 'px'; p.d.style.top = p.y - p.t * 46 + 'px'; p.d.style.opacity = Math.min(1, 2.2 - p.t * 2); if (p.t > 1.1) { p.d.remove(); this.popList.splice(i, 1); } }
    this.shown += (s.credits - this.shown) * Math.min(1, dt * 8); if (Math.abs(s.credits - this.shown) < 1) this.shown = s.credits; e.credits.textContent = Math.round(this.shown).toLocaleString() + ' ¢';
    e.time.textContent = fmtT(s.time); e.spd.textContent = s.paused ? '已暂停' : s.speed + '×'; e.spd.classList.toggle('p', s.paused);
    const c = s.contract; e.ct.classList.toggle('on', !!c);
    if (c) { e.cb.innerHTML = `交付 ${sw(c.item)} <b>${c.got}/${c.n}</b><br>剩余 ${Math.ceil(c.t)} 秒 · 奖励 <b style="color:#ffd760">${c.reward} ¢</b>`; e.ctBar.style.width = (c.t / c.total) * 100 + '%'; }
    const m = MILESTONES[s.ms];
    e.msH.textContent = s.won ? '星门已点亮' : `里程碑 ${s.ms + 1} / ${MILESTONES.length}`;
    if (m) { e.goal.innerHTML = `交付 ${sw(m.item)} <b>${s.msGot} / ${s.need()}</b>`; e.msBar.style.width = Math.min(100, (s.msGot / s.need()) * 100) + '%'; e.un.textContent = '奖励：' + m.text + ` · +1 升级点 · ${100 * (s.ms + 1)} ¢`; }
    else { e.goal.textContent = '跃迁核心全部就位'; e.msBar.style.width = '100%'; e.un.textContent = '可继续自由建造'; }
    const sig = [st.tool, st.recipe, [...s.unlocked].join(), s.points, JSON.stringify(s.up), Math.floor(s.credits / 10), st.rates].join('|');
    if (sig === this.sig) return; this.sig = sig;
    for (const d of e.tools.children) { const t = d.dataset.t; d.classList.toggle('sel', st.tool === t); d.classList.toggle('lock', !s.unlocked.has(t)); d.title = s.unlocked.has(t) ? BUILD[t].desc : '尚未解锁'; }
    const rs = RECIPE_ORDER.filter((r) => s.unlocked.has('r:' + r));
    e.recipes.classList.toggle('on', st.tool === 'assembler' && rs.length > 0);
    e.recipes.innerHTML = rs.map((r) => { const R = RECIPES[r]; return `<div class="rcp ${st.recipe === r ? 'sel' : ''}" data-r="${r}">${sw(R.out)}${R.n > 1 ? ' ×' + R.n : ''}<small>${Object.entries(R.in).map(([k, n]) => ITEMS[k].name + '×' + n).join(' + ')} · ${R.t}s</small></div>`; }).join('');
    e.upsH.textContent = s.points;
    e.ul.innerHTML = Object.keys(UPGRADES).map((k) => `<div class="up ${s.points < 1 || s.up[k] >= UPGRADES[k].max ? 'dis' : ''}" data-k="${k}">${UPGRADES[k].name}<div class="pips">${Array.from({ length: UPGRADES[k].max }, (_, i) => `<u class="${i < s.up[k] ? 'on' : ''}"></u>`).join('')}</div></div>`).join('');
    e.rl.innerHTML = st.rates.length ? st.rates.map(([k, n]) => `<div>${sw(k)}<em>${n}</em></div>`).join('') : '<div style="color:#6a80a8">把物品送进中央枢纽</div>';
  }
}
