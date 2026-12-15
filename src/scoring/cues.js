import { MAX_CUE_CHARS } from './thresholds.js';

export function splitScript(text) {
  const cues = [];
  for (const raw of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.length <= MAX_CUE_CHARS) {
      cues.push(line);
      continue;
    }
    // Pack whole sentences greedily; a single over-long sentence stays whole.
    let cur = '';
    for (const sentence of line.split(/(?<=[.!?])\s+/)) {
      if (cur && cur.length + 1 + sentence.length > MAX_CUE_CHARS) {
        cues.push(cur);
        cur = sentence;
      } else {
        cur = cur ? `${cur} ${sentence}` : sentence;
      }
    }
    if (cur) cues.push(cur);
  }
  return cues;
}

export function buildCueWindows(visits, endT, cueCount) {
  const last = new Map();
  visits.forEach((v, i) => {
    // An out-of-range visit still ends the previous one: something else was on screen.
    if (!Number.isInteger(v.cue) || v.cue < 0 || v.cue >= cueCount) return;
    const end = i + 1 < visits.length ? visits[i + 1].t : endT;
    if (!(end > v.t)) return;
    // Keep the longest visit: a brief back-press must not replace the real reading.
    const prev = last.get(v.cue);
    if (!prev || end - v.t > prev.end - prev.start) last.set(v.cue, { cue: v.cue, start: v.t, end });
  });
  return [...last.values()].sort((a, b) => a.cue - b.cue);
}
