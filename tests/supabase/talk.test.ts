/** Runs against the local Supabase. What talking with Mo may cost, and who can see how much someone talked. */
import { newClient, person, removeEveryone } from '../support/server';

afterAll(removeEveryone);

describe('talking with Mo', () => {
  it('is only for people who are signed in', async () => {
    const stranger = newClient();
    expect((await stranger.rpc('talk_allowed')).error).not.toBeNull();
    expect((await stranger.rpc('speech_allowed', { letters: 10 })).error).not.toBeNull();
  });

  it('ends for the day after 150 answers or 60,000 letters, for that person alone', async () => {
    const [a, b] = [await person(), await person()];
    for (let i = 0; i < 150; i += 25) for (const { data } of await Promise.all(Array.from({ length: 25 }, () => a.client.rpc('talk_allowed')))) expect(data).toBe(true);
    expect((await a.client.rpc('talk_allowed')).data).toBe(false);
    expect((await b.client.rpc('talk_allowed')).data).toBe(true);

    // Nobody can lower the count, or use it up with one huge number.
    expect((await b.client.rpc('speech_allowed', { letters: -100_000 })).data).toBe(true);
    expect((await b.client.rpc('speech_allowed', { letters: 2_000_000_000 })).data).toBe(true);
    const more = (await Promise.all(Array.from({ length: 99 }, () => b.client.rpc('speech_allowed', { letters: 600 })))).map((r) => r.data);
    // One letter and 600 are used already, so 98 of these 99 fit.
    expect(more.filter((ok) => ok === true)).toHaveLength(98);
    expect((await b.client.rpc('speech_allowed', { letters: 600 })).data).toBe(false);
  });

  it('keeps the counts away from everyone', async () => {
    const a = await person();
    expect((await a.client.rpc('add_talk_tokens', { person: a.id, fresh: 1, cached: 1, written: 1 })).error).not.toBeNull();
    expect((await a.client.rpc('count_talk', { more_answers: -5, more_letters: 0, most_answers: 1, most_letters: 1 })).error).not.toBeNull();
    expect((await a.client.from('voice_usage').select()).error).not.toBeNull();
    expect((await a.client.from('talk_costs').select()).error).not.toBeNull();
  });
});
