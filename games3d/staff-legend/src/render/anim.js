// 姿势动画：根据逻辑层状态与时间生成关节欧拉角，平滑混合到骨架上。
// 约定：手臂/腿沿 -Y 垂下；rotation.x 为负表示向前摆，膝/肘弯曲为正/负 x。
const PI = Math.PI, TAU = PI * 2;
const sm = (t) => t * t * (3 - 2 * t);
const cl = (v) => Math.max(0, Math.min(1, v));
function mix(a, b, k) {
  const o = {};
  for (const n in a) o[n] = a[n];
  for (const n in b) {
    const va = a[n], vb = b[n];
    if (typeof vb === 'number') o[n] = (typeof va === 'number' ? va : 0) * (1 - k) + vb * k;
    else { const x = va || [0, 0, 0]; o[n] = [x[0] + (vb[0] - x[0]) * k, x[1] + ((vb[1] || 0) - x[1]) * k, x[2] + ((vb[2] || 0) - x[2]) * k]; }
  }
  for (const n in a) if (!(n in b)) { const va = a[n]; o[n] = typeof va === 'number' ? va * (1 - k) : [va[0] * (1 - k), va[1] * (1 - k), va[2] * (1 - k)]; }
  return o;
}
function keys(t, frames) {
  if (t <= frames[0][0]) return frames[0][1];
  for (let i = 0; i < frames.length - 1; i++) {
    const [t0, p0] = frames[i], [t1, p1] = frames[i + 1];
    if (t <= t1) return mix(p0, p1, sm((t - t0) / Math.max(1e-4, t1 - t0)));
  }
  return frames[frames.length - 1][1];
}
// 攻击关键帧：蓄势(W) -> 出手(A) -> 收势
function attack(t, a, W, A, idle) {
  const w = a.windup, ac = w + a.active, end = ac + a.recover;
  return keys(t, [[0, idle], [w, W], [ac, A], [ac + a.recover * 0.4, A], [end, idle]]);
}

