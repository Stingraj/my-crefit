import { Camera, GeoJSONSource, Layer, Map } from '@maplibre/maplibre-react-native';
import { useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { useSetting } from '@/db/settings';
import { useTheme } from '@/design/theme';
import { line, space } from '@/design/tokens';
import { Button, Text } from '@/design/ui';

import { RouteLine } from './RouteLine';
import type { RouteMapProps } from './types';

/**
 * The only file that knows the map service: MapLibre draws, OpenFreeMap serves OpenStreetMap data.
 * It is free, needs no key and allows commercial use, but promises no uptime. To change the
 * service, change these addresses and the credit.
 */
const STYLES = { light: 'https://tiles.openfreemap.org/styles/positron', dark: 'https://tiles.openfreemap.org/styles/fiord' };
const CREDIT = '© OpenStreetMap, OpenMapTiles, OpenFreeMap';
const CREDIT_PAGE = 'https://www.openstreetmap.org/copyright';

export function RouteMap(props: RouteMapProps) {
  const { legs, here, label, children } = props;
  const theme = useTheme();
  const [background] = useSetting('mapBackground', true);
  const [failed, setFailed] = useState(false);
  // Once someone moves the map, it stays where they put it.
  const [moved, setMoved] = useState(false);
  const route = useMemo((): GeoJSON.Feature => ({ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: legs.filter((leg) => leg.length > 1).map((leg) => leg.map((p) => [p[1], p[0]])) } }), [legs]);

  const all = legs.flat();
  if (!background || failed || !(here || all.length)) {
    return (
      <RouteLine {...props}>
        {failed ? <Text kind="small" tone="soft" style={styles.credit}>The map couldn’t load. Your route is still recorded.</Text> : null}
        {children}
      </RouteLine>
    );
  }
  const head = here ? [here.longitude, here.latitude] : [all.at(-1)![1], all.at(-1)![0]];
  const bounds = (): [number, number, number, number] => {
    const edge = 0.0006; // About 60 metres, so a short route isn't zoomed in to a single house.
    const [lats, lngs] = [all.map((p) => p[0]), all.map((p) => p[1])];
    const least = (ns: number[]) => ns.reduce((a, b) => Math.min(a, b));
    const most = (ns: number[]) => ns.reduce((a, b) => Math.max(a, b));
    return [least(lngs) - edge, least(lats) - edge, most(lngs) + edge, most(lats) + edge];
  };

  return (
    <View style={styles.frame}>
      <Map style={StyleSheet.absoluteFill} mapStyle={theme.dark ? STYLES.dark : STYLES.light} androidView="texture" accessibilityLabel={label}
        attribution={false} logo={false} compass={false} touchRotate={false} touchPitch={false}
        onDidFailLoadingMap={() => setFailed(true)}
        onRegionWillChange={({ nativeEvent }) => { if (here && nativeEvent.userInteraction) setMoved(true); }}>
        {here
          ? <Camera initialViewState={{ center: [here.longitude, here.latitude], zoom: 16 }} {...(!moved && { center: [here.longitude, here.latitude] as [number, number], zoom: 16, duration: 900, easing: 'linear' as const })} />
          : <Camera initialViewState={{ bounds: bounds(), padding: { top: 36, right: 36, bottom: 36, left: 36 } }} />}
        <GeoJSONSource id="route" data={route}>
          <Layer id="route-edge" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': theme.background, 'line-width': line.thick + 4 }} />
          <Layer id="route-line" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': theme.ink, 'line-width': line.thick - 1 }} />
        </GeoJSONSource>
        <GeoJSONSource id="head" data={{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: head } }}>
          <Layer id="head-dot" type="circle" paint={{ 'circle-radius': 8, 'circle-color': theme.accent, 'circle-stroke-color': theme.ink, 'circle-stroke-width': line.thin + 1 }} />
        </GeoJSONSource>
      </Map>
      <Pressable accessibilityRole="link" accessibilityLabel={`Map data: ${CREDIT}`} hitSlop={10} onPress={() => void Linking.openURL(CREDIT_PAGE)} style={[styles.credit, { backgroundColor: theme.background }]}>
        <Text kind="small" tone="soft" style={styles.creditText}>{CREDIT}</Text>
      </Pressable>
      {moved ? <Button kind="quiet" title="Follow me" style={styles.follow} onPress={() => setMoved(false)} /> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  credit: { position: 'absolute', left: space.s, bottom: space.s, paddingHorizontal: space.xs, borderRadius: 4, opacity: 0.9 },
  creditText: { fontSize: 11, lineHeight: 15 },
  follow: { position: 'absolute', right: space.s, bottom: space.s, minHeight: 48, paddingHorizontal: space.l, paddingVertical: space.s },
});
