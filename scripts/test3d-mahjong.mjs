// Deterministic Neon Mahjong checks (deck, hand detection, scoring, blinds, shop, consumables, bot runs); called from test3d.mjs.
import { Sim as MSim } from '../games3d/neon-mahjong/src/sim/sim.js';
import { botAct as mBot } from '../games3d/neon-mahjong/src/sim/bot.js';
import { makeDeck, CHARMS, CFG as MCFG } from '../games3d/neon-mahjong/src/sim/data.js';
import { best, scorePlay } from '../games3d/neon-mahjong/src/sim/hands.js';

const T = (spec) => spec.split(' ').map((k, i) => ({ id: 1000 + i, suit: k[0], rank: k[0] === 'z' ? k[1] : +k[1], ench: null }));
function run(seed, diff, cap = 20000) { const s = new MSim({ seed, difficulty: diff }); let n = 0; while (!s.over() && n++ < cap) mBot(s); return s; }

export function testMahjong(check) {
  const d = makeDeck(), kinds = {};
  for (const t of d) kinds[t.suit + t.rank] = (kinds[t.suit + t.rank] || 0) + 1;
  check('mahjong: 136-tile deck, 34 kinds x4', d.length === 136 && Object.keys(kinds).length === 34 && Object.values(kinds).every((v) => v === 4));
  const a = run(11, 'normal').summary(), b = run(11, 'normal').summary();
  check('mahjong: same seed -> identical run', JSON.stringify(a) === JSON.stringify(b));
  check('mahjong: chow detected', best(T('m1 m2 m3')).hand === 'chow');
  check('mahjong: pung detected', best(T('p5 p5 p5')).hand === 'pung');
  check('mahjong: seven pairs detected', best(T('m1 m1 m4 m4 p2 p2 p7 p7 s3 s3 s9 s9 zE zE')).hand === 'qidui');
  check('mahjong: complete hand (4 melds + pair) detected', best(T('m1 m2 m3 p4 p5 p6 s7 s8 s9 zC zC zC m9 m9')).hand === 'hu');
  const s = new MSim({ seed: 4 }); s.begin();
  check('mahjong: blind starts with 14 tiles', s.phase === 'play' && s.hand.length === MCFG.hand && s.wall.length === 136 - MCFG.hand);
  const pr = scorePlay(T('m5 m5'), s.ctx());
  check('mahjong: pair scores (10+5+5) x 2', pr.hand === 'pair' && pr.chips === 20 && pr.mult === 2 && pr.total === 40, JSON.stringify([pr.chips, pr.mult]));
  const noBoss = scorePlay(T('m5 m5 m5'), s.ctx()).total, boss = scorePlay(T('m5 m5 m5'), Object.assign(s.ctx(), { boss: 'nowan' })).total;
  check('mahjong: boss 断万 voids man tiles', boss < noBoss, `${boss} < ${noBoss}`);
  const hu = T('m1 m2 m3 p4 p5 p6 s7 s8 s9 zC zC zC m9 m9'), base = scorePlay(hu, s.ctx()).total;
  const moved = Object.keys(CHARMS).filter((c) => scorePlay(hu, Object.assign(s.ctx(), { charms: [c] })).total !== base);
  check('mahjong: most charms change scoring', moved.length >= 12, `${moved.length}/24`);
  s.select(s.hand.slice(0, 3).map((t) => t.id)); const dl = s.discLeft; s.discard();
  check('mahjong: discard refills hand and spends a discard', s.hand.length === MCFG.hand && s.discLeft === dl - 1);
  s.select(s.hand.slice(0, MCFG.maxDiscard + 1).map((t) => t.id));
  check('mahjong: discard limit enforced', !s.discard());
  s.select([s.hand[0].id]); const pl = s.playsLeft; s.play();
  check('mahjong: play scores and spends a play', s.score > 0 && s.playsLeft === pl - 1);
  const lone = new MSim({ seed: 2 }); lone.begin(); while (!lone.over() && lone.phase === 'play') { lone.select([lone.hand[0].id]); lone.play(); }
  check('mahjong: single-tile plays lose the first blind', lone.phase === 'defeat');
  const c = new MSim({ seed: 6 }); c.begin(); c.cons.push({ kind: 'ench', id: 'gold' }); const tid = c.hand[0].id; c.select([tid]);
  check('mahjong: gold seal enchants selected tile', c.useCons(c.cons.length - 1) && c.hand.find((t) => t.id === tid).ench === 'gold');
  const sh = new MSim({ seed: 8 }); let n = 0; while (sh.phase !== 'shop' && !sh.over() && n++ < 500) mBot(sh);
  check('mahjong: clearing a blind opens a 4-item shop with payout', sh.phase === 'shop' && sh.shop.length === 4 && sh.cash && sh.cash.total > 0);
  sh.money = 50; const rc = sh.rerollCost(); sh.reroll();
  check('mahjong: reroll costs money and gets pricier', sh.money === 50 - rc && sh.rerollCost() === rc + 1);
  const it = sh.shop.findIndex((x) => x), m0 = sh.money, cost = sh.shop[it].cost;
  check('mahjong: buying spends money', sh.buy(it) && sh.money === m0 - cost && sh.shop[it] === null);
  const bl = sh.blind; sh.nextBlind();
  check('mahjong: next blind advances', sh.phase === 'select' && sh.blind === (bl + 1) % 3);
  const runs = Array.from({ length: 30 }, (_, i) => run(i + 1, 'normal')), wins = runs.filter((r) => r.phase === 'victory').length;
  const finite = runs.every((r) => Number.isFinite(r.score) && Number.isFinite(r.stats.best));
  check('mahjong: bot wins some normal runs (30 seeds)', wins >= 4, `${wins}/30`);
  check('mahjong: no NaN scores in bot runs', finite);
  const prog = runs.map((r) => r.ante).sort((x, y) => x - y)[15];
  check('mahjong: median bot run reaches ante 5+', prog >= 5, `median ${prog}`);
  const easy = Array.from({ length: 30 }, (_, i) => run(i + 1, 'easy')).filter((r) => r.phase === 'victory').length;
  const hard = Array.from({ length: 30 }, (_, i) => run(i + 1, 'hard')).filter((r) => r.phase === 'victory').length;
  check('mahjong: difficulty ordering easy >= normal >= hard', easy >= wins && wins >= hard, `${easy}/${wins}/${hard}`);
}
