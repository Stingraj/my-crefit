import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { DIETS, EQUIPMENT, EXPERIENCE, GOALS, labelOf, PARTS } from '@/components/questions';
import { Waiting } from '@/components/State';
import { getRepo, useRepo } from '@/db';
import { useSetting } from '@/db/settings';
import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { Button, Card, Choice, goBack, Row, Screen, Section, Text } from '@/design/ui';
import { FOOD_GOALS } from '@/domain/food';
import type { ReminderKind, ReminderSettings } from '@/domain/reminders';
import { sayLength, sayTime } from '@/domain/sleep';
import { aiReady } from '@/lib/ai';
import { confirm } from '@/lib/confirm';
import { shareExport } from '@/lib/export';
import { canRemind } from '@/lib/reminders';
import { MoFace } from '@/mo/Mo';
import { useAccount } from '@/sync/account';

const LOOKS = [{ value: 'system', label: 'Same as my phone' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }];
const REMIND: [ReminderKind, string][] = [['train', 'Training'], ['challenge', 'Challenge'], ['water', 'Water'], ['bed', 'Bedtime']];
const list = (items: string[], none: string) => items.join(', ') || none;

export default function ProfileScreen() {
  const theme = useTheme();
  const { data, error, retry } = useRepo(async (repo) => ({ profile: await repo.profile(), weight: (await repo.weights()).at(-1) ?? null }));
  const profile = data?.profile;
  const [ai, setAi] = useSetting('ai_coach', false);
  const [reminders] = useSetting<ReminderSettings | null>('reminders', null);
  const [asking, setAsking] = useState<'idle' | 'busy' | 'missing'>('idle');
  const account = useAccount();
  const [look, setLook] = useSetting('appearance', 'system');
  const [exporting, setExporting] = useState<'idle' | 'busy' | 'failed'>('idle');
  if (!profile) return <Waiting error={error} retry={retry} />;

  const on = reminders ? REMIND.filter(([k]) => reminders[k].on).map(([, name]) => name) : [];
  const remind = !canRemind ? 'Only in the app on your phone' : on.length ? on.join(', ') : 'Off';
  const save = async () => {
    setExporting('busy');
    try { await shareExport(await (await getRepo()).exportAll()); setExporting('idle'); } catch { setExporting('failed'); }
  };
  const wipe = async () => {
    if (await confirm('Delete everything on this phone?', 'Your profile, training, own exercises, notes, videos, routes, food, sleep, weight, water and chat are deleted, also anything you are recording right now. There is no copy. You can export your data first, but the export has no videos.', 'Delete everything')) await account.wipePhone();
  };
  const signedIn = !!account.email;
  const turnAi = async (on: boolean) => {
    if (!on) { setAi(false); setAsking('idle'); return; }
    if (!await confirm('Turn on AI answers?', 'When you ask something, your question and your last messages are sent to Anthropic’s Claude to write the answer. So is what Mo knows about you: goals, experience, equipment, training, record book, challenges, food and budget, water, sleep, weight, health and pain. Your name and email are not sent. Your chat stays in your account.', 'Turn on')) return;
    setAsking('busy');
    const ready = await aiReady();
    setAsking(ready ? 'idle' : 'missing');
    if (ready) setAi(true);
  };

  return (
    <Screen onBack={goBack} title={profile.name}>
      <Card style={{ paddingVertical: 4 }}><Row title={signedIn ? 'Account' : 'Back up your training'} detail={signedIn ? account.email! : account.available ? 'Create an account to keep your data safe' : 'Accounts aren’t connected in this build'} onPress={() => router.push('/account')} last /></Card>

      <Section title="About you" card>
        <Row title="Name" value={profile.name} onPress={() => router.push('/profile/name')} />
        <Row title="Goals" detail={list(profile.goals.map((g) => labelOf(GOALS, g)), 'None chosen')} onPress={() => router.push('/profile/goals')} />
        <Row title="Experience" detail={labelOf(EXPERIENCE, profile.experience)} onPress={() => router.push('/profile/experience')} />
        <Row title="Training time" detail={`${profile.minutes_per_day} minutes, ${profile.days_per_week} ${profile.days_per_week === 1 ? 'day' : 'days'} a week`} onPress={() => router.push('/profile/time')} />
        <Row title="Equipment" detail={list(profile.equipment.map((e) => labelOf(EQUIPMENT, e)), 'Body only')} onPress={() => router.push('/profile/equipment')} />
        <Row title="Body and weight goal" detail={[profile.height_cm ? `${profile.height_cm} cm` : null, data!.weight ? `${data!.weight.kg} kg` : null, labelOf(FOOD_GOALS, profile.food_goal)].filter(Boolean).join(', ')} onPress={() => router.push('/profile/body')} />
        <Row title="Sleep" detail={`${sayLength(profile.sleep_goal_min)} a night, up at ${sayTime(profile.wake_time)}`} onPress={() => router.push('/sleep')} />
        <Row title="Food" detail={`${labelOf(DIETS, profile.diet)}, ${profile.food_budget_inr ? `₹${profile.food_budget_inr} a day` : 'no budget set'}`} onPress={() => router.push('/profile/food')} />
        <Row title="Water target" detail={`${profile.water_target_ml.toLocaleString('en-IN')} ml a day`} onPress={() => router.push('/profile/water')} />
        <Row title="Pain and health" detail={list([...profile.pain_areas.map((p) => labelOf(PARTS, p)), ...(profile.medical_flag ? ['Light work only'] : [])], 'Nothing marked')} onPress={() => router.push('/profile/safety')} last />
      </Section>

      <Section title="Your coach">
        <Card style={{ paddingVertical: 4 }}><Row title="Name" value={profile.coach_name} left={<MoFace size={40} background={theme.sun} />} onPress={() => router.push('/profile/coach')} /><Row title={`What ${profile.coach_name} wears`} detail="Earn new things by training" last onPress={() => router.push('/wardrobe')} /></Card>
        <View style={{ marginTop: space.m, gap: space.s }}>
          <Text kind="strong">How should {profile.coach_name} answer?</Text>
          {signedIn ? <Choice options={[{ value: 'rules', label: 'Fixed rules', detail: 'From your own records. Works offline, and nothing is sent anywhere.' }, { value: 'ai', label: 'With AI', detail: 'Freer answers, up to 40 questions a day. Your records are sent to Claude.' }]} selected={[ai ? 'ai' : 'rules']} onToggle={(v) => void turnAi(v === 'ai')} />
            : <Text tone="soft">Fixed rules, from your own records. AI answers need an account.</Text>}
          {asking === 'busy' ? <Text kind="small" tone="soft" accessibilityLiveRegion="polite">Checking the server…</Text> : asking === 'missing' ? <Text kind="small" tone="error" accessibilityLiveRegion="polite">AI answers couldn’t be reached. The server may not be set up for them yet, or you’re offline.</Text> : null}
        </View>
      </Section>

      <Section title="Reminders" card>
        <Row title="Reminders" detail={remind} onPress={() => router.push('/profile/reminders')} last />
      </Section>

      <Section title="Privacy" card>
        <Row title="Location and routes" detail="What GPS records and what the map loads" onPress={() => router.push('/profile/location')} last />
      </Section>

      <Section title="Appearance">
        <Choice options={LOOKS} selected={[look]} onToggle={setLook} />
      </Section>

      <Section title="Your data">
        <Text tone="soft">Everything you record is saved on this phone first. {signedIn ? 'A copy is kept in your account.' : 'Nobody else can see it.'}</Text>
        <Button kind="quiet" style={{ marginTop: 16 }} title="Export my data" busy={exporting === 'busy'} onPress={() => void save()} />
        {exporting === 'failed' ? <Text kind="small" tone="error" accessibilityLiveRegion="polite">The export didn’t work. Check that your phone has free space, then try again.</Text> : null}
        {signedIn ? null : <Button kind="danger" title="Delete everything on this phone" onPress={() => void wipe()} />}
      </Section>

      {Platform.OS === 'web' ? null : (
        <Section title="Phone check" card>
          <Row title="Test camera and GPS" detail="See whether this phone can count reps and record with the screen locked" onPress={() => router.push('/device-check')} last />
        </Section>
      )}
    </Screen>
  );
}
