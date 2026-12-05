// Deterministic Last Outpost checks (map/navigation, barricades, gunplay, headshots, reload, repairs, buys, perks, door, mystery box, grenades, power-ups, waves, bot survival); called from test3d.mjs.
import { Sim, NEUTRAL, mulberry, bfs, cellOf, GRID } from '../games3d/last-outpost/src/sim/sim.js';
import { Bot } from '../games3d/last-outpost/src/sim/bot.js';
import { WINDOWS, BUYS, PLANKS, CFG, waveCount, zombieHp } from '../games3d/last-outpost/src/sim/data.js';

const reachable = (dist, x, z) => { const [i, j] = cellOf(x, z); const v = dist[j * GRID.w + i]; return v >= 0; };
const quiet = (opt) => { const s = new Sim(opt); s.breakT = 1e9; return s; };
const dummy = (s, x, z) => { s.spawn(); const Z = s.zombies[s.zombies.length - 1]; Object.assign(Z, { x, z, y: 0, hx: x, hz: z, state: 'chase', speed: 0, atkCd: 1e9, scale: 1 }); s.events.length = 0; return Z; };
const aimAt = (s, x, y, z) => { const dx = x - s.p.x, dz = z - s.p.z; return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(y - 1.6, Math.hypot(dx, dz)) }; };
const near = (s, id) => { const b = BUYS.find((q) => q.id === id); s.p.x = b.x + b.face[0] * 0.8; s.p.z = b.z + b.face[1] * 0.8; return b; };
const press = (s, extra) => { s.step(1 / 60, Object.assign({}, NEUTRAL, { yaw: s.p.yaw, pitch: s.p.pitch }, extra)); };
const botRun = (diff, seed, maxT = 1200) => { const s = new Sim({ diff, seed }), b = new Bot(0.65, mulberry(seed * 7 + 1)); while (!s.over && s.t < maxT) s.step(1 / 60, b.input(s, 1 / 60)); return s; };

