import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import { line, space } from '@/design/tokens';
import { Text } from '@/design/ui';
import { fitRoute, linePath } from '@/domain/mapView';
import type { RoutePoint } from '@/domain/route';

import { StreetMap } from './StreetMap';

const HEIGHT = 320;
const PADDING = 28;

/** The whole route. The app draws it from the saved points, so it is there without internet. Streets are an extra. */
export function RouteMap({ points }: { points: readonly RoutePoint[] }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const [streets, setStreets] = useState<'loading' | 'streets' | 'none'>('loading');
  const view = width ? fitRoute(points, width, HEIGHT, PADDING) : null;
  const start = view?.line[0], finish = view?.line.at(-1);
  const path = view ? linePath(view.line) : '';
  const stroke = { d: path, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <View>
      <View accessible accessibilityRole="image" accessibilityLabel="Map of your route" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[styles.map, { backgroundColor: theme.fill }]}>
        {view && start && finish ? (
          <>
            <StreetMap lon={view.lon} lat={view.lat} zoom={view.zoom} dark={theme.dark} onState={setStreets} />
            <Svg width={width} height={HEIGHT} pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Path {...stroke} stroke={theme.background} strokeWidth={line.thick + 4} />
              <Path {...stroke} stroke={theme.ink} strokeWidth={line.thick - 1} testID="route" />
              <Circle cx={finish[0]} cy={finish[1]} r={8} fill={theme.accent} stroke={theme.ink} strokeWidth={3} testID="finish-mark" />
              <Circle cx={start[0]} cy={start[1]} r={8} fill={theme.background} stroke={theme.ink} strokeWidth={3} testID="start-mark" />
            </Svg>
          </>
        ) : null}
      </View>
      <View style={styles.legend}>
        <Mark fill={theme.background} name="Start" />
        <Mark fill={theme.accent} name="Finish" />
      </View>
      {streets === 'streets' ? (
        <Text kind="small" tone="soft" accessibilityRole="link" onPress={() => void openBrowserAsync('https://www.openstreetmap.org/copyright')}>
          OpenFreeMap © OpenMapTiles. Data from OpenStreetMap
        </Text>
      ) : <Text kind="small" tone="soft">{streets === 'none' ? 'Streets couldn’t load. Your route is saved on this phone.' : 'Loading streets'}</Text>}
    </View>
  );
}

function Mark({ fill, name }: { fill: string; name: string }) {
  const theme = useTheme();
  return (
    <View style={styles.mark}>
      <View style={[styles.dot, { backgroundColor: fill, borderColor: theme.ink }]} />
      <Text kind="small">{name}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { height: HEIGHT, borderRadius: 16, overflow: 'hidden' },
  legend: { flexDirection: 'row', gap: space.l, marginTop: space.s },
  mark: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2.5 },
});
