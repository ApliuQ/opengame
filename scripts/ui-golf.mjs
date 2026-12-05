// Browser interaction test for Wonder Golf: menus, keyboard aim and charge, mouse pull-back shots, camera controls, pause, AI turns, water penalty, scorecard and a full autoplay round on the GPU.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const base = process.argv[2] || 'http://localhost:8080/3d/wonder-golf/';
const out = process.argv[3] || 'dist/3d/ui-golf';
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || 'C:/devin/chrome/chrome-win64/chrome.exe', headless: process.env.HEADFUL ? false : 'new',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--window-size=1600,900', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'wg-ui-'))],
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
const roll = async (ms = 30000) => until((v) => v.phase !== 'roll', ms);
await page.goto(base, { waitUntil: 'load' });
await page.waitForFunction(() => window.__omGame && window.__omGame.getState().mode === 'title', { timeout: 30000 });
let s = await st(); check('title menu shown on GPU', s.menu === '奇境高尔夫' && !s.software, s.gpu);
await sleep(2500); await shot('1-title');
await page.mouse.click(1500, 880); await tap('Enter'); s = await until((v) => v.menu === '比赛设置'); check('Enter opens match setup', s.menu === '比赛设置');
await tap('ArrowDown'); await tap('ArrowDown'); await tap('ArrowDown'); await tap('Enter'); s = await until((v) => v.mode === 'play', 5000);
check('setup starts a round against one AI', s.mode === 'play' && s.players.length === 2 && s.players[1].bot != null && s.hole === 0, JSON.stringify(s.players));
await sleep(2200); const a0 = (await st()).aim.angle; await tap('KeyD', 400); s = await st();
check('D rotates the aim', s.aim.angle > a0 + 0.2, `${a0} -> ${s.aim.angle}`);
await tap('Tab'); s = await st(); check('Tab toggles the overview camera', s.overview); await sleep(1200); await shot('3-overview'); await tap('Tab'); s = await st(); check('Tab returns to the chase camera', !s.overview);
await tap('Escape'); s = await until((v) => v.mode === 'pause'); check('Esc pauses with the scorecard', s.menu === '暂停' && (await visible('table.card')), JSON.stringify([s.mode, s.menu]));
await sleep(300); await tap('Escape'); s = await until((v) => v.mode === 'play'); check('Esc resumes', s.mode === 'play', JSON.stringify([s.mode, s.menu]));
await tap('KeyA', 400); await page.keyboard.down('Space'); await sleep(450); s = await st(); await shot('2-charge');
check('holding Space charges power', s.aim.charging && s.aim.power > 0.15, `power=${s.aim.power}`);
await page.keyboard.up('Space'); s = await until((v) => v.phase === 'roll' || v.balls[0].strokes > 0);
check('releasing Space strikes the ball', s.balls[0].strokes === 1, `strokes=${s.balls[0].strokes}`);
s = await until((v) => v.cur === 1 || v.mode === 'card', 20000); check('turn passes to the AI', s.cur === 1 || s.mode === 'card');
s = await until((v) => v.balls[1].strokes > 0, 15000); check('AI takes its shot by itself', s.balls[1].strokes > 0);
s = await until((v) => (v.phase === 'aim' && v.cur === 0) || v.mode === 'card', 25000);
if (s.mode === 'play' && s.cur === 0 && !s.balls[0].holed) {
  await sleep(1500); const b = await page.evaluate(() => window.__omGame.ballScreen()); const n0 = s.balls[0].strokes;
  await page.mouse.move(b.x, b.y); await page.mouse.down(); await page.mouse.move(b.x, b.y + 40, { steps: 4 }); await page.mouse.move(b.x, b.y + 90, { steps: 4 }); s = await st();
  check('mouse pull-back sets aim power', s.aim.power > 0.05, `power=${s.aim.power}`); await page.mouse.up(); s = await until((v) => v.balls[0].strokes > n0);
  check('releasing the drag strikes the ball', s.balls[0].strokes === n0 + 1);
}
s = await until((v) => v.phase === 'aim' || v.mode === 'card', 25000);
await act({ type: 'auto', on: true }); s = await until((v) => v.mode === 'card', 60000);
check('hole ends with a scorecard', s.mode === 'card' && /第 1 洞/.test(s.menu) && s.cards.every((c) => c.length === 1), JSON.stringify(s.cards)); await sleep(600); await shot('4-card');
await tap('Enter'); s = await until((v) => v.mode === 'play' && v.hole === 1, 5000); check('Enter goes to hole 2', s.hole === 1 && s.holeName === '风车磨坊', JSON.stringify([s.mode, s.menu, s.hole, s.holeName]));
await act({ type: 'auto', on: false }); await act({ type: 'start', humans: 1, ai: 0, holes: [5], seed: 1 }); await sleep(1800);
await act({ type: 'shoot', angle: Math.PI / 2 + 0.35, power: 0.33 }); s = await roll();
check('water hazard adds a penalty stroke and resets the ball', s.balls[0].strokes === 2 && s.balls[0].z === 0, JSON.stringify(s.balls[0]));
await act({ type: 'start', humans: 1, ai: 0, holes: [1], seed: 1 }); await sleep(2500); await shot('5-windmill');
const a1 = (await st()).aim.angle; await page.mouse.move(800, 450); await page.mouse.down({ button: 'right' }); await page.mouse.move(900, 430, { steps: 5 }); await page.mouse.up({ button: 'right' }); s = await st();
check('right-drag orbits the aim', Math.abs(s.aim.angle - a1) > 0.3);
await act({ type: 'start', humans: 1, ai: 0, holes: [4], seed: 1 }); await sleep(2500); await shot('6-pinball');
await act({ type: 'start', humans: 1, ai: 0, seed: 2 }); await act({ type: 'auto', on: true });
for (let h = 0; h < 9; h++) { s = await until((v) => v.mode === 'card' || v.mode === 'results', 90000); if (h === 7) await shot('7-finale'); if (s.mode === 'results') break; await tap('Enter'); }
s = await until((v) => v.mode === 'results', 90000);
check('autoplay finishes nine holes with final results', s.mode === 'results' && s.cards[0].length === 9 && s.totals[0] <= 36, `${s.cards[0].join(' ')} = ${s.totals[0]}`);
await sleep(800); await shot('8-results');
s = await st(); check('frame rate is healthy', s.fps >= 50, `fps=${s.fps} draws=${s.draws}`);
const self = await page.evaluate(() => window.__omGame.runSelfTests()); check('runSelfTests', self.ok, JSON.stringify(self.results));
check('no console errors', errors.length === 0 && s.errors.length === 0, errors.join(' | '));
console.log(`Golf UI tests: ${pass} passed, ${fail} failed`);
await browser.close(); process.exit(fail ? 1 : 0);
