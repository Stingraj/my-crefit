/**
 * Who can see a shared activity, tried with real accounts on the local Supabase.
 * Normal steps use the app's own code. Attacks go straight to the public API.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { createSocial } from '@/social/api';

import { asOwner, newClient, person, removeEveryone } from '../support/server';

type Member = Awaited<ReturnType<typeof member>>;

async function member(name: string) {
  const account = await person();
  const social = createSocial(account.client, account.id);
  const username = `${name.toLowerCase()}_${crypto.randomUUID().slice(0, 8)}`;
  expect(await social.saveCard({ username, name })).toBeNull();
  return { ...account, social, username, name };
}
const members = <const N extends readonly string[]>(...names: N) => Promise.all(names.map(member)) as unknown as Promise<{ -readonly [K in keyof N]: Member }>;

/** `follower` asks and `followed` says yes. */
async function connect(follower: Member, followed: Member) {
  expect(await follower.social.request(followed.id)).toBe('pending');
  await followed.social.accept(follower.id);
}

const RESULTS = [{ title: 'Push-up', detail: '3 sets, best 12 reps', best: true }];
const stamp = () => { const at = new Date().toISOString(); return { created_at: at, updated_at: at }; };

/** A finished session in the account, private like every session. */
async function train(who: Member, day = '2026-03-04') {
  const id = crypto.randomUUID();
  const session = { id, ...stamp(), day, title: 'Push day', started_at: `${day}T06:41:07Z`, finished_at: `${day}T07:23:11Z`, feeling: 'hard' };
  expect((await who.client.from('training_sessions').insert(session)).error).toBeNull();
  const set = crypto.randomUUID();
  expect((await who.client.from('training_sets').insert({ id: set, ...stamp(), session_id: id, step_id: 'push-2', position: 0, day, reps: 12 })).error).toBeNull();
  expect((await who.client.from('outings').insert({ id: set, ...stamp(), session_id: id, kind: 'run', metres: 1200, seconds: 400 })).error).toBeNull();
  return id;
}
const share = (who: Member, id: string, more: Record<string, unknown> = {}) =>
  who.client.from('activity_shares').upsert({ id, ...stamp(), deleted_at: null, day: '2026-03-04', title: 'Push day', minutes: 42, results: RESULTS, ...more });
async function trainAndShare(who: Member, day = '2026-03-04', minutes = 42) {
  const id = await train(who, day);
  expect((await share(who, id, { day, minutes })).error).toBeNull();
  return id;
}

/** Tries every way to reach one activity and names the ways that worked. */
async function waysToSee(client: SupabaseClient, viewer: string, owner: string, activity: string): Promise<string[]> {
  const social = createSocial(client, viewer);
  const rows = async (query: PromiseLike<{ data: unknown }>) => ((await query).data as unknown[] | null ?? []).length > 0;
  const text = async (query: PromiseLike<{ data: unknown }>) => JSON.stringify((await query).data ?? '').includes('Push day');
  const ways: Record<string, () => Promise<boolean>> = {
    'by its id': () => rows(client.from('shared_activities').select('*').eq('id', activity)),
    'by its owner': () => rows(client.from('shared_activities').select('*').eq('user_id', owner)),
    'in the whole list': () => rows(client.from('shared_activities').select('id').in('id', [activity])),
    'by counting': async () => ((await client.from('shared_activities').select('*', { count: 'exact', head: true }).eq('user_id', owner)).count ?? 0) > 0,
    'through the owner': () => text(client.from('people').select('*, shared_activities!shared_activities_user_id_fkey(*)').eq('user_id', owner)),
    'through its kudos': () => rows(client.from('kudos').select('*, shared_activities(*)').eq('activity_id', activity)),
    'through its comments': () => rows(client.from('comments').select('*, shared_activities(*)').eq('activity_id', activity)),
    'in the private share': () => rows(client.from('activity_shares').select('*').eq('id', activity)),
    'in the private session': () => rows(client.from('training_sessions').select('*').eq('id', activity)),
    'in the private sets': () => rows(client.from('training_sets').select('*').eq('session_id', activity)),
    'in the private run': () => rows(client.from('outings').select('*').eq('session_id', activity)),
    'in the feed': async () => (await social.feed().catch(() => [])).some((a) => a.user_id === owner),
    'on its page': async () => !!(await social.activity(activity).catch(() => null)),
    'on the leaderboard': async () => (await social.leaderboard('2026-03-04').catch(() => [])).some((r) => r.user_id === owner),
    'by giving kudos': async () => !(await client.from('kudos').insert({ activity_id: activity })).error,
    'by commenting': async () => !(await client.from('comments').insert({ activity_id: activity, body: 'I can see you' })).error,
    'by reporting it': async () => (await client.rpc('send_report', { kind: 'activity', target: activity, reason: 'other', note: '' })).data === true,
  };
  const worked: string[] = [];
  for (const [name, attempt] of Object.entries(ways)) if (await attempt()) worked.push(name);
  return worked;
}
const seenBy = (viewer: Member, owner: Member, activity: string) => waysToSee(viewer.client, viewer.id, owner.id, activity);

