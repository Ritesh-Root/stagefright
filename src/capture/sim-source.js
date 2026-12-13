// Stand-in for the SDK when no API key is set (or --simulate): believable samples with the SDK's
// warm-up times, so the whole flow can be tried and demoed. Never presented as a real reading.
import { createEmitter } from './emitter.js';

const REST_BPM = 66;
const SPEAK_BPM = 78;
const HOT_FACTOR = 1.16;
const TAU_MS = 4000;
const PULSE_WARMUP_MS = 12000;
const HRV_WARMUP_MS = 60000;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const round1 = (x) => Math.round(x * 10) / 10;

export function createSimSource({ seed = 1, camera = false } = {}) {
  const ev = createEmitter();
  const rand = rng(seed);
  const noise = (amp) => (rand() * 2 - 1) * amp;
  let t0 = 0, lastT = 0, lastHrvT = -Infinity, bpm = REST_BPM;
  let target = REST_BPM, state = 'rest', timer = null, stream = null;

  function begin(t) {
    t0 = lastT = t;
    lastHrvT = -Infinity;
    bpm = target = REST_BPM;
    state = 'rest';
  }

  function markPhase(phase, cue = null, t = Date.now()) {
    tick(t);
    const hot = phase === 'cue' && cue % 4 === 2;
    state = phase === 'rest' ? 'rest' : hot ? 'hot' : 'speak';
    target = state === 'rest' ? REST_BPM : hot ? SPEAK_BPM * HOT_FACTOR : SPEAK_BPM;
  }

  function tick(t) {
    const dt = t - lastT;
    if (dt <= 0) return;
    lastT = t;
    bpm += (target - bpm) * (1 - Math.exp(-dt / TAU_MS));
    const hot = state === 'hot';
    const part = { pulse: [], hrv: [], blinks: [], expr: [] };
    const stable = t - t0 >= PULSE_WARMUP_MS;
    part.pulse.push({ t, bpm: round1(bpm + noise(1.2)), stable, conf: stable ? 60 : 15 });
    if (t - lastHrvT >= 1000) {
      lastHrvT = t;
      const base = state === 'rest' ? 45 : hot ? 24 : 34;
      part.hrv.push({ t, rmssd: round1(base + noise(3)), stable: t - t0 >= HRV_WARMUP_MS });
    }
    const perMin = state === 'rest' ? 16 : hot ? 34 : 20;
    if (rand() < (perMin * dt) / 60000) part.blinks.push({ t, detected: true }, { t: t + 150, detected: false });
    const fear = clamp01((hot ? 0.22 : 0.04) + noise(0.03));
    const surprise = clamp01((hot ? 0.12 : 0.05) + noise(0.03));
    const happy = clamp01((hot ? 0.05 : 0.15) + noise(0.04));
    part.expr.push({ t, fear, surprise, happy, neutral: clamp01(1 - fear - surprise - happy) });
    ev.emit('samples', part);
  }

  return {
    on: ev.on,
    begin,
    tick,
    markPhase,
    async start() {
      begin(Date.now());
      if (camera) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: false });
        } catch {
          stream = null;
        }
        ev.emit('stream', stream);
      }
      ev.emit('quality', 0);
      timer = setInterval(() => tick(Date.now()), 500);
    },
    async stop() {
      clearInterval(timer);
      timer = null;
      for (const tr of stream?.getTracks() ?? []) tr.stop();
      stream = null;
    },
    destroy() {
      this.stop();
      ev.clear();
    },
    insightDropped: 0,
  };
}
