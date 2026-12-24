import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ChallengeCard } from '@/components/Challenge';
import { Waiting } from '@/components/State';
import { PRESETS } from '@/content/challenges';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Card, goBack, Icon, Press, Row, Screen, Section, Text } from '@/design/ui';
import { challengeState, currentChallenge } from '@/domain/challenge';
import { describeDay } from '@/domain/dates';
import { useHistory } from '@/lib/history';
import { MoPicture } from '@/mo/Mo';

export default function Challenges() {
  const theme = useTheme();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const { challenges, today } = history;
  const current = currentChallenge(challenges, history);
  const before = [...challenges.list].reverse().filter((c) => c.id !== current?.challenge.id).map((challenge) => ({ challenge, state: challengeState(challenge, history, challenges.ticks) }));

  return (
    <Screen onBack={goBack} title="Challenges">
      <Text tone="soft">Pick a few small things and do them every day. What you save in MOTION ticks itself.</Text>
      {current ? <ChallengeCard challenge={current.challenge} state={current.state} /> : null}

      <Section title={current ? 'Start another one' : 'Start one'}>
        <View style={{ gap: space.m }}>
          {PRESETS.map((p) => (
            <Press key={p.id} label={`${p.title}, ${p.days} days. ${p.about}`} onPress={() => router.push(`/challenges/new?preset=${p.id}`)} face={theme.card} edge={theme.edge} border={theme.edge} round={radius.l} inner={styles.preset}>
              <View style={[styles.days, { backgroundColor: p.rule === 'restart' ? theme.stage : theme.hue.train.tint }]}>
                <Text kind="big" maxFontSizeMultiplier={1} style={{ fontSize: 34, lineHeight: 38, color: p.rule === 'restart' ? theme.onStage : theme.hue.train.text }}>{p.days}</Text>
                <Text kind="small" maxFontSizeMultiplier={1} style={{ color: p.rule === 'restart' ? theme.onStageSoft : theme.hue.train.text }}>days</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}><Text kind="heading">{p.title}</Text><Text kind="small" tone="soft">{p.about}</Text></View>
              <Icon name="next" size={20} color={theme.soft} />
            </Press>
          ))}
          <Press label="Your own. Choose the days, the tasks and what happens when you miss one." onPress={() => router.push('/challenges/new')} face={theme.card} edge={theme.edge} border={theme.edge} round={radius.l} inner={styles.preset}>
            <View style={[styles.days, { backgroundColor: theme.fill }]}><Icon name="plus" size={30} width={3} /></View>
            <View style={{ flex: 1, gap: 2 }}><Text kind="heading">Your own</Text><Text kind="small" tone="soft">Choose the days, the tasks and what happens when you miss one.</Text></View>
            <Icon name="next" size={20} color={theme.soft} />
          </Press>
        </View>
      </Section>

      {before.length ? (
        <Section title="Before" card>
          {before.map(({ challenge, state }, i) => (
            <Row key={challenge.id} title={challenge.title} detail={state.doneOn ? `Finished ${describeDay(state.doneOn, today)}` : `Stopped ${describeDay(challenge.ended_on ?? today, today)}, ${state.count} of ${challenge.days} days`} left={state.doneOn ? <Icon name="medal" size={26} color={theme.accent} /> : <Icon name="calendar" size={26} color={theme.soft} />} last={i === before.length - 1} onPress={() => router.push(`/challenges/${challenge.id}`)} />
          ))}
        </Section>
      ) : null}

      <Section title="For runners" card><Row title="Monthly running challenges" detail="Distance, number of runs or one long run" last onPress={() => router.push('/running')} /></Section>
      <Card style={styles.note}><MoPicture move="sit" size={84} /><Text kind="small" tone="soft" style={{ flex: 1 }}>A rest day still counts: ten minutes of walking, easy mobility or yoga is moving too. If you’re ill or something hurts, stop. You can start again any time.</Text></Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  preset: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, paddingRight: space.l },
  days: { width: 76, height: 76, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.m, marginTop: space.xl },
});
