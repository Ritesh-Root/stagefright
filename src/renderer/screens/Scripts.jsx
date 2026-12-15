// Script library and editor: paste a talk, see its cue split, rehearse it.
import { useEffect, useState } from 'react';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { HStack, VStack, StackItem } from '@astryxdesign/core/Stack';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { List, ListItem } from '@astryxdesign/core/List';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Token } from '@astryxdesign/core/Token';
import { Banner } from '@astryxdesign/core/Banner';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Icon } from '@astryxdesign/core/Icon';
import { Plus, Play, PencilLine } from 'lucide-react';
import { Gel, ScreenTitle } from '../parts.jsx';
import { scriptCheck, countsOf, shortDate } from '../format.js';
import desk from '../art/desk.jpg';


function RunRow({ run, onOpen }) {
  const counts = countsOf(run.result);
  return (
    <ListItem onClick={onOpen} label={shortDate(run.createdAt)}
      startContent={run.sim ? <Token label="Simulated" size="sm" color="gray" /> : undefined}
      endContent={
        <HStack gap={3} wrap="wrap">
          {['red', 'amber', 'green', 'unlit'].filter((k) => counts[k]).map((k) => <Gel key={k} level={k} count={counts[k]} size="sm" />)}
        </HStack>
      } />
  );
}

function ScriptBlock({ app, script, runs, onEdit }) {
  const n = scriptCheck(script.text).cues.length;
  return (
    <List hasDividers density="compact" header={
      <HStack gap={3} vAlign="center" justify="between" wrap="wrap">
        <VStack gap={0.5}>
          <Heading level={3}>{script.title}</Heading>
          <Text type="supporting" color="secondary">{`${n === 1 ? '1 cue' : `${n} cues`}, ${runs.length === 1 ? '1 run' : `${runs.length} runs`}`}</Text>
        </VStack>
        <HStack gap={2}>
          <Button label="Rehearse" variant="primary" size="sm" icon={<Icon icon={Play} />} onClick={() => app.startRehearsal(script.id)} />
          <Button label="Edit" variant="secondary" size="sm" icon={<Icon icon={PencilLine} />} onClick={() => onEdit(script)} />
        </HStack>
      </HStack>
    }>
      {runs.map((r) => (
        <RunRow key={r.id} run={r} onOpen={() => { app.lastReview = r.id; app.go('review', { runId: r.id }); }} />
      ))}
    </List>
  );
}

function Editor({ app, draft, setDraft, onSaved }) {
  const check = scriptCheck(draft.text);
  // Id of the script just saved; the note hides on edit or when another draft opens.
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState(null);
  const save = async () => {
    try {
      const s = await app.store.saveScript({ id: draft.id, title: draft.title.trim() || check.cues[0].slice(0, 60), text: draft.text });
      setDraft({ id: s.id, title: s.title, text: s.text });
      setSaved(s.id);
      setError(null);
      onSaved();
      return s;
    } catch {
      setError('The script could not be saved. Try again; if it keeps failing, restart StageFright.');
      return null;
    }
  };
  return (
    <Card padding={5}>
      <VStack gap={4}>
        <Heading level={2}>{draft.id ? 'Edit script' : 'New script'}</Heading>
        <TextInput label="Title" value={draft.title} placeholder="For example: Conference keynote"
          onChange={(v) => { setSaved(null); setDraft({ ...draft, title: v.slice(0, 120) }); }} />
        <TextArea label="Script" rows={10} value={draft.text}
          placeholder="Paste your talk here. Each line becomes a cue; long lines are split at the ends of sentences."
          onChange={(v) => { setSaved(null); setDraft({ ...draft, text: v }); }} />
        <VStack gap={2}>
          <HStack gap={2} vAlign="center" justify="between">
            <Text type="label">Cue split</Text>
            <Text type="supporting" color={check.ok ? 'secondary' : 'accent'} hasTabularNumbers>{check.message}</Text>
          </HStack>
          {check.ok && (
            <VStack isScrollable style={{ maxHeight: 'calc(var(--spacing-12) * 5)' }}>
              <List density="compact" hasDividers>
                {check.cues.map((c, i) => (
                  <ListItem key={i} align="first-line" startContent={<Text type="code" size="sm" color="secondary">{String(i + 1).padStart(2, '0')}</Text>}
                    label={<Text type="supporting">{c}</Text>} />
                ))}
              </List>
            </VStack>
          )}
        </VStack>
        <HStack gap={2} vAlign="center" wrap="wrap">
          <Button label="Rehearse this script" variant="primary" icon={<Icon icon={Play} />} isDisabled={!check.ok}
            onClick={async () => { const s = await save(); if (s) app.startRehearsal(s.id); }} />
          <Button label="Save script" variant="secondary" isDisabled={!check.ok} onClick={save} />
          {saved != null && saved === draft.id && <Text type="supporting" color="secondary" role="status">Saved.</Text>}
        </HStack>
        {error && <Banner status="error" title={error} />}
      </VStack>
    </Card>
  );
}

const BLANK = { id: null, title: '', text: '' };

export default function Scripts({ app }) {
  const [flash] = useState(() => app.takeFlash());
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [draft, setDraft] = useState(BLANK);
  const load = async () => {
    try {
      const scripts = await app.store.listScripts();
      setItems(await Promise.all(scripts.map(async (s) => ({ script: s, runs: await app.store.listRuns(s.id) }))));
    } catch (err) {
      setError(`Could not read saved scripts: ${err.message}`);
    }
  };
  useEffect(() => { load(); }, []);
  return (
    <Layout height="fill" contentWidth={1120} content={
      <LayoutContent padding={8}>
        <VStack gap={6}>
          <VStack gap={2}>
            <ScreenTitle>Scripts</ScreenTitle>
            <Text type="large" color="secondary">Paste a talk, rehearse it on the teleprompter, then see which lines ran warm.</Text>
          </VStack>
          {flash && <Banner status="info" title={flash} />}
          {error && <Banner status="error" title={error} />}
          <HStack gap={6} vAlign="start" wrap="wrap">
            <StackItem size="fill" style={{ flexBasis: 'calc(var(--spacing-12) * 7)' }}>
              <VStack gap={5}>
                <HStack justify="between" vAlign="center">
                  <Heading level={2}>Your scripts</Heading>
                  <Button label="New script" variant="ghost" icon={<Icon icon={Plus} />} onClick={() => setDraft(BLANK)} />
                </HStack>
                {items && !items.length && (
                  <EmptyState title="No scripts yet" description="No scripts yet. Paste your talk on the right, then rehearse it."
                    icon={<img src={desk} alt="" width="1024" height="768" style={{ width: '100%', maxWidth: 'calc(var(--spacing-12) * 6)', height: 'auto', borderRadius: 'var(--radius-container)' }} />} />
                )}
                {items?.map(({ script, runs }) => (
                  <ScriptBlock key={script.id} app={app} script={script} runs={runs}
                    onEdit={(s) => setDraft({ id: s.id, title: s.title, text: s.text })} />
                ))}
              </VStack>
            </StackItem>
            <StackItem size="fill" style={{ flexBasis: 'calc(var(--spacing-12) * 8)' }}>
              <Editor app={app} draft={draft} setDraft={setDraft} onSaved={load} />
            </StackItem>
          </HStack>
        </VStack>
      </LayoutContent>
    } />
  );
}
