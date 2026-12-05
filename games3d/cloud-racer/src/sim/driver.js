// Racing AI used by rivals and by the autoplay/test bot: aims through rings, dodges rocks and thunder, manages boost.
import { CFG } from './race.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function makeDriver(rnd = Math.random) {
  const mem = new Map();
  return function drive(race, r) {
    let m = mem.get(r.id);
    if (!m) { m = { noise: 0, nt: 0, wobX: 0, wobY: 0 }; mem.set(r.id, m); }
    const sk = r.skill, L = race.track.L, its = race.items;
    m.nt -= 1 / 60;
    if (m.nt <= 0) { m.nt = 0.4 + rnd() * 0.8; m.wobX = (rnd() - 0.5) * (1 - sk) * 10; m.wobY = (rnd() - 0.5) * (1 - sk) * 6; }
    let tx = 0, ty = 0, ring = null, rock = null;
    const look = 70 + sk * 90;
    for (let k = 0, i = r.ii, off = r.lapOff; k < 14; k++) {
      const it = its[i], ds = it.s + off - r.s;
      if (ds > look) break;
      if (ds > 0) {
        if (it.kind === 'ring' && !ring) ring = { it, ds };
        if (it.kind === 'rock' && !rock && ds < 30 + sk * 40 && Math.hypot(it.x - r.x, it.y - r.y) < it.r + 3.2) rock = { it, ds };
      }
      i++; if (i >= its.length) { i = 0; off += L; }
    }
    if (ring) { tx = ring.it.x; ty = ring.it.y; } else { tx = clamp(-race.track.curv(r.s + 40) * 260, -9, 9); }
    if (rock) {
      const side = r.x >= rock.it.x ? 1 : -1, nx = rock.it.x + side * (rock.it.r + 3.6);
      if (Math.abs(nx) < race.track.W - 1) tx = nx; else tx = rock.it.x - side * (rock.it.r + 3.6);
      ty = rock.it.y + (r.y >= rock.it.y ? 1 : -1) * 2;
    }
    const m2 = ((r.s % L) + L) % L;
    for (const z of race.zones) if (m2 > z.s0 - 60 && m2 < z.s1 && Math.abs(tx - z.x) < z.r + 2) tx = z.x + (tx >= z.x ? 1 : -1) * (z.r + 3);
    tx += m.wobX; ty += m.wobY;
    const k = race.track.curv(r.s);
    const ff = (k * r.v * r.v * CFG.cent) / CFG.steer;
    const steer = clamp((tx - r.x) * 0.22 - r.vx * 0.09 + ff, -1, 1);
    const climb = clamp((ty - r.y) * 0.3 - r.vy * 0.08, -1, 1);
    const straight = Math.abs(race.track.curv(r.s + 60)) < 0.006;
    const boost = r.boost > 35 + (1 - sk) * 30 && (straight || r.boost > 90) && !rock;
    const brake = Math.abs(race.track.curv(r.s + 25)) * r.v > 1.05 + sk * 0.25 && !ring;
    return { steer, climb, boost, brake };
  };
}
