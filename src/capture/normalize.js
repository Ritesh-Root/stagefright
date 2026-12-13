// Turns one decoded SmartSpectra Metrics message into plain arrays (t in epoch ms),
// and keeps a deduplicated, thinned record of everything seen during a run.
const toMs = (ts) => (ts && typeof ts === 'object' ? ts.toNumber() : Number(ts)) / 1000;
const byT = (a, b) => a.t - b.t;
const EXPR = { 4: 'fear', 8: 'surprise', 5: 'happy', 6: 'neutral' };

export const emptySamples = () => ({ pulse: [], hrv: [], blinks: [], expr: [] });

export function normalizeMetrics(decoded) {
  const out = emptySamples();
  const cardio = decoded?.cardio ?? {};
  const face = decoded?.face ?? {};
  for (const p of cardio.pulseRate ?? []) {
    if (Number.isFinite(p.value) && p.value > 0) {
      out.pulse.push({ t: toMs(p.timestamp), bpm: p.value, stable: !!p.stable, conf: p.confidence ?? 0 });
    }
  }
  for (const h of cardio.hrv ?? []) {
    if (Number.isFinite(h.rmssd) && h.rmssd > 0) out.hrv.push({ t: toMs(h.timestamp), rmssd: h.rmssd, stable: !!h.stable });
  }
  for (const b of face.blinking ?? []) out.blinks.push({ t: toMs(b.timestamp), detected: !!b.detected });
  for (const e of face.expression ?? []) {
    const scores = e.scores ?? [];
    const scale = scores.some((s) => s.confidence > 1) ? 100 : 1;
    const row = { t: toMs(e.timestamp), fear: 0, surprise: 0, happy: 0, neutral: 0 };
    for (const s of scores) if (EXPR[s.type]) row[EXPR[s.type]] = (s.confidence ?? 0) / scale;
    out.expr.push(row);
  }
  for (const k of Object.keys(out)) out[k] = out[k].filter((x) => Number.isFinite(x.t)).sort(byT);
  return out;
}

// The SDK may resend overlapping windows, so only newer timestamps are kept.
export function createAccumulator() {
  const samples = emptySamples();
  const last = { pulse: -Infinity, hrv: -Infinity, blinks: -Infinity, expr: -Infinity };
  let blinkState = false;
  return {
    samples,
    add(part) {
      for (const k of ['pulse', 'hrv']) {
        for (const x of part[k] ?? []) if (x.t > last[k]) { samples[k].push(x); last[k] = x.t; }
      }
      for (const x of part.blinks ?? []) {
        if (x.t > last.blinks && x.detected !== blinkState) { samples.blinks.push(x); last.blinks = x.t; blinkState = x.detected; }
      }
      for (const x of part.expr ?? []) {
        if (x.t - last.expr >= 500) { samples.expr.push(x); last.expr = x.t; }
      }
    },
  };
}
