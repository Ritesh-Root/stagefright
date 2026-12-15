// Review: the composure heatmap. Each cue of the script lit by its reading, with a pulse trace for the selected cue.
import { useEffect, useRef, useState } from 'react';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { HStack, VStack, StackItem } from '@astryxdesign/core/Stack';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Token } from '@astryxdesign/core/Token';
import { List, ListItem } from '@astryxdesign/core/List';
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList';
import { Spinner } from '@astryxdesign/core/Spinner';
import { compareRuns } from '../../scoring/score.js';
import { PULSE_AMBER, PULSE_RED } from '../../scoring/thresholds.js';
import { bpm, signedPct, levelLabel, previousRun, describeChange, countsOf, shortDate } from '../format.js';
import { GEL, Gel, ScreenTitle, reducedMotion } from '../parts.jsx';

const LAG_LINE = 'Pulse is a rolling average that trails speech by about 6 seconds, so each cue is read 6 seconds late.';
const W = 420;
const H = 200;
const PAD = { l: 34, r: 100, t: 14, b: 30 };
const TICK = { fontFamily: 'var(--font-family-code)', fontSize: 12, fill: 'var(--color-text-secondary)' };

// Stable pulse around one cue, with the speaking baseline, +7% and +15% lines and the shaded window it was read from.
function PulseTrace({ run, cue }) {
  const base = run.baseline?.speakPulse;
  const [wa, wb] = cue.pulseWindow;
  const t0 = wa - 10000;
  const t1 = wb + 5000;
  const pts = (run.samples?.pulse ?? []).filter((p) => p.stable && p.t >= t0 && p.t <= t1);
  const lines = [
    { v: base, label: 'Speaking', color: 'var(--color-text-secondary)' },
    { v: base * (1 + PULSE_AMBER), label: `+${Math.round(PULSE_AMBER * 100)}%`, color: GEL.amber },
    { v: base * (1 + PULSE_RED), label: `+${Math.round(PULSE_RED * 100)}%`, color: GEL.red },
  ];
  const vals = [...pts.map((p) => p.bpm), ...lines.map((l) => l.v)];
  const lo = Math.floor(Math.min(...vals) - 3);
  const hi = Math.ceil(Math.max(...vals) + 3);
  const x = (t) => PAD.l + ((t - t0) / (t1 - t0)) * (W - PAD.l - PAD.r);
  const y = (v) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  const right = W - PAD.r;
  const label = `Pulse around cue ${cue.cue + 1}: ${bpm(cue.pulseMedian)} in the read window against a speaking baseline of ${bpm(base)}.`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} style={{ width: '100%', height: 'auto', display: 'block' }}>
      <rect x={x(wa)} y={PAD.t} width={Math.max(1, x(wb) - x(wa))} height={H - PAD.t - PAD.b} fill="var(--color-accent)" opacity="0.12" />
      <text x={x(wa) + 4} y={H - PAD.b - 6} style={TICK}>read window</text>
      {lines.map((l) => (
        <g key={l.label}>
          <line x1={PAD.l} x2={right} y1={y(l.v)} y2={y(l.v)} stroke={l.color} strokeDasharray="4 4" strokeWidth="1" />
          <text x={right + 6} y={y(l.v) + 4} style={{ ...TICK, fill: l.color }}>{`${l.label} ${Math.round(l.v)}`}</text>
        </g>
      ))}
      <line x1={PAD.l} x2={right} y1={H - PAD.b} y2={H - PAD.b} stroke="var(--color-border-emphasized)" />
      <text x={PAD.l} y={H - 8} style={TICK}>-10 s</text>
      <text x={x(wa)} y={H - 8} textAnchor="middle" style={TICK}>cue +6 s</text>
      <text x={right} y={H - 8} textAnchor="end" style={TICK}>+5 s</text>
      <text x={6} y={y(hi) + 10} style={TICK}>{hi}</text>
      <text x={6} y={y(lo)} style={TICK}>{lo}</text>
      {pts.length > 1
        ? <polyline points={pts.map((p) => `${x(p.t).toFixed(1)},${y(p.bpm).toFixed(1)}`).join(' ')} fill="none" stroke="var(--color-accent)" strokeWidth="2" strokeLinejoin="round" />
        : <text x={PAD.l + 8} y={PAD.t + 18} style={TICK}>No steady pulse in this stretch</text>}
    </svg>
  );
}

