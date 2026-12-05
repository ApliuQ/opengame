// Deterministic Wonder Golf checks (course data, rolling/bounce physics, surfaces, hazards, cup, turns, caps, AI rounds); called from test3d.mjs.
import { Course, stepBall, DT, MAX_V } from '../games3d/wonder-golf/src/sim/physics.js';
import { HOLES, COURSE_PAR } from '../games3d/wonder-golf/src/sim/holes.js';
import { Game, cap } from '../games3d/wonder-golf/src/sim/game.js';
import { distField, planNow, blur } from '../games3d/wonder-golf/src/sim/bot.js';

function roll(hi, x, z, vx, vz, maxT = 20) { const C = new Course(HOLES[hi]), b = { x, z, vx, vz, holed: false, restT: 0, pcd: 0 }, ev = [], all = new Set(); let t = 0, maxZ = z;
  while (t < maxT) { t += DT; ev.length = 0; stepBall(C, b, t, DT, ev); ev.forEach((e) => all.add(e)); maxZ = Math.max(maxZ, b.z); if (b.holed || ev.includes('water') || b.restT > 0.25) break; } return { b, ev: all, t, maxZ }; }
function play(players, holes, seed = 1) { const g = new Game({ players, holes, seed }); let n = 0;
  while (g.phase !== 'done' && n++ < 400000) { if (g.phase === 'aim') { const p = g.players[g.cur], q = blur(planNow(g.C, g.ball(), g.t), p.bot ?? 0, g.rng); g.shoot(q.angle, q.power); } else if (g.phase === 'holeDone') g.nextHole(); else g.step(1 / 60); } return g; }

export function testGolf(check) {
  check('golf: 9 holes, course par 27', HOLES.length === 9 && COURSE_PAR === 27);
  check('golf: every tee and cup lies on the course and the cup is reachable', HOLES.every((h) => { const C = new Course(h); return C.inside(...h.tee) && C.inside(...h.cup) && distField(C)(...h.tee) < 60; }));
  const flat = roll(0, 0, 0, 0, 3); check('golf: a putt on flat turf decelerates and stops', !flat.b.holed && flat.b.z > 3 && flat.b.z < 7 && flat.b.vz === 0, `z=${flat.b.z.toFixed(2)}`);
  const wall = roll(0, 0, 0, 4, 0, 0.6); check('golf: rails bounce the ball back', wall.ev.has('hit') && wall.b.vx < 0);
  const sand = roll(2, -0.6, 9.5, 0, 2), green = roll(2, 1, 1, 0, 2); check('golf: sand stops the ball far sooner than turf', (sand.b.z - 9.5) < (green.b.z - 1) * 0.4, `${(sand.b.z - 9.5).toFixed(2)} vs ${(green.b.z - 1).toFixed(2)}`);
  const ice = roll(5, 0, 3.2, 0, 1.2); check('golf: ice barely slows the ball', ice.b.z - 3.2 > 4, `${(ice.b.z - 3.2).toFixed(2)}`);
  const ramp = roll(3, 0, 0, 0, 4); check('golf: a weak shot cannot climb the ramp and rolls back', ramp.b.z < 5.2 && !ramp.b.holed, `z=${ramp.b.z.toFixed(2)}`);
  const climb = roll(3, 0, 0, 0, 7.5); check('golf: a firm shot reaches the upper plateau', climb.maxZ > 8.5, `maxZ=${climb.maxZ.toFixed(2)}`);
  const slow = roll(0, 1.4, 9.6, 0, 1.4), fast = roll(0, 1.4, 9.6, 0, 6, 0.25); check('golf: a gentle putt drops, a fast one lips over', slow.b.holed && slow.ev.has('holed') && !fast.b.holed);
  const bump = roll(4, 0, 3, 0, 2.5, 1); check('golf: bumpers kick the ball away faster', bump.ev.has('bump') && Math.hypot(bump.b.vx, bump.b.vz) > 2.5 * 0.8);
  const port = roll(6, -2.5, 4.5, 0, 3, 1.5); check('golf: portals teleport and redirect the ball', port.ev.has('portal') && port.b.x > 1.5);
  const boost = roll(8, 0, 1.2, 0, 1.5, 1.2), plain = roll(0, 0, 1.2, 0, 1.5, 1.2); check('golf: boost pads accelerate the ball', boost.b.z > plain.b.z + 1.5 && boost.b.vz > 1.5, `z=${boost.b.z.toFixed(2)} vs ${plain.b.z.toFixed(2)}`);
  const wet = roll(5, -1.6, 3.2, 0, 2.5); check('golf: rolling into water reports a hazard', wet.ev.has('water'));
  let g = new Game({ players: [{}, {}], holes: [5] }); g.shoot(Math.PI / 2 + 0.35, 0.33); while (g.phase === 'roll') g.step(1 / 60);
  check('golf: water costs a penalty stroke and returns the ball', g.balls[0].strokes === 2 && g.balls[0].x === HOLES[5].tee[0] && g.balls[0].z === HOLES[5].tee[1], JSON.stringify(g.balls[0]));
  check('golf: turns pass to the next player', g.cur === 1 && g.phase === 'aim');
  g = new Game({ players: [{}], holes: [3] }); for (let i = 0; i < cap(3); i++) { g.shoot(Math.PI / 2, 0.05); while (g.phase === 'roll') g.step(1 / 60); }
  check('golf: stroke cap picks the ball up and closes the hole', g.phase === 'holeDone' && g.players[0].card[0] === cap(3) && g.balls[0].picked);
  const pro = play([{ bot: 0 }]);
  check('golf: perfect AI finishes all nine holes at or under par', pro.phase === 'done' && pro.players[0].card.length === 9 && pro.total(0) <= COURSE_PAR, pro.players[0].card.join(' '));
  const match = play([{ bot: 0.3 }, { bot: 0.9 }], [0, 1, 2, 3], 7);
  check('golf: AI match produces a scorecard and standings', match.players.every((p) => p.card.length === 4) && match.standings()[0].total <= match.standings()[1].total, match.players.map((p) => p.card.join(' ')).join(' | '));
  const r1 = play([{ bot: 0.55 }], [1, 7], 3).summary(), r2 = play([{ bot: 0.55 }], [1, 7], 3).summary();
  check('golf: same seed replays identically (windmill and moving walls included)', JSON.stringify(r1) === JSON.stringify(r2));
}
