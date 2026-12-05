// 数值与关卡数据。所有时间单位为秒，距离单位为米。
export const PLAYER = {
  radius: 0.5, hp: 120, stamina: 100, mana: 100,
  walk: 5.2, sprint: 8.4, sprintCost: 16, staminaRegen: 34, staminaDelay: 0.65,
  dodge: { time: 0.46, dist: 5.4, iStart: 0.03, iEnd: 0.34, cost: 20, perfect: 0.2 },
  gourd: 4, healPct: 0.42, healTime: 1.0, healAt: 0.55,
  spell: { cost: 45, cd: 14, range: 14, freeze: 5, bossFreeze: 3 },
  focusMax: 300, focusPerHit: 16, focusPerfect: 60, manaPerHit: 3, manaRegen: 1.6,
  light: [
    { anim: 'light1', windup: 0.15, active: 0.12, recover: 0.3, range: 3.0, arc: 75, dmg: 12, poise: 14, cost: 9, lunge: 3.2 },
    { anim: 'light2', windup: 0.13, active: 0.12, recover: 0.32, range: 3.0, arc: 80, dmg: 13, poise: 14, cost: 9, lunge: 3.2 },
    { anim: 'light3', windup: 0.17, active: 0.14, recover: 0.38, range: 3.2, arc: 90, dmg: 16, poise: 20, cost: 11, lunge: 3.6 },
    { anim: 'light4', windup: 0.3, active: 0.18, recover: 0.55, range: 3.6, arc: 110, dmg: 27, poise: 45, cost: 16, lunge: 5, knock: true }
  ],
  heavy: { anim: 'heavy', windup: 0.32, active: 0.2, recover: 0.6, range: 3.8, arc: 110, dmg: 24, perFocus: 30, poise: 50, cost: 22, lunge: 4, maxCharge: 1.2, knock: true }
};

