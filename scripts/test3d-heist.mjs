// Deterministic checks for Shadow Heist: level integrity, solver proofs (solvable, par, required mechanics) and turn rules.
import { Sim } from '../games3d/shadow-heist/src/sim/sim.js';
import { LEVELS } from '../games3d/shadow-heist/src/sim/levels.js';
import { solve } from '../games3d/shadow-heist/src/sim/solver.js';

const mk = (map, dirs = '') => new Sim(0, { name: 't', tip: '', dirs, par: 9, map });
const run = (s, ...as) => { for (const a of as) s.act(typeof a === 'string' ? (a === 'w' ? { type: 'wait' } : { type: 'move', d: a }) : a); return s; };

export function testHeist(check) {
  LEVELS.forEach((L, i) => {
    const flat = L.map.join(''), guards = (flat.match(/[GPTNH]/g) || []).length, w = L.map[0].length;
    check(`[heist] L${i + 1} map integrity`, flat.split('S').length === 2 && flat.split('E').length === 2 && guards === L.dirs.length && L.map.every((r) => r.length === w) && (flat.split('v').length - 1) % 2 === 0, `${guards} guards`);
  });
  LEVELS.forEach((L, i) => {
    const t0 = Date.now(), r = solve(i), s = new Sim(i), g = s.hasGem ? solve(i, { gem: true }) : r;
    if (r) run(s, ...r.path);
    check(`[heist] L${i + 1} ${L.name} solvable within par; replay wins`, !!r && r.moves <= L.par && s.phase === 'won' && !!g, `${r && r.moves}/${L.par} gem ${g && g.moves} ${Date.now() - t0}ms`);
  });
  check('[heist] L1 needs a takedown', !solve(0, { noTakedowns: true }));
  check('[heist] L4 needs a rock', !solve(3, { noRocks: true }));
  check('[heist] L5 sentry must be taken down', !solve(4, { noTakedowns: true }));
  const rock = new Sim(3); run(rock, ...solve(3).path);
  check('[heist] thrown rock alerts a guard', rock.phase === 'won');
  const al = new Sim(3); let alerted = false; for (const a of solve(3).path) { al.act(a); if (al.events.some((e) => e.type === 'alert')) alerted = true; al.events.length = 0; }
  check('[heist] throw emits an alert event', alerted);
  check('[heist] stepping into a guard\'s sight is caught', run(mk(['########', '#S...GE#', '########'], 'W'), 'E', 'E', 'E').phase === 'caught');
  const td = run(mk(['########', '#S...GE#', '########'], 'E'), 'E', 'E', 'E', 'E');
  check('[heist] approaching from behind takes the guard down', td.takedowns === 1 && td.phase === 'play', td.phase);
  check('[heist] shadow tiles hide the thief', run(mk(['########', '#S.bG.E#', '########'], 'W'), 'E', 'E', 'w').phase === 'play');
  check('[heist] sniper sees the full line', run(mk(['########', '#S....N#', '#E######'], 'W'), 'w').phase === 'caught');
  check('[heist] walls block sniper sight', run(mk(['########', '#S.#..N#', '#E######'], 'W'), 'w').phase === 'play');
  const pt = run(mk(['#######', '#S#P..#', '#E#####'], 'E'), 'w', 'w', 'w');
  check('[heist] patrol walks then turns at walls', pt.guards[0].x === 5 && pt.guards[0].d === 'W', `${pt.guards[0].x} ${pt.guards[0].d}`);
  check('[heist] sentry turns clockwise', run(mk(['#######', '#S#T..#', '#E#####'], 'N'), 'w').guards[0].d === 'E');
  const locked = mk(['#######', '#SDk.E#', '#######']);
  check('[heist] locked door blocks without a key', !locked.canMove('E'));
  const door = run(mk(['#######', '#SkD.E#', '#######']), 'E');
  const k1 = door.keys; run(door, 'E', 'E', 'E');
  check('[heist] key opens the door', k1 === 1 && door.keys === 0 && door.phase === 'won');
  check('[heist] vents teleport to their pair', run(mk(['########', '#Sv#v.E#', '########']), 'E').p.x === 4);
  const h = mk(['##########', '#S......H#', '#E########'], 'W'); run(h, 'w');
  const far = !h.guards[0].hunting; run(h, 'E', 'E', 'E', 'E');
  check('[heist] hound hunts within three tiles', far && h.guards[0].hunting && h.guards[0].x < 8, `x=${h.guards[0].x}`);
  const a = new Sim(0), b = a.clone(); run(b, 'E');
  check('[heist] clone is independent', a.moves === 0 && b.moves === 1 && a.p.x !== b.p.x);
  const st = new Sim(0); run(st, ...solve(0, { gem: true }).path);
  check('[heist] stars: escape + gem', st.stars()[0] && st.stars()[1], JSON.stringify(st.stars()));
}

if (process.argv[1] && process.argv[1].endsWith('test3d-heist.mjs')) {
  let pass = 0, fail = 0;
  testHeist((n, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? '✔' : '✘'} ${n} ${info}`); });
  console.log(`${pass}/${pass + fail} passed`); if (fail) process.exit(1);
}