// —— 人形基础姿势 ——
export function hIdle(t, staff) {
  const b = Math.sin(t * 2.2) * 0.03;
  return {
    spine: [0.06 + b, 0, 0], chest: [0.04, 0.1, 0], head: [-0.05 - b, -0.1, 0], neck: [0, 0, 0],
    shR: staff ? [-0.55, 0, -0.18] : [-0.2, 0, -0.15], elR: staff ? [-0.95, 0, 0] : [-0.5, 0, 0],
    shL: [-0.25, 0, 0.22], elL: [-0.55, 0, 0],
    thL: [-0.2, 0, 0.08], knL: [0.3, 0, 0], ftL: [-0.1, 0, 0], thR: [0.12, 0, -0.06], knR: [0.22, 0, 0], ftR: [-0.1, 0, 0],
    hips: [0, 0.12, 0], bodyY: -0.04 + b * 0.3
  };
}
export function hRun(ph, k, sprint) {
  const s = Math.sin(ph), c = Math.cos(ph);
  const lean = sprint ? 0.5 : 0.12 + 0.12 * k;
  return {
    spine: [lean, s * 0.08, 0], chest: [0.05, -s * 0.15, 0], head: [-lean * 0.8, 0, 0],
    thL: [-s * 0.85 * k, 0, 0.05], knL: [0.2 + Math.max(0, c) * 1.2 * k, 0, 0], ftL: [-0.2 * k, 0, 0],
    thR: [s * 0.85 * k, 0, -0.05], knR: [0.2 + Math.max(0, -c) * 1.2 * k, 0, 0], ftR: [-0.2 * k, 0, 0],
    shL: [s * 0.7 * k, 0, 0.18], elL: [-0.8, 0, 0],
    shR: sprint ? [0.7, 0, -0.35] : [-0.5 - s * 0.35 * k, 0, -0.2], elR: sprint ? [-0.3, 0, 0] : [-0.9, 0, 0],
    hips: [0, s * 0.15, 0], bodyY: -Math.abs(c) * 0.07 * k - (sprint ? 0.08 : 0), bodyRz: s * 0.03 * k
  };
}
const stance = { thL: [-0.55, 0, 0.1], knL: [0.55, 0, 0], thR: [0.35, 0, -0.1], knR: [0.4, 0, 0], bodyY: -0.1 };
const HP = {
  light1: [
    Object.assign({ spine: [0.1, -0.8, 0], chest: [0, -0.5, 0], shR: [-1.2, 0, -0.9], elR: [-0.3, 0, 0], shL: [-1.1, 0, -0.5], elL: [-0.5, 0, 0], head: [0, 0.6, 0] }, stance),
    Object.assign({ spine: [0.2, 0.7, 0], chest: [0, 0.5, 0], shR: [-1.5, 0, 0.5], elR: [-0.1, 0, 0], shL: [-0.8, 0, 0.9], elL: [-0.3, 0, 0], head: [0, -0.6, 0] }, stance)
  ],
  light2: [
    Object.assign({ spine: [0.1, 0.8, 0], chest: [0, 0.5, 0], shR: [-1.4, 0, 0.6], elR: [-0.6, 0, 0], shL: [-0.9, 0, 0.7], elL: [-0.6, 0, 0], head: [0, -0.5, 0] }, stance),
    Object.assign({ spine: [0.2, -0.8, 0], chest: [0, -0.5, 0], shR: [-1.4, 0, -1.0], elR: [-0.1, 0, 0], shL: [-1.2, 0, -0.4], elL: [-0.2, 0, 0], head: [0, 0.5, 0] }, stance)
  ],
  light3: [
    Object.assign({}, stance, { spine: [-0.35, 0, 0], chest: [-0.2, 0, 0], shR: [-2.9, 0, -0.1], elR: [-0.4, 0, 0], shL: [-2.7, 0, 0.1], elL: [-0.4, 0, 0], head: [-0.2, 0, 0], bodyY: 0.05 }),
    Object.assign({}, stance, { spine: [0.6, 0, 0], chest: [0.2, 0, 0], shR: [-0.9, 0, 0], elR: [-0.1, 0, 0], shL: [-0.8, 0, 0], elL: [-0.1, 0, 0], head: [-0.4, 0, 0], bodyY: -0.22 })
  ],
  light4: [
    { spine: [0.2, -1.0, 0], chest: [0, -0.4, 0], shR: [-1.5, 0, -1.1], elR: [-0.1, 0, 0], shL: [-1.4, 0, -0.6], thL: [-0.9, 0, 0.1], knL: [1.2, 0, 0], thR: [0.2, 0, 0], knR: [0.9, 0, 0], bodyY: -0.25 },
    { spine: [0.1, 0, 0], shR: [-1.55, 0, -0.2], elR: [0, 0, 0], shL: [-1.4, 0, 0.6], thL: [-0.5, 0, 0.3], knL: [0.9, 0, 0], thR: [0.4, 0, -0.3], knR: [0.9, 0, 0], bodyY: 0.35 }
  ],
  heavy: [
    { spine: [-0.4, 0, 0], chest: [-0.2, 0, 0], shR: [-3.0, 0, -0.1], elR: [-0.3, 0, 0], shL: [-2.9, 0, 0.1], elL: [-0.3, 0, 0], thL: [-1.0, 0, 0], knL: [1.3, 0, 0], thR: [-0.6, 0, 0], knR: [1.4, 0, 0], head: [-0.3, 0, 0], bodyY: 0.75 },
    { spine: [0.8, 0, 0], chest: [0.3, 0, 0], shR: [-0.7, 0, 0], elR: [0, 0, 0], shL: [-0.6, 0, 0], elL: [0, 0, 0], thL: [-0.9, 0, 0.2], knL: [1.2, 0, 0], thR: [0.6, 0, -0.2], knR: [1.0, 0, 0], head: [-0.5, 0, 0], bodyY: -0.35 }
  ]
};

