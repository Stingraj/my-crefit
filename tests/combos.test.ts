import { FITS, READY } from '@/content/combos';
import { areasOf, buildLibrary, inCategory, kindOf, needsOf, STANDARD, type OwnExercise } from '@/content/library';
import type { Equipment } from '@/content/path';
import { TESTS } from '@/domain/bodyCheck';
import { bodyPlan } from '@/domain/body';
import { clash, comboDraft, comboSteps, danger, riskOf, ideas, ideaOfTheDay, twist, whyNot, type Idea } from '@/domain/combos';
import { addDays } from '@/domain/dates';
import { EMPTY_SET, stageOf, type SetEntry } from '@/domain/evidence';
import { burnedOn } from '@/domain/energy';
import { outdoorKind, tripsOf } from '@/domain/outings';
import { runsOf } from '@/domain/running';
import { totals } from '@/domain/stats';
import { sorePlaces } from '@/domain/sore';
import { decide, type History } from '@/domain/today';
import { buildWorkout, tooHard } from '@/domain/workouts';
import { MOVES } from '@/mo/moves';
import type { TrainingSet } from '@/db/repo';

import { EMPTY_HISTORY, SAVED_PROFILE } from './support/db';

const own: OwnExercise = {
  id: 'own-1', title: 'Ollie and squats', category: 'combos', measure: 'attempts', level: 2, rule: { sets: 1, tries: 5, amount: 3, days: 3 }, is_skill: true, per_side: false, weighted: false,
  loads: [], how: 'One ollie, then five squats.', deleted_at: null, parts: ['skateboard-3', 'legs-1'], style: 'row',
};
const GEAR: Equipment[] = ['bar', 'weights', 'skateboard', 'practice_sword'];
const person = (change: Partial<History['profile']> = {}, rest: Partial<History> = {}): History => ({ ...EMPTY_HISTORY, today: '2026-03-10', ...rest, profile: { ...SAVED_PROFILE, equipment: GEAR, experience: 'regular', ...change } });
let n = 0;
const set = (step_id: string, day: string, values: Partial<SetEntry>): TrainingSet => ({ ...EMPTY_SET, id: `s${++n}`, session_id: `x-${day}`, position: 0, step_id, day, ...values });
const sameIds = (a: readonly string[], b: readonly string[]) => [...a].sort().join() === [...b].sort().join();
const key = (i: Idea) => [...i.parts].sort().join('+');

