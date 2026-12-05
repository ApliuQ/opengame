// Browser interaction test for Cloud Racer: drives menus and flight with real keyboard events on the GPU.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const url = process.argv[2] || 'http://localhost:8080/3d/cloud-racer/';
const out = process.argv[3] || 'dist/3d/ui-racer';
fs.mkdirSync(out, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cr-ui-'));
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
check('title menu shown', s.menu === '筋斗云' && !s.software, s.gpu);
await sleep(2500);
await page.screenshot({ path: `${out}/1-title.png` });
await page.mouse.click(20, 880);
s = await press('Enter', (v) => v.mode === 'play');
check('Enter starts a race with countdown', s.mode === 'play' && s.phase === 'countdown', `phase=${s.phase}`);
s = await until((v) => v.phase === 'race', 12000);
check('countdown ends and race begins', s.phase === 'race');
const x0 = s.x;
s = await press('KeyD', (v) => v.x > x0 + 2, 2500);
check('D steers right', s.x > x0 + 2, `dx=${(s.x - x0).toFixed(1)}`);
const y0 = s.y;
s = await press('KeyW', (v) => v.y > y0 + 1.5, 2500);
check('W climbs', s.y > y0 + 1.5, `dy=${(s.y - y0).toFixed(1)}`);
s = await press('Space', (v) => v.boosting, 1500);
check('Space boosts', s.boosting, `boost=${s.boost}`);
await page.screenshot({ path: `${out}/2-race.png` });
s = await press('Escape', (v) => v.mode === 'pause');
check('Esc pauses', s.mode === 'pause' && s.menu === '暂停', s.menu);
const s0 = s.s; await sleep(600); s = await st();
check('race frozen while paused', Math.abs(s.s - s0) < 0.01);
await page.screenshot({ path: `${out}/3-pause.png` });
s = await press('Escape', (v) => v.mode === 'play', 2000);
check('Esc resumes', s.mode === 'play');
await page.evaluate(() => window.__omGame.sendAction({ type: 'autoplay', laps: 1 }));
s = await until((v) => v.mode === 'results', 150000);
check('autopilot finishes and results menu opens', s.mode === 'results' && s.finished, `menu=${s.menu} rank=${s.rank}`);
await sleep(800);
await page.screenshot({ path: `${out}/4-results.png` });
s = await press('Enter', (v) => v.mode === 'play' && v.phase === 'countdown', 2500);
check('rematch from results', s.mode === 'play' && s.phase === 'countdown', `phase=${s.phase}`);
const fps = await page.evaluate(() => window.__omGame.getStats().fps);
check('fps measured', fps > 20, `fps=${fps}`);
const r = await page.evaluate(() => window.__omGame.runSelfTests());
check('runSelfTests', r.passed, JSON.stringify(r.checks.filter((c) => !c.passed)));
check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`\nRacer UI tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
