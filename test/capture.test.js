import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeError, QUALITY_TEXT } from '../src/capture/errors.js';
import { createSimSource } from '../src/capture/sim-source.js';

test('maps SDK and camera failures to plain words', () => {
  const keys = describeError({ code: 3, message: 'Failed to load device keys', retryable: false }, { faceOnly: false });
  assert.equal(keys.faceOnlyHint, true);
  assert.equal(describeError({ code: 3, message: 'Failed to load device keys' }, { faceOnly: true }).faceOnlyHint, false);
  assert.match(describeError({ code: 2, message: 'x' }, {}).text, /API key/);
  assert.match(describeError({ name: 'NotAllowedError' }, {}).text, /Camera access/);
  assert.match(describeError({ name: 'NotReadableError' }, {}).text, /another app/i);
  assert.ok(describeError({ code: 999, message: 'weird' }, {}).text.length > 0);
  assert.equal(QUALITY_TEXT[0], 'Good');
  assert.ok(QUALITY_TEXT[5] && QUALITY_TEXT[1]);
});

test('simulated source warms up like the SDK', () => {
  const src = createSimSource({ seed: 7 });
  const got = { pulse: [], hrv: [], blinks: [], expr: [] };
  src.on('samples', (s) => { for (const k of Object.keys(got)) got[k].push(...s[k]); });
  const t0 = 1_700_000_000_000;
  src.begin(t0);
  for (let t = t0; t <= t0 + 70_000; t += 500) src.tick(t);
  const stablePulse = got.pulse.filter((x) => x.stable);
  assert.ok(stablePulse.length > 0);
  assert.ok(stablePulse[0].t >= t0 + 12_000);
  assert.ok(got.hrv.some((x) => x.stable && x.t >= t0 + 60_000));
  assert.ok(!got.hrv.some((x) => x.stable && x.t < t0 + 60_000));
  assert.ok(got.blinks.length > 0 && got.expr.length > 0);
  for (const x of stablePulse) assert.ok(x.bpm >= 40 && x.bpm <= 110);
});

test('simulated pulse rises while speaking and on every fourth cue from the third', () => {
  const src = createSimSource({ seed: 3 });
  const pulse = [];
  src.on('samples', (s) => pulse.push(...s.pulse.filter((x) => x.stable)));
  const t0 = 1_700_000_000_000;
  src.begin(t0);
  let t = t0;
  for (; t < t0 + 60_000; t += 500) src.tick(t);
  const rest = pulse.filter((x) => x.t > t0 + 30_000).map((x) => x.bpm);
  src.markPhase('speak', null, t);
  for (const end = t + 40_000; t < end; t += 500) src.tick(t);
  const speak = pulse.filter((x) => x.t > t - 15_000).map((x) => x.bpm);
  src.markPhase('cue', 2, t);
  const cueStart = t;
  for (const end = t + 15_000; t < end; t += 500) src.tick(t);
  const hot = pulse.filter((x) => x.t > cueStart + 6_000).map((x) => x.bpm);
  const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  assert.ok(avg(speak) > avg(rest) + 5, `speak ${avg(speak)} rest ${avg(rest)}`);
  assert.ok(avg(hot) > avg(speak) * 1.07, `hot ${avg(hot)} speak ${avg(speak)}`);
});
