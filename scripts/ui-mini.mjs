// Mobile-viewport touch regression for the 2D mini games (Fox Survivor, Parking Jam, Panda Tiles, Meow Merge, Penguin Jump):
// multi-touch joystick ownership, focus-loss input reset, rotation/short-viewport layout, pause-safe timers,
// share fallback, pause music, boss pointer and layer hit-testing.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const base = process.argv[2] || 'http://localhost:8080/web/';
const out = process.argv[3] || 'dist/ui-mini';
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || 'C:/devin/chrome/chrome-win64/chrome.exe', headless: process.env.HEADFUL ? false : 'new',
  protocolTimeout: 120000,
  args: [...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'mini-ui-'))],
});
await browser.defaultBrowserContext().overridePermissions(new URL(base).origin, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']);
const page = await browser.newPage();
await page.evaluateOnNewDocument(() => { try { delete Navigator.prototype.share; } catch (e) { /* ignore */ } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const cdp = await page.target().createCDPSession();
let pass = 0, fail = 0;
const check = (n, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${info}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const st = () => page.evaluate(() => window.__omGame.getState());
const ui = () => page.evaluate(() => window.__omGame.ui());
const act = (a) => page.evaluate((x) => window.__omGame.sendAction(x), a);
const until = async (pred, ms = 4000) => { const t0 = Date.now(); let v; do { v = await st(); if (pred(v)) return v; await sleep(50); } while (Date.now() - t0 < ms); return v; };
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const view = (w, h) => page.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
// Logical (720-wide design space) -> CSS pixels.
const css = async (x, y) => page.evaluate((a, b) => { const r = document.querySelector('canvas').getBoundingClientRect(); const k = r.width / 720; return { x: r.left + a * k, y: r.top + b * k }; }, x, y);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: p.x, y: p.y, id: p.id, radiusX: 4, radiusY: 4, force: 1 })) });
// Touch-type PointerEvents dispatched on the canvas, so each finger keeps its own pointerId.
const ptr = async (type, x, y, id) => { const p = await css(x, y); await page.evaluate((t, a, b, i) => document.querySelector('canvas').dispatchEvent(new PointerEvent(t, { pointerId: i, pointerType: 'touch', isPrimary: i === 1, clientX: a, clientY: b, bubbles: true, cancelable: true })), type, p.x, p.y, id); };
const tapAt = async (x, y) => { await ptr('pointerdown', x, y, 9); await sleep(60); await ptr('pointerup', x, y, 9); await sleep(150); };
const tapBtn = async (label) => { const b = (await ui()).buttons.find((x) => String(x.label).includes(label)); if (!b) return false; await tapAt(b.x + b.w / 2, b.y + b.h / 2); return true; };
const fits = (u) => u.buttons.every((b) => b.y >= 0 && b.y + b.h <= u.H + 1);
const setHidden = (h) => page.evaluate((v) => { Object.defineProperty(document, 'hidden', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, h);
const open = async (id) => { await page.goto(base + id + '/?test', { waitUntil: 'load' }); await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.__omGame && window.__omGame.getState().scene === 'title', { timeout: 20000 }); await sleep(400); };

// ---------- Fox Survivor ----------
await view(390, 844);
await open('fox-survivor');
check('fox: CJK fallback font loaded', await page.evaluate(() => document.fonts.check('bold 30px OGSans', '狐火')));
await view(844, 390); await sleep(500);
let u = await ui(); check('fox: landscape title buttons fit', fits(u), JSON.stringify(u.buttons.map((b) => [b.label, b.y + b.h])) + ' H=' + u.H);
await shot('fox-1-title-landscape');
await view(390, 844); await sleep(400);
await tapBtn('开始冒险'); let s = await until((v) => v.state === 'play');
check('fox: tap starts a run', s.state === 'play');
await ptr('pointerdown', 360, 1100, 1); await sleep(80);
await ptr('pointermove', 360, 960, 1); await sleep(300);
await ptr('pointerdown', 600, 400, 2); await sleep(80);
await ptr('pointermove', 680, 420, 2); await sleep(80);
await ptr('pointerup', 680, 420, 2); await sleep(100);
const y0 = (await st()).y; await sleep(600); const y1 = (await st()).y;
check('fox: first finger keeps steering after a second finger lifts', y1 < y0 - 60, `y ${y0.toFixed(0)} -> ${y1.toFixed(0)}`);
await ptr('pointerup', 360, 960, 1); await sleep(200);
{
  const pb = (await ui()).buttons.find((b) => b.label === 'Ⅱ' || /暂停/.test(String(b.label)));
  await ptr('pointerdown', 260, 1100, 3); await sleep(80);
  await ptr('pointermove', 400, 1100, 3); await sleep(200);
  await ptr('pointerdown', pb.x + pb.w / 2, pb.y + pb.h / 2, 4); await sleep(120);
  await ptr('pointerup', 400, 1100, 3); await sleep(80);
  await ptr('pointerup', pb.x + pb.w / 2, pb.y + pb.h / 2, 4); await sleep(150);
  const a = await st(); await sleep(700); const b = await st();
  check('fox: releasing the stick finger while another finger holds pause leaves no ghost stick', Math.abs(b.x - a.x) < 3, `x ${a.x.toFixed(0)} -> ${b.x.toFixed(0)}`);
  check('fox: the pause finger still pauses after the stick finger lifts first', a.state === 'pause', a.state);
  await act({ type: 'resume' }); await sleep(200);
}
await page.keyboard.down('d'); await sleep(300);
await setHidden(true); await sleep(150); s = await st();
check('fox: hiding the tab pauses', s.state === 'pause');
check('fox: music stops while paused', (await ui()).music === false);
await setHidden(false); await page.keyboard.up('d').catch(() => {});
await act({ type: 'resume' }); await sleep(100);
const x0 = (await st()).x; await sleep(600); const x1 = (await st()).x;
check('fox: no stuck key after returning from background', Math.abs(x1 - x0) < 5, `x ${x0.toFixed(0)} -> ${x1.toFixed(0)}`);
check('fox: music resumes after pause', (await ui()).music === true);
await act({ type: 'spawnBoss' }); await sleep(600);
await act({ type: 'move', dx: 1, dy: 0 }); await sleep(2500); await act({ type: 'move', dx: 0, dy: 0 });
s = await st(); check('fox: boss is active', s.boss === true);
await shot('fox-2-boss-pointer');
await act({ type: 'kill' }); s = await until((v) => v.state === 'revive');
await tapBtn('放弃'); s = await until((v) => v.state === 'over');
check('fox: run over screen', s.state === 'over');
await tapBtn('分享战绩'); await sleep(400);
u = await ui(); check('fox: share without navigator.share gives feedback', u.toasts.some((t) => /复制|不支持/.test(t)), JSON.stringify(u.toasts));
await shot('fox-3-share-fallback');

// ---------- Parking Jam ----------
await view(390, 844);
await open('parking-jam');
await view(844, 390); await sleep(400);
u = await ui(); check('parking: landscape title buttons fit', fits(u), 'H=' + u.H);
await view(390, 844); await sleep(300);
await tapBtn('开始挪车'); s = await until((v) => v.scene === 'play');
check('parking: first run shows the tutorial', s.state === 'tutorial');
await shot('parking-1-tutorial');
await tapBtn('知道了'); s = await until((v) => v.state === 'play');
check('parking: tutorial dismisses to play', s.state === 'play');
const h0 = s.hearts; await act({ type: 'tapBlocked' }); await sleep(200); s = await st();
check('parking: first bump on level 1 is forgiven with a tip', h0 > 0 && s.hearts === h0 && (await ui()).toasts.some((t) => t.includes('不扣')), `hearts ${h0} -> ${s.hearts}`);
const clear = async () => { for (let i = 0; i < 60; i++) { const v = await st(); if (v.left <= 0 || v.state !== 'play') break; await act({ type: 'tapFree' }); await sleep(30); } };
await clear(); await act({ type: 'pause' }); await sleep(1200); await act({ type: 'resume' });
s = await until((v) => v.state === 'win', 2500);
check('parking: pausing right after the last car still wins on resume', s.state === 'win', s.state);
await act({ type: 'start', level: 2 }); await until((v) => v.state === 'play');
await clear(); await act({ type: 'pause' }); await tapBtn('重新开始'); await sleep(1200); s = await st();
check('parking: restart cancels the pending win', s.state === 'play' && s.left === (await st()).left && s.left > 0 && s.moves === 0, `state=${s.state} left=${s.left}`);
for (let i = 0; i < 12; i++) { const v = await st(); if (v.hearts <= 0) break; await act({ type: 'tapBlocked' }); await sleep(450); }
await act({ type: 'pause' }); await sleep(800); s = await st();
const extra = await act({ type: 'tapFree' });
check('parking: no moves allowed at 0 hearts', s.hearts <= 0 && !extra.ok, 'hearts=' + s.hearts);
const leftZero = s.left;
await act({ type: 'resume' }); await tapBtn('吊车'); const craned = await act({ type: 'tapFree' });
check('parking: crane is disabled at 0 hearts', !craned.ok && (await st()).left === leftZero, `left ${leftZero} -> ${(await st()).left}`);
s = await until((v) => v.state === 'revive', 2000);
check('parking: 0 hearts leads to revive after resume', s.state === 'revive', s.state);
await act({ type: 'start', level: 3 }); await until((v) => v.state === 'play');
await view(390, 590); await sleep(400);
u = await ui(); check('parking: 390x590 keeps hint/crane buttons on screen', fits(u), JSON.stringify(u.buttons.map((b) => b.y + b.h)) + ' H=' + u.H);
await shot('parking-2-short-viewport');

// ---------- Panda Tiles ----------
await view(390, 844);
await open('panda-tiles');
await tapBtn('开始'); s = await until((v) => v.state === 'play');
u = await ui(); const undo = u.buttons.find((b) => String(b.label).startsWith('撤回'));
check('panda: undo disabled with no history', undo && undo.enabled === false);
await act({ type: 'start', level: 2 }); await until((v) => v.state === 'play'); await sleep(300);
const rt = await act({ type: 'raisedTile' });
if (rt.ok) { await tapAt(rt.x, rt.y); const g = await act({ type: 'tileGone', id: rt.id }); check('panda: tapping the raised top edge of an upper tile picks it', g.gone, `layer=${rt.layer}`); }
else check('panda: raised tile available on level 2', false);
await view(844, 390); await sleep(500);
u = await ui(); check('panda: rotating mid-level keeps tray tools on screen', fits(u) && u.buttons.length >= 4, JSON.stringify(u.buttons.map((b) => [b.label, b.y + b.h])) + ' H=' + u.H);
await shot('panda-1-rotated');
await view(390, 844); await sleep(300);
await act({ type: 'start', level: 1 }); await until((v) => v.state === 'play'); await sleep(200);
await act({ type: 'solve', steps: 3 }); const c0 = await act({ type: 'counts' });
await act({ type: 'tool', name: 'undo' }); const c1 = await act({ type: 'counts' });
check('panda: undo restores a triple match', c0.tray === 0 && c1.remaining === c0.remaining + 1 && c1.tray === 2 && c1.tools.undo === c0.tools.undo - 1, JSON.stringify([c0, c1]));
await act({ type: 'tool', name: 'undo' }); await sleep(300);
await page.evaluate(() => window.dispatchEvent(new Event('blur'))); await sleep(3200);
s = await st(); check('panda: losing focus during a rewarded ad stays paused after the reward', s.state === 'pause', s.state);
await act({ type: 'resume' });
await act({ type: 'pause' }); check('panda: music stops while paused', (await ui()).music === false); await act({ type: 'resume' });
const today = await page.evaluate(() => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5));
const dataOf = () => page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes('panda') && k.includes('data')) return JSON.parse(localStorage[k]); return {}; });
const levelBefore = (await dataOf()).level || 1;
for (let k = 0; k < 2; k++) { await act({ type: 'start', daily: true }); await until((v) => v.state === 'play'); await act({ type: 'solve' }); await until((v) => v.state !== 'play', 3000); }
const wins = await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes('panda') && k.includes('data')) return JSON.parse(localStorage[k]); return null; });
check('panda: daily challenge counted once per day', wins && wins.dailyWins === 1 && wins.dailyDay === today, JSON.stringify(wins));
check('panda: replaying the daily challenge leaves campaign progress unchanged', (wins.level || 1) === levelBefore, `level ${levelBefore} -> ${wins.level || 1}`);

