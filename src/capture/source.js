import { createSdkSource } from './sdk-source.js';
import { createSimSource } from './sim-source.js';

// One source per calibration or run. Switching to face-only means destroy() and a new source.
export function createSource({ mode, faceOnly = false, telemetry = false }) {
  if (mode === 'live') return createSdkSource({ faceOnly, telemetry });
  return createSimSource({ seed: Date.now() & 0xffffff, camera: true });
}
