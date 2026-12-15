// StageFright renderer: theme, shell, router and the camera session shared by the screens.
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import '@fontsource/atkinson-hyperlegible-next/400.css';
import '@fontsource/atkinson-hyperlegible-next/700.css';
import '@fontsource-variable/fraunces';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Theme } from '@astryxdesign/core/theme';
import { AppShell } from '@astryxdesign/core/AppShell';
import { SideNav, SideNavHeading, SideNavItem, SideNavSection } from '@astryxdesign/core/SideNav';
import { NavIcon } from '@astryxdesign/core/NavIcon';
import { Icon } from '@astryxdesign/core/Icon';
import { Banner } from '@astryxdesign/core/Banner';
import { Text } from '@astryxdesign/core/Text';
import { Lightbulb, ScrollText, Mic, Activity, Shield } from 'lucide-react';
import { themes, defaultThemeSlug, themeModes } from '../astryx-themes.js';
import { createSource } from '../capture/source.js';
import { createAccumulator } from '../capture/normalize.js';
import * as store from './store.js';
import Consent from './screens/Consent.jsx';
import Scripts from './screens/Scripts.jsx';
import Calibrate from './screens/Calibrate.jsx';
import Rehearse from './screens/Rehearse.jsx';
import Review from './screens/Review.jsx';
import Privacy from './screens/Privacy.jsx';

const SCREENS = { consent: Consent, scripts: Scripts, calibrate: Calibrate, rehearse: Rehearse, review: Review, privacy: Privacy };
const TITLES = { consent: 'Before the curtain', scripts: 'Scripts', calibrate: 'Calibrate', rehearse: 'Rehearse', review: 'Composure heatmap', privacy: 'Privacy' };
const REUSE_BASELINE_MS = 20 * 60 * 1000;
const MODE = new URLSearchParams(location.search).get('mode') === 'live' ? 'live' : 'sim';

function useApp() {
  const [route, setRoute] = useState(null);
  const [settings, setSettings] = useState(null);
  const ref = useRef(null);
  if (!ref.current) {
    const app = {
      mode: MODE, store, settings: store.settings, insightsDropped: 0, flash: null,
      session: { source: null, acc: null, faceOnly: false, stream: null, quality: null, lastPulse: null, baseline: null, phases: null, calibratedAt: 0, view: {} },
      lastReview: null,
    };
    app.endSource = () => {
      const s = app.session; const src = s.source;
      s.source = null; s.stream = null;
      if (src) Promise.resolve(src.stop()).catch(() => {}).finally(() => src.destroy());
    };
    app.newSource = () => {
      app.endSource();
      const s = app.session;
      const faceOnly = !!app.cfg.faceOnly;
      const src = createSource({ mode: MODE, faceOnly, telemetry: !!app.cfg.telemetry });
      Object.assign(s, { source: src, acc: createAccumulator(), faceOnly, stream: null, quality: null, lastPulse: null });
      const current = (fn) => (...a) => { if (s.source === src) fn(...a); };
      src.on('samples', current((part) => {
        s.acc.add(part);
        const p = part.pulse?.filter((x) => x.stable).at(-1);
        if (p) s.lastPulse = p.bpm;
        s.view.samples?.(part);
      }));
      src.on('stream', current((st) => { s.stream = st; s.view.stream?.(st); }));
      src.on('quality', current((q) => { s.quality = q; s.view.quality?.(q); }));
      src.on('error', current((err) => { app.endSource(); s.view.error?.(err); }));
      src.on('insightDropped', () => { app.insightsDropped += 1; });
      return src;
    };
    app.setSetting = (key, value) => {
      store.settings.set(key, value);
      app.cfg = { ...app.cfg, [key]: value };
      setSettings(app.cfg);
    };
    app.go = (name, params = {}, { keepSource = false } = {}) => {
      app.session.view = {};
      if (!keepSource) app.endSource();
      const target = !app.cfg?.consentAt ? 'consent' : name;
      document.title = `${TITLES[target]}: StageFright`;
      setRoute({ name: target, params, key: Date.now() });
    };
    app.startRehearsal = (scriptId) => {
      const s = app.session;
      const fresh = s.baseline && Date.now() - s.calibratedAt < REUSE_BASELINE_MS && s.faceOnly === !!app.cfg.faceOnly;
      if (fresh) app.go('rehearse', { scriptId, warmup: true });
      else app.go('calibrate', { scriptId });
    };
    app.takeFlash = () => { const f = app.flash; app.flash = null; return f; };
    ref.current = app;
  }
  const app = ref.current;
  useEffect(() => {
    app.loadCfg = () => {
      const keys = ['consentAt', 'telemetry', 'showLivePulse', 'faceOnly'];
      app.cfg = Object.fromEntries(keys.map((k) => [k, store.settings.get(k)]));
      setSettings(app.cfg);
    };
    app.loadCfg();
    app.go('scripts');
    const stop = () => app.endSource();
    addEventListener('beforeunload', stop);
    return () => removeEventListener('beforeunload', stop);
  }, [app]);
  return { app, route, settings };
}

const NAV = [
  { name: 'scripts', label: 'Scripts', icon: ScrollText },
  { name: 'calibrate', label: 'Rehearse', icon: Mic },
  { name: 'review', label: 'Review', icon: Activity },
  { name: 'privacy', label: 'Privacy', icon: Shield },
];

function App() {
  const { app, route, settings } = useApp();
  const Screen = route && SCREENS[route.name];
  const isConsent = route?.name === 'consent';
  const navTarget = useMemo(() => ({
    scripts: () => app.go('scripts'),
    calibrate: () => app.go('scripts'),
    review: () => (app.lastReview ? app.go('review', { runId: app.lastReview }) : app.go('scripts')),
    privacy: () => app.go('privacy'),
  }), [app]);
  if (!Screen || !settings) return null;
  const current = route.name === 'rehearse' ? 'calibrate' : route.name; // Rehearse item covers calibrate + rehearse
  return (
    <AppShell
      contentPadding={0}
      banner={MODE === 'sim' ? (
        <Banner status="info" title="Simulated mode"
          description="No API key is set, so StageFright runs on simulated signals. The camera stays off and nothing is sent to Presage." />
      ) : undefined}
      sideNav={isConsent ? undefined : (
        <SideNav
          header={<SideNavHeading heading="StageFright" subheading="Rehearsal studio" icon={<NavIcon icon={<Icon icon={Lightbulb} size="sm" />} />} />}
          footer={<Text type="supporting" color="secondary">Rehearsal feedback only. Not a medical device; it does not diagnose or treat anything.</Text>}>
          <SideNavSection title="Studio" isHeaderHidden>
            {NAV.map((n) => (
              <SideNavItem key={n.name} label={n.label} icon={n.icon} isSelected={current === n.name}
                isDisabled={n.name === 'calibrate' || (n.name === 'review' && !app.lastReview)}
                onClick={navTarget[n.name]} />
            ))}
          </SideNavSection>
        </SideNav>
      )}>
      <Screen key={route.key} app={app} params={route.params} settings={settings} />
    </AppShell>
  );
}

const theme = themes[defaultThemeSlug];
createRoot(document.querySelector('#app')).render(
  <StrictMode>
    <Theme theme={theme} mode={themeModes[defaultThemeSlug] ?? 'dark'}>
      <App />
    </Theme>
  </StrictMode>,
);