// ---------- Meow Merge ----------
await view(390, 844);
await open('meow-merge');
u = await ui(); check('meow: difficulty selector on title', u.buttons.some((b) => String(b.label).startsWith('难度')) && fits(u));
await act({ type: 'start', seed: 42 }); s = await until((v) => v.state === 'play');
check('meow: seeded run', s.seed === 42, 'seed=' + s.seed);
const n0 = (await st()).drops;
for (let i = 0; i < 3; i++) { await tapAt(360, 700); await sleep(40); }
await sleep(1600); s = await st();
check('meow: rapid taps during cooldown are queued, not dropped', s.drops - n0 >= 3, `drops ${n0} -> ${s.drops}`);
await page.keyboard.press('p'); s = await until((v) => v.state === 'pause', 1000);
check('meow: P pauses', s.state === 'pause');
u = await ui(); check('meow: pause menu has sound and vibration toggles', u.buttons.some((b) => String(b.label).startsWith('声音')) && u.buttons.some((b) => String(b.label).startsWith('震动')));
await page.keyboard.press('p'); s = await until((v) => v.state === 'play', 1000);
check('meow: P resumes', s.state === 'play');
await act({ type: 'gameover' }); await until((v) => v.state === 'over');
await tapBtn('炫耀'); await sleep(400);
u = await ui(); check('meow: result share gives feedback', u.toasts.some((t) => /复制|不支持/.test(t)), JSON.stringify(u.toasts));