// 玩家姿势
export function playerPose(p, time, D) {
  const idle = hIdle(time, true);
  const t = p.t;
  switch (p.state) {
    case 'move': case 'sprint': {
      const k = Math.min(1, p.speed / 5.2);
      return hRun(time * (p.state === 'sprint' ? 13 : 9.5), k, p.state === 'sprint');
    }
    case 'attack': case 'heavyAtk': {
      const a = p.atk; if (!a) return idle;
      const [W, A] = HP[a.anim] || HP.light1;
      const pose = attack(t, a, W, A, idle);
      if (a.anim === 'light4') { const k = cl((t - a.windup) / a.active); pose.bodyRy = sm(k) * TAU; }
      return pose;
    }
    case 'charge': {
      const tr = Math.sin(time * 60) * 0.015 * Math.min(1, p.charge);
      return mix(idle, Object.assign({}, HP.heavy[0], { bodyY: -0.28, thL: [-0.7, 0, 0.2], knL: [1.1, 0, 0], thR: [0.25, 0, -0.2], knR: [0.9, 0, 0], spine: [-0.3 + tr, 0, tr] }), Math.min(1, t * 6));
    }
    case 'dodge': {
      const k = cl(t / D.time);
      return { bodyRx: sm(cl(k * 1.15)) * TAU, bodyY: -0.45 * Math.sin(k * PI), spine: [0.9, 0, 0], chest: [0.4, 0, 0], head: [0.5, 0, 0],
        thL: [-1.7, 0, 0.1], knL: [2.1, 0, 0], thR: [-1.6, 0, -0.1], knR: [2.1, 0, 0], shL: [-1.2, 0, 0.3], elL: [-1.6, 0, 0], shR: [-1.0, 0, -0.3], elR: [-1.2, 0, 0] };
    }
    case 'heal': {
      const k = sm(cl(t / 0.3)) * (1 - sm(cl((t - 0.8) / 0.2)));
      return mix(idle, { shL: [-2.3, 0, -0.75], elL: [-1.9, 0, 0], head: [-0.45, 0, 0], neck: [-0.15, 0, 0], spine: [-0.12, 0, 0] }, k);
    }
    case 'cast': {
      const k = sm(cl(t / 0.12));
      return mix(idle, { shL: [-1.65, 0.3, 0.1], elL: [-0.1, 0, 0], head: [0, 0.2, 0], chest: [0, -0.3, 0], spine: [0.1, -0.2, 0] }, k);
    }
    case 'hurt': return mix(idle, { spine: [-0.45, 0, 0.1], head: [-0.35, 0, 0], shL: [0.2, 0, 0.6], shR: [0.1, 0, -0.6], bodyY: -0.05 }, Math.sin(cl(t / 0.4) * PI));
    case 'down': case 'dead': return downPose(t, p.state === 'dead' ? 99 : 1.15, idle);
    default: return idle;
  }
}
function downPose(t, dur, idle) {
  const lying = { bodyRx: -1.45, bodyY: -0.82, spine: [-0.2, 0, 0], head: [0.3, 0.3, 0], shL: [-0.3, 0, 1.2], shR: [-0.3, 0, -1.2], thL: [-0.3, 0, 0.15], knL: [0.6, 0, 0], thR: [-0.1, 0, -0.1], knR: [0.2, 0, 0] };
  return keys(t, [[0, Object.assign({}, idle, { spine: [-0.5, 0, 0] })], [0.25, lying], [Math.max(0.3, dur - 0.45), lying], [dur, idle]]);
}

