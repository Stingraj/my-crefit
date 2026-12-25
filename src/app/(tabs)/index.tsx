import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Awards } from '@/components/Awards';
import { ChallengeCard } from '@/components/Challenge';
import { IdeaToday } from '@/components/combo';
import { DayCard } from '@/components/DayCard';
import { LogSheet } from '@/components/LogSheet';
import { RunCard } from '@/components/RunCard';
import { Waiting } from '@/components/State';
import { WeekCard } from '@/components/Week';
import { PlayButton, startPlan } from '@/components/workout';
import type { Workout } from '@/content/runPlans';
import { useRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { gutter, lip, radius, space } from '@/design/tokens';
import { Badge, Button, Card, Icon, IconButton, Press, Row, Screen, Speech, Text } from '@/design/ui';
import { currentChallenge } from '@/domain/challenge';
import { fromDay, weekLine, weekOf, weekStreak } from '@/domain/dates';
import { latestWeight } from '@/domain/food';
import { WORDS } from '@/domain/outings';
import { todayCard } from '@/domain/runText';
import { decide, trainedDays } from '@/domain/today';
import { planKcal } from '@/domain/workouts';
import { useHistory, useHour } from '@/lib/history';
import { Mo, type Mood, type MoveName } from '@/mo/Mo';
import { useServer, useSocial } from '@/social/useSocial';
import { useAccount } from '@/sync/account';

function greeting(name: string, hour: number) {
  const part = hour < 4 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return `${part}, ${name}`;
}

/** Opens Friends and shows how many people wait for an answer. */
function FriendsButton() {
  const { available } = useAccount();
  const social = useSocial();
  const { data: waiting = 0 } = useServer(async () => (social ? social.waiting() : 0), social?.me);
  if (!available) return null;
  return <IconButton icon="friends" filled count={waiting} label={waiting ? `Friends, ${waiting} waiting for your answer` : 'Friends'} onPress={() => router.push(waiting ? '/friends?view=people' : '/friends')} />;
}

export default function Today() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const hour = useHour();
  const { data: history, error, retry } = useHistory();
  const { data: open } = useRepo((repo) => repo.openSession(), history?.today);
  const { data: track } = useRepo((repo) => repo.track(), history?.today);
  const [logging, setLogging] = useState(false);
  // He waves once when the app opens, then gets on with it.
  const [greeted, setGreeted] = useState(false);
  useEffect(() => { const t = setTimeout(() => setGreeted(true), 2800); return () => clearTimeout(t); }, []);
  if (!history) return <Waiting error={error} retry={retry} />;

  const { profile, today } = history;
  const advice = decide(history);
  const days = trainedDays(history.sets, history.library);
  const week = weekOf(today);
  const done = week.filter((d) => days.includes(d)).length;
  const streak = weekStreak(days, today, profile.days_per_week);
  const kg = latestWeight(history.weights);
  const kcal = planKcal(advice.plan, kg, history.library);

  const mood: Mood = advice.kind === 'done' ? 'joy' : advice.intensity === 'light' ? 'sleepy' : 'happy';
  const move: MoveName = !greeted ? 'wave' : advice.kind === 'done' ? 'cheer' : advice.kind === 'rest' ? 'sit' : 'idle';
  const sun = Math.min(width - gutter * 2, 330);

  const challenge = currentChallenge(history.challenges, history);

  // On a day with a run, the run is the main thing on this screen.
  const card = todayCard(history);
  const runFirst = !!card?.action?.main && !open && !track;
  const startRun = (w: Workout) => void startPlan(w.title, [{ step_id: w.step_id, sets: w.sets, amount: w.amount, rest: w.rest, note: w.how }]);
  const runCard = <RunCard history={history} card={card} main={runFirst} busy={!!open || !!track} onStart={startRun} />;

  const recording = track?.legs.at(-1)?.ended_at === null;
  const plan = track ? { title: `Back to your ${WORDS[track.kind].one}`, detail: recording ? 'Open it to pause or finish' : 'Resume or finish it', go: () => router.push('/track') }
    : open ? { title: 'Continue your session', detail: open.title, go: () => router.push(`/session/${open.id}`) }
    : advice.kind === 'check' ? { title: 'Start the Body Check', detail: 'Eleven short tests, about 8 minutes', go: () => router.push('/body-check') }
      : advice.plan.length ? { title: advice.title, detail: `${advice.minutes} min, ${advice.plan.length} ${advice.plan.length === 1 ? 'exercise' : 'exercises'}${kcal ? `, about ${kcal} kcal` : ''}`, go: () => router.push('/workout/today') } : null;
  const above = track ? (recording ? 'Recording with GPS' : 'Paused') : open ? 'Not finished yet' : advice.intensity === 'light' && advice.kind === 'train' ? 'Today, lighter after last night' : 'Today’s plan';
  // The round button starts right away. The rest of the card shows the exercises first.
  const direct = !open && !track && advice.kind === 'train' && advice.plan.length > 0;

  return (
    <>
      <Screen inTabs>
        <View style={styles.top}>
          <View style={{ flex: 1 }}>
            <Text kind="label" tone="soft">{fromDay(today).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
            <Text kind="heading">{greeting(profile.name, hour)}</Text>
          </View>
          <IconButton icon="plus" label="Log something" filled onPress={() => setLogging(true)} />
          <FriendsButton />
          <IconButton icon="person" label="Profile and settings" filled onPress={() => router.push('/profile')} />
        </View>

        <Press label={`${advice.message} Why this?`} onPress={() => router.push('/why')} style={{ marginTop: space.m, zIndex: 1 }}>
          <Speech><Text kind="strong">{advice.message}</Text><Text kind="label" style={{ color: theme.hue.train.text, marginTop: space.xs }}>Why this?</Text></Speech>
        </Press>
        <View style={styles.hero}>
          <View style={{ position: 'absolute', bottom: -sun * 0.42, width: sun, height: sun, borderRadius: sun / 2, backgroundColor: theme.sun }} />
          <Mo move={move} mood={mood} width={260} height={214} label={`${profile.coach_name}, your coach. Tap to talk`} onPress={() => router.push('/talk')} />
          <Press label={`Talk to ${profile.coach_name}`} onPress={() => router.push('/talk')} round={radius.pill} face={theme.card} border={theme.track} style={styles.talk} inner={styles.talkIn}><Icon name="mic" size={18} color={theme.hue.train.text} width={2.4} /><Text kind="label">Talk</Text></Press>
        </View>

        {runFirst ? runCard : null}
        {plan && runFirst ? <Card style={styles.beside}><Row title={plan.title} detail={plan.detail} last onPress={plan.go} /></Card> : plan ? (
          <View>
            <Press label={`${plan.title}. ${above}. ${plan.detail}`} onPress={plan.go} face={theme.stage} edge={theme.accentEdge} round={radius.l} inner={styles.plan}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text kind="label" tone="onStageSoft">{above}</Text>
                <Text kind="heading" tone="onStage" style={{ fontSize: 23, lineHeight: 28 }}>{plan.title}</Text>
                <View style={styles.meta}><Icon name="clock" size={16} color={theme.onStageSoft} /><Text kind="label" tone="onStageSoft" style={{ flexShrink: 1 }}>{plan.detail}</Text></View>
              </View>
              {direct ? <View style={{ width: 60 }} /> : <PlayButton />}
            </Press>
            {direct ? <View style={styles.play} pointerEvents="box-none"><View><Press label="Start this workout now" onPress={() => void startPlan(advice.title, advice.plan)} round={radius.pill}><PlayButton /></Press></View></View> : null}
          </View>
        ) : null}

        {track ? null : (
          <View style={styles.quick}>
            <Button kind="quiet" small icon="run" style={{ flex: 1 }} title="Start a run" onPress={() => router.push('/track?kind=run')} />
            {profile.equipment.includes('skateboard') ? null : <Button kind="quiet" small icon="walk" style={{ flex: 1 }} title="Start a walk" onPress={() => router.push('/track?kind=walk')} />}
            {profile.equipment.includes('skateboard') ? <Button kind="quiet" small icon="skate" style={{ flex: 1 }} title="Start a skate" onPress={() => router.push('/track?kind=skate')} /> : null}
          </View>
        )}

        {runFirst ? null : runCard}
        {challenge ? <ChallengeCard challenge={challenge.challenge} state={challenge.state} /> : null}
        {/* One suggestion at a time, so this screen stays short, and none when it's time to rest. A challenge is only offered in the first weeks. Later it is in Progress. */}
        {days.length && days.length < 10 && !history.challenges.list.length ? <Card style={styles.beside}><Row title="Start a challenge" detail="A few small things every day, for 7 to 75 days" left={<Badge icon="calendar" topic="train" />} last onPress={() => router.push('/challenges')} /></Card>
          : !open && !track && (advice.kind === 'check' || (advice.kind === 'train' && advice.intensity !== 'light')) ? <IdeaToday history={history} /> : null}

        <DayCard history={history} />

        <Press label={`${done} of ${profile.days_per_week} training days ${weekLine(done, profile.days_per_week, streak)}`} onPress={() => router.push('/progress')} style={{ marginTop: space.m }}>
          <WeekCard days={days} today={today} goal={profile.days_per_week} />
        </Press>
      </Screen>
      <Awards history={history} quiet={logging || !!open || !!track} />
      <LogSheet open={logging} onClose={() => setLogging(false)} history={history} />
    </>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', gap: space.m, alignItems: 'center' },
  hero: { height: 222, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden', marginHorizontal: -gutter, marginTop: space.xs },
  talk: { position: 'absolute', right: gutter, bottom: space.m },
  talkIn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: space.l },
  plan: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.l, paddingLeft: 20 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  beside: { marginTop: space.m, paddingVertical: space.xs },
  quick: { flexDirection: 'row', gap: space.s, marginTop: space.m },
  play: { position: 'absolute', right: space.l, top: 0, bottom: lip, justifyContent: 'center' },
});
