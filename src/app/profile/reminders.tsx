import { useEffect, useState, type ReactNode } from 'react';
import { AppState, Linking, View } from 'react-native';

import { Time } from '@/components/Nudge';
import { Waiting } from '@/components/State';
import { WeekdayPicker } from '@/components/WeekdayPicker';
import { useSetting } from '@/db/settings';
import { useTheme } from '@/design/theme';
import { line, space, type Topic } from '@/design/tokens';
import { Badge, Button, Card, goBack, Icon, Press, Screen, Speech, Text, type IconName } from '@/design/ui';
import { currentChallenge } from '@/domain/challenge';
import { anyOn, nextReminder, planReminders, startSettings, WATER_TIMES, WIND_DOWN, type ReminderKind, type ReminderSettings } from '@/domain/reminders';
import { bedtimeFor, sayTime } from '@/domain/sleep';
import { useHistory } from '@/lib/history';
import { askToRemind, canRemind, mayRemind } from '@/lib/reminders';

export default function RemindersScreen() {
  const theme = useTheme();
  const { data: history, error, retry } = useHistory();
  const [saved, setSaved] = useSetting<ReminderSettings | null>('reminders', null);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  // Someone may change it in the phone's settings and come back.
  useEffect(() => {
    const check = () => { mayRemind().then(setAllowed, () => setAllowed(false)); };
    check();
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') check(); });
    return () => listener.remove();
  }, []);
  if (!history) return <Waiting error={error} retry={retry} />;
  const { profile } = history;

  if (!canRemind) {
    return (
      <Screen onBack={goBack} title="Reminders">
        <Text>A browser can’t remind you when this page is closed. In the MOTION app on your phone, you can turn on reminders for training, water, bedtime and your challenge.</Text>
      </Screen>
    );
  }

  const s = saved ?? startSettings(profile.days_per_week);
  const now = new Date();
  const next = nextReminder(planReminders(s, history, now), now);
  const running = currentChallenge(history.challenges, history);
  const toggle = async (kind: ReminderKind) => {
    const on = !s[kind].on;
    // The phone is asked only now, when it is clear what for, and before anything is planned.
    if (on) setAllowed(await askToRemind().catch(() => false));
    setSaved({ ...s, [kind]: { ...s[kind], on } });
  };
  const days = (day: number) => {
    const list = s.train.days.includes(day) ? s.train.days.filter((d) => d !== day) : [...s.train.days, day].sort();
    if (list.length) setSaved({ ...s, train: { ...s.train, days: list } });
  };
  const blocked = anyOn(s) && allowed === false;

  return (
    <Screen onBack={goBack} title="Reminders">
      <Speech tail="none"><Text kind="strong" accessibilityLiveRegion="polite">{blocked ? 'Your phone doesn’t let me remind you yet.' : !anyOn(s) ? 'Shall I remind you? Pick only what helps.' : next ? `The next one comes ${next}.` : 'Nothing to remind you of right now.'}</Text></Speech>
      {blocked ? <Button kind="quiet" style={{ marginTop: space.m }} title="Open the phone’s settings" onPress={() => void Linking.openSettings()} /> : null}
      <View style={{ gap: space.m, marginTop: space.l }}>
        <Kind icon="train" topic="train" title="Training" detail="Not after you trained, and not on rest days" on={s.train.on} onToggle={() => void toggle('train')}>
          <Time wide label="Remind me at" value={s.train.at} onChange={(at) => setSaved({ ...s, train: { ...s.train, at } })} />
          {/* Closer to the edge of the card, so every day is wide enough for a finger. */}
          <View style={{ marginHorizontal: space.s - space.l }}><WeekdayPicker selected={s.train.days} onToggle={days} /></View>
        </Kind>
        <Kind icon="calendar" topic="train" title="Challenge" detail={running ? 'When something is left for the day' : 'Starts working when you start a challenge'} on={s.challenge.on} onToggle={() => void toggle('challenge')}>
          <Time wide label="Remind me at" value={s.challenge.at} onChange={(at) => setSaved({ ...s, challenge: { ...s.challenge, at } })} />
        </Kind>
        <Kind icon="drop" topic="water" title="Water" detail={`At ${WATER_TIMES.map((t) => sayTime(t).replace(':00', '')).join(', ')}, until you reach your target`} on={s.water.on} onToggle={() => void toggle('water')} />
        <Kind icon="moon" topic="sleep" title="Bedtime" detail={`${WIND_DOWN} minutes before ${sayTime(bedtimeFor(profile.wake_time, profile.sleep_goal_min))}, which fits your wake-up time`} on={s.bed.on} onToggle={() => void toggle('bed')} />
      </View>
      <Text kind="small" tone="soft" style={{ marginTop: space.l }}>Reminders are made on this phone, and nothing is sent anywhere. They can come a few minutes late when your phone saves battery. If you don’t open MOTION for a week, they stop.</Text>
    </Screen>
  );
}

function Kind({ icon, topic, title, detail, on, onToggle, children }: { icon: IconName; topic: Topic; title: string; detail: string; on: boolean; onToggle: () => void; children?: ReactNode }) {
  const theme = useTheme();
  return (
    <Card style={{ padding: 0, borderColor: on ? theme.accent : theme.track, borderWidth: line.thin }}>
      <Press role="switch" checked={on} label={title} hint={detail} onPress={onToggle} inner={{ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.l }}>
        <Badge icon={icon} topic={topic} />
        <View style={{ flex: 1 }}><Text kind="heading">{title}</Text><Text kind="small" tone="soft">{detail}</Text></View>
        <View style={{ width: 52, height: 32, borderRadius: 16, padding: 3, backgroundColor: on ? theme.accent : theme.field, alignItems: on ? 'flex-end' : 'flex-start' }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>{on ? <Icon name="check" size={16} color={theme.accent} width={3.4} /> : null}</View>
        </View>
      </Press>
      {on && children ? <View style={{ gap: space.m, paddingHorizontal: space.l, paddingBottom: space.l }}>{children}</View> : null}
    </Card>
  );
}
