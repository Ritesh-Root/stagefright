// The SDK's page module sends {kind: 'configure', options} over a MessagePort that the main
// process receives on 'smartspectra:attach'. This listener is registered before the SDK's own
// (bindSmartSpectraIpc), so it edits the shared message object first: the API key is added here
// and never enters page JS, and the metric list is limited to what the app's privacy notes promise.
// Relies on @smartspectra/node-sdk 3.5.0 internals; re-check on upgrade.
export const ATTACH_CHANNEL = 'smartspectra:attach';

// Pulse rate, HRV, blinking, expressions. Breathing (0-2) is never requested: Presage's insight docs say
// automatic vitals snapshots need breathing plus cardio. The consent text still says snapshots may be sent,
// because that has not been checked against a live key.
export const ALLOWED_METRICS = [12, 14, 15, 17];
export const FACE_METRICS = [12, 14];

export function installKeyInjector(ipcMain, webContents, getKey) {
  const onAttach = (event) => {
    if (event.sender !== webContents) return;
    const port = event.ports?.[0];
    if (!port) return;
    port.on('message', (msg) => {
      const data = msg?.data;
      // The app never asks for insights; renaming the kind makes the SDK drop it as unknown.
      if (data?.kind === 'requestInsight') { data.kind = 'blocked:requestInsight'; delete data.text; return; }
      if (data?.kind !== 'configure') return;
      // Missing or odd options would fall through to SDK defaults, which may include breathing.
      if (!data.options || typeof data.options !== 'object') data.options = {};
      const opts = data.options;
      opts.apiKey = getKey();
      const kept = Array.isArray(opts.requestedMetrics)
        ? opts.requestedMetrics.filter((m) => ALLOWED_METRICS.includes(m))
        : [];
      opts.requestedMetrics = kept.length ? kept : [...FACE_METRICS];
    });
  };
  ipcMain.on(ATTACH_CHANNEL, onAttach);
  return () => ipcMain.removeListener(ATTACH_CHANNEL, onAttach);
}