function cueLine(cue) {
  if (!cue) return 'You ended before this cue.';
  if (cue.reasons?.length) return cue.reasons.join('. ');
  return cue.level === 'unlit' ? 'The pulse had not settled here.' : 'Close to your baseline.';
}

function CueDetail({ run, cue }) {
  const cardio = run.result.mode === 'cardio';
  const blinkBase = run.baseline?.blinkPerMin;
  return (
    <VStack gap={4}>
      {cardio
        ? <PulseTrace run={run} cue={cue} />
        : <Text type="supporting" color="secondary">This run used blinks and expressions only, so there is no pulse trace.</Text>}
      <MetadataList columns="single">
        {cardio && (
          <MetadataListItem label="Pulse in read window">
            {cue.pulseMedian == null ? 'no steady reading' : `${bpm(cue.pulseMedian)} (${signedPct(cue.pulseDelta)} against speaking)`}
          </MetadataListItem>
        )}
        <MetadataListItem label="Blinks">
          {cue.blinkPerMin == null ? 'cue too short to count'
            : `${Math.round(cue.blinkPerMin)} a minute${blinkBase > 0 ? ` (speaking baseline ${Math.round(blinkBase)})` : ''}`}
        </MetadataListItem>
        <MetadataListItem label="Tension">
          {cue.tensionDelta == null ? 'not enough expression readings'
            : cue.tensionDelta > 0 ? `${Math.round(cue.tensionDelta * 100)} points above your baseline` : 'at or below your baseline'}
        </MetadataListItem>
      </MetadataList>
      {cardio && <Text type="supporting" color="secondary">{LAG_LINE}</Text>}
    </VStack>
  );
}

