// Static game data: tiles, hand types, charms, consumables, boss rules and blind targets.
export const SUITS = ['m', 'p', 's'];
export const HONORS = ['E', 'S', 'W', 'N', 'C', 'F', 'P'];
export const SUIT_NAME = { m: '万', p: '筒', s: '条', z: '字' };
export const HONOR_NAME = { E: '东', S: '南', W: '西', N: '北', C: '中', F: '发', P: '白' };
export const key = (t) => t.suit + t.rank;
export const tileChips = (t) => (t.suit === 'z' ? 10 : t.rank);
export const isTerminal = (t) => t.suit !== 'z' && (t.rank === 1 || t.rank === 9);
export const isDragon = (t) => t.suit === 'z' && 'CFP'.includes(t.rank);
export const tileName = (t) => (t.suit === 'z' ? HONOR_NAME[t.rank] : '一二三四五六七八九'[t.rank - 1] + SUIT_NAME[t.suit]);
export function makeDeck() {
  const d = []; let id = 0;
  for (const s of SUITS) for (let r = 1; r <= 9; r++) for (let c = 0; c < 4; c++) d.push({ id: id++, suit: s, rank: r, ench: null });
  for (const h of HONORS) for (let c = 0; c < 4; c++) d.push({ id: id++, suit: 'z', rank: h, ench: null });
  return d;
}

// up = [chips, mult] gained per level.
export const HANDS = {
  single: { name: '单张', chips: 5, mult: 1, up: [10, 1], n: 1 },
  pair: { name: '对子', chips: 10, mult: 2, up: [15, 1], n: 2 },
  twopair: { name: '两对', chips: 20, mult: 2, up: [20, 1], n: 4 },
  chow: { name: '顺子', chips: 30, mult: 3, up: [20, 2], n: 3 },
  pung: { name: '刻子', chips: 35, mult: 3, up: [25, 2], n: 3 },
  threepair: { name: '三对', chips: 40, mult: 3, up: [25, 3], n: 6 },
  meldpair: { name: '搭将', chips: 45, mult: 4, up: [25, 3], n: 5 },
  twomeld: { name: '双搭', chips: 55, mult: 4, up: [30, 3], n: 6 },
  twomeldpair: { name: '双搭一将', chips: 75, mult: 5, up: [35, 3], n: 8 },
  kong: { name: '开杠', chips: 80, mult: 6, up: [30, 3], n: 4 },
  threemeld: { name: '三搭', chips: 95, mult: 7, up: [40, 4], n: 9 },
  threemeldpair: { name: '三搭一将', chips: 120, mult: 9, up: [45, 4], n: 11 },
  qidui: { name: '七对子', chips: 160, mult: 12, up: [45, 4], n: 14 },
  hu: { name: '胡牌', chips: 200, mult: 16, up: [50, 4], n: 14 }
};
export const HAND_IDS = Object.keys(HANDS);
// Structure each hand needs: c chow, u pung, m meld (chow or pung), p pair, k kong.
export const SPEC = {
  hu: { m: 4, p: 1 }, qidui: { p: 7 }, threemeldpair: { m: 3, p: 1 }, threemeld: { m: 3 }, kong: { k: 1 },
  twomeldpair: { m: 2, p: 1 }, twomeld: { m: 2 }, meldpair: { m: 1, p: 1 }, threepair: { p: 3 },
  pung: { u: 1 }, chow: { c: 1 }, twopair: { p: 2 }, pair: { p: 1 }
};
export const ORDER = HAND_IDS.filter((h) => h !== 'single').sort((a, b) => HANDS[b].chips * HANDS[b].mult - HANDS[a].chips * HANDS[a].mult);

