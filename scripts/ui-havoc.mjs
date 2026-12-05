// Browser interaction test for Heaven Havoc: drives menus and flight with real keyboard events on the GPU.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const url = process.argv[2] || 'http://localhost:8080/3d/heaven-havoc/';
const out = process.argv[3] || 'dist/3d/ui-havoc';
fs.mkdirSync(out, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'hh-ui-'));
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || 'C:/devin/chrome/chrome-win64/chrome.exe', headless: process.env.HEADFUL ? false : 'new',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--window-size=1600,900', '--user-data-dir=' + profile],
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
const until = async (pred, ms = 3000) => { const t0 = Date.now(); let v; do { v = await st(); if (pred(v)) return v; await sleep(80); } while (Date.now() - t0 < ms); return v; };
const press = async (k, pred, ms = 1500) => { await page.keyboard.down(k); const v = await until(pred, ms); await page.keyboard.up(k); await sleep(150); return v; };


await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__omGame && window.__omGame.getState().mode === 'title', { timeout: 30000 });
let s = await st();
check('title menu shown on GPU', s.menu === '大闹天宫' && !s.software, s.gpu);
await sleep(2500);
await page.screenshot({ path: `${out}/1-title.png` });
await page.mouse.click(20, 880);
s = await press('Enter', (v) => v.mode === 'play');
check('Enter starts a run', s.mode === 'play' && s.phase === 'play' && s.level === 1, `phase=${s.phase}`);
const z0 = s.z;
s = await press('KeyW', (v) => v.z < z0 - 3, 2500);
check('W moves forward (-z)', s.z < z0 - 3, `dz=${(s.z - z0).toFixed(1)}`);
const x0 = s.x;
s = await press('KeyD', (v) => v.x > x0 + 3, 2500);
check('D moves right', s.x > x0 + 3, `dx=${(s.x - x0).toFixed(1)}`);
const x1 = s.x; await page.keyboard.down('KeyA'); await sleep(120); await page.keyboard.down('Space'); await sleep(100); await page.keyboard.up('Space'); await sleep(160); await page.keyboard.up('KeyA'); s = await st();
check('Space dashes', x1 - s.x > 4, `dx=${(x1 - s.x).toFixed(1)}`);
s = await until((v) => v.phase === 'levelup', 60000);
check('level-up offers choices', s.phase === 'levelup' && s.choices && s.choices.length >= 2 && new Set(s.choices).size === s.choices.length, JSON.stringify(s.choices));
await sleep(500); await page.screenshot({ path: `${out}/2-levelup.png` });
const n0 = Object.values(s.skills).reduce((a, b) => a + b, 0), t0 = s.time;
await sleep(500); s = await st();
check('game frozen during level-up', s.time === t0);
s = await press('Digit1', (v) => v.phase !== 'levelup' || Object.values(v.skills).reduce((a, b) => a + b, 0) > n0, 1500);
check('key 1 picks a skill', Object.values(s.skills).reduce((a, b) => a + b, 0) > n0, JSON.stringify(s.skills));
if (s.phase === 'levelup') for (let i = 0; i < 6 && s.phase === 'levelup'; i++) s = await press('Enter', (v) => v.phase !== 'levelup', 600);
s = await press('Escape', (v) => v.mode === 'pause');
check('Esc pauses', s.mode === 'pause' && s.menu === '暂停', s.menu);
const tp = s.time; await sleep(600); s = await st();
check('run frozen while paused', s.time === tp);
await page.screenshot({ path: `${out}/3-pause.png` });
s = await press('Escape', (v) => v.mode === 'play', 2000);
check('Esc resumes', s.mode === 'play');
await page.evaluate(() => window.__omGame.sendAction({ type: 'autoplay' }));
await page.evaluate(() => window.__omGame.sendAction({ type: 'warp', time: 200 }));
const perf = []; let maxE = 0;
for (let i = 0; i < 40; i++) { await sleep(1000); const g = await page.evaluate(() => window.__omGame.getStats()); perf.push(g.fps); maxE = Math.max(maxE, g.enemies); }
perf.sort((a, b) => a - b);
check('horde perf sampled', perf[0] > 20, `enemies<=${maxE} fps min=${perf[0]} median=${perf[20]}`);
await page.screenshot({ path: `${out}/4-horde.png` });
await page.evaluate(() => window.__omGame.sendAction({ type: 'warp', time: 299.5 }));
s = await until((v) => v.boss, 5000);
check('Erlang Shen arrives at 5:00', !!s.boss && s.boss.hp > 0, JSON.stringify(s.boss));
await sleep(2500); await page.screenshot({ path: `${out}/5-boss.png` });
s = await until((v) => v.mode === 'results', 240000);
check('run ends and results menu opens', s.mode === 'results' && (s.phase === 'victory' || s.phase === 'dead'), `phase=${s.phase} menu=${s.menu} t=${s.time}`);
await sleep(800); await page.screenshot({ path: `${out}/6-results.png` });
s = await press('Enter', (v) => v.mode === 'play' && v.time < 2, 2500);
check('rematch from results', s.mode === 'play' && s.level === 1, `t=${s.time}`);
const r = await page.evaluate(() => window.__omGame.runSelfTests());
check('runSelfTests', r.passed, JSON.stringify(r.checks.filter((c) => !c.passed)));
check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`\nHavoc UI tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
