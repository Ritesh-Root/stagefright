// Privacy: what is stored, what is sent, and delete controls for every saved item.
import { useCallback, useEffect, useState } from 'react';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { HStack, VStack, StackItem } from '@astryxdesign/core/Stack';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Switch } from '@astryxdesign/core/Switch';
import { Banner } from '@astryxdesign/core/Banner';
import { List, ListItem } from '@astryxdesign/core/List';
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Token } from '@astryxdesign/core/Token';
import { INSIGHT_TEXT, DISCLAIMER } from './Consent.jsx';
import { ScreenTitle } from '../parts.jsx';
import { shortDate } from '../format.js';

const STORED = [
  'Your scripts: title and text.',
  'For each run: when each cue was shown, the calibration timings, your baseline, the pulse, blink and expression readings, and the cue sheet results.',
  'Settings: when you agreed, the usage statistics switch, the live pulse switch and blinks-and-expressions-only mode.',
  'Never stored: video, pictures or sound.',
];

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function Bullets({ items }) {
  return (
    <VStack gap={2} as="ul" style={{ margin: 0, paddingInlineStart: 'var(--spacing-5)' }}>
      {items.map((t) => <StackItem key={t} as="li"><Text>{t}</Text></StackItem>)}
    </VStack>
  );
}

export default function Privacy({ app, settings }) {
  const [saved, setSaved] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [status, setStatus] = useState('');
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    try {
      const scripts = await app.store.listScripts();
      const withRuns = await Promise.all(scripts.map(async (s) => ({ ...s, runs: await app.store.listRuns(s.id) })));
      setSaved(withRuns);
      setLoadError(null);
    } catch (err) {
      setLoadError(`Could not read saved data: ${err.message}`);
    }
  }, [app]);

  useEffect(() => { load(); }, [load]);

  const telemetry = !!settings?.telemetry;
  const runCount = saved?.reduce((n, s) => n + s.runs.length, 0) ?? 0;

  const ask = {
    script: (s) => setConfirm({
      title: 'Delete this script?',
      description: `“${s.title}” and its ${plural(s.runs.length, 'run')} will be removed from this computer. This cannot be undone.`,
      actionLabel: 'Delete script and runs',
      run: async () => {
        await app.store.deleteScript(s.id);
        if (s.runs.some((r) => r.id === app.lastReview)) app.lastReview = null;
        setStatus('Script and its runs deleted.');
      },
    }),
    run: (r) => setConfirm({
      title: 'Delete this run?',
      description: `The run from ${shortDate(r.createdAt)} will be removed. This cannot be undone.`,
      actionLabel: 'Delete run',
      run: async () => {
        await app.store.deleteRun(r.id);
        if (r.id === app.lastReview) app.lastReview = null;
        setStatus('Run deleted.');
      },
    }),
    all: () => setConfirm({
      title: 'Delete everything?',
      description: 'All scripts, runs and settings will be removed from this computer, and you will see the consent screen again. This cannot be undone.',
      actionLabel: 'Delete everything',
      run: async () => {
        await app.store.deleteAll();
        app.lastReview = null;
        app.session.baseline = null;
        app.loadCfg();
        app.go('consent');
        return 'left';
      },
    }),
  };

  const onConfirm = async () => {
    const c = confirm;
    setConfirm(null);
    try {
      if ((await c.run()) !== 'left') await load();
    } catch (err) {
      setStatus(`Could not delete: ${err.message}`);
    }
  };

  return (
    <Layout height="fill" contentWidth={960} content={
      <LayoutContent padding={8}>
        <VStack gap={6}>
          <VStack gap={2}>
            <ScreenTitle>Privacy</ScreenTitle>
            <Text type="large" color="secondary">Everything StageFright keeps lives in this app’s local database on this computer, until you delete it here.</Text>
          </VStack>

          <Card padding={6}>
            <VStack gap={3}>
              <Heading level={2}>What is stored</Heading>
              <Bullets items={STORED} />
            </VStack>
          </Card>

          <Card padding={6}>
            <VStack gap={3}>
              <Heading level={2}>What is sent</Heading>
              <Text>{app.mode === 'sim' ? `Simulated mode sends nothing. ${INSIGHT_TEXT}` : INSIGHT_TEXT}</Text>
              <Text color="secondary" hasTabularNumbers>{`Insight replies received and dropped unread this session: ${app.insightsDropped}.`}</Text>
              <Switch label="Share SDK usage statistics with Presage" value={telemetry}
                onChange={(v) => app.setSetting('telemetry', v)}
                description={telemetry
                  ? 'Usage statistics will be shared from the next time the camera starts.'
                  : 'Usage statistics are off from the next time the camera starts.'} />
            </VStack>
          </Card>

          <Card padding={6}>
            <VStack gap={4}>
              <Heading level={2}>What is saved</Heading>
              {loadError && <Banner status="error" title={loadError} />}
              <VStack role="status" aria-live="polite">
                {status && <Text color="secondary">{status}</Text>}
              </VStack>
              {saved && (
                <>
                  <Text hasTabularNumbers>{`${plural(saved.length, 'script')} and ${plural(runCount, 'run')} saved on this computer.`}</Text>
                  {saved.length === 0 ? <Text color="secondary">Nothing saved.</Text> : (
                    <VStack gap={5}>
                      {saved.map((s) => (
                        <VStack key={s.id} gap={2}>
                          <HStack justify="between" vAlign="center" gap={3}>
                            <Heading level={3}>{s.title}</Heading>
                            <Button label="Delete script" variant="ghost" size="sm" onClick={() => ask.script(s)} />
                          </HStack>
                          {s.runs.length > 0 && (
                            <List hasDividers density="compact" edge="flush">
                              {s.runs.map((r) => (
                                <ListItem key={r.id} itemKey={r.id} label={shortDate(r.createdAt)}
                                  startContent={r.sim ? <Token label="Simulated" size="sm" color="gray" /> : undefined}
                                  endContent={<Button label="Delete run" variant="ghost" size="sm" onClick={() => ask.run(r)} />} />
                              ))}
                            </List>
                          )}
                        </VStack>
                      ))}
                    </VStack>
                  )}
                </>
              )}
              <HStack>
                <Button label="Delete everything" variant="destructive" onClick={ask.all} />
              </HStack>
            </VStack>
          </Card>

          <Text type="supporting" color="secondary">{DISCLAIMER}</Text>
        </VStack>

        <AlertDialog isOpen={!!confirm} onOpenChange={(open) => { if (!open) setConfirm(null); }}
          title={confirm?.title ?? ''} description={confirm?.description ?? ''}
          actionLabel={confirm?.actionLabel ?? 'Delete'} actionVariant="destructive" cancelLabel="Keep it"
          onAction={onConfirm} />
      </LayoutContent>
    } />
  );
}
