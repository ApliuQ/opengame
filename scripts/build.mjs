// 构建脚本：每款游戏输出 Web / 微信小游戏 / 抖音小游戏 / 单文件试玩广告 四种产物到 dist/。
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIST = path.join(ROOT, 'dist');
const only = process.argv.slice(2);
const games = fs.readdirSync(path.join(ROOT, 'games')).filter((g) => fs.existsSync(path.join(ROOT, 'games', g, 'main.js')) && (!only.length || only.includes(g)));

const copyDir = (src, dst) => {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const f of fs.readdirSync(src)) {
    const s = path.join(src, f);
    const d = path.join(dst, f);
    if (fs.statSync(s).isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
};
const write = (p, c) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, c); };
const dirSize = (d) => fs.readdirSync(d).reduce((n, f) => { const p = path.join(d, f); return n + (fs.statSync(p).isDirectory() ? dirSize(p) : fs.statSync(p).size); }, 0);
const mime = (f) => (f.endsWith('.png') ? 'image/png' : f.endsWith('.jpg') ? 'image/jpeg' : 'application/octet-stream');

const webHtml = (meta) => `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="theme-color" content="${meta.themeColor || '#1b1030'}">
<link rel="icon" href="data:,">
<title>${meta.title}</title>
<meta name="description" content="${meta.description}">
<style>
html,body{margin:0;height:100%;overflow:hidden;background:${meta.themeColor || '#1b1030'};-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
#game{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden}
#game-canvas{display:block;touch-action:none}
</style>
</head>
<body>
<div id="game"><canvas id="game-canvas" aria-label="${meta.title}"></canvas></div>
SCRIPT_TAG
</body>
</html>
`;

for (const id of games) {
  const gdir = path.join(ROOT, 'games', id);
  const meta = JSON.parse(fs.readFileSync(path.join(gdir, 'meta.json'), 'utf8'));
  const bundle = async (playable) => (await build({ entryPoints: [path.join(gdir, 'main.js')], bundle: true, write: false, format: 'iife', target: ['es2017'], minify: true, legalComments: 'none', charset: 'utf8', define: { __OG_PLAYABLE_BUILD__: String(playable) } })).outputFiles[0].text;
  const js = await bundle(false);
  const pjs = await bundle(true);
  const assetsDir = path.join(gdir, 'assets');

  // Web（同时作为 OpenGame 工作区、TikTok/H5 渠道与 GitHub Pages 的产物）
  const web = path.join(DIST, 'web', id);
  fs.rmSync(web, { recursive: true, force: true });
  copyDir(assetsDir, path.join(web, 'assets'));
  write(path.join(web, 'game.js'), js);
  write(path.join(web, 'index.html'), webHtml(meta).replace('SCRIPT_TAG', '<script src="game.js"></script>'));
  fs.copyFileSync(path.join(gdir, 'tuning.json'), path.join(web, 'tuning.json'));
  if (fs.existsSync(path.join(gdir, 'cover.png'))) fs.copyFileSync(path.join(gdir, 'cover.png'), path.join(web, 'cover.png'));

  // 微信小游戏 / 抖音小游戏：同一份 Canvas 代码，入口 game.js
  for (const [plat, appid] of [['wechat', 'touristappid'], ['douyin', 'testappid']]) {
    const out = path.join(DIST, plat, id);
    fs.rmSync(out, { recursive: true, force: true });
    copyDir(assetsDir, path.join(out, 'assets'));
    write(path.join(out, 'game.js'), js);
    write(path.join(out, 'game.json'), JSON.stringify({ deviceOrientation: 'portrait', showStatusBar: false, networkTimeout: { request: 10000 } }, null, 2) + '\n');
    const cfg = plat === 'wechat'
      ? { description: meta.title, packOptions: { ignore: [] }, setting: { urlCheck: true, es6: true, enhance: true, postcss: false, minified: true }, compileType: 'game', libVersion: '3.6.0', appid, projectname: id, condition: {} }
      : { appid, projectname: id, setting: { es6: true, minified: true, urlCheck: true }, compileType: 'game' };
    write(path.join(out, 'project.config.json'), JSON.stringify(cfg, null, 2) + '\n');
  }

  // 单文件试玩广告（Playable Ad）：资源内联为 data URI，适合 TikTok for Business / Pangle / AppLovin 等试玩素材上传
  const map = {};
  if (fs.existsSync(assetsDir)) for (const f of fs.readdirSync(assetsDir)) map['assets/' + f] = `data:${mime(f)};base64,` + fs.readFileSync(path.join(assetsDir, f)).toString('base64');
  const playable = webHtml(meta).replace('<canvas id="game-canvas"', '<canvas data-cta="openStore" id="game-canvas"').replace('SCRIPT_TAG', `<script>window.__OG_PLAYABLE__=true;window.__OG_ASSET_MAP__=${JSON.stringify(map)};</script>\n<script>${pjs.split('</script').join('<\\/script')}</script>`);
  write(path.join(DIST, 'playable', id + '.html'), playable);

  const kb = (n) => (n / 1024).toFixed(0) + ' KB';
  console.log(`${id}: web ${kb(dirSize(web))} | wechat ${kb(dirSize(path.join(DIST, 'wechat', id)))} | playable ${kb(fs.statSync(path.join(DIST, 'playable', id + '.html')).size)}`);
}

