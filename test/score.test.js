import { test } from 'node:test';
import assert from 'node:assert/strict';
import { median, computeBaseline, scoreRun, compareRuns } from '../src/scoring/score.js';
import { MIN_PULSE_WINDOW_MS, LAG_MS } from '../src/scoring/thresholds.js';

const T0 = 1_700_000_000_000;
const BANNED = /stress|anxiety|panic|detected|diagnose|health/i;

const emptySamples = () => ({ pulse: [], hrv: [], blinks: [], expr: [] });
const stable = (t, bpm) => ({ t, bpm, stable: true, conf: 0.9 });
const baseline = (over = {}) => ({
  restPulse: 60, speakPulse: 75, restRmssd: 40, blinkPerMin: 15, tension: 0.1, ...over,
});

// blink entries for `n` blinks spread evenly inside [start, end)
function blinksIn(start, end, n) {
  const out = [];
  const step = (end - start) / n;
  for (let i = 0; i < n; i++) {
    const t = start + i * step + step / 4;
    out.push({ t, detected: true }, { t: t + 100, detected: false });
  }
  return out;
}

function scoreOne({ start, end, samples, base = baseline(), mode = 'cardio' }) {
  return scoreRun({ cues: ['line one'], windows: [{ cue: 0, start, end }], samples, baseline: base, mode });
}

test('median handles empty, odd and even input', () => {
  assert.equal(median([]), null);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
});

test('computeBaseline uses only stable samples in the rest tail and speak phase', () => {
  const restStart = T0, restEnd = T0 + 60e3, speakStart = restEnd, speakEnd = T0 + 105e3;
  const s = emptySamples();
  for (let t = restStart; t <= restEnd; t += 1000) {
    s.pulse.push(stable(t, 60), { t: t + 500, bpm: 140, stable: false, conf: 0.2 });
    s.hrv.push({ t, rmssd: 42, stable: true }, { t: t + 500, rmssd: 999, stable: false });
  }
  for (let t = speakStart + 1000; t <= speakEnd; t += 1000) {
    s.pulse.push(stable(t, 75), { t: t + 500, bpm: 30, stable: false, conf: 0.2 });
  }
  // 9 blinks over the 45 s speak phase -> 12 per minute
  s.blinks.push(...blinksIn(speakStart, speakEnd, 9));
  for (let t = speakStart; t < speakEnd; t += 5000) s.expr.push({ t, fear: 0.1, surprise: 0.1, happy: 0.5, neutral: 0.3 });

  const b = computeBaseline(s, { restStart, restEnd, speakStart, speakEnd });
  assert.equal(b.restPulse, 60);
  assert.equal(b.speakPulse, 75);
  assert.equal(b.restRmssd, 42);
  assert.ok(Math.abs(b.blinkPerMin - 12) < 1e-9);
  assert.ok(Math.abs(b.tension - 0.2) < 1e-9);
});

test('computeBaseline returns nulls when signals are missing', () => {
  const s = emptySamples();
  s.expr.push({ t: T0 + 1, fear: 0, surprise: 0, happy: 0, neutral: 1 }, { t: T0 + 2, fear: 0, surprise: 0, happy: 0, neutral: 1 });
  const b = computeBaseline(s, { restStart: T0, restEnd: T0 + 60e3, speakStart: T0, speakEnd: T0 + 45e3 });
  assert.deepEqual(b, { restPulse: null, speakPulse: null, restRmssd: null, blinkPerMin: 0, tension: null });
});

test('pulse levels: 76 green, 81 amber, 87 red against speakPulse 75', () => {
  const start = T0, end = T0 + 10e3;
  for (const [bpm, level] of [[76, 'green'], [81, 'amber'], [87, 'red']]) {
    const s = emptySamples();
    s.pulse.push(stable(start + LAG_MS + 2000, bpm));
    const r = scoreOne({ start, end, samples: s }).cues[0];
    assert.equal(r.level, level, `bpm ${bpm}`);
    assert.equal(r.pulseMedian, bpm);
    assert.ok(Math.abs(r.pulseDelta - (bpm - 75) / 75) < 1e-9);
    if (level !== 'green') assert.match(r.reasons.join(' '), /Pulse \d+% above your speaking baseline/);
  }
});

