// Calibrate: find your light, rest 60 s, read a passage aloud 45 s, then hand the warm camera to Rehearse.
import { useEffect, useRef, useState } from 'react';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { HStack, VStack, StackItem } from '@astryxdesign/core/Stack';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Banner } from '@astryxdesign/core/Banner';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Token } from '@astryxdesign/core/Token';
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList';
import { QUALITY_TEXT, describeError } from '../../capture/errors.js';
import { computeBaseline } from '../../scoring/score.js';
import { bpm } from '../format.js';
import { CueLight, Ring, ScreenTitle, reducedMotion, useCountdown } from '../parts.jsx';

const REST_S = 60;
const SPEAK_S = 45;

// Original neutral passage, about 45 seconds read aloud at presenting pace.
const PASSAGE = [
  'The ferry leaves the harbour at nine each morning. It crosses a wide grey bay, passes a small lighthouse and docks beside a market that opens early.',
  'Most passengers bring a coffee and stand at the rail. Gulls follow the boat for the first few minutes, then give up and turn back.',
  'On calm days you can see the hills on the far shore, green in spring and brown by late summer. The crossing takes about forty minutes.',
  'Some people read, some sleep, and a few count the buoys as they pass. When the engine slows, everyone gathers their bags and waits by the ramp.',
];

export const qualityText = (code) => (code == null ? 'Checking the picture' : QUALITY_TEXT[code] ?? 'Adjusting to the picture');

export function QualityDot({ code }) {
  const variant = code === 0 ? 'success' : code == null ? 'neutral' : 'warning';
  return <StatusDot variant={variant} label={qualityText(code)} />;
}

function Passage() {
  return (
    <Card padding={6} variant="muted">
      <VStack gap={3}>
        {PASSAGE.map((p) => <Text key={p.slice(0, 12)} type="large">{p}</Text>)}
      </VStack>
    </Card>
  );
}

