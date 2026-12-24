import { STANDARD } from '@/content/library';
import type { SessionDraft } from '@/db/repo';
import { activities, compareText, sumUp } from '@/domain/activities';
import { currentLevels, TESTS, type TestId } from '@/domain/bodyCheck';
import { weekStreak } from '@/domain/dates';
import { qualifyingDays } from '@/domain/evidence';
import { formatKm, proof, runRecords } from '@/domain/runs';
import { minutesPerBucket, rangeOf, stretchBefore, totals } from '@/domain/stats';
import { allProgress, decide, followTime, neglected, sessionMinutes, trainedDays, type History } from '@/domain/today';

import { EMPTY_SET, openTestDb, PROFILE } from './support/db';

const TODAY = '2026-03-04'; // The test clock stands on this Wednesday.
const PERIODS = ['week', 'month', 'year'] as const;
const FIT: Partial<Record<TestId, number>> = { overhead_squat: 3, overhead_reach: 2, forward_fold: 2, balance_left: 60, balance_right: 60, plank: 130, push_ups: 45, dead_hang: 60, pull_ups: 12, run_1km: 400, skills: 0 };

type Typed = { day: string; metres: number; seconds: number | null; push?: number };
const draft = ({ day, metres, seconds, push }: Typed): SessionDraft => {
  const sets = [{ ...EMPTY_SET, step_id: 'run-easy', metres, seconds }, ...(push ? [{ ...EMPTY_SET, step_id: 'push-2', reps: push }] : [])];
  return { title: 'Easy run', day, sets, minutes: followTime(null, sets, !push) };
};

/** A phone with a runner's profile and Body Check, and these sessions typed in. */
async function phone(runs: Typed[]) {
  const { repo, clock } = await openTestDb();
  await repo.saveProfile({ ...PROFILE, goals: ['running'], minutes_per_day: 90, days_per_week: 2 });
  await repo.saveBodyCheck(TESTS.map((t) => ({ test: t.id, value: FIT[t.id] ?? null, pain: false })));
  const ids: string[] = [];
  for (const run of runs) ids.push(await repo.saveSession(null, draft(run)));
  const history = async (): Promise<History> => ({ profile: (await repo.profile())!, checks: await repo.bodyChecks(), sessions: await repo.sessions(), sets: await repo.sets(), outings: await repo.outings(), library: STANDARD, today: TODAY });
  return { repo, clock, ids, history };
}

/** Every number the app shows about running and training, without the ids that differ between phones. */
function shown(h: History) {
  const place = (open: string) => (open.startsWith('/session/') ? h.sessions.find((s) => open.endsWith(s.id))!.day : 'Body Check');
  const { longest, best } = runRecords(h);
  const progress = allProgress(h);
  const step5 = STANDARD.find('engine-2')!;
  return {
    records: [longest, best['1000'], best['5000'], best['10000']].map((r) => r && [r.value, r.day, place(r.open)]),
    level: [progress.engine.current, progress.engine.steps.map((s) => [s.state, s.days])],
    levels: currentLevels(h.checks[0]!.results, progress).map((p) => [p.area, p.level]),
    days5km: qualifyingDays(step5, proof(step5, h.sets, h.library)),
    coach: (({ message, facts, reasons, focus, minutes, plan }) => ({ message, facts, reasons, focus, minutes, plan }))(decide(h)),
    neglected: neglected(h),
    streak: weekStreak(trainedDays(h.sets), TODAY, h.profile.days_per_week),
    periods: PERIODS.flatMap((period) => [0, 1, 2].map((back) => {
      const range = rangeOf(period, TODAY, back);
      const before = stretchBefore(period, TODAY, back);
      return [totals(h, range.from, range.to), minutesPerBucket(h, range), (['all', 'run', 'skate', 'workout'] as const).map((filter) => {
        const now = activities(h, filter, range.from, range.to);
        return [now.map(({ session, ...a }) => ({ ...a, title: session.title, day: session.day })), sumUp(now), compareText(filter, sumUp(now), sumUp(activities(h, filter, before.from, before.to)), period, back)];
      })];
    })),
  };
}

