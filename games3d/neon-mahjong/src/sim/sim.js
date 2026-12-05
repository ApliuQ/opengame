// Run state machine: blind select -> play (select / play / discard / consumables) -> shop -> next blind, over 8 antes.
import { CFG, ANTE_BASE, BLINDS, DIFF, HANDS, HAND_IDS, CHARMS, CHARM_IDS, ENCH, ENCH_IDS, BOSSES, BOSS_IDS, makeDeck } from './data.js';
import { best, scorePlay, sortTiles } from './hands.js';
export * from './data.js';

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Sim {
  constructor({ seed = 1, difficulty = 'normal' } = {}) {
    this.seed = seed; this.rng = mulberry(seed); this.difficulty = difficulty; this.D = DIFF[difficulty] || DIFF.normal;
    this.deck = makeDeck(); this.nextId = this.deck.length;
    this.money = this.D.money; this.ante = 1; this.blind = 0; this.phase = 'select';
    this.charms = []; this.cons = []; this.levels = Object.fromEntries(HAND_IDS.map((h) => [h, 1]));
    this.bosses = Array.from({ length: CFG.antes }, () => BOSS_IDS[Math.floor(this.rng() * BOSS_IDS.length)]);
    this.hand = []; this.wall = []; this.sel = new Set(); this.score = 0; this.events = [];
    this.grow = 0; this.shop = []; this.rerolls = 0; this.sortMode = 'suit';
    this.stats = { plays: 0, discards: 0, best: 0, bestHand: null, hands: {}, blinds: 0, money: 0 };
    this.last = null; this.time = 0;
  }
  boss() { return this.blind === 2 ? this.bosses[this.ante - 1] : null; }
  get target() { return Math.round(ANTE_BASE[this.ante - 1] * BLINDS[this.blind].k * this.D.target * (this.boss() === 'wall' ? 1.5 : 1) / 10) * 10; }
  maxCharms() { return CFG.maxCharms; }
  maxDiscard() { return CFG.maxDiscard; }
  handSize() { return CFG.hand + (this.charms.includes('hand') ? 1 : 0) - (this.boss() === 'tight' ? 2 : 0); }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  ev(type, o = {}) { this.events.push(Object.assign({ type }, o)); }
  draw() {
    const n = this.handSize() - this.hand.length, got = [];
    for (let i = 0; i < n && this.wall.length; i++) got.push(this.wall.pop());
    this.hand.push(...got); this.resort();
    if (got.length) this.ev('draw', { ids: got.map((t) => t.id) });
    return got;
  }
  resort() { this.hand = this.sortMode === 'suit' ? sortTiles(this.hand) : this.hand.slice().sort((a, b) => (a.suit === 'z' ? 10 : a.rank) - (b.suit === 'z' ? 10 : b.rank) || a.suit.localeCompare(b.suit) || a.id - b.id); }
  setSort(m) { this.sortMode = m; this.resort(); this.ev('sort'); }
  begin() {
    if (this.phase !== 'select') return false;
    this.phase = 'play'; this.score = 0; this.playIdx = 0; this.discUsed = 0; this.sel.clear(); this.hand = [];
    this.playsLeft = CFG.plays + (this.charms.includes('dealer') ? 1 : 0) - (this.boss() === 'short' ? 1 : 0);
    this.discLeft = CFG.discards + (this.charms.includes('swap') ? 1 : 0);
    this.wall = this.shuffle(this.deck.slice());
    this.ev('blind', { ante: this.ante, blind: this.blind, boss: this.boss(), target: this.target });
    this.draw(); return true;
  }
  toggle(id) {
    if (this.phase !== 'play' || !this.hand.some((t) => t.id === id)) return false;
    this.sel.has(id) ? this.sel.delete(id) : this.sel.add(id); return true;
  }
  select(ids) { this.sel = new Set(ids.filter((id) => this.hand.some((t) => t.id === id))); }
  selected() { return this.hand.filter((t) => this.sel.has(t.id)); }
  ctx(preview = false) { return { levels: this.levels, charms: this.charms, boss: this.boss(), first: this.playIdx === 0, last: this.playsLeft === 1, discUsed: this.discUsed, grow: this.grow, preview }; }
  preview() { const s = this.selected(); return s.length ? scorePlay(s, this.ctx(true)) : null; }
  play() {
    const s = this.selected();
    if (this.phase !== 'play' || !s.length || this.playsLeft <= 0) return false;
    const r = scorePlay(s, this.ctx());
    if (r.chows && this.charms.includes('grow')) this.grow++;
    this.score += r.total; this.money += r.money; this.playsLeft--; this.playIdx++;
    this.stats.plays++; this.stats.hands[r.hand] = (this.stats.hands[r.hand] || 0) + 1;
    if (r.total > this.stats.best) { this.stats.best = r.total; this.stats.bestHand = r.hand; }
    this.hand = this.hand.filter((t) => !this.sel.has(t.id)); this.sel.clear(); this.last = r;
    this.ev('play', { result: r, ids: s.map((t) => t.id) });
    if (this.score >= this.target) return this.clear(), true;
    if (this.playsLeft <= 0) { this.phase = 'defeat'; this.ev('defeat'); return true; }
    this.draw(); return true;
  }
  discard() {
    const s = this.selected();
    if (this.phase !== 'play' || !s.length || s.length > CFG.maxDiscard || this.discLeft <= 0) return false;
    this.discLeft--; this.discUsed++; this.stats.discards++;
    if (this.boss() === 'tax') this.money = Math.max(0, this.money - 1);
    this.hand = this.hand.filter((t) => !this.sel.has(t.id)); this.sel.clear();
    this.ev('discard', { ids: s.map((t) => t.id) }); this.draw(); return true;
  }
  useCons(i) {
    const c = this.cons[i]; if (!c || this.phase !== 'play') return false;
    const s = this.selected(), E = ENCH[c.id];
    if (c.kind === 'ench' && c.id !== 'fortune' && (!s.length || s.length > E.n)) return false;
    if (c.id === 'fortune') { const g = Math.min(20, this.money); this.money += g; }
    else if (c.id === 'clone') { const t = s[0], n = { id: this.nextId++, suit: t.suit, rank: t.rank, ench: t.ench }; this.deck.push(n); this.wall.splice(Math.floor(this.rng() * (this.wall.length + 1)), 0, n); }
    else if (c.id === 'burn') { const ids = new Set(s.map((t) => t.id)); this.deck = this.deck.filter((t) => !ids.has(t.id)); this.hand = this.hand.filter((t) => !ids.has(t.id)); this.draw(); }
    else for (const t of s) t.ench = c.id;
    this.cons.splice(i, 1); this.sel.clear(); this.ev('cons', { id: c.id, ids: s.map((t) => t.id) }); return true;
  }
  clear() {
    const B = BLINDS[this.blind]; let gain = B.reward + this.playsLeft;
    const interest = Math.min(CFG.interestCap, Math.floor(this.money / 5));
    if (this.charms.includes('pot')) gain += 4;
    if (this.charms.includes('sweep')) gain += this.discLeft;
    this.cash = { reward: B.reward, plays: this.playsLeft, interest, bonus: gain - B.reward - this.playsLeft, total: gain + interest };
    this.money += gain + interest; this.stats.money += gain + interest; this.stats.blinds++;
    this.ev('cleared', { cash: this.cash });
    if (this.ante === CFG.antes && this.blind === 2) { this.phase = 'victory'; this.ev('victory'); return; }
    this.phase = 'shop'; this.rerolls = 0; this.rollShop();
  }
  offer() {
    const r = this.rng();
    if (r < 0.5) {
      const pool = CHARM_IDS.filter((id) => !this.charms.includes(id) && !this.shop.some((s) => s && s.id === id));
      const id = pool[Math.floor(this.rng() * pool.length)]; return { kind: 'charm', id, cost: CHARMS[id].cost };
    }
    if (r < 0.78) { const hand = HAND_IDS[Math.floor(this.rng() * HAND_IDS.length)]; return { kind: 'book', id: hand, cost: 3 }; }
    const id = ENCH_IDS[Math.floor(this.rng() * ENCH_IDS.length)]; return { kind: 'ench', id, cost: ENCH[id].cost };
  }
  rollShop() { this.shop = []; for (let i = 0; i < 4; i++) this.shop.push(this.offer()); this.ev('shop'); }
  rerollCost() { return CFG.reroll + this.rerolls; }
  reroll() { if (this.phase !== 'shop' || this.money < this.rerollCost()) return false; this.money -= this.rerollCost(); this.rerolls++; this.rollShop(); return true; }
  buy(i) {
    const it = this.shop[i]; if (this.phase !== 'shop' || !it || it.cost > this.money) return false;
    if (it.kind === 'charm') { if (this.charms.length >= CFG.maxCharms) return false; this.charms.push(it.id); }
    else if (it.kind === 'book') this.levels[it.id]++;
    else { if (this.cons.length >= CFG.maxCons) return false; this.cons.push({ kind: 'ench', id: it.id }); }
    this.money -= it.cost; this.shop[i] = null; this.ev('buy', { item: it }); return true;
  }
  sell(i) { const id = this.charms[i]; if (!id || (this.phase !== 'shop' && this.phase !== 'play')) return false; this.charms.splice(i, 1); this.money += Math.floor(CHARMS[id].cost / 2); this.ev('sell', { id }); return true; }
  moveCharm(i, d) { const j = i + d; if (j < 0 || j >= this.charms.length) return false; [this.charms[i], this.charms[j]] = [this.charms[j], this.charms[i]]; return true; }
  nextBlind() {
    if (this.phase !== 'shop') return false;
    this.blind++; if (this.blind > 2) { this.blind = 0; this.ante++; }
    this.phase = 'select'; this.shop = []; this.ev('next'); return true;
  }
  over() { return this.phase === 'victory' || this.phase === 'defeat'; }
  summary() {
    return { phase: this.phase, ante: this.ante, blind: this.blind, boss: this.boss(), target: this.target, score: this.score, money: this.money, playsLeft: this.playsLeft, discLeft: this.discLeft,
      hand: this.hand.map((t) => t.suit + t.rank + (t.ench ? ':' + t.ench : '')), sel: [...this.sel], charms: this.charms.slice(), cons: this.cons.map((c) => c.id), deck: this.deck.length, wall: this.wall.length,
      shop: this.shop.map((s) => s && s.kind + ':' + s.id), levels: Object.assign({}, this.levels), stats: JSON.parse(JSON.stringify(this.stats)) };
  }
}
export { best, scorePlay, HANDS, BOSSES };
