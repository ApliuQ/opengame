// Copies the built web game into ./app and packages a Windows x64 build into ./out.
import fs from 'node:fs';
import path from 'node:path';
import { packager } from '@electron/packager';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const src = path.join(here, '..', 'dist', '3d', 'staff-legend');
const app = path.join(here, 'app');
if (!fs.existsSync(path.join(src, 'index.html'))) throw new Error('Run `npm run build:3d` in the repository root first.');
fs.rmSync(app, { recursive: true, force: true });
fs.cpSync(src, app, { recursive: true });
const out = await packager({
  dir: here, out: process.env.PACK_OUT || path.join(here, 'out'), overwrite: true, platform: 'win32', arch: 'x64', name: 'StaffLegend',
  executableName: 'StaffLegend', appCopyright: 'Staff Legend', asar: true,
  ignore: [/^\/out[^/]*($|\/)/, /^\/pack\.mjs$/, /^\/node_modules\/\.cache/],
  win32metadata: { CompanyName: 'ApliuQ', FileDescription: 'Staff Legend', ProductName: 'Staff Legend' }
});
console.log('packaged:', out.join(', '));
