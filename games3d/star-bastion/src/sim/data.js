// Static game data: towers, enemies, draft cards and the wave composer. Pure data + pure functions, no rendering.
export const GRID = 19, TILE = 2, CORE = { x: 9, z: 9 };
export const CFG = { coreHp: 20, credits: 260, waves: 25, sell: 0.7, clearBonus: 40, strikeCd: 28, strikeR: 3.2, strikeDmg: 220, maxLv: 3, growPerWave: 4, riftsAt: [7, 15], buildTime: 0 };

// dmg per hit, rof shots/s, range in world units (TILE = 2). air: can hit flyers, ground: can hit walkers.
export const TOWERS = {
  pulse: { name: '脉冲炮', key: 'Digit1', cost: 60, dmg: 7, rof: 3.2, range: 7.5, ground: true, air: true, color: 0x46e0ff, desc: '高射速单体，可打空中' },
  frost: { name: '低温塔', key: 'Digit2', cost: 85, dmg: 3, rof: 1, range: 6, aoe: 6, slow: 0.45, slowT: 1.6, ground: true, air: true, color: 0x9ad8ff, desc: '范围减速 45%' },
  mortar: { name: '等离子迫击', key: 'Digit3', cost: 130, dmg: 46, rof: 0.55, range: 12, minRange: 3, splash: 2.6, ground: true, air: false, color: 0xff8a3a, desc: '远程范围爆炸，不能打空中' },
  rail: { name: '轨道炮', key: 'Digit4', cost: 140, dmg: 95, rof: 0.5, range: 15, pierce: true, ground: true, air: true, color: 0xff4af0, desc: '贯穿直线，无视护甲' },
  tesla: { name: '特斯拉线圈', key: 'Digit5', cost: 150, dmg: 20, rof: 1.25, range: 6.8, chain: 4, ground: true, air: true, color: 0xb88aff, desc: '电弧连锁 4 个目标' },
  flak: { name: '防空导弹', key: 'Digit6', cost: 110, dmg: 34, rof: 1.1, range: 11, splash: 1.8, ground: false, air: true, color: 0x7aff8a, desc: '追踪导弹，专打空中' }
};
export const TOWER_IDS = Object.keys(TOWERS);
export const upCost = (t, lv) => Math.round(TOWERS[t].cost * (lv === 1 ? 0.8 : 1.25));
export const lvMul = (lv) => [1, 1, 1.65, 2.6][lv];

// hp, speed (units/s), armor (flat reduction per hit), reward credits, leak (core damage), air flyer.
export const ENEMIES = {
  crawler: { name: '爬虫', hp: 34, speed: 2.5, armor: 0, reward: 4, leak: 1, r: 0.45 },
  runner: { name: '迅猎者', hp: 24, speed: 4.4, armor: 0, reward: 4, leak: 1, r: 0.4 },
  tank: { name: '甲壳兽', hp: 190, speed: 1.35, armor: 5, reward: 12, leak: 3, r: 0.8 },
  drone: { name: '浮游机', hp: 46, speed: 3.1, armor: 0, reward: 6, leak: 1, r: 0.5, air: true },
  splitter: { name: '分裂母体', hp: 110, speed: 1.9, armor: 1, reward: 8, leak: 2, r: 0.7, split: 3 },
  warden: { name: '护盾机', hp: 95, speed: 2, armor: 2, reward: 10, leak: 2, r: 0.6, shield: 4.5 },
  titan: { name: '泰坦攻城兽', hp: 4200, speed: 0.85, armor: 9, reward: 180, leak: 12, r: 1.6, boss: true },
  hive: { name: '蜂巢母舰', hp: 7600, speed: 0.95, armor: 4, reward: 260, leak: 14, r: 1.8, boss: true, air: true, spawns: 'drone' },
  leviathan: { name: '虚空利维坦', hp: 16000, speed: 0.75, armor: 12, reward: 0, leak: 20, r: 2.2, boss: true, spawns: 'runner', split: 6 }
};
export const hpMul = (w) => 1 + 0.22 * (w - 1) + 0.036 * (w - 1) * (w - 1);