/** What an approved follower can do, and nothing more. */
const FOLLOWER_WAYS = ['by its id', 'by its owner', 'in the whole list', 'by counting', 'through the owner', 'through its kudos', 'through its comments', 'in the feed', 'on its page', 'on the leaderboard', 'by giving kudos', 'by commenting', 'by reporting it'];

afterAll(removeEveryone);

describe('who sees an activity', () => {
  it('shows a shared activity to an approved follower, but not the private records behind it', async () => {
    const [asha, ravi, meera] = await members('Asha', 'Ravi', 'Meera');
    await connect(ravi, asha);
    await connect(meera, asha);
    const activity = await trainAndShare(asha);
    await meera.social.kudos(activity, true);
    await meera.social.comment(activity, 'Strong!');
    // This also proves that every way below works, so an empty answer elsewhere means "locked".
    expect(await seenBy(ravi, asha, activity)).toEqual(FOLLOWER_WAYS);
    expect((await ravi.social.feed({ person: asha.id })).map((a) => a.id)).toEqual([activity]);
    expect(await ravi.social.activity(activity)).toMatchObject({ title: 'Push day', day: '2026-03-04', minutes: 42, results: RESULTS, person: { username: asha.username, name: 'Asha' } });
  });

  it('never shows food, sleep, weight or chats, not even to an approved follower', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    await connect(ravi, asha);
    await trainAndShare(asha);
    const day = '2026-03-04';
    const hidden = {
      sleep_logs: { day, bed_time: '23:00', wake_time: '07:00', quality: 3 }, meal_logs: { day, meal: 'lunch', name: 'Dal and rice', kcal: 420 },
      weight_logs: { day, kg: 62 }, chat_messages: { role: 'user', body: 'My knee hurts' },
    };
    for (const [table, row] of Object.entries(hidden)) {
      expect((await asha.client.from(table).insert({ id: crypto.randomUUID(), ...stamp(), ...row })).error).toBeNull();
      expect((await asha.client.from(table).select('id')).data).toHaveLength(1);
      expect((await ravi.client.from(table).select('id').eq('user_id', asha.id)).data).toEqual([]);
    }
  });

  it('hides an activity from followers until it is shared', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    await connect(ravi, asha);
    const activity = await train(asha);
    // Following shows on the leaderboard, with nothing on it.
    expect(await seenBy(ravi, asha, activity)).toEqual(['on the leaderboard']);
    expect(await ravi.social.leaderboard('2026-03-04')).toEqual(expect.arrayContaining([expect.objectContaining({ user_id: asha.id, days: 0, minutes: 0 })]));
  });

  it('hides a shared activity from strangers and from everyone who is not an approved follower', async () => {
    const [asha, friend, stranger, waiting, declined, left, removed, followed] = await members('Asha', 'Friend', 'Stranger', 'Waiting', 'Declined', 'Left', 'Removed', 'Followed');
    await connect(friend, asha);
    await waiting.social.request(asha.id);
    await declined.social.request(asha.id);
    await asha.social.remove(declined.id);
    await connect(left, asha);
    await left.social.unfollow(asha.id);
    await connect(removed, asha);
    await asha.social.remove(removed.id);
    await connect(asha, followed); // Asha follows them. That gives them nothing.
    const activity = await trainAndShare(asha);
    await friend.social.kudos(activity, true);
    await friend.social.comment(activity, 'Strong!');
    for (const viewer of [stranger, waiting, declined, left, removed, followed]) {
      expect({ viewer: viewer.name, ways: await seenBy(viewer, asha, activity) }).toEqual({ viewer: viewer.name, ways: [] });
    }
  });

  it('gives a visitor without an account nothing at all', async () => {
    const [asha, friend] = await members('Asha', 'Friend');
    await connect(friend, asha);
    const activity = await trainAndShare(asha);
    await friend.social.comment(activity, 'Strong!');
    const visitor = newClient();
    expect(await waysToSee(visitor, asha.id, asha.id, activity)).toEqual([]);
    for (const table of ['people', 'follows', 'blocks', 'activity_shares', 'shared_activities', 'kudos', 'comments']) {
      expect({ table, code: (await visitor.from(table).select('*')).error?.code }).toEqual({ table, code: '42501' });
    }
    const calls: [string, Record<string, unknown>][] = [
      ['find_person', { wanted: asha.username }], ['request_follow', { person: asha.id }], ['block_person', { person: asha.id }],
      ['send_report', { kind: 'person', target: asha.id, reason: 'spam', note: '' }], ['weekly_leaderboard', { on_day: '2026-03-04' }],
    ];
    for (const [name, args] of calls) expect({ name, code: (await visitor.rpc(name, args)).error?.code }).toEqual({ name, code: '42501' });
  });
});