describe('a combo as an exercise', () => {
  const find = (id: string) => STANDARD.find(id)!;

  it('knows skating while juggling, with everything both parts ask for', () => {
    const combo = find('combo-skate-juggle');
    expect(combo).toMatchObject({ category: 'combos', style: 'together', parts: ['sk8-cruise', 'bal-juggle'], skill: true, move: 'skateJuggle' });
    expect(needsOf(combo)).toEqual(['skateboard']);
    expect([...combo.loads].sort()).toEqual(['ankle', 'elbow', 'knee', 'shin', 'shoulder', 'wrist']);
    expect(areasOf(combo)).toEqual(['skateboard']);
    expect(combo.caution).toMatch(/helmet/i);
  });

  it('is one level harder than its hardest part when done at the same time, and as hard as it in a row', () => {
    for (const c of READY) {
      const top = Math.max(...c.parts.map((p) => find(p).level));
      expect([c.id, find(c.id).level]).toEqual([c.id, c.style === 'together' ? Math.min(4, top + 1) : top]);
    }
  });

  it('only uses parts that exist, that are not combos, and that do not get in each other’s way', () => {
    expect(READY.length).toBeGreaterThanOrEqual(12);
    for (const c of READY) {
      expect(c.parts.length).toBeGreaterThan(1);
      for (const p of c.parts) expect([c.id, p, !!STANDARD.find(p), STANDARD.find(p)?.category !== 'combos']).toEqual([c.id, p, true, true]);
      if (c.style === 'together') expect([c.id, clash(c.parts)]).toEqual([c.id, null]);
      expect(MOVES).toHaveProperty(find(c.id).move);
    }
  });

  it('carries what the parts say into the user’s own combo', () => {
    const combo = buildLibrary([own]).find('own-1')!;
    expect(combo).toMatchObject({ own: true, style: 'row', parts: ['skateboard-3', 'legs-1'], setup: 'One ollie, then five squats.' });
    expect(needsOf(combo)).toEqual(['skateboard']);
    expect([...combo.loads].sort()).toEqual(['ankle', 'hip', 'knee', 'shin']);
    expect(areasOf(combo)).toEqual(['skateboard', 'legs']);
    expect(inCategory(combo, 'combos')).toBe(true);
    expect(kindOf(combo)).toBe('legs');
  });

  it('warns about what its parts warn about, and about a moving board', () => {
    const caution = (parts: string[], style: 'together' | 'row') => buildLibrary([{ ...own, parts, style }]).find('own-1')!.caution;
    expect(caution(['sk8-cruise', 'cal-boxing'], 'together')).toMatch(/helmet/i);
    expect(caution(['cal-wall-sit', 'cal-boxing'], 'together')).toBeUndefined();
    const warned = STANDARD.all.find((e) => e.caution && !e.parts)!;
    expect(caution([warned.id, 'legs-1'], 'row')).toContain(warned.caution);
  });

  it('warns on any board, also with a trick of your own', () => {
    const trick: OwnExercise = { ...own, id: 'trick', title: 'My trick', category: 'skating', parts: [], style: null };
    expect(buildLibrary([trick, { ...own, id: 'both', parts: ['trick', 'bal-juggle'], style: 'together' }]).find('both')!.caution).toMatch(/helmet/i);
  });
  it('still opens when a part was removed or never arrived on this phone', () => {
    const part: OwnExercise = { ...own, id: 'own-2', title: 'My trick', category: 'skating', parts: [], style: null, loads: ['wrist'], deleted_at: '2026-03-01T00:00:00Z' };
    expect(buildLibrary([part, { ...own, parts: ['own-2', 'gone'] }]).find('own-1')).toMatchObject({ parts: ['own-2', 'gone'], loads: ['wrist'] });
  });

  it('is left out for a painful place that only one part loads, and for a health condition', () => {
    const combo = find('combo-skate-juggle');
    expect(sorePlaces(person({ pain_areas: ['ankle'] })).why(combo)).toBe('loads your foot or ankle');
    expect(tooHard(combo, person({ medical_flag: true }).profile)).toBe(true);
    // Hard work stays hard work, also inside a light looking combo.
    expect(tooHard(find('combo-wall-box'), person({ medical_flag: true }).profile)).toBe(true);
  });

  it('needs the equipment of every part', () => {
    const def = { id: 'x', title: 'X', about: '', focus: 'Strength' as const, effort: 'Easy' as const, move: 'idle' as const, slots: [{ exercise: 'combo-skate-juggle' }] };
    expect(buildWorkout(def, person({ equipment: [] })).left).toEqual([{ title: 'Skate and juggle', why: 'needs equipment' }]);
    expect(buildWorkout(def, person()).plan).toHaveLength(1);
  });

  it('counts for the areas of its parts, so the coach does not ask for the same legs again tomorrow', () => {
    const check = { id: 'c', day: '2026-03-01', finished_at: '2026-03-01T08:00:00Z', results: [{ test: 'push_ups' as const, value: 40, pain: false }] };
    const h = person({ goals: ['strength'], days_per_week: 6 }, { checks: [check], sets: [set('combo-squat-press', '2026-03-09', { reps: 8, weight_kg: 10 })] });
    const trained = decide(h).plan.flatMap((p) => areasOf(h.library.find(p.step_id)!));
    expect(trained).not.toContain('legs');
    expect(trained).not.toContain('push');
  });

  it('can be recorded with GPS when it is one long piece on the move', () => {
    const jog = find('combo-jog-juggle');
    expect(outdoorKind(jog)).toBe('run');
    expect(outdoorKind(find('combo-skate-juggle'))).toBeNull(); // Three short sets are timed, not tracked.
    const session = { id: 'x-2026-03-09', day: '2026-03-09', title: 'Joggling', plan: [], started_at: '2026-03-09T08:00:00Z', finished_at: '2026-03-09T09:00:00Z', feeling: null, shoe_id: null };
    const trips = tripsOf('run', { sessions: [session], sets: [set('combo-jog-juggle', '2026-03-09', { metres: 800, seconds: 400 })], library: STANDARD, outings: [] });
    expect(trips).toMatchObject([{ metres: 800, seconds: 400 }]);
  });

  it('counts joggling as a run everywhere, and as energy', () => {
    const session = { id: 'x-2026-03-09', day: '2026-03-09', title: 'Joggling', plan: [], started_at: '2026-03-09T08:00:00Z', finished_at: '2026-03-09T08:30:00Z', feeling: null, shoe_id: null };
    const did = (step: string) => ({ sessions: [session], sets: [{ ...set(step, '2026-03-09', { metres: 4000, seconds: 1800 }), session_id: session.id }], library: STANDARD });
    const joggled = did('combo-jog-juggle'), ran = did('run-easy');
    expect(runsOf(joggled.sets, STANDARD)).toEqual(runsOf(ran.sets, STANDARD));
    expect(totals(joggled, '2026-03-09', '2026-03-09')).toEqual(totals(ran, '2026-03-09', '2026-03-09'));
    const weights = [{ id: 'w', day: '2026-03-01', kg: 60 }];
    expect(burnedOn({ ...joggled, weights }, '2026-03-09')).toBe(burnedOn({ ...ran, weights }, '2026-03-09'));
  });
});