const others: Typed[] = [{ day: '2026-02-20', metres: 5000, seconds: 1800 }, { day: '2026-03-01', metres: 3000, seconds: 1100, push: 12 }];
const wrong: Typed = { day: '2026-03-02', metres: 10100, seconds: 3600 };

/** Records a run with GPS: north at a steady speed, with one faster stretch of 1.2 km. */
async function record({ repo, clock }: Awaited<ReturnType<typeof phone>>, day: string, seconds: number) {
  const back = clock.now;
  const start = Date.parse(`${day}T06:00:00`);
  clock.now = new Date(start);
  await repo.startTrack('run', 'run-easy');
  let metres = 0;
  const fixes = Array.from({ length: seconds + 1 }, (_, i) => {
    if (i) metres += i > 600 && i <= 900 ? 4 : 3;
    return { at: start + i * 1000, latitude: 17 + metres / 111_194.93, longitude: 78, accuracy: 5, altitude: null, altitude_accuracy: null, speed: 3 };
  });
  clock.now = new Date(start + seconds * 1000);
  await repo.addFixes(fixes);
  const id = await repo.finishTrack('Easy run', true);
  clock.now = back;
  return id;
}

/** Corrects a session the way the edit screen does: same sets, new values, and a length that follows. */
async function correct(p: Awaited<ReturnType<typeof phone>>, id: string, next: Typed) {
  const session = (await p.repo.session(id))!;
  const sets = await p.repo.sets(id);
  const changed = sets.map(({ id: setId, session_id: _s, position: _p, day: _d, ...s }) => ({ ...s, id: setId, ...(s.step_id === 'run-easy' && { metres: next.metres, seconds: next.seconds }) }));
  await p.repo.saveSession(id, { title: session.title, day: next.day, sets: changed, minutes: followTime({ minutes: sessionMinutes(session, sets), sets }, changed) });
}

describe('correcting the running history', () => {
  it('starts with a run that sets records, raises the level and reaches the coach', async () => {
    const h = await (await phone([...others, wrong])).history();
    expect(shown(h)).toMatchObject({ records: [[10100, '2026-03-02', '2026-03-02'], [400, TODAY, 'Body Check'], [1800, '2026-02-20', '2026-02-20'], [3600, '2026-03-02', '2026-03-02']], days5km: ['2026-02-20', '2026-03-02'] });
    expect(allProgress(h).engine.current).toBe(2);
    expect(decide(h).facts.map((f) => f.text)).toEqual(expect.arrayContaining(['10.1 km in 1 run this week', 'Longest run: 10.1 km']));
  });

  it.each([
    ['a shorter distance', { ...wrong, metres: 4000 }],
    ['a shorter time', { ...wrong, seconds: 3000 }],
    ['a longer time', { ...wrong, seconds: 5400 }],
    ['another distance and time', { ...wrong, metres: 5100, seconds: 1700 }],
    ['another day', { ...wrong, day: '2026-02-11' }],
    ['another year', { ...wrong, day: '2025-12-31' }],
  ])('after %s, everything looks as if it was right from the start', async (_name, next) => {
    const p = await phone([...others, wrong]);
    const before = shown(await p.history());
    await correct(p, p.ids[2]!, next);
    const after = shown(await p.history());
    expect(after).not.toEqual(before);
    expect(after).toEqual(shown(await (await phone([...others, next])).history()));
  });

  it('after deleting it, everything looks as if the run never existed', async () => {
    const p = await phone([...others, wrong]);
    await p.repo.deleteSession(p.ids[2]!);
    const after = shown(await p.history());
    expect(after).toEqual(shown(await (await phone(others)).history()));
    expect(after.records).toEqual([[5000, '2026-02-20', '2026-02-20'], [400, TODAY, 'Body Check'], [1800, '2026-02-20', '2026-02-20'], null]);
    expect(after.level[0]).toBe(1);
  });

  it('goes back to an empty history after deleting the only run', async () => {
    const p = await phone([wrong]);
    await p.repo.deleteSession(p.ids[0]!);
    expect(shown(await p.history())).toEqual(shown(await (await phone([])).history()));
  });

  it('takes one run out of a mixed session and keeps the rest', async () => {
    const p = await phone([...others, { ...wrong, push: 20 }]);
    const id = p.ids[2]!;
    const session = (await p.repo.session(id))!;
    const sets = await p.repo.sets(id);
    const kept = sets.filter((s) => s.step_id !== 'run-easy').map(({ session_id: _s, position: _p, day: _d, ...s }) => s);
    await p.repo.saveSession(id, { title: 'Push', day: session.day, sets: kept, minutes: followTime({ minutes: sessionMinutes(session, sets), sets }, kept) });
    const h = await p.history();
    expect(runRecords(h).longest!.value).toBe(5000);
    expect(activities(h, 'run', '2026-03-02', '2026-03-08')).toEqual([]);
    expect(activities(h, 'workout', '2026-03-02', '2026-03-08')).toMatchObject([{ sets: 1, metres: 0 }]);
  });
});