// 游戏大厅（GitHub Pages / 本地 serve 的首页）
const all = fs.readdirSync(path.join(ROOT, 'games')).filter((g) => fs.existsSync(path.join(DIST, 'web', g, 'index.html')));
const cards = all.map((id) => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'games', id, 'meta.json'), 'utf8'));
  return `<div class="card" style="--c:${m.themeColor || '#333'}">
  <a href="web/${id}/"><img src="web/${id}/cover.png" alt="${m.title}" loading="lazy"></a>
  <div class="info"><h2>${m.title}<small>${m.subtitle || ''}</small></h2><p>${m.description}</p>
  <p class="ctl"><b>玩法</b>${m.controls}</p>
  <div class="links"><a class="play" href="web/${id}/">开始游戏</a><a href="playable/${id}.html">试玩广告版</a></div></div></div>`;
}).join('\n');
const g3dRoot = path.join(ROOT, 'games3d');
const all3d = fs.existsSync(g3dRoot) ? fs.readdirSync(g3dRoot).filter((g) => fs.existsSync(path.join(g3dRoot, g, 'meta.json'))) : [];
const cards3d = all3d.map((id) => {
  const m = JSON.parse(fs.readFileSync(path.join(g3dRoot, id, 'meta.json'), 'utf8'));
  return `<div class="card wide" style="--c:${m.themeColor || '#333'}">
  <a href="3d/${id}/"><img src="3d/${id}/cover.png" alt="${m.title}" loading="lazy"></a>
  <div class="info"><h2>${m.title}<small>${m.subtitle || ''} · ${m.en || ''}</small></h2><p>${m.description || ''}</p>
  <p class="ctl"><b>操作</b>${m.controlsText || ''}</p>
  <div class="links"><a class="play" href="3d/${id}/">开始游戏（电脑）</a></div></div></div>`;
}).join('\n');
write(path.join(DIST, 'index.html'), `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<link rel="icon" href="data:,">
<title>OpenGame 小游戏合集</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;background:#0f1020;color:#eee}
header{padding:32px 20px 8px;text-align:center}h1{margin:0;font-size:30px}header p{opacity:.7;margin:8px 0 0}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:18px;padding:20px;max-width:1280px;margin:0 auto}
.card{display:flex;flex-direction:column;background:#1b1c33;border-radius:20px;overflow:hidden;color:inherit;text-decoration:none;transition:transform .15s}
.card:hover{transform:translateY(-4px)}.card img{width:100%;aspect-ratio:9/12;object-fit:cover;object-position:top;background:var(--c)}
.info{padding:14px 16px 18px}h2{margin:0 0 6px;font-size:22px}h2 small{font-size:13px;opacity:.6;margin-left:8px;font-weight:normal}
p{margin:6px 0;font-size:14px;line-height:1.55;opacity:.85}.ctl b{color:#ffcc4d;margin-right:6px}
.links{display:flex;gap:10px;align-items:center;margin-top:10px}.play{background:#ff4d6d;color:#fff;padding:8px 18px;border-radius:999px;font-weight:bold}
.links a:not(.play){color:#9ad0ff;font-size:13px}.play{text-decoration:none}.sec{max-width:1280px;margin:18px auto 0;padding:0 20px;font-size:18px;opacity:.85}.g3d{grid-template-columns:repeat(auto-fill,minmax(520px,1fr))}.wide img{aspect-ratio:16/9}footer{text-align:center;opacity:.5;font-size:12px;padding:20px}
</style></head><body>
<header><h1>OpenGame 小游戏合集</h1><p>竖屏单手 · 一套代码同时输出 Web / 微信小游戏 / 抖音小游戏 / 试玩广告</p></header>
${cards3d ? `<h3 class="sec">3D 大作 · 电脑 / Steam（需要独立显卡，键鼠或手柄）</h3><main class="g3d">
${cards3d}
</main><h3 class="sec">竖屏小游戏</h3>` : ''}
<main>
${cards}
</main>
<footer>手机竖屏体验最佳；电脑可用鼠标与键盘游玩。</footer>
</body></html>
`);
console.log('portal: dist/index.html (' + all.length + ' games)');