export function testOutpost(check) {
  const s0 = new Sim();
  check('outpost: 7 barricaded windows, 6 planks each', WINDOWS.length === 7 && s0.windows.every((w) => w.planks === PLANKS));
  const f = bfs(s0.walk, s0.p.x, s0.p.z), reach = WINDOWS.filter((w) => w.area === 'A').every((w) => reachable(f, w.x - w.n[0] * 0.7, w.z - w.n[1] * 0.7));
  check('outpost: every area-A window is reachable on the nav grid', reach);
  check('outpost: wave size and zombie health grow every wave', [1, 2, 3, 5, 10, 15].every((w, i, a) => i === 0 || (waveCount(w) > waveCount(a[i - 1]) && zombieHp(w) > zombieHp(a[i - 1]))));
  // Idle player: zombies tear planks, climb in and kill.
  let s = new Sim({ seed: 2 }), torn = 0, climbed = 0; while (!s.over && s.t < 120) { s.step(1 / 60, NEUTRAL); for (const e of s.events) { if (e.type === 'plank' && e.torn) torn++; if (e.type === 'climb') climbed++; } s.events.length = 0; }
  check('outpost: idle player is overrun (planks torn, zombies climb in)', s.over && torn >= PLANKS && climbed >= 1, `t=${Math.round(s.t)} torn=${torn} climbed=${climbed}`);
  // Headshots.
  s = quiet(); let Z = dummy(s, 3, 3); const a = aimAt(s, 3, 1.62, 3); s.p.yaw = a.yaw; s.p.pitch = a.pitch; const pts = s.points; press(s, { fire: true });
  const hit = s.events.find((e) => e.type === 'hit'); check('outpost: aimed pistol shot is a headshot', hit && hit.head, JSON.stringify(hit));
  for (let i = 0; i < 40 && Z.state !== 'dead'; i++) { press(s, { fire: false }); for (let k = 0; k < 15; k++) press(s, {}); press(s, { fire: true }); }
  check('outpost: wave-1 zombie dies to pistol headshots and pays a headshot bonus', Z.state === 'dead' && s.stats.heads === 1 && s.points - pts >= 100, `pts+${s.points - pts}`);
  // Body shots need more hits than headshots.
  s = quiet(); Z = dummy(s, 3, 3); const b2 = aimAt(s, 3, 1.1, 3); s.p.yaw = b2.yaw; s.p.pitch = b2.pitch; press(s, { fire: true }); const bh = s.events.find((e) => e.type === 'hit');
  check('outpost: chest shot registers as a body hit', bh && !bh.head && Z.hp < Z.maxHp && Z.hp > 0);
  // Reload.
  s = quiet(); s.p.slots[0].mag = 2; press(s, { reload: true }); const busy = s.p.reloadT > 0; for (let i = 0; i < 120; i++) press(s, {});
  check('outpost: reload refills the magazine from reserve', busy && s.p.slots[0].mag === 8 && s.p.slots[0].reserve === 58, JSON.stringify(s.p.slots[0]));
  // Repair: hold F near a damaged window.
  s = quiet(); s.phase = 'wave'; s.toSpawn = 99; s.spawnT = 1e9; const w = s.windows[0]; w.planks = 2; s.p.x = w.x - w.n[0] * 0.8; s.p.z = w.z - w.n[1] * 0.8; const p0 = s.points;
  for (let i = 0; i < 60 * 3; i++) press(s, { interact: true });
  check('outpost: holding F rebuilds planks and pays repair points', w.planks === PLANKS && s.points > p0, `planks=${w.planks} +${s.points - p0}`);
  // Buying.
  s = quiet(); s.points = 400; near(s, 'smg'); press(s, { interact: true, interactEdge: true }); const denied = s.events.some((e) => e.type === 'deny') && s.p.slots.length === 1;
  s.points = 1500; press(s, {}); press(s, { interact: true, interactEdge: true }); const got = s.p.slots.some((q) => q.w === 'smg') && s.points === 500;
  check('outpost: wall-buy denies without points and sells the SMG with them', denied && got, `pts=${s.points}`);
  s.p.slots.find((q) => q.w === 'smg').reserve = 0; press(s, {}); press(s, { interact: true, interactEdge: true });
  check('outpost: buying an owned wall gun refills ammo at half price', s.p.slots.find((q) => q.w === 'smg').reserve === 210 && s.points === 0);
  s.points = 2500; near(s, 'jugg'); press(s, {}); press(s, { interact: true, interactEdge: true });
  check('outpost: Juggernog-style perk raises max health to 250', s.p.perks.jugg && s.p.maxHp === CFG.juggHp && s.p.hp === CFG.juggHp);
  s.points = 750; near(s, 'door'); press(s, {}); press(s, { interact: true, interactEdge: true });
  check('outpost: buying the door opens area B', s.doorOpen && s.points === 0);
  const fB = bfs(s.walk, 17, 0); check('outpost: open door connects the nav grid to area B', reachable(fB, 0, 3) && !reachable(bfs(new Sim().walk, 17, 0), 0, 3));
  // Mystery box.
  s.points = 950; near(s, 'box'); press(s, {}); press(s, { interact: true, interactEdge: true }); const spun = s.box.state === 'spin'; for (let i = 0; i < 60 * 3; i++) press(s, {});
  const offered = s.box.state === 'offer' && s.box.w; const bw = s.box.w; press(s, {}); press(s, { interact: true, interactEdge: true });
  check('outpost: mystery box spins, offers a weapon and hands it over', spun && offered && s.p.slots.some((q) => q.w === bw), `w=${bw}`);
  // Grenade.
  const throwG = (zs0) => { const q = quiet(); q.p.x = 0; q.p.z = 6; q.p.yaw = Math.PI / 2; q.p.pitch = -0.35; const zs = zs0.map(([x, z]) => dummy(q, x, z)); press(q, { grenade: true }); let at = null; for (let i = 0; i < 60 * 3; i++) { press(q, {}); const e = q.events.find((v) => v.type === 'explode'); if (e) at = e; q.events.length = 0; } return { q, zs, at }; };
  const t0 = throwG([]), L = t0.at; const tg = L ? throwG([[L.x - 0.6, L.z], [L.x + 0.6, L.z], [L.x, L.z - 0.6], [L.x, L.z + 0.6]]) : null;
  check('outpost: thrown grenade explodes and kills a clustered group', L && Math.hypot(L.x, L.z - 6) > 4 && tg.q.p.grenades === CFG.grenades - 1 && tg.zs.filter((z) => z.state === 'dead').length >= 3, L ? `land=${L.x.toFixed(1)},${L.z.toFixed(1)} dead=${tg.zs.filter((z) => z.state === 'dead').length}` : 'no explosion');
  // Power-ups.
  s = quiet(); [0, 1, 2].forEach((i) => dummy(s, i * 2 - 2, -6)); s.windows.forEach((q) => { q.planks = 1; }); s.drops.push({ kind: 'nuke', x: s.p.x, z: s.p.z, t: 20 }, { kind: 'carpenter', x: s.p.x, z: s.p.z, t: 20 }, { kind: 'double', x: s.p.x, z: s.p.z, t: 20 }); press(s, {});
  check('outpost: nuke, carpenter and double-points power-ups apply', s.zombies.every((q) => q.state === 'dead') && s.windows.every((q) => q.planks === PLANKS) && s.doubleT > 0);
  // Waves and determinism.
  s = new Sim({ seed: 4 }); while (s.wave < 1 && s.t < 10) s.step(1 / 60, NEUTRAL); check('outpost: first wave starts after the opening break', s.wave === 1 && s.phase === 'wave' && s.toSpawn > 0);
  const r1 = botRun('normal', 3, 200).summary(), r2 = botRun('normal', 3, 200).summary(); check('outpost: same seed and inputs replay identically', JSON.stringify(r1) === JSON.stringify(r2));
  for (const [diff, seed, need] of [['easy', 1, 5], ['normal', 2, 4], ['normal', 5, 4], ['hard', 3, 3]]) {
    const r = botRun(diff, seed), x = r.summary(), finite = r.zombies.every((q) => Number.isFinite(q.x) && Number.isFinite(q.z));
    check(`outpost: bot survives to wave ${need}+ on ${diff} (seed ${seed})`, x.wave >= need && finite, `wave=${x.wave} kills=${x.kills} heads=${x.heads} t=${Math.round(r.t)} weapons=${x.weapons} perks=${x.perks}`);
  }
}