describe('a run recorded with GPS', () => {
  const SECONDS = 3300;
  const start = async () => { const p = await phone(others); return { p, id: await record(p, '2026-03-02', SECONDS) }; };

  it('counts in every total, record, the level and the coach', async () => {
    const { p } = await start();
    const h = await p.history();
    const metres = h.sets.find((s) => s.day === '2026-03-02')!.metres!;
    expect(metres).toBeGreaterThan(10_000);
    const { longest, best } = runRecords(h);
    expect(longest).toMatchObject({ value: metres, day: '2026-03-02' });
    expect(best['1000']!.value).toBeGreaterThan(245); // 1 km at 4 metres a second takes 250 seconds.
    expect(best['1000']!.value).toBeLessThan(260);
    expect(best['5000']!.value).toBeLessThan(1600);
    expect(best['10000']!.value).toBeLessThan(SECONDS);
    expect(allProgress(h).engine.current).toBe(2);
    expect(totals(h, '2026-03-02', '2026-03-08')).toMatchObject({ runMetres: metres, minutes: 55 });
    expect(sumUp(activities(h, 'run', '2026-03-02', '2026-03-08'))).toEqual({ count: 1, metres, seconds: SECONDS });
    expect(decide(h).facts.map((f) => f.text)).toContain(`Longest run: ${formatKm(metres)}`);
  });

  it('counts like a typed run after a correction by hand', async () => {
    for (const next of [{ day: '2026-03-02', metres: 4000, seconds: 1500 }, { day: '2026-03-02', metres: 5000, seconds: 1700 }]) {
      const { p, id } = await start();
      await correct(p, id, next);
      expect(shown(await p.history())).toEqual(shown(await (await phone([...others, next])).history()));
    }
  });

  it('takes its best times along to another day', async () => {
    const { p, id } = await start();
    const before = runRecords(await p.history());
    const [set] = await p.repo.sets(id);
    await correct(p, id, { day: '2026-02-11', metres: set!.metres!, seconds: SECONDS });
    const after = runRecords(await p.history());
    for (const d of ['1000', '5000', '10000'] as const) expect(after.best[d]).toEqual({ ...before.best[d], day: '2026-02-11' });
  });

  it('leaves nothing behind when it is deleted, and stays when only its route is', async () => {
    const { p, id } = await start();
    const before = shown(await p.history());
    await p.repo.deleteRoutes();
    expect(shown(await p.history())).toEqual(before);
    await p.repo.deleteSession(id);
    expect(shown(await p.history())).toEqual(shown(await (await phone(others)).history()));
  });
});
