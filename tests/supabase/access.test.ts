/**
 * Runs against the local Supabase from `npx supabase start`, never against a real project.
 * Two real accounts try to reach each other's data through the public API.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { SYNCED_TABLES } from '@/db/schema';
import { syncOnce } from '@/sync/engine';
import { supabaseRemote } from '@/sync/remote';

import { EMPTY_SET, openTestDb, PROFILE } from '../support/db';
import { newClient, person, removeEveryone } from '../support/server';

/** A phone with one of everything on it, synced to the account. */
async function trainedPhone(client: SupabaseClient) {
  const phone = await openTestDb();
  await phone.repo.saveProfile({ ...PROFILE, mo_wears: ['cap'] });
  await phone.repo.saveBodyCheck([{ test: 'push_ups', value: 12, pain: false }]);
  const shoe = await phone.repo.saveShoe(null, { name: 'Red', start_metres: 1000, limit_metres: 700_000 });
  await phone.repo.startRunPlan('10k', [1, 3, 6], 6);
  await phone.repo.saveWeeklyGoal(12_000);
  await phone.repo.saveChallenge('longest', 8000);
  const challenge = await phone.repo.startDayChallenge({ title: '30 days', days: 30, rule: 'carry', tasks: [{ id: 'read', kind: 'hand', amount: 1, title: 'Read 10 pages' }], started_on: '2026-03-04' });
  await phone.repo.tickTask(challenge, '2026-03-04', 'read', true);
  const session = await phone.repo.startSession('Push', [{ step_id: 'push-2', sets: 3, amount: 12, rest: 90 }]);
  await phone.repo.addSet({ ...EMPTY_SET, session_id: session, step_id: 'push-2', position: 0, reps: 12, camera_count: 11 });
  await phone.repo.finishSession(session, 'right');
  await phone.repo.addWater(250);
  await phone.repo.saveNight({ day: '2026-03-04', bed_time: '23:00', wake_time: '06:30', quality: 3 });
  await phone.repo.addMeal({ meal: 'lunch', food_id: 'dal-rice', name: 'Dal and rice', servings: 1, kcal: 420, protein: 14, carbs: 70, fat: 8 });
  await phone.repo.saveWeight(69.5);
  await phone.repo.addChat({ role: 'coach', body: 'Hello', card: { kind: 'sleep' }, source: 'rules' });
  const trick = await phone.repo.saveExercise(null, { title: 'Varial kickflip', category: 'skating', measure: 'attempts', level: 3, rule: { sets: 1, tries: 10, amount: 4, days: 3 }, is_skill: true, per_side: false, weighted: false, loads: ['ankle'], how: '' });
  await phone.repo.saveExercise(null, { title: 'Skate, then squat', category: 'combos', measure: 'attempts', level: 1, rule: { sets: 1, tries: 5, amount: 3, days: 3 }, is_skill: true, per_side: false, weighted: false, loads: [], how: '', parts: ['sk8-cruise', 'legs-1'], style: 'row' });
  await phone.repo.saveOfficialRecord(null, { title: 'Longest skate while juggling', scope: 'national', organisation: 'Example Book', status: 'goal', step_id: 'combo-skate-juggle', unit: 'seconds', value: 120.5, lower_wins: false, beat: null, day: '2026-04-01', note: '', ready: ['video'] });
  await phone.repo.saveSkillGoal('skateboard-1', { sets: 1, tries: 5, amount: 4, days: 2, mastered: 5 });
  await phone.repo.saveWorkout(null, { title: 'Morning', plan: [{ step_id: 'push-2', sets: 3, amount: 12, rest: 90 }] });
  await phone.repo.saveNote(null, trick, 'Scoop harder');
  await phone.repo.saveShare(session, { day: '2026-03-04', title: 'Push', minutes: 1, results: [{ title: 'Push-up', detail: '12 reps', best: true }] });
  const dal = await phone.repo.saveOwnFood(null, { name: 'Family dal', serving: '1 bowl', slots: ['lunch'], portions: 4, kcal: null, protein: null, carbs: null, fat: null, price: null, recipe: [{ id: 'toor-dal', grams: 200 }] });
  await phone.repo.savePrice('rice', { pack: 5000, price: 275 });
  await phone.repo.replacePlan([{ day: '2026-03-05', meal: 'lunch', food_id: dal, servings: 1.5 }]);
  await phone.repo.markShopping('rice', 'have');
  const start = phone.clock.now.getTime();
  await phone.repo.startTrack('run', 'run-easy');
  await phone.repo.addFixes(Array.from({ length: 401 }, (_, i) => ({ at: start + i * 1000, latitude: 17.385 + i * 0.000027, longitude: 78.4867, accuracy: 5, altitude: null, altitude_accuracy: null, speed: 3 })));
  phone.clock.now = new Date(start + 400_000);
  await phone.repo.finishTrack('Easy run', true);
  for (const kind of ['walk', 'ride'] as const) { // The server has to know every kind.
    await phone.repo.startTrack(kind, `${kind}-easy`);
    await phone.repo.finishTrack(kind, false);
  }
  const { cursors } = await syncOnce(phone.db, supabaseRemote(client), {});
  return { ...phone, session, shoe, challenge, cursors };
}

