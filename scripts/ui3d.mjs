// Browser interaction test for Staff Legend: drives menus and gameplay with real keyboard/mouse events on the GPU.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const url = process.argv[2] || 'http://localhost:8080/3d/staff-legend/';
const out = process.argv[3] || 'dist/3d/ui-test';
fs.mkdirSync(out, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-ui-'));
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
const tap = async (k, hold = 90) => { await page.keyboard.down(k); await sleep(hold); await page.keyboard.up(k); await sleep(250); };
const until = async (pred, ms = 3000) => { const t0 = Date.now(); let v; do { v = await st(); if (pred(v)) return v; await sleep(80); } while (Date.now() - t0 < ms); return v; };
// Press a key and poll while it is held, so short-lived states (attack, dodge) are observed even on a loaded machine.
const press = async (k, pred, ms = 1500) => { await page.keyboard.down(k); const v = await until(pred, ms); await page.keyboard.up(k); await sleep(150); return v; };
const hold = async (k, ms) => { await page.keyboard.down(k); await sleep(ms); await page.keyboard.up(k); };

await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__omGame && window.__omGame.getState().mode === 'title', { timeout: 30000 });
let s = await st();
check('title menu shown', s.menu === '棍破山河' && !s.software, s.gpu);
await page.screenshot({ path: `${out}/1-title.png` });
await page.mouse.click(20, 880);
s = await press('Enter', (v) => v.mode === 'play');
check('Enter starts a new game', s.mode === 'play' && s.phase === 'explore', `mode=${s.mode}`);
const z0 = s.z;
await hold('KeyW', 2000);
s = await st();
check('W moves player forward', s.z < z0 - 5, `dz=${(s.z - z0).toFixed(1)}`);
s = await press('KeyJ', (v) => v.state === 'attack');
check('J performs light attack', s.state === 'attack', s.state);
await sleep(900);
await page.mouse.move(800, 450); await page.mouse.move(1000, 450, { steps: 5 });
s = await press('Space', (v) => v.state === 'dodge');
check('Space dodges', s.state === 'dodge', s.state);
await sleep(800);
s = await press('Escape', (v) => v.mode === 'pause');
check('Esc opens pause menu', s.mode === 'pause' && s.menu === '暂停', s.menu);
const t0 = s.time; await sleep(600); s = await st();
check('simulation frozen while paused', s.time === t0);
await page.screenshot({ path: `${out}/2-pause.png` });
await tap('ArrowDown'); await tap('ArrowDown'); await tap('Enter');
s = await st();
check('settings menu opens from pause', s.menu === '设置', s.menu);
await tap('ArrowRight');
await page.screenshot({ path: `${out}/3-settings.png` });
await tap('Escape'); await tap('Escape');
s = await until((v) => v.mode === 'play');
check('Esc backs out to gameplay', s.mode === 'play', s.mode);
// Shrine: teleport next to the temple shrine and press E.
await page.evaluate(() => window.__omGame.sendAction({ type: 'teleport', x: 1.5, z: -185 }));
await sleep(500);
s = await press('KeyE', (v) => !!v.menu);
check('E rests at shrine and opens upgrade menu', s.menu === '古寺土地庙', s.menu);
await page.screenshot({ path: `${out}/4-shrine.png` });
await tap('Escape');
s = await until((v) => v.mode === 'play' && !v.menu);
check('leaving shrine resumes play', s.mode === 'play' && !s.menu, `${s.mode} ${s.menu}`);
// Lock-on near enemies of the courtyard.
await page.evaluate(() => window.__omGame.sendAction({ type: 'teleport', x: -4, z: -140 }));
await sleep(1500);
s = await press('Tab', (v) => v.lock != null);
check('Tab locks onto an enemy', s.lock != null, `lock=${s.lock}`);
await page.screenshot({ path: `${out}/5-lock.png` });
await tap('KeyQ');
await sleep(300);
const st2 = await page.evaluate(() => window.__omGame.getStats());
check('Q casts immobilize spell', st2.spells >= 1, `spells=${st2.spells}`);
// Save and continue.
await tap('Escape');
for (let i = 0; i < 4; i++) await tap('ArrowDown');
await tap('Enter');
s = await until((v) => v.mode === 'title');
check('return to title from pause', s.mode === 'title', s.mode);
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => window.__omGame && window.__omGame.getState().mode === 'title', { timeout: 30000 });
await page.mouse.click(20, 880);
s = await press('Enter', (v) => v.mode === 'play');
s = await until((v) => v.mode === 'play');
check('continue resumes from saved shrine', s.mode === 'play' && Math.abs(s.z - -184.5) < 3, `z=${s.z.toFixed(1)}`);
const self = await page.evaluate(() => window.__omGame.runSelfTests());
check('runSelfTests', self.ok, self.checks.filter((c) => !c.passed).map((c) => c.name).join(','));
check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
fs.rmSync(profile, { recursive: true, force: true });
console.log(`\nUI tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