// ---------- Penguin Jump ----------
await view(390, 896);
await open('penguin-jump');
await view(1280, 720); await sleep(500);
u = await ui(); check('penguin: title buttons stay on screen after resize', u.buttons.length >= 2 && fits(u), JSON.stringify(u.buttons.map((b) => [b.label, b.y, b.h])) + ' H=' + u.H);
await act({ type: 'start' }); await until((v) => v.state === 'play');
await page.keyboard.down('ArrowRight'); await sleep(300);
await page.evaluate(() => window.dispatchEvent(new Event('blur')));
s = await until((v) => v.state === 'pause', 1000); check('penguin: window blur pauses', s.state === 'pause');
// Residual air momentum decays within ~0.3 s; a stuck key would keep moving at full speed (560 px/s).
await act({ type: 'resume' }); await sleep(500); const xa = (await st()).x; await sleep(800); const xb = (await st()).x;
check('penguin: held key cleared on blur', Math.abs(xb - xa) < 20, `x ${xa.toFixed(0)} -> ${xb.toFixed(0)}`);
await page.keyboard.up('ArrowRight');
await act({ type: 'pause' });
u = await ui(); check('penguin: pause menu has sound toggle', u.buttons.some((b) => String(b.label).startsWith('声音')));
await act({ type: 'resume' }); await act({ type: 'fall' }); await until((v) => v.state === 'revive');
await tapBtn('放弃'); await until((v) => v.state === 'over');
await tapBtn('炫耀'); await sleep(400);
u = await ui(); check('penguin: share gives feedback', u.toasts.some((t) => /复制|不支持/.test(t)), JSON.stringify(u.toasts));

