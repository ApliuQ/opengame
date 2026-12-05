// Browser interaction test for Last Outpost: menus, mouse look, WASD/sprint, firing, ADS, reload, wall-buy, weapon swap, window repair, grenade, melee, pause, death/restart and an autoplay siege on the GPU.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const base = process.argv[2] || 'http://localhost:8080/3d/last-outpost/';
const out = process.argv[3] || 'dist/3d/ui-outpost';
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || 'C:/devin/chrome/chrome-win64/chrome.exe', headless: process.env.HEADFUL ? false : 'new',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--window-size=1600,900', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'lo-ui-'))],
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
const until = async (pred, ms = 3000) => { const t0 = Date.now(); let v; do { v = await st(); if (pred(v)) return v; await sleep(50); } while (Date.now() - t0 < ms); return v; };
const tap = async (k, hold = 90) => { await page.keyboard.down(k); await sleep(hold); await page.keyboard.up(k); await sleep(120); };
const text = (sel) => page.$eval(sel, (e) => e.textContent).catch(() => '');
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
await page.goto(base, { waitUntil: 'load' });
await page.waitForFunction(() => window.__omGame && window.__omGame.getState().mode === 'title', { timeout: 30000 });
let s = await st(); check('title menu shown on GPU', s.menu === '末日据点' && !s.software, s.gpu);
await sleep(2000); await shot('1-title');
await page.mouse.move(1500, 880); await tap('Enter'); s = await until((v) => v.menu === '选择难度'); check('Enter opens difficulty select', s.menu === '选择难度');
await tap('ArrowDown'); await tap('Enter'); s = await until((v) => v.mode === 'play', 4000);
check('normal difficulty starts a siege with a pistol and 500 points', s.mode === 'play' && s.weapon === 'pistol' && s.points === 500 && s.mag === 8, JSON.stringify([s.mode, s.weapon, s.points]));
await act({ type: 'look', yaw: 0, pitch: 0 }); await page.mouse.move(800, 450); await page.mouse.down({ button: 'middle' }); await page.mouse.up({ button: 'middle' });
const y0 = (await st()).yaw; await page.mouse.move(700, 450, { steps: 10 }); s = await st();
check('mouse movement turns the view', s.yaw > y0 + 0.05, `${y0.toFixed(3)} -> ${s.yaw.toFixed(3)}`);
await act({ type: 'look', yaw: 0, pitch: 0 }); const z0 = (await st()).z; await tap('KeyW', 600); s = await st(); check('W walks forward', s.z < z0 - 1, `${z0.toFixed(2)} -> ${s.z.toFixed(2)}`);
await act({ type: 'teleport', x: 0, z: 6 }); await act({ type: 'look', yaw: Math.PI, pitch: 0 }); await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW'); await sleep(300); s = await st(); await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
check('Shift+W sprints', s.sprinting, JSON.stringify({ sprint: s.sprinting }));
await sleep(300); await act({ type: 'teleport', x: 0, z: 3 }); await act({ type: 'look', yaw: 0, pitch: 0.3 });
await page.mouse.click(800, 450); s = await until((v) => v.mag === 7, 1500); check('left click fires (mag 8 -> 7)', s.mag === 7, `mag=${s.mag}`);
check('HUD ammo counter follows the magazine', (await text('.mg b')) === '7');
await page.mouse.down({ button: 'right' }); s = await until((v) => v.ads, 1000); await sleep(300); await shot('3-ads'); await page.mouse.up({ button: 'right' }); check('right mouse aims down sights', s.ads);
await tap('KeyR'); s = await until((v) => v.reloading, 800); const rl = s.reloading; s = await until((v) => !v.reloading && v.mag === 8, 3000); check('R reloads to a full magazine', rl && s.mag === 8, `mag=${s.mag}`);
await act({ type: 'points', n: 1500 }); await act({ type: 'teleport', x: 0, z: -8.7 }); await act({ type: 'look', yaw: 0, pitch: 0 }); s = await until((v) => v.prompt && v.prompt.includes('冲锋枪'), 1500);
check('standing at the chalk SMG shows a buy prompt', !!s.prompt && s.prompt.includes('冲锋枪'), s.prompt); await sleep(200); await shot('4-wallbuy');
await tap('KeyF'); s = await until((v) => v.weapons.includes('smg'), 1500); check('F buys the SMG and spends 1000 points', s.weapons.includes('smg') && s.points === 500 && s.weapon === 'smg', JSON.stringify([s.weapons, s.points]));
await sleep(700); await tap('KeyQ'); s = await until((v) => v.weapon === 'pistol', 1200); check('Q swaps back to the pistol', s.weapon === 'pistol');
await page.mouse.move(800, 450); await page.mouse.wheel({ deltaY: 120 }); s = await until((v) => v.weapon === 'smg', 1200); check('mouse wheel swaps weapons', s.weapon === 'smg');
await act({ type: 'damageWindow', i: 2, planks: 1 }); await act({ type: 'teleport', x: -9.1, z: 2 }); s = await until((v) => v.prompt && v.prompt.includes('修补'), 1500); check('a broken window shows the repair prompt', !!s.prompt && s.prompt.includes('修补'), s.prompt);
await page.keyboard.down('KeyF'); s = await until((v) => v.planks[2] === 6, 5000); await page.keyboard.up('KeyF'); check('holding F rebuilds all six planks', s.planks[2] === 6, JSON.stringify(s.planks));
await act({ type: 'teleport', x: 0, z: 6 }); await act({ type: 'look', yaw: Math.PI / 2, pitch: -0.2 }); const g0 = (await st()).grenadesLeft; await tap('KeyG'); s = await st(); check('G throws a grenade', s.grenadesLeft === g0 - 1, `${g0} -> ${s.grenadesLeft}`);
await sleep(2200); await tap('KeyV'); s = await st(); check('V melee keeps the game running', s.mode === 'play' && s.errors.length === 0);
await tap('Escape'); s = await until((v) => v.mode === 'pause'); check('Esc pauses', s.menu === '暂停'); await shot('5-pause');
await sleep(300); await tap('Enter'); s = await until((v) => v.mode === 'play'); check('Enter resumes', s.mode === 'play');
await act({ type: 'auto', on: true }); await act({ type: 'skipBreak' }); s = await until((v) => v.kills >= 6 && v.wave >= 2, 70000); await shot('6-siege');
check('autoplay fights through wave 1 on the GPU', s.kills >= 6 && s.wave >= 2 && !s.over, `wave=${s.wave} kills=${s.kills} hp=${s.hp}`);
check('frame rate stays smooth during the siege', s.fps >= 45, `fps=${s.fps} draws=${s.draws}`);
await act({ type: 'auto', on: false }); await act({ type: 'hurt', n: 9999 }); s = await until((v) => v.mode === 'over', 5000); check('death shows the game-over summary', s.menu === '据点失守', s.menu); await shot('7-over');
await sleep(400); await tap('Enter'); s = await until((v) => v.mode === 'play' && v.kills === 0, 3000); check('Enter on game over restarts the siege', s.mode === 'play' && s.points === 500);
const self = await page.evaluate(() => window.__omGame.runSelfTests()); check('in-page self tests', self.pass, JSON.stringify(self.results.filter((r) => !r.pass)));
check('no console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
console.log(`${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
