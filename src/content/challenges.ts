import type { Profile } from '@/db/repo';
import type { MissRule, Task, TaskKind } from '@/domain/challenge';

export type Preset = { id: string; title: string; days: number; rule: MissRule; about: string; tasks: readonly { kind: TaskKind; amount?: number; title?: string }[] };

/** Challenges to start with one tap. All of them can be changed first. */
export const PRESETS: readonly Preset[] = [
  { id: 'week', title: 'First week', days: 7, rule: 'carry', about: 'Three small things a day. A good first try.', tasks: [{ kind: 'move', amount: 10 }, { kind: 'water' }, { kind: 'sleep' }] },
  { id: 'skill', title: 'One skill a day', days: 21, rule: 'carry', about: 'A few minutes with your board, your sword or a handstand, every day.', tasks: [{ kind: 'skill' }] },
  { id: 'month', title: '30 days of showing up', days: 30, rule: 'carry', about: 'Move, drink and sleep. Missed days are added at the end.', tasks: [{ kind: 'move', amount: 15 }, { kind: 'water' }, { kind: 'sleep' }] },
  { id: 'long', title: '75 days', days: 75, rule: 'restart', about: 'Five things a day. Miss one, and you begin again at day 1.', tasks: [{ kind: 'move', amount: 30 }, { kind: 'water' }, { kind: 'food', amount: 3 }, { kind: 'sleep' }, { kind: 'hand', title: 'Read 10 pages' }] },
];

/** Tasks someone ticks by hand. */
export const HAND_IDEAS = ['Read 10 pages', 'Go outside for 10 minutes', 'No sugary drinks', 'No phone in bed', 'Write down three good things'];

/** What can be measured, with the smallest and largest amount that makes sense for every day. */
export const AUTO_TASKS: readonly { kind: Exclude<TaskKind, 'hand'>; label: string; detail: string; step: number; min: number; max: number; unit: string | null }[] = [
  { kind: 'move', label: 'Move', detail: 'Any session counts: training, a run, a walk, yoga or easy mobility', step: 5, min: 5, max: 90, unit: 'minutes' },
  { kind: 'water', label: 'Drink water', detail: 'From the water you log', step: 250, min: 1000, max: 4000, unit: 'ml' },
  { kind: 'sleep', label: 'Sleep', detail: 'From the nights you log', step: 30, min: 360, max: 600, unit: 'hours' },
  { kind: 'food', label: 'Log your meals', detail: 'What and how much doesn’t matter', step: 1, min: 1, max: 4, unit: 'meals' },
  { kind: 'skill', label: 'Practise a skill', detail: 'Skateboard, sword, handstand or another trick', step: 1, min: 1, max: 1, unit: null },
];

/** With a health condition ten minutes a day are enough to begin with. */
const GENTLE = 10;
export function startAmount(kind: TaskKind, profile: Pick<Profile, 'water_target_ml' | 'medical_flag'>, wanted?: number): number {
  switch (kind) {
    case 'move': return profile.medical_flag ? Math.min(GENTLE, wanted ?? GENTLE) : wanted ?? 15;
    case 'water': return Math.min(4000, Math.max(1000, profile.water_target_ml));
    case 'sleep': return wanted ?? 420;
    case 'food': return wanted ?? 3;
    default: return 1;
  }
}

export const presetTasks = (preset: Pick<Preset, 'tasks'>, profile: Pick<Profile, 'water_target_ml' | 'medical_flag'>): Task[] =>
  preset.tasks.map((t, i) => ({ id: t.kind === 'hand' ? `hand-${i}` : t.kind, kind: t.kind, amount: startAmount(t.kind, profile, t.amount), ...(t.title ? { title: t.title } : {}) }));
