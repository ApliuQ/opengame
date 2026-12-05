// Electron shell: serves the bundled game over a privileged app:// scheme (ES modules need a non-file origin).
const { app, BrowserWindow, protocol, net, ipcMain, Menu } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const ROOT = path.join(__dirname, 'app');
let TITLE = 'Staff Legend · 棍破山河';
try { TITLE = JSON.parse(require('node:fs').readFileSync(path.join(ROOT, 'desktop.json'), 'utf8')).title || TITLE; } catch { /* older app bundles have no desktop.json */ }
function createWindow() {
  const win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 960, minHeight: 540, backgroundColor: '#000000', show: true,
    fullscreen: !process.argv.includes('--windowed'), autoHideMenuBar: true, title: TITLE,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, backgroundThrottling: false }
  });
  // Re-assert size and focus after load: some virtual displays leave a windowed D3D11 surface black until it is resized.
  win.webContents.once('did-finish-load', () => { if (!win.isFullScreen()) { const [w, h] = win.getSize(); win.setSize(w + 1, h); win.setSize(w, h); } win.focus(); });
  win.on('page-title-updated', (e) => e.preventDefault());
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && (input.key === 'F11' || (input.alt && input.key === 'Enter'))) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  const q = process.argv.find((a) => a.startsWith('--query='));
  win.loadURL('app://game/index.html' + (q ? '?' + q.slice(8) : ''));
  return win;
}
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  protocol.handle('app', (req) => {
    const p = decodeURIComponent(new URL(req.url).pathname);
    const f = path.normalize(path.join(ROOT, p));
    if (!f.startsWith(ROOT)) return new Response('forbidden', { status: 403 });
    return net.fetch(pathToFileURL(f).toString());
  });
  ipcMain.on('quit', () => app.quit());
  ipcMain.handle('gpu-info', () => app.getGPUFeatureStatus());
  createWindow();
});
app.on('window-all-closed', () => app.quit());
