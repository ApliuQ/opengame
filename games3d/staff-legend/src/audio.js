// Procedural WebAudio: combat SFX and an ambient pentatonic score with drums for boss fights.
export class Audio {
  constructor() { this.ctx = null; this.vol = { master: 0.8, sfx: 0.9, music: 0.55 }; this.musicMode = 'calm'; this.nextNote = 0; this.step = 0; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C();
    this.comp = c.createDynamicsCompressor(); this.comp.connect(c.destination);
    this.master = c.createGain(); this.master.connect(this.comp);
    this.sfxG = c.createGain(); this.sfxG.connect(this.master);
    this.musG = c.createGain(); this.musG.connect(this.master);
    const len = c.sampleRate; const b = c.createBuffer(1, len, c.sampleRate); const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = b; this.apply();
  }
  apply() { if (!this.ctx) return; this.master.gain.value = this.vol.master; this.sfxG.gain.value = this.vol.sfx; this.musG.gain.value = this.vol.music * 0.5; }
  suspend(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }
  tone(f, dur, o = {}) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + (o.at || 0);
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t); if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.v || 0.3, t + (o.a || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(o.bus || this.sfxG); osc.start(t); osc.stop(t + dur + 0.05);
  }
  hiss(dur, o = {}) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + (o.at || 0);
    const s = c.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = o.rate || 1;
    const f = c.createBiquadFilter(); f.type = o.filter || 'bandpass'; f.frequency.setValueAtTime(o.f || 1200, t); if (o.fto) f.frequency.exponentialRampToValueAtTime(o.fto, t + dur); f.Q.value = o.q || 1;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.v || 0.3, t + (o.a || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(o.bus || this.sfxG); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  play(n, k = 1) {
    if (!this.ctx) return;
    switch (n) {
      case 'swing': this.hiss(0.18, { f: 900, fto: 2600, q: 2, v: 0.22 * k, a: 0.04 }); break;
      case 'swingHeavy': this.hiss(0.35, { f: 400, fto: 1600, q: 1.5, v: 0.35, a: 0.08 }); break;
      case 'hit': this.tone(160, 0.12, { type: 'square', to: 60, v: 0.25 * k }); this.hiss(0.1, { f: 2200, q: 0.8, v: 0.3 * k }); break;
      case 'hitHeavy': this.tone(90, 0.35, { type: 'sawtooth', to: 35, v: 0.4 }); this.hiss(0.25, { f: 800, fto: 200, v: 0.4, filter: 'lowpass' }); break;
      case 'clang': this.tone(1200, 0.25, { type: 'triangle', v: 0.15 }); this.tone(1810, 0.2, { type: 'triangle', v: 0.1 }); break;
      case 'hurt': this.tone(220, 0.2, { type: 'sawtooth', to: 110, v: 0.25 }); this.hiss(0.15, { f: 500, v: 0.25 }); break;
      case 'dodge': this.hiss(0.22, { f: 600, fto: 300, v: 0.18, a: 0.03 }); break;
      case 'perfect': this.tone(880, 0.5, { v: 0.2 }); this.tone(1320, 0.6, { v: 0.15, at: 0.05 }); this.hiss(0.4, { f: 4000, q: 3, v: 0.1 }); break;
      case 'spell': for (let i = 0; i < 4; i++) this.tone(660 * [1, 1.25, 1.5, 2][i], 0.6, { type: 'triangle', v: 0.12, at: i * 0.05 }); break;
      case 'drink': this.tone(300, 0.15, { to: 500, v: 0.12 }); this.tone(320, 0.15, { to: 540, v: 0.1, at: 0.25 }); break;
      case 'heal': this.tone(523, 0.5, { v: 0.12 }); this.tone(784, 0.6, { v: 0.1, at: 0.08 }); break;
      case 'charge': this.tone(110, 0.6, { type: 'sawtooth', to: 220, v: 0.08, a: 0.2 }); break;
      case 'focus': this.tone(440 * k, 0.2, { type: 'triangle', v: 0.1 }); break;
      case 'roar': this.tone(90, 1.3, { type: 'sawtooth', to: 50, v: 0.35, a: 0.1 }); this.hiss(1.3, { f: 300, fto: 120, v: 0.35, filter: 'lowpass', a: 0.1 }); break;
      case 'growl': this.tone(130, 0.4, { type: 'sawtooth', to: 80, v: 0.15 }); break;
      case 'arrow': this.hiss(0.25, { f: 3000, fto: 1200, q: 4, v: 0.1 }); break;
      case 'fire': this.hiss(0.6, { f: 500, fto: 1500, v: 0.25, filter: 'lowpass', a: 0.05 }); break;
      case 'boom': this.tone(60, 0.6, { to: 30, v: 0.5 }); this.hiss(0.5, { f: 400, fto: 80, v: 0.4, filter: 'lowpass' }); break;
      case 'step': this.hiss(0.06, { f: 300, v: 0.05 * k, filter: 'lowpass' }); break;
      case 'kill': this.tone(196, 0.5, { type: 'triangle', v: 0.15 }); this.tone(147, 0.7, { type: 'triangle', v: 0.12, at: 0.1 }); break;
      case 'pickup': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', v: 0.12, at: i * 0.07 })); break;
      case 'ui': this.tone(660, 0.08, { type: 'triangle', v: 0.08 }); break;
      case 'shrine': [392, 523, 659].forEach((f, i) => this.tone(f, 1.2, { v: 0.12, at: i * 0.15 })); break;
      case 'death': this.tone(196, 1.5, { type: 'sawtooth', to: 49, v: 0.2 }); break;
      case 'victory': [392, 494, 587, 784, 988].forEach((f, i) => this.tone(f, 1.4, { type: 'triangle', v: 0.14, at: i * 0.18 })); break;
    }
  }
  setMusic(mode) { this.musicMode = mode; }
  update() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const boss = this.musicMode === 'boss', bpm = boss ? 132 : 72, beat = 60 / bpm / 2;
    if (this.nextNote < c.currentTime) this.nextNote = c.currentTime + 0.05;
    const scale = [146.8, 164.8, 196, 220, 246.9, 293.7, 329.6, 392];
    while (this.nextNote < c.currentTime + 0.25) {
      const at = this.nextNote - c.currentTime, st = this.step++;
      this.nextNote += beat;
      if (this.musicMode === 'silent') continue;
      if (st % 16 === 0) this.tone(scale[0] / 2, beat * 14, { v: 0.18, at, a: 0.5, bus: this.musG });
      if (st % 16 === 8) this.tone(scale[st % 32 < 16 ? 3 : 2] / 2, beat * 8, { v: 0.14, at, a: 0.4, bus: this.musG });
      const r = Math.abs(Math.sin(st * 12.9898) * 43758.5453 % 1);
      if (r < (boss ? 0.55 : 0.28)) this.tone(scale[Math.floor(r * 97) % scale.length] * 2, beat * (boss ? 1.5 : 3), { type: 'triangle', v: boss ? 0.08 : 0.06, at, a: 0.01, bus: this.musG });
      if (boss) {
        if (st % 4 === 0) this.tone(70, 0.3, { to: 40, v: 0.45, at, bus: this.musG });
        if (st % 8 === 4) this.hiss(0.18, { f: 1800, v: 0.18, at, bus: this.musG });
        if (st % 2 === 1) this.hiss(0.05, { f: 7000, q: 2, v: 0.05, at, bus: this.musG });
      } else if (st % 32 === 0) this.tone(988, 3, { v: 0.04, at, a: 0.01, bus: this.musG });
    }
  }
}
