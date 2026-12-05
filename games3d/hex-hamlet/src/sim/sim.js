// Deterministic Hex Hamlet simulation: hex board, placement validation, edge scoring, perfect tiles, terrain groups and quests.
import { mulberry, TER, DIRS, opp, key, CFG, DIFF, QUEST_TER, makeTile, rotate } from './data.js';

export class Sim {
  constructor({ seed = 1, difficulty = 'normal' } = {}) {
    this.seed = seed; this.rng = mulberry(seed); this.difficulty = difficulty; this.D = DIFF[difficulty] || DIFF.normal;
    this.grid = new Map(); this.n = 0; this.score = 0; this.left = this.D.stack; this.phase = 'play'; this.events = []; this.quests = []; this.qid = 1; this.sinceQuest = 0;
    this.stats = { placed: 0, perfect: 0, matched: 0, questsDone: 0, best: 0, skipped: 0 };
    const t0 = this.draw(); this.grid.set(key(0, 0), Object.assign(t0, { q: 0, r: 0, perfect: false }));
    this.queue = Array.from({ length: CFG.preview }, () => this.draw()); this.cur = this.queue.shift(); this.queue.push(this.draw());
  }
  ev(type, o = {}) { this.events.push(Object.assign({ type }, o)); }
  draw() {
    const t = makeTile(this.rng, this.n++); this.sinceQuest++;
    const pending = this.quests.filter((q) => !q.done).length + ((this.queue || []).filter((x) => x.quest).length) + (this.cur && this.cur.quest ? 1 : 0);
    if (this.n > 2 && this.sinceQuest >= CFG.questEvery / this.D.quest && pending < CFG.maxQuests) { const opts = QUEST_TER.filter((x) => t.e.includes(x)); if (opts.length) { t.quest = opts[Math.floor(this.rng() * opts.length)]; this.sinceQuest = 0; } }
    return t;
  }
  at(q, r) { return this.grid.get(key(q, r)); }
  rotateCur(d = 1) { if (this.phase !== 'play') return; this.cur.e = rotate(this.cur.e, ((d % 6) + 6) % 6); this.ev('rotate'); }
  frontier() {
    const out = new Map();
    for (const t of this.grid.values()) for (const [dq, dr] of DIRS) { const q = t.q + dq, r = t.r + dr, k = key(q, r); if (!this.grid.has(k) && !out.has(k)) out.set(k, { q, r }); }
    return [...out.values()];
  }
  check(q, r, e = this.cur.e) {
    if (this.grid.has(key(q, r))) return null;
    let match = 0, nb = 0; const edges = [];
    for (let i = 0; i < 6; i++) {
      const o = this.at(q + DIRS[i][0], r + DIRS[i][1]); if (!o) { edges.push('-'); continue; }
      nb++; const a = e[i], b = o.e[opp(i)];
      if (a === b) { match++; edges.push('m'); } else if (!TER[a].land || !TER[b].land) return null; else edges.push('x');
    }
    if (!nb) return null;
    return { match, nb, edges, perfect: nb === 6 && match === 6 };
  }
  isPerfect(t) { for (let i = 0; i < 6; i++) { const o = this.at(t.q + DIRS[i][0], t.r + DIRS[i][1]); if (!o || o.e[opp(i)] !== t.e[i]) return false; } return true; }
  hasMove(e = this.cur.e) { const f = this.frontier(); for (let k = 0; k < 6; k++) { const re = rotate(e, k); if (f.some((c) => this.check(c.q, c.r, re))) return true; } return false; }
  group(q, r, ter) {
    const start = this.at(q, r); if (!start || !start.e.includes(ter)) return 0;
    const seen = new Set([key(q, r)]), st = [start];
    while (st.length) { const t = st.pop(); for (let i = 0; i < 6; i++) { if (t.e[i] !== ter) continue; const nq = t.q + DIRS[i][0], nr = t.r + DIRS[i][1], k = key(nq, nr), o = this.grid.get(k); if (o && !seen.has(k) && o.e[opp(i)] === ter) { seen.add(k); st.push(o); } } }
    return seen.size;
  }
  place(q, r) {
    if (this.phase !== 'play') return false;
    const c = this.check(q, r); if (!c) { this.ev('invalid'); return false; }
    const t = Object.assign(this.cur, { q, r, perfect: false }); this.grid.set(key(q, r), t);
    let pts = c.match * CFG.match, bonus = 0; this.stats.matched += c.match; this.stats.placed++; this.left--;
    const cand = [t, ...DIRS.map(([dq, dr]) => this.at(q + dq, r + dr)).filter(Boolean)];
    for (const o of cand) if (!o.perfect && this.isPerfect(o)) { o.perfect = true; pts += CFG.perfect; bonus += CFG.perfectTiles; this.stats.perfect++; this.ev('perfect', { q: o.q, r: o.r }); }
    if (t.quest) {
      const base = this.group(q, r, t.quest), lin = t.quest === 'r' || t.quest === 't';
      const target = base + Math.round((lin ? 3 + Math.floor(this.rng() * 4) : 5 + Math.floor(this.rng() * 7)) * this.D.quest);
      this.quests.push({ id: this.qid++, ter: t.quest, q, r, target, size: base, done: false }); this.ev('questNew', { ter: t.quest, target });
    }
    for (const qu of this.quests) {
      if (qu.done) continue; qu.size = this.group(qu.q, qu.r, qu.ter);
      if (qu.size >= qu.target) { qu.done = true; bonus += CFG.questTiles; pts += qu.target * CFG.questPts; this.stats.questsDone++; this.ev('questDone', { id: qu.id, ter: qu.ter, target: qu.target, q: qu.q, r: qu.r }); }
    }
    this.left += bonus; this.score += pts; this.stats.best = Math.max(this.stats.best, pts);
    this.ev('place', { q, r, pts, match: c.match, bonus });
    this.next(); return true;
  }
  next() {
    if (this.left <= 0) { this.left = 0; this.phase = 'over'; this.cur = null; this.ev('over', { score: this.score }); return; }
    this.cur = this.queue.shift(); this.queue.push(this.draw());
    let guard = 0;
    while (!this.hasMove() && guard++ < 20) { this.stats.skipped++; this.left--; this.ev('skip'); if (this.left <= 0) return this.next(); this.cur = this.queue.shift(); this.queue.push(this.draw()); }
  }
  over() { return this.phase === 'over'; }
  summary() {
    return { phase: this.phase, score: this.score, left: this.left, placed: this.stats.placed, tiles: this.grid.size, cur: this.cur && { e: this.cur.e.join(''), quest: this.cur.quest || null },
      queue: this.queue.map((t) => t.e.join('') + (t.quest ? ':' + t.quest : '')), quests: this.quests.map((q) => ({ id: q.id, ter: q.ter, size: q.size, target: q.target, done: q.done })), stats: Object.assign({}, this.stats) };
  }
}
export { TER, DIRS, CFG, DIFF, key, opp, rotate };
