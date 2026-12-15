import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clock, scriptCheck, cuesCompleted, previousRun, describeChange, levelLabel, signedPct, bpm,
  countsOf, shortDate,
} from '../src/renderer/format.js';

test('clock formats elapsed ms as mm:ss', () => {
  assert.equal(clock(0), '00:00');
  assert.equal(clock(65_400), '01:05');
  assert.equal(clock(3_725_000), '62:05');
  assert.equal(clock(-5), '00:00');
});

test('scriptCheck refuses whitespace-only and handles CRLF', () => {
  assert.equal(scriptCheck('  \r\n\t\n ').ok, false);
  assert.match(scriptCheck('').message, /at least one line/);
  const r = scriptCheck('One.\r\n\r\nTwo.\r\n');
  assert.deepEqual(r.cues, ['One.', 'Two.']);
  assert.equal(r.message, '2 cues');
});

test('cuesCompleted counts distinct cues left behind, not the one on screen', () => {
  assert.equal(cuesCompleted([]), 0);
  assert.equal(cuesCompleted([{ cue: 0, t: 1 }]), 0);
  assert.equal(cuesCompleted([{ cue: 0, t: 1 }, { cue: 1, t: 2 }]), 1);
  assert.equal(cuesCompleted([{ cue: 0, t: 1 }, { cue: 1, t: 2 }, { cue: 0, t: 3 }, { cue: 1, t: 4 }]), 2);
});

test('previousRun picks the newest earlier run of the same script', () => {
  const runs = [
    { id: 'a', scriptId: 's', createdAt: 1 },
    { id: 'b', scriptId: 's', createdAt: 2 },
    { id: 'x', scriptId: 't', createdAt: 3 },
    { id: 'c', scriptId: 's', createdAt: 4 },
  ];
  assert.equal(previousRun(runs, runs[3]).id, 'b');
  assert.equal(previousRun(runs, runs[0]), null);
});

test('describeChange words level moves and big point swings only', () => {
  assert.equal(describeChange({ cue: 2, prevLevel: 'red', curLevel: 'amber', deltaPts: -6.2 }), 'Cue 3 Hot to Warm, -6 pts');
  assert.equal(describeChange({ cue: 0, prevLevel: 'unlit', curLevel: 'green', deltaPts: null }), 'Cue 1 No steady reading to Steady');
  assert.equal(describeChange({ cue: 1, prevLevel: 'amber', curLevel: 'amber', deltaPts: 4 }), 'Cue 2 stayed Warm, +4 pts');
  assert.equal(describeChange({ cue: 1, prevLevel: 'green', curLevel: 'green', deltaPts: 1.2 }), null);
  assert.equal(describeChange(null), null);
});

test('labels and numbers', () => {
  assert.equal(levelLabel('red'), 'Hot');
  assert.equal(levelLabel(undefined), 'Not reached');
  assert.equal(signedPct(0.134), '+13%');
  assert.equal(signedPct(-0.02), '-2%');
  assert.equal(bpm(77.6), '78 bpm');
  assert.equal(bpm(null), 'no steady reading');
});

test('edge values never print NaN, Infinity or -0', () => {
  assert.equal(signedPct(-0.004), '+0%');
  assert.equal(signedPct(NaN), '');
  assert.equal(clock(Infinity), '00:00');
  assert.equal(clock(undefined), '00:00');
});

test('countsOf fills missing levels with zero', () => {
  assert.deepEqual(countsOf(undefined), { green: 0, amber: 0, red: 0, unlit: 0 });
  assert.deepEqual(countsOf({ summary: { counts: { red: 2 } } }), { green: 0, amber: 0, red: 2, unlit: 0 });
});

test('shortDate shows day and time', () => {
  const s = shortDate(Date.UTC(2026, 11, 15, 12, 24));
  assert.match(s, /15/);
  assert.match(s, /\d{2}:\d{2}|\d{1,2}:\d{2}/);
});
