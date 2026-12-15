// First-run consent: what the camera is for, what is kept, what is sent.
import { useState } from 'react';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { VStack } from '@astryxdesign/core/Stack';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Switch } from '@astryxdesign/core/Switch';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { Button } from '@astryxdesign/core/Button';
import { Banner } from '@astryxdesign/core/Banner';
import { Divider } from '@astryxdesign/core/Divider';
import { ScreenTitle } from '../parts.jsx';
import curtain from '../art/curtain.jpg';

export const INSIGHT_TEXT = 'While your pulse is measured, the SmartSpectra SDK may send summary numbers (pulse rate and heart rate variability; no video, pictures or sound) to Presage’s insight service on its own, about once a minute. Presage’s documentation says this needs breathing measurement too, which StageFright never turns on, but StageFright cannot switch it off directly. It never asks for these insights and drops any reply unread; the Privacy screen counts them. In blinks-and-expressions-only mode no pulse is measured.';
export const DISCLAIMER = 'Rehearsal feedback only. Not a medical device; it does not diagnose or treat anything.';

function Block({ title, children }) {
  return (
    <VStack gap={2}>
      <Heading level={2}>{title}</Heading>
      {children}
    </VStack>
  );
}

export default function Consent({ app, settings }) {
  const [telemetry, setTelemetry] = useState(!!settings.telemetry);
  const [agreed, setAgreed] = useState(false);
  const agree = () => {
    app.setSetting('telemetry', telemetry);
    app.setSetting('consentAt', Date.now());
    app.go('scripts');
  };
  return (
    <Layout height="fill" contentWidth={720} content={
      <LayoutContent padding={8}>
        <VStack gap={6}>
          <img src={curtain} alt="" width="1440" height="480"
            style={{ width: '100%', height: 'auto', borderRadius: 'var(--radius-container)', display: 'block' }} />
          <VStack gap={3}>
            <ScreenTitle>Before the curtain goes up</ScreenTitle>
            <Text type="large" color="secondary">
              StageFright runs your talk on a teleprompter and shows which lines warmed you up, measured against your own speaking baseline. Here is what that involves.
            </Text>
          </VStack>
          <Block title="What the camera is for">
            <Text>While you calibrate and rehearse, the camera watches your face so the Presage SmartSpectra SDK can read your pulse, blinks and facial expressions. Nothing is recorded: no video, pictures or sound are kept.</Text>
          </Block>
          <Block title="What is worked out">
            <Text>Your pulse rate, how often you blink and how tense your expressions look, each compared with your own baseline from reading a neutral passage aloud. The result is your script lit line by line.</Text>
          </Block>
          <Block title="What is kept">
            <Text>Your scripts and, for each rehearsal, the cue timings and those readings. They stay on this computer only, until you delete them on the Privacy screen.</Text>
          </Block>
          <Block title="What is sent">
            <Text>Presage checks the app’s API key when the camera starts.</Text>
            <Text>{INSIGHT_TEXT}</Text>
            <Text>SDK usage statistics, only if you switch them on below.</Text>
            {app.mode === 'sim' && <Text color="accent">Right now StageFright runs on simulated signals, so nothing is sent to Presage.</Text>}
          </Block>
          <Banner status="warning" title={DISCLAIMER} />
          <Card padding={5}>
            <VStack gap={4}>
              <Switch label="Share SDK usage statistics with Presage" value={telemetry} onChange={setTelemetry}
                description="Off unless you switch it on. You can change it later on the Privacy screen." />
              <Divider />
              <CheckboxInput label="I am the person in front of the camera and I agree" value={agreed} onChange={setAgreed} />
              <Button label="Agree and continue" variant="primary" size="lg" isDisabled={!agreed} onClick={agree} />
            </VStack>
          </Card>
        </VStack>
      </LayoutContent>
    } />
  );
}
