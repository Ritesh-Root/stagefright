// Pure display helpers shared by the screens (no DOM), unit-tested in test/format.test.js.
import { splitScript } from '../scoring/cues.js';

export const LEVELS = {
  green: 'Steady',
  amber: 'Warm',
  red: 'Hot',
  unlit: 'No steady reading',
};

export const levelLabel = (level) => LEVELS[level] ?? 'Not reached';

// Elapsed time as mm:ss (minutes keep counting past 59).
export function clock(ms) {
  const n = Number(ms);
  const s = Number.isFinite(n) ? Math.max(0, Math.floor(n / 1000)) : 0;
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const bpm = (x) => (Number.isFinite(x) ? `${Math.round(x)} bpm` : 'no steady reading');

export function signedPct(x) {
  const p = Math.round(x * 100);
  if (!Number.isFinite(p)) return '';
  return `${p >= 0 ? '+' : '-'}${Math.abs(p)}%`;
}

// What the editor tells the speaker about a pasted script.
export function scriptCheck(text) {
  const cues = splitScript(text);
  if (!cues.length) return { cues, ok: false, message: 'Add at least one line of text to rehearse.' };
  return { cues, ok: true, message: cues.length === 1 ? '1 cue' : `${cues.length} cues` };
}

// A run is kept only if the speaker moved past at least one cue.
export const cuesCompleted = (visits) => new Set(visits.slice(0, -1).map((v) => v.cue)).size;

// The newest run of the same script created before `run`, or null.
export function previousRun(runs, run) {
  return runs
    .filter((r) => r.scriptId === run.scriptId && r.id !== run.id && r.createdAt < run.createdAt)
    .sort((a, b) => b.createdAt - a.createdAt)[0] ?? null;
}

// One compareRuns entry as a sentence, or null when nothing worth saying changed.
export function describeChange(ch) {
  if (!ch) return null;
  const pts = Number.isFinite(ch.deltaPts) ? Math.round(ch.deltaPts) : null;
  const ptsText = pts ? `, ${pts > 0 ? '+' : '-'}${Math.abs(pts)} pts` : '';
  if (ch.prevLevel !== ch.curLevel) {
    return `Cue ${ch.cue + 1} ${levelLabel(ch.prevLevel)} to ${levelLabel(ch.curLevel)}${ptsText}`;
  }
  if (pts && Math.abs(pts) >= 3) return `Cue ${ch.cue + 1} stayed ${levelLabel(ch.curLevel)}${ptsText}`;
  return null;
}

export function countsOf(result) {
  return { green: 0, amber: 0, red: 0, unlit: 0, ...(result?.summary?.counts ?? {}) };
}

export function shortDate(ms) {
  return new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
