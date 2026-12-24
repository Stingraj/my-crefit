import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Measure, Rule } from '@/content/path';
import { space } from '@/design/tokens';
import { Text } from '@/design/ui';
import { masteredAfter } from '@/domain/evidence';

import { NumberField } from './NumberField';

export const START_RULE: Record<Measure, Rule> = {
  reps: { sets: 3, amount: 10, days: 3 }, hold: { sets: 3, amount: 30, days: 3 }, distance: { sets: 1, amount: 1000, days: 3 }, attempts: { sets: 1, tries: 10, amount: 5, days: 3 },
};

/** Fixes half-typed values, so a target can always be reached and always means something. */
export function cleanRule(rule: Rule, measure: Measure): Rule {
  const days = Math.max(1, rule.days);
  const tries = Math.max(1, rule.tries ?? 10);
  return {
    sets: measure === 'attempts' ? 1 : Math.max(1, rule.sets), amount: measure === 'attempts' ? Math.min(tries, Math.max(1, rule.amount)) : Math.max(1, rule.amount), days,
    ...(measure === 'attempts' && { tries }), ...(rule.mastered !== undefined && { mastered: Math.max(days, rule.mastered) }),
  };
}

/** The evidence a skill or exercise needs, in the user's own numbers. */
export function RuleFields({ measure, rule, onChange, stages }: { measure: Measure; rule: Rule; onChange: (rule: Rule) => void; stages: boolean }) {
  // Large amounts are typed in minutes and kilometres. Fixed while editing, so the unit never jumps.
  const [big] = useState(() => (measure === 'hold' ? rule.amount >= 600 : measure === 'distance' && rule.amount >= 1000));
  const set = (change: Partial<Rule>) => onChange({ ...rule, ...change });
  const size = !big ? 1 : measure === 'hold' ? 60 : 1000;
  const unit = measure === 'reps' ? 'reps' : measure === 'hold' ? (big ? 'minutes' : 'seconds') : big ? 'kilometres' : 'metres';
  return (
    <View style={{ gap: space.l }}>
      <View style={{ gap: space.s }}>
        <Text kind="label">A good day is</Text>
        {measure === 'attempts' ? (
          <View style={styles.fields}>
            <NumberField whole label="Clean tries" unit="clean out of" value={rule.amount} max={1000} onChange={(amount) => set({ amount })} />
            <NumberField whole label="Tries in one day" unit="tries" value={rule.tries ?? 10} max={1000} onChange={(tries) => set({ tries })} />
          </View>
        ) : (
          <View style={styles.fields}>
            <NumberField whole label="Sets" unit={rule.sets === 1 ? 'set of' : 'sets of'} value={rule.sets} max={50} onChange={(sets) => set({ sets })} />
            <NumberField whole={!big} label={`Target ${unit}`} unit={unit} value={Math.round((rule.amount / size) * 100) / 100} max={big ? 1000 : 9999} onChange={(n) => set({ amount: Math.round(n * size) })} />
          </View>
        )}
      </View>
      {stages ? (
        <View style={{ gap: space.s }}>
          <Text kind="label">Consistent after</Text>
          <NumberField whole label="Good days for Consistent" unit={rule.days === 1 ? 'good day' : 'good days'} value={rule.days} max={365} onChange={(days) => set({ days })} />
          <Text kind="label" style={{ marginTop: space.s }}>Mastered after</Text>
          <NumberField whole label="Good days for Mastered" unit="good days" value={rule.mastered ?? masteredAfter(rule)} max={365} onChange={(mastered) => set({ mastered })} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ fields: { flexDirection: 'row', flexWrap: 'wrap', gap: space.m } });
