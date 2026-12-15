import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitScript, buildCueWindows } from '../src/scoring/cues.js';
import { MAX_CUE_CHARS } from '../src/scoring/thresholds.js';

test('splitScript normalises line endings, trims and drops empty lines', () => {
  assert.deepEqual(splitScript('a\r\n\r\n  b  \n'), ['a', 'b']);
  assert.deepEqual(splitScript('a\rb'), ['a', 'b']);
});

test('splitScript returns [] for whitespace-only input', () => {
  assert.deepEqual(splitScript('   '), []);
  assert.deepEqual(splitScript('\n \r\n\t'), []);
});

test('splitScript packs long lines into cues of at most MAX_CUE_CHARS', () => {
  const sentence = (i) => `This is sentence number ${String(i).padStart(2, '0')}abc.`;
  assert.equal(sentence(1).length, 30);
  const para = Array.from({ length: 15 }, (_, i) => sentence(i + 1)).join(' ');
  assert.ok(para.length >= 450);
  const cues = splitScript(para);
  assert.ok(cues.length > 1);
  for (const c of cues) assert.ok(c.length <= MAX_CUE_CHARS, `cue too long: ${c.length}`);
  assert.equal(cues.join(' '), para.replace(/\s+/g, ' '));
});

test('splitScript keeps a single over-long sentence whole', () => {
  const long = 'word '.repeat(60).trim() + '.';
  assert.ok(long.length > MAX_CUE_CHARS);
  assert.deepEqual(splitScript(`${long} Short one.`), [long, 'Short one.']);
});

test('buildCueWindows keeps the longest visit per cue, sorted by cue', () => {
  const visits = [{ cue: 0, t: 0 }, { cue: 1, t: 10e3 }, { cue: 0, t: 20e3 }, { cue: 1, t: 25e3 }];
  assert.deepEqual(buildCueWindows(visits, 40e3, 2), [
    { cue: 0, start: 0, end: 10e3 },
    { cue: 1, start: 25e3, end: 40e3 },
  ]);
});

test('buildCueWindows ignores a stray back-press on a cue', () => {
  const visits = [{ cue: 0, t: 0 }, { cue: 1, t: 40e3 }, { cue: 0, t: 41e3 }, { cue: 1, t: 42e3 }];
  assert.deepEqual(buildCueWindows(visits, 60e3, 2), [
    { cue: 0, start: 0, end: 40e3 },
    { cue: 1, start: 42e3, end: 60e3 },
  ]);
});

test('buildCueWindows ignores out-of-range cues and drops zero-length visits', () => {
  const visits = [
    { cue: 0, t: 0 },
    { cue: 1, t: 5e3 },
    { cue: 1, t: 5e3 },
    { cue: 5, t: 8e3 },
    { cue: -1, t: 9e3 },
    { cue: 0, t: 12e3 },
    { cue: 0, t: 12e3 },
  ];
  // the zero-length repeat of cue 0 at 12e3..12e3 is dropped; the real one runs to endT
  assert.deepEqual(buildCueWindows(visits, 20e3, 2), [
    { cue: 0, start: 12e3, end: 20e3 },
    { cue: 1, start: 5e3, end: 8e3 },
  ]);
});

test('buildCueWindows with no visits returns []', () => {
  assert.deepEqual(buildCueWindows([], 1000, 3), []);
});
