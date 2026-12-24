import { GpsCheck } from '@/device/GpsCheck';
import { PoseCheck } from '@/device/PoseCheck';
import { goBack, Screen, Section, Text } from '@/design/ui';

export default function DeviceCheck() {
  return (
    <Screen onBack={goBack} title="Phone check">
      <Text tone="soft">This page shows whether your phone keeps recording a run with the screen off, and whether its camera can follow your body. Counting reps with the camera comes in a later version.</Text>
      <Section title="Camera"><PoseCheck /></Section>
      <Section title="GPS"><GpsCheck /></Section>
    </Screen>
  );
}