describe('blocking', () => {
  it('hides both people from each other everywhere, whoever blocked', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    await connect(ravi, asha);
    await connect(asha, ravi);
    const hers = await trainAndShare(asha);
    const his = await trainAndShare(ravi);
    await ravi.social.kudos(hers, true);
    await ravi.social.comment(hers, 'Strong!');
    await asha.social.comment(his, 'You too!');

    await asha.social.block(ravi.id);
    expect(await seenBy(ravi, asha, hers)).toEqual([]);
    expect(await seenBy(asha, ravi, his)).toEqual([]);
    for (const [viewer, other] of [[ravi, asha], [asha, ravi]] as const) {
      expect(await viewer.social.find(other.username)).toBeNull();
      expect(await viewer.social.people()).toEqual({ requests: [], following: [], followers: [] });
    }
    expect((await ravi.client.from('people').select('*').eq('user_id', asha.id)).data).toEqual([]);
    // What they left on each other's activities is gone too.
    expect(await asha.social.activity(hers)).toMatchObject({ kudos: 0, comments: 0 });
    expect(await ravi.social.activity(his)).toMatchObject({ comments: 0 });
  });

  it('does not tell the blocked person, who gets the same answer as for nobody', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    await connect(ravi, asha);
    await asha.social.block(ravi.id);
    expect(await ravi.social.request(asha.id)).toBe('not_found');
    expect(await ravi.social.request(crypto.randomUUID())).toBe('not_found');
    expect((await ravi.client.from('blocks').select('*')).data).toEqual([]);
    expect(await asha.social.blocked()).toEqual([{ user_id: ravi.id, username: ravi.username, name: 'Ravi' }]);
    // Going around the function does not work either.
    for (const status of ['pending', 'accepted']) expect((await ravi.client.from('follows').insert({ follower_id: ravi.id, followed_id: asha.id, status })).error?.code).toBe('42501');
  });

  it('lasts when the blocked person leaves Friends and comes back, and so does a no', async () => {
    const [asha, ravi, mira] = await members('Asha', 'Ravi', 'Mira');
    await connect(ravi, asha);
    const hers = await trainAndShare(asha);
    await asha.social.block(ravi.id);
    expect(await ravi.social.request(mira.id)).toBe('pending');
    await mira.social.remove(ravi.id);
    await ravi.social.leave();
    expect(await asha.social.blocked()).toEqual([]); // Without a card there is no name to show.
    const again = `back_${crypto.randomUUID().slice(0, 8)}`;
    expect(await ravi.social.saveCard({ username: again, name: 'Someone new' })).toBeNull();
    expect(await ravi.social.request(asha.id)).toBe('not_found');
    expect(await ravi.social.find(asha.username)).toBeNull();
    expect(await waysToSee(ravi.client, ravi.id, asha.id, hers)).toEqual([]);
    expect(await ravi.social.request(mira.id)).toBe('wait');
    expect(await asha.social.blocked()).toEqual([{ user_id: ravi.id, username: again, name: 'Someone new' }]);
    await asha.social.unblock(ravi.id);
    expect(await ravi.social.request(asha.id)).toBe('pending');
  });

  it('brings nothing back after unblocking, until a new request is approved', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    await connect(ravi, asha);
    const activity = await trainAndShare(asha);
    await asha.social.block(ravi.id);
    expect((await ravi.client.from('blocks').delete().eq('blocked_id', ravi.id).select()).data).toEqual([]); // Only the blocker can undo it.
    expect(await seenBy(ravi, asha, activity)).toEqual([]);
    await asha.social.unblock(ravi.id);
    expect(await seenBy(ravi, asha, activity)).toEqual([]);
    expect(await ravi.social.request(asha.id)).toBe('pending');
    expect(await seenBy(ravi, asha, activity)).toEqual([]);
    await asha.social.accept(ravi.id);
    expect(await seenBy(ravi, asha, activity)).toContain('by its id');
  });

  it('hides two people from each other under the activity of a shared friend', async () => {
    const [asha, ravi, meera] = await members('Asha', 'Ravi', 'Meera');
    await connect(ravi, asha);
    await connect(meera, asha);
    const activity = await trainAndShare(asha);
    await ravi.social.comment(activity, 'From Ravi');
    await ravi.social.kudos(activity, true);
    await meera.social.comment(activity, 'From Meera');
    await meera.social.block(ravi.id);
    const read = async (who: Member) => (await who.social.comments(activity)).map((c) => `${c.person?.name}: ${c.body}`);
    expect(await read(meera)).toEqual(['Meera: From Meera']);
    expect(await read(ravi)).toEqual(['Ravi: From Ravi']);
    expect(await read(asha)).toEqual(['Ravi: From Ravi', 'Meera: From Meera']);
    expect(await meera.social.activity(activity)).toMatchObject({ kudos: 0, comments: 1 });
  });

  it('holds even when a follow is still there', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    const activity = await trainAndShare(asha);
    await asha.social.block(ravi.id);
    asOwner(`insert into public.follows (follower_id, followed_id, status) values ('${ravi.id}', '${asha.id}', 'accepted') returning status`);
    expect(await seenBy(ravi, asha, activity)).toEqual([]);
  });
});

