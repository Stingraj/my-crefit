import type { SupabaseClient } from '@supabase/supabase-js';

import type { Day } from '@/domain/dates';
import type { SharedResult } from '@/domain/share';

/** How friends know someone. This is all a stranger can find, and only by exact username. */
export type Person = { user_id: string; username: string; name: string };
export type FollowStatus = 'pending' | 'accepted';
export type Activity = {
  id: string; user_id: string; day: Day; title: string; minutes: number; results: SharedResult[]; seq: number;
  person: Person; kudos: number; comments: number; /** Whether you gave kudos. */ mine: boolean;
};
export type Comment = { id: string; user_id: string; body: string; created_at: string; person: Person | null };
/** Someone you looked up: whether you follow them, and whether they follow you. */
export type Found = Person & { status: FollowStatus | null; follower: FollowStatus | null };
export type Place = Person & { days: number; minutes: number; place: number };
export type People = { requests: Person[]; following: (Person & { status: FollowStatus })[]; followers: Person[] };
export type ReportKind = 'person' | 'activity' | 'comment';
export type ReportReason = 'spam' | 'harassment' | 'inappropriate' | 'impersonation' | 'other';

export const FEED_PAGE = 20;
export const cleanUsername = (typed: string) => typed.trim().replace(/^@/, '').toLowerCase();
export const validUsername = (username: string) => /^[a-z0-9_]{3,20}$/.test(username);

const CARD = 'user_id, username, name';
const ACTIVITY = `id, user_id, day, title, minutes, results, seq, person:people!shared_activities_user_id_fkey(${CARD}), kudos(count), given:kudos(user_id), comments(count)`;

type Answer<T> = { data: T | null; error: { message: string; code?: string } | null };
/** The rows, or an error that keeps the server's code. */
async function read<T>(query: PromiseLike<Answer<unknown>>): Promise<T> {
  const { data, error } = await query;
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as T;
}

type Count = [{ count: number }];
type ActivityRow = Omit<Activity, 'kudos' | 'comments' | 'mine'> & { kudos: Count; comments: Count; given: unknown[] };
const toActivity = ({ kudos, comments, given, ...row }: ActivityRow): Activity => ({ ...row, kudos: kudos[0].count, comments: comments[0].count, mine: given.length > 0 });

/**
 * Everything the Friends screens ask the server. The database decides what comes back:
 * nothing here filters for privacy, so a mistake in the app can't show too much.
 */