// Stage heading that takes focus when its step appears, so keyboard and screen reader follow along.
function StepHeading({ children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  return <Heading level={2} ref={ref} tabIndex={-1} style={{ outline: 'none' }}>{children}</Heading>;
}

function Timed({ seconds, label, onDone, children }) {
  const left = useCountdown(seconds, onDone);
  return (
    <VStack gap={4}>
      <HStack gap={6} vAlign="center" wrap="wrap">
        <Ring left={left} total={seconds} label={label} />
        <VStack gap={1}>{children}</VStack>
      </HStack>
    </VStack>
  );
}

export default function Calibrate({ app, params }) {
  const s = app.session;
  const phases = useRef({});
  const [step, setStep] = useState('framing');
  const [stream, setStream] = useState(null);
  const [quality, setQuality] = useState(null);
  const [error, setError] = useState(null);
  const [baseline, setBaseline] = useState(null);
  const [isGo, setIsGo] = useState(false);
  const video = useRef(null);
  const goTimer = useRef(0);

  const startSource = () => {
    const src = app.newSource();
    s.view = { stream: setStream, quality: setQuality, error: (err) => { setStream(null); setQuality(null); setError(err); setStep('error'); } };
    setStream(null);
    setQuality(null);
    setError(null);
    // A source replaced before start() settles (StrictMode remount, Try again) must not report.
    Promise.resolve(src.start()).catch((err) => { if (s.source === src) s.view.error?.(describeError(err, { faceOnly: s.faceOnly })); });
  };

  useEffect(() => {
    startSource();
    const onKey = (e) => {
      if (e.key !== 'Escape' || document.querySelector('[role="alertdialog"]')) return;
      e.preventDefault();
      app.flash = 'Calibration stopped. The camera is off.';
      app.go('scripts');
    };
    addEventListener('keydown', onKey);
    return () => { removeEventListener('keydown', onKey); clearTimeout(goTimer.current); };
    // Runs once per screen; the source outlives this screen only when app.go keeps it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (video.current) video.current.srcObject = stream; }, [stream]);

  const restart = (faceOnly) => { app.setSetting('faceOnly', faceOnly); startSource(); setStep('framing'); };

  const beginRest = () => {
    phases.current = { restStart: Date.now() };
    s.source?.markPhase('rest');
    setStep('rest');
  };
  const beginSpeak = () => {
    phases.current.speakStart = Date.now();
    s.source?.markPhase('speak');
    setStep('speak');
  };
  const finish = () => {
    phases.current.speakEnd = Date.now();
    const b = computeBaseline(s.acc.samples, phases.current);
    Object.assign(s, { baseline: b, phases: { ...phases.current }, calibratedAt: Date.now() });
    setBaseline(b);
    setStep('done');
  };
  const startRehearsal = () => {
    const go = () => app.go('rehearse', { scriptId: params.scriptId }, { keepSource: true });
    if (reducedMotion()) return go();
    setIsGo(true);
    goTimer.current = setTimeout(go, 900); // let the cue light turn green first
  };

  let panel;
  if (step === 'framing') {
    panel = (
      <VStack gap={4}>
        <StepHeading>Find your light</StepHeading>
        <Text>Sit where your face and shoulders are in view, with light in front of you. Then rest for a minute and read a short passage aloud. This gives StageFright your own baseline.</Text>
        {s.faceOnly && (
          <Banner status="info" title="Measuring blinks and expressions only. No pulse is read."
            endContent={<Button label="Measure pulse too" variant="secondary" size="sm" onClick={() => restart(false)} />} />
        )}
        <HStack><Button label={`Begin rest (${REST_S} s)`} variant="primary" onClick={beginRest} /></HStack>
      </VStack>
    );
  } else if (step === 'rest') {
    panel = (
      <VStack gap={4}>
        <StepHeading>Rest</StepHeading>
        <Timed seconds={REST_S} label="rest" onDone={() => { phases.current.restEnd = Date.now(); setStep('restDone'); }}>
          <Text type="large">Sit still and breathe normally.</Text>
          <Text type="supporting" color="secondary">Press Esc to stop.</Text>
        </Timed>
      </VStack>
    );
  } else if (step === 'restDone') {
    panel = (
      <VStack gap={4}>
        <StepHeading>Rest done</StepHeading>
        <Text>Next, read the passage below aloud at the volume you would use on stage, for {SPEAK_S} seconds. If you reach the end, start again from the top.</Text>
        <HStack><Button label="Start reading aloud" variant="primary" onClick={beginSpeak} /></HStack>
        <Passage />
      </VStack>
    );
  } else if (step === 'speak') {
    panel = (
      <VStack gap={4}>
        <StepHeading>Read aloud</StepHeading>
        <Timed seconds={SPEAK_S} label="reading aloud" onDone={finish}>
          <Text type="supporting" color="secondary">Press Esc to stop.</Text>
        </Timed>
        <Passage />
      </VStack>
    );
  } else if (step === 'done') {
    const noPulse = !s.faceOnly && !(baseline.speakPulse > 0);
    panel = (
      <VStack gap={5}>
        <StepHeading>Baseline set</StepHeading>
        <MetadataList columns="single">
          {!s.faceOnly && <MetadataListItem label="Resting pulse">{bpm(baseline.restPulse)}</MetadataListItem>}
          {!s.faceOnly && <MetadataListItem label="Speaking pulse">{bpm(baseline.speakPulse)}</MetadataListItem>}
          <MetadataListItem label="Blinks while speaking">
            {Number.isFinite(baseline.blinkPerMin) ? `${Math.round(baseline.blinkPerMin)} a minute` : 'no reading'}
          </MetadataListItem>
        </MetadataList>
        {noPulse && <Banner status="warning" title="No steady pulse reading came through, so this rehearsal will use blinks and expressions only." />}
        <Text>The camera stays on so the reading stays warm. On the next screen, advance with Space, Right arrow or Page Down, go back with Left arrow or Page Up, and press Esc to end.</Text>
        <HStack gap={6} vAlign="center" wrap="wrap">
          <CueLight state={isGo ? 'go' : 'standby'} />
          <Button label="Start rehearsal" variant="primary" isDisabled={isGo} onClick={startRehearsal} />
        </HStack>
      </VStack>
    );
  } else if (error?.faceOnlyHint) {
    panel = (
      <VStack gap={4}>
        <StepHeading>Pulse is not available</StepHeading>
        <Banner status="error" title={error.text} />
        <Text>You can still rehearse with blinks and expressions. Calibration starts again.</Text>
        <HStack gap={2} wrap="wrap">
          <Button label="Continue with blinks and expressions only" variant="primary" onClick={() => restart(true)} />
          <Button label="Back to scripts" variant="ghost" onClick={() => app.go('scripts')} />
        </HStack>
      </VStack>
    );
  } else {
    panel = (
      <VStack gap={4}>
        <StepHeading>The camera stopped</StepHeading>
        <Banner status="error" title={error?.text ?? 'The camera stopped.'} />
        <HStack><Button label="Back to scripts" variant="primary" onClick={() => app.go('scripts')} /></HStack>
      </VStack>
    );
  }

  const isOn = step !== 'error';
  return (
    <Layout height="fill" contentWidth={1200} content={
      <LayoutContent padding={8}>
        <VStack gap={6}>
          <VStack gap={2}>
            <ScreenTitle>Calibrate</ScreenTitle>
            <Text color="secondary">The camera reads your pulse, blinks and expressions on this computer; nothing is recorded. Press Esc to stop at any time.</Text>
          </VStack>
          <HStack gap={6} wrap="wrap" vAlign="start">
            <StackItem size="fill" style={{ flexBasis: 'calc(var(--spacing-12) * 8)' }}>
              <Card padding={4}>
                <VStack gap={3}>
                  <HStack justify="between" vAlign="center">
                    <Token label={!isOn ? 'Camera off' : app.mode === 'sim' ? 'Camera off (simulated)' : 'Camera on'} color={isOn && app.mode !== 'sim' ? 'red' : 'gray'} size="sm" />
                    <VStack role="status" gap={0}><QualityDot code={isOn ? quality : null} /></VStack>
                  </HStack>
                  {stream ? (
                    <video ref={video} muted autoPlay playsInline aria-hidden="true"
                      style={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 'var(--radius-element)', background: 'var(--color-background-muted)', transform: 'scaleX(-1)' }} />
                  ) : (
                    <VStack hAlign="center" vAlign="center"
                      style={{ aspectRatio: '16 / 9', borderRadius: 'var(--radius-element)', background: 'var(--color-background-muted)' }}>
                      <Text color="secondary">{app.mode === 'sim' ? 'No camera picture in simulated mode.' : 'Waiting for the camera…'}</Text>
                    </VStack>
                  )}
                </VStack>
              </Card>
            </StackItem>
            <StackItem size="fill" style={{ flexBasis: 'calc(var(--spacing-12) * 8)' }}>
              <Card padding={6}>
                <VStack gap={0} aria-live="polite" key={step}>{panel}</VStack>
              </Card>
            </StackItem>
          </HStack>
        </VStack>
      </LayoutContent>
    } />
  );
}