// Keyboard focus on canvas buttons: Tab cycles through the results buttons, Enter activates the focused one.
const seen = new Set();
for (let i = 0; i < 4; i++) { await page.keyboard.press('Tab'); await sleep(80); seen.add((await ui()).focus); }
check('penguin: Tab cycles focus through result buttons', seen.size >= 3 && !seen.has(null), JSON.stringify([...seen]));
for (let i = 0; i < 4 && !String((await ui()).focus).includes('首页'); i++) { await page.keyboard.press('Tab'); await sleep(80); }
await page.keyboard.press('Enter'); s = await until((v) => v.state === 'title', 1500);
check('penguin: Enter activates the focused button', s.state === 'title', s.state);
// Opening hint stays readable for keyboard players for the first seconds of play.
await view(390, 844); await act({ type: 'start' }); await until((v) => v.state === 'play'); await sleep(2500); await shot('penguin-1-opening-hint');
// Pause card keeps every button inside it after rotating to landscape.
await act({ type: 'pause' }); await view(844, 390); await sleep(500); u = await ui();
const top = Math.min(...u.buttons.map((b) => b.y)), bot = Math.max(...u.buttons.map((b) => b.y + b.h));
check('penguin: rotated pause menu fits inside its card', fits(u) && bot - top <= 470 && u.buttons.length === 4, `span ${top}-${bot} H=${u.H}`);
await shot('penguin-2-pause-landscape');
await view(390, 844);
// Production pages (no ?test) expose only read-only automation.
await page.goto(base + 'penguin-jump/', { waitUntil: 'load' }); await page.waitForFunction(() => window.__omGame && window.__omGame.getState().scene === 'title', { timeout: 20000 });
const prod = await page.evaluate(() => ({ start: window.__omGame.sendAction({ type: 'start' }), tune: window.__omGame.tuning.set('gravity', 1), scene: window.__omGame.getState().scene }));
check('penguin: production hook cannot change game state', !prod.start.ok && !prod.tune && prod.scene === 'title', JSON.stringify(prod));

check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`Mini UI tests: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