describe('requests and usernames', () => {
  it('let only the person who was asked approve', async () => {
    const [asha, ravi, meera] = await members('Asha', 'Ravi', 'Meera');
    await ravi.social.request(asha.id);
    const activity = await trainAndShare(asha);
    for (const attacker of [ravi, meera]) {
      expect((await attacker.client.from('follows').update({ status: 'accepted' }).eq('followed_id', asha.id).select()).data).toEqual([]);
      expect((await attacker.client.from('follows').insert({ follower_id: attacker.id, followed_id: asha.id, status: 'accepted' })).error?.code).toBe('42501');
    }
    expect(await ravi.social.request(asha.id)).toBe('pending'); // Asking twice changes nothing.
    expect(await seenBy(ravi, asha, activity)).toEqual([]);
    expect((await meera.client.from('follows').select('*')).data).toEqual([]); // Others can't see who asked whom.
    expect(await asha.social.waiting()).toBe(1);
    // Asha can't turn the request into a different one.
    expect((await asha.client.from('follows').update({ follower_id: meera.id }).eq('follower_id', ravi.id)).error?.code).toBe('42501');
    await asha.social.accept(ravi.id);
    expect(await asha.social.waiting()).toBe(0);
    expect(await asha.social.people()).toEqual({ requests: [], following: [], followers: [{ user_id: ravi.id, username: ravi.username, name: 'Ravi' }] });
    expect(await ravi.social.people()).toEqual({ requests: [], following: [{ user_id: asha.id, username: asha.username, name: 'Asha', status: 'accepted' }], followers: [] });
  });

  it('find people by exact username, and show a stranger the name and username only', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    for (const typed of [asha.username, ` @${asha.username.toUpperCase()} `]) expect(await ravi.social.find(typed)).toEqual({ user_id: asha.id, username: asha.username, name: 'Asha', status: null, follower: null });
    for (const guess of ['asha', asha.username.slice(0, -1), `${asha.username.slice(0, -1)}_`, 'asha%', '%', '', asha.email]) expect(await ravi.social.find(guess)).toBeNull();
    expect(Object.keys((await ravi.client.rpc('find_person', { wanted: asha.username })).data[0]).sort()).toEqual(['name', 'user_id', 'username']);
    expect((await ravi.client.from('people').select('*')).data).toHaveLength(1); // Only his own card. There is no list to browse.
    await ravi.social.request(asha.id);
    expect(await ravi.social.find(asha.username)).toMatchObject({ status: 'pending', follower: null });
    expect(await asha.social.find(ravi.username)).toMatchObject({ status: null, follower: 'pending' });
  });

  it('keep usernames unique, well formed and in the hands of their owner', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    expect(await ravi.social.saveCard({ username: asha.username.toUpperCase(), name: 'Ravi' })).toMatch(/taken/);
    for (const username of ['ab', 'has space', 'x'.repeat(21), 'naïve', '']) expect(await ravi.social.saveCard({ username, name: 'Ravi' })).toMatch(/3 to 20/);
    expect((await ravi.client.from('people').update({ username: 'HACK' }).eq('user_id', ravi.id)).error?.code).toBe('23514');
    expect((await ravi.client.from('people').update({ name: 'Hacked' }).eq('user_id', asha.id).select()).data).toEqual([]);
    expect((await ravi.client.from('people').insert({ user_id: asha.id, username: 'someone', name: 'x' })).error?.code).toBe('42501');
    expect(await ravi.social.card()).toMatchObject({ username: ravi.username });
  });
});