test('pulse sample at end + 5000 counts, one at start + 2000 does not', () => {
  const start = T0, end = T0 + 10e3;
  const late = emptySamples();
  late.pulse.push(stable(end + 5000, 87));
  assert.equal(scoreOne({ start, end, samples: late }).cues[0].level, 'red');

  const early = emptySamples();
  early.pulse.push(stable(start + 2000, 87));
  early.pulse.push({ t: end, bpm: 87, stable: false, conf: 0.1 });
  const r = scoreOne({ start, end, samples: early }).cues[0];
  assert.equal(r.level, 'unlit');
  assert.equal(r.pulseMedian, null);
});

test('pulse window bounds are inclusive', () => {
  const start = T0, end = T0 + 10e3;
  for (const t of [start + LAG_MS, end + LAG_MS]) {
    const s = emptySamples();
    s.pulse.push(stable(t, 87));
    assert.equal(scoreOne({ start, end, samples: s }).cues[0].level, 'red', `sample at ${t - T0}`);
  }
});

test('blink rate counts rising edges only, not repeated true entries', () => {
  const s = emptySamples();
  s.blinks.push(
    { t: T0 + 1000, detected: true }, { t: T0 + 1050, detected: true }, { t: T0 + 1100, detected: false },
    { t: T0 + 3000, detected: true }, { t: T0 + 3100, detected: false },
  );
  const b = computeBaseline(s, { restStart: T0, restEnd: T0, speakStart: T0, speakEnd: T0 + 60e3 });
  assert.equal(b.blinkPerMin, 2);
});

test('a blink already in progress at the window start is not counted', () => {
  const s = emptySamples();
  s.blinks.push({ t: T0 - 50, detected: true }, { t: T0 + 50, detected: false }, { t: T0 + 2000, detected: true });
  const b = computeBaseline(s, { restStart: T0, restEnd: T0, speakStart: T0, speakEnd: T0 + 60e3 });
  assert.equal(b.blinkPerMin, 1);
});

test('a 3 s cue gets a 4000 ms pulse window centred on the lagged window', () => {
  const start = T0, end = T0 + 3000;
  const r = scoreOne({ start, end, samples: emptySamples() }).cues[0];
  const [a, b] = r.pulseWindow;
  assert.equal(b - a, MIN_PULSE_WINDOW_MS);
  assert.equal((a + b) / 2, (start + end) / 2 + LAG_MS);
});

test('blinking at 2x baseline bumps a green 10 s cue to amber, but not a 3 s cue', () => {
  const long = emptySamples();
  long.pulse.push(stable(T0 + LAG_MS + 3000, 75));
  long.blinks.push(...blinksIn(T0, T0 + 10e3, 5)); // 30/min vs baseline 15
  const r = scoreOne({ start: T0, end: T0 + 10e3, samples: long }).cues[0];
  assert.equal(r.level, 'amber');
  assert.ok(Math.abs(r.blinkRatio - 2) < 1e-9);
  assert.match(r.reasons.join(' '), /Blinking 2\.0× your speaking baseline/);

  const short = emptySamples();
  short.pulse.push(stable(T0 + LAG_MS + 1000, 75));
  short.blinks.push(...blinksIn(T0, T0 + 3000, 2)); // 40/min, but window too short
  const s = scoreOne({ start: T0, end: T0 + 3000, samples: short }).cues[0];
  assert.equal(s.level, 'green');
  assert.deepEqual(s.reasons, []);
});

test('tension above baseline bumps the level and adds a reason', () => {
  const s = emptySamples();
  s.pulse.push(stable(T0 + LAG_MS + 3000, 81)); // amber
  for (let t = T0; t < T0 + 10e3; t += 2000) s.expr.push({ t, fear: 0.2, surprise: 0.1, happy: 0, neutral: 0.7 });
  const r = scoreOne({ start: T0, end: T0 + 10e3, samples: s }).cues[0];
  assert.equal(r.level, 'red');
  assert.ok(Math.abs(r.tensionDelta - 0.2) < 1e-9);
  assert.ok(r.reasons.includes('Tense expressions above your baseline'));
});

test('no stable pulse in the window leaves the cue unlit even with face signals', () => {
  const s = emptySamples();
  s.blinks.push(...blinksIn(T0, T0 + 10e3, 10));
  const res = scoreOne({ start: T0, end: T0 + 10e3, samples: s });
  assert.equal(res.cues[0].level, 'unlit');
  assert.equal(res.summary.counts.unlit, 1);
});

