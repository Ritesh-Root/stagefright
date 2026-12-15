import path from 'node:path';
import { fileURLToPath } from 'node:url';

// True for file:// URLs inside the app folder. Everything else the page might load is refused.
export function isAppUrl(url, appRoot) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'file:') return false;
    const p = fileURLToPath(u);
    return p === appRoot || p.startsWith(appRoot + path.sep);
  } catch {
    return false;
  }
}

// The page needs nothing from the network: the SDK's own traffic runs in the main process.
export function isAllowedRequest(url, appRoot) {
  if (isAppUrl(url, appRoot)) return true;
  return /^(devtools|blob|data):/.test(url);
}

export function hardenSession(ses, appRoot) {
  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    const types = details.mediaTypes ?? [];
    const videoOnly = types.length > 0 && types.every((t) => t === 'video'); // [].every() is true
    callback(permission === 'media' && videoOnly && isAppUrl(details.requestingUrl ?? wc.getURL(), appRoot));
  });
  ses.setPermissionCheckHandler((wc, permission) =>
    permission === 'media' && !!wc && isAppUrl(wc.getURL(), appRoot));
  ses.webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: !isAllowedRequest(details.url, appRoot) });
  });
}

export function lockDownContents(contents) {
  contents.on('will-navigate', (e) => e.preventDefault());
  contents.on('will-attach-webview', (e) => e.preventDefault());
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
}