describe('what a shared activity contains', () => {
  it('has only the agreed fields, so no clock time, feeling, note or place', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    await connect(ravi, asha);
    await trainAndShare(asha);
    const { data } = await ravi.client.from('shared_activities').select('*').single();
    expect(Object.keys(data).sort()).toEqual(['day', 'id', 'minutes', 'results', 'seq', 'title', 'user_id']);
    expect(JSON.stringify(data)).not.toMatch(/06:41|07:23|hard/);
  });

  it('refuses a location, as a field of its own or hidden in the results', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    await connect(ravi, asha);
    const id = await train(asha);
    const start = { latitude: 17.385044, longitude: 78.486671 };
    for (const extra of [start, { start_point: start }, { route: [start] }]) expect((await share(asha, id, extra)).error?.code).toBe('PGRST204');
    const [result] = RESULTS;
    for (const results of [[{ ...result, ...start }], [{ ...result, route: [start] }], [{ ...result, detail: start }], [start], { ...start }, [[17.385044, 78.486671]], 'x', null, [{ title: 'Run' }], Array(41).fill(result)]) {
      expect({ results, refused: ['23514', '23502'].includes((await share(asha, id, { results })).error?.code ?? '') }).toEqual({ results, refused: true });
    }
    expect((await ravi.client.from('shared_activities').select('*')).data).toEqual([]);
  });

  it('can’t be written around the owner’s own share', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    const activity = await trainAndShare(asha);
    for (const who of [asha, ravi]) {
      expect((await who.client.from('shared_activities').insert({ id: crypto.randomUUID(), user_id: who.id, day: '2026-03-04', title: 'x', minutes: 1, results: [] })).error?.code).toBe('42501');
      expect((await who.client.from('shared_activities').update({ title: 'x' }).eq('id', activity)).error?.code).toBe('42501');
    }
    expect((await share(ravi, activity)).error).not.toBeNull(); // Someone else's session can't be shared.
    expect((await share(ravi, crypto.randomUUID())).error?.code).toBe('23503');
  });

  it('disappears with its kudos and comments when sharing stops, and shows corrections while it is shared', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    await connect(ravi, asha);
    const activity = await trainAndShare(asha);
    await ravi.social.kudos(activity, true);
    await share(asha, activity, { title: 'Pull day', minutes: 30 });
    expect(await ravi.social.activity(activity)).toMatchObject({ title: 'Pull day', minutes: 30, kudos: 1 });
    await ravi.social.comment(activity, 'Strong!');
    await share(asha, activity, { deleted_at: new Date().toISOString() });
    expect(await seenBy(ravi, asha, activity)).toEqual(['on the leaderboard']);
    expect(await ravi.social.leaderboard('2026-03-04')).toEqual(expect.arrayContaining([expect.objectContaining({ user_id: asha.id, days: 0 })]));
    await share(asha, activity);
    expect(await ravi.social.activity(activity)).toMatchObject({ kudos: 0, comments: 0 }); // Sharing again starts fresh.
  });

  it('disappears when the session is deleted by a phone that didn’t know it was shared', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    await connect(ravi, asha);
    const activity = await trainAndShare(asha);
    const at = new Date(Date.now() + 1000).toISOString();
    expect((await asha.client.from('training_sessions').update({ deleted_at: at, updated_at: at }).eq('id', activity)).error).toBeNull();
    expect(await ravi.social.feed()).toEqual([]);
    const later = new Date(Date.now() + 5000).toISOString();
    expect((await share(asha, activity, { updated_at: later })).error).toBeNull(); // A late upload from another phone.
    expect(await ravi.social.feed()).toEqual([]);
  });
});

