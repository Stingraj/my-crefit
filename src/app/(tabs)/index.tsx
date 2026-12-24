import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Awards } from '@/components/Awards';
import { ChallengeCard } from '@/components/Challenge';
import { LogSheet } from '@/components/LogSheet';
import { RunCard } from '@/components/RunCard';
import { Waiting } from '@/components/State';
import { PlayButton, startPlan } from '@/components/workout';
import type { Workout } from '@/content/runPlans';
import { getRepo, useRepo } from '@/db';
import { Rings } from '@/design/Rings';
import { useTheme } from '@/design/theme';
import { gutter, radius, space, type Topic } from '@/design/tokens';
import { Badge, Button, Card, Icon, IconButton, Press, Row, Screen, Speech, Text, type IconName } from '@/design/ui';
import { currentChallenge } from '@/domain/challenge';
import { fromDay, weekOf, weekStreak } from '@/domain/dates';
import { dayTarget } from '@/domain/energy';
import { addUp, latestWeight, mealsOn } from '@/domain/food';
import { WORDS } from '@/domain/outings';
import { todayCard } from '@/domain/runText';
import { bedtimeFor, QUALITIES, sayLength, sayTime, sleepMinutes } from '@/domain/sleep';
import { decide, sessionMinutes, trainedDays } from '@/domain/today';
import { planKcal } from '@/domain/workouts';
import { useHistory, useHour } from '@/lib/history';
import { Mo, type Mood, type MoveName } from '@/mo/Mo';
import { useServer, useSocial } from '@/social/useSocial';
import { useAccount } from '@/sync/account';

