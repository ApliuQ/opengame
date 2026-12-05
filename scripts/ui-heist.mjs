// Browser interaction test for Shadow Heist: menus, real keyboard and mouse turns, undo, hints, getting caught, rock throwing, pause/settings, every floor autoplayed on the GPU and saved progress.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { Sim } from '../games3d/shadow-heist/src/sim/sim.js';
import { solve } from '../games3d/shadow-heist/src/sim/solver.js';

const base = process.argv[2] || 'http://localhost:8080/3d/shadow-heist/?test';
const out = process.argv[3] || 'dist/3d/ui-heist';
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || 'C:/devin/chrome/chrome-win64/chrome.exe', headless: process.env.HEADFUL ? false : 'new',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--window-size=1600,900', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'sh-ui-'))],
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
const until = async (pred, ms = 4000) => { const t0 = Date.now(); let v; do { v = await st(); if (pred(v)) return v; await sleep(50); } while (Date.now() - t0 < ms); return v; };
const tap = async (k) => { await page.keyboard.down(k); await sleep(50); await page.keyboard.up(k); await sleep(80); };
const settle = () => until((v) => !v.busy, 3000);
const KEY = { N: 'ArrowUp', E: 'KeyD', S: 'ArrowDown', W: 'KeyA' };
const keyAct = async (a) => { if (a.type === 'move') await tap(KEY[a.d]); else if (a.type === 'wait') await tap('Space'); else { await tap('KeyR'); await clickCell(a.x, a.y); } await settle(); };
const clickCell = async (x, y) => { const p = await page.evaluate((a, b) => window.__omGame.cellScreen(a, b), x, y); await page.mouse.click(p.x, p.y); await sleep(120); };
const toast = () => page.$eval('.toast', (e) => (+getComputedStyle(e).opacity > 0.1 ? e.textContent : '')).catch(() => '');
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const menuIs = (t) => (v) => v.menu && v.menu.title === t;