describe('what fits together', () => {
  it('needs hands and feet that are free for each other', () => {
    expect(clash(['bal-juggle', 'cal-boxing'])).toBe('Both need your hands at the same time.');
    expect(clash(['cal-wall-sit', 'balance-1'])).toBe('Both need your feet at the same time.');
    expect(clash(['sk8-cruise', 'bal-juggle'])).toBeNull();
  });
  it('keeps swinging and heavy things off a moving board', () => {
    expect(clash(['sk8-cruise', 'spin-staff'])).toMatch(/on the move/);
    expect(clash(['run-easy', 'katana-1'])).toMatch(/on the move/);
    expect(clash(['sk8-cruise', 'str-press'])).toMatch(/weight/i);
  });
  it('checks every pair, and says nothing about exercises it does not know', () => {
    expect(clash(['balance-1', 'bal-juggle', 'cal-boxing'])).toBe('Both need your hands at the same time.');
    expect(clash(['own-1', 'bal-juggle'])).toBeNull();
  });
  it('knows what rolls, swings or is heavy from the exercise itself, also from your own', () => {
    for (const [a, b] of [['sk8-cruise', 'str-deadlift'], ['sk8-cruise', 'str-row'], ['sk8-kickturn', 'str-press'], ['skateboard-3', 'str-curl'], ['run-tempo', 'str-press']]) expect([a, b, clash([a!, b!])]).toEqual([a, b, expect.stringMatching(/weight/i)]);
    for (const [a, b] of [['sk8-cruise', 'katana-2'], ['sk8-kickturn', 'katana-1'], ['sk8-drop-in', 'spin-staff']]) expect([a, b, clash([a!, b!])]).toEqual([a, b, expect.stringMatching(/on the move/)]);
    const trick: OwnExercise = { ...own, id: 'trick', title: 'My trick', category: 'skating', parts: [], style: null }, lift: OwnExercise = { ...own, id: 'lift', title: 'My lift', category: 'strength', measure: 'reps', weighted: true, parts: [], style: null };
    const mine = buildLibrary([trick, lift]);
    expect(clash(['trick', 'lift'], mine)).toMatch(/weight/i);
    expect(clash(['trick', 'bal-juggle'], mine)).toBeNull();
    expect(clash(['balance-1', 'str-row'])).toBeNull();
  });
  it('describes only exercises that exist', () => {
    for (const id of Object.keys(FITS)) expect([id, !!STANDARD.find(id)]).toEqual([id, true]);
  });
});

