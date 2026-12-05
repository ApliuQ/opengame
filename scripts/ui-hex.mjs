// Browser interaction test for Hex Hamlet: hover ghost, rotation (right click, R, wheel), real mouse placement, camera pan, pause and an autoplay run to the results screen on the GPU.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const base = process.argv[2] || 'http://localhost:8080/3d/hex-hamlet/';
const out = process.argv[3] || 'dist/3d/ui-hex';
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || 'C:/devin/chrome/chrome-win64/chrome.exe', headless: process.env.HEADFUL ? false : 'new',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--window-size=1600,900', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'hh-ui-'))],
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
const cell = (q, r) => page.evaluate((a, b) => window.__omGame.cellScreen(a, b), q, r);
const best = () => page.evaluate(() => window.__omGame.best());
async function placeBest() {
  let m = await best(); for (let i = 0; i < m.k; i++) await tap('KeyR', 40);
  m = await best(); const p = await cell(m.q, m.r); await page.mouse.move(p.x, p.y); await sleep(150); await page.mouse.click(p.x, p.y); await sleep(250); return m;
}
await page.goto(base, { waitUntil: 'load' });
await page.waitForFunction(() => window.__omGame && window.__omGame.getState().mode === 'title', { timeout: 30000 });
let s = await st();
check('title menu shown on GPU', s.menu === '六边小镇' && !s.software, s.gpu);
await sleep(4000); await shot('1-title');
await page.mouse.click(1500, 880); await tap('Enter'); s = await until((v) => v.mode === 'play');
check('Enter starts a run with the starting tile', s.mode === 'play' && s.tiles === 1 && s.left === 40 && s.score === 0, `left=${s.left}`);
for (let sd = 1; sd < 40; sd++) { await act({ type: 'start', seed: sd }); const e = (await st()).cur.e; if (e.slice(-1) + e.slice(0, 5) !== e) break; }
await sleep(700);
let m = await best(), p = await cell(m.q, m.r);
await page.mouse.move(p.x, p.y, { steps: 6 }); await sleep(250); s = await st();
check('hovering a frontier cell shows the ghost tile', s.hover && s.hover.q === m.q && s.hover.r === m.r);
check('placement preview label is visible', await visible('.pv') && /\+|放不下/.test(await text('.pv')), await text('.pv'));
const e0 = s.cur.e;
await page.mouse.click(p.x, p.y, { button: 'right' }); await sleep(200); s = await st();
check('right click rotates the tile', s.cur.e === e0.slice(-1) + e0.slice(0, 5), `${e0} -> ${s.cur.e}`);
await tap('KeyR'); s = await st(); check('R rotates the tile', s.cur.e !== e0.slice(-1) + e0.slice(0, 5));
await page.mouse.wheel({ deltaY: 120 }); await sleep(200); const s2 = await st(); check('wheel rotates the tile', s2.cur.e !== s.cur.e);
await shot('2-ghost');
await page.mouse.click(400, 860); await sleep(200); s = await st(); check('clicking off the board places nothing', s.placed === 0);
await placeBest(); s = await st();
check('left click places the tile and scores', s.placed === 1 && s.tiles === 2 && s.left === 39 && s.score >= 0, `score=${s.score}`);
for (let i = 0; i < 9; i++) await placeBest();
s = await st(); check('ten tiles placed with the mouse', s.placed === 10 && s.left >= 30, `left=${s.left} score=${s.score}`);
check('HUD shows score and tiles left', +(await text('.score b')) > 0 && (await text('.left b')) === String(s.left));
const c0 = await cell(0, 0); await page.keyboard.down('KeyD'); await sleep(700); await page.keyboard.up('KeyD'); await sleep(500); const c1 = await cell(0, 0);
check('D pans the camera', c1.x < c0.x - 40, `${Math.round(c0.x)} -> ${Math.round(c1.x)}`);
await page.mouse.move(800, 300); await page.mouse.down(); await page.mouse.move(800, 420, { steps: 8 }); await page.mouse.up(); await sleep(400); const c2 = await cell(0, 0);
check('left drag pans the board', c2.y > c1.y + 40, `${Math.round(c1.y)} -> ${Math.round(c2.y)}`);
await tap('Escape'); s = await until((v) => v.mode === 'pause'); check('Esc pauses', s.mode === 'pause' && s.menu === '暂停');
await sleep(400); await tap('Escape'); s = await until((v) => v.mode === 'play'); check('Esc resumes', s.mode === 'play');
await act({ type: 'cam', cam: { ttx: 0, ttz: 0, tdist: 22 } }); await act({ type: 'auto', on: true });
s = await until((v) => v.placed >= 40 || v.phase === 'over', 60000);
check('autoplay keeps building', s.placed >= 30, `placed=${s.placed} quests=${s.quests.length}`);
await page.mouse.move(1590, 10); await sleep(1200); await shot('3-island');
check('quests were opened', s.quests.length > 0, JSON.stringify(s.quests.slice(0, 2)));
s = await st(); check('frame rate is healthy', s.fps >= 40, `fps=${s.fps} draws=${s.draws}`);
const self = await page.evaluate(() => window.__omGame.runSelfTests()); check('runSelfTests', self.ok, JSON.stringify(self.results));
await act({ type: 'left', v: 1 }); s = await until((v) => v.mode === 'results', 8000);
check('running out of tiles shows results', s.mode === 'results' && /小镇落成|新纪录/.test(s.menu), s.menu);
await sleep(800); await shot('4-results');
check('no console errors', errors.length === 0 && s.errors.length === 0, errors.join(' | '));
console.log(`Hex UI tests: ${pass} passed, ${fail} failed`);
await browser.close(); process.exit(fail ? 1 : 0);
