import { View } from 'react-native';

import { space } from '@/design/tokens';
import { Field } from '@/design/ui';
import type { Day } from '@/domain/dates';

export type TypedDay = { day: string; month: string; year: string };
export const typed = (day: Day | null): TypedDay => { const [y = '', m = '', d = ''] = day?.split('-') ?? []; return { day: d.replace(/^0/, ''), month: m.replace(/^0/, ''), year: y }; };

/** A date in three small fields. It may be years ago, so stepping through days would take too long. */
export function DayFields({ value, onChange }: { value: TypedDay; onChange: (value: TypedDay) => void }) {
  const field = (key: keyof TypedDay, label: string, length: number, placeholder: string) => (
    <View style={{ flex: key === 'year' ? 1.4 : 1 }}>
      <Field label={label} value={value[key]} onChangeText={(text) => onChange({ ...value, [key]: text.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={length} placeholder={placeholder} />
    </View>
  );
  return <View style={{ flexDirection: 'row', gap: space.s }}>{field('day', 'Day', 2, '7')}{field('month', 'Month', 2, '3')}{field('year', 'Year', 4, '2026')}</View>;
}
