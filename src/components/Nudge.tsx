import { View } from 'react-native';

import { space } from '@/design/tokens';
import { IconButton, Text } from '@/design/ui';
import { sayTime, toMinutes, toTime } from '@/domain/sleep';

/** A time on the clock, moved in steps of 15 minutes. */
export function Time({ label, value, onChange, wide }: { label: string; value: string; onChange: (time: string) => void; wide?: boolean }) {
  const by = (n: number) => onChange(toTime(toMinutes(value) + n));
  return <Nudge column={!wide} label={label} text={sayTime(value)} onLess={() => by(-15)} onMore={() => by(15)} />;
}

export function Nudge({ label, text, onLess, onMore, column }: { label: string; text: string; onLess: () => void; onMore: () => void; column?: boolean }) {
  const buttons = (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      <IconButton icon="minus" label={`${label}: 15 minutes earlier or less`} filled onPress={onLess} />
      <IconButton icon="plus" label={`${label}: 15 minutes later or more`} filled onPress={onMore} />
    </View>
  );
  return (
    <View style={column ? { flex: 1, alignItems: 'center', gap: space.xs } : { flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      <View style={column ? { alignItems: 'center' } : { flex: 1 }}><Text kind="small" tone="soft">{label}</Text><Text kind="heading">{text}</Text></View>
      {buttons}
    </View>
  );
}
