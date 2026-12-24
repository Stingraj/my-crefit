import { GpsCheck } from '@/device/GpsCheck';
import { PoseCheck } from '@/device/PoseCheck';
import { goBack, Screen, Section, Text } from '@/design/ui';

export default function DeviceCheck() {
  return (
    <Screen onBack={goBack} title="Phone check">
      <Text tone="soft">Camera rep counting comes in a later version. This page shows whether your phone is ready for it, and whether GPS keeps recording while the phone is locked.</Text>
      <Section title="Camera"><PoseCheck /></Section>
      <Section title="GPS"><GpsCheck /></Section>
    </Screen>
  );
}
