// Static data for Last Outpost: map walls, windows, obstacles, buyables, weapons, perks, power-ups, zombie types and wave pacing.
export const WALL_H = 2.8, SILL = 0.9, LINTEL = 2.1, EYE = 1.6, PLAYER_R = 0.35, ZOMBIE_R = 0.34, PLANKS = 6;
// Areas are axis-aligned interiors [x0, z0, x1, z1]; B is locked behind the door until bought.
export const AREAS = { A: [-10, -10, 10, 10], B: [10, -7, 24, 7] };
// Windows: barricaded openings zombies tear through. n = outward normal.
export const WINDOWS = [
  { id: 0, area: 'A', x: -5, z: -10, n: [0, -1] }, { id: 1, area: 'A', x: 5, z: -10, n: [0, -1] },
  { id: 2, area: 'A', x: -10, z: 2, n: [-1, 0] }, { id: 3, area: 'A', x: 0, z: 10, n: [0, 1] },
  { id: 4, area: 'B', x: 17, z: -7, n: [0, -1] }, { id: 5, area: 'B', x: 17, z: 7, n: [0, 1] }, { id: 6, area: 'B', x: 24, z: 0, n: [1, 0] }
];
export const DOOR = { x: 10, z: 0, w: 2.4, cost: 750 };
// Wall lines: [x0, z0, x1, z1]; openings are cut where windows or the door sit on the line.
export const WALL_LINES = [[-10, -10, 10, -10], [-10, 10, 10, 10], [-10, -10, -10, 10], [10, -10, 10, -7], [10, 7, 10, 10], [10, -7, 10, 7], [10, -7, 24, -7], [10, 7, 24, 7], [24, -7, 24, 7]];
// Solid props inside the compound: [x0, z0, x1, z1, height, kind].
export const PROPS = [
  [-6.2, -5.2, -4.0, -0.8, 1.45, 'car'], [3.4, 3.4, 4.6, 4.6, 1.2, 'crate'], [4.6, 3.6, 5.6, 4.6, 0.9, 'crate'], [-7.2, 6.4, -5.6, 7.6, 1.3, 'generator'],
  [6.4, -6.6, 7.6, -5.4, 1.0, 'barrels'], [-1.2, -1.2, 1.2, -0.4, 0.95, 'sandbags'],
  [13, -4.6, 19, -3.7, 2.2, 'shelf'], [13, 3.7, 19, 4.6, 2.2, 'shelf'], [21, -2, 22.5, -0.5, 1.3, 'crate'],
  [8.4, -9.6, 9.6, -8.6, 2.0, 'perk'], [-9.6, 8.6, -8.6, 9.6, 2.0, 'perk'], [22.6, -6.6, 23.6, -5.6, 2.0, 'perk'], [19.2, 5.8, 20.8, 6.6, 0.9, 'box']
];
export const WEAPONS = {
  pistol: { name: '手枪', dmg: 40, head: 3, rpm: 320, auto: false, mag: 8, reserve: 64, reload: 1.4, spread: 0.012, pellets: 1, range: 40, kick: 0.018, model: 'pistol' },
  shotgun: { name: '霰弹枪', dmg: 30, head: 1.6, rpm: 75, auto: false, mag: 6, reserve: 42, reload: 2.4, spread: 0.075, pellets: 8, range: 14, kick: 0.06, model: 'shotgun' },
  smg: { name: '冲锋枪', dmg: 34, head: 2.5, rpm: 720, auto: true, mag: 30, reserve: 210, reload: 1.9, spread: 0.03, pellets: 1, range: 30, kick: 0.009, model: 'smg' },
  rifle: { name: '突击步枪', dmg: 62, head: 2.5, rpm: 560, auto: true, mag: 30, reserve: 240, reload: 2.3, spread: 0.016, pellets: 1, range: 60, kick: 0.014, model: 'rifle' },
  lmg: { name: '轻机枪', dmg: 70, head: 2.2, rpm: 620, auto: true, mag: 75, reserve: 300, reload: 3.8, spread: 0.028, pellets: 1, range: 60, kick: 0.012, model: 'lmg' },
  raygun: { name: '雷霆炮', dmg: 900, head: 1, rpm: 200, auto: false, mag: 20, reserve: 140, reload: 2.6, spread: 0.004, pellets: 1, range: 60, kick: 0.03, model: 'raygun', splash: 2.6, bolt: true }
};
// Wall buys: same price refills ammo at half cost when the gun is already owned.
export const BUYS = [
  { id: 'shotgun', kind: 'weapon', w: 'shotgun', cost: 500, x: -9.55, z: -6, area: 'A', face: [1, 0] },
  { id: 'smg', kind: 'weapon', w: 'smg', cost: 1000, x: 0, z: -9.55, area: 'A', face: [0, 1] },
  { id: 'jugg', kind: 'perk', perk: 'jugg', cost: 2500, x: 9, z: -8.1, area: 'A', face: [0, 1] },
  { id: 'speed', kind: 'perk', perk: 'speed', cost: 2000, x: -8.1, z: 9.1, area: 'A', face: [1, 0] },
  { id: 'door', kind: 'door', cost: DOOR.cost, x: 9.4, z: 0, area: 'A', face: [-1, 0] },
  { id: 'rifle', kind: 'weapon', w: 'rifle', cost: 1400, x: 14, z: -6.55, area: 'B', face: [0, 1] },
  { id: 'tap', kind: 'perk', perk: 'tap', cost: 2000, x: 23.1, z: -5.1, area: 'B', face: [0, 1] },
  { id: 'box', kind: 'box', cost: 950, x: 20, z: 5.3, area: 'B', face: [0, -1] }
];
export const BOX_POOL = ['shotgun', 'smg', 'rifle', 'lmg', 'raygun', 'lmg', 'rifle'];
export const PERKS = {
  jugg: { name: '铁壁', desc: '生命上限 100 → 250', color: 0xd03a2a },
  speed: { name: '快手', desc: '换弹速度 ×2', color: 0x3ad06a },
  tap: { name: '连击', desc: '射速 ×1.35，伤害 ×1.25', color: 0xe8c040 }
};
export const POWERUPS = {
  ammo: { name: '弹药补给', color: 0x4ad0ff }, double: { name: '双倍积分', color: 0xffd040 }, nuke: { name: '核爆', color: 0xff5a2a },
  insta: { name: '一击必杀', color: 0xe0e0ff }, carpenter: { name: '木匠', color: 0xb08050 }
};
export const POINTS = { hit: 10, kill: 60, head: 100, melee: 130, plank: 10, plankCap: 400, nuke: 400, carpenter: 200 };
export const DIFF = {
  easy: { name: '简单', hp: 0.7, dmg: 0.6, speed: 0.9, count: 0.8 },
  normal: { name: '普通', hp: 1, dmg: 1, speed: 1, count: 1 },
  hard: { name: '噩梦', hp: 1.25, dmg: 1.35, speed: 1.1, count: 1.15 }
};
export const ZTYPES = {
  walker: { name: '行尸', hpMul: 1, dmg: 30, scale: 1, bonus: 0 },
  brute: { name: '屠夫', hpMul: 5, dmg: 55, scale: 1.35, bonus: 300 }
};
export const CFG = {
  hp: 100, juggHp: 250, regenDelay: 3.5, regen: 30, walk: 4.4, sprint: 6.6, stamina: 4, melee: 150, meleeRange: 1.7, meleeCd: 0.65,
  grenades: 2, maxGrenades: 4, fuse: 1.8, blast: 4.2, blastDmg: 700, breakT: 9, firstBreak: 4, maxAlive: 22, dropChance: 0.035, maxDrops: 4, powerT: 30,
  attackR: 1.25, attackCd: 1.25, plankT: 1.1, repairT: 0.55, climbT: 1.1, boxSpin: 2.4, boxOffer: 9
};
export const zombieHp = (wave) => (wave < 10 ? 150 + 100 * (wave - 1) : 950 * Math.pow(1.1, wave - 9));
export const waveCount = (wave) => Math.floor(4 + wave * 3.5 + wave * wave * 0.25);
export const spawnGap = (wave) => Math.max(0.45, 2.1 - wave * 0.15);