export const ENEMIES = {
  wolf: {
    name: '狼斥候', hp: 70, poise: 30, radius: 0.55, speed: 4.6, turn: 7, aggro: 13, flinch: true, spirit: 30,
    attacks: [
      { id: 'slash', anim: 'slash', min: 0, max: 2.6, windup: 0.5, active: 0.15, recover: 0.6, range: 2.5, arc: 60, dmg: 11, lunge: 2.5, cd: 1.2, w: 3 },
      { id: 'lunge', anim: 'lunge', min: 3.5, max: 8, windup: 0.6, active: 0.25, recover: 0.8, range: 2.4, arc: 50, dmg: 15, lunge: 13, cd: 3, w: 2 }
    ]
  },
  archer: {
    name: '鼠弓手', hp: 45, poise: 18, radius: 0.45, speed: 3.6, turn: 6, aggro: 20, flinch: true, keep: [8, 15], spirit: 25,
    attacks: [
      { id: 'shoot', anim: 'shoot', min: 5, max: 20, windup: 0.95, active: 0.05, recover: 0.7, dmg: 9, proj: { kind: 'arrow', speed: 20, r: 0.35 }, cd: 1.6, w: 3 },
      { id: 'stab', anim: 'slash', min: 0, max: 2.2, windup: 0.4, active: 0.12, recover: 0.6, range: 2.0, arc: 60, dmg: 7, lunge: 1.5, cd: 1, w: 2 }
    ]
  },
  brute: {
    name: '熊罴力士', hp: 220, poise: 110, radius: 0.95, speed: 2.9, turn: 3.2, aggro: 12, spirit: 90,
    attacks: [
      { id: 'slam', anim: 'slam', min: 0, max: 3.4, windup: 1.0, active: 0.18, recover: 1.0, range: 3.6, arc: 50, dmg: 30, lunge: 2, cd: 2.2, w: 3, knock: true, shake: 0.6 },
      { id: 'sweep', anim: 'sweep', min: 0, max: 3.2, windup: 0.8, active: 0.22, recover: 0.8, range: 3.6, arc: 150, dmg: 20, lunge: 1, cd: 1.8, w: 2, knock: true },
      { id: 'ram', anim: 'ram', min: 4.5, max: 10, windup: 0.75, active: 0.45, recover: 1.0, range: 2.0, arc: 60, dmg: 22, lunge: 11, cd: 4, w: 2, knock: true }
    ]
  },
  chief: {
    name: '白狼统领', hp: 560, poise: 140, radius: 0.65, speed: 5.0, turn: 6, aggro: 16, boss: true, spirit: 320,
    attacks: [
      { id: 'combo', anim: 'slash', min: 0, max: 2.8, windup: 0.5, active: 0.14, recover: 0.35, range: 2.9, arc: 70, dmg: 14, lunge: 3, cd: 1.6, w: 3, next: 'combo2' },
      { id: 'combo2', anim: 'slash2', windup: 0.3, active: 0.14, recover: 0.35, range: 2.9, arc: 70, dmg: 14, lunge: 3, chain: true, next: 'combo3' },
      { id: 'combo3', anim: 'slam', windup: 0.55, active: 0.18, recover: 0.9, range: 3.2, arc: 60, dmg: 22, lunge: 4, chain: true, knock: true },
      { id: 'leap', anim: 'leap', min: 5, max: 13, windup: 0.6, active: 0.2, recover: 0.9, range: 3.2, arc: 360, dmg: 24, leap: 0.7, cd: 4, w: 2, knock: true, shake: 0.5 },
      { id: 'spin', anim: 'spin', min: 0, max: 3.4, windup: 0.6, active: 0.5, recover: 0.8, range: 3.4, arc: 360, dmg: 16, lunge: 0, cd: 5, w: 1 }
    ]
  },
  tiger: {
    name: '赤焰虎王', hp: 1300, poise: 260, radius: 1.3, speed: 6.4, turn: 4.2, aggro: 40, boss: true, spirit: 1200,
    attacks: [
      { id: 'claw', anim: 'claw', min: 0, max: 3.8, windup: 0.6, active: 0.16, recover: 0.5, range: 3.9, arc: 70, dmg: 16, lunge: 2.4, cd: 1.8, w: 3, next: 'claw2' },
      { id: 'claw2', anim: 'claw2', windup: 0.5, active: 0.16, recover: 0.85, range: 3.9, arc: 70, dmg: 18, lunge: 2.4, chain: true },
      { id: 'pounce', anim: 'pounce', min: 6, max: 16, windup: 0.75, active: 0.2, recover: 0.9, range: 3.6, arc: 360, dmg: 28, leap: 0.8, cd: 4.5, w: 3, knock: true, shake: 0.8 },
      { id: 'tail', anim: 'tail', min: 0, max: 3.6, windup: 0.7, active: 0.2, recover: 0.9, range: 4.2, arc: 360, dmg: 16, lunge: 0, cd: 3.5, w: 2, knock: true },
      { id: 'rush', anim: 'rush', min: 8, max: 24, windup: 0.85, active: 0.9, recover: 1.1, range: 2.4, arc: 70, dmg: 26, lunge: 17, cd: 6, w: 2, knock: true, shake: 0.5 },
      { id: 'fan', anim: 'roar', min: 4, max: 20, windup: 0.9, active: 0.1, recover: 0.8, dmg: 16, proj: { kind: 'fire', speed: 13, r: 0.8, fan: 5, spread: 0.32 }, cd: 5, w: 2, phase: 2 },
      { id: 'meteor', anim: 'roar', min: 0, max: 22, windup: 1.0, active: 0.1, recover: 0.9, dmg: 24, aoe: { n: 5, r: 2.6, delay: 1.1, spread: 5 }, cd: 8, w: 2, phase: 2 }
    ]
  }
};

export const SHRINES = [
  { id: 0, name: '山门土地庙', x: 0, z: 2 },
  { id: 1, name: '古寺土地庙', x: 1.5, z: -187 },
  { id: 2, name: '雾门土地庙', x: 1.5, z: -225 }
];

export const SPAWNS = [
  { kind: 'wolf', x: 6, z: -40 }, { kind: 'wolf', x: 14, z: -47 }, { kind: 'wolf', x: 8, z: -55 },
  { kind: 'archer', x: 18, z: -58 },
  { kind: 'wolf', x: 3, z: -74 }, { kind: 'archer', x: 10, z: -80 },
  { kind: 'brute', x: 0, z: -126 },
  { kind: 'wolf', x: -8, z: -146 }, { kind: 'wolf', x: 3, z: -150 },
  { kind: 'archer', x: -13, z: -160 }, { kind: 'archer', x: 9, z: -163 },
  { kind: 'brute', x: -2, z: -168 },
  { kind: 'chief', x: 4, z: -214, once: true },
  { kind: 'tiger', x: 0, z: -282, once: true }
];

export const PICKUPS = [
  { id: 'peach', name: '蟠桃', desc: '生命上限 +15', x: 17, z: -50 },
  { id: 'gourd', name: '玉葫芦', desc: '葫芦次数 +1', x: -14, z: -150 },
  { id: 'elixir', name: '九转仙丹', desc: '法力上限 +25', x: 9, z: -208 }
];

export const UPGRADES = [
  { id: 'vit', name: '筋骨', desc: '生命 +14' },
  { id: 'str', name: '棍力', desc: '伤害 +10%' },
  { id: 'end', name: '气息', desc: '体力 +12' }
];
export const upgradeCost = (lv) => 80 + lv * 70;
