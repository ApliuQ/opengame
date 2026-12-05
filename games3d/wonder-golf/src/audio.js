// Procedural audio: putter strike, wood rail knocks, bumper boings, cup rattle with chime, splash, portal sweep, wind bed and a soft marimba loop.
export class Audio {
  constructor() { this.vol = { master: 0.8, music: 0.5, sfx: 0.8 }; this.ctx = null; this.next = 0; this.step = 0; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.ctx = new A();
    this.out = c.createGain(); this.out.connect(c.destination); this.sfxG = c.createGain(); this.sfxG.connect(this.out); this.musG = c.createGain(); this.musG.connect(this.out);
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
    const w = c.createBufferSource(); w.buffer = n; w.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400; this.windG = c.createGain(); this.windG.gain.value = 0.05; w.connect(f).connect(this.windG).connect(this.musG); w.start();
    this.apply(); this.next = c.currentTime + 0.2;
  }
  apply() { if (!this.ctx) return; this.out.gain.value = this.vol.master; this.sfxG.gain.value = this.vol.sfx; this.musG.gain.value = this.vol.music; }
  running() { return !!this.ctx && this.ctx.state === 'running'; }
  tone(f, d, type = 'sine', v = 0.3, at = 0, f2 = 0, dest = this.sfxG) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(dest); o.start(t); o.stop(t + d + 0.02);
  }
  burst(d, freq, v = 0.4, type = 'bandpass', at = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = 1.2;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f).connect(g).connect(this.sfxG); s.start(t, Math.random()); s.stop(t + d + 0.02);
  }
  putt(p) { this.burst(0.05, 2500, 0.3 + p * 0.4, 'highpass'); this.tone(180 + p * 120, 0.12, 'triangle', 0.25 + p * 0.25); }
  knock(v) { const k = Math.min(1, v / 6); if (k < 0.08) return; this.tone(320 + Math.random() * 60, 0.08, 'triangle', 0.1 + k * 0.3); this.burst(0.04, 1200, 0.1 + k * 0.2); }
  boing() { this.tone(220, 0.3, 'sine', 0.35, 0, 660); this.tone(440, 0.18, 'square', 0.06, 0, 1100); }
  cup() { for (let i = 0; i < 4; i++) this.tone(900 + Math.random() * 500, 0.05, 'triangle', 0.18, i * 0.06); [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.18, 0.3 + i * 0.09)); }
  splash() { this.burst(0.5, 700, 0.5, 'lowpass'); this.burst(0.3, 2400, 0.2, 'bandpass', 0.05); }
  portal() { this.tone(300, 0.4, 'sine', 0.25, 0, 1600); this.tone(1600, 0.3, 'triangle', 0.08, 0.1, 400); }
  ui() { this.tone(660, 0.06, 'triangle', 0.12); }
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.2, i * 0.12)); }
  update() {
    if (!this.running()) return; const c = this.ctx, spb = 60 / 92 / 2, scale = [0, 2, 4, 7, 9, 12, 14], prog = [0, 5, 7, 4];
    while (this.next < c.currentTime + 0.25) {
      const s = this.step++, bar = Math.floor(s / 8) % 4, root = 196 * Math.pow(2, prog[bar] / 12), at = this.next - c.currentTime;
      if (s % 8 === 0) this.tone(root / 2, spb * 7, 'sine', 0.12, at, 0, this.musG);
      const h = (s * 7919 + bar * 31) % 11; if (h < 5) this.tone(root * Math.pow(2, scale[(s * 3 + bar) % 7] / 12), 0.35, 'triangle', 0.07, at, 0, this.musG);
      this.next += spb;
    }
  }
}
