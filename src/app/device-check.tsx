import { useRepo } from '@/db';
import { GpsCheck } from '@/device/GpsCheck';
import { PoseCheck } from '@/device/PoseCheck';
import { space } from '@/design/tokens';
import { goBack, Screen, Section, Text } from '@/design/ui';
import { agreement } from '@/domain/repCount';

export default function DeviceCheck() {
  const { data: sets } = useRepo((repo) => repo.sets());
  const { sets: counted, kept } = agreement(sets ?? []);
  return (
    <Screen onBack={goBack} title="Phone check">
      <Text tone="soft">See whether your phone finds your joints well enough to count reps, and whether GPS keeps recording while the phone is locked.</Text>
      <Section title="Camera"><PoseCheck /></Section>
      <Section title="Camera counting (beta)">
        <Text>{counted ? `The camera has counted ${counted} ${counted === 1 ? 'set' : 'sets'} for you. You left its number as it was in ${kept}, and corrected it in ${counted - kept}.` : 'The camera hasn’t counted a set for you yet. Start a workout with push-ups, squats or a plank and tap “Use the camera”.'}</Text>
        <Text tone="soft" style={{ marginTop: space.s }}>To test it, count along yourself and correct the number when it’s wrong. A set you don’t check looks right here even if it isn’t.</Text>
      </Section>
      <Section title="GPS"><GpsCheck /></Section>
    </Screen>
  );
}