describe('the feed', () => {
  it('shows you and the people you follow, newest day first', async () => {
    const [asha, ravi, stranger] = await members('Asha', 'Ravi', 'Stranger');
    await connect(asha, ravi);
    await trainAndShare(stranger, '2026-03-07');
    const first = await trainAndShare(ravi, '2026-03-02');
    const third = await trainAndShare(asha, '2026-03-06');
    const second = await trainAndShare(ravi, '2026-03-05');
    expect((await asha.social.feed()).map((a) => a.id)).toEqual([third, second, first]);
    expect((await asha.social.feed({ count: 2 })).map((a) => a.id)).toEqual([third, second]);
    expect((await asha.social.feed({ person: ravi.id })).map((a) => a.id)).toEqual([second, first]);
    expect((await ravi.social.feed()).map((a) => a.id)).toEqual([second, first]);
  });
});

describe('kudos and comments', () => {
  it('count one kudos per person, never on your own activity or in someone else’s name', async () => {
    const [asha, ravi, meera] = await members('Asha', 'Ravi', 'Meera');
    await connect(ravi, asha);
    await connect(meera, asha);
    const activity = await trainAndShare(asha);
    await ravi.social.kudos(activity, true);
    await ravi.social.kudos(activity, true);
    expect(await ravi.social.activity(activity)).toMatchObject({ kudos: 1, mine: true });
    expect(await meera.social.activity(activity)).toMatchObject({ kudos: 1, mine: false });
    expect((await asha.client.from('kudos').insert({ activity_id: activity })).error?.code).toBe('42501');
    expect((await ravi.client.from('kudos').insert({ activity_id: activity, user_id: meera.id })).error?.code).toBe('42501');
    expect((await meera.client.from('kudos').delete().eq('user_id', ravi.id).select()).data).toEqual([]);
    await ravi.social.kudos(activity, false);
    expect(await ravi.social.activity(activity)).toMatchObject({ kudos: 0, mine: false });
  });

  it('let the writer or the activity’s owner delete a comment, and nobody change one', async () => {
    const [asha, ravi, meera] = await members('Asha', 'Ravi', 'Meera');
    await connect(ravi, asha);
    await connect(meera, asha);
    const activity = await trainAndShare(asha);
    for (const text of ['One', 'Two']) await ravi.social.comment(activity, text);
    for (const body of ['', '   ', 'x'.repeat(501)]) expect((await ravi.client.from('comments').insert({ activity_id: activity, body })).error?.code).toBe('23514');
    expect((await ravi.client.from('comments').insert({ activity_id: activity, body: 'x', user_id: meera.id })).error?.code).toBe('42501');
    const [one, two] = await meera.social.comments(activity);
    expect(one).toMatchObject({ body: 'One', person: { name: 'Ravi', username: ravi.username } }); // Meera and Ravi don't follow each other.
    expect((await meera.client.from('comments').delete().eq('id', one!.id).select()).data).toEqual([]);
    expect((await ravi.client.from('comments').update({ body: 'Changed' }).eq('id', one!.id)).error?.code).toBe('42501');
    await ravi.social.deleteComment(one!.id);
    await asha.social.deleteComment(two!.id);
    expect(await meera.social.comments(activity)).toEqual([]);
  });
});

