// Greedy auto-player used by self-tests, balance probes and the title-screen demo.
import { best, scorePlay } from './hands.js';
import { CHARMS, key } from './data.js';

const BIG = ['meldpair', 'twomeld', 'twomeldpair', 'threemeld', 'threemeldpair', 'threepair'];
const PREF = ['cat', 'twin', 'heaven', 'moon', 'wind', 'bone', 'big', 'grow', 'dealer', 'still', 'four', 'coin', 'bamboo', 'wan', 'yao', 'even', 'hand', 'swap', 'pure', 'midas', 'pot', 'dragon', 'lone', 'sweep'];
const useful = (t, hand) => {
  let u = 0;
  for (const o of hand) {
    if (o === t) continue;
    if (key(o) === key(t)) u += 3;
    else if (t.suit !== 'z' && o.suit === t.suit) { const d = Math.abs(o.rank - t.rank); if (d === 1) u += 2; else if (d === 2) u += 1; }
  }
  return u + (t.ench ? 2 : 0);
};

export function botAct(sim) {
  if (sim.phase === 'select') return sim.begin();
  if (sim.phase === 'shop') {
    const rank = (id) => (PREF.indexOf(id) < 0 ? 99 : PREF.indexOf(id));
    for (let i = 0; i < sim.shop.length; i++) {
      const it = sim.shop[i];
      if (!it || it.cost > sim.money) continue;
      if (it.kind === 'charm') {
        if (sim.charms.length < sim.maxCharms() && rank(it.id) < 16) return sim.buy(i);
        const worst = sim.charms.reduce((w, id, j) => (rank(id) > rank(sim.charms[w]) ? j : w), 0);
        if (sim.charms.length >= sim.maxCharms() && rank(it.id) + 4 < rank(sim.charms[worst]) && sim.money + 2 >= it.cost) { sim.sell(worst); return sim.buy(i); }
      }
      if (it.kind === 'book' && (BIG.includes(it.id) || sim.money > 12) && sim.money - it.cost >= 2) return sim.buy(i);
      if (it.kind === 'ench' && ['gold', 'fire', 'jade', 'fortune'].includes(it.id) && sim.cons.length < 2 && sim.money - it.cost >= 2) return sim.buy(i);
    }
    if (sim.money - sim.rerollCost() >= 14 && sim.rerolls < 4) return sim.reroll();
    return sim.nextBlind();
  }
  if (sim.phase !== 'play') return false;
  if (sim.cons.length && sim.playIdx === 0) {
    const c = sim.cons[0]; const tiles = sim.hand.slice().sort((a, b) => useful(b, sim.hand) - useful(a, sim.hand)).filter((t) => !t.ench);
    sim.select(c.id === 'fortune' ? [] : tiles.slice(0, c.id === 'clone' ? 1 : 2).map((t) => t.id));
    if (c.id !== 'burn' && sim.useCons(0)) return true;
  }
  const b = scorePlay(sim.hand, sim.ctx(true));
  const need = sim.target - sim.score;
  if (b.total >= need || sim.discLeft === 0 || b.total * sim.playsLeft >= need * 1.6 || b.tiles.length >= 11) { sim.select(b.tiles.map((t) => t.id)); return sim.play(); }
  const keep = new Set(b.tiles.length >= 5 ? b.tiles.map((t) => t.id) : []);
  const junk = sim.hand.filter((t) => !keep.has(t.id)).sort((a, b2) => useful(a, sim.hand) - useful(b2, sim.hand)).slice(0, sim.maxDiscard());
  sim.select(junk.map((t) => t.id));
  return sim.discard();
}
export { PREF, CHARMS };
