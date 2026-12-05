// Harbour HUD: clock, money, hull and panic, prompts, minimap, fishing ring, cargo grid and the dock market.
import { UI as MenuUI } from '../../staff-legend/src/ui.js';
import { CFG, ZONES, DOCKS, RELICS, UPGRADES, MAP, LIGHTHOUSE } from './sim/sim.js';

const CELL = 40, COLORS = { shallows: '#3a8aa0', coral: '#d8705a', mangrove: '#6a8a3a', abyss: '#3a4a9a' };
export class HarborUI {
  constructor(root, cb) {
    this.cb = cb; this.sig = ''; this.cargoOpen = false;
    const hud = document.createElement('div'); hud.className = 'hud'; root.appendChild(hud);
    hud.innerHTML = `<div class="vig"></div><div class="clock"><b></b><span></span></div><div class="money">$<b></b></div><div class="zone"></div>
      <div class="stat"><div class="hp"></div><div class="pan"><span class="eye">◉</span><div class="bar"><i></i></div></div><div class="relic"></div></div>
      <div class="prompt"></div><div class="speed"><span></span><div class="thr"><i></i></div></div><canvas class="mini" width="200" height="200"></canvas>
      <div class="fishing"><div class="fn"></div><canvas width="280" height="280"></canvas><div class="fh">空格：指针进入亮区时收线 · Q 放弃</div></div>
      <div class="cargo"><h3>货舱 <small></small></h3><div class="grid"></div></div>
      <div class="dock"><div class="pn"><h2></h2><div class="sub"></div><div class="acts"><div class="b gold sellall"></div><div class="b repair"></div><div class="b deliver">交付遗物</div><div class="b red leave">起航 <small>E</small></div></div><div class="ups"></div><div class="story"></div></div></div>
      <div class="center"></div><div class="toast"></div><div class="fps"></div>`;
    const q = (s) => hud.querySelector(s);
    this.el = { hud, vig: q('.vig'), clockB: q('.clock b'), clockS: q('.clock span'), money: q('.money b'), zone: q('.zone'), hp: q('.hp'), panBar: q('.pan .bar i'), pan: q('.pan'), relic: q('.relic'),
      prompt: q('.prompt'), speedT: q('.speed span'), thr: q('.thr i'), mini: q('.mini'), fishing: q('.fishing'), fn: q('.fn'), ring: q('.fishing canvas'), cargo: q('.cargo'), cargoInfo: q('.cargo small'), grid: q('.grid'),
      dock: q('.dock'), dockName: q('.dock h2'), dockSub: q('.dock .sub'), sellall: q('.sellall'), repair: q('.repair'), deliver: q('.deliver'), leave: q('.leave'), ups: q('.ups'), story: q('.story'), center: q('.center'), toast: q('.toast'), fps: q('.fps') };
    const e = this.el;
    e.sellall.onclick = () => cb.sellAll(); e.repair.onclick = () => cb.repair(); e.deliver.onclick = () => cb.deliver(); e.leave.onclick = () => cb.leave();
    e.ups.onclick = (ev) => { const d = ev.target.closest('[data-up]'); if (d) cb.buy(d.dataset.up); };
    e.grid.onclick = (ev) => { const d = ev.target.closest('[data-id]'); if (d) cb.item(+d.dataset.id); };
    const mroot = document.createElement('div'); mroot.className = 'mroot'; root.appendChild(mroot); this.menu = new MenuUI(mroot);
    this.centerT = 0; this.toastT = 0;
  }
  showHud(on) { this.el.hud.style.opacity = on ? 1 : 0; }
  center(t, d = 2, color = '#fff') { const c = this.el.center; c.textContent = t; c.style.color = color; c.style.opacity = 1; this.centerT = d; }
  toast(t, d = 2.2) { this.el.toast.textContent = t; this.el.toast.style.opacity = 1; this.toastT = d; }
  story(t) { this.el.story.textContent = t; }
  drawMini(s) {
    const c = this.el.mini.getContext('2d'), b = s.boat, R = 100, k = R / 110;
    c.clearRect(0, 0, 200, 200); c.save(); c.beginPath(); c.arc(R, R, R - 2, 0, Math.PI * 2); c.clip();
    c.translate(R, R); c.rotate(b.h + Math.PI); c.scale(-1, 1);
    const P = (x, z) => [(x - b.x) * k, (z - b.z) * k];
    c.fillStyle = 'rgba(200,190,150,.85)'; for (const i of MAP.islands) { const [x, y] = P(i.x, i.z); if (Math.abs(x) < 130 && Math.abs(y) < 130) { c.beginPath(); c.arc(x, y, i.r * k, 0, Math.PI * 2); c.fill(); } }
    for (const sp of MAP.spots) if (s.stock[sp.id] > 0) { const [x, y] = P(sp.x, sp.z); c.fillStyle = COLORS[sp.zone]; c.beginPath(); c.arc(x, y, 3.2, 0, Math.PI * 2); c.fill(); }
    for (const r of RELICS) if (!s.relicTaken.has(r.id)) { const [x, y] = P(r.x, r.z); c.fillStyle = r.dredge <= s.dredge() ? '#7affd0' : '#557'; c.fillRect(x - 3.5, y - 3.5, 7, 7); }
    for (const d of DOCKS) { const [x, y] = P(d.x, d.z); c.fillStyle = '#ffd770'; c.beginPath(); c.moveTo(x, y - 6); c.lineTo(x + 5, y + 4); c.lineTo(x - 5, y + 4); c.fill(); }
    const [lx, ly] = P(LIGHTHOUSE.x, LIGHTHOUSE.z); c.fillStyle = '#fff'; c.beginPath(); c.arc(lx, ly, 3, 0, Math.PI * 2); c.fill();
    c.restore(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(R, R - 8); c.lineTo(R + 5, R + 6); c.lineTo(R - 5, R + 6); c.fill();
  }
  drawRing(f) {
    const c = this.el.ring.getContext('2d'), C = 140, r = 108; c.clearRect(0, 0, 280, 280);
    c.lineWidth = 18; c.strokeStyle = 'rgba(10,30,36,.8)'; c.beginPath(); c.arc(C, C, r, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = f.cd > 0 ? '#a33' : '#5affc0'; c.shadowColor = '#5affc0'; c.shadowBlur = 14; c.beginPath(); c.arc(C, C, r, f.arc.a - f.arc.w / 2 - Math.PI / 2, f.arc.a + f.arc.w / 2 - Math.PI / 2); c.stroke(); c.shadowBlur = 0;
    const a = f.angle - Math.PI / 2; c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); c.moveTo(C + Math.cos(a) * (r - 22), C + Math.sin(a) * (r - 22)); c.lineTo(C + Math.cos(a) * (r + 14), C + Math.sin(a) * (r + 14)); c.stroke();
    for (let i = 0; i < f.need; i++) { c.fillStyle = i < f.got ? '#ffd770' : 'rgba(255,255,255,.2)'; c.beginPath(); c.arc(C - (f.need - 1) * 11 + i * 22, C, 7, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#f66'; c.font = '14px sans-serif'; c.textAlign = 'center'; c.fillText('✕'.repeat(f.misses), C, C + 30);
  }
  update(dt, s, G) {
    const e = this.el;
    for (const k of ['centerT', 'toastT']) if (this[k] > 0 && (this[k] -= dt) <= 0) e[k === 'centerT' ? 'center' : 'toast'].style.opacity = 0;
    const hrs = (s.t * 24 + 6) % 24, hh = Math.floor(hrs), mm = Math.floor((hrs - hh) * 60);
    e.clockB.textContent = `第 ${s.day} 天  ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    e.clockS.textContent = s.night() ? '☾ 夜 · 起雾' : s.t > 0.55 ? '☀ 黄昏将至' : '☀ 白昼';
    e.money.textContent = s.money; e.zone.textContent = ZONES[s.zone()].name;
    e.panBar.style.width = s.panic + '%'; e.pan.classList.toggle('hi', s.panic >= CFG.stalkAt);
    e.vig.style.opacity = s.warn > 0 ? 0.6 + 0.4 * Math.sin(G.time * 12) : G.hurt || 0;
    const held = s.cargo.filter((c) => c.kind === 'relic').length;
    e.relic.textContent = `遗物 ${s.delivered} / ${CFG.relics}` + (held ? `（船上 ${held}）` : '');
    e.speedT.textContent = `${Math.abs(s.boat.v).toFixed(1)} 节`; e.thr.style.width = Math.min(100, (Math.abs(s.boat.v) / s.speedMax()) * 100) + '%';
    this.drawMini(s);
    e.prompt.innerHTML = G.prompt || ''; e.prompt.style.opacity = G.prompt && s.phase === 'sail' ? 1 : 0;
    e.fishing.classList.toggle('show', s.phase === 'fish'); if (s.phase === 'fish') { e.fn.textContent = s.fish.name; this.drawRing(s.fish); }
    e.cargo.classList.toggle('show', this.cargoOpen || s.phase === 'dock');
    const [W, H] = s.grid();
    const sig = [s.phase, s.money, s.hp, s.maxHp, s.dockAt, JSON.stringify(s.up), s.cargo.map((c) => c.id + ':' + c.x + ',' + c.y + ',' + c.rot).join(), this.cargoOpen].join('|');
    if (sig === this.sig) return; this.sig = sig;
    e.hp.innerHTML = Array.from({ length: s.maxHp }, (_, i) => `<i class="${i < s.hp ? 'on' : ''}"></i>`).join('');
    e.cargoInfo.textContent = `${s.freeCells()} 格空闲 · ${s.phase === 'dock' ? '点击出售' : '点击丢弃'}`;
    e.grid.style.width = W * CELL + 'px'; e.grid.style.height = H * CELL + 'px';
    e.grid.innerHTML = s.cargo.map((it) => {
      const col = it.kind === 'relic' ? '#2a9a7a' : COLORS[G.zoneOf(it.sp)];
      const cells = it.cells.map(([x, y]) => `<div class="c" style="left:${x * CELL + 2}px;top:${y * CELL + 2}px;width:${CELL - 4}px;height:${CELL - 4}px"></div>`).join('');
      const w = Math.max(...it.cells.map((c) => c[0])) + 1, h = Math.max(...it.cells.map((c) => c[1])) + 1;
      return `<div class="it ${it.aberrant ? 'ab' : ''}" data-id="${it.id}" style="--c:${col};left:${it.x * CELL}px;top:${it.y * CELL}px;width:${w * CELL}px;height:${h * CELL}px">${cells}<span>${it.name}${it.value ? '<small>$' + it.value + '</small>' : ''}</span></div>`;
    }).join('');
    e.dock.classList.toggle('show', s.phase === 'dock');
    if (s.phase !== 'dock') return;
    const d = DOCKS.find((q) => q.id === s.dockAt), fishV = s.cargo.filter((c) => c.kind === 'fish').reduce((n, c) => n + c.value, 0), rep = (s.maxHp - s.hp) * CFG.repairCost;
    e.dockName.textContent = d.name; e.dockSub.textContent = d.keeper ? '守灯人在码头尽头等你。把沉船遗物交给他。' : '鱼贩、船匠和一盏不灭的灯。';
    e.sellall.textContent = `全部卖出 $${fishV}`; e.sellall.classList.toggle('off', !fishV);
    e.repair.textContent = rep ? `修理船体 $${rep}` : '船体完好'; e.repair.classList.toggle('off', !rep || s.money < rep);
    e.deliver.style.display = d.keeper ? '' : 'none'; e.deliver.classList.toggle('off', !held);
    e.ups.innerHTML = Object.entries(UPGRADES).map(([id, U]) => { const l = s.up[id], c = U.cost[l], max = c == null; return `<div class="up ${max ? 'max' : s.money < c ? 'poor' : ''}" data-up="${id}"><b>${U.name}</b><span class="lv">Lv${l + 1}/${U.lv.length}</span><p>${U.desc}</p><span class="cost">${max ? '已满级' : '$' + c}</span></div>`; }).join('');
  }
}
