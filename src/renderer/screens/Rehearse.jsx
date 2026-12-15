// Rehearse: a prompt-book teleprompter. Each cue shown is logged with its time so Review can read the body around it.
import { useEffect, useRef, useState } from 'react';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { HStack, VStack, StackItem } from '@astryxdesign/core/Stack';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Banner } from '@astryxdesign/core/Banner';
import { Token } from '@astryxdesign/core/Token';
import { Kbd } from '@astryxdesign/core/Kbd';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { Spinner } from '@astryxdesign/core/Spinner';
import { describeError } from '../../capture/errors.js';
import { emptySamples } from '../../capture/normalize.js';
import { splitScript, buildCueWindows } from '../../scoring/cues.js';
import { scoreRun } from '../../scoring/score.js';
import { clock, cuesCompleted } from '../format.js';
import { Ring, ScreenTitle, reducedMotion, useCountdown } from '../parts.jsx';
import { QualityDot } from './Calibrate.jsx';

const HOLD_S = 8;
const WARMUP_S = 15;
const NEXT_KEYS = new Set([' ', 'ArrowRight', 'PageDown']);
const PREV_KEYS = new Set(['ArrowLeft', 'PageUp']);

function Countdown({ seconds, label, onDone }) {
  const left = useCountdown(seconds, onDone);
  return <Ring left={left} total={seconds} label={label} />;
}

// Centre-stage message used for warm-up, hold, saving and errors.
function Notice({ title, children }) {
  return (
    <Card padding={8}>
      <VStack gap={5} hAlign="center" aria-live="polite">
        <Heading level={2} type="display-3">{title}</Heading>
        {children}
      </VStack>
    </Card>
  );
}