// 敌方人形
const EH = {
  slash: HP.light1, slash2: HP.light2, slam: HP.light3, sweep: HP.light4,
  lunge: [
    Object.assign({}, stance, { spine: [-0.1, -0.5, 0], shR: [0.4, 0, -0.5], elR: [-1.4, 0, 0], shL: [-0.9, 0, 0.4], thL: [-0.8, 0, 0], knL: [1.1, 0, 0], thR: [0.5, 0, 0], knR: [0.9, 0, 0], bodyY: -0.25 }),
    Object.assign({}, stance, { spine: [0.5, 0.2, 0], shR: [-1.6, 0, 0], elR: [0, 0, 0], shL: [0.4, 0, 0.3], thL: [-1.1, 0, 0], knL: [0.6, 0, 0], thR: [0.9, 0, 0], knR: [0.2, 0, 0], bodyY: -0.2 })
  ],
  ram: [
    { spine: [0.3, 0.7, 0], chest: [0, 0.3, 0], shR: [0.6, 0, -0.4], shL: [-0.6, 0, 0.6], thL: [-0.8, 0, 0], knL: [1.0, 0, 0], thR: [0.4, 0, 0], knR: [0.8, 0, 0], bodyY: -0.25 },
    { spine: [0.6, 0.8, 0], chest: [0, 0.3, 0], shR: [0.5, 0, -0.5], shL: [-0.4, 0, 0.9], thL: [-0.9, 0, 0], knL: [0.5, 0, 0], thR: [0.8, 0, 0], knR: [0.4, 0, 0], bodyY: -0.2 }
  ],
  shoot: [
    { chest: [0, -1.2, 0], head: [0, 1.1, 0], shL: [-1.55, 0, 0.1], elL: [0, 0, 0], shR: [-1.5, 0, 0.4], elR: [-2.0, 0, 0], thL: [-0.3, 0, 0.2], thR: [0.3, 0, -0.2] },
    { chest: [0, -1.2, 0], head: [0, 1.1, 0], shL: [-1.55, 0, 0.1], elL: [0, 0, 0], shR: [-1.2, 0, 0.9], elR: [-0.5, 0, 0], thL: [-0.3, 0, 0.2], thR: [0.3, 0, -0.2] }
  ],
  leap: [
    { spine: [-0.3, 0, 0], shR: [-2.9, 0, -0.2], elR: [-0.3, 0, 0], shL: [-2.6, 0, 0.3], thL: [-1.4, 0, 0], knL: [1.8, 0, 0], thR: [-1.0, 0, 0], knR: [1.8, 0, 0] },
    HP.light3[1]
  ],
  spin: HP.light4
};
export function enemyPose(e, time) {
  const staffless = hIdle(time + e.id, false);
  const idle = Object.assign(staffless, { shR: [-0.45, 0, -0.25], elR: [-0.6, 0, 0] });
  const t = e.t;
  if (e.state === 'dead') return downPose(t, 99, idle);
  switch (e.state) {
    case 'chase': case 'return': {
      const sp = Math.hypot(e.vx, e.vz), k = Math.min(1, sp / 4);
      return k < 0.08 ? idle : hRun(time * (6 + sp * 1.1) + e.id, k, false);
    }
    case 'alert': return mix(idle, { spine: [-0.35, 0, 0], head: [-0.5, 0, 0], shL: [-0.4, 0, 1.0], shR: [-0.4, 0, -1.0], elL: [-1, 0, 0], elR: [-1, 0, 0] }, Math.sin(cl(t / 0.6) * PI));
    case 'atk': {
      const a = e.atk; if (!a) return idle;
      const [W, A] = EH[a.anim] || EH.slash;
      const pose = attack(t, { windup: e.aw, active: a.active, recover: a.recover }, W, A, idle);
      if (a.anim === 'spin') pose.bodyRy = sm(cl((t - e.aw) / a.active)) * TAU * 2;
      if (a.anim === 'sweep') pose.bodyRy = sm(cl((t - e.aw) / a.active)) * TAU;
      return pose;
    }
    case 'hurt': return mix(idle, { spine: [-0.5, 0.2, 0], head: [-0.4, 0, 0], bodyY: -0.05 }, Math.sin(cl(t / 0.34) * PI));
    case 'stagger': {
      const k = Math.sin(cl(t / e.staggerDur) * PI);
      return mix(idle, { spine: [0.7, 0, 0.2], head: [0.4, 0, 0], shL: [0.2, 0, 0.2], shR: [0.2, 0, -0.2], thL: [-1.2, 0, 0], knL: [1.8, 0, 0], thR: [0.3, 0, 0], knR: [2.2, 0, 0], bodyY: -0.45 }, Math.min(1, k * 2));
    }
    default: return idle;
  }
}

