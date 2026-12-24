import { answersTo, buildLibrary, inCategory, STANDARD, type OwnExercise } from '@/content/library';
import { formatBest, bestOf, EMPTY_SET, ladderProgress, qualifyingDays, setText, stageOf, type SetEntry } from '@/domain/evidence';

const trick: OwnExercise = {
  id: 'own-1', title: 'Varial kickflip', category: 'skating', measure: 'attempts', level: 3, rule: { sets: 1, tries: 10, amount: 4, days: 2, mastered: 3 },
  is_skill: true, per_side: false, weighted: false, loads: ['ankle'], how: '', deleted_at: null,
};
const set = (step_id: string, day: string, values: Partial<SetEntry>): SetEntry => ({ ...EMPTY_SET, step_id, day, ...values });

describe('exercise library', () => {
  it('gives every exercise a unique id, a full lesson and a reachable target', () => {
    expect(new Set(STANDARD.all.map((e) => e.id)).size).toBe(STANDARD.all.length);
    for (const e of STANDARD.all) {
      expect([e.id, !!e.setup && !!e.mistake && !!e.easier && !!e.harder && e.cues.length > 0]).toEqual([e.id, true]);
      expect([e.id, e.rule.sets > 0 && e.rule.amount > 0 && e.rule.days > 0]).toEqual([e.id, true]);
      if (e.measure === 'attempts') expect([e.id, e.rule.amount <= e.rule.tries!]).toEqual([e.id, true]);
    }
  });

  it('covers every exercise the brief names', () => {
    const titles = STANDARD.all.map((e) => e.title.toLowerCase()).join('\n');
    for (const word of ['push-up', 'pull-up', 'chin-up', 'dip', 'squat', 'lunge', 'plank', 'handstand', 'muscle-up', 'burpee']) expect(titles).toContain(word);
  });

  it('lists every yoga pose under Yoga, also those with another home', () => {
    const yoga = STANDARD.all.filter((e) => inCategory(e, 'yoga'));
    expect(yoga.length).toBeGreaterThanOrEqual(20);
    for (const id of ['yoga-sun', 'yoga-tree', 'mob-down-dog', 'flex-seated']) expect(yoga.map((e) => e.id)).toContain(id);
    // The Sanskrit name is what marks a pose.
    for (const e of yoga) expect([e.id, !!e.asana]).toEqual([e.id, true]);
    expect(new Set(yoga.map((e) => e.asana)).size).toBe(yoga.length);
    // Poses that were there before keep their place, so nothing in the history moves.
    expect(STANDARD.find('mob-down-dog')!.category).toBe('mobility');
    expect(inCategory(STANDARD.find('mob-down-dog')!, 'mobility')).toBe(true);
    expect(inCategory(STANDARD.find('push-1')!, 'yoga')).toBe(false);
    expect(inCategory(buildLibrary([{ ...trick, category: 'yoga' }]).find('own-1')!, 'yoga')).toBe(true);
  });

  it('finds poses by both names, and all of them with "yoga"', () => {
    const found = (search: string) => STANDARD.all.filter((e) => answersTo(e, search)).map((e) => e.id);
    expect(found('surya namaskar')).toEqual(['yoga-sun']);
    expect(found(' Shavasana ')).toEqual(['yoga-rest']);
    expect(found('yoga')).toEqual(STANDARD.all.filter((e) => inCategory(e, 'yoga')).map((e) => e.id));
    expect(found('')).toHaveLength(STANDARD.all.length);
    expect(found('kickflip')).not.toHaveLength(0);
  });

  it('keeps the name of a removed exercise but no longer offers it', () => {
    const library = buildLibrary([{ ...trick, deleted_at: '2026-03-01T00:00:00Z' }]);
    expect(library.all.some((e) => e.id === 'own-1')).toBe(false);
    expect(library.find('own-1')).toMatchObject({ title: 'Varial kickflip', deleted: true });
  });

  it('uses the user’s own milestones for a skill', () => {
    const own = buildLibrary([trick]).find('own-1')!;
    const day = (d: string) => set('own-1', d, { attempts: 10, successes: 4 });
    expect(stageOf(own, [])).toBe('Not started');
    expect(stageOf(own, [set('own-1', '2026-03-01', { attempts: 10, successes: 1 })])).toBe('Learning');
    expect(stageOf(own, [day('2026-03-01')])).toBe('Practicing');
    expect(stageOf(own, ['2026-03-01', '2026-03-02'].map(day))).toBe('Consistent');
    expect(stageOf(own, ['2026-03-01', '2026-03-02', '2026-03-03'].map(day))).toBe('Mastered');
  });

  it('changes targets of skills only, on the ladder too', () => {
    const rule = { sets: 1, tries: 5, amount: 1, days: 1 };
    const skill = STANDARD.ladders.find((l) => l.id === 'skateboard')!;
    const step = skill.steps[0].id;
    const library = buildLibrary([], [{ step_id: step, rule }, { step_id: 'push-2', rule }]);
    expect(library.find(step)!.rule).toEqual(rule);
    expect(library.find('push-2')!.rule).toEqual(STANDARD.find('push-2')!.rule);
    const ladder = library.ladders.find((l) => l.id === skill.id)!;
    expect(ladderProgress(ladder, [set(step, '2026-03-01', { attempts: 5, successes: 1 })]).current).toBe(1);
  });
});

describe('counting sets', () => {
  it('needs both sides for exercises done one side at a time', () => {
    const e = STANDARD.all.find((x) => x.perSide && x.measure === 'reps')!;
    const one = set(e.id, '2026-03-01', { reps: e.rule.amount });
    expect(qualifyingDays(e, Array(e.rule.sets).fill(one))).toEqual([]);
    expect(qualifyingDays(e, Array(e.rule.sets * 2).fill(one))).toEqual(['2026-03-01']);
  });

  it('ranks lifts by weight first, then by reps', () => {
    const e = STANDARD.all.find((x) => x.weighted)!;
    const sets = [set(e.id, '2026-03-01', { reps: 12, weight_kg: 40 }), set(e.id, '2026-03-02', { reps: 5, weight_kg: 50 }), set(e.id, '2026-03-03', { reps: 6, weight_kg: 50 }), set(e.id, '2026-03-04', { reps: 6, weight_kg: 50 })];
    const best = bestOf(e, sets)!;
    expect(best).toMatchObject({ amount: 6, weight: 50, day: '2026-03-03' });
    expect(formatBest(e, best)).toBe('50 kg for 6 reps');
    expect(setText(e, sets[0]!)).toBe('40 kg, 12 reps');
  });

  it('writes out a run with its time and pace', () => {
    const run = STANDARD.all.find((x) => x.category === 'running' && x.measure === 'distance')!;
    expect(setText(run, set(run.id, '2026-03-01', { metres: 5000, seconds: 1650 }))).toBe('5 km in 27:30, 5:30 per km');
  });
});