test('cardio with speakPulse null falls back to face mode with a note', () => {
  const s = emptySamples();
  s.blinks.push(...blinksIn(T0 + 10e3, T0 + 20e3, 5));
  const res = scoreRun({
    cues: ['a', 'b', 'c'],
    windows: [{ cue: 0, start: T0, end: T0 + 10e3 }, { cue: 1, start: T0 + 10e3, end: T0 + 20e3 }, { cue: 2, start: T0 + 20e3, end: T0 + 22e3 }],
    samples: s,
    baseline: baseline({ speakPulse: null }),
    mode: 'cardio',
  });
  assert.equal(res.mode, 'face');
  assert.equal(typeof res.note, 'string');
  assert.doesNotMatch(res.note, BANNED);
  assert.ok(res.cues.every((c) => c.level !== 'unlit'));
  assert.deepEqual(res.cues.map((c) => c.level), ['green', 'amber', 'green']);
  assert.ok(res.cues.every((c) => c.pulseMedian === null && c.pulseDelta === null));
  assert.deepEqual(res.summary.hottest, [1]);
});

test('face mode: two face signals make red', () => {
  const s = emptySamples();
  s.blinks.push(...blinksIn(T0, T0 + 10e3, 5));
  for (let t = T0; t < T0 + 10e3; t += 2000) s.expr.push({ t, fear: 0.3, surprise: 0.1, happy: 0, neutral: 0.6 });
  const res = scoreOne({ start: T0, end: T0 + 10e3, samples: s, mode: 'face' });
  assert.equal(res.note, null);
  assert.equal(res.cues[0].level, 'red');
  assert.equal(res.cues[0].reasons.length, 2);
});

test('summary: talkPulse, hottest ordering and counts', () => {
  const cues = ['a', 'b', 'c', 'd', 'e'];
  const windows = cues.map((_, i) => ({ cue: i, start: T0 + i * 10e3, end: T0 + (i + 1) * 10e3 }));
  const bpms = [76, 82, 90, 85, null]; // green, amber, red, amber(13%), unlit
  const s = emptySamples();
  bpms.forEach((bpm, i) => { if (bpm) s.pulse.push(stable(windows[i].start + LAG_MS + 5000, bpm)); });
  const res = scoreRun({ cues, windows, samples: s, baseline: baseline(), mode: 'cardio' });
  assert.equal(res.mode, 'cardio');
  assert.deepEqual(res.summary.counts, { green: 1, amber: 2, red: 1, unlit: 1 });
  assert.deepEqual(res.summary.hottest, [2, 3, 1]);
  assert.equal(res.summary.talkPulse, 83.5);
  for (const c of res.cues) for (const r of c.reasons) assert.doesNotMatch(r, BANNED);
});

test('compareRuns: changed text gives null, matching cue gives deltaPts', () => {
  const windows = [{ cue: 0, start: T0, end: T0 + 10e3 }, { cue: 1, start: T0 + 10e3, end: T0 + 20e3 }];
  const run = (bpms, cues) => {
    const s = emptySamples();
    bpms.forEach((bpm, i) => s.pulse.push(stable(windows[i].start + LAG_MS + 5000, bpm)));
    return scoreRun({ cues, windows, samples: s, baseline: baseline(), mode: 'cardio' });
  };
  const prev = run([87, 80], ['hello there', 'old line']);
  const cur = run([78, 80], ['hello there', 'new line']);
  const cmp = compareRuns(prev, cur);
  assert.equal(cmp.length, 2);
  assert.equal(cmp[1], null);
  assert.deepEqual(cmp[0], { cue: 0, prevLevel: 'red', curLevel: 'green', deltaPts: -12 });
});

test('compareRuns: cue missing in prev gives null; null pulseDelta gives null deltaPts', () => {
  const w = [{ cue: 0, start: T0, end: T0 + 10e3 }];
  const facePrev = scoreRun({ cues: ['x'], windows: w, samples: emptySamples(), baseline: baseline(), mode: 'face' });
  const s = emptySamples();
  s.pulse.push(stable(T0 + LAG_MS + 1000, 81));
  const cur = scoreRun({ cues: ['x', 'y'], windows: [...w, { cue: 1, start: T0 + 10e3, end: T0 + 20e3 }], samples: s, baseline: baseline(), mode: 'cardio' });
  const cmp = compareRuns(facePrev, cur);
  assert.deepEqual(cmp[0], { cue: 0, prevLevel: 'green', curLevel: 'amber', deltaPts: null });
  assert.equal(cmp[1], null);
});
