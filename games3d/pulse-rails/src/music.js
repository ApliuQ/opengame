// WebAudio music engine: schedules procedural drums, bass, pads and arps for a chart, plays melodic hit tones and keeps a song clock.
import { SCALES, LEAD } from './sim/data.js';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export class Music {
  constructor() { this.ctx = null; this.vol = { master: 0.8, music: 0.7, sfx: 0.8 }; this.chart = null; this.k = 0; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !this.paused) this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C(); this.comp = c.createDynamicsCompressor(); this.comp.connect(c.destination);
    this.master = c.createGain(); this.master.connect(this.comp); this.mus = c.createGain(); this.mus.connect(this.master); this.sfx = c.createGain(); this.sfx.connect(this.master);
    const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = b; this.apply();
  }
  apply() { if (!this.ctx) return; this.master.gain.value = this.vol.master; this.mus.gain.value = this.vol.music * 0.6; this.sfx.gain.value = this.vol.sfx * 0.7; }
  running() { return this.ctx && this.ctx.state === 'running'; }
  songTime() { return this.running() && this.chart ? this.ctx.currentTime - this.t0 : null; }
  start(chart) { this.unlock(); this.chart = chart; this.k = 0; this.paused = false; if (this.ctx) { this.t0 = this.ctx.currentTime + LEAD; if (this.ctx.state === 'suspended') this.ctx.resume(); } }
  stop() { this.chart = null; }
  pause(on) { this.paused = on; if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }
  midi(deg, oct = 0) { const ch = this.chart.song, sc = SCALES[ch.scale]; return ch.root + sc[((deg % 7) + 7) % 7] + 12 * (Math.floor(deg / 7) + oct); }
  osc(type, f, t, dur, g0, dest, o = {}) {
    const c = this.ctx, os = c.createOscillator(), g = c.createGain(); os.type = type; os.frequency.setValueAtTime(f, t); if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    if (o.detune) os.detune.value = o.detune; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(g0, t + (o.a || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = os; if (o.lp) { const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = o.lp; os.connect(f2); node = f2; } node.connect(g); g.connect(dest); os.start(t); os.stop(t + dur + 0.05);
  }
  hiss(t, dur, g0, hp, dest) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = 'highpass'; f.frequency.value = hp; g.gain.setValueAtTime(g0, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02); }
  update() {
    if (!this.running() || !this.chart || this.paused) return;
    const ch = this.chart, step = ch.spb / 4, ahead = this.ctx.currentTime + 0.2, M = this.mus;
    while (this.t0 + this.k * step < ahead) {
      const k = this.k++, t = this.t0 + k * step, bar = Math.floor(k / 16), s = k % 16, B = ch.bars[bar]; if (!B) { if (bar > ch.bars.length + 1) this.chart = null; continue; }
      if (t < this.ctx.currentTime - 0.05) continue;
      const e = B.energy, root = this.midi(B.chord, -2);
      if (s === 0) for (const d of [0, 2, 4]) this.osc('sawtooth', mtof(this.midi(B.chord + d, -1)), t, ch.spb * 4, 0.028, M, { a: 0.3, lp: 900 + e * 400, detune: d * 4 });
      if (s === 0 || s === 8 || (e >= 2 && (s === 4 || s === 12)) || (e === 3 && s === 14)) this.osc('sine', 120, t, 0.28, 0.9, M, { to: 40 });
      if (e >= 1 && (s === 4 || s === 12)) { this.hiss(t, 0.16, 0.35, 1500, M); this.osc('triangle', 190, t, 0.08, 0.25, M, { to: 120 }); }
      if (e >= 1 && s % 2 === 0) this.hiss(t, 0.04, s % 4 ? 0.08 : 0.12, 7000, M); if (e === 3 && s % 2) this.hiss(t, 0.03, 0.06, 9000, M);
      if (e >= 1 && [0, 3, 6, 8, 11, 14].includes(s)) this.osc('square', mtof(root + (s === 14 ? 12 : 0)), t, step * 1.6, 0.11, M, { lp: 500 + e * 200 });
      if (e >= 2 && s % 2 === 0) this.osc('triangle', mtof(this.midi(B.chord + [0, 2, 4, 7][(s / 2) % 4], 1)), t, step * 1.5, 0.04, M);
    }
  }
  hit(deg, j) { if (!this.running() || !this.chart) return; const t = this.ctx.currentTime, f = mtof(this.midi(deg, 1)); this.osc('triangle', f, t, 0.35, j === 'perfect' ? 0.22 : 0.16, this.sfx); this.osc('sine', f * 2, t, 0.2, 0.06, this.sfx); }
  sfxMiss() { if (!this.running()) return; const t = this.ctx.currentTime; this.osc('sawtooth', 90, t, 0.18, 0.12, this.sfx, { to: 50, lp: 400 }); }
  ui() { if (!this.running()) return; const t = this.ctx.currentTime; this.osc('sine', 880, t, 0.08, 0.1, this.sfx); }
  od() { if (!this.running()) return; const t = this.ctx.currentTime; this.osc('sawtooth', 220, t, 0.8, 0.15, this.sfx, { to: 880, lp: 3000 }); this.hiss(t, 0.6, 0.2, 3000, this.sfx); }
}
