// Build the 3D WebGL games under games3d/<id>/ into dist/3d/<id>/ (index.html + game.js).
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const games = fs.readdirSync(path.join(ROOT, 'games3d')).filter((g) => fs.existsSync(path.join(ROOT, 'games3d', g, 'src', 'main.js')));
const out = [];
for (const id of games) {
  const dir = path.join(ROOT, 'games3d', id);
  const dest = path.join(ROOT, 'dist', '3d', id);
  fs.mkdirSync(dest, { recursive: true });
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  const r = await esbuild.build({
    entryPoints: [path.join(dir, 'src', 'main.js')], bundle: true, format: 'esm', target: 'es2020', minify: true,
    sourcemap: false, outfile: path.join(dest, 'game.js'), metafile: true, legalComments: 'none', logLevel: 'warning'
  });
  const css = fs.readFileSync(path.join(dir, 'style.css'), 'utf8');
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${meta.title} · ${meta.subtitle}</title><link rel="icon" href="data:,"><style>${css}</style></head>
<body><canvas id="game"></canvas><div id="ui"></div><script type="module" src="game.js"></script></body></html>`;
  fs.writeFileSync(path.join(dest, 'index.html'), html);
  const font = path.join(ROOT, 'games3d', 'font.woff2');
  if (css.includes('font.woff2') && fs.existsSync(font)) fs.copyFileSync(font, path.join(dest, 'font.woff2'));
  if (fs.existsSync(path.join(dir, 'cover.png'))) fs.copyFileSync(path.join(dir, 'cover.png'), path.join(dest, 'cover.png'));
  const bytes = Object.values(r.metafile.outputs).reduce((a, o) => a + o.bytes, 0);
  out.push({ id, title: meta.title, bytes });
  console.log(`3d ${id}: ${(bytes / 1024).toFixed(0)} KB`);
}
fs.writeFileSync(path.join(ROOT, 'dist', '3d', 'manifest.json'), JSON.stringify(out, null, 2));
