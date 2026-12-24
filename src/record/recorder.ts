import type { Activity, Repo } from '@/db';
import { newTrack, QUIET, replay, sayKilometre, step, type Position, type Sport, type Track, type TrackEvent } from '@/domain/track';

/** Whether GPS can be used. `ask`: the user hasn't been asked yet. `rough`: only an approximate place was allowed. */
export type Access = 'ok' | 'ask' | 'denied' | 'rough' | 'off';

export type Gps = {
  access(ask: boolean): Promise<Access>;
  /** Sends positions to the recorder, also with the screen off. Starting twice is harmless. */
  start(sport: Sport): Promise<void>;
  stop(): Promise<void>;
};

export type Snapshot = {
  /** False until the phone's database was read. */
  loaded: boolean;
  activity: Activity | null;
  track: Track | null;
  /** The newest position, good or weak. */
  heard: { at: number; accuracy: number | null } | null;
  problem: Exclude<Access, 'ok' | 'ask'> | 'failed' | null;
};

/** GPS goes off this long after Pause, to save the battery. Resume turns it on again. */
const REST = 15 * 60_000;
/** A kilometre that ended longer ago is old news. */
const FRESH = 60_000;

/**
 * Records one activity at a time. Every position and press is saved first and
 * counted second, so a crash loses nothing: the next start reads the rows again.
 */
export function createRecorder({ repo, gps, say, now = Date.now }: { repo: () => Promise<Repo>; gps: Gps; say: (text: string) => void; now?: () => number }) {
  let shown: Snapshot = { loaded: false, activity: null, track: null, heard: null, problem: null };
  let events: TrackEvent[] = [];
  /** Positions that came in while something else was being saved. They are saved together. */
  let waiting: Position[] = [];
  let spoken = 0;
  const listeners = new Set<() => void>();
  const show = (next: Partial<Snapshot>) => { shown = { ...shown, ...next }; for (const listener of [...listeners]) listener(); };
  const clear = () => { events = []; spoken = 0; show({ activity: null, track: null, heard: null }); };

  // One thing at a time. Positions keep coming while a button is being handled.
  let tail: Promise<unknown> = Promise.resolve();
  const queue = <T>(work: () => Promise<T>): Promise<T> => {
    const next = tail.then(work, work);
    tail = next.catch(() => undefined);
    return next;
  };

  async function load() {
    if (shown.loaded) return;
    const store = await repo();
    const activity = await store.openActivity();
    if (activity) {
      events = await store.trackEvents(activity.id);
      const track = replay(activity.sport, activity.auto_pause, events);
      spoken = track.kilometres.length;
      show({ activity, track });
      // The app closed between the Finish button and saving the totals.
      if (track.state === 'finished') await close(activity, track);
    }
    show({ loaded: true });
  }

  async function close(activity: Activity, track: Track) {
    await gps.stop().catch(() => undefined);
    await (await repo()).finishActivity(activity.id, track, new Date(track.at));
    clear();
  }

  /** Adds saved events to the totals. One that comes late goes where it belongs, and everything is counted again. */
  function add(more: TrackEvent[]) {
    const { activity } = shown;
    let { track } = shown;
    if (!activity || !track || !more.length) return;
    const last = events.at(-1)?.at ?? 0;
    const inOrder = more.every((e, i) => e.at > (more[i - 1]?.at ?? last));
    events = inOrder ? events.concat(more) : events.concat(more).sort((a, b) => a.at - b.at);
    track = inOrder ? more.reduce(step, track) : replay(activity.sport, activity.auto_pause, events);
    show({ track });
    if (track.kilometres.length > spoken) {
      spoken = track.kilometres.length;
      if (now() - track.at < FRESH) say(sayKilometre(track));
    }
  }

  async function press(kind: 'pause' | 'resume' | 'finish') {
    if (shown.activity) add([await (await repo()).addPress(shown.activity.id, kind)]);
  }

  /** Turns GPS on, or says why it can't. */
  async function listen(sport: Sport, ask: boolean): Promise<boolean> {
    try {
      const access = await gps.access(ask);
      if (access !== 'ok') { show({ problem: access === 'ask' ? 'denied' : access }); return false; }
      await gps.start(sport);
      show({ problem: null });
      return true;
    } catch {
      show({ problem: 'failed' });
      return false;
    }
  }

  /** The activity can disappear: "Delete everything", or a deletion on another phone. */
  async function check() {
    if (!shown.activity) return;
    const open = await (await repo()).openActivity();
    if (open?.id === shown.activity.id) return;
    await gps.stop().catch(() => undefined);
    clear();
  }

  async function save(points: readonly Position[]) {
    await load();
    const { activity, track } = shown;
    if (!activity || !track) { await gps.stop().catch(() => undefined); return; }
    const newest = points.at(-1)!;
    show({ heard: { at: newest.at, accuracy: newest.accuracy } });
    const paused = track.state === 'paused';
    if (paused && now() - track.at > REST) await gps.stop().catch(() => undefined);
    // Where you go during a pause is nobody's business. A position from just before it still counts.
    const began = events[0]!.at;
    const useful = points.filter((p) => p.at > began && (!paused || p.at < track.at));
    if (!useful.length) return;
    try {
      await (await repo()).addPoints(activity.id, useful);
      add(useful);
    } catch (error) {
      await check();
      if (shown.activity) throw error;
    }
  }

  return {
    snapshot: () => shown,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    check: () => queue(check),

    /** Call when the app comes to the front. Goes on with an activity that was still recording. */
    wake: () => queue(async () => {
      await (await repo()).closeOldActivities();
      await check();
      await load();
      const { activity, track, heard } = shown;
      // Starting GPS again interrupts it for a moment, so not while positions are coming in.
      const alive = heard && now() - heard.at < QUIET;
      if (activity && !alive && (track?.state === 'recording' || track?.state === 'still')) await listen(activity.sport, false);
    }),

    start: (sport: Sport, autoPause: boolean) => queue(async () => {
      await load();
      if (shown.activity || !(await listen(sport, true))) return;
      const store = await repo();
      const id = await store.startActivity(sport, autoPause);
      events = await store.trackEvents(id);
      spoken = 0;
      show({ activity: await store.activity(id), track: events.reduce(step, newTrack(sport, autoPause)) });
    }),
    pause: () => queue(async () => {
      const state = shown.track?.state;
      if (state === 'recording' || state === 'still') await press('pause');
    }),
    resume: () => queue(async () => {
      if (shown.activity && shown.track?.state === 'paused' && await listen(shown.activity.sport, true)) await press('resume');
    }),
    /** Saves the totals and returns the id. A second tap returns null. */
    finish: () => queue(async (): Promise<string | null> => {
      const { activity } = shown;
      if (!activity) return null;
      await press('finish');
      await close(activity, shown.track!);
      return activity.id;
    }),
    discard: () => queue(async () => {
      const { activity } = shown;
      if (!activity) return;
      await gps.stop().catch(() => undefined);
      await (await repo()).deleteActivity(activity.id);
      clear();
    }),

    /** New positions from the phone. Also called when the phone starts the app without a screen. */
    take(more: readonly Position[]) {
      waiting = waiting.concat(more);
      return queue(async () => {
        const points = waiting;
        waiting = [];
        if (points.length) await save(points);
      });
    },
  };
}

export type Recorder = ReturnType<typeof createRecorder>;
