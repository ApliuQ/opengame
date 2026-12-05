// Browser interaction test for Star Bastion: builds, upgrades, waves, drafts and strikes with real mouse and keyboard events on the GPU.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const url = process.argv[2] || 'http://localhost:8080/3d/star-bastion/';
const out = process.argv[3] || 'dist/3d/ui-bastion';
fs.mkdirSync(out, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-ui-'));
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

const api = (fn, ...a) => page.evaluate(fn, ...a);
const clickTile = async (tx, tz) => { const p = await api((x, z) => window.__omGame.tileScreen(x, z), tx, tz); await page.mouse.move(p.x, p.y); await sleep(60); await page.mouse.click(p.x, p.y); await sleep(120); };

await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__omGame && window.__omGame.getState().mode === 'title', { timeout: 30000 });
let s = await st();
check('title menu shown on GPU', s.menu === '星环堡垒' && !s.software, s.gpu);
await sleep(3000); await page.screenshot({ path: `${out}/1-title.png` });
await page.mouse.click(20, 880);
s = await press('Enter', (v) => v.mode === 'play');
check('Enter starts a run in build phase', s.mode === 'play' && s.phase === 'build' && s.wave === 0 && s.place === 'pulse', `phase=${s.phase} place=${s.place}`);
await api(() => window.__omGame.sendAction({ type: 'credits', amount: 600 }));
const free = await api(() => window.__omGame.freeTiles(12));
await clickTile(...free[0]); s = await st();
check('left click builds a pulse cannon', s.towers === 1, `towers=${s.towers} credits=${s.credits}`);
await clickTile(...free[1]); await clickTile(...free[2]); s = await st();
check('repeated clicks build more towers', s.towers === 3, `towers=${s.towers}`);
s = await press('Digit2', (v) => v.place === 'frost');
check('key 2 selects frost tower', s.place === 'frost');
await clickTile(...free[3]); s = await st();
check('frost tower built', s.towers === 4);
s = await press('Digit3', (v) => true);
check('locked tower cannot be selected', s.place !== 'mortar', `place=${s.place}`);
await page.mouse.click(1590, 450, { button: 'right' }); await sleep(150);
await clickTile(...free[0]); s = await st();
check('click on tower selects it', s.selected > 0 && s.towers === 4, `sel=${s.selected}`);
await page.screenshot({ path: `${out}/2-build.png` });
const c0 = s.credits; s = await press('KeyU', (v) => v.credits < c0);
check('U upgrades selected tower', s.credits < c0, `credits ${c0}->${s.credits}`);
s = await press('KeyX', (v) => v.towers === 3);
check('X sells selected tower (full refund this phase)', s.towers === 3 && s.selected === 0, `towers=${s.towers}`);
await clickTile(...free[0]); s = await press('Digit1', (v) => v.place === 'pulse'); await clickTile(...free[0]); await clickTile(...free[4]); await clickTile(...free[5]);
s = await press('Space', (v) => v.phase === 'wave');
check('Space starts wave 1', s.phase === 'wave' && s.wave === 1, `phase=${s.phase}`);
s = await press('KeyF', (v) => v.speed === 2);
check('F toggles 2x speed', s.speed === 2);
await sleep(3500); await page.screenshot({ path: `${out}/3-wave.png` });
s = await until((v) => v.phase === 'draft', 60000);
check('clearing wave 1 opens the card draft', s.phase === 'draft' && s.choices && s.choices.length === 3 && s.coreHp === 20, `phase=${s.phase} core=${s.coreHp} choices=${s.choices}`);
await sleep(500); await page.screenshot({ path: `${out}/4-draft.png` });
s = await press('Digit1', (v) => v.phase === 'build');
check('key 1 picks a card and returns to build', s.phase === 'build' && s.wave === 1, `unlocked=${s.unlocked}`);
s = await press('Space', (v) => v.phase === 'wave');
await sleep(2500);
s = await press('KeyQ', (v) => v.armed);
check('Q arms orbital strike', s.armed);
await clickTile(9, 4); s = await st();
check('click calls orbital strike', !s.armed && s.strikeCd > 0, `cd=${s.strikeCd}`);
s = await press('Escape', (v) => v.mode === 'pause');
check('Esc pauses', s.mode === 'pause' && s.menu === '暂停');
await sleep(350);
s = await press('Escape', (v) => v.mode === 'play', 2000);
check('Esc resumes', s.mode === 'play');
await api(() => window.__omGame.sendAction({ type: 'skipTo', wave: 10 }));
await api(() => window.__omGame.sendAction({ type: 'autoplay' })); await api(() => window.__omGame.sendAction({ type: 'speed', value: 2 }));
s = await until((v) => v.wave === 10 && v.phase === 'wave', 30000);
const perf = []; let maxE = 0, bossSeen = false;
for (let i = 0; i < 30; i++) { await sleep(1000); const g = await api(() => window.__omGame.getStats()); perf.push(g.fps); maxE = Math.max(maxE, g.enemies); if (!bossSeen && (await page.$eval('.bossbar', (e) => e.style.display)) === 'block') { bossSeen = true; await sleep(1500); await page.screenshot({ path: `${out}/5-boss.png` }); } }
perf.sort((a, b) => a - b);
check('Titan boss appears on wave 10', bossSeen, `wave=${(await st()).wave}`);
check('battle perf', perf[0] > 30, `enemies<=${maxE} fps min=${perf[0]} median=${perf[15]} towers=${(await st()).towers}`);
await page.screenshot({ path: `${out}/6-late.png` });
await api(() => window.__omGame.sendAction({ type: 'autoplay', on: false }));
await api(() => window.__omGame.sendAction({ type: 'start', difficulty: 'hard', seed: 3 }));
await api(() => window.__omGame.sendAction({ type: 'speed', value: 3 }));
for (let i = 0; i < 6; i++) { s = await st(); if (s.mode !== 'play') break; if (s.phase === 'build') await press('Space', (v) => v.phase !== 'build'); if (s.phase === 'draft') await press('Digit1', (v) => v.phase !== 'draft'); s = await until((v) => v.phase !== 'wave', 40000); }
s = await until((v) => v.mode === 'results', 10000);
check('undefended core falls and results open', s.mode === 'results' && s.phase === 'defeat', `phase=${s.phase} menu=${s.menu}`);
await sleep(600); await page.screenshot({ path: `${out}/7-results.png` });
s = await press('Enter', (v) => v.mode === 'play' && v.wave === 0, 2500);
check('rematch from results', s.mode === 'play' && s.phase === 'build');
const r = await api(() => window.__omGame.runSelfTests());
check('runSelfTests', r.passed, JSON.stringify(r.checks.filter((c) => !c.passed)));
check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`\nBastion UI tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