describe('the weekly leaderboard', () => {
  it('ranks by training days, then minutes, from Monday to Sunday', async () => {
    const [asha, ravi, meera, stranger] = await members('Asha', 'Ravi', 'Meera', 'Stranger');
    await connect(asha, ravi);
    await connect(asha, meera);
    // 2 to 8 March 2026 is one week.
    await trainAndShare(ravi, '2026-03-02', 20);
    await trainAndShare(ravi, '2026-03-08', 20);
    await trainAndShare(ravi, '2026-03-08', 5); // The same day counts once, its minutes count.
    await trainAndShare(meera, '2026-03-04', 300);
    await trainAndShare(meera, '2026-03-01', 60); // Sunday before.
    await trainAndShare(meera, '2026-03-09', 60); // Monday after.
    await train(meera, '2026-03-05'); // Not shared.
    await trainAndShare(asha, '2026-03-04', 30);
    await trainAndShare(stranger, '2026-03-04', 999);
    const board = (await asha.social.leaderboard('2026-03-05')).map(({ name, days, minutes, place }) => ({ name, days, minutes, place }));
    expect(board).toEqual([{ name: 'Ravi', days: 2, minutes: 45, place: 1 }, { name: 'Meera', days: 1, minutes: 300, place: 2 }, { name: 'Asha', days: 1, minutes: 30, place: 3 }]);
    for (const day of ['2026-03-02', '2026-03-08']) expect((await asha.social.leaderboard(day))[0]).toMatchObject({ name: 'Ravi', days: 2 });
  });
});

describe('reports', () => {
  it('are saved with a copy of what was reported, and nobody can read them through the app', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    await connect(ravi, asha);
    const activity = await trainAndShare(asha);
    await ravi.social.comment(activity, 'Something rude');
    const [comment] = await asha.social.comments(activity);
    expect(await asha.social.report('comment', comment!.id, 'harassment', 'Please look')).toBe(true);
    expect(await asha.social.report('comment', comment!.id, 'harassment', 'Please look again')).toBe(true); // Counts once.
    expect(await ravi.social.report('activity', activity, 'other', '')).toBe(true);
    expect(await asha.social.report('person', ravi.id, 'spam', '')).toBe(true);
    await ravi.social.deleteComment(comment!.id);
    const saved = asOwner<{ kind: string; reason: string; note: string; copy: string }>(`select kind, reason, note, copy from private.reports where person_id in ('${asha.id}', '${ravi.id}') order by kind`);
    expect(saved).toMatchObject([{ kind: 'activity', copy: expect.stringContaining('Push day') }, { kind: 'comment', reason: 'harassment', note: 'Please look again', copy: 'Something rude' }, { kind: 'person', reason: 'spam', copy: expect.stringContaining(ravi.username) }]);
    for (const who of [asha, ravi]) {
      expect((await who.client.from('reports').select('*')).error).not.toBeNull();
      expect((await who.client.schema('private').from('reports').select('*')).error).not.toBeNull();
    }
    expect((await ravi.client.rpc('send_report', { kind: 'person', target: asha.id, reason: 'made up', note: '' })).error?.code).toBe('23514');
  });
});

