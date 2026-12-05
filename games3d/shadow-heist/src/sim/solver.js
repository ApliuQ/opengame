// Breadth-first solver over full game states; used by tests to prove every level is beatable and to derive par.
import { Sim, DIR_KEYS } from './sim.js';

export function actions(s) {
  const out = DIR_KEYS.filter((d) => s.canMove(d)).map((d) => ({ type: 'move', d }));
  out.push({ type: 'wait' });
  for (const c of s.throwTargets()) out.push({ type: 'throw', x: c.x, y: c.y });
  return out;
}

// opts: { gem: require the gem, noRocks: forbid throws, noTakedowns: forbid takedowns, limit: max states }
export function solve(levelIndex, opts = {}, def = null) { return solveFrom(new Sim(levelIndex, def), opts); }

export function solveFrom(root, opts = {}) {
  const seen = new Set([root.stateKey()]);
  let frontier = [{ s: root, path: [] }];
  const limit = opts.limit || 400000;
  while (frontier.length && seen.size < limit) {
    const next = [];
    for (const { s, path } of frontier) for (const a of actions(s)) {
      if (opts.noRocks && a.type === 'throw') continue;
      const n = s.clone();
      if (!n.act(a) || n.phase === 'caught') continue;
      if (opts.noTakedowns && n.takedowns > 0) continue;
      const p = path.concat([a]);
      if (n.phase === 'won') { if (!opts.gem || !n.hasGem || n.gem) return { moves: p.length, path: p }; continue; }
      const k = n.stateKey();
      if (seen.has(k)) continue;
      seen.add(k); next.push({ s: n, path: p });
    }
    frontier = next;
  }
  return null;
}
