import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMetrics, createAccumulator } from '../src/capture/normalize.js';

const us = (ms) => ms * 1000;
const longLike = (ms) => ({ toNumber: () => us(ms) });

test('converts decoded metrics to ms samples', () => {
  const out = normalizeMetrics({
    cardio: {
      pulseRate: [{ value: 72, stable: true, confidence: 55, timestamp: longLike(2000) }, { value: 70, stable: false, confidence: 10, timestamp: us(1000) }],
      hrv: [{ rmssd: 41.5, stable: true, timestamp: us(3000) }],
    },
    face: {
      blinking: [{ detected: true, timestamp: us(1500) }],
      expression: [{ timestamp: us(1600), scores: [{ type: 4, confidence: 20 }, { type: 8, confidence: 10 }, { type: 6, confidence: 70 }] }],
    },
  });
  assert.deepEqual(out.pulse, [{ t: 1000, bpm: 70, stable: false, conf: 10 }, { t: 2000, bpm: 72, stable: true, conf: 55 }]);
  assert.deepEqual(out.hrv, [{ t: 3000, rmssd: 41.5, stable: true }]);
  assert.deepEqual(out.blinks, [{ t: 1500, detected: true }]);
  assert.deepEqual(out.expr, [{ t: 1600, fear: 0.2, surprise: 0.1, happy: 0, neutral: 0.7 }]);
});

test('keeps 0-1 expression scores as they are and tolerates missing sections', () => {
  const out = normalizeMetrics({ face: { expression: [{ timestamp: us(10), scores: [{ type: 5, confidence: 0.4 }] }] } });
  assert.deepEqual(out.expr, [{ t: 10, fear: 0, surprise: 0, happy: 0.4, neutral: 0 }]);
  assert.deepEqual(normalizeMetrics({}), { pulse: [], hrv: [], blinks: [], expr: [] });
  assert.deepEqual(normalizeMetrics(null), { pulse: [], hrv: [], blinks: [], expr: [] });
});

test('accumulator drops repeats, keeps blink changes only, thins expressions to 2 per second', () => {
  const acc = createAccumulator();
  const p = (t) => ({ t, bpm: 70, stable: true, conf: 50 });
  const b = (t, detected) => ({ t, detected });
  const e = (t) => ({ t, fear: 0, surprise: 0, happy: 0, neutral: 1 });
  acc.add({ pulse: [p(1000), p(2000)], hrv: [], blinks: [b(100, false), b(200, true), b(300, true), b(400, false)], expr: [e(0), e(200), e(600)] });
  acc.add({ pulse: [p(2000), p(3000)], hrv: [], blinks: [b(400, false), b(500, true)], expr: [e(900), e(1100)] });
  assert.deepEqual(acc.samples.pulse.map((x) => x.t), [1000, 2000, 3000]);
  assert.deepEqual(acc.samples.blinks, [b(200, true), b(400, false), b(500, true)]);
  assert.deepEqual(acc.samples.expr.map((x) => x.t), [0, 600, 1100]);
});
