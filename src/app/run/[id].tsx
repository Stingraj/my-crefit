import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DistanceChart } from '@/components/DistanceChart';
import { RouteMap } from '@/components/RouteMap';
import { Splits } from '@/components/Splits';
import { Waiting } from '@/components/State';
import { getRepo, useRepo, type Run } from '@/db';
import { space } from '@/design/tokens';
import { Button, goBack, Screen, Section, Text } from '@/design/ui';
import { clock, dayLabel } from '@/domain/dates';
import { formatPace } from '@/domain/evidence';
import { heightSeries, paceLimit, paceSeries, splits, summary } from '@/domain/route';
import { confirm } from '@/lib/confirm';
import { useToday } from '@/lib/history';
import { removeSharedFiles } from '@/lib/shareFile';

export default function RunScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: run, error, retry } = useRepo((repo) => repo.run(id), id);
  if (run === undefined) return <Waiting error={error} retry={retry} />;
  if (!run) return <Screen onBack={goBack} title="Run"><Text>This run was deleted.</Text></Screen>;
  return <RunPage run={run} />;
}

/** Everything about one finished run, worked out from its saved points. */
function RunPage({ run }: { run: Run }) {
  const today = useToday();
  const { points } = run;
  const total = summary(points);
  const pace = paceSeries(points), heights = heightSeries(points), rows = splits(points);
  const values = heights.map((h) => h.value);
  const [failed, setFailed] = useState(false);

  const remove = async () => {
    if (!await confirm('Delete this run?', 'Its route, splits and charts are deleted from this phone for good.', 'Delete')) return;
    setFailed(false);
    try { removeSharedFiles(); await (await getRepo()).deleteRun(run.id); goBack(); } catch { setFailed(true); }
  };

  return (
    <Screen onBack={goBack} title={run.title} right={<Button kind="text" title="Rename" onPress={() => router.push(`/run/rename?id=${run.id}`)} />}>
      <Text tone="soft">{dayLabel(run.day, today)}{run.sample ? '. This is a sample run, so it doesn’t count.' : ''}</Text>
      <View style={styles.figures}>
        <Figure value={`${(total.metres / 1000).toFixed(1)} km`} name="Distance" />
        <Figure value={clock(total.seconds)} name="Time" />
        {total.pace === null ? null : <Figure value={clock(total.pace)} name="Pace per km" />}
        {total.climb === null ? null : <Figure value={`${total.climb} m`} name="Climbed" />}
      </View>

      <View style={styles.map}>{points.length ? <RouteMap points={points} /> : <Text tone="soft">No route was recorded.</Text>}</View>

      {rows.length ? <Section title="Splits"><Splits splits={rows} /></Section> : null}
      {total.pace === null ? <Text tone="soft" style={styles.map}>This run is too short for splits and charts.</Text> : (
        <>
          <Section title="Pace">
            <DistanceChart id="pace" series={pace} sizes={[5, 10, 15, 30, 60]} format={formatPace} tick={clock} invert limit={paceLimit(points)}
              headline={formatPace(total.pace)} detail="Average. Higher is faster. Tap to read a point."
              summary={`Pace along the route, between ${clock(Math.min(...pace.map((p) => p.value)))} and ${formatPace(Math.max(...pace.map((p) => p.value)))}`} />
          </Section>
          <Section title="Elevation">
            {values.length ? (
              <DistanceChart id="height" series={heights} sizes={[5, 10, 20, 50, 100]} format={(m) => `${Math.round(m)} m`} tick={(m) => `${m} m`}
                headline={`${Math.round(Math.min(...values))} to ${Math.round(Math.max(...values))} m`} detail="Height above the sea. Tap to read a point."
                summary={`Height along the route, between ${Math.round(Math.min(...values))} and ${Math.round(Math.max(...values))} metres above the sea`} />
            ) : <Text tone="soft">Your phone recorded no heights on this run.</Text>}
          </Section>
        </>
      )}

      <Button style={{ marginTop: space.xxl }} title="Share as image" onPress={() => router.push(`/run/share?id=${run.id}`)} />
      <Button kind="danger" title="Delete this run" onPress={() => void remove()} />
      {failed ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">The run wasn’t deleted. Try again.</Text> : null}
    </Screen>
  );
}

function Figure({ value, name }: { value: string; name: string }) {
  return (
    <View style={styles.figure}>
      <Text kind="figure">{value}</Text>
      <Text kind="small" tone="soft">{name}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  figures: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.m, marginTop: space.l },
  figure: { width: '50%' },
  map: { marginTop: space.xl },
});
