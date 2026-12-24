import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Medal } from '@/components/Medal';
import { Waiting } from '@/components/State';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Sheet } from '@/design/Sheet';
import { Button, Card, goBack, Press, Row, Screen, Section, Stroke, Text } from '@/design/ui';
import { achievements, earnedOnly, nextUp, soFar, type Achievement } from '@/domain/achievements';
import { describeDay } from '@/domain/dates';
import { badges } from '@/domain/rewards';
import { useHistory } from '@/lib/history';
import { WearPicture } from '@/mo/Mo';

export default function Achievements() {
  const theme = useTheme();
  const { data: history, error, retry } = useHistory();
  const [open, setOpen] = useState<Achievement | null>(null);
  if (!history) return <Waiting error={error} retry={retry} />;
  const name = history.profile.coach_name;
  const all = achievements(history);
  const next = nextUp(all);
  const running = badges(history);
  const groups = [...new Set(all.map((a) => a.group))];

  return (
    <>
      <Screen onBack={goBack} title="Achievements">
        <Text tone="soft">{earnedOnly(all).length} of {all.length} earned. They come from what you save, for showing up and for skills. None of them is about your weight.</Text>
        {next.length ? (
          <Section title="Nearly there" card>
            {next.map((a, i) => (
              <View key={a.id} style={[styles.next, i < next.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.track }]}>
                <Medal achievement={a} size={56} />
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: 'row', gap: space.s }}><Text kind="strong" style={{ flex: 1 }}>{a.title}</Text><Text kind="label" tone="soft">{soFar(a)}</Text></View>
                  <Stroke value={a.have / a.need} />
                  {a.wear ? <Text kind="small" tone="soft">{name} gets: {a.wear.title.toLowerCase()}</Text> : null}
                </View>
              </View>
            ))}
          </Section>
        ) : null}
        {groups.map((group) => (
          <Section key={group} title={group}>
            <View style={styles.grid}>
              {all.filter((a) => a.group === group).map((a) => (
                <Press key={a.id} label={`${a.title}. ${a.earnedOn ? `Earned ${describeDay(a.earnedOn, history.today)}` : soFar(a)}`} onPress={() => setOpen(a)} style={styles.cell} inner={styles.item}>
                  <Medal achievement={a} />
                  <Text kind="label" center style={{ color: a.earnedOn ? theme.ink : theme.soft }}>{a.title}</Text>
                  {a.earnedOn ? null : <Text kind="small" tone="soft" center>{soFar(a)}</Text>}
                </Press>
              ))}
            </View>
          </Section>
        ))}
        <Section title="More" card>
          <Row title="Running badges" value={`${running.filter((b) => b.earnedOn).length} of ${running.length}`} onPress={() => router.push('/running/badges')} />
          <Row title={`What ${name} wears`} detail="Some achievements get him something new" last onPress={() => router.push('/wardrobe')} />
        </Section>
      </Screen>
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.title ?? ''}>
        {open ? (
          <View style={{ alignItems: 'center', gap: space.m, paddingBottom: space.m }}>
            <Medal achievement={open} size={120} />
            <Text center>{open.how}</Text>
            <Text kind="strong" center>{open.earnedOn ? `Earned ${describeDay(open.earnedOn, history.today)}` : soFar(open)}</Text>
            {open.wear ? (
              <Card style={styles.wear}>
                <WearPicture id={open.wear.id} size={76} />
                <View style={{ flex: 1 }}><Text kind="strong">{open.wear.title}</Text><Text kind="small" tone="soft">{open.earnedOn ? `${name} can wear it now` : `${name} gets this when you earn it`}</Text></View>
              </Card>
            ) : null}
            {open.wear && open.earnedOn ? <Button style={{ alignSelf: 'stretch' }} title="Open the wardrobe" onPress={() => { setOpen(null); router.push('/wardrobe'); }} /> : null}
          </View>
        ) : null}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  next: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.m },
  cell: { width: '33.33%' },
  item: { alignItems: 'center', gap: space.xs, paddingHorizontal: space.xs, paddingVertical: space.s },
  wear: { flexDirection: 'row', alignItems: 'center', gap: space.m, alignSelf: 'stretch', borderRadius: radius.m },
});
