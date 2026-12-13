// Live source: the SmartSpectra SDK runs in the main process; this side streams camera frames
// and decodes the metrics it sends back. The API key is added in the main process, never here.
import { SmartSpectraSDK } from '@smartspectra/node-sdk/renderer';
import { decodeMetrics } from '@smartspectra/node-sdk/messages';
import { createEmitter } from './emitter.js';
import { normalizeMetrics } from './normalize.js';
import { describeError } from './errors.js';

// Pulse rate, HRV, blinking, expressions. No breathing: see src/main/key-injector.js.
export const CARDIO_METRICS = [15, 17, 12, 14];
export const FACE_METRICS = [12, 14];

export function createSdkSource({ faceOnly = false, telemetry = false } = {}) {
  const ev = createEmitter();
  const fail = (err) => ev.emit('error', describeError(err, { faceOnly }));
  let insightDropped = 0;
  const sdk = new SmartSpectraSDK({
    requestedMetrics: faceOnly ? FACE_METRICS : CARDIO_METRICS,
    enableTelemetry: telemetry,
  });
  sdk.on('streamAvailable', (stream) => ev.emit('stream', stream));
  sdk.on('validationStatus', (code) => ev.emit('quality', code));
  sdk.on('metrics', (buf) => {
    let decoded;
    try {
      decoded = decodeMetrics(buf);
    } catch {
      return; // shortcut: a malformed frame is dropped silently; surface a count if it shows up live
    }
    ev.emit('samples', normalizeMetrics(decoded));
  });
  // Never requested, so any insight is unexpected: count it, drop its content.
  sdk.on('insight', () => ev.emit('insightDropped', ++insightDropped));
  sdk.on('error', (code, message) => fail({ code, message }));

  return {
    on: ev.on,
    async start() {
      try {
        await sdk.start();
      } catch (err) {
        fail(err);
      }
    },
    async stop() {
      try {
        await sdk.stop();
      } catch {
        // already stopped or torn down
      }
    },
    destroy() {
      sdk.destroy();
      ev.clear();
    },
    markPhase() {},
    get insightDropped() {
      return insightDropped;
    },
  };
}