describe('walks and bike rides', () => {
  const find = (id: string) => STANDARD.find(id)!;
  it('lets your hands be busy on a walk, but not with something long or heavy', () => {
    expect(clash(['walk-easy', 'bal-juggle'])).toBeNull();
    expect(clash(['walk-easy', 'spin-staff'])).toMatch(/on the move/);
    expect(clash(['walk-easy', 'str-press'])).toMatch(/weight/i);
  });
  it('never combines anything with riding a bike', () => {
    for (const other of ['bal-juggle', 'cal-boxing', 'cal-wall-sit', 'push-2']) expect([other, clash(['ride-easy', other])]).toEqual([other, expect.stringMatching(/both hands/)]);
    const mine = buildLibrary([{ ...own, id: 'tour', title: 'My tour', category: 'cycling', measure: 'distance', parts: [], style: null }]);
    expect(clash(['tour', 'bal-juggle'], mine)).toMatch(/both hands/);
    for (let turn = 0; turn < 60; turn++) for (const idea of ideas(person(), turn)) if (idea.style === 'together') expect(idea.parts).not.toContain('ride-easy');
  });
  it('offers juggling on a walk', () => {
    const all = Array.from({ length: 60 }, (_, turn) => ideas(person(), turn)).flat();
    expect(all.some((i) => i.style === 'together' && sameIds(i.parts, ['walk-easy', 'bal-juggle']))).toBe(true);
  });
  it('gives long things a sensible length in a row', () => {
    const how = (...ids: string[]) => comboDraft('row', ids, person()).how;
    expect(how('run-easy', 'ride-easy')).toMatch(/1 km of easy run, then 3 km of bike ride/);
    expect(comboDraft('row', ['run-easy', 'ride-easy'], person()).rule).toEqual({ sets: 1, tries: 1, amount: 1, days: 3 }); // Five rounds would be 20 km.
    expect(comboDraft('row', ['run-easy', 'push-2'], person()).rule.tries).toBe(5);
    expect(how('walk-easy', 'run-easy')).toMatch(/1 km of walk, then 1 km of easy run/);
    expect(how('ride-easy', 'push-2')).toMatch(/1 km of bike ride, then/);
    expect(how('run-easy', 'push-2')).toMatch(/100 metres of easy run, then/);
  });
  it('counts juggling on a walk as a walk', () => {
    const draft = comboDraft('together', ['walk-easy', 'bal-juggle'], person());
    expect(draft.title).toMatch(/while walking/);
    const mine = buildLibrary([{ ...own, id: 'stroll', title: 'Juggling walk', measure: 'distance', rule: { sets: 1, amount: 1000, days: 3 }, parts: ['walk-easy', 'bal-juggle'], style: 'together' }]);
    expect(outdoorKind(mine.find('stroll')!)).toBe('walk');
    expect(outdoorKind(find('walk-easy'))).toBe('walk');
  });
});

