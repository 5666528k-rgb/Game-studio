// PROTOTYPE - NOT FOR PRODUCTION
// The Windows program: a window of its own round the same game that plays in the browser. The game's files lie in web/ (put there by tools/windows.mjs).
'use strict';
const { app, BrowserWindow, Menu, protocol, shell, session } = require('electron');
const fs = require('fs'), path = require('path');
const WEB = path.join(__dirname, 'web'), HOME = 'game://duel/index.html';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8' };

// An address of its own instead of file://: saves and the chosen language are kept by it, so it must never change.
protocol.registerSchemesAsPrivileged([{ scheme: 'game', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('force_high_performance_gpu'); // laptops with two graphics cards
app.commandLine.appendSwitch('ignore-gpu-blocklist');

const kept = () => path.join(app.getPath('userData'), 'window.json');
/** Full screen unless the player left it in a window. */
const wasFull = () => { try { return JSON.parse(fs.readFileSync(kept(), 'utf8')).full !== false; } catch (e) { return true; } };
const keepFull = full => { try { fs.writeFileSync(kept(), JSON.stringify({ full })); } catch (e) { /* the next start is in full screen */ } };

let win = null;
function open() {
  win = new BrowserWindow({ width: 1280, height: 720, minWidth: 800, minHeight: 500, show: false, fullscreen: wasFull(), backgroundColor: '#1a130c', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: !app.isPackaged } });
  win.once('ready-to-show', () => win.show());
  const web = win.webContents;
  // Links go to the player's own browser; the window itself never leaves the game.
  web.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  web.on('will-navigate', (e, url) => { if (!url.startsWith('game://duel/')) e.preventDefault(); });
  web.on('before-input-event', (e, key) => {
    if (key.type !== 'keyDown' || key.isAutoRepeat || !(key.key === 'F11' || (key.alt && key.key === 'Enter'))) return;
    e.preventDefault(); const full = !win.isFullScreen(); win.setFullScreen(full); keepFull(full);
  });
  web.on('render-process-gone', (e, d) => { if (d.reason !== 'clean-exit') win.loadURL(HOME); });
  win.on('closed', () => { win = null; });
  win.loadURL(HOME);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    session.defaultSession.setSpellCheckerEnabled(false); // or it asks Google for dictionaries
    session.defaultSession.setPermissionRequestHandler((wc, what, answer) => answer(what === 'fullscreen' || what === 'clipboard-sanitized-write'));
    protocol.handle('game', async req => {
      const file = path.normalize(path.join(WEB, decodeURIComponent(new URL(req.url).pathname)));
      if (!file.startsWith(WEB + path.sep)) return new Response('', { status: 403 });
      try { return new Response(await fs.promises.readFile(file), { headers: { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' } }); }
      catch (e) { return new Response('', { status: 404 }); }
    });
    open();
  });
}
