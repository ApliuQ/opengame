// DOM HUD and menus. Menus are data-driven: {title, sub, info, html, items:[{label, value?, act?, adjust?, disabled?}], back?}.
const $ = (h) => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; };
export class UI {
  constructor(root) {
    this.root = root;
    root.innerHTML = `<div class="hud"><div class="vignette"></div>
      <div class="bars"><div class="bar hp"><b></b><i></i></div><div class="bar st"><i></i></div><div class="bar mp"><i></i></div>
      <div class="row"><div class="focus"><span><i></i></span><span><i></i></span><span><i></i></span></div>
      <div class="icon gourd">葫芦 <span>4</span></div><div class="icon spell">定身 <span></span></div></div></div>
      <div class="spirit">灵蕴 <span>0</span></div>
      <div class="boss"><div class="name"></div><div class="bar"><b></b><i></i></div></div>
      <div class="lockon"></div><div class="prompt"></div><div class="toast"></div><div class="nums"></div></div>
      <div class="banner"></div><div class="menu"></div><div class="fade"></div><div class="fps"></div>`;
    const q = (s) => root.querySelector(s);
    this.el = { hud: q('.hud'), hp: q('.bar.hp i'), hpLag: q('.bar.hp b'), st: q('.bar.st i'), mp: q('.bar.mp i'), hpBar: q('.bar.hp'), stBar: q('.bar.st'), mpBar: q('.bar.mp'),
      focus: [...root.querySelectorAll('.focus span')], gourd: q('.gourd span'), spell: q('.icon.spell'), spellT: q('.icon.spell span'), spirit: q('.spirit span'),
      boss: q('.boss'), bossName: q('.boss .name'), bossHp: q('.boss .bar i'), bossLag: q('.boss .bar b'), lock: q('.lockon'), prompt: q('.prompt'),
      toast: q('.toast'), nums: q('.nums'), banner: q('.banner'), menu: q('.menu'), fade: q('.fade'), fps: q('.fps'), vig: q('.vignette') };
    this.cur = null; this.sel = 0; this.bannerT = 0; this.nums = [];
  }
  hud(p, spellCd, spirit) {
    const e = this.el, w = (x, m) => Math.max(0, Math.min(100, (x / m) * 100)) + '%';
    e.hp.style.width = w(p.hp, p.maxHp); e.hpLag.style.width = w(p.hp, p.maxHp);
    e.st.style.width = w(p.st, p.maxSt); e.mp.style.width = w(p.mana, p.maxMana);
    e.hpBar.style.width = Math.min(100, (p.maxHp / 120) * 72) + '%'; e.stBar.style.width = Math.min(100, (p.maxSt / 100) * 62) + '%'; e.mpBar.style.width = Math.min(100, (p.maxMana / 100) * 52) + '%';
    e.focus.forEach((s, i) => { const k = Math.max(0, Math.min(1, (p.focus - i * 100) / 100)); s.firstChild.style.width = k * 100 + '%'; s.classList.toggle('full', k >= 1); });
    e.gourd.textContent = p.gourd + '/' + p.maxGourd;
    e.spell.classList.toggle('cd', spellCd > 0 || p.mana < 45); e.spellT.textContent = spellCd > 0 ? Math.ceil(spellCd) + 's' : 'Q';
    e.spirit.textContent = spirit;
    e.vig.style.boxShadow = `inset 0 0 ${160}px rgba(160,0,0,${p.hp / p.maxHp < 0.3 ? 0.55 + Math.sin(performance.now() / 200) * 0.15 : 0})`;
  }
  boss(name, hp, max) {
    const e = this.el;
    if (!name) { e.boss.style.display = 'none'; return; }
    e.boss.style.display = 'block'; e.bossName.textContent = name;
    const w = Math.max(0, hp / max * 100) + '%'; e.bossHp.style.width = w; e.bossLag.style.width = w;
  }
  lockAt(x, y, on) { const s = this.el.lock.style; s.display = on ? 'block' : 'none'; if (on) { s.left = x + 'px'; s.top = y + 'px'; } }
  prompt(t) { const e = this.el.prompt; e.style.display = t ? 'block' : 'none'; if (t && e.textContent !== t) e.textContent = t; }
  banner(t, sub = '', dur = 3) { const b = this.el.banner; b.innerHTML = t + (sub ? `<small>${sub}</small>` : ''); b.style.opacity = 1; this.bannerT = dur; }
  toast(t) { const d = $(`<div>${t}</div>`); this.el.toast.appendChild(d); setTimeout(() => d.remove(), 4000); }
  num(x, y, text, cls = '') { const d = $(`<div class="num ${cls}">${text}</div>`); this.el.nums.appendChild(d); this.nums.push({ d, x, y, t: 0 }); if (this.nums.length > 40) this.nums.shift().d.remove(); }
  fade(on) { this.el.fade.style.opacity = on ? 1 : 0; }
  showHud(on) { this.el.hud.style.opacity = on ? 1 : 0; }
  update(dt) {
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) this.el.banner.style.opacity = 0; }
    for (const n of this.nums) { n.t += dt; n.d.style.left = n.x + 'px'; n.d.style.top = n.y - n.t * 60 + 'px'; n.d.style.opacity = 1 - n.t / 0.9; if (n.t > 0.9) { n.d.remove(); n.dead = true; } }
    this.nums = this.nums.filter((n) => !n.dead);
  }
  // —— menus ——
  open(m) { if (!this.mmBound) { this.mmBound = true; addEventListener('mousemove', (e) => { if (e.movementX || e.movementY) this.hoverOk = true; }); } if (this.cur !== m) { this.openedAt = performance.now(); this.hoverOk = false; } this.cur = m; this.bannerT = 0; const b = this.el.banner; b.style.transition = 'none'; b.style.opacity = 0; void b.offsetWidth; b.style.transition = ''; this.sel = Math.max(0, m.items.findIndex((i) => !i.disabled)); this.render(); }
  close() { this.cur = null; this.el.menu.classList.remove('show'); this.el.menu.innerHTML = ''; }
  render() {
    const m = this.cur, el = this.el.menu; if (!m) return;
    el.className = 'menu show';
    el.innerHTML = (m.title ? (m.big ? `<h1>${m.title}</h1>` : `<h2>${m.title}</h2>`) : '') + (m.sub ? `<div class="sub">${m.sub}</div>` : '') + (m.info ? `<div class="info">${m.info}</div>` : '') + (m.html || '') +
      m.items.map((it, i) => `<div class="item${i === this.sel ? ' sel' : ''}${it.disabled ? ' dis' : ''}" data-i="${i}">${typeof it.label === 'function' ? it.label() : it.label}${it.value ? `<span class="v">${it.value()}</span>` : ''}</div>`).join('') +
      (m.hint ? `<div class="hint">${m.hint}</div>` : '');
    el.querySelectorAll('.item').forEach((d) => {
      const i = +d.dataset.i;
      // A cursor resting where a new menu appears must not change the selection until the mouse actually moves.
      d.onmouseenter = () => { if (this.hoverOk && this.sel !== i) { this.sel = i; this.render(); } };
      d.onclick = (ev) => { this.sel = i; this.activate(ev.shiftKey ? -1 : 1); };
      d.oncontextmenu = (ev) => { ev.preventDefault(); this.sel = i; this.adjust(-1); };
    });
  }
  move(d) { const m = this.cur; if (!m) return; const n = m.items.length; let s = this.sel; for (let k = 0; k < n; k++) { s = (s + d + n) % n; if (!m.items[s].disabled) break; } this.sel = s; this.onSound?.(); this.render(); }
  adjust(d) { const it = this.cur?.items[this.sel]; if (it?.adjust) { it.adjust(d); this.onSound?.(); this.render(); } }
  activate(d = 1) { const it = this.cur?.items[this.sel]; if (!it || it.disabled) return; this.onSound?.(); if (it.adjust && !it.act) return this.adjust(d); it.act?.(); if (this.cur) this.render(); }
  // Ignore a back request in the same key press that opened the menu (e.g. Esc that also released pointer lock).
  back() { if (performance.now() - (this.openedAt || 0) < 250) return; if (this.cur?.back) { this.onSound?.(); this.cur.back(); } }
  nav(inp) {
    if (!this.cur) return;
    if (inp.pressed('up')) this.move(-1); if (inp.pressed('down')) this.move(1);
    if (inp.pressed('left')) this.adjust(-1); if (inp.pressed('right')) this.adjust(1);
    if (inp.pressed('confirm') || inp.pressed('interact') || (inp.pressed('dodge') && inp.lastDevice === 'kbm')) this.activate();
    if (inp.pressed('pause') || inp.pressed('sprint') && inp.lastDevice === 'pad') this.back();
  }
}
