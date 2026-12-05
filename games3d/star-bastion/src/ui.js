// Tower-defense HUD: core/credits/wave bar, tower build bar, selected-tower panel, action buttons, card draft and boss bar.
import { UI as MenuUI } from '../../staff-legend/src/ui.js';
import { TOWERS, TOWER_IDS, CARDS, CFG } from './sim/data.js';
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const ICON = { unlock: '◈', buff: '▲', econ: '◎', core: '⬢', skill: '☄' };
const KIND = { unlock: '新防御塔', buff: '强化', econ: '经济', core: '核心', skill: '轨道' };
const MODE = { first: '最前', strong: '最强', near: '最近' };

export class BastionUI {
  constructor(root, cb) {
    this.cb = cb;
    const hud = document.createElement('div'); hud.className = 'hud'; root.appendChild(hud);
    hud.innerHTML = `<div class="top"><div class="core">核心<b></b></div><div class="cr">能源<b></b></div><div class="wv">波次<b></b></div><div class="ph"></div></div>
      <div class="speed"></div><div class="bossbar"><div class="name"></div><div class="bar"><i></i></div></div>
      <div class="bar">${TOWER_IDS.map((id, i) => `<div class="t" data-t="${id}"><span class="k">${i + 1}</span><span class="sw" style="background:${hex(TOWERS[id].color)}"></span>${TOWERS[id].name}<span class="c"></span></div>`).join('')}</div>
      <div class="panel"></div><div class="act"><div class="strike">☄ 轨道打击 [Q]<i></i></div><div class="go">▶ 开始第 1 波 [空格]</div></div>
      <div class="draft"><h2>战术补给</h2><p>选择一张强化卡（1 / 2 / 3）</p><div class="cards"></div></div>
      <div class="hover"></div><div class="center"></div><div class="toast"></div><div class="vig"></div><div class="fps"></div>`;
    const q = (s) => hud.querySelector(s);
    this.el = { hud, core: q('.core'), coreB: q('.core b'), cr: q('.cr b'), wv: q('.wv b'), ph: q('.ph'), speed: q('.speed'), boss: q('.bossbar'), bossName: q('.bossbar .name'), bossHp: q('.bossbar .bar i'),
      bar: q('.bar'), panel: q('.panel'), go: q('.go'), strike: q('.strike'), strikeI: q('.strike i'), draft: q('.draft'), cards: q('.cards'), hover: q('.hover'), center: q('.center'), toast: q('.toast'), vig: q('.vig'), fps: q('.fps') };
    this.tiles = [...hud.querySelectorAll('.bar .t')];
    this.tiles.forEach((d) => d.addEventListener('click', (e) => { e.stopPropagation(); cb.pickTower(d.dataset.t); }));
    this.el.go.addEventListener('click', (e) => { e.stopPropagation(); cb.startWave(); });
    this.el.strike.addEventListener('click', (e) => { e.stopPropagation(); cb.armStrike(); });
    this.el.panel.addEventListener('click', (e) => { e.stopPropagation(); const a = e.target.closest('[data-a]'); if (a) cb.panel(a.dataset.a); });
    this.el.cards.addEventListener('click', (e) => { e.stopPropagation(); const c = e.target.closest('.card'); if (c) cb.choose(+c.dataset.i); });
    for (const el of [this.el.bar, this.el.panel, this.el.draft, this.el.go.parentNode]) el.addEventListener('pointerdown', (e) => e.stopPropagation());
    const mroot = document.createElement('div'); root.appendChild(mroot);
    this.menu = new MenuUI(mroot); this.menu.showHud(false);
    this.centerT = 0; this.toastT = 0; this.hudT = 0; this.draftKey = ''; this.panelKey = ''; this.cardSel = -1;
  }
  showHud(on) { this.el.hud.style.opacity = on ? 1 : 0; this.el.hud.style.visibility = on ? 'visible' : 'hidden'; }
  center(text, t = 1.6) { this.el.center.textContent = text; this.el.center.style.opacity = 1; this.centerT = t; }
  toast(text, t = 1.8) { this.el.toast.textContent = text; this.el.toast.style.opacity = 1; this.toastT = t; }
  hover(x, y, text) { const h = this.el.hover; h.style.display = text ? 'block' : 'none'; if (text) { h.style.left = x + 'px'; h.style.top = y + 'px'; h.textContent = text; } }
  update(dt, sim, G) {
    const e = this.el;
    if ((this.centerT -= dt) <= 0) e.center.style.opacity = 0;
    if ((this.toastT -= dt) <= 0) e.toast.style.opacity = 0;
    const dk = sim.phase === 'draft' && sim.choices ? sim.choices.join() : '';
    if (dk !== this.draftKey) {
      this.draftKey = dk; this.cardSel = -1; e.draft.style.display = dk ? 'flex' : 'none';
      if (dk) e.cards.innerHTML = sim.choices.map((id, i) => { const c = CARDS[id]; return `<div class="card ${c.kind}" data-i="${i}"><div class="n">${i + 1} · ${c.kind === 'buff' && !c.tower ? '全局强化' : KIND[c.kind] || ''}</div><div class="ico" style="color:${c.tower ? hex(TOWERS[c.tower].color) : '#ffd84a'}">${ICON[c.kind] || '✦'}</div><h4>${c.name}</h4><div class="d">${c.desc}</div></div>`; }).join('');
    }
    [...e.cards.children].forEach((c, i) => c.classList.toggle('sel', i === this.cardSel));
    if ((this.hudT -= dt) > 0) return;
    this.hudT = 0.1;
    e.coreB.textContent = `${sim.coreHp}`; e.core.classList.toggle('low', sim.coreHp <= 5);
    e.cr.textContent = sim.credits; e.wv.textContent = `${sim.wave} / ${CFG.waves}`;
    const alive = sim.enemies.reduce((n, x) => n + !x.dead, 0) + sim.queue.length;
    e.ph.textContent = sim.phase === 'build' ? '建造阶段 · 规划防线' : sim.phase === 'wave' ? `第 ${sim.wave} 波 · 剩余敌人 ${alive}` : sim.phase === 'draft' ? '战术补给' : '';
    e.speed.textContent = G.speed > 1 ? `▶▶ ×${G.speed}` : '';
    e.go.classList.toggle('off', sim.phase !== 'build'); e.go.textContent = `▶ 开始第 ${sim.wave + 1} 波 [空格]`;
    const sc = sim.strikeCd, max = CFG.strikeCd * sim.mods.strikeCd; e.strike.classList.toggle('ready', sim.phase === 'wave' && sc <= 0); e.strikeI.style.width = (100 * (1 - sc / max)).toFixed(0) + '%';
    e.strike.firstChild.textContent = G.armed ? '☄ 点击地面投放 [Esc 取消]' : sc > 0 ? `☄ 轨道打击 ${Math.ceil(sc)}s` : '☄ 轨道打击 [Q]';
    this.tiles.forEach((d) => { const id = d.dataset.t, lock = !sim.unlocked.has(id); d.classList.toggle('lock', lock); d.classList.toggle('sel', G.place === id); d.classList.toggle('poor', !lock && sim.credits < sim.cost(id)); d.querySelector('.c').textContent = lock ? '未解锁' : sim.cost(id); });
    const t = G.selId && sim.towers.find((x) => x.id === G.selId);
    e.panel.style.display = t ? 'block' : 'none';
    if (t) {
      const s = sim.stat(t), up = sim.upgradeCost(t), back = Math.round(t.spent * (sim.builtThisPhase.has(t.id) ? 1 : CFG.sell)), T = TOWERS[t.type];
      const key = [t.id, t.lv, Math.round(t.dmg / 50), t.kills, t.mode, up, back, sim.credits >= up].join();
      if (key !== this.panelKey) {
        this.panelKey = key;
        e.panel.innerHTML = `<h3 style="color:${hex(T.color)}">${T.name} <small>Lv ${t.lv}</small></h3><small>${T.desc}</small><br>伤害 ${s.dmg.toFixed(0)} · 射速 ${s.rof.toFixed(1)}/s · 射程 ${s.range.toFixed(1)}<br>累计伤害 ${Math.round(t.dmg)} · 击杀 ${t.kills}
          <div class="row"><div data-a="up" class="${up === Infinity || sim.credits < up ? 'no' : ''}">升级 [U]<br>${up === Infinity ? '已满级' : up}</div><div data-a="sell">出售 [X]<br>+${back}</div><div data-a="mode">索敌 [T]<br>${MODE[t.mode]}</div></div>`;
      }
    }
    const b = sim.enemies.find((x) => !x.dead && x.def.boss); e.boss.style.display = b ? 'block' : 'none';
    if (b) { e.bossName.textContent = b.def.name; e.bossHp.style.width = Math.max(0, (100 * b.hp) / b.maxHp).toFixed(1) + '%'; }
    e.vig.style.opacity = sim.coreHp <= 5 && sim.phase === 'wave' ? 0.5 : 0;
  }
}
