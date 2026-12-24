import { router } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';

import { DIETS, EQUIPMENT, EXPERIENCE, GOALS, labelOf, PARTS } from '@/components/questions';
import { Waiting } from '@/components/State';
import { getRepo, useRepo } from '@/db';
import { useSetting } from '@/db/settings';
import { Button, Choice, goBack, Row, Screen, Section, Text } from '@/design/ui';
import { confirm } from '@/lib/confirm';
import { shareExport } from '@/lib/export';
import { useAccount } from '@/sync/account';

const LOOKS = [{ value: 'system', label: 'Same as my phone' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }];
const list = (items: string[], none: string) => items.join(', ') || none;

export default function ProfileScreen() {
  const { data: profile, error, retry } = useRepo((repo) => repo.profile());
  const account = useAccount();
  const [look, setLook] = useSetting('appearance', 'system');
  const [exporting, setExporting] = useState<'idle' | 'busy' | 'failed'>('idle');
  const [sampleFailed, setSampleFailed] = useState(false);
  if (!profile) return <Waiting error={error} retry={retry} />;

  const save = async () => {
    setExporting('busy');
    try { await shareExport(await (await getRepo()).exportAll()); setExporting('idle'); } catch { setExporting('failed'); }
  };
  const wipe = async () => {
    if (await confirm('Delete everything on this phone?', 'Your profile, Body Checks, training, own exercises, notes, runs and videos are deleted. There is no copy. You can export your data first, but the export has no videos.', 'Delete everything')) await account.wipePhone();
  };
  const openSample = async () => {
    setSampleFailed(false);
    try { router.navigate(`/run/${await (await getRepo()).openSampleRun()}`); } catch { setSampleFailed(true); }
  };
  const signedIn = !!account.email;

  return (
    <Screen onBack={goBack} title={profile.name}>
      <Row title={signedIn ? 'Account' : 'Back up your training'} detail={signedIn ? account.email! : account.available ? 'Create an account to keep your data safe' : 'Accounts aren’t connected in this build'} onPress={() => router.push('/account')} last />

      <Section title="About you">
        <Row title="Name" value={profile.name} onPress={() => router.push('/profile/name')} />
        <Row title="Goals" detail={list(profile.goals.map((g) => labelOf(GOALS, g)), 'None chosen')} onPress={() => router.push('/profile/goals')} />
        <Row title="Experience" detail={labelOf(EXPERIENCE, profile.experience)} onPress={() => router.push('/profile/experience')} />
        <Row title="Training time" detail={`${profile.minutes_per_day} minutes, ${profile.days_per_week} ${profile.days_per_week === 1 ? 'day' : 'days'} a week`} onPress={() => router.push('/profile/time')} />
        <Row title="Equipment" detail={list(profile.equipment.map((e) => labelOf(EQUIPMENT, e)), 'Body only')} onPress={() => router.push('/profile/equipment')} />
        <Row title="Food" detail={`${labelOf(DIETS, profile.diet)}, ${profile.food_budget_inr ? `₹${profile.food_budget_inr} a day` : 'no budget set'}`} onPress={() => router.push('/profile/food')} />
        <Row title="Water target" detail={`${profile.water_target_ml.toLocaleString('en-IN')} ml a day`} onPress={() => router.push('/profile/water')} />
        <Row title="Pain and health" detail={list([...profile.pain_areas.map((p) => labelOf(PARTS, p)), ...(profile.medical_flag ? ['Light work only'] : [])], 'Nothing marked')} onPress={() => router.push('/profile/safety')} last />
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

      <Section title="Coming next">
        {Platform.OS === 'web' ? null : <Row title="Test camera and GPS" detail="See whether this phone is ready for the next versions" onPress={() => router.push('/device-check')} />}
        <Row title="Open the sample run" detail="See the page that a finished run will get" onPress={() => void openSample()} last />
        {sampleFailed ? <Text kind="small" tone="error" accessibilityLiveRegion="polite">The sample run didn’t open. Check that your phone has free space, then try again.</Text> : null}
      </Section>
    </Screen>
  );
}