export function createSocial(client: SupabaseClient, me: string) {
  const activities = () => client.from('shared_activities').select(ACTIVITY).eq('given.user_id', me);

  return {
    me,
    card: () => read<Person | null>(client.from('people').select(CARD).eq('user_id', me).maybeSingle()),
    /** Returns what is wrong with the username, or null when it is saved. */
    async saveCard(values: { username: string; name: string }): Promise<string | null> {
      const username = cleanUsername(values.username);
      if (!validUsername(username)) return 'Use 3 to 20 letters, numbers or underscores.';
      const card = { username, name: values.name.trim().slice(0, 40) };
      const { data, error } = await client.from('people').update(card).eq('user_id', me).select('user_id');
      const failed = error ?? (data?.length ? null : (await client.from('people').insert(card)).error);
      if (failed?.code === '23505') return 'This username is taken. Try another one.';
      if (failed) throw Object.assign(new Error(failed.message), { code: failed.code });
      return null;
    },

    /** Deletes your username, and with it follows, what followers saw, kudos and comments. */
    async leave() { await read(client.from('people').delete().eq('user_id', me)); },

    async find(typed: string): Promise<Found | null> {
      const username = cleanUsername(typed);
      if (!validUsername(username)) return null;
      const [person] = await read<Person[]>(client.rpc('find_person', { wanted: username }));
      if (!person) return null;
      const id = person.user_id;
      const follows = id === me ? [] : await read<{ follower_id: string; status: FollowStatus }[]>(client.from('follows').select('follower_id, status').or(`follower_id.eq.${id},followed_id.eq.${id}`));
      const from = (who: string) => follows.find((f) => f.follower_id === who)?.status ?? null;
      return { ...person, status: from(me), follower: from(id) };
    },
    /** `wait` when they said no less than 30 days ago. */
    request: (person: string) => read<FollowStatus | 'not_found' | 'wait'>(client.rpc('request_follow', { person })),
    async accept(person: string) { await read(client.from('follows').update({ status: 'accepted' }).eq('follower_id', person).eq('followed_id', me)); },
    /** Says no to a request, or ends an approved one. */
    async remove(person: string) { await read(client.from('follows').delete().eq('follower_id', person).eq('followed_id', me)); },
    /** Takes back your request, or stops following. */
    async unfollow(person: string) { await read(client.from('follows').delete().eq('follower_id', me).eq('followed_id', person)); },

    async people(): Promise<People> {
      const [mine, theirs] = await Promise.all([
        read<{ status: FollowStatus; person: Person }[]>(client.from('follows').select(`status, person:people!follows_followed_id_fkey(${CARD})`).eq('follower_id', me)),
        read<{ status: FollowStatus; person: Person }[]>(client.from('follows').select(`status, person:people!follows_follower_id_fkey(${CARD})`).eq('followed_id', me)),
      ]);
      const byName = (a: Person, b: Person) => a.name.localeCompare(b.name);
      const those = (status: FollowStatus) => theirs.filter((f) => f.status === status).map((f) => f.person).sort(byName);
      return { requests: those('pending'), following: mine.map((f) => ({ ...f.person, status: f.status })).sort(byName), followers: those('accepted') };
    },
    /** How many people wait for your answer. */
    async waiting(): Promise<number> {
      const { count, error } = await client.from('follows').select('*', { count: 'exact', head: true }).eq('followed_id', me).eq('status', 'pending');
      if (error) throw new Error(error.message);
      return count ?? 0;
    },

    /** What you and the people you follow shared, or one person, newest day first. */
    async feed({ person, count = FEED_PAGE }: { person?: string; count?: number } = {}): Promise<Activity[]> {
      let query = activities().order('day', { ascending: false }).order('seq', { ascending: false }).limit(count);
      if (person) query = query.eq('user_id', person);
      return (await read<ActivityRow[]>(query)).map(toActivity);
    },
    async activity(id: string): Promise<Activity | null> {
      const row = await read<ActivityRow | null>(activities().eq('id', id).maybeSingle());
      return row && toActivity(row);
    },
    async kudos(activity: string, give: boolean) {
      await read(give
        ? client.from('kudos').upsert({ activity_id: activity, user_id: me }, { onConflict: 'activity_id,user_id', ignoreDuplicates: true })
        : client.from('kudos').delete().eq('activity_id', activity).eq('user_id', me));
    },
    comments: (activity: string) => read<Comment[]>(client.from('comments').select(`id, user_id, body, created_at, person:people(${CARD})`).eq('activity_id', activity).order('created_at').limit(200)),
    async comment(activity: string, body: string) { await read(client.from('comments').insert({ activity_id: activity, body: body.trim() })); },
    async deleteComment(id: string) { await read(client.from('comments').delete().eq('id', id)); },

    leaderboard: (day: Day) => read<Place[]>(client.rpc('weekly_leaderboard', { on_day: day })),

    async block(person: string) { await read(client.rpc('block_person', { person })); },
    async unblock(person: string) { await read(client.from('blocks').delete().eq('blocked_id', person).eq('blocker_id', me)); },
    async blocked(): Promise<Person[]> {
      // A block outlives the card of the person, so someone who left Friends has no name here until they come back.
      const ids = (await read<{ blocked_id: string }[]>(client.from('blocks').select('blocked_id').eq('blocker_id', me).order('created_at'))).map((b) => b.blocked_id);
      const cards = ids.length ? await read<Person[]>(client.from('people').select(CARD).in('user_id', ids)) : [];
      return ids.flatMap((id) => cards.find((c) => c.user_id === id) ?? []);
    },
    /** False when the person, activity or comment is gone. */
    report: (kind: ReportKind, target: string, reason: ReportReason, note: string) => read<boolean>(client.rpc('send_report', { kind, target, reason, note: note.trim().slice(0, 1000) })),
  };
}

export type Social = ReturnType<typeof createSocial>;
