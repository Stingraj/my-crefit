import type { Exercise } from '@/content/library';
import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { Card, Text } from '@/design/ui';
import { sorePlaces } from '@/domain/sore';
import type { History } from '@/domain/today';
import { tooHard } from '@/domain/workouts';

/** Speaks up when an exercise works something that hurts, or is more than a health condition allows. */
export function HealthNote({ exercise, history }: { exercise: Exercise; history: History }) {
  const theme = useTheme();
  const why = sorePlaces(history).why(exercise);
  const text = [
    why ? `This ${why}. Leave it out for now.` : '',
    tooHard(exercise, history.profile) ? `You told me a health condition limits your training. ${exercise.doctorFirst ? 'This one can be risky then' : 'This is more than light work'}, so ask your doctor first.` : '',
  ].filter(Boolean).join(' ');
  return text ? <Card tint={theme.errorTint} style={{ marginTop: space.m }}><Text>{text}</Text></Card> : null;
}
