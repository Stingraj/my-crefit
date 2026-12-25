import { router } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';

import { Hero } from '@/components/Hero';
import { Waiting } from '@/components/State';
import { ASK_FIRST, MAINTAIN } from '@/content/expert';
import { useTheme } from '@/design/theme';
import { radius, space, type Theme } from '@/design/tokens';
import { Button, Card, goBack, Row, Screen, Section, Stroke, Text } from '@/design/ui';
import { bodyPlan, bodyState, movingMinutes, type BodyState } from '@/domain/body';
import { useHistory } from '@/lib/history';

/** What the World Health Organization recommends for adults, in minutes a week. */
const WHO = 150;
const WHO_PAGE = 'https://www.ncbi.nlm.nih.gov/books/NBK566048/';

function look(theme: Theme, state: BodyState): { back: string; text: string } {
  if (state === 'Growing') return { back: theme.hue.food.tint, text: theme.hue.food.text };
  if (state === 'Kept') return { back: theme.hue.water.tint, text: theme.hue.water.text };
  if (state === 'Due') return { back: theme.hue.train.tint, text: theme.hue.train.text };
  if (state === 'Fading') return { back: theme.errorTint, text: theme.error };
  if (state === 'Resting') return { back: theme.hue.sleep.tint, text: theme.hue.sleep.text };
  return { back: theme.fill, text: theme.soft };
}

/** The whole body at a glance: what grows, what is kept and what is slipping. No score, and nothing about looks. */
export default function WholeBody() {
  const theme = useTheme();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const rows = bodyState(history);
  const { plan, minutes, left } = bodyPlan(history);
  const moving = movingMinutes(history);
  const group = (goal: boolean) => rows.filter((r) => r.goal === goal);
  const list = (some: typeof rows) => some.map((r, i) => {
    const { back, text } = look(theme, r.state);
    return (
      <Row key={r.area} title={r.title} detail={r.text} spoken={r.state} last={i === some.length - 1} onPress={() => (r.area === 'skill' ? router.dismissTo('/train?view=skills') : router.push(`/ladder/${r.area}`))}
        right={<View style={[styles.state, { backgroundColor: back }]}><Text kind="label" style={{ color: text }}>{r.state}</Text></View>} />
    );
  });

  return (
    <Screen onBack={goBack} top={<Hero move="overheadSquat" height={200} label="Mo in a deep squat" />}
      footer={plan.length ? <Button title={`Train what’s missing, ${minutes} min`} onPress={() => router.push('/workout/body')} /> : undefined}>
      <Text kind="title" style={{ marginTop: space.xl }}>Your whole body</Text>
      <Text tone="soft">What you recorded in the last seven days. Your goals should grow. The rest only needs enough to stay.</Text>
      {plan.length ? null : <Card style={{ marginTop: space.m }}><Text>{left.length ? `Nothing to train right now. ${left.map((l) => `${l.title} ${l.why}`).join('. ')}.` : 'Everything has had enough this week. Rest, or play with a combo.'}</Text></Card>}
      {group(true).length ? <Section title="Growing for your goals" card>{list(group(true))}</Section> : null}
      {group(false).length ? <Section title="Keeping the rest" card>{list(group(false))}</Section> : null}

      <Section title="Heart and lungs">
        <Card style={{ gap: space.s }}>
          <Text kind="strong">{moving} of {WHO} minutes on the move</Text>
          <Stroke value={moving / WHO} label={`${moving} of ${WHO} minutes on the move`} color={theme.hue.food.main} />
          <Text kind="small" tone="soft">Running, walking, cycling, skating and cardio with a recorded time. The World Health Organization suggests 150 to 300 minutes a week, or half of that when it’s hard. MOTION can’t tell how hard it was, so it only counts the minutes.</Text>
          <Button kind="text" title="Read the guideline" accessibilityHint="Opens a website" onPress={() => void Linking.openURL(WHO_PAGE)} />
        </Card>
      </Section>

      <Section title="Keeping takes less than building">
        <Text>{MAINTAIN.text}{history.profile.medical_flag ? ` ${ASK_FIRST}` : ''}</Text>
        <Button kind="text" title={`Read ${MAINTAIN.source}`} accessibilityHint="Opens a website" onPress={() => void Linking.openURL(MAINTAIN.url)} />
        <Text kind="small" tone="soft">For balance, mobility and skills there is no such clear number. One day a week to keep them and two to improve are MOTION’s own rule of thumb.</Text>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({ state: { borderRadius: radius.pill, paddingHorizontal: space.m, paddingVertical: space.xs } });
