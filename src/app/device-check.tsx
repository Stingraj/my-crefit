import { GpsCheck } from '@/device/GpsCheck';
import { PoseCheck } from '@/device/PoseCheck';
import { goBack, Screen, Section, Text } from '@/design/ui';

export default function DeviceCheck() {
  return (
    <Screen onBack={goBack} title="Phone check">
      <Text tone="soft">Run tracking and camera rep counting come in later versions. This page shows whether your phone can do both.</Text>
      <Section title="Camera"><PoseCheck /></Section>
      <Section title="GPS"><GpsCheck /></Section>
    </Screen>
  );
}
