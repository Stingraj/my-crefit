import { useState } from 'react';
import { View } from 'react-native';

import { useSetting } from '@/db/settings';
import { space } from '@/design/tokens';
import { Choice, Text } from '@/design/ui';
import { aiReady } from '@/lib/ai';
import { confirm } from '@/lib/confirm';
import { useAccount } from '@/sync/account';

/** Whether answers come from fixed rules or from the AI, in the chat and when talking. */
export function AiChoice({ name }: { name: string }) {
  const [ai, setAi] = useSetting('ai_coach', false);
  const [asking, setAsking] = useState<'idle' | 'busy' | 'missing'>('idle');
  const signedIn = !!useAccount().email;
  const turnAi = async (on: boolean) => {
    if (!on) { setAi(false); setAsking('idle'); return; }
    if (!await confirm('Turn on AI answers?', 'When you ask something, typed or spoken, your question and your last messages are sent to Anthropic’s Claude to write the answer. So is what Mo knows about you: goals, experience, equipment, training, record book, challenges, food and budget, water, sleep, weight, health and pain. Your name and email are not sent. Your chat stays in your account.', 'Turn on')) return;
    setAsking('busy');
    const ready = await aiReady();
    setAsking(ready ? 'idle' : 'missing');
    if (ready) setAi(true);
  };
  return (
    <View style={{ gap: space.s }}>
      <Text kind="strong">How should {name} answer?</Text>
      {signedIn ? <Choice options={[{ value: 'rules', label: 'Fixed rules', detail: 'From your own records. Works offline, and nothing is sent anywhere.' }, { value: 'ai', label: 'With AI', detail: 'Talk about anything. Up to 40 typed and 150 spoken questions a day. Your records are sent to Claude.' }]} selected={[ai ? 'ai' : 'rules']} onToggle={(v) => void turnAi(v === 'ai')} />
        : <Text tone="soft">Fixed rules, from your own records. AI answers need an account.</Text>}
      {asking === 'busy' ? <Text kind="small" tone="soft" accessibilityLiveRegion="polite">Checking the server…</Text> : asking === 'missing' ? <Text kind="small" tone="error" accessibilityLiveRegion="polite">AI answers couldn’t be reached. The server may not be set up for them yet, or you’re offline.</Text> : null}
    </View>
  );
}
