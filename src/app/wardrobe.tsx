import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Waiting } from '@/components/State';
import { dress, WARDROBE, type Wear } from '@/content/wardrobe';
import { getRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { gutter, radius, space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Button, goBack, Icon, Press, Screen, Speech, Text } from '@/design/ui';
import { achievements, soFar } from '@/domain/achievements';
import { useHistory } from '@/lib/history';
import { Mo, WearPicture } from '@/mo/Mo';

export default function Wardrobe() {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const short = height < 700;
  const tall = short ? 180 : Math.min(300, height * 0.31);
  const { data: history, error, retry } = useHistory();
  /** Something he tries on without having earned it. It comes off when the screen closes. */
  const [trying, setTrying] = useState<Wear | null>(null);
  /** After putting on something for his back he turns round to show it. */
  const [back, setBack] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!history) return <Waiting error={error} retry={retry} />;
  const { profile } = history;
  const all = new Map(achievements(history).map((a) => [a.id, a]));
  const earned = (w: Wear) => !!all.get(w.needs)?.earnedOn;
  const wears = profile.mo_wears;
  const shown = trying ? dress(wears.filter((w) => w !== trying.id), trying.id) : wears;
  const wait = trying ? all.get(trying.needs)! : null;
  const count = WARDROBE.filter(earned).length;

  const save = async (next: string[]) => {
    setTrying(null); setFailed(false);
    try { await (await getRepo()).saveProfile({ mo_wears: next }); bump('success'); } catch { setFailed(true); }
  };
  const says = wait ? `${wait.how} You’re at ${soFar(wait)}.` : count ? 'Drag me round to see the back. What suits me?' : 'Train once, and my first thing is yours to give me.';

  return (
    // He stays in view while the clothes scroll below him.
    <Screen onBack={goBack} scroll={false} title={short ? undefined : `What ${profile.coach_name} wears`}>
      <Speech><Text kind="strong" accessibilityLiveRegion="polite">{says}</Text></Speech>
      <View style={[styles.stage, { height: tall + 6 }]}>
        <View style={{ position: 'absolute', bottom: -tall * 0.38, width: tall * 1.05, height: tall * 1.05, borderRadius: tall, backgroundColor: theme.sun }} />
        <Mo move={wait ? 'think' : 'idle'} mood={wait ? 'happy' : 'proud'} wears={shown} facing={back ? 205 : 0} width={Math.min(width - 40, 340)} height={tall} label={`${profile.coach_name}, wearing ${shown.length ? WARDROBE.filter((w) => shown.includes(w.id)).map((w) => w.title.toLowerCase()).join(', ') : 'nothing extra'}`} />
      </View>
      {failed ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">That wasn’t saved. Try again.</Text> : null}
      <Text kind="label" tone="soft" style={{ marginTop: space.m, marginBottom: space.s }}>{count} of {WARDROBE.length} earned. Tap any of them to try it on.</Text>
      <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll} contentContainerStyle={[styles.grid, { paddingBottom: Math.max(insets.bottom, space.l) }]}>
        {WARDROBE.map((w) => {
          const mine = earned(w), on = shown.includes(w.id), a = all.get(w.needs)!;
          return (
            <Press key={w.id} role="checkbox" checked={mine ? wears.includes(w.id) : false} label={mine ? w.title : `${w.title}, not earned yet. ${a.how} ${soFar(a)}`} hint={mine ? undefined : `${profile.coach_name} tries it on`} onPress={() => { setBack(w.slot === 'back' && !on); if (mine) void save(dress(wears, w.id)); else setTrying(on ? null : w); }}
              face={mine ? theme.card : theme.fill} edge={on ? theme.accent : theme.edge} border={on ? theme.accent : theme.edge} round={radius.m} style={styles.cell} inner={styles.item}>
              <View style={{ opacity: mine ? 1 : 0.45 }}><WearPicture id={w.id} size={84} /></View>
              <Text kind="label" center>{w.title}</Text>
              <View style={styles.state}>
                <Icon name={mine ? 'check' : 'lock'} size={14} color={mine ? (on ? theme.hue.train.text : 'transparent') : theme.soft} width={2.6} />
                <Text kind="small" style={{ color: on && mine ? theme.hue.train.text : theme.soft }}>{mine ? (on ? 'On' : 'Yours') : soFar(a)}</Text>
              </View>
            </Press>
          );
        })}
        {wears.length ? <Button kind="text" style={{ width: '100%' }} title="Take everything off" onPress={() => void save([])} /> : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden', marginTop: space.s },
  scroll: { flex: 1, marginHorizontal: -gutter },
  grid: { paddingHorizontal: gutter, paddingTop: 2, flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  cell: { flexBasis: '30%', flexGrow: 1, maxWidth: '32.4%' },
  item: { alignItems: 'center', gap: 2, paddingVertical: space.s, paddingHorizontal: space.xs },
  state: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
