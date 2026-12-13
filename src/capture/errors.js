// Plain-language text for SDK validation codes and failures. Shown with textContent only.
export const QUALITY_TEXT = {
  0: 'Good',
  1: 'No face in view',
  2: 'More than one face in view',
  3: 'Move to the centre of the frame',
  5: 'Too dark: add light in front of you',
  6: 'Too bright: soften the light on your face',
  7: 'Move back a little so your shoulders show',
  10: 'Camera is adjusting',
  12: 'Hold a little stiller',
  17: 'Face the camera',
};

const SDK_TEXT = {
  2: 'Presage rejected the API key. Check SMARTSPECTRA_API_KEY and restart StageFright.',
  3: 'The SmartSpectra SDK could not start with these settings.',
  4: 'Your Presage credits are used up.',
  5: 'Cannot reach Presage. Check your internet connection and try again.',
  10: 'The camera timing slipped. Try again.',
};

const CAMERA_TEXT = {
  NotAllowedError: 'Camera access was refused. Allow camera access for StageFright in your system settings, then try again.',
  SecurityError: 'Camera access was refused. Allow camera access for StageFright in your system settings, then try again.',
  NotReadableError: 'The camera is in use by another app. Close that app and try again.',
  AbortError: 'The camera is in use by another app. Close that app and try again.',
  NotFoundError: 'No camera found. Connect a webcam and try again.',
  OverconstrainedError: 'This camera cannot provide 1280×720 video.',
};

export function describeError(err, { faceOnly = false } = {}) {
  if (err?.name && CAMERA_TEXT[err.name]) return { text: CAMERA_TEXT[err.name], faceOnlyHint: false };
  const code = Number.isInteger(err?.code) ? err.code : null;
  const message = String(err?.message ?? '').slice(0, 200);
  // Keys without pulse access fail to load "device keys"; blinks and expressions may still work.
  const faceOnlyHint = !faceOnly && (code === 2 || code === 3 || /device keys/i.test(message));
  const text = SDK_TEXT[code] ?? (message ? `The SDK stopped: ${message}` : 'The SDK stopped for an unknown reason.');
  return { text, faceOnlyHint };
}