await page.goto(base, { waitUntil: 'load' });
await page.waitForFunction(() => window.__omGame && window.__omGame.getState().mode === 'title', { timeout: 30000 });
let s = await st(); check('title menu on hardware GPU', s.menu.title === '暗影大盗' && !s.software, s.gpu);
await sleep(2000); await shot('1-title');
await page.mouse.move(1500, 880); await tap('Enter'); s = await until((v) => v.mode === 'play'); check('Enter starts floor 1', s.mode === 'play' && s.level === 0 && s.sim.moves === 0);
check('guard sight tiles are drawn', (await page.evaluate(() => window.__omGame.sightCount())) > 0);
await sleep(1200); await shot('2-floor1');
const p1 = solve(0, { gem: true }).path;
for (const a of p1.slice(0, 3)) await keyAct(a);
s = await st(); check('keyboard moves take turns', s.sim.moves === 3, JSON.stringify(s.sim.p));
await tap('KeyZ'); await settle(); s = await st(); check('Z undoes one turn', s.sim.moves === 2);
await keyAct(p1[2]);
for (const a of p1.slice(3)) await keyAct(a);
s = await until(menuIs('成功逃脱'), 4000); check('floor 1 escape with gem shows result', s.menu && s.menu.title === '成功逃脱' && s.sim.gem && s.sim.takedowns === 1, JSON.stringify(s.sim));
await shot('3-result');
await tap('Enter'); s = await until((v) => v.mode === 'play' && v.level === 1); check('Next floor from result', s.level === 1);
await settle(); const s0 = s.sim;
const mv = solve(1).path[0]; const D = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }[mv.d];
await clickCell(s0.p.x + D[0], s0.p.y + D[1]); await settle(); s = await st(); check('mouse click on adjacent tile moves', s.sim.moves === 1, JSON.stringify(s.sim.p));
await clickCell(s0.p.x + 4, s0.p.y + 3); check('click on a far tile explains the rule', (await toast()).includes('相邻'));
await tap('KeyH'); await sleep(200); check('H shows a hint', (await toast()).includes('提示'));
await tap('KeyR'); await sleep(150); check('R without rocks reports none', (await toast()).includes('没有石子'));
// Find a keyboard-only route that walks into a guard's view on floor 2, then play it for real.
const findCaught = (lv) => { let fr = [{ s: new Sim(lv), p: [] }]; for (let d = 0; d < 9; d++) { const nx = []; for (const n of fr) for (const k of 'NESW') { const c = n.s.clone(); if (!c.act({ type: 'move', d: k })) continue; if (c.phase === 'caught') return n.p.concat([k]); if (c.phase === 'play') nx.push({ s: c, p: n.p.concat([k]) }); } fr = nx.slice(0, 4000); } return null; };
await tap('Escape'); await until(menuIs('暂停')); await page.keyboard.press('ArrowDown'); await sleep(60); await page.keyboard.press('ArrowDown'); await sleep(60); await tap('Enter');
s = await until((v) => v.mode === 'play' && v.sim.moves === 0); check('pause menu restarts the floor', s.sim.moves === 0);
const cr = findCaught(1); for (const d of cr) await keyAct({ type: 'move', d });
s = await until(menuIs('被发现了'), 4000); check('walking into sight gets caught', s.sim.phase === 'caught' && s.menu.title === '被发现了', cr.join(''));
await shot('4-caught');
await tap('Enter'); s = await until((v) => v.mode === 'play' && v.sim.phase === 'play'); check('caught menu undo resumes play', s.sim.phase === 'play' && s.sim.moves === cr.length - 1);
await page.evaluate(() => window.__omGame.start(3)); await settle();
const p4 = solve(3).path, ti = p4.findIndex((a) => a.type === 'throw');
for (const a of p4.slice(0, ti)) await keyAct(a);
s = await st(); check('rock picked up on floor 4', s.sim.rocks === 1);
await tap('KeyR'); s = await st(); check('R enters throw aim', s.aim); await shot('5-aim');
await clickCell(p4[ti].x, p4[ti].y); await settle(); s = await st(); check('click throws the rock', s.sim.rocks === 0 && !s.aim);
for (const a of p4.slice(ti + 1)) await keyAct(a);
s = await until(menuIs('成功逃脱'), 4000); check('floor 4 cleared with the lure', s.sim.phase === 'won');
await tap('ArrowDown'); await tap('ArrowDown'); await tap('ArrowDown'); await tap('Enter'); s = await until(menuIs('暗影大盗')); check('result returns to title', s.mode === 'title');
await tap('ArrowDown'); await tap('ArrowDown'); await tap('ArrowDown'); await tap('Enter'); s = await until(menuIs('设置'));
await tap('ArrowDown'); await tap('ArrowDown'); await tap('ArrowDown'); await tap('ArrowRight'); s = await st(); check('settings toggle sight display', s.menu.title === '设置');
await tap('ArrowRight'); await page.waitForFunction(() => 1); await tap('Escape'); await sleep(300); s = await st(); check('Esc leaves settings', s.menu.title === '暗影大盗');
// Autoplay every floor with the solver's gem route through the game hook.
const stars = [];
for (let i = 0; i < 12; i++) {
  await page.evaluate((k) => window.__omGame.start(k), i); await settle();
  const path = await page.evaluate(() => window.__omGame.solution(true)) || await page.evaluate(() => window.__omGame.solution(false));
  for (let j = 0; j < path.length; j++) { await page.evaluate((a) => window.__omGame.act(a), path[j]); if ([2, 5, 7, 9, 11].includes(i) && j === Math.floor(path.length / 2)) { await settle(); await sleep(400); await shot(`6-floor${i + 1}`); } await sleep(20); }
  s = await until((v) => v.mode === 'result', 4000); stars.push(s.progress[i] && s.progress[i].stars);
  check(`floor ${i + 1} autoplay escapes`, s.sim.phase === 'won', `moves ${s.sim.moves}/${s.sim.par}`);
}
await shot('7-final');
await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.__omGame && window.__omGame.getState().mode === 'title', { timeout: 30000 });
s = await st(); check('progress persists after reload', Object.keys(s.progress).length === 12 && s.stars >= 24, `stars ${s.stars} ${stars}`);
await sleep(1500); s = await st(); check('frame rate on GPU', s.fps >= 50, `${s.fps} fps, ${s.draws} draws`);
check('no console errors', !errors.length && !s.errors.length, errors.concat(s.errors).slice(0, 3).join(' | '));
console.log(`Shadow Heist UI: ${pass} passed, ${fail} failed`);
await browser.close(); process.exit(fail ? 1 : 0);
