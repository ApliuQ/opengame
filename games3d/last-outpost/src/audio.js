// Procedural audio: gunshots per weapon, hit ticks, headshot pops, zombie groans and swipes, splintering planks, hammering, buy chimes, explosions, wave bells and a low siege drone.
export class Audio {
  constructor() { this.vol = { master: 0.8, music: 0.5, sfx: 0.8 }; this.ctx = null; this.groanT = 2; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.ctx = new A();
    this.out = c.createGain(); this.out.connect(c.destination); this.sfxG = c.createGain(); this.sfxG.connect(this.out); this.musG = c.createGain(); this.musG.connect(this.out);
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
    const w = c.createBufferSource(); w.buffer = n; w.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300; const wg = c.createGain(); wg.gain.value = 0.06; w.connect(f).connect(wg).connect(this.musG); w.start();
    for (const fr of [55, 82.4, 110.3]) { const o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.type = 'sawtooth'; o.frequency.value = fr; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; g.gain.value = 0.025; l.frequency.value = 0.07 + fr / 3000; lg.gain.value = 0.02; l.connect(lg).connect(g.gain); o.connect(lp).connect(g).connect(this.musG); o.start(); l.start(); }
    this.apply();
  }
  apply() { if (!this.ctx) return; this.out.gain.value = this.vol.master; this.sfxG.gain.value = this.vol.sfx; this.musG.gain.value = this.vol.music; }
  running() { return !!this.ctx && this.ctx.state === 'running'; }
  tone(f, d, type = 'sine', v = 0.3, at = 0, f2 = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(this.sfxG); o.start(t); o.stop(t + d + 0.02);
  }
  burst(d, freq, v = 0.4, type = 'bandpass', at = 0, q = 1.2) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f).connect(g).connect(this.sfxG); s.start(t, Math.random()); s.stop(t + d + 0.02);
  }
  shot(w) {
    const P = { pistol: [0.18, 1800, 0.5, 140], shotgun: [0.45, 700, 0.9, 70], smg: [0.1, 2200, 0.35, 160], rifle: [0.16, 1500, 0.5, 110], lmg: [0.18, 1200, 0.55, 90], raygun: [0, 0, 0, 0] }[w];
    if (w === 'raygun') { this.tone(1400, 0.25, 'square', 0.12, 0, 300); this.tone(700, 0.3, 'sawtooth', 0.08, 0, 150); return; }
    this.burst(P[0], P[1], P[2], 'lowpass'); this.burst(0.05, 4000, 0.25, 'highpass'); this.tone(P[3], P[0] * 0.8, 'triangle', 0.3, 0, 40);
  }
  hit(head) { this.tone(head ? 1800 : 1200, 0.04, 'square', 0.06); if (head) this.burst(0.12, 900, 0.3); }
  kill() { this.burst(0.2, 400, 0.25); }
  groan(d) { if (!this.ctx) return; const v = Math.max(0.02, 0.16 - d * 0.006), f = 90 + Math.random() * 60; this.tone(f, 0.9, 'sawtooth', v, 0, f * 0.7); this.burst(0.7, 500, v * 0.8); }
  swing() { this.burst(0.15, 1500, 0.2, 'bandpass', 0, 3); }
  hurt() { this.burst(0.25, 300, 0.6, 'lowpass'); this.tone(80, 0.3, 'sine', 0.4); }
  plank(torn) { if (torn) { this.burst(0.3, 900, 0.5, 'bandpass', 0, 0.8); this.tone(160, 0.2, 'triangle', 0.2, 0, 90); } else { this.tone(500, 0.05, 'square', 0.12); this.burst(0.05, 2500, 0.2); } }
  buy() { [660, 880, 1320].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.15, i * 0.07)); }
  deny() { this.tone(160, 0.2, 'square', 0.12); }
  reload() { this.tone(900, 0.03, 'square', 0.08); this.tone(600, 0.04, 'square', 0.08, 0.25); }
  empty() { this.tone(1500, 0.02, 'square', 0.06); }
  boom() { this.burst(1.2, 200, 1, 'lowpass'); this.tone(50, 0.8, 'sine', 0.6, 0, 30); }
  melee() { this.burst(0.12, 2000, 0.25, 'bandpass', 0, 2); }
  wave(start) { if (start) [220, 233, 220].forEach((f, i) => this.tone(f, 1.4, 'sawtooth', 0.12, i * 0.5, f * 0.98)); else [392, 523, 659].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.14, i * 0.15)); }
  pickup() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.25, 'sine', 0.15, i * 0.06)); }
  boxSpin() { for (let i = 0; i < 16; i++) this.tone(600 + (i % 4) * 200, 0.1, 'triangle', 0.08, i * 0.14); }
  ui() { this.tone(700, 0.05, 'triangle', 0.08); }
  update(dt, sim) { if (!sim || !this.ctx) return; if ((this.groanT -= dt) <= 0) { this.groanT = 1 + Math.random() * 2.5; const z = sim.zombies.find((q) => q.state !== 'dead' && Math.random() < 0.3); if (z) this.groan(Math.hypot(z.x - sim.p.x, z.z - sim.p.z)); } }
}