// —— 虎王 ——
function tGait(ph, k, fast) {
  const s = Math.sin(ph), c = Math.cos(ph), a = (fast ? 0.9 : 0.55) * k;
  return {
    torso: [Math.sin(ph * 2) * 0.04 * k, 0, 0], chest: [0, 0, 0], neck: [0.1 + (fast ? 0.25 : 0), 0, 0], head: [-0.05, Math.sin(ph * 0.5) * 0.1, 0],
    fLa: [-s * a, 0, 0], fLb: [Math.max(0, c) * 0.8 * k, 0, 0], fRa: [s * a, 0, 0], fRb: [Math.max(0, -c) * 0.8 * k, 0, 0],
    bLa: [s * a, 0, 0], bLb: [-Math.max(0, -c) * 0.7 * k, 0, 0], bRa: [-s * a, 0, 0], bRb: [-Math.max(0, c) * 0.7 * k, 0, 0],
    bodyY: -Math.abs(c) * 0.12 * k
  };
}
const TP = {
  claw: [{ torso: [-0.45, 0.2, 0], neck: [0.3, 0, 0], fRa: [-2.1, 0, -0.3], fRb: [-0.6, 0, 0], fLa: [0.2, 0, 0], bLa: [0.4, 0, 0], bRa: [0.4, 0, 0], jaw: [0.4, 0, 0], bodyY: 0.2 },
    { torso: [0.15, -0.35, 0], neck: [0.1, 0, 0], fRa: [-0.2, 0, 0.5], fRb: [0.4, 0, 0], fLa: [-0.4, 0, 0], jaw: [0.6, 0, 0], bodyY: -0.1 }],
  claw2: [{ torso: [-0.4, -0.25, 0], neck: [0.3, 0, 0], fLa: [-2.1, 0, 0.3], fLb: [-0.6, 0, 0], jaw: [0.4, 0, 0], bodyY: 0.2 },
    { torso: [0.15, 0.35, 0], fLa: [-0.2, 0, -0.5], fLb: [0.4, 0, 0], fRa: [-0.4, 0, 0], jaw: [0.6, 0, 0], bodyY: -0.1 }],
  pounce: [{ torso: [0.15, 0, 0], neck: [-0.2, 0, 0], fLa: [-1.3, 0, 0], fRa: [-1.3, 0, 0], bLa: [1.1, 0, 0], bRa: [1.1, 0, 0], jaw: [0.7, 0, 0], tail0: [0.4, 0, 0] },
    { torso: [0.3, 0, 0], neck: [0.3, 0, 0], fLa: [-0.6, 0, 0.3], fRa: [-0.6, 0, -0.3], fLb: [0.5, 0, 0], fRb: [0.5, 0, 0], bodyY: -0.35, jaw: [0.5, 0, 0] }],
  tail: [{ torso: [0.1, 0.5, 0], neck: [0.2, 0.4, 0], bodyY: -0.15 }, { torso: [0, 0, 0], neck: [0.1, -0.3, 0], bodyY: -0.05 }],
  rush: [{ torso: [0.2, 0, 0], neck: [0.5, 0, 0], head: [0.2, 0, 0], fLa: [0.5, 0, 0], fRa: [0.5, 0, 0], bLa: [-0.4, 0, 0], bRa: [-0.4, 0, 0], bodyY: -0.35, jaw: [0.3, 0, 0] },
    { torso: [0.15, 0, 0], neck: [0.55, 0, 0], head: [0.2, 0, 0], jaw: [0.5, 0, 0], bodyY: -0.2 }],
  roar: [{ torso: [-0.3, 0, 0], neck: [-0.4, 0, 0], head: [-0.5, 0, 0], jaw: [0.9, 0, 0], fLa: [-0.5, 0, 0], fRa: [-0.5, 0, 0], bodyY: 0.15 },
    { torso: [-0.2, 0, 0], neck: [-0.5, 0, 0], head: [-0.4, 0, 0], jaw: [1.0, 0, 0], bodyY: 0.1 }]
};
export function tigerPose(e, time) {
  const tail = {};
  for (let i = 0; i < 8; i++) tail['tail' + i] = [0.12 - i * 0.03, Math.sin(time * 2.4 - i * 0.6) * 0.18, 0];
  const breathe = { torso: [Math.sin(time * 1.6) * 0.03, 0, 0], neck: [0.05, 0, 0], head: [0, Math.sin(time * 0.7) * 0.25, 0], jaw: [0.08, 0, 0] };
  const idle = Object.assign({}, tGait(0, 0, false), breathe, tail);
  const t = e.t;
  let pose = idle;
  switch (e.state) {
    case 'dead': pose = keys(t, [[0, idle], [0.6, Object.assign({}, tail, { bodyRz: 1.45, bodyY: -0.75, neck: [0.3, 0, 0], jaw: [0.5, 0, 0], fLa: [-0.6, 0, 0], bLa: [0.6, 0, 0] })]]); break;
    case 'chase': case 'return': {
      const sp = Math.hypot(e.vx, e.vz);
      pose = sp < 0.3 ? idle : Object.assign(tGait(time * (4 + sp * 0.9), Math.min(1, sp / 5), sp > 6), tail);
      break;
    }
    case 'alert': case 'phase': pose = mix(idle, TP.roar[1], Math.sin(cl(t / (e.state === 'phase' ? 2.3 : 1.5)) * PI)); break;
    case 'atk': {
      const a = e.atk; if (!a) break;
      const [W, A] = TP[a.anim] || TP.claw;
      pose = attack(t, { windup: e.aw, active: a.active, recover: a.recover }, W, A, idle);
      if (a.anim === 'tail') pose.bodyRy = -sm(cl((t - e.aw) / a.active)) * TAU;
      if (a.anim === 'rush' && t > e.aw) pose = Object.assign(tGait(time * 16, 1, true), { neck: [0.55, 0, 0], jaw: [0.5, 0, 0] }, tail);
      Object.assign(pose, tail);
      break;
    }
    case 'stagger': pose = mix(idle, { torso: [0.2, 0, 0.35], neck: [0.6, 0, 0], head: [0.3, 0, 0.2], fLb: [1.2, 0, 0], fLa: [0.6, 0, 0], bodyY: -0.4 }, Math.min(1, Math.sin(cl(t / e.staggerDur) * PI) * 2)); break;
    case 'hurt': pose = mix(idle, { torso: [-0.15, 0, 0], neck: [-0.2, 0, 0] }, Math.sin(cl(t / 0.34) * PI)); break;
  }
  return pose;
}

const BODY = ['bodyY', 'bodyRx', 'bodyRy', 'bodyRz'];
export function applyPose(rig, pose, dt, rate = 16) {
  const k = 1 - Math.exp(-dt * rate);
  for (const n in rig.j) {
    const v = pose[n] || [0, 0, 0], r = rig.j[n].rotation;
    r.x += (v[0] - r.x) * k; r.y += ((v[1] || 0) - r.y) * k; r.z += ((v[2] || 0) - r.z) * k;
  }
  const b = rig.body, s = rig.s;
  b.position.y += ((pose.bodyY || 0) * s - b.position.y) * k;
  // 翻滚/旋转需要精确跟随，直接赋值
  b.rotation.x = pose.bodyRx != null ? pose.bodyRx : b.rotation.x + (0 - b.rotation.x) * k;
  b.rotation.y = pose.bodyRy != null ? pose.bodyRy : b.rotation.y * (1 - k);
  b.rotation.z += ((pose.bodyRz || 0) - b.rotation.z) * k;
  // 绕腰部而非脚底旋转
  const h = 0.55 * s, ax = b.rotation.x;
  b.position.y += h - h * Math.cos(ax);
  b.position.z = -h * Math.sin(ax);
}
export { BODY };