export const CHARMS = {
  cat: { name: '招财猫', desc: '+4 倍率', cost: 4, icon: '猫' },
  wind: { name: '顺风旗', desc: '牌型含顺子时 +8 倍率', cost: 5, icon: '顺' },
  bone: { name: '刻骨铭心', desc: '牌型含刻子或杠时 +60 筹码', cost: 5, icon: '刻' },
  twin: { name: '成双玉佩', desc: '牌型含对子时 ×1.5 倍率', cost: 6, icon: '双' },
  wan: { name: '万贯家财', desc: '每张计分的万子 +3 倍率', cost: 6, icon: '万' },
  coin: { name: '铜钱串', desc: '每张计分的筒子 +20 筹码', cost: 5, icon: '筒' },
  bamboo: { name: '青竹简', desc: '每张计分的条子 +8 筹码 +2 倍率', cost: 5, icon: '竹' },
  four: { name: '四方风', desc: '每张计分的字牌 ×1.25 倍率', cost: 7, icon: '风' },
  dragon: { name: '三元令', desc: '每张计分的中/发/白 +$1', cost: 5, icon: '中' },
  moon: { name: '海底捞月', desc: '盲注的最后一手 ×3 倍率', cost: 7, icon: '月' },
  heaven: { name: '天和', desc: '盲注的第一手 ×2 倍率', cost: 6, icon: '天' },
  still: { name: '守株待兔', desc: '本盲注未换牌时 +15 倍率', cost: 5, icon: '兔' },
  grow: { name: '积少成多', desc: '每打出含顺子的牌型，永久 +1 倍率', cost: 6, icon: '积' },
  yao: { name: '幺九令', desc: '每张计分的一、九 +30 筹码', cost: 5, icon: '幺' },
  even: { name: '双数签', desc: '每张计分的二四六八 +4 倍率', cost: 5, icon: '偶' },
  big: { name: '满贯', desc: '计分牌 ≥ 9 张时 ×2 倍率', cost: 7, icon: '满' },
  lone: { name: '单骑走天涯', desc: '单张或对子 ×4 倍率', cost: 5, icon: '骑' },
  pot: { name: '聚宝盆', desc: '每个盲注结束 +$4', cost: 6, icon: '盆' },
  hand: { name: '千手观牌', desc: '手牌上限 +1', cost: 6, icon: '手' },
  swap: { name: '换手如风', desc: '每个盲注换牌 +1 次', cost: 5, icon: '换' },
  dealer: { name: '连庄', desc: '每个盲注出牌 +1 次', cost: 8, icon: '庄' },
  midas: { name: '点金手', desc: '金牌计分时改为 ×2.25', cost: 6, icon: '金' },
  pure: { name: '一色到底', desc: '清一色 / 字一色的倍率再 ×2', cost: 7, icon: '色' },
  sweep: { name: '扫地僧', desc: '盲注结束时每剩 1 次换牌 +$1', cost: 4, icon: '僧' }
};
export const CHARM_IDS = Object.keys(CHARMS);

export const ENCH = {
  gold: { name: '金漆', desc: '选 2 张手牌镀金：计分时 ×1.5 倍率', n: 2, cost: 4, color: '#ffcf4a' },
  jade: { name: '翡翠', desc: '选 2 张手牌化玉：计分时 +30 筹码', n: 2, cost: 3, color: '#4affb0' },
  fire: { name: '火漆', desc: '选 2 张手牌点火：计分时 +6 倍率', n: 2, cost: 3, color: '#ff6a3a' },
  clone: { name: '拓印', desc: '把 1 张手牌复制进牌山', n: 1, cost: 3, color: '#9ad8ff' },
  burn: { name: '焚牌', desc: '把至多 2 张手牌永久移出牌山', n: 2, cost: 3, color: '#c46aff' },
  fortune: { name: '财神', desc: '金钱翻倍（最多 +$20）', n: 0, cost: 4, color: '#ffe680' }
};
export const ENCH_IDS = Object.keys(ENCH);

export const BOSSES = {
  nowan: { name: '断万', desc: '万子不计分' },
  nohonor: { name: '无字天书', desc: '字牌不计分' },
  nochow: { name: '禁顺', desc: '顺子里的牌不计筹码与效果' },
  short: { name: '短庄', desc: '出牌次数 -1' },
  tight: { name: '紧手', desc: '手牌上限 -2' },
  tax: { name: '抽水', desc: '每次换牌扣 $1' },
  wall: { name: '高墙', desc: '目标分再 ×1.5' },
  half: { name: '腰斩', desc: '牌型基础筹码减半' }
};
export const BOSS_IDS = Object.keys(BOSSES);

export const CFG = { antes: 8, plays: 4, discards: 3, hand: 14, money: 4, maxCharms: 5, maxCons: 2, maxDiscard: 6, reroll: 5, interestCap: 5 };
export const ANTE_BASE = [300, 650, 1300, 2500, 4500, 7500, 12000, 18000];
export const BLINDS = [{ name: '小盲注', k: 1, reward: 3 }, { name: '大盲注', k: 1.5, reward: 4 }, { name: '庄家', k: 1.8, reward: 5 }];
export const DIFF = { easy: { target: 0.7, money: 6 }, normal: { target: 0.88, money: 4 }, hard: { target: 1.15, money: 3 } };