afterAll(removeEveryone);

describe('server access', () => {
  it('syncs a full phone and restores it on a new one', async () => {
    const a = await person();
    const { repo, session } = await trainedPhone(a.client);
    const fresh = await openTestDb();
    await syncOnce(fresh.db, supabaseRemote(a.client), {});
    expect(await fresh.repo.profile()).toMatchObject({ name: 'Asha', equipment: ['bar'], medical_flag: false, mo_wears: ['cap'] });
    expect(await fresh.repo.bodyChecks()).toEqual(await repo.bodyChecks());
    expect(await fresh.repo.session(session)).toEqual(await repo.session(session));
    expect((await fresh.repo.ownExercises()).find((e) => e.category === 'combos')).toMatchObject({ parts: ['sk8-cruise', 'legs-1'], style: 'row' });
    expect(await fresh.repo.officialRecords()).toMatchObject([{ value: 120.5, day: '2026-04-01', ready: ['video'], lower_wins: false }]);
    expect(await fresh.repo.sets()).toMatchObject([{ step_id: 'push-2', reps: 12, day: '2026-03-04' }, { step_id: 'run-easy', seconds: 400 }, { step_id: 'walk-easy' }, { step_id: 'ride-easy' }]);
    expect(await fresh.repo.outings()).toEqual(await repo.outings());
    expect(await fresh.repo.shapes()).toEqual({}); // Routes stay on the first phone.
    expect(await fresh.repo.water('2026-03-04')).toBe(250);
    expect(await fresh.repo.nights()).toEqual(await repo.nights());
    expect(await fresh.repo.meals()).toMatchObject([{ name: 'Dal and rice', kcal: 420, protein: 14 }]);
    expect(await fresh.repo.weights()).toMatchObject([{ kg: 69.5 }]);
    expect(await fresh.repo.chat()).toMatchObject([{ body: 'Hello', card: { kind: 'sleep' } }]);
    const [trick] = await fresh.repo.ownExercises();
    expect(trick).toMatchObject({ title: 'Varial kickflip', is_skill: true, loads: ['ankle'], rule: { tries: 10, amount: 4 } });
    expect(await fresh.repo.notes(trick!.id)).toMatchObject([{ body: 'Scoop harder' }]);
    expect(await fresh.repo.skillGoals()).toMatchObject([{ step_id: 'skateboard-1', rule: { mastered: 5 } }]);
    expect(await fresh.repo.workouts()).toEqual(await repo.workouts());
    expect(await fresh.repo.dayChallenges()).toEqual(await repo.dayChallenges());
    const running = await fresh.repo.running();
    expect(running.plans).toMatchObject([{ race: '10k', started_on: '2026-03-04', ended_on: null, schedule: [{ from: '2026-03-04', days: [1, 3, 6], long: 6 }] }]);
    expect(running.goals).toMatchObject([{ from_day: '2026-03-02', metres: 12_000 }]);
    expect(running.challenges).toMatchObject([{ month: '2026-03-01', kind: 'longest', target: 8000 }]);
    expect(running.shoes).toEqual((await repo.running()).shoes);
    expect((await fresh.repo.session(session))!.shoe_id).toBe(running.shoes[0]!.id);
    expect(await fresh.repo.kitchen()).toEqual(await repo.kitchen());
    expect(await fresh.repo.kitchen()).toMatchObject({ own: [{ name: 'Family dal', slots: ['lunch'], recipe: [{ id: 'toor-dal', grams: 200 }] }], prices: [{ price: 275 }], plan: [{ servings: 1.5 }], marks: [{ state: 'have' }] });
  });

  it('hides every table from other accounts and from visitors', async () => {
    const a = await person();
    const b = await person();
    await trainedPhone(a.client);
    for (const table of SYNCED_TABLES) {
      expect((await a.client.from(table).select('id')).data!.length).toBeGreaterThan(0);
      expect(await b.client.from(table).select('id').eq('user_id', a.id)).toMatchObject({ data: [], error: null });
      expect((await newClient().from(table).select('id')).error?.code).toBe('42501');
    }
  });

  it('stops another account from changing, deleting, overwriting or handing over rows', async () => {
    const a = await person();
    const b = await person();
    const { session, shoe, challenge } = await trainedPhone(a.client);
    for (const table of SYNCED_TABLES) {
      const { data } = await a.client.from(table).select('*').limit(1);
      const row = data![0]! as Record<string, unknown> & { id: string };
      const later = new Date(Date.now() + 1000).toISOString();
      expect((await b.client.from(table).update({ updated_at: later }).eq('id', row.id).select()).data).toEqual([]);
      expect((await b.client.from(table).delete().eq('id', row.id).select()).data).toEqual([]);
      const { user_id: _owner, synced_at: _stamp, ...copy } = row;
      expect((await b.client.from(table).upsert({ ...copy, updated_at: later })).error).not.toBeNull();
      expect((await b.client.from(table).insert({ ...copy, id: crypto.randomUUID(), user_id: a.id })).error?.code).toBe('42501');
      expect((await a.client.from(table).update({ user_id: b.id, updated_at: later }).eq('id', row.id)).error).not.toBeNull();
      expect((await a.client.from(table).select('*').eq('id', row.id)).data).toEqual([row]);
    }
    // B cannot attach a set to A's session either.
    const at = new Date().toISOString();
    expect((await b.client.from('training_sets').insert({ id: crypto.randomUUID(), created_at: at, updated_at: at, session_id: session, step_id: 'push-2', position: 1, day: '2026-03-04', reps: 99 })).error?.code).toBe('23503');
    // Nor tick a task of A's challenge.
    expect((await b.client.from('challenge_ticks').insert({ id: crypto.randomUUID(), created_at: at, updated_at: at, challenge_id: challenge, day: '2026-03-04', task_id: 'read' })).error?.code).toBe('23503');
    // Nor run in A's shoes.
    expect((await b.client.from('training_sessions').insert({ id: crypto.randomUUID(), created_at: at, updated_at: at, day: '2026-03-04', title: 'Run', started_at: at, shoe_id: shoe })).error?.code).toBe('23503');
  });

  it('goes on past a row it refuses, and brings down more rows than fit on one page', async () => {
    const a = await person();
    const phone = await openTestDb();
    await phone.repo.saveProfile({ ...PROFILE, minutes_per_day: 45 });
    await phone.db.run('UPDATE profiles SET minutes_per_day = 37.5');
    await phone.db.transaction(async (tx) => {
      for (let i = 0; i < 1103; i++) await tx.run('INSERT INTO water_logs (id, created_at, updated_at, day, ml) VALUES (?, ?, ?, ?, ?)', [crypto.randomUUID(), '2026-03-04T09:00:00.000Z', '2026-03-04T09:00:00.000Z', '2026-03-04', i === 700 ? 9000 : 1]);
    });
    await phone.repo.saveWeight(70);
    expect(await syncOnce(phone.db, supabaseRemote(a.client), {})).toMatchObject({ refused: 1, pushed: 1104 });
    const other = await openTestDb();
    await syncOnce(other.db, supabaseRemote(a.client), {});
    expect(await other.repo.water('2026-03-04')).toBe(1102);
    expect((await other.repo.profile())!.minutes_per_day).toBe(38);
  });

  it('ignores an older copy that arrives late', async () => {
    const a = await person();
    await trainedPhone(a.client);
    const { data } = await a.client.from('profiles').select('*').single();
    const { synced_at: _stamp, ...row } = data as Record<string, unknown>;
    await a.client.from('profiles').upsert({ ...row, name: 'Stale', updated_at: '2020-01-01T00:00:00Z' });
    expect((await a.client.from('profiles').select('name').single()).data).toEqual({ name: 'Asha' });
  });

  it('deletes an account with all its rows, and nobody else’s', async () => {
    const a = await person();
    const b = await person();
    await trainedPhone(a.client);
    await trainedPhone(b.client);
    expect((await newClient().rpc('delete_my_account')).error?.code).toBe('42501');
    expect((await a.client.rpc('delete_my_account')).error).toBeNull();
    expect((await newClient().auth.signInWithPassword({ email: a.email, password: 'correct-horse-battery' })).error?.code).toBe('invalid_credentials');
    // The old login token still works for a while. It must find nothing.
    for (const table of SYNCED_TABLES) expect((await a.client.from(table).select('id')).data ?? []).toEqual([]);
    expect((await b.client.from('profiles').select('id')).data).toHaveLength(1);
  });
});
