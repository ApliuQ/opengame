// Static data for Pulse Rails: songs, difficulty, judgement windows and the deterministic chart generator (charts double as the lead melody).
export function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const LANES = 4;
export const JUDGE = { perfect: 0.045, great: 0.09, good: 0.135 };
export const PTS = { perfect: 300, great: 200, good: 100 };
export const HP = { start: 100, perfect: 2, great: 1, good: 0, miss: -8, holdBreak: -4 };
export const OD = { perfect: 4, great: 2, need: 100, dur: 8, mult: 2 };
export const LEAD = 2.5;
// sections: [bars, energy 0..3]; chords: scale degrees per bar (cycled); root as MIDI note.
export const SONGS = [
  { id: 'dawn', name: '晨曦航线', en: 'Dawn Route', bpm: 100, root: 57, scale: 'major', chords: [0, 5, 3, 4], sections: [[4, 0], [8, 1], [8, 2], [4, 1], [8, 2], [4, 0]], color: 0xffb070, stars: 1 },
  { id: 'comet', name: '彗星追逐', en: 'Comet Chase', bpm: 124, root: 52, scale: 'minor', chords: [0, 5, 2, 6], sections: [[4, 0], [8, 1], [8, 2], [4, 1], [8, 3], [4, 0]], color: 0x60d0ff, stars: 2 },
  { id: 'aurora', name: '极光回廊', en: 'Aurora Hall', bpm: 138, root: 55, scale: 'dorian', chords: [0, 3, 4, 3], sections: [[4, 0], [8, 1], [8, 2], [8, 1], [8, 3], [4, 0]], color: 0x70ffb0, stars: 3 },
  { id: 'nova', name: '超新星', en: 'Supernova', bpm: 168, root: 50, scale: 'minor', chords: [0, 6, 5, 4], sections: [[4, 1], [8, 2], [8, 3], [4, 1], [8, 3], [4, 2]], color: 0xff60c0, stars: 4 }
];
export const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10] };
export const DIFF = {
  easy: { name: '简单', dens: 0.55, sixteenth: 0, chord: 0, hold: 0.25, gap: 1, miss: -6 },
  normal: { name: '普通', dens: 0.85, sixteenth: 0.15, chord: 0.25, hold: 0.35, gap: 0.5, miss: -8 },
  hard: { name: '困难', dens: 1.1, sixteenth: 0.5, chord: 0.45, hold: 0.4, gap: 0.25, miss: -10 }
};
const W = [1, 0.12, 0.5, 0.12, 0.85, 0.12, 0.5, 0.12, 1, 0.12, 0.5, 0.12, 0.85, 0.12, 0.55, 0.3];
const DENS = [0.35, 0.6, 0.8, 1];
export function songOf(id) { return SONGS.find((s) => s.id === id) || SONGS[0]; }
export function genChart(songId, difficulty = 'normal', seed = 1) {
  const song = songOf(songId), D = DIFF[difficulty] || DIFF.normal, spb = 60 / song.bpm, bar = spb * 4;
  const rng = mulberry(seed * 7919 + song.bpm * 31 + Object.keys(DIFF).indexOf(difficulty) * 101);
  const notes = [], bars = [], busy = [-9, -9, -9, -9], last = [-9, -9, -9, -9];
  let b = 0, lane = 1, id = 0;
  for (const [n, energy] of song.sections) for (let k = 0; k < n; k++, b++) {
    const t0 = b * bar, chord = song.chords[b % song.chords.length]; bars.push({ t: t0, energy, chord });
    if (b < 1) continue;
    for (let s = 0; s < 16; s++) {
      const t = t0 + s * spb / 4; let w = W[s]; if (s % 2 && rng() > D.sixteenth * (energy >= 2 ? 1 : 0.3)) continue;
      if (rng() > w * DENS[energy] * D.dens) continue;
      const r = rng(); lane = r < 0.15 ? Math.floor(rng() * LANES) : Math.max(0, Math.min(LANES - 1, lane + (r < 0.55 ? 1 : -1) * (rng() < 0.8 ? 1 : 2)));
      const lanes = [lane]; if (s % 8 === 0 && energy >= 2 && rng() < D.chord) lanes.push((lane + 1 + Math.floor(rng() * 3)) % LANES);
      for (const L of lanes) {
        if (t < busy[L] + 0.001 || t - last[L] < D.gap * spb - 1e-6) continue;
        let len = 0; if (s % 8 === 0 && energy === 1 && rng() < D.hold) len = spb * (rng() < 0.5 ? 2 : 1.5);
        notes.push({ id: id++, t: +t.toFixed(4), lane: L, len: +len.toFixed(4), deg: (chord + [0, 2, 4, 7][L]) });
        last[L] = t; busy[L] = t + len + (len ? spb / 2 : 0);
      }
    }
  }
  notes.sort((a, c) => a.t - c.t || a.lane - c.lane); notes.forEach((n, i) => (n.id = i));
  return { song, notes, bars, spb, dur: b * bar };
}
