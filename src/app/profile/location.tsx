import { Linking, Platform, View } from 'react-native';

import { getRepo } from '@/db';
import { useSetting } from '@/db/settings';
import { space } from '@/design/tokens';
import { Button, Choice, goBack, Screen, Section, Text } from '@/design/ui';
import { confirm } from '@/lib/confirm';
import { removeExport } from '@/lib/export';
import { useOutings } from '@/lib/outings';
import { clearMapCache } from '@/map/cache';

/** What happens with someone's location, and the switches for it. */
export default function LocationScreen() {
  const [keep, setKeep] = useSetting('keepRoutes', true);
  const [map, setMap] = useSetting('mapBackground', true);
  const { data } = useOutings();
  const count = Object.keys(data?.shapes ?? {}).length;
  const remove = async () => {
    if (await confirm(`Delete ${count === 1 ? 'your saved route' : `all ${count} saved routes`}?`, 'The lines on the map are deleted for good. Your distances, times and records stay.', 'Delete')) {
      await (await getRepo()).deleteRoutes();
      removeExport(); // An export holds the routes too.
      await clearMapCache().catch(() => undefined);
    }
  };
  return (
    <Screen onBack={goBack} title="Location and routes">
      <Text>MOTION records your location only between Start and Finish of a run, walk, ride or skate, also while the screen is locked. Your phone shows a sign while it does.</Text>
      <Text style={{ marginTop: space.m }}>Routes stay on this phone. With an account, only distance, time, kilometre times and speed are copied to it.{Platform.OS === 'ios' ? ' If you back up your phone to iCloud, your own backup includes the routes.' : ''}</Text>
      <View style={{ marginTop: space.xl }}>
        <Choice multi selected={[...(keep ? ['keep'] : []), ...(map ? ['map'] : [])]} onToggle={(value) => (value === 'keep' ? setKeep(!keep) : setMap(!map))}
          options={[
            { value: 'keep', label: 'Save the route when I record', detail: 'Without it, only the numbers are saved.' },
            { value: 'map', label: 'Show a map behind routes', detail: 'The map comes from OpenFreeMap. It sees your internet address and which area is on the screen, but not your name or your route.' },
          ]} />
      </View>
      <Section title="Saved routes">
        <Text tone="soft">{count ? `${count} ${count === 1 ? 'route is' : 'routes are'} saved on this phone.` : 'No route is saved on this phone.'}</Text>
        {count ? <Button kind="danger" title={count === 1 ? 'Delete this route' : 'Delete all routes'} onPress={() => void remove()} /> : null}
      </Section>
      {Platform.OS === 'web' ? null : <Button kind="quiet" style={{ marginTop: space.xl }} title="Open the phone’s location settings" onPress={() => void Linking.openSettings()} />}
    </Screen>
  );
}
