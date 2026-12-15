import { app, BrowserWindow, ipcMain, session, systemPreferences } from 'electron';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installKeyInjector } from './key-injector.js';
import { hardenSession, lockDownContents } from './security.js';

const require = createRequire(import.meta.url);
const { bindSmartSpectraIpc } = require('@smartspectra/node-sdk/main');

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// Read once, then drop it from the environment so child processes don't inherit it.
const apiKey = (process.env.SMARTSPECTRA_API_KEY ?? '').trim();
delete process.env.SMARTSPECTRA_API_KEY;
const mode = apiKey && !process.argv.includes('--simulate') ? 'live' : 'sim';

app.enableSandbox();
app.on('web-contents-created', (_e, contents) => lockDownContents(contents));

async function createWindow() {
  // Only the built page folder: a file:// page can fetch any allowed file:// URL.
  hardenSession(session.defaultSession, path.join(appRoot, 'dist'));
  if (process.platform === 'darwin' && mode === 'live') {
    await systemPreferences.askForMediaAccess('camera');
  }

  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: 'StageFright',
    icon: path.join(import.meta.dirname, 'icon.png'),
    backgroundColor: '#0d0b0a',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: require.resolve('@smartspectra/node-sdk/preload'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
    },
  });

  // Order matters: the key injector must be registered before the SDK's listener.
  // webRequest doesn't see WebRTC ICE traffic; the app never uses WebRTC, so keep it off the network.
  win.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  const dispose = installKeyInjector(ipcMain, win.webContents, () => apiKey);
  bindSmartSpectraIpc(win, {
    logger: (level, msg) => console[level === 'info' ? 'log' : level](`[smartspectra] ${msg}`),
  });
  win.once('closed', dispose);
  win.once('ready-to-show', () => win.show());
  await win.loadFile(path.join(appRoot, 'dist/index.html'), { query: { mode } });
}

app.whenReady().then(() => {
  app.dock?.setIcon(path.join(import.meta.dirname, 'icon.png'));
  createWindow();
});
app.on('window-all-closed', () => app.quit());