export default function Rehearse({ app, params, settings }) {
  const s = app.session;
  const r = useRef({ stage: 'loading', idx: 0, visits: [], endT: 0, t0: 0, cues: [], done: false, alive: true, clock: 0 });
  const [stage, setStageView] = useState('loading');
  const [cues, setCues] = useState([]);
  const [idx, setIdx] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [quality, setQuality] = useState(s.quality);
  const [pulse, setPulse] = useState(s.lastPulse);
  const [error, setError] = useState(null);
  const cueRef = useRef(null);
  const nextBtn = useRef(null);
  const backBtn = useRef(null);

  const setStage = (st) => { r.current.stage = st; setStageView(st); };

  const showError = (err) => {
    if (!r.current.alive) return;
    // Keep what was rehearsed: a source failure mid-run saves the finished cues instead of discarding them.
    if (r.current.stage === 'run' && cuesCompleted(r.current.visits) >= 1) { r.current.endT = Date.now(); return finish(); }
    clearInterval(r.current.clock);
    app.endSource();
    setError(err);
    setStage('error');
  };

  const show = (i) => {
    const R = r.current;
    R.idx = i;
    R.visits.push({ cue: i, t: Date.now() });
    s.source?.markPhase('cue', i);
    setIdx(i);
  };

  const begin = () => {
    const R = r.current;
    if (R.stage === 'run' || !R.alive) return;
    R.t0 = Date.now();
    R.clock = setInterval(() => setElapsed(Date.now() - R.t0), 500);
    setStage('run');
    show(0);
  };

  const finish = async () => {
    const R = r.current;
    if (R.done) return;
    R.done = true;
    clearInterval(R.clock);
    setStage('saving');
    const samples = s.acc?.samples ?? emptySamples();
    const mode = s.faceOnly ? 'face' : 'cardio';
    app.endSource();
    try {
      const windows = buildCueWindows(R.visits, R.endT, R.cues.length);
      const result = scoreRun({ cues: R.cues, windows, samples, baseline: s.baseline, mode });
      const run = await app.store.saveRun({
        scriptId: params.scriptId, createdAt: Date.now(), sim: app.mode === 'sim', cues: R.cues, visits: R.visits,
        endT: R.endT, phases: s.phases, baseline: s.baseline, samples, result,
      });
      if (!R.alive) return;
      app.lastReview = run.id;
      app.go('review', { runId: run.id });
    } catch (err) {
      showError({ text: `The run could not be saved: ${err.message}` });
    }
  };

  const hold = () => {
    r.current.endT = Date.now();
    clearInterval(r.current.clock);
    setStage('hold');
  };

  const step = (dir) => {
    const R = r.current;
    if (R.stage !== 'run') return;
    if (dir < 0) { if (R.idx > 0) show(R.idx - 1); return; }
    if (R.idx + 1 < R.cues.length) show(R.idx + 1);
    else hold();
  };

  const end = () => {
    const R = r.current;
    if (R.stage === 'run') {
      if (cuesCompleted(R.visits) >= 1) return hold();
      app.flash = 'Rehearsal ended before the first cue was finished, so nothing was saved.';
      return app.go('scripts');
    }
    if (R.stage === 'hold') return finish();
    if (R.stage === 'warmup' || R.stage === 'loading') {
      app.flash = 'Rehearsal stopped. Nothing was saved.';
      app.go('scripts');
    }
  };

  // Listeners are bound once; they call through this ref so they always see the latest closures.
  const act = useRef(null);
  act.current = { step, end, showError };

  useEffect(() => {
    const R = r.current;
    R.alive = true;
    const attach = () => {
      s.view = {
        quality: setQuality,
        samples: () => setPulse(s.lastPulse),
        error: (err) => act.current.showError(err),
      };
    };
    (async () => {
      const script = await app.store.getScript(params.scriptId).catch(() => null);
      if (!R.alive) return;
      const list = splitScript(script?.text);
      if (!list.length || !s.baseline) return app.go('scripts');
      R.cues = list;
      setCues(list);
      if (params.warmup) {
        const src = app.newSource();
        attach();
        Promise.resolve(src.start()).catch((err) => {
          if (s.source === src) act.current.showError(describeError(err, { faceOnly: s.faceOnly }));
        });
        setStage('warmup');
      } else if (!s.source) {
        app.go('calibrate', { scriptId: params.scriptId });
      } else {
        attach();
        begin();
      }
    })();
    const onKey = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('[role="alertdialog"]')) return;
      // Space on a focused control presses that control, not the next cue.
      if (e.key === ' ' && e.target instanceof Element && e.target.closest('button,input,textarea,[role="switch"],[role="checkbox"]')) return;
      if (e.key === 'Escape') { e.preventDefault(); act.current.end(); }
      else if (NEXT_KEYS.has(e.key)) { e.preventDefault(); act.current.step(1); }
      else if (PREV_KEYS.has(e.key)) { e.preventDefault(); act.current.step(-1); }
    };
    addEventListener('keydown', onKey);
    return () => { R.alive = false; clearInterval(R.clock); removeEventListener('keydown', onKey); };
    // Runs once per screen; app.go remounts the screen with a new key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (stage !== 'run') return undefined;
    nextBtn.current?.focus({ preventScroll: true });
    if (reducedMotion() || !cueRef.current) return undefined;
    const a = cueRef.current.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    return () => a.cancel();
  }, [stage, idx]);

  useEffect(() => { if (stage === 'error') backBtn.current?.focus(); }, [stage]);

  const n = cues.length;
  const isLast = idx === n - 1;
  const showPulse = settings?.showLivePulse;
  const pulseText = s.faceOnly ? 'Pulse not measured' : Number.isFinite(pulse) ? `${Math.round(pulse)} bpm` : 'Pulse settling';
  const cameraOn = stage !== 'error' && stage !== 'saving';

  let main;
  if (stage === 'run') {
    main = (
      <VStack gap={5}>
        <Card padding={8} style={{ borderInlineStart: 'var(--spacing-1) solid var(--color-accent)' }}>
          <VStack gap={6}>
            {idx > 0 && <Text color="secondary" maxLines={2}>{cues[idx - 1]}</Text>}
            <HStack gap={6} vAlign="start">
              <Text type="code" size="2xl" color="accent" hasTabularNumbers aria-hidden="true">{String(idx + 1).padStart(2, '0')}</Text>
              <VStack gap={3} ref={cueRef} aria-live="polite">
                <Text type="label" color="secondary">{`Cue ${idx + 1} of ${n}`}</Text>
                <Heading level={2} type="display-2" textWrap="pretty">{cues[idx]}</Heading>
              </VStack>
            </HStack>
            <VStack gap={1}>
              <Text type="label" color="secondary">Next</Text>
              <Text type="large" color="secondary" maxLines={2}>{cues[idx + 1] ?? 'Last cue. Next ends the run.'}</Text>
            </VStack>
          </VStack>
        </Card>
        <HStack justify="between" vAlign="center" wrap="wrap" gap={3}>
          <Button label="Previous" variant="ghost" isDisabled={idx === 0} onClick={() => step(-1)} />
          <Text type="supporting" color="secondary">
            <Kbd keys="Space" />, <Kbd keys="→" /> or <Kbd keys="PageDown" />: next. <Kbd keys="←" /> or <Kbd keys="PageUp" />: back. <Kbd keys="Esc" />: end.
          </Text>
          <Button ref={nextBtn} label={isLast ? 'Finish' : 'Next cue'} variant="primary" onClick={() => step(1)} />
        </HStack>
      </VStack>
    );
  } else if (stage === 'warmup') {
    main = (
      <Notice title="Warming up">
        <Text>Hold still while the pulse reading settles. Your calibration from earlier is reused.</Text>
        <Countdown seconds={WARMUP_S} label="warming up" onDone={begin} />
        <Text type="supporting" color="secondary">Press Esc to stop.</Text>
      </Notice>
    );
  } else if (stage === 'hold') {
    main = (
      <Notice title="Hold still">
        <Text>The pulse reading trails your speech, so stay in view for a few more seconds.</Text>
        <Countdown seconds={HOLD_S} label="holding" onDone={finish} />
        <Button label="Finish now" variant="secondary" onClick={finish} />
      </Notice>
    );
  } else if (stage === 'saving') {
    main = <Notice title="Lighting your script…"><Spinner size="xl" aria-label="Saving the run" /></Notice>;
  } else if (stage === 'error') {
    main = (
      <Notice title="The rehearsal stopped">
        <Banner status="error" title={error?.text ?? 'The camera stopped.'} />
        <Button ref={backBtn} label="Back to scripts" variant="primary" onClick={() => app.go('scripts')} />
      </Notice>
    );
  } else {
    main = <Notice title="Setting the stage"><Spinner size="xl" aria-label="Loading the script" /></Notice>;
  }

  return (
    <Layout height="fill" contentWidth={1200} content={
      <LayoutContent padding={8}>
        <VStack gap={5}>
          <ScreenTitle isHidden>Rehearse</ScreenTitle>
          <HStack justify="between" vAlign="center" wrap="wrap" gap={3}>
            <HStack gap={3} vAlign="center">
              <Token label={!cameraOn ? 'Camera off' : app.mode === 'sim' ? 'Camera off (simulated)' : 'Camera on'} color={cameraOn && app.mode !== 'sim' ? 'red' : 'gray'} size="sm" />
              <VStack role="status" gap={0}><QualityDot code={cameraOn ? quality : null} /></VStack>
            </HStack>
            <Text type="code" hasTabularNumbers aria-label={`Elapsed ${clock(elapsed)}`}>{clock(elapsed)}</Text>
            <HStack gap={2} vAlign="center">
              {showPulse && <Text type="code" hasTabularNumbers>{pulseText}</Text>}
              <Button label={showPulse ? 'Hide live pulse' : 'Show live pulse'} variant="ghost" size="sm" aria-pressed={!!showPulse}
                onClick={() => app.setSetting('showLivePulse', !showPulse)} />
              <Button label="End (Esc)" variant="secondary" size="sm" onClick={end} />
            </HStack>
          </HStack>
          {n > 0 && (stage === 'run' || stage === 'hold') && (
            <ProgressBar label="Cues shown" value={stage === 'hold' ? n : idx} max={n} isLabelHidden />
          )}
          <StackItem>{main}</StackItem>
        </VStack>
      </LayoutContent>
    } />
  );
}
