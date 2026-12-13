import {
  PULSE_AMBER, PULSE_RED, BLINK_RATIO, TENSION_DELTA, LAG_MS,
  MIN_PULSE_WINDOW_MS, MIN_FACE_WINDOW_MS, REST_TAIL_MS, SPEAK_SKIP_MS,
} from './thresholds.js';

const LEVELS = ['green', 'amber', 'red'];
const RANK = { unlit: -1, green: 0, amber: 1, red: 2 };
const FACE_NOTE =
  'Your pulse was not steady enough during calibration, so this run uses blinks and expressions only.';

export function median(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const within = (xs, a, b) => xs.filter((x) => x.t >= a && x.t <= b);

function stablePulse(samples, a, b) {
  return median(within(samples.pulse ?? [], a, b).filter((p) => p.stable === true).map((p) => p.bpm));
}

// Rising edges (false->true, or a first entry that is true) per minute over [a, b].
function blinkRate(blinks = [], a, b) {
  if (!(b > a)) return null;
  let count = 0;
  blinks.forEach((x, i) => {
    if (x.detected && (i === 0 || !blinks[i - 1].detected) && x.t >= a && x.t <= b) count++;
  });
  return count / ((b - a) / 60000);
}

function tension(expr = [], a, b) {
  const xs = within(expr, a, b);
  if (xs.length < 3) return null;
  return xs.reduce((sum, x) => sum + x.fear + x.surprise, 0) / xs.length;
}

export function computeBaseline(samples, { restStart, restEnd, speakStart, speakEnd }) {
  return {
    restPulse: stablePulse(samples, restEnd - REST_TAIL_MS, restEnd),
    speakPulse: stablePulse(samples, speakStart + SPEAK_SKIP_MS, speakEnd),
    restRmssd: median(within(samples.hrv ?? [], restStart, restEnd).filter((h) => h.stable === true).map((h) => h.rmssd)),
    blinkPerMin: blinkRate(samples.blinks, speakStart, speakEnd),
    tension: tension(samples.expr, speakStart, speakEnd),
  };
}

function pulseWindow(start, end) {
  let a = start + LAG_MS;
  let b = end + LAG_MS;
  if (b - a < MIN_PULSE_WINDOW_MS) {
    const c = (a + b) / 2;
    a = c - MIN_PULSE_WINDOW_MS / 2;
    b = c + MIN_PULSE_WINDOW_MS / 2;
  }
  return [a, b];
}

function scoreCue(w, text, samples, baseline, mode) {
  const r = {
    cue: w.cue, text, level: 'green', start: w.start, end: w.end,
    pulseWindow: pulseWindow(w.start, w.end), pulseMedian: null, pulseDelta: null,
    blinkPerMin: null, blinkRatio: null, tension: null, tensionDelta: null, reasons: [],
  };

  if (mode === 'cardio') {
    r.pulseMedian = stablePulse(samples, ...r.pulseWindow);
    if (r.pulseMedian == null) {
      r.level = 'unlit';
      return { r, signals: 0 };
    }
    r.pulseDelta = (r.pulseMedian - baseline.speakPulse) / baseline.speakPulse;
    if (r.pulseDelta >= PULSE_AMBER) {
      r.level = r.pulseDelta < PULSE_RED ? 'amber' : 'red';
      r.reasons.push(`Pulse ${Math.round(r.pulseDelta * 100)}% above your speaking baseline`);
    }
  }

  let signals = 0;
  if (w.end - w.start >= MIN_FACE_WINDOW_MS) {
    r.blinkPerMin = blinkRate(samples.blinks, w.start, w.end);
    if (baseline.blinkPerMin > 0) {
      r.blinkRatio = r.blinkPerMin / baseline.blinkPerMin;
      if (r.blinkRatio >= BLINK_RATIO) {
        signals++;
        r.reasons.push(`Blinking ${r.blinkRatio.toFixed(1)}× your speaking baseline`);
      }
    }
    r.tension = tension(samples.expr, w.start, w.end);
    if (r.tension != null && baseline.tension != null) {
      r.tensionDelta = r.tension - baseline.tension;
      if (r.tensionDelta >= TENSION_DELTA) {
        signals++;
        r.reasons.push('Tense expressions above your baseline');
      }
    }
  }
  r.level = LEVELS[Math.min(2, RANK[r.level] + signals)];
  return { r, signals };
}

export function scoreRun({ cues, windows, samples, baseline, mode }) {
  let note = null;
  if (mode === 'cardio' && !(baseline.speakPulse > 0)) {
    mode = 'face';
    note = FACE_NOTE;
  }

  const scored = windows.map((w) => scoreCue(w, cues[w.cue], samples, baseline, mode));
  const results = scored.map((s) => s.r);

  const counts = { green: 0, amber: 0, red: 0, unlit: 0 };
  for (const c of results) counts[c.level]++;

  const heat = (s) => (mode === 'cardio' ? s.r.pulseDelta : s.signals);
  const hottest = scored
    .filter((s) => s.r.level === 'amber' || s.r.level === 'red')
    .sort((x, y) => RANK[y.r.level] - RANK[x.r.level] || heat(y) - heat(x))
    .slice(0, 3)
    .map((s) => s.r.cue);

  const talkPulse = windows.length
    ? stablePulse(
        samples,
        Math.min(...windows.map((w) => w.start)) + LAG_MS,
        Math.max(...windows.map((w) => w.end)) + LAG_MS,
      )
    : null;

  return { mode, note, cues: results, summary: { talkPulse, hottest, counts } };
}

export function compareRuns(prev, cur) {
  const before = new Map(prev.cues.map((c) => [c.cue, c]));
  return cur.cues.map((c) => {
    const p = before.get(c.cue);
    if (!p || p.text !== c.text) return null;
    const deltaPts = p.pulseDelta == null || c.pulseDelta == null
      ? null
      : Math.round((c.pulseDelta - p.pulseDelta) * 1000) / 10;
    return { cue: c.cue, prevLevel: p.level, curLevel: c.level, deltaPts };
  });
}
