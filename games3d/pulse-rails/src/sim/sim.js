// Deterministic Pulse Rails simulation: song clock, timing judgements, holds, combo, health, overdrive and results.
import { LANES, JUDGE, PTS, HP, OD, LEAD, DIFF, SONGS, genChart, songOf } from './data.js';

export class Sim {
  constructor({ song = 'dawn', difficulty = 'normal', seed = 1 } = {}) {
    this.seed = seed; this.difficulty = difficulty; this.D = DIFF[difficulty] || DIFF.normal;
    this.chart = genChart(song, difficulty, seed); this.song = this.chart.song; this.dur = this.chart.dur;
    this.notes = this.chart.notes.map((n) => Object.assign({ state: 0, hitT: null }, n));
    this.t = -LEAD; this.phase = 'play'; this.score = 0; this.combo = 0; this.maxCombo = 0; this.hp = HP.start; this.od = 0; this.odT = 0;
    this.counts = { perfect: 0, great: 0, good: 0, miss: 0, holdDone: 0, holdBreak: 0, ghost: 0 }; this.next = 0; this.holding = Array(LANES).fill(null); this.events = [];
  }
  ev(type, o = {}) { this.events.push(Object.assign({ type, t: this.t }, o)); }
  mult() { return (1 + Math.min(4, Math.floor(this.combo / 25)) * 0.1) * (this.odT > 0 ? OD.mult : 1); }
  addHp(v) { this.hp = Math.max(0, Math.min(HP.start, this.hp + v)); }
  bump() { this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo); }
  miss(n) { n.state = 2; this.counts.miss++; this.combo = 0; this.addHp(this.D.miss); this.ev('miss', { lane: n.lane, id: n.id }); }
  step(dt) {
    if (this.phase !== 'play') return;
    this.t += dt; if (this.odT > 0) { this.odT -= dt; if (this.odT <= 0) { this.odT = 0; this.ev('odEnd'); } }
    const N = this.notes;
    while (this.next < N.length && N[this.next].t < this.t - JUDGE.good) { const n = N[this.next]; if (n.state === 0) this.miss(n); this.next++; }
    for (let L = 0; L < LANES; L++) { const h = this.holding[L]; if (h && this.t >= h.t + h.len) this.finishHold(L); }
    if (this.hp <= 0) { this.phase = 'fail'; this.ev('fail'); return; }
    if (this.t >= this.dur + 0.5 && this.next >= N.length && this.holding.every((h) => !h)) { this.phase = 'clear'; this.ev('clear', { grade: this.grade(), fc: this.fc() }); }
  }
  press(lane) {
    if (this.phase !== 'play' || lane < 0 || lane >= LANES) return null;
    const N = this.notes; let n = null;
    for (let i = Math.max(0, this.next - 4); i < N.length && N[i].t <= this.t + JUDGE.good; i++) { const c = N[i]; if (c.lane === lane && c.state === 0 && Math.abs(c.t - this.t) <= JUDGE.good) { n = c; break; } }
    if (!n) { this.counts.ghost++; this.ev('ghost', { lane }); return null; }
    const d = this.t - n.t, a = Math.abs(d), j = a <= JUDGE.perfect ? 'perfect' : a <= JUDGE.great ? 'great' : 'good';
    this.counts[j]++; this.bump(); this.addHp(HP[j]); this.score += Math.round(PTS[j] * this.mult()); n.hitT = this.t;
    if (this.odT <= 0) this.od = Math.min(OD.need, this.od + (OD[j] || 0));
    if (n.len > 0) { n.state = 3; this.holding[lane] = n; } else n.state = 1;
    this.ev('hit', { lane, j, d, id: n.id, deg: n.deg, hold: n.len > 0 }); return j;
  }
  finishHold(L) { const h = this.holding[L]; h.state = 4; this.holding[L] = null; this.counts.holdDone++; this.bump(); this.score += Math.round(150 * this.mult()); this.ev('holdDone', { lane: L, id: h.id }); }
  release(lane) {
    const h = this.holding[lane]; if (!h || this.phase !== 'play') return;
    if (this.t >= h.t + h.len - JUDGE.good) return this.finishHold(lane);
    h.state = 5; this.holding[lane] = null; this.counts.holdBreak++; this.combo = 0; this.addHp(HP.holdBreak); this.ev('holdBreak', { lane, id: h.id });
  }
  overdrive() { if (this.phase !== 'play' || this.odT > 0 || this.od < OD.need) return false; this.odT = OD.dur; this.od = 0; this.ev('od'); return true; }
  judged() { const c = this.counts; return c.perfect + c.great + c.good + c.miss; }
  acc() { const c = this.counts, n = this.judged(); return n ? (c.perfect + c.great * 0.7 + c.good * 0.4) / n : 1; }
  grade() { const a = this.acc(); return this.phase === 'fail' ? 'F' : a >= 0.95 ? 'S' : a >= 0.88 ? 'A' : a >= 0.78 ? 'B' : a >= 0.65 ? 'C' : 'D'; }
  fc() { return this.counts.miss === 0 && this.counts.holdBreak === 0; }
  progress() { return Math.max(0, Math.min(1, this.t / this.dur)); }
  summary() {
    return { phase: this.phase, song: this.song.id, difficulty: this.difficulty, t: +this.t.toFixed(3), dur: this.dur, score: this.score, combo: this.combo, maxCombo: this.maxCombo, hp: this.hp,
      od: this.od, odT: +this.odT.toFixed(2), counts: Object.assign({}, this.counts), total: this.notes.length, judgedN: this.judged(), acc: +this.acc().toFixed(4), grade: this.grade(), fc: this.fc() };
  }
}
export { LANES, JUDGE, PTS, HP, OD, LEAD, DIFF, SONGS, songOf };