// Draft cards: kind 'unlock' | 'buff' | 'econ' | 'core' | 'skill'. apply() mutates mods (sim.mods) or sim directly.
export const CARDS = {
  u_frost: { kind: 'unlock', tower: 'frost', name: '解锁 · 低温塔', desc: '范围减速，克制快速敌人' },
  u_mortar: { kind: 'unlock', tower: 'mortar', name: '解锁 · 等离子迫击', desc: '远程溅射，克制成群敌人' },
  u_rail: { kind: 'unlock', tower: 'rail', name: '解锁 · 轨道炮', desc: '贯穿直线，无视护甲' },
  u_tesla: { kind: 'unlock', tower: 'tesla', name: '解锁 · 特斯拉线圈', desc: '电弧连锁多个目标' },
  u_flak: { kind: 'unlock', tower: 'flak', name: '解锁 · 防空导弹', desc: '追踪导弹，专打空中' },
  b_pulse: { kind: 'buff', tower: 'pulse', name: '脉冲超频', desc: '脉冲炮伤害 +35%', max: 3 },
  b_frost: { kind: 'buff', tower: 'frost', name: '绝对零度', desc: '减速 +15%，低温塔伤害 ×2', max: 2 },
  b_mortar: { kind: 'buff', tower: 'mortar', name: '聚变弹头', desc: '迫击爆炸范围 +30%，伤害 +25%', max: 3 },
  b_rail: { kind: 'buff', tower: 'rail', name: '磁轨加速', desc: '轨道炮射速 +40%', max: 3 },
  b_tesla: { kind: 'buff', tower: 'tesla', name: '超导线圈', desc: '电弧多连 2 个目标，伤害 +20%', max: 3 },
  b_flak: { kind: 'buff', tower: 'flak', name: '集束导弹', desc: '防空导弹每次多发 1 枚', max: 2 },
  g_range: { kind: 'buff', name: '光学阵列', desc: '所有塔射程 +12%', max: 3 },
  g_rof: { kind: 'buff', name: '全局超频', desc: '所有塔射速 +12%', max: 3 },
  g_crit: { kind: 'buff', name: '弱点分析', desc: '12% 几率造成 2.5 倍暴击', max: 3 },
  g_armor: { kind: 'buff', name: '穿甲涂层', desc: '所有攻击无视 3 点护甲', max: 2 },
  e_cash: { kind: 'econ', name: '紧急拨款', desc: '立即获得 160 信用点' },
  e_interest: { kind: 'econ', name: '星际银行', desc: '每波结束获得结余 8% 利息（上限 40）', max: 1 },
  e_bounty: { kind: 'econ', name: '赏金合约', desc: '击杀奖励 +25%', max: 2 },
  e_discount: { kind: 'econ', name: '模块化建造', desc: '建造与升级费用 -15%', max: 1 },
  c_repair: { kind: 'core', name: '核心修复', desc: '核心耐久 +6（可超过上限）' },
  c_shield: { kind: 'core', name: '相位护盾', desc: '每波第一个漏怪不扣耐久', max: 1 },
  s_strike: { kind: 'skill', name: '轨道打击强化', desc: '轨道打击冷却 -30%，伤害 +50%', max: 2 }
};
export const CARD_IDS = Object.keys(CARDS);

// Wave composition: deterministic from wave number. Returns spawn groups [{kind, n, gap, delay}].
export function composeWave(w) {
  const g = [], add = (kind, n, gap, delay = 0) => g.push({ kind, n: Math.max(1, Math.round(n)), gap, delay });
  if (w === 10) { add('titan', 1, 1, 2); add('crawler', 18, 0.5); add('tank', 3, 3, 6); return g; }
  if (w === 20) { add('hive', 1, 1, 2); add('warden', 6, 2.5, 4); add('runner', 24, 0.35, 8); return g; }
  if (w === 25) { add('leviathan', 1, 1, 4); add('tank', 8, 2.2); add('drone', 20, 0.6, 10); add('splitter', 8, 2, 16); return g; }
  add('crawler', 8 + w * 1.6, Math.max(0.32, 0.9 - w * 0.025));
  if (w >= 2) add('runner', 2 + w * 0.9, 0.55, 3);
  if (w >= 4) add('tank', 1 + w * 0.28, 2.6, 6);
  if (w >= 5 && w % 2 === 1) add('drone', 3 + w * 0.7, 0.7, 4);
  if (w >= 8) add('splitter', 1 + (w - 8) * 0.35, 2.4, 9);
  if (w >= 12) add('warden', 1 + (w - 12) * 0.3, 3, 7);
  if (w >= 16 && w % 2 === 0) add('drone', 6 + w * 0.6, 0.45, 2);
  return g;
}
