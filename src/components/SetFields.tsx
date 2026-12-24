import { StyleSheet, View } from 'react-native';

import type { Exercise } from '@/content/library';
import { space } from '@/design/tokens';
import type { SetEntry } from '@/domain/evidence';

import { NumberField } from './NumberField';

export type SetValues = Omit<SetEntry, 'step_id' | 'day'>;

/** The numbers of one set, all editable, in the units that fit the exercise. */
export function SetFields({ exercise, name, value, onChange }: { exercise: Pick<Exercise, 'measure' | 'weighted' | 'category' | 'rule'>; name: string; value: SetValues; onChange: (change: Partial<SetValues>) => void }) {
  const { measure } = exercise;
  const km = measure === 'distance' && exercise.rule.amount >= 1000;
  const long = measure === 'hold' && exercise.rule.amount >= 600;
  return (
    <View style={styles.fields}>
      {exercise.weighted ? <NumberField label={`${name}, kilograms`} unit="kg" value={value.weight_kg ?? 0} max={1000} onChange={(n) => onChange({ weight_kg: n || null })} /> : null}
      {measure === 'reps' ? <NumberField whole label={`${name}, reps`} unit="reps" value={value.reps ?? 0} max={1000} onChange={(reps) => onChange({ reps })} /> : null}
      {measure === 'hold' ? long
        ? <NumberField label={`${name}, minutes`} unit="minutes" value={Math.round((value.seconds ?? 0) / 6) / 10} max={1440} onChange={(n) => onChange({ seconds: Math.round(n * 60) })} />
        : <NumberField whole label={`${name}, seconds`} unit="seconds" value={value.seconds ?? 0} max={7200} onChange={(seconds) => onChange({ seconds })} /> : null}
      {long && exercise.category === 'running' ? <NumberField label={`${name}, kilometres`} unit="km" value={Math.round((value.metres ?? 0) / 10) / 100} max={500} onChange={(n) => onChange({ metres: Math.round(n * 1000) || null })} /> : null}
      {measure === 'distance' ? (
        <>
          <NumberField label={`${name}, ${km ? 'kilometres' : 'metres'}`} unit={km ? 'km' : 'm'} value={km ? Math.round((value.metres ?? 0) / 10) / 100 : value.metres ?? 0} max={km ? 500 : 9999} onChange={(n) => onChange({ metres: Math.round(km ? n * 1000 : n) })} />
          <NumberField label={`${name}, minutes`} unit="minutes" value={Math.round((value.seconds ?? 0) / 0.6) / 100} max={1440} onChange={(n) => onChange({ seconds: Math.round(n * 60) || null })} />
        </>
      ) : null}
      {measure === 'attempts' ? (
        <>
          <NumberField whole label={`${name}, clean`} unit="clean of" value={value.successes ?? 0} max={1000} onChange={(successes) => onChange({ successes, attempts: Math.max(successes, value.attempts ?? 0) })} />
          <NumberField whole label={`${name}, tries`} unit="tries" value={value.attempts ?? 0} max={1000} onChange={(attempts) => onChange({ attempts, successes: Math.min(attempts, value.successes ?? 0) })} />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ fields: { flexDirection: 'row', flexWrap: 'wrap', gap: space.m, flex: 1 } });
