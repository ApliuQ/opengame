// The nine holes of the Sky Isles course. Coordinates are metres on the XZ plane; +z points from tee towards the cup.
const rect = (x1, z1, x2, z2) => [[x1, z1], [x2, z1], [x2, z2], [x1, z2]];

export const HOLES = [
  { name: '新手草坪', en: 'Tee Garden', par: 2, tee: [0, 0], cup: [1.4, 10.6], theme: 0x7ad35a,
    shape: [[-1.5, -1], [1.5, -1], [1.5, 8], [3, 9.5], [3, 12], [-0.5, 12], [-1.5, 10]], tip: '轻推一杆，熟悉力度' },
  { name: '风车磨坊', en: 'Windmill Lane', par: 3, tee: [0, 0], cup: [0, 14], theme: 0x8fd060,
    shape: rect(-1.5, -1, 1.5, 16), walls: [[-1.5, 8, -0.5, 8], [1.5, 8, 0.5, 8]], mills: [{ c: [0, 5], L: 1.3, w: 1.2, arms: 2 }],
    blocks: [rect(-1.5, 11, -0.9, 11.6), rect(0.9, 11, 1.5, 11.6)], tip: '看准风车叶片的空档' },
  { name: '沙丘弯道', en: 'Dune Bend', par: 3, tee: [0, 0], cup: [7.5, 9], theme: 0xc8d060,
    shape: [[-1.5, -1], [1.5, -1], [1.5, 7], [9, 7], [9, 11], [-1.5, 11]],
    patches: [{ type: 'sand', poly: [[-1.5, 9.3], [0.3, 9.3], [0.3, 11], [-1.5, 11]] }, { type: 'sand', poly: [[5.2, 10.1], [6.6, 10.1], [6.6, 11], [5.2, 11]] }], tip: '利用拐角反弹，避开沙坑' },
  { name: '登天坡', en: 'Sky Ramp', par: 3, tee: [0, 0], cup: [0, 13.5], theme: 0x60c8a0,
    shape: rect(-2, -1, 2, 16), blocks: [rect(-0.7, 10.2, 0.7, 10.8)],
    patches: [{ h: [-1, 0, 0.2], poly: rect(-2, 5, 2, 8) }, { h: [0.6, 0, 0], poly: rect(-2, 8, 2, 16) }], tip: '力度不够会滚回坡底' },
  { name: '弹球乐园', en: 'Pinball Park', par: 3, tee: [0, 0], cup: [0, 12.5], theme: 0x70b0ff,
    shape: [[-1.5, -1], [1.5, -1], [1.5, 2], [3, 4], [3, 14], [-3, 14], [-3, 4], [-1.5, 2]],
    bumpers: [{ c: [0, 5], r: 0.45 }, { c: [-1.6, 7.2], r: 0.4 }, { c: [1.6, 7.2], r: 0.4 }, { c: [0, 9.6], r: 0.5 }, { c: [-2, 11.2], r: 0.35 }, { c: [2, 11.2], r: 0.35 }], tip: '弹球会把球加速弹开' },
  { name: '浮冰湖', en: 'Ice Lake', par: 3, tee: [0, 0], cup: [0, 13], theme: 0x80e0ff,
    shape: rect(-2.5, -1, 2.5, 15),
    patches: [{ type: 'ice', poly: rect(-2.5, 3, 2.5, 11) }, { type: 'water', poly: rect(-2.5, 5, -0.8, 8) }, { type: 'water', poly: rect(0.9, 6.5, 2.5, 9.5) }, { type: 'sand', poly: rect(-2.5, 14, 2.5, 15) }], tip: '冰面几乎没有摩擦，落水罚一杆' },
  { name: '传送门', en: 'Portal Loop', par: 3, tee: [-2.5, 0], cup: [2.5, 0.5], theme: 0xb080ff,
    shape: [[-4, -1], [-1, -1], [-1, 10], [1, 10], [1, -1], [4, -1], [4, 13], [-4, 13]],
    portals: [{ a: [-2.5, 6.5], b: [2.5, 4], dir: [0, -1] }], tip: '射入传送门可以抄近路' },
  { name: '移动城墙', en: 'Shifting Walls', par: 3, tee: [0, 0], cup: [0, 15], theme: 0xffb060,
    shape: rect(-2, -1, 2, 17),
    movers: [{ a: [-1.1, 5], b: [1.1, 5], half: [0.9, 0.25], T: 3.6 }, { a: [1.1, 9], b: [-1.1, 9], half: [0.9, 0.25], T: 3 }, { a: [-1.1, 12.3], b: [1.1, 12.3], half: [0.9, 0.25], T: 4.2, ph: 1 }], tip: '等城墙让开再出杆' },
  { name: '天空终章', en: 'Sky Finale', par: 4, tee: [0, 0], cup: [5, 15.5], theme: 0xff7090,
    shape: [[-2, -1], [2, -1], [2, 7], [7, 7], [7, 17], [3, 17], [3, 10], [-2, 10]],
    patches: [{ type: 'boost', dir: [0, 1], poly: rect(-0.6, 2, 0.6, 4) }, { type: 'sand', poly: rect(-2, 8.6, -0.8, 10) }],
    mills: [{ c: [5, 12], L: 1.5, w: -1.3, arms: 3 }], bumpers: [{ c: [6.3, 14.2], r: 0.35 }], tip: '加速板、风车、弹球一网打尽' }
];
export const COURSE_PAR = HOLES.reduce((a, h) => a + h.par, 0);