describe('someone who means harm', () => {
  it('can’t get rid of what they wrote: a report after a block, a delete or an unfollow still has it', async () => {
    const [asha, ravi, meera] = await members('Asha', 'Ravi', 'Meera');
    await connect(ravi, asha);
    await connect(meera, asha);
    const activity = await trainAndShare(asha);
    for (const text of ['First insult', 'Second insult']) await ravi.social.comment(activity, text);
    await ravi.social.deleteComment((await asha.social.comments(activity))[0]!.id);
    await asha.social.block(ravi.id);
    expect(await asha.social.report('person', ravi.id, 'harassment', '')).toBe(true);
    await meera.social.comment(activity, 'Third insult');
    await meera.social.unfollow(asha.id);
    expect(await asha.social.comments(activity)).toEqual([]);
    expect(await asha.social.report('person', meera.id, 'harassment', '')).toBe(true);
    const copies = asOwner<{ copy: string }>(`select copy from private.reports where reporter_id = '${asha.id}' order by created_at`).map((r) => r.copy);
    expect(copies).toEqual([`${ravi.username}, Ravi\nFirst insult\nSecond insult`, `${meera.username}, Meera\nThird insult`]);
    for (const table of ['kept_comments', 'declined']) expect((await asha.client.schema('private').from(table).select('*')).error).not.toBeNull();
    // Deleting an account still works, and takes the kept words along.
    expect((await ravi.client.rpc('delete_my_account')).error).toBeNull();
    expect(asOwner(`select id from private.kept_comments where writer_id = '${ravi.id}'`)).toEqual([]);
  });

  it('can’t ask again right after a no, but can after taking a request back', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    expect(await ravi.social.request(asha.id)).toBe('pending');
    await ravi.social.unfollow(asha.id);
    expect(await ravi.social.request(asha.id)).toBe('pending');
    await asha.social.remove(ravi.id);
    expect(await ravi.social.request(asha.id)).toBe('wait');
    expect((await asha.social.people()).requests).toEqual([]);
    expect(await asha.social.request(ravi.id)).toBe('pending'); // The other way round is open.
    asOwner(`update private.declined set at = now() - interval '31 days' where follower_id = '${ravi.id}' returning at`);
    expect(await ravi.social.request(asha.id)).toBe('pending');
  });

  it('can’t flood a session with comments, or keep one on top with a date in the future', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    await connect(ravi, asha);
    const activity = await trainAndShare(asha, '2099-01-01');
    const day = (await ravi.social.activity(activity))!.day;
    expect(Date.parse(day) - Date.now()).toBeLessThanOrEqual(24 * 60 * 60 * 1000);
    const many = await ravi.client.from('comments').insert(Array.from({ length: 1000 }, (_, i) => ({ activity_id: activity, body: `Spam ${i}` })));
    expect(many.error?.message).toBe('Too many comments');
    for (let i = 0; i < 20; i++) await ravi.social.comment(activity, `Hello ${i}`);
    await expect(ravi.social.comment(activity, 'One more')).rejects.toThrow('Too many comments');
  });
});

describe('leaving Friends', () => {
  it('takes everything others could see, and nothing else', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    await connect(ravi, asha);
    await connect(asha, ravi);
    const hers = await trainAndShare(asha);
    const his = await trainAndShare(ravi);
    await asha.social.comment(his, 'Strong!');
    expect((await ravi.client.from('people').delete().eq('user_id', asha.id).select()).data).toEqual([]); // Not someone else.
    await asha.social.leave();
    expect(await waysToSee(ravi.client, ravi.id, asha.id, hers)).toEqual([]);
    expect(await ravi.social.people()).toEqual({ requests: [], following: [], followers: [] });
    expect(await ravi.social.activity(his)).toMatchObject({ comments: 0 });
    expect((await asha.client.from('training_sessions').select('id')).data).toHaveLength(1);
  });
});

describe('deleting an account', () => {
  it('removes the person from their friends’ screens', async () => {
    const [asha, ravi] = await members('Asha', 'Ravi');
    await connect(ravi, asha);
    await connect(asha, ravi);
    const hers = await trainAndShare(asha);
    const his = await trainAndShare(ravi);
    await asha.social.comment(his, 'Strong!');
    expect((await asha.client.rpc('delete_my_account')).error).toBeNull();
    expect(await waysToSee(ravi.client, ravi.id, asha.id, hers)).toEqual([]);
    expect(await ravi.social.people()).toEqual({ requests: [], following: [], followers: [] });
    expect(await ravi.social.activity(his)).toMatchObject({ comments: 0 });
  });
});
