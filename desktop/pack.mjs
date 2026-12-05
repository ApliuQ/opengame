// Copies a built web game into ./app and packages a Windows x64 build into ./out.
// Usage: node pack.mjs [game-id]   (default staff-legend; GAME env var also works)
import fs from 'node:fs';
import path from 'node:path';
import { packager } from '@electron/packager';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const id = process.argv[2] || process.env.GAME || 'staff-legend';
const src = path.join(here, '..', 'dist', '3d', id);
const meta = JSON.parse(fs.readFileSync(path.join(here, '..', 'games3d', id, 'meta.json'), 'utf8'));
const name = id.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('');
const product = name.replace(/([a-z])([A-Z])/g, '$1 $2');
const app = path.join(here, 'app');
if (!fs.existsSync(path.join(src, 'index.html'))) throw new Error('Run `npm run build:3d` in the repository root first.');
fs.rmSync(app, { recursive: true, force: true });
fs.cpSync(src, app, { recursive: true });
fs.writeFileSync(path.join(app, 'desktop.json'), JSON.stringify({ id, title: `${product} · ${meta.title}` }));
const out = await packager({
  dir: here, out: process.env.PACK_OUT || path.join(here, 'out'), overwrite: true, platform: 'win32', arch: 'x64', name,
  executableName: name, appCopyright: product, asar: true,
  ignore: [/^\/out[^/]*($|\/)/, /^\/pack\.mjs$/, /^\/node_modules\/\.cache/],
  win32metadata: { CompanyName: 'ApliuQ', FileDescription: product, ProductName: product }
});
console.log('packaged:', out.join(', '));