const GLASS = 250;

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
  const { width, height } = useWindowDimensions();
  const hour = useHour();
  // On a short phone the round button would cover the plan, so it moves to the top.
  const short = height < 720;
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
  const night = history.nights.find((n) => n.day === today);
  const slept = night ? sleepMinutes(night.bed_time, night.wake_time) : null;
  const water = history.water.find((w) => w.day === today)?.ml ?? 0;
  const trained = history.sessions.filter((s) => s.day === today).reduce((n, s) => n + sessionMinutes(s, history.sets), 0);
  const kg = latestWeight(history.weights);
  const eaten = addUp(mealsOn(history.meals, today));
  const target = dayTarget(history, today);
  const kcal = planKcal(advice.plan, kg, history.library);

  const mood: Mood = advice.kind === 'done' ? 'joy' : advice.intensity === 'light' ? 'sleepy' : 'happy';
  const move: MoveName = !greeted ? 'wave' : advice.kind === 'done' ? 'cheer' : advice.kind === 'rest' ? 'sit' : 'idle';
  const rings: { key: string; topic: Topic; name: string; value: string; goal: string; part: number }[] = [
    { key: 'train', topic: 'train', name: 'Training', value: String(trained), goal: `${profile.minutes_per_day} min`, part: trained / profile.minutes_per_day },
    { key: 'water', topic: 'water', name: 'Water', value: String(Number((water / 1000).toFixed(2))), goal: `${profile.water_target_ml / 1000} litres`, part: water / profile.water_target_ml },
    { key: 'sleep', topic: 'sleep', name: 'Sleep', value: slept === null ? '–' : String(Number((slept / 60).toFixed(1))), goal: `${profile.sleep_goal_min / 60} hours`, part: (slept ?? 0) / profile.sleep_goal_min },
  ];
  const sun = Math.min(width - gutter * 2, 330);

  // On a day with a run, the run is the main thing on this screen.
  const challenge = currentChallenge(history.challenges, history);
  const card = todayCard(history);
  const runFirst = !!card?.action?.main && !open && !track;
  const startRun = (w: Workout) => void startPlan(w.title, [{ step_id: w.step_id, sets: w.sets, amount: w.amount, rest: w.rest, note: w.how }]);
  const runCard = <RunCard history={history} card={card} main={runFirst} busy={!!open || !!track} onStart={startRun} />;

  const recording = track?.legs.at(-1)?.ended_at === null;
  const plan = track ? { title: `Back to your ${WORDS[track.kind].one}`, detail: recording ? 'Open it to pause or finish' : 'Resume or finish it', go: () => router.push('/track') }
    : open ? { title: 'Continue your session', detail: open.title, go: () => router.push(`/session/${open.id}`) }
    : advice.kind === 'check' ? { title: 'Start the Body Check', detail: 'Eleven short tests, about 8 minutes', go: () => router.push('/body-check') }
      : advice.plan.length ? { title: advice.title, detail: `${advice.minutes} min, ${advice.plan.length} ${advice.plan.length === 1 ? 'exercise' : 'exercises'}${kcal ? `, about ${kcal} kcal` : ''}`, go: () => router.push('/workout/today') } : null;

  return (
    <>
      <Screen inTabs over={short ? undefined : <View style={styles.fab}><Press label="Log something" onPress={() => setLogging(true)} face={theme.accent} edge={theme.accentEdge} round={radius.pill} inner={styles.plus}><Icon name="plus" size={28} color={theme.onAccent} width={3} /></Press></View>}>
        <View style={styles.top}>
          <View style={{ flex: 1 }}>
            <Text kind="label" tone="soft">{fromDay(today).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
            <Text kind="heading">{greeting(profile.name, hour)}</Text>
          </View>
          {short ? <IconButton icon="plus" label="Log something" filled onPress={() => setLogging(true)} /> : null}
          <FriendsButton />
          <IconButton icon="person" label="Profile and settings" filled onPress={() => router.push('/profile')} />
        </View>

        <Press label={`${advice.message} Ask why`} onPress={() => router.push('/why')} style={{ marginTop: space.m, zIndex: 1 }}>
          <Speech><Text kind="strong">{advice.message}</Text><Text kind="label" style={{ color: theme.hue.train.text, marginTop: space.xs }}>Why this?</Text></Speech>
        </Press>
        <View style={styles.hero}>
          <View style={{ position: 'absolute', bottom: -sun * 0.42, width: sun, height: sun, borderRadius: sun / 2, backgroundColor: theme.sun }} />
          <Mo move={move} mood={mood} width={260} height={214} label={`${profile.coach_name}, your coach. Tap to play`} />
        </View>

        {runFirst ? runCard : null}
        {plan && runFirst ? <Card style={styles.beside}><Row title={plan.title} detail={plan.detail} last onPress={plan.go} /></Card> : plan ? (
          <Press label={`${plan.title}. ${plan.detail}`} onPress={plan.go} face={theme.stage} edge={theme.accentEdge} round={radius.l} inner={styles.plan}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text kind="label" tone="onStageSoft">{track ? (recording ? 'Recording with GPS' : 'Paused') : open ? 'Not finished yet' : advice.intensity === 'light' && advice.kind === 'train' ? 'Today, lighter after last night' : 'Today’s plan'}</Text>
              <Text kind="heading" tone="onStage" style={{ fontSize: 23, lineHeight: 28 }}>{plan.title}</Text>
              <View style={styles.meta}><Icon name="clock" size={16} color={theme.onStageSoft} /><Text kind="label" tone="onStageSoft" style={{ flexShrink: 1 }}>{plan.detail}</Text></View>
            </View>
            <PlayButton />
          </Press>
        ) : null}

        {track ? null : (
          <View style={styles.quick}>
            <Button kind="quiet" small icon="run" style={{ flex: 1 }} title="Start a run" onPress={() => router.push('/track?kind=run')} />
            {profile.equipment.includes('skateboard') ? null : <Button kind="quiet" small icon="walk" style={{ flex: 1 }} title="Start a walk" onPress={() => router.push('/track?kind=walk')} />}
            {profile.equipment.includes('skateboard') ? <Button kind="quiet" small icon="skate" style={{ flex: 1 }} title="Start a skate" onPress={() => router.push('/track?kind=skate')} /> : null}
          </View>
        )}

        {runFirst ? null : runCard}
        {challenge ? <ChallengeCard challenge={challenge.challenge} state={challenge.state} />
          : days.length ? <Card style={styles.beside}><Row title="Start a challenge" detail="A few small things every day, for 7 to 75 days" left={<Badge icon="calendar" topic="train" />} last onPress={() => router.push('/challenges')} /></Card> : null}

        <Card style={styles.rings}>
          <Rings size={138} rings={rings.map((r) => ({ key: r.key, value: r.part, color: theme.hue[r.topic].main }))} label={rings.map((r) => `${r.name}: ${r.value} of ${r.goal}`).join('. ')} />
          <View style={{ flex: 1, gap: space.s }}>
            {rings.map((r) => (
              <View key={r.key}>
                <View style={styles.key}><View style={[styles.dot, { backgroundColor: theme.hue[r.topic].main }]} /><Text kind="small" tone="soft">{r.name}</Text></View>
                <Text kind="heading">{r.value}<Text kind="label" tone="soft"> of {r.goal}</Text></Text>
              </View>
            ))}
          </View>
        </Card>

        <View style={styles.tiles}>
          <Tile topic="sleep" icon="moon" title="Sleep" value={slept === null ? 'Log last night' : sayLength(slept)} detail={night ? `Felt ${QUALITIES[night.quality - 1]!.label.toLowerCase()}. Bed by ${sayTime(bedtimeFor(profile.wake_time, profile.sleep_goal_min))}` : 'It sets how hard today is'} onPress={() => router.push('/sleep')} />
          <Tile topic="food" icon="food" title="Food" value={target ? `${Math.max(0, target.kcal - eaten.kcal).toLocaleString('en-IN')} kcal left` : eaten.kcal ? `${eaten.kcal.toLocaleString('en-IN')} kcal` : 'Log a meal'} detail={`${Math.round(eaten.protein)}${target ? ` of ${target.protein}` : ''} g protein today`} onPress={() => router.push('/food')} />
        </View>

        <Water ml={water} target={profile.water_target_ml} />

        <Press label={`${done} of ${profile.days_per_week} training days this week${streak ? `, ${streak} weeks in a row` : ''}`} onPress={() => router.push('/progress')} style={{ marginTop: space.m }}>
          <Card>
            <View style={styles.weekHead}>
              <View style={{ flex: 1 }}>
                <Text kind="heading">{done} of {profile.days_per_week} training days</Text>
                <Text kind="small" tone="soft">{streak ? `${streak} ${streak === 1 ? 'week' : 'weeks'} in a row at your goal` : 'Reach your goal this week to start a streak'}</Text>
              </View>
              <Icon name="flame" size={30} color={streak ? theme.accent : theme.soft} filled={!!streak} />
            </View>
            <View style={styles.week}>
              {week.map((d, i) => {
                const on = days.includes(d);
                return (
                  <View key={d} style={{ alignItems: 'center', gap: 5 }}>
                    <View style={[styles.day, { backgroundColor: on ? theme.accent : theme.fill, borderColor: d === today ? theme.ink : 'transparent' }]}>{on ? <Icon name="check" size={18} color={theme.onAccent} width={3.4} /> : null}</View>
                    <Text kind="small" tone={d === today ? 'ink' : 'soft'}>{'MTWTFSS'[i]}</Text>
                  </View>
                );
              })}
            </View>
          </Card>
        </Press>
        {plan && !open && !track && !runFirst && advice.kind === 'train' ? <Press label="Start today’s session now" onPress={() => void startPlan(advice.title, advice.plan)} style={{ marginTop: space.l, alignSelf: 'center' }} inner={{ padding: space.m }}><Text kind="strong" style={{ color: theme.hue.train.text }}>Skip the details and start now</Text></Press> : null}
      </Screen>
      <Awards history={history} quiet={logging || !!open || !!track} />
      <LogSheet open={logging} onClose={() => setLogging(false)} history={history} />
    </>
  );
}

