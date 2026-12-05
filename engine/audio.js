// 程序化音频：全部音效与背景音乐用 WebAudio 实时合成，零音频资源，包体更小。
// 首次触摸后解锁；母线前加压缩器防削波；切后台自动挂起。
export function createAudio(platform) {
  let ctx = null;
  let master = null;
  let sfxBus = null;
  let bgmBus = null;
  let noiseBuf = null;
  let unlocked = false;
  let voices = 0;
  const MAX_VOICES = 14;
  let muted = !!platform.load('muted', false);
  let musicOn = platform.load('music', true) !== false;
  const stats = { played: 0, dropped: 0, peakVoices: 0, unlocked: false, hiddenSuspends: 0, contextState: 'none' };

  function ensure() {
    if (ctx) return ctx;
    ctx = platform.createAudioContext();
    if (!ctx) return null;
    try {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 10;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.2;
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.85;
      comp.connect(master);
      master.connect(ctx.destination);
      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.7;
      sfxBus.connect(comp);
      bgmBus = ctx.createGain();
      bgmBus.gain.value = musicOn ? 0.22 : 0;
      bgmBus.connect(comp);
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function unlock() {
    if (!ensure()) return;
    try { if (ctx.resume) ctx.resume(); } catch (e) { /* ignore */ }
    if (!unlocked) {
      unlocked = true;
      stats.unlocked = true;
      try {
        const b = ctx.createBuffer(1, 1, 22050);
        const s = ctx.createBufferSource();
        s.buffer = b;
        s.connect(ctx.destination);
        s.start(0);
      } catch (e) { /* ignore */ }
      if (pendingSong) playMusic(pendingSong);
    }
  }

  function tone({ f = 440, f2 = 0, t = 0.12, type = 'sine', v = 0.3, a = 0.006, delay = 0, bus = null }) {
    if (!ctx || !unlocked || muted) return;
    if (voices >= MAX_VOICES) { stats.dropped++; return; }
    try {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = ctx.currentTime + delay;
      osc.type = type;
      osc.frequency.setValueAtTime(f, t0);
      if (f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + t);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(v, t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + t);
      osc.connect(g);
      g.connect(bus || sfxBus);
      osc.start(t0);
      osc.stop(t0 + t + 0.05);
      voices++;
      stats.played++;
      stats.peakVoices = Math.max(stats.peakVoices, voices);
      osc.onended = () => { voices = Math.max(0, voices - 1); };
    } catch (e) { /* ignore */ }
  }

  function noise({ t = 0.1, v = 0.2, freq = 1200, q = 0.8, delay = 0 }) {
    if (!ctx || !unlocked || muted) return;
    if (voices >= MAX_VOICES) { stats.dropped++; return; }
    try {
      if (!noiseBuf) {
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = freq;
      flt.Q.value = q;
      const g = ctx.createGain();
      const t0 = ctx.currentTime + delay;
      g.gain.setValueAtTime(v, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + t);
      src.connect(flt);
      flt.connect(g);
      g.connect(sfxBus);
      src.start(t0);
      src.stop(t0 + t + 0.02);
      voices++;
      stats.played++;
      src.onended = () => { voices = Math.max(0, voices - 1); };
    } catch (e) { /* ignore */ }
  }

  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];
  const hz = (semi, base = 261.63) => base * Math.pow(2, semi / 12);
  const sfx = {
    click: () => tone({ f: 700, f2: 950, t: 0.06, type: 'triangle', v: 0.18 }),
    pop: () => tone({ f: 380, f2: 880, t: 0.09, v: 0.32 }),
    drop: () => { tone({ f: 260, f2: 110, t: 0.13, v: 0.28 }); noise({ t: 0.05, v: 0.06, freq: 900 }); },
    thud: () => { tone({ f: 120, f2: 60, t: 0.12, v: 0.3 }); },
    merge: (lv = 0) => {
      const s = PENTA[Math.min(PENTA.length - 1, lv)];
      tone({ f: hz(s + 12), t: 0.16, type: 'triangle', v: 0.26 });
      tone({ f: hz(s + 19), t: 0.2, type: 'sine', v: 0.16, delay: 0.04 });
      tone({ f: hz(s + 24), t: 0.12, type: 'sine', v: 0.08, delay: 0.09 });
    },
    coin: () => { tone({ f: 988, t: 0.07, type: 'square', v: 0.07 }); tone({ f: 1319, t: 0.16, type: 'square', v: 0.07, delay: 0.07 }); },
    win: () => [0, 4, 7, 12, 16].forEach((s, i) => tone({ f: hz(s + 12), t: 0.22, type: 'triangle', v: 0.22, delay: i * 0.09 })),
    lose: () => { tone({ f: 392, f2: 180, t: 0.55, type: 'triangle', v: 0.22 }); tone({ f: 294, f2: 140, t: 0.6, type: 'sine', v: 0.16, delay: 0.12 }); },
    hit: () => { noise({ t: 0.08, v: 0.22, freq: 600 }); tone({ f: 180, f2: 60, t: 0.1, v: 0.22 }); },
    shoot: () => tone({ f: 900, f2: 420, t: 0.06, type: 'square', v: 0.04 }),
    whoosh: () => noise({ t: 0.18, v: 0.12, freq: 2200, q: 0.5 }),
    levelup: () => [0, 2, 4, 7, 9, 12].forEach((s, i) => tone({ f: hz(s + 12), t: 0.12, type: 'square', v: 0.06, delay: i * 0.05 })),
    error: () => { tone({ f: 220, t: 0.09, type: 'square', v: 0.08 }); tone({ f: 165, t: 0.14, type: 'square', v: 0.08, delay: 0.1 }); },
    tick: (i = 0) => tone({ f: hz(PENTA[i % PENTA.length] + 12), t: 0.07, type: 'triangle', v: 0.16 }),
    charge: (k = 0) => tone({ f: 200 + k * 500, t: 0.05, type: 'sine', v: 0.05 }),
  };

  // —— 背景音乐：8 分音符步进音序器（主旋律 + 低音），提前 0.25 秒排程，节拍稳定。——
  let pendingSong = null;
  let song = null;
  let timer = null;
  let step = 0;
  let nextT = 0;
  function schedule() {
    if (!ctx || !song) return;
    const spb = 60 / song.bpm / 2;
    if (nextT < ctx.currentTime - 0.5) nextT = ctx.currentTime + 0.05;
    while (nextT < ctx.currentTime + 0.25) {
      const delay = Math.max(0, nextT - ctx.currentTime);
      if (musicOn && !muted) {
        const n = song.lead[step % song.lead.length];
        if (n !== null && n !== undefined) tone({ f: hz(n, song.base), t: spb * (song.legato || 0.85), type: song.leadType || 'triangle', v: song.leadVol || 0.13, bus: bgmBus, delay });
        if (step % 2 === 0 && song.bass) {
          const b = song.bass[(step >> 1) % song.bass.length];
          if (b !== null && b !== undefined) tone({ f: hz(b - 24, song.base), t: spb * 1.8, type: 'sine', v: 0.2, bus: bgmBus, delay });
        }
      }
      step++;
      nextT += spb;
    }
  }
  function playMusic(s) {
    pendingSong = s;
    if (!ctx || !unlocked) return;
    stopMusic();
    pendingSong = s;
    song = s;
    step = 0;
    nextT = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 60);
  }
  function stopMusic() {
    if (timer) clearInterval(timer);
    timer = null;
    song = null;
    pendingSong = null;
  }

  platform.on('hide', () => {
    if (ctx && ctx.suspend) { try { ctx.suspend(); stats.hiddenSuspends++; } catch (e) { /* ignore */ } }
  });
  platform.on('show', () => {
    if (ctx && unlocked && ctx.resume) { try { ctx.resume(); } catch (e) { /* ignore */ } }
  });

  return {
    unlock,
    tone,
    noise,
    sfx,
    play(name, arg) { if (sfx[name]) sfx[name](arg); },
    playMusic,
    stopMusic,
    musicPlaying: () => !!(song || pendingSong),
    isMuted: () => muted,
    setMuted(m) {
      muted = !!m;
      platform.save('muted', muted);
      if (master) master.gain.value = muted ? 0 : 0.85;
    },
    isMusic: () => musicOn,
    setMusic(on) {
      musicOn = !!on;
      platform.save('music', musicOn);
      if (bgmBus) bgmBus.gain.value = musicOn ? 0.22 : 0;
    },
    getStats() {
      stats.contextState = ctx ? ctx.state || 'running' : 'none';
      return Object.assign({ voices, maxVoices: MAX_VOICES, compressor: !!master }, stats);
    },
  };
}