export default function Review({ app, params }) {
  const [data, setData] = useState(null);
  const [sel, setSel] = useState(null);
  const inspector = useRef(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const run = await app.store.getRun(params.runId).catch(() => null);
      if (!alive) return;
      if (!run?.result) {
        app.flash = 'That run could not be found.';
        return app.go('scripts');
      }
      app.lastReview = run.id;
      const [script, runs] = await Promise.all([
        app.store.getScript(run.scriptId).catch(() => null),
        app.store.listRuns(run.scriptId).catch(() => []),
      ]);
      if (!alive) return;
      const prev = previousRun(runs, run);
      const changes = prev?.result ? compareRuns(prev.result, run.result).map(describeChange).filter(Boolean) : null;
      const byCue = new Map(run.result.cues.map((c) => [c.cue, c]));
      setData({ run, script, prev, changes, byCue });
      setSel(run.result.summary.hottest[0] ?? run.result.cues[0]?.cue ?? null);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!data) {
    return (
      <Layout height="fill" contentWidth={1200} content={
        <LayoutContent padding={8}><Spinner size="xl" aria-label="Loading the run" /></LayoutContent>
      } />
    );
  }

  const { run, script, prev, changes, byCue } = data;
  const { summary } = run.result;
  const counts = countsOf(run.result);
  const selCue = sel == null ? null : byCue.get(sel);

  const focusCue = (i) => {
    setSel(i);
    requestAnimationFrame(() => {
      inspector.current?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
      inspector.current?.focus({ preventScroll: true });
    });
  };

  return (
    <Layout height="fill" contentWidth={1200} content={
      <LayoutContent padding={8}>
        <VStack gap={6}>
          <VStack gap={2}>
            <ScreenTitle>{script?.title || 'Composure heatmap'}</ScreenTitle>
            <HStack gap={2} vAlign="center" wrap="wrap">
              <Text color="secondary">{`Composure heatmap, ${shortDate(run.createdAt)}`}</Text>
              {run.sim && <Token label="Simulated" size="sm" color="gray" />}
              {run.result.mode === 'face' && <Token label="Blinks and expressions only" size="sm" color="gray" />}
            </HStack>
            {run.result.note && <Text type="supporting" color="secondary">{run.result.note}</Text>}
          </VStack>

          <HStack gap={6} vAlign="start" wrap="wrap">
            <StackItem size="fill" style={{ flexBasis: 'calc(var(--spacing-12) * 8)' }}>
              <Card padding={6}>
                <VStack gap={3}>
                  <Heading level={2}>Cue sheet</Heading>
                  <Text type="supporting" color="secondary">Select a cue to see its reading.</Text>
                  <List hasDividers edge="flush">
                    {run.cues.map((text, i) => {
                      const c = byCue.get(i);
                      return (
                        <ListItem key={i} itemKey={i} align="first-line" isSelected={sel === i} isDisabled={!c}
                          onClick={c ? () => focusCue(i) : undefined}
                          startContent={
                            <HStack gap={2} vAlign="center">
                              <svg aria-hidden="true" viewBox="0 0 4 24" style={{ width: 'var(--spacing-1)', height: 'var(--spacing-6)', flex: 'none' }}>
                                <rect width="4" height="24" rx="1" fill={GEL[c?.level ?? 'unlit']} opacity={c ? 1 : 0.4} />
                              </svg>
                              <Text type="code" color="secondary" hasTabularNumbers>{String(i + 1).padStart(2, '0')}</Text>
                            </HStack>
                          }
                          label={<Text color={c ? 'primary' : 'secondary'}>{text}</Text>}
                          description={<Text type="supporting" color="secondary">{cueLine(c)}</Text>}
                          endContent={<Gel level={c?.level} size="sm" />}
                        />
                      );
                    })}
                  </List>
                </VStack>
              </Card>
            </StackItem>

            <StackItem size="fill" style={{ flexBasis: 'calc(var(--spacing-12) * 6)' }}>
              <VStack gap={6}>
                <Card padding={6}>
                  <VStack gap={4} ref={inspector} tabIndex={-1} aria-live="polite">
                    {selCue ? (
                      <>
                        <HStack justify="between" vAlign="center" gap={3}>
                          <Heading level={2}>{`Cue ${selCue.cue + 1}`}</Heading>
                          <Gel level={selCue.level} />
                        </HStack>
                        <Text maxLines={3}>{selCue.text}</Text>
                        <CueDetail run={run} cue={selCue} />
                      </>
                    ) : <Text color="secondary">No cue was reached in this run.</Text>}
                  </VStack>
                </Card>

                <Card padding={6}>
                  <VStack gap={5}>
                    {run.result.mode === 'cardio' && (
                      <VStack gap={2}>
                        <Text as="h3" type="label">Median pulse</Text>
                        <MetadataList columns="single">
                          <MetadataListItem label="At rest">{bpm(run.baseline?.restPulse)}</MetadataListItem>
                          <MetadataListItem label="Speaking baseline">{bpm(run.baseline?.speakPulse)}</MetadataListItem>
                          <MetadataListItem label="During the talk">{bpm(summary.talkPulse)}</MetadataListItem>
                        </MetadataList>
                      </VStack>
                    )}
                    <VStack gap={2}>
                      <Text as="h3" type="label">Hottest cues</Text>
                      {summary.hottest.length ? (
                        <VStack gap={1} hAlign="start">
                          {summary.hottest.map((i) => (
                            <Button key={i} variant="ghost" size="sm" onClick={() => focusCue(i)}
                              label={`${levelLabel(byCue.get(i).level)}: ${run.cues[i].slice(0, 48)}${run.cues[i].length > 48 ? '…' : ''}`} />
                          ))}
                        </VStack>
                      ) : <Text color="secondary">No cue ran warm. Every reached cue stayed near your baseline.</Text>}
                    </VStack>
                    <VStack gap={2}>
                      <Text as="h3" type="label">Counts</Text>
                      <HStack gap={4} wrap="wrap">
                        {['green', 'amber', 'red', 'unlit'].map((k) => <Gel key={k} level={k} count={counts[k]} size="sm" />)}
                      </HStack>
                    </VStack>
                    <VStack gap={2}>
                      <Text as="h3" type="label">Since the last run</Text>
                      {!prev ? <Text color="secondary">First run of this script.</Text>
                        : changes?.length ? (
                          <VStack gap={1} as="ul" style={{ margin: 0, paddingInlineStart: 'var(--spacing-5)' }}>
                            {changes.map((c) => <StackItem key={c} as="li"><Text>{c}</Text></StackItem>)}
                          </VStack>
                        ) : <Text color="secondary">{`Much the same as ${shortDate(prev.createdAt)}.`}</Text>}
                    </VStack>
                    <HStack gap={3} wrap="wrap">
                      <Button label="Rehearse again" variant="primary" onClick={() => app.startRehearsal(run.scriptId)} />
                      <Button label="Back to scripts" variant="secondary" onClick={() => app.go('scripts')} />
                    </HStack>
                  </VStack>
                </Card>
              </VStack>
            </StackItem>
          </HStack>
        </VStack>
      </LayoutContent>
    } />
  );
}
