// Launches the packaged Windows build, attaches over CDP and verifies the game boots on the GPU.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const exe = process.argv[2] || 'desktop/out/StaffLegend-win32-x64/StaffLegend.exe';
const out = process.argv[3] || 'dist/3d/smoke-desktop';
fs.mkdirSync(out, { recursive: true });
const child = spawn(exe, ['--windowed', '--remote-debugging-port=9333', '--query=autoplay=1'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
for (let i = 0; i < 30 && !browser; i++) { await sleep(1000); try { browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9333', defaultViewport: null }); } catch { /* not ready */ } }
if (!browser) { child.kill(); throw new Error('desktop build did not expose CDP'); }
const page = (await browser.pages()).find((p) => p.url().startsWith('app://'));
await page.waitForFunction(() => window.__omGame && window.__omGame.getState().mode === 'play', { timeout: 30000 });
await sleep(15000);
const r = await page.evaluate(() => ({ state: window.__omGame.getState(), stats: window.__omGame.getStats(), self: window.__omGame.runSelfTests(), desktop: !!window.desktop }));
await page.screenshot({ path: `${out}/desktop.png` });
console.log(JSON.stringify({ url: page.url(), gpu: r.state.gpu, software: r.state.software, z: Math.round(r.state.z), fps: r.stats.fps, draws: r.stats.drawCalls, errors: r.stats.errors, desktopBridge: r.desktop, self: r.self.ok }));
await browser.disconnect();
child.kill();
process.exit(r.self.ok && !r.state.software ? 0 : 1);
