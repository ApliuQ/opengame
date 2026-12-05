// Hand detection (best mahjong structure inside a tile selection) and Balatro-style chips x mult scoring.
import { HANDS, SPEC, ORDER, key, tileChips, isTerminal, isDragon } from './data.js';

const NEXT = (k, d) => (k[0] === 'z' ? null : +k.slice(1) + d <= 9 ? k[0] + (+k.slice(1) + d) : null);

function rec(cnt, keys, i, need, groups, noChow) {
  if (!need.m && !need.p && !need.c && !need.u && !need.k) return groups.slice();
  if (i >= keys.length) return null;
  const k = keys[i], c = cnt[k];
  const take = (ks, type, f) => {
    for (const x of ks) cnt[x]--; need[f]--; groups.push({ type, keys: ks });
    const r = rec(cnt, keys, i, need, groups, noChow);
    groups.pop(); need[f]++; for (const x of ks) cnt[x]++;
    return r;
  };
  let r;
  if (c >= 4 && need.k && (r = take([k, k, k, k], 'kong', 'k'))) return r;
  if (c >= 1 && !noChow && (need.c || need.m)) {
    const k2 = NEXT(k, 1), k3 = NEXT(k, 2);
    if (k2 && k3 && cnt[k2] > 0 && cnt[k3] > 0 && (r = take([k, k2, k3], 'chow', need.c ? 'c' : 'm'))) return r;
  }
  if (c >= 3 && (need.u || need.m) && (r = take([k, k, k], 'pung', need.u ? 'u' : 'm'))) return r;
  if (c >= 2 && need.p && (r = take([k, k], 'pair', 'p'))) return r;
  return rec(cnt, keys, i + 1, need, groups, noChow);
}

const SORT_KEY = (t) => (t.suit === 'z' ? 300 + 'ESWNCFP'.indexOf(t.rank) : 'mps'.indexOf(t.suit) * 10 + t.rank);
export const sortTiles = (ts) => ts.slice().sort((a, b) => SORT_KEY(a) - SORT_KEY(b) || a.id - b.id);

export function findGroups(tiles, hand, noChow = false) {
  const cnt = {}; for (const t of tiles) cnt[key(t)] = (cnt[key(t)] || 0) + 1;
  const keys = Object.keys(cnt).sort((a, b) => SORT_KEY({ suit: a[0], rank: a[0] === 'z' ? a[1] : +a.slice(1) }) - SORT_KEY({ suit: b[0], rank: b[0] === 'z' ? b[1] : +b.slice(1) }));
  return rec(cnt, keys, 0, Object.assign({ m: 0, p: 0, c: 0, u: 0, k: 0 }, SPEC[hand]), [], noChow);
}

// Best hand inside the selection. Returns { hand, tiles (scoring subset), groups, chows, pungs, pairs }.
export function best(tiles, noChow = false) {
  if (!tiles.length) return null;
  for (const hand of ORDER) {
    if (HANDS[hand].n > tiles.length || (hand === 'chow' && noChow)) continue;
    const g = findGroups(tiles, hand, noChow);
    if (!g) continue;
    const pool = {}; for (const t of tiles.slice().sort((a, b) => (b.ench ? 1 : 0) - (a.ench ? 1 : 0))) (pool[key(t)] = pool[key(t)] || []).push(t);
    const used = []; for (const gr of g) for (const k of gr.keys) used.push(pool[k].shift());
    return { hand, tiles: used, groups: g, chows: g.filter((x) => x.type === 'chow').length, pungs: g.filter((x) => x.type === 'pung' || x.type === 'kong').length, pairs: g.filter((x) => x.type === 'pair').length };
  }
  const top = tiles.slice().sort((a, b) => (b.ench ? 100 : 0) + tileChips(b) - (a.ench ? 100 : 0) - tileChips(a))[0];
  return { hand: 'single', tiles: [top], groups: [], chows: 0, pungs: 0, pairs: 0 };
}

// ctx: { levels, charms, boss, first, last, discUsed, grow }
export function scorePlay(sel, ctx) {
  const b = best(sel);
  if (!b) return null;
  const H = HANDS[b.hand], lv = (ctx.levels[b.hand] || 1) - 1, has = (id) => ctx.charms.includes(id);
  let chips = H.chips + H.up[0] * lv, mult = H.mult + H.up[1] * lv, money = 0;
  if (ctx.boss === 'half') chips = Math.floor(chips / 2);
  const steps = [];
  const chowIds = new Set(); if (ctx.boss === 'nochow') { let i = 0; for (const g of b.groups) { if (g.type === 'chow') for (let j = 0; j < 3; j++) chowIds.add(b.tiles[i + j].id); i += g.keys.length; } }
  for (const t of b.tiles) {
    if (chowIds.has(t.id) || (ctx.boss === 'nowan' && t.suit === 'm') || (ctx.boss === 'nohonor' && t.suit === 'z')) { steps.push({ id: t.id, dead: true }); continue; }
    let c = tileChips(t), m = 0, x = 1;
    if (t.ench === 'jade') c += 30;
    if (t.ench === 'fire') m += 6;
    if (t.ench === 'gold') x *= has('midas') ? 2.25 : 1.5;
    if (has('wan') && t.suit === 'm') m += 3;
    if (has('coin') && t.suit === 'p') c += 20;
    if (has('bamboo') && t.suit === 's') { c += 8; m += 2; }
    if (has('four') && t.suit === 'z') x *= 1.25;
    if (has('dragon') && isDragon(t)) money++;
    if (has('yao') && isTerminal(t)) c += 30;
    if (has('even') && t.suit !== 'z' && t.rank % 2 === 0) m += 4;
    chips += c; mult = (mult + m) * x;
    steps.push({ id: t.id, c, m, x });
  }
  for (const id of ctx.charms) {
    let c = 0, m = 0, x = 1;
    switch (id) {
      case 'cat': m = 4; break;
      case 'wind': if (b.chows) m = 8; break;
      case 'bone': if (b.pungs) c = 60; break;
      case 'twin': if (b.pairs) x = 1.5; break;
      case 'moon': if (ctx.last) x = 3; break;
      case 'heaven': if (ctx.first) x = 2; break;
      case 'still': if (!ctx.discUsed) m = 15; break;
      case 'grow': m = ctx.grow || 0; break;
      case 'big': if (b.tiles.length >= 9) x = 2; break;
      case 'lone': if (b.hand === 'single' || b.hand === 'pair') x = 4; break;
    }
    if (c || m || x !== 1) { chips += c; mult = (mult + m) * x; steps.push({ charm: id, c, m, x }); }
  }
  const tags = [], live = b.tiles;
  const suits = new Set(live.map((t) => t.suit));
  if (live.length >= 6 && suits.size === 1 && !suits.has('z')) { const x = has('pure') ? 4 : 2; mult *= x; tags.push({ name: '清一色', x }); }
  if (live.length >= 3 && suits.size === 1 && suits.has('z')) { const x = has('pure') ? 6 : 3; mult *= x; tags.push({ name: '字一色', x }); }
  mult = Math.round(mult * 100) / 100;
  return Object.assign(b, { chips, mult, total: Math.floor(chips * mult), steps, tags, money, level: lv + 1 });
}
