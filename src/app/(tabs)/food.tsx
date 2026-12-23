import { View } from 'react-native';
import { router } from 'expo-router';

import { Waiting } from '@/components/State';
import { DIETS, labelOf } from '@/components/questions';
import { getRepo, useRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, Row, Screen, Section, Stroke, Text } from '@/design/ui';
import { useToday } from '@/lib/history';

const SIZES = [150, 250, 500];
const amount = (ml: number) => ml.toLocaleString('en-IN');

export default function Food() {
  const today = useToday();
  const { data, error, retry } = useRepo(async (repo) => ({ profile: await repo.profile(), water: await repo.water(today) }), today);
  if (!data?.profile) return <Waiting error={error} retry={retry} />;
  const { profile, water } = data;
  const left = profile.water_target_ml - water;
  return (
    <Screen inTabs title="Food">
      <Text kind="heading" style={{ marginTop: space.l }}>Water today</Text>
      <Text kind="figure" style={{ marginTop: space.s }}>{amount(water)} ml</Text>
      <Text tone="soft">{left > 0 ? `${amount(left)} ml to go until today’s target` : 'You reached today’s target'}</Text>
      <View style={{ marginVertical: space.l }}><Stroke value={water / profile.water_target_ml} label="Water today" /></View>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        {SIZES.map((ml) => <Button key={ml} kind="quiet" style={{ flex: 1, paddingHorizontal: space.s }} title={`Add ${ml} ml`} onPress={() => void getRepo().then((r) => r.addWater(ml))} />)}
      </View>
      {water > 0 ? <Button kind="text" title="Undo the last drink" onPress={() => void getRepo().then((r) => r.undoWater())} /> : null}

      <Section title="Meals">
        <Text tone="soft">Meal plans aren’t in this version. When they arrive, they will follow these choices.</Text>
        <Row title="How you eat" value={labelOf(DIETS, profile.diet)} onPress={() => router.push('/profile/food')} />
        <Row title="Budget for one day" value={profile.food_budget_inr ? `₹${profile.food_budget_inr}` : 'Not set'} onPress={() => router.push('/profile/food')} />
        <Row title="Water target" value={`${amount(profile.water_target_ml)} ml`} last onPress={() => router.push('/profile/water')} />
      </Section>
    </Screen>
  );
}
