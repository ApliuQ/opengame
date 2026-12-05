// Procedural race audio: wind/engine drone that follows speed, pickup chimes; music reuses Staff Legend's pentatonic score.
import { Audio as BaseAudio } from '../../staff-legend/src/audio.js';

export class RaceAudio extends BaseAudio {
  unlock() {
    super.unlock();
    if (!this.ctx || this.wind) return;
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    this.windF = c.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.Q.value = 0.7; this.windF.frequency.value = 400;
    this.wind = c.createGain(); this.wind.gain.value = 0; src.connect(this.windF); this.windF.connect(this.wind); this.wind.connect(this.sfxG); src.start();
    this.hum = c.createOscillator(); this.hum.type = 'sawtooth'; this.hum.frequency.value = 70;
    const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 300; this.humG = c.createGain(); this.humG.gain.value = 0;
    this.hum.connect(hf); hf.connect(this.humG); this.humG.connect(this.sfxG); this.hum.start();
  }
  engine(v, boosting, on) {
    if (!this.wind) return;
    const t = this.ctx.currentTime, k = Math.min(1.6, v / 60);
    this.wind.gain.setTargetAtTime(on ? 0.05 + k * 0.1 + (boosting ? 0.12 : 0) : 0, t, 0.1);
    this.windF.frequency.setTargetAtTime(300 + k * 900 + (boosting ? 700 : 0), t, 0.1);
    this.humG.gain.setTargetAtTime(on ? 0.025 + (boosting ? 0.04 : 0) : 0, t, 0.15);
    this.hum.frequency.setTargetAtTime(60 + k * 50 + (boosting ? 40 : 0), t, 0.1);
  }
  play(n, k = 1) {
    if (!this.ctx) return;
    switch (n) {
      case 'ring': [784, 1175].forEach((f, i) => this.tone(f * k, 0.25, { type: 'triangle', v: 0.12, at: i * 0.05 })); break;
      case 'peach': this.tone(660, 0.15, { to: 990, v: 0.1 }); break;
      case 'rock': this.tone(80, 0.5, { type: 'square', to: 40, v: 0.35 }); this.hiss(0.4, { f: 600, fto: 150, v: 0.45, filter: 'lowpass' }); break;
      case 'wall': this.hiss(0.2, { f: 900, v: 0.2 }); break;
      case 'bump': this.tone(140, 0.1, { type: 'square', v: 0.12 }); break;
      case 'zap': this.hiss(0.3, { f: 3000, fto: 500, v: 0.35, q: 0.6 }); this.tone(55, 0.6, { type: 'sawtooth', v: 0.2 }); break;
      case 'boost': this.hiss(0.6, { f: 400, fto: 2400, v: 0.3, a: 0.05 }); break;
      case 'count': this.tone(440, 0.25, { type: 'square', v: 0.1 }); break;
      case 'go': this.tone(880, 0.6, { type: 'square', v: 0.12 }); break;
      case 'lap': [523, 659, 784].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', v: 0.12, at: i * 0.08 })); break;
      default: super.play(n, k);
    }
  }
}
