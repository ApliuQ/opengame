// Browser interaction test for Fog Harbor: sailing, fishing ring, cargo, dock market, night stalker, pause and an autoplay voyage to victory with real keyboard/mouse on the GPU.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const base = process.argv[2] || 'http://localhost:8080/3d/fog-harbor/';
const out = process.argv[3] || 'dist/3d/ui-harbor';
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || 'C:/devin/chrome/chrome-win64/chrome.exe', headless: process.env.HEADFUL ? false : 'new',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--window-size=1600,900', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'fh-ui-'))],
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

await page.goto(base, { waitUntil: 'load' });
await page.waitForFunction(() => window.__omGame && window.__omGame.getState().mode === 'title', { timeout: 30000 });
let s = await st();
check('title menu shown on GPU', s.menu === '雾港渔夫' && !s.software, s.gpu);
await sleep(3000); await shot('1-title');
await page.mouse.click(1500, 880);
await tap('Enter'); s = await until((v) => v.mode === 'play');
check('Enter sets sail from the harbour', s.mode === 'play' && s.phase === 'sail' && s.money === 30 && s.day === 1);
await sleep(600);
const p0 = { x: s.x, z: s.z, h: s.h };
await page.keyboard.down('KeyW'); await sleep(2200); s = await st(); await page.keyboard.up('KeyW');
check('W throttles the boat forward', s.v > 3 && Math.hypot(s.x - p0.x, s.z - p0.z) > 4, `v=${s.v}`);
await shot('2-sailing');
await page.keyboard.down('KeyA'); await sleep(800); await page.keyboard.up('KeyA'); s = await st();
check('A steers the boat', Math.abs(s.h - p0.h) > 0.3, `h ${p0.h} -> ${s.h}`);
await page.keyboard.down('KeyS'); await until((v) => Math.abs(v.v) < 0.5, 4000); await page.keyboard.up('KeyS');
const spots = await page.evaluate(() => window.__omGame.spots());
const sp = spots.find((p) => p.zone === 'shallows' && p.stock > 0);
await act({ type: 'teleport', x: sp.x, z: sp.z - 2, h: 0 }); await sleep(400);
check('fishing ground shows the F prompt', (await text('#ui > .hud > .prompt')).includes('下钩'));
await tap('KeyF'); s = await until((v) => v.phase === 'fish');
check('F casts and opens the fishing ring', s.phase === 'fish' && (await visible('#ui > .hud > .fishing')) && s.fish.need >= 1, s.fish && s.fish.name);
await sleep(500); await shot('3-fishing');
let hits = 0, guard = 0;
while (guard++ < 400) {
  s = await st(); if (s.phase !== 'fish') break;
  const d = Math.abs(Math.atan2(Math.sin(s.fish.angle - s.fish.arc.a), Math.cos(s.fish.angle - s.fish.arc.a)));
  if (d < s.fish.arc.w * 0.25) { await page.keyboard.press('Space'); hits++; await sleep(120); } else await sleep(10);
}
s = await st();
check('Space inside the lit arc reels the fish into cargo', s.phase === 'sail' && s.cargo.length >= 1 && s.stats.caught >= 1, `presses ${hits}, caught ${s.stats.caught}`);
await sleep(300); await shot('4-catch');
await tap('Tab'); await sleep(300);
check('Tab opens the cargo grid with the catch', (await visible('#ui > .hud > .cargo')) && (await page.$$('#ui .grid .it')).length === s.cargo.length);
await shot('5-cargo');
await tap('Tab');
await act({ type: 'teleport', x: 0, z: 26, h: Math.PI }); await sleep(300);
check('dock shows the E prompt', (await text('#ui > .hud > .prompt')).includes('靠岸'));
await tap('KeyE'); s = await until((v) => v.phase === 'dock');
check('E docks and opens the market', s.phase === 'dock' && (await visible('#ui > .hud > .dock')));
const m0 = s.money; await page.click('#ui .sellall'); s = await until((v) => v.money > m0);
check('clicking sell-all pays for the catch', s.money > m0 && s.cargo.length === 0, `$${m0} -> $${s.money}`);
await act({ type: 'money', v: 600 }); await sleep(250);
await page.click('#ui [data-up="engine"]'); s = await until((v) => v.up.engine === 1);
check('clicking an upgrade card buys it', s.up.engine === 1 && s.money === 600 - 120, `$${s.money}`);
await sleep(400); await shot('6-dock');
await page.click('#ui .leave'); s = await until((v) => v.phase === 'sail');
check('leave button casts off', s.phase === 'sail');
const ab = spots.find((p) => p.zone === 'abyss');
await act({ type: 'teleport', x: ab.x + 9, z: ab.z, h: 0 }); await act({ type: 'time', t: 0.78 }); await act({ type: 'panic', v: 85 });
s = await until((v) => v.warn, 25000); // stalker attacks after 8-14 s (scaled by difficulty) of high panic
check('night darkness summons the stalker warning', s.warn && s.night, `panic ${s.panic}`);
await sleep(1200); await shot('7-stalker');
const hp0 = s.hp; s = await until((v) => v.stats.attacks > 0, 12000);
check('ignoring the warning gets the hull rammed', s.stats.attacks > 0 && (s.hp < hp0 || s.stats.sinks > 0));
await tap('Escape'); s = await until((v) => v.mode === 'pause');
check('Esc pauses', s.mode === 'pause' && s.menu === '暂停');
await sleep(400); await shot('7b-pause'); await tap('Escape'); s = await until((v) => v.mode === 'play');
check('Esc resumes', s.mode === 'play');
const fpsList = []; for (let i = 0; i < 6; i++) { await sleep(500); fpsList.push((await st()).fps); }
fpsList.sort((a, b) => a - b); s = await st();
check('frame rate on GPU', fpsList[3] >= 40, `median ${fpsList[3]} fps, ${s.draws} draws`);
const self = await page.evaluate(() => window.__omGame.runSelfTests());
check('runSelfTests passes', self.pass, JSON.stringify(self.results.filter((r) => !r.pass)));

await page.goto(base + '?autoplay=1&fast=1&seed=4', { waitUntil: 'load' });
await page.waitForFunction(() => window.__omGame && window.__omGame.getState().mode === 'play', { timeout: 30000 });
await sleep(20000); await shot('8-autoplay');
s = await until((v) => v.mode === 'results', 360000);
check('autoplay voyage recovers all relics and reaches the ending', s.mode === 'results' && s.delivered === 5, `day ${s.day}, caught ${s.stats && s.stats.caught}`);
await sleep(800); await shot('9-results');
check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`Harbor UI tests: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
