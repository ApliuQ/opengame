// Browser interaction test for Pulse Rails: song select, real D F J K presses timed to notes, holds, misses, overdrive, pause, failure and an autoplay song to results on the GPU.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const base = process.argv[2] || 'http://localhost:8080/3d/pulse-rails/';
const out = process.argv[3] || 'dist/3d/ui-pulse';
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || 'C:/devin/chrome/chrome-win64/chrome.exe', headless: process.env.HEADFUL ? false : 'new',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--window-size=1600,900', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'pr-ui-'))],
  defaultViewport: { width: 1600, height: 900 }
});
const page = await browser.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
let pass = 0, fail = 0;
const check = (n, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${info}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const st = () => page.evaluate(() => window.__omGame.getState());
const act = (a) => page.evaluate((x) => window.__omGame.sendAction(x), a);
const until = async (pred, ms = 3000) => { const t0 = Date.now(); let v; do { v = await st(); if (pred(v)) return v; await sleep(60); } while (Date.now() - t0 < ms); return v; };
const tap = async (k, hold = 90) => { await page.keyboard.down(k); await sleep(hold); await page.keyboard.up(k); await sleep(120); };
const text = (sel) => page.$eval(sel, (e) => e.textContent).catch(() => '');
const visible = (sel) => page.$eval(sel, (e) => getComputedStyle(e).display !== 'none' && +getComputedStyle(e).opacity > 0.05).catch(() => false);
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const KEYS = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];
const up = () => page.evaluate(() => window.__omGame.upcoming(6));
async function playFor(sec) {
  const done = new Set(), rel = []; const t0 = Date.now();
  while (Date.now() - t0 < sec * 1000) {
    const [s0, list] = await Promise.all([page.evaluate(() => window.__omGame.getState().songT), up()]);
    const now = Date.now();
    for (let i = rel.length - 1; i >= 0; i--) if (now >= rel[i].at) { await page.keyboard.up(KEYS[rel[i].lane]); rel.splice(i, 1); }
    for (const n of list) if (!done.has(n.id) && n.t - s0 <= 0.015 && !rel.some((r) => r.lane === n.lane)) { done.add(n.id); await page.keyboard.down(KEYS[n.lane]); rel.push({ lane: n.lane, at: now + (n.len ? n.len * 1000 + 30 : 45) }); }
    await sleep(4);
  }
  for (const r of rel) await page.keyboard.up(KEYS[r.lane]);
  return done.size;
}
await page.goto(base, { waitUntil: 'load' });
await page.waitForFunction(() => window.__omGame && window.__omGame.getState().mode === 'title', { timeout: 30000 });
let s = await st();
check('title menu shown on GPU', s.menu === '律动星轨' && !s.software, s.gpu);
await sleep(3000); await shot('1-title');
await page.mouse.click(1500, 880); await tap('Enter'); s = await until((v) => v.menu === '选择曲目');
check('Enter opens song select', s.menu === '选择曲目');
await tap('Enter'); s = await until((v) => v.mode === 'play');
check('Enter starts the first song', s.mode === 'play' && s.song === 'dawn' && s.score === 0 && s.hp === 100, `audio=${s.audio}`);
s = await until((v) => v.songT > 1, 6000); check('song clock runs after the countdown', s.songT > 1 && s.t > 0.9, `songT=${s.songT}`);
const pressed = await playFor(14); s = await st(); const c = s.counts, hits = c.perfect + c.great + c.good;
check('real D F J K presses hit notes', hits >= 8 && hits >= pressed * 0.85, `pressed=${pressed} p${c.perfect} g${c.great} o${c.good} m${c.miss}`);
check('mostly PERFECT/GREAT timing', c.perfect + c.great >= hits * 0.8);
check('combo, score and accuracy update', s.maxCombo >= 5 && s.score > 1000 && s.acc > 0.6, `combo=${s.maxCombo} score=${s.score} acc=${s.acc}`);
await shot('2-play');
check('HUD shows score and combo', (await text('.score b')).length === 7 && (await visible('.hp')));
const m0 = s.counts.miss; await sleep(3500); s = await st();
check('ignored notes become MISS and drain health', s.counts.miss > m0 && s.hp < 100, `miss ${m0}->${s.counts.miss} hp=${s.hp}`);
await act({ type: 'od', v: 100 }); await tap('Space'); s = await st();
check('Space fires overdrive when charged', s.odT > 7, `odT=${s.odT}`);
await playFor(2.5); await shot('3-overdrive');
await tap('Escape'); s = await until((v) => v.mode === 'pause'); const pt = s.songT; await sleep(800); const s2 = await st();
check('Esc pauses and freezes the song clock', s.menu === '暂停' && Math.abs(s2.songT - pt) < 0.05, `${pt} -> ${s2.songT}`);
await tap('Escape'); s = await until((v) => v.mode === 'play'); await sleep(500); s = await st(); check('Esc resumes', s.mode === 'play' && s.songT > pt + 0.2);
await act({ type: 'hp', v: 1 }); s = await until((v) => v.mode === 'results', 12000);
check('health at zero fails the song and shows results', s.phase === 'fail' && s.menu === '演奏失败', s.menu);
await act({ type: 'start', song: 'nova', difficulty: 'hard' }); await act({ type: 'auto', on: true });
s = await until((v) => v.songT > 20, 30000); await shot('4-hard');
s = await st(); check('frame rate is healthy on hard', s.fps >= 50, `fps=${s.fps} draws=${s.draws}`);
s = await until((v) => v.mode === 'results', 60000);
check('autoplay clears Supernova (hard) with a top grade', s.phase === 'clear' && /S|A/.test(s.grade) && s.counts.miss === 0, `${s.grade} ${s.score} miss=${s.counts.miss}`);
await sleep(900); await shot('5-results');
const self = await page.evaluate(() => window.__omGame.runSelfTests()); check('runSelfTests', self.ok, JSON.stringify(self.results));
check('no console errors', errors.length === 0 && s.errors.length === 0, errors.join(' | '));
console.log(`Pulse UI tests: ${pass} passed, ${fail} failed`);
await browser.close(); process.exit(fail ? 1 : 0);
