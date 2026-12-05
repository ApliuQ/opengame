// Parlour HUD: blind/score panel, hand preview (chips x mult), charm and consumable slots, action buttons, blind select, shop and score pops.
import { UI as MenuUI } from '../../staff-legend/src/ui.js';
import { HANDS, CHARMS, ENCH, BOSSES, BLINDS, CFG, tileName } from './sim/data.js';

const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : Math.floor(n).toLocaleString('en-US'));
const itemCard = (it) => {
  if (it.kind === 'charm') { const c = CHARMS[it.id]; return `<div class="ic charm">${c.icon}</div><b>${c.name}</b><p>${c.desc}</p>`; }
  if (it.kind === 'book') { const h = HANDS[it.id]; return `<div class="ic book">譜</div><b>《${h.name}》秘谱</b><p>${h.name}等级 +1（+${h.up[0]} 筹码 / +${h.up[1]} 倍率）</p>`; }
  const e = ENCH[it.id]; return `<div class="ic ench" style="color:${e.color}">符</div><b>${e.name}</b><p>${e.desc}</p>`;
};

const HINT = { single: '任意 1 张', pair: '2 张相同', twopair: '2 组对子', chow: '同花色 3 张连号，如 3·4·5 万', pung: '3 张相同', threepair: '3 组对子', meldpair: '1 搭（顺子或刻子）+ 1 对将', twomeld: '2 搭（顺子或刻子）', twomeldpair: '2 搭 + 1 对将', kong: '4 张相同', threemeld: '3 搭（顺子或刻子）', threemeldpair: '3 搭 + 1 对将', qidui: '7 组对子（14 张）', hu: '4 搭 + 1 对将（14 张）' };
const GUIDE = '<b>玩法</b>点击手牌选中，组成牌型后出牌。得分 = <i>筹码</i> × <i>倍率</i>：牌型给基础值，<u>只有组成牌型的牌</u>才加筹码，多选的杂牌不计分。<br>“搭”指顺子或刻子，“将”指一对。凑出更大的牌型、在夜市买符咒，就能在出牌次数内达到目标分。';
export class MahjongUI {
  constructor(root, cb) {
    this.cb = cb; this.sig = '';
    const hud = document.createElement('div'); hud.className = 'hud'; root.appendChild(hud);
    hud.innerHTML = `<div class="side"><div class="blind"><b></b><span></span></div><div class="tgt">目标 <b></b></div><div class="sc">本局得分<b>0</b></div>
      <div class="hb"><div class="hn">选择手牌</div><div class="cm"><span class="ch">0</span><i>×</i><span class="mu">0</span></div></div>
      <div class="cnt"><div>出牌<b class="pl"></b></div><div>换牌<b class="dc"></b></div></div><div class="mo">$<b></b></div><div class="an">第 <b></b> / ${CFG.antes} 局</div></div>
      <div class="charms"></div><div class="cons"></div>
      <div class="btns"><div class="b play">出牌 <small>Enter</small></div><div class="b disc">换牌 <small>D</small></div><div class="b sort">排序 <small>S</small></div><div class="deck"></div></div>
      <div class="tip"></div><div class="pops"></div><div class="big"><div class="bn"></div><div class="bt"></div></div>
      <div class="ov blindsel"><h2></h2><div class="bl"></div><div class="guide"></div><div class="b go">开 局 <small>Enter</small></div></div>
      <div class="ov shop"><h2>霓虹夜市</h2><div class="cash"></div><div class="items"></div><div class="row"><div class="b reroll"></div><div class="b next">下一局 <small>Enter</small></div></div></div>
      <div class="center"></div><div class="toast"></div><div class="fps"></div>`;
    const q = (s) => hud.querySelector(s);
    this.el = { hud, blindB: q('.blind b'), blindS: q('.blind span'), tgt: q('.tgt b'), sc: q('.sc b'), hn: q('.hn'), ch: q('.ch'), mu: q('.mu'), pl: q('.pl'), dc: q('.dc'), mo: q('.mo b'), an: q('.an b'),
      charms: q('.charms'), cons: q('.cons'), deck: q('.deck'), tip: q('.tip'), pops: q('.pops'), big: q('.big'), bn: q('.bn'), bt: q('.bt'), blindsel: q('.blindsel'), shop: q('.shop'), items: q('.items'), cash: q('.cash'), reroll: q('.reroll'),
      center: q('.center'), toast: q('.toast'), fps: q('.fps'), play: q('.play'), disc: q('.disc') };
    q('.play').onclick = () => cb.play(); q('.disc').onclick = () => cb.discard(); q('.sort').onclick = () => cb.sort();
    q('.go').onclick = () => cb.begin(); q('.next').onclick = () => cb.next(); q('.reroll').onclick = () => cb.reroll();
    this.el.items.onclick = (e) => { const d = e.target.closest('[data-i]'); if (d) cb.buy(+d.dataset.i); };
    this.el.charms.onclick = (e) => { const d = e.target.closest('[data-sell]'); if (d) cb.sellCharm(+d.dataset.sell); };
    this.el.cons.onclick = (e) => { const d = e.target.closest('[data-use]'); if (d) cb.useCons(+d.dataset.use); };
    for (const el of hud.querySelectorAll('.b,.charms,.cons,.items')) el.style.pointerEvents = 'auto';
    const mroot = document.createElement('div'); mroot.className = 'mroot'; root.appendChild(mroot); this.menu = new MenuUI(mroot); this.hudT = 0; this.centerT = 0; this.toastT = 0; this.bigT = 0;
  }
  showHud(on) { this.el.hud.style.opacity = on ? 1 : 0; }
  center(t, d = 1.6) { this.el.center.textContent = t; this.el.center.style.opacity = 1; this.centerT = d; }
  toast(t, d = 1.8) { this.el.toast.textContent = t; this.el.toast.style.opacity = 1; this.toastT = d; }
  tip(x, y, t) { const e = this.el.tip; if (!t) { e.style.opacity = 0; return; } e.innerHTML = t; e.style.opacity = 1; e.style.left = x + 'px'; e.style.top = y + 'px'; }
  pop(x, y, text, cls) {
    const d = document.createElement('div'); d.className = 'pop ' + cls; d.textContent = text; d.style.left = x + 'px'; d.style.top = y + 'px';
    this.el.pops.appendChild(d); setTimeout(() => d.remove(), 900);
  }
  bigHand(name, total) { this.el.bn.textContent = name; this.el.bt.textContent = total == null ? '' : fmt(total); this.el.big.style.opacity = 1; this.bigT = 1.4; }
  setCM(chips, mult, name) { this.el.ch.textContent = fmt(chips); this.el.mu.textContent = Math.round(mult * 100) / 100; if (name) this.el.hn.innerHTML = name; this.cmLock = true; }
  update(dt, sim, G) {
    for (const k of ['centerT', 'toastT', 'bigT']) if (this[k] > 0 && (this[k] -= dt) <= 0) this.el[{ centerT: 'center', toastT: 'toast', bigT: 'big' }[k]].style.opacity = 0;
    const e = this.el, boss = sim.boss(), B = BLINDS[sim.blind];
    if (!G.anim && (sim.phase === 'select' || sim.phase === 'shop')) { e.big.style.opacity = 0; e.center.style.opacity = 0; this.bigT = this.centerT = 0; }
    e.blindB.textContent = boss ? `庄家 · ${BOSSES[boss].name}` : B.name; e.blindS.textContent = boss ? BOSSES[boss].desc : `奖励 $${B.reward}`;
    e.blindB.parentNode.classList.toggle('boss', !!boss);
    e.tgt.textContent = fmt(sim.target); e.mo.textContent = sim.money; e.an.textContent = sim.ante;
    e.pl.textContent = sim.playsLeft ?? '-'; e.dc.textContent = sim.discLeft ?? '-';
    if (!G.anim) e.sc.textContent = fmt(sim.phase === 'select' ? 0 : sim.score);
    e.deck.textContent = `牌山 ${sim.wall.length} / ${sim.deck.length}`;
    if (!G.anim) {
      const p = sim.phase === 'play' ? sim.preview() : null;
      if (p) { e.hn.innerHTML = `${HANDS[p.hand].name} <small>Lv${p.level}</small>${p.tags.map((t) => ` <em>${t.name}</em>`).join('')}<i>${HINT[p.hand]}</i>`; e.ch.textContent = fmt(p.chips); e.mu.textContent = Math.round(p.mult * 100) / 100; }
      else { e.hn.textContent = sim.phase === 'play' ? '点击手牌选中，组成牌型' : '—'; e.ch.textContent = '0'; e.mu.textContent = '0'; }
    }
    const canAct = sim.phase === 'play' && !G.anim && sim.sel.size > 0;
    e.play.classList.toggle('off', !canAct); e.disc.classList.toggle('off', !canAct || sim.discLeft <= 0 || sim.sel.size > CFG.maxDiscard);
    const sig = [sim.phase, sim.charms.join(), sim.cons.map((c) => c.id).join(), sim.shop.map((s) => s && s.id).join(), sim.money, sim.ante, sim.blind, sim.rerolls, sim.grow].join('|');
    if (sig === this.sig) return;
    this.sig = sig;
    e.charms.innerHTML = Array.from({ length: CFG.maxCharms }, (_, i) => { const id = sim.charms[i]; if (!id) return '<div class="slot empty"></div>'; const c = CHARMS[id]; return `<div class="slot"><div class="ic">${c.icon}</div><b>${c.name}</b><p>${c.desc}${id === 'grow' ? `（当前 +${sim.grow}）` : ''}</p><span class="sell" data-sell="${i}">卖 $${Math.floor(c.cost / 2)}</span></div>`; }).join('');
    e.cons.innerHTML = Array.from({ length: CFG.maxCons }, (_, i) => { const c = sim.cons[i]; if (!c) return '<div class="slot empty"></div>'; const E = ENCH[c.id]; return `<div class="slot"><div class="ic" style="color:${E.color}">符</div><b>${E.name}</b><p>${E.desc}</p><span class="use" data-use="${i}">使用</span></div>`; }).join('');
    e.blindsel.classList.toggle('show', sim.phase === 'select'); e.shop.classList.toggle('show', sim.phase === 'shop');
    if (sim.phase === 'select') {
      e.blindsel.querySelector('h2').textContent = `第 ${sim.ante} 局`; e.blindsel.querySelector('.guide').innerHTML = sim.ante === 1 && sim.blind === 0 ? GUIDE : '';
      e.blindsel.querySelector('.bl').innerHTML = BLINDS.map((b, i) => { const bs = i === 2 ? sim.bosses[sim.ante - 1] : null, cur = i === sim.blind; return `<div class="bc ${cur ? 'cur' : i < sim.blind ? 'done' : ''} ${bs ? 'boss' : ''}"><b>${bs ? '庄家 · ' + BOSSES[bs].name : b.name}</b><p>${bs ? BOSSES[bs].desc : '无特殊规则'}</p><div class="t">${cur ? '目标 ' + fmt(sim.target) : i < sim.blind ? '已通过' : ''}</div><small>奖励 $${b.reward}</small></div>`; }).join('');
    }
    if (sim.phase === 'shop') {
      const c = sim.cash; e.cash.innerHTML = c ? `过关奖励 $${c.reward} · 剩余出牌 $${c.plays} · 利息 $${c.interest}${c.bonus ? ` · 符咒 $${c.bonus}` : ''} → <b>+$${c.total}</b>` : '';
      e.items.innerHTML = sim.shop.map((it, i) => (it ? `<div class="ware ${it.cost > sim.money ? 'poor' : ''}" data-i="${i}"><small>${i + 1}</small>${itemCard(it)}<div class="cost">$${it.cost}</div></div>` : '<div class="ware sold">已售出</div>')).join('');
      e.reroll.innerHTML = `刷新 $${sim.rerollCost()} <small>R</small>`;
    }
  }
  tileTip(t) { const en = t.ench ? `<br><em>${ENCH[t.ench].name}</em>` : ''; return `${tileName(t)}${en}`; }
}
export { fmt };