describe('ideas', () => {
  it('never suggests what hurts, what is missing or what is too hard, whatever the day', () => {
    const people = [person({ pain_areas: ['knee'] }), person({ equipment: [] }), person({ medical_flag: true }), person({ experience: 'new', equipment: [] })];
    for (const h of people) for (let turn = 0; turn < 12; turn++) {
      const list = ideas(h, turn);
      expect(list.length).toBeGreaterThan(0);
      for (const idea of list) for (const id of [...idea.parts, ...(idea.id ? [idea.id] : [])]) {
        const e = h.library.find(id)!;
        expect([idea.title, id, sorePlaces(h).why(e), tooHard(e, h.profile), needsOf(e).filter((x) => !h.profile.equipment.includes(x))]).toEqual([idea.title, id, null, false, []]);
      }
    }
  });

  it('looks at the whole combination, because two halves can work what hurt together', () => {
    const hurt = (test: string) => person({}, { checks: [{ id: test, day: '2026-03-01', finished_at: '2026-03-01T09:00:00Z', results: [{ test, value: null, pain: true }] }] as History['checks'] });
    for (const { id } of TESTS) {
      const h = hurt(id);
      for (const idea of ideas(h, 0, 200)) expect([id, idea.title, whyNot(idea.style, idea.parts, h)]).toEqual([id, idea.title, null]);
    }
    expect(whyNot('together', ['legs-1', 'str-press'], hurt('forward_fold'))).toMatch(/Body Check/);
  });

  it('has nothing to offer when everything hurts', () => {
    expect(ideas(person({ pain_areas: ['wrist', 'shoulder', 'elbow', 'back', 'hip', 'knee', 'shin', 'ankle'], equipment: [] }), 0)).toEqual([]);
    expect(ideaOfTheDay(person({ pain_areas: ['wrist', 'shoulder', 'elbow', 'back', 'hip', 'knee', 'shin', 'ankle'], equipment: [] }))).toBeNull();
  });

  it('never repeats itself in one list, and never clashes', () => {
    for (let turn = 0; turn < 12; turn++) {
      const list = ideas(person(), turn, 6);
      expect(new Set(list.map(key)).size).toBe(list.length);
      for (const idea of list) if (idea.style === 'together') expect([idea.title, clash(idea.parts)]).toEqual([idea.title, null]);
    }
  });

  it('starts with what you can already do', () => {
    const sets = ['2026-03-01', '2026-03-03'].flatMap((day) => [set('sk8-cruise', day, { seconds: 1900 }), set('bal-juggle', day, { attempts: 10, successes: 8 })]);
    const days = Array.from({ length: 10 }, (_, d) => ideas({ ...person({}, { sets }), today: `2026-03-${10 + d}` }, 0, 4));
    expect(days.every((list) => list.some((i) => i.parts.includes('sk8-cruise') || i.parts.includes('bal-juggle')))).toBe(true);
    const both = days.flat().find((i) => key(i) === 'bal-juggle+sk8-cruise')!;
    expect(both).toMatchObject({ id: 'combo-skate-juggle', style: 'together' });
    expect(both.why).toBe('You already do both: free skate and three-ball juggle.');
  });

  it('gives beginners easy ones', () => {
    for (let turn = 0; turn < 12; turn++) for (const i of ideas(person({ experience: 'new' }), turn, 5)) expect([i.title, i.level <= 1]).toEqual([i.title, true]);
  });

  it('puts nobody on a moving board who has not skated yet', () => {
    const rolling = (h: History) => Array.from({ length: 12 }, (_, turn) => ideas(h, turn, 6)).flat().filter((i) => i.style === 'together' && i.parts.some((p) => p === 'sk8-cruise' || p === 'skateboard-2'));
    expect(rolling(person({ experience: 'new' }))).toEqual([]);
    expect(rolling(person({ experience: 'some' }))).toEqual([]);
    expect(rolling(person({ experience: 'some' }, { sets: [set('sk8-cruise', '2026-03-01', { seconds: 900 })] })).length).toBeGreaterThan(0);
    // "Regular" only says how often someone trains, not that they can skate.
    expect(rolling(person())).toEqual([]);
  });

  it('gives reasons that read well', () => {
    const sets = [set('sk8-cruise', '2026-03-01', { seconds: 900 })];
    const all = [person(), person({}, { sets }), person({ experience: 'new', equipment: [] })].flatMap((h) => Array.from({ length: 12 }, (_, turn) => ideas(h, turn, 6)).flat());
    for (const i of all) {
      expect(i.why).not.toMatch(/are new for you, so start with that|undefined|  /);
      expect(i.why).toMatch(/^[A-Z].*\.$/);
    }
    expect(all.find((i) => i.id === 'combo-turn-freeze')!.why).toMatch(/^Every part trains your balance\./);
    expect(all.find((i) => i.id === 'combo-wall-box' && !i.why.startsWith('You'))!.why).toMatch(/^Shadow boxing for your hands, wall sit for your legs\./);
  });

  it('is the same all day, and another one tomorrow or after “another idea”', () => {
    const h = person();
    expect(ideaOfTheDay(h)).toEqual(ideaOfTheDay(h));
    const week = Array.from({ length: 7 }, (_, d) => ideaOfTheDay({ ...h, today: `2026-03-${10 + d}` })!.title);
    expect(new Set(week).size).toBeGreaterThan(3);
    expect(new Set([0, 1, 2, 3].map((turn) => ideas(h, turn, 1)[0]!.title)).size).toBeGreaterThan(2);
  });

  it('does not offer a combo again that you already made yourself', () => {
    const made: OwnExercise = { ...own, parts: ['cal-wall-sit', 'bal-juggle'], style: 'together' };
    const h = person({}, { library: buildLibrary([made]) });
    for (let turn = 0; turn < 30; turn++) expect(ideas(h, turn, 6).map(key)).not.toContain('bal-juggle+cal-wall-sit');
  });

  it('turns into a combo that can be saved', () => {
    const h = person();
    for (let turn = 0; turn < 12; turn++) for (const idea of ideas(h, turn, 6)) {
      const draft = comboDraft(idea.style, idea.parts, h, idea.title);
      expect(draft).toMatchObject({ category: 'combos', parts: idea.parts, style: idea.style, is_skill: true });
      expect(draft.title.length).toBeGreaterThan(0);
      expect(draft.title.length).toBeLessThanOrEqual(60);
      expect(draft.how.length).toBeLessThanOrEqual(2000);
      if (draft.measure === 'attempts') expect(draft.rule.amount).toBeLessThanOrEqual(draft.rule.tries!);
    }
  });
});

