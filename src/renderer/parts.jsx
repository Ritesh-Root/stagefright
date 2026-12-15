// Shared stage pieces: gel swatches, countdown ring, cue light and the countdown hook.
import { useEffect, useRef, useState } from 'react';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Heading } from '@astryxdesign/core/Heading';
import { VisuallyHidden } from '@astryxdesign/core/VisuallyHidden';
import { levelLabel } from './format.js';

export const GEL = {
  green: 'var(--color-success)',
  amber: 'var(--color-warning)',
  red: 'var(--color-error)',
  unlit: 'var(--color-border-emphasized)',
};

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Swatch plus words, so level never rests on colour alone.
export function Gel({ level, count, size = 'md' }) {
  const key = level ?? 'unlit';
  const side = size === 'sm' ? 'var(--spacing-2)' : 'var(--spacing-3)';
  const label = levelLabel(level);
  return (
    <HStack gap={1.5} vAlign="center">
      <svg aria-hidden="true" viewBox="0 0 10 10" style={{ width: side, height: side, flex: 'none' }}>
        <rect width="10" height="10" rx="1.5" fill={GEL[key]} />
      </svg>
      <Text type={size === 'sm' ? 'supporting' : 'body'}>{count == null ? label : `${count} ${label}`}</Text>
    </HStack>
  );
}

// Wall-clock countdown; ticks once per whole second left, calls onDone at zero.
export function useCountdown(seconds, onDone, isRunning = true) {
  const [left, setLeft] = useState(seconds);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!isRunning) return undefined;
    const end = Date.now() + seconds * 1000;
    setLeft(seconds);
    let last = seconds;
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      if (s !== last) { last = s; setLeft(s); }
      if (s === 0) { clearInterval(id); done.current?.(); }
    }, 200);
    return () => clearInterval(id);
  }, [seconds, isRunning]);
  return left;
}

const R = 54;
const C = 2 * Math.PI * R;

// Countdown ring; the arc breathes slowly unless reduced motion is on.
export function Ring({ left, total, label }) {
  const arc = useRef(null);
  useEffect(() => {
    if (reducedMotion() || !arc.current) return undefined;
    const a = arc.current.animate([{ opacity: 1 }, { opacity: 0.55 }, { opacity: 1 }], { duration: 5000, iterations: Infinity, easing: 'ease-in-out' });
    return () => a.cancel();
  }, []);
  return (
    <svg role="timer" aria-label={`${left} seconds left${label ? `, ${label}` : ''}`} viewBox="0 0 120 120"
      style={{ width: 'calc(var(--spacing-12) * 3)', height: 'calc(var(--spacing-12) * 3)' }}>
      <circle cx="60" cy="60" r={R} fill="none" stroke="var(--color-border)" strokeWidth="4" />
      <circle ref={arc} cx="60" cy="60" r={R} fill="none" stroke="var(--color-accent)" strokeWidth="4" strokeLinecap="round"
        strokeDasharray={C} strokeDashoffset={C * (1 - left / total)} transform="rotate(-90 60 60)"
        style={{ transition: reducedMotion() ? 'none' : 'stroke-dashoffset var(--duration-slow) linear' }} />
      <text x="60" y="68" textAnchor="middle" fill="var(--color-text-primary)"
        style={{ font: '500 var(--font-size-3xl) var(--font-family-code)' }}>{left}</text>
    </svg>
  );
}

// Stage manager's cue light: amber on standby, green blink on GO.
export function CueLight({ state }) {
  const lamp = useRef(null);
  useEffect(() => {
    if (state !== 'go' || reducedMotion() || !lamp.current) return undefined;
    const a = lamp.current.animate([{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }], { duration: 400, iterations: 3 });
    return () => a.cancel();
  }, [state]);
  const isGo = state === 'go';
  return (
    <HStack gap={3} vAlign="center">
      <svg aria-hidden="true" viewBox="0 0 40 40" style={{ width: 'var(--spacing-10)', height: 'var(--spacing-10)', flex: 'none' }}>
        <circle cx="20" cy="20" r="18" fill="var(--color-background-muted)" stroke="var(--color-border-emphasized)" strokeWidth="2" />
        <circle ref={lamp} cx="20" cy="20" r="12" fill={isGo ? 'var(--color-success)' : 'var(--color-accent)'} />
      </svg>
      <VStack gap={0}>
        <Text type="label" color="secondary">Cue light</Text>
        <Heading level={3}>{isGo ? 'GO' : 'Standby'}</Heading>
      </VStack>
    </HStack>
  );
}

// Page heading that takes focus when its screen opens, so screen readers land on it.
export function ScreenTitle({ children, isHidden = false }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  const h = <Heading level={1} ref={ref} tabIndex={-1} style={{ outline: 'none' }}>{children}</Heading>;
  return isHidden ? <VisuallyHidden>{h}</VisuallyHidden> : h;
}
