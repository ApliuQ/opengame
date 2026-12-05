// Browser smoke test for 3D games: launches Chrome with GPU flags, runs autoplay, collects errors/perf and screenshots.
// Usage: node scripts/smoke3d.mjs [url] [seconds] [outDir]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let puppeteer;
try { puppeteer = (await import('puppeteer-core')).default; } catch { puppeteer = (await import(pathToFileURL(process.env.PUPPETEER_CORE + '/lib/esm/puppeteer/puppeteer-core.js').href)).default; }
const url = process.argv[2] || 'http://localhost:8080/3d/staff-legend/?autoplay=1';
const secs = Number(process.argv[3] || 30);
const outDir = process.argv[4] || 'dist/3d/smoke';
fs.mkdirSync(outDir, { recursive: true });
const chrome = process.env.CHROME || 'C:/devin/chrome/chrome-win64/chrome.exe';
const browser = await puppeteer.launch({
  executablePath: chrome, headless: process.env.HEADFUL ? false : 'new',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-unsafe-webgpu', '--autoplay-policy=no-user-gesture-required', '--window-size=1600,900', '--user-data-dir=' + path.resolve('dist/3d/.chrome-profile')],
  defaultViewport: { width: 1600, height: 900 }
});
const page = await browser.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__omGame, { timeout: 30000 });
const samples = [];
for (let t = 0; t < secs; t += 5) {
  await new Promise((r) => setTimeout(r, 5000));
  const s = await page.evaluate(() => ({ st: window.__omGame.getState(), perf: window.__omGame.getStats() }));
  samples.push({ t: t + 5, phase: s.st.phase, z: Math.round(s.st.z), hp: Math.round(s.st.hp), state: s.st.state, kills: s.perf.kills, fps: s.perf.fps, draws: s.perf.drawCalls, tris: s.perf.triangles });
  console.log(JSON.stringify(samples.at(-1)));
  await page.screenshot({ path: path.join(outDir, `shot-${String(t + 5).padStart(3, '0')}.png`) });
}
const self = await page.evaluate(() => window.__omGame.runSelfTests());
const st = await page.evaluate(() => window.__omGame.getState());
console.log('GPU:', st.gpu, 'software:', st.software, 'quality:', st.quality);
console.log('selftest:', JSON.stringify(self));
console.log('errors:', errors.length ? errors.slice(0, 20).join('\n') : 'none');
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify({ url, gpu: st.gpu, samples, self, errors }, null, 2));
await browser.close();
process.exit(self.ok && !errors.some((e) => /error/.test(e)) ? 0 : 1);