describe('learning a combo', () => {
  const combo = STANDARD.find('combo-skate-juggle')!;
  const done = (sets: TrainingSet[]) => comboSteps(combo, person({}, { sets })).map((s) => s.done);

  it('goes from each part alone, over the easy version, to the full one', () => {
    const steps = comboSteps(combo, person());
    expect(steps.map((s) => s.title)).toEqual(['Free skate on its own', 'Three-ball juggle on its own', 'Both together, the easy way', 'The full combo']);
    expect(steps[2]!.detail).toBe(combo.easier);
    expect(steps[3]!.detail).toBe('3 sets of 20 seconds, on 3 different days');
    expect(steps.every((s) => !s.done)).toBe(true);
  });
  it('ticks a step only when the records show it', () => {
    expect(done([set('sk8-cruise', '2026-03-01', { seconds: 400 })])).toEqual([true, false, false, false]); // Long ones don't need the full half hour.
    expect(done([set('bal-juggle', '2026-03-01', { attempts: 10, successes: 2 })])).toEqual([false, false, false, false]);
    expect(done([set('bal-juggle', '2026-03-01', { attempts: 10, successes: 6 })])).toEqual([false, true, false, false]);
    expect(done([set(combo.id, '2026-03-01', { seconds: 5 })])).toEqual([false, false, true, false]);
    const good = ['2026-03-01', '2026-03-02', '2026-03-03'].flatMap((day) => [1, 2, 3].map(() => set(combo.id, day, { seconds: 25 })));
    expect(stageOf(combo, good)).toBe('Consistent');
    expect(done(good)).toEqual([false, false, true, true]);
  });
  it('counts a step as known when you are already past it', () => {
    const line = STANDARD.find('combo-ollie-line')!;
    const kick = ['2026-03-01', '2026-03-02', '2026-03-03'].map((day) => set('skateboard-4', day, { attempts: 10, successes: 4 }));
    expect(comboSteps(line, person({}, { sets: kick }))[0]).toMatchObject({ title: 'Ollie on its own', done: true });
  });
  it('never puts weights, runs or steps on a wobbly floor', () => {
    const wobbly = /towel|barefoot/;
    const said = (style: 'together' | 'row', parts: string[]) => {
      const mine: OwnExercise = { ...own, id: 'mine', measure: 'attempts', parts, style }, library = buildLibrary([mine]);
      const good = ['2026-03-01', '2026-03-02', '2026-03-03'].map((day) => set('mine', day, { attempts: 5, successes: 5 }));
      return Array.from({ length: 60 }, (_, i) => twist(library.find('mine')!, { ...person({}, { sets: good, library }), today: addDays('2026-03-10', i) })!);
    };
    for (const [style, parts] of [['together', ['cal-step-up', 'str-press']], ['row', ['run-tempo', 'legs-1']], ['together', ['balance-1', 'str-press']], ['row', ['bal-rope', 'balance-1']]] as const) expect(said(style, [...parts]).filter((t) => wobbly.test(t))).toEqual([]);
    expect(said('together', ['balance-1', 'bal-juggle']).some((t) => wobbly.test(t))).toBe(true);
  });
  it('has a new twist for a combo that works, and none for one that doesn’t yet', () => {
    expect(twist(combo, person())).toBeNull();
    const good = ['2026-03-01', '2026-03-02', '2026-03-03'].flatMap((day) => [1, 2, 3].map(() => set(combo.id, day, { seconds: 25 })));
    const said = twist(combo, person({}, { sets: good }))!;
    expect(said.length).toBeGreaterThan(20);
    expect(said).not.toMatch(/eyes closed|close your eyes/i); // Never on a rolling board.
  });
});

