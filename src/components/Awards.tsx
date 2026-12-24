import { router, useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { dress } from '@/content/wardrobe';
import { getRepo } from '@/db';
import { useSetting } from '@/db/settings';
import { Sheet } from '@/design/Sheet';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Button, Text } from '@/design/ui';
import { achievements, earnedOnly, type Achievement } from '@/domain/achievements';
import type { History } from '@/domain/today';
import { MoPicture, WearPicture } from '@/mo/Mo';

import { Confetti } from './Confetti';
import { Medal } from './Medal';

const NONE: string[] = [];
const MOST = 6;

/** Celebrates what was earned since the last time, all of it at once. `quiet` holds it back while something else is going on. */
export function Awards({ history, quiet }: { history: History; quiet: boolean }) {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const focused = useIsFocused();
  const [seen, setSeen] = useSetting('seen_awards', NONE);
  const [list, setList] = useState<Achievement[]>([]);
  const [open, setOpen] = useState(false);
  const fresh = earnedOnly(achievements(history)).filter((a) => !seen.includes(a.id));
  const key = fresh.map((a) => a.id).join();

  useEffect(() => {
    if (!key || !focused || quiet || open) return undefined;
    // A moment later, so another sheet or screen has closed by then.
    const timer = setTimeout(() => { setList(fresh); setOpen(true); setSeen([...seen, ...fresh.map((a) => a.id)]); bump('success'); }, 900);
    return () => clearTimeout(timer);
    // `key` stands for `fresh`, which is a new list each time.
  }, [key, focused, quiet, open]);

  const close = () => setOpen(false);
  const wears = list.flatMap((a) => (a.wear ? [a.wear] : []));
  const name = history.profile.coach_name;
  const putOn = async () => {
    close();
    await (await getRepo()).saveProfile({ mo_wears: wears.reduce<string[]>((on, w) => dress(on.filter((id) => id !== w.id), w.id), history.profile.mo_wears) }).catch(() => undefined);
  };
  return (
    <Sheet open={open} onClose={close} title={list.length === 1 ? 'You earned something' : `You earned ${list.length} achievements`}>
      <View style={{ alignItems: 'center', gap: space.m }}>
        <Confetti width={Math.min(width, 560) - 40} height={Math.min(420, height * 0.6)} />
        <MoPicture move="cheer" size={130} />
        <View style={styles.medals}>
          {list.slice(0, MOST).map((a) => (
            <View key={a.id} style={styles.medal}>
              <Medal achievement={a} size={list.length === 1 ? 104 : 72} />
              <Text kind="strong" center>{a.title}</Text>
              {list.length === 1 ? <Text kind="small" tone="soft" center>{a.how}</Text> : null}
            </View>
          ))}
        </View>
        {list.length > MOST ? <Text kind="small" tone="soft">and {list.length - MOST} more</Text> : null}
        {wears.length ? (
          <View style={[styles.wear, { backgroundColor: theme.fill }]}>
            <View style={{ flexDirection: 'row', gap: space.xs }}>{wears.slice(0, 3).map((w) => <WearPicture key={w.id} id={w.id} size={64} />)}</View>
            <Text kind="strong" style={{ flex: 1 }}>{name} can wear {wears.length === 1 ? `something new: ${wears[0]!.title.toLowerCase()}` : `${wears.length} new things`}</Text>
          </View>
        ) : null}
        <View style={{ alignSelf: 'stretch', gap: space.s }}>
          {wears.length ? <Button title={`Put ${wears.length === 1 ? 'it' : 'them'} on`} onPress={() => void putOn()} /> : <Button title="Continue" onPress={close} />}
          <Button kind="text" title="See all achievements" onPress={() => { close(); router.push('/achievements'); }} />
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  medals: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', rowGap: space.m },
  medal: { minWidth: '33%', maxWidth: '100%', paddingHorizontal: space.xs, alignItems: 'center', gap: space.xs },
  wear: { flexDirection: 'row', alignItems: 'center', gap: space.m, alignSelf: 'stretch', padding: space.m, borderRadius: radius.m },
});