function Tile({ topic, icon, title, value, detail, onPress }: { topic: Topic; icon: IconName; title: string; value: string; detail: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Press label={`${title}: ${value}. ${detail}`} onPress={onPress} face={theme.card} edge={theme.edge} border={theme.edge} round={radius.l} style={{ flex: 1 }} inner={{ padding: space.l, gap: space.xs }}>
      <Badge icon={icon} topic={topic} />
      <Text kind="label" tone="soft" style={{ marginTop: space.xs }}>{title}</Text>
      <Text kind="heading">{value}</Text>
      <Text kind="small" tone="soft">{detail}</Text>
    </Press>
  );
}

/** One drop is one glass. */
function Water({ ml, target }: { ml: number; target: number }) {
  const theme = useTheme();
  const glasses = Math.min(16, Math.ceil(target / GLASS));
  return (
    <Card style={{ marginTop: space.m, flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      <View style={{ flex: 1, gap: space.s }}>
        <Text kind="heading">Water: {Number((ml / 1000).toFixed(2))} of {target / 1000} litres</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3 }} aria-hidden>
          {Array.from({ length: glasses }, (_, i) => <Icon key={i} name="drop" size={21} color={ml >= (i + 1) * GLASS ? theme.hue.water.main : theme.track} filled={ml >= (i + 1) * GLASS} />)}
        </View>
      </View>
      <Press label="Add 250 millilitres of water" onPress={() => void getRepo().then((r) => r.addWater(GLASS))} face={theme.hue.water.tint} edge={theme.hue.water.main} round={radius.m} inner={styles.glass}><Icon name="plus" size={24} color={theme.hue.water.text} width={3} /></Press>
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', gap: space.m, alignItems: 'center' },
  hero: { height: 222, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden', marginHorizontal: -gutter, marginTop: space.xs },
  plan: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.l, paddingLeft: 20 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  beside: { marginTop: space.m, paddingVertical: space.xs },
  quick: { flexDirection: 'row', gap: space.s, marginTop: space.m },
  rings: { flexDirection: 'row', alignItems: 'center', gap: space.xl, marginTop: space.m },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  tiles: { flexDirection: 'row', gap: space.m, marginTop: space.m },
  glass: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  weekHead: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  week: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.m },
  day: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  fab: { position: 'absolute', right: gutter, bottom: space.l },
  plus: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center' },
});
