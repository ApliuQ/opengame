// Orbit Factory data: map, items, buildings, recipes, milestones, contracts, upgrades and difficulty.
export const W = 40, H = 30;
export const HUB = { x: 19, z: 14, size: 3 };
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // 0 north (-z), 1 east, 2 south, 3 west
export const ITEMS = {
  iron: { name: '铁矿', color: 0x8d97a8, value: 1, shape: 'rock' },
  copper: { name: '铜矿', color: 0xd9793a, value: 1, shape: 'rock' },
  crystal: { name: '星晶', color: 0x58e8ff, value: 2, shape: 'gem' },
  ironbar: { name: '铁锭', color: 0xc8d2e0, value: 3, shape: 'bar' },
  copperbar: { name: '铜锭', color: 0xffa05a, value: 3, shape: 'bar' },
  lens: { name: '透镜', color: 0x9ff6ff, value: 8, shape: 'disc' },
  gear: { name: '齿轮', color: 0xb8c4d4, value: 8, shape: 'gear' },
  wire: { name: '铜线', color: 0xffb070, value: 3, shape: 'coil' },
  circuit: { name: '电路板', color: 0x4cff9a, value: 25, shape: 'chip' },
  core: { name: '跃迁核心', color: 0xd070ff, value: 120, shape: 'core' }
};
// Ore patches: [item, x0, z0, w, h]
export const PATCHES = [
  ['iron', 9, 6, 5, 5], ['iron', 27, 20, 5, 4], ['copper', 27, 5, 5, 4], ['copper', 8, 20, 5, 4],
  ['crystal', 34, 12, 3, 5], ['crystal', 3, 12, 3, 5]
];
export const ROCKS = [[16, 4], [17, 4], [23, 9], [24, 9], [24, 10], [6, 6], [33, 24], [34, 24], [15, 24], [22, 25], [5, 25], [36, 4], [14, 13], [26, 16]];
export const BUILD = {
  belt: { name: '传送带', key: '1', cost: 2, desc: '把物品沿箭头方向运送' },
  drill: { name: '钻机', key: '2', cost: 40, desc: '只能建在矿脉上，向前方输出矿石' },
  smelter: { name: '熔炉', key: '3', cost: 80, desc: '矿石炼成锭，星晶磨成透镜' },
  assembler: { name: '组装机', key: '4', cost: 150, desc: '按配方组装零件（E 切换配方）' },
  splitter: { name: '分流器', key: '5', cost: 30, desc: '把收到的物品轮流分到其余三个方向' },
  bridge: { name: '立交桥', key: '6', cost: 12, desc: '让两条传送带十字交叉互不干扰，可直接建在直行传送带上' },
  erase: { name: '拆除', key: '7', cost: 0, desc: '拆除建筑，返还 80% 造价' }
};
export const SMELT = { iron: 'ironbar', copper: 'copperbar', crystal: 'lens' };
export const RECIPES = {
  gear: { name: '齿轮', in: { ironbar: 2 }, out: 'gear', n: 1, t: 2 },
  wire: { name: '铜线', in: { copperbar: 1 }, out: 'wire', n: 2, t: 1.5 },
  circuit: { name: '电路板', in: { ironbar: 1, wire: 3 }, out: 'circuit', n: 1, t: 3 },
  core: { name: '跃迁核心', in: { circuit: 2, lens: 1, gear: 2 }, out: 'core', n: 1, t: 5 }
};
export const RECIPE_ORDER = ['gear', 'wire', 'circuit', 'core'];
// Each milestone: deliver n of item to the hub; unlock lists tools or recipes.
export const MILESTONES = [
  { item: 'iron', n: 20, unlock: ['smelter'], text: '解锁熔炉' },
  { item: 'ironbar', n: 20, unlock: ['assembler', 'r:gear'], text: '解锁组装机 · 齿轮配方' },
  { item: 'gear', n: 15, unlock: ['splitter', 'bridge', 'r:wire'], text: '解锁分流器 · 立交桥 · 铜线配方' },
  { item: 'wire', n: 40, unlock: ['r:circuit'], text: '解锁电路板配方' },
  { item: 'circuit', n: 15, unlock: ['lens'], text: '解锁星晶研磨（透镜）' },
  { item: 'lens', n: 15, unlock: ['r:core'], text: '解锁跃迁核心配方' },
  { item: 'core', n: 6, unlock: [], text: '跃迁门框架' },
  { item: 'circuit', n: 60, unlock: [], text: '跃迁门导航阵列' },
  { item: 'core', n: 20, unlock: [], text: '跃迁门能量环' },
  { item: 'core', n: 40, unlock: [], text: '点亮跃迁门 · 胜利' }
];
export const UPGRADES = {
  belt: { name: '传送带速度', step: 0.2, max: 5 },
  drill: { name: '钻机效率', step: 0.25, max: 5 },
  machine: { name: '机器效率', step: 0.25, max: 5 }
};
export const DIFF = {
  easy: { name: '简单', credits: 700, need: 0.6, contract: 1.3 },
  normal: { name: '普通', credits: 400, need: 1, contract: 1 },
  hard: { name: '困难', credits: 250, need: 1.4, contract: 0.8 }
};
export const CFG = { beltSpeed: 2, drillT: 1.6, smeltT: 1.6, buffer: 6, refund: 0.8, contractEvery: 75, contractT: 100, maxTime: 60 * 60 };