describe('the idea of the day', () => {
  it('is two things at the same time on most days, because that is what MOTION is about', () => {
    for (const profile of [{}, { experience: 'some' as const, equipment: ['bar' as const, 'skateboard' as const], goals: ['strength' as const, 'skills' as const] }]) {
      const days = Array.from({ length: 28 }, (_, i) => ideaOfTheDay({ ...EMPTY_HISTORY, today: addDays('2026-03-01', i), profile: { ...SAVED_PROFILE, ...profile } })!);
      const together = days.filter((i) => i.style === 'together').length;
      expect(together).toBeGreaterThanOrEqual(16);
      expect(together).toBeLessThanOrEqual(26);
      expect(new Set(days.map((i) => i.title)).size).toBeGreaterThanOrEqual(8);
    }
  });
});

describe('what can hurt someone', () => {
  it('is told apart from what is only awkward, and comes first', () => {
    for (const pair of [['ride-easy', 'bal-juggle'], ['sk8-cruise', 'katana-1'], ['run-easy', 'str-press'], ['walk-easy', 'spin-staff']]) expect([pair, danger(pair)]).toEqual([pair, clash(pair)]);
    expect(danger(['bal-juggle', 'cal-boxing'])).toBeNull();
    expect(clash(['bal-juggle', 'cal-boxing'])).toMatch(/your hands/);
    expect(clash(['bal-juggle', 'spin-staff', 'sk8-cruise'])).toMatch(/Swinging/);
  });
  it('is only a danger at the same time, not one after another', () => {
    expect(riskOf({ style: 'together', parts: ['sk8-cruise', 'str-press'] }, STANDARD)).toMatch(/weight/);
    expect(riskOf({ style: 'row', parts: ['sk8-cruise', 'str-press'] }, STANDARD)).toBeNull();
  });
  it('is never put into the session for what is missing, also when you made that combo yourself', () => {
    const plan = (parts: string[]) => {
      const library = buildLibrary([{ ...own, id: 'mine', measure: 'hold', rule: { sets: 1, amount: 10, days: 3 }, level: 1, parts, style: 'together' }]);
      return bodyPlan(person({ minutes_per_day: 60 }, { library, sets: [set('mine', '2026-02-20', { seconds: 30 }), set('mine', '2026-02-20', { seconds: 30 })] })).plan.map((i) => i.step_id);
    };
    expect(plan(['legs-1', 'str-press'])).toContain('mine');
    expect(plan(['run-easy', 'str-press'])).not.toContain('mine');
  });
  it('has no twist with music or counting for a combo on the move', () => {
    const combo = STANDARD.find('combo-skate-juggle')!, good = ['2026-03-01', '2026-03-02', '2026-03-03'].flatMap((day) => [1, 2, 3].map(() => set(combo.id, day, { seconds: 25 })));
    for (let i = 0; i < 40; i++) expect(twist(combo, { ...person({}, { sets: good }), today: addDays('2026-03-10', i) })).not.toMatch(/music|backwards/);
  });
});
