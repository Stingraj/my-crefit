import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { getRepo, type Track } from '@/db';
import { getSetting } from '@/db/settings';
import { begin, end, isMeasuring } from '@/device/tracking';
import { extend, newTrace, type Kind, type Trace } from '@/domain/track';

/** After this long without any position, the phone has most likely stopped the app. */
const LOST = 10 * 60_000;
/** Positions that were held back while the screen was locked arrive within this time after opening the app. */
const LATE = 5000;

// Starting, pausing and checking must never overlap, or one would undo the other.
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = queue.then(work, work);
  queue = mine.catch(() => undefined);
  return mine;
}

export const startRecording = (kind: Kind, stepId: string, sessionId: string | null) => inTurn(async () => {
  const repo = await getRepo();
  if (await repo.track()) return;
  await repo.startTrack(kind, stepId, sessionId);
  try { await begin(kind); } catch (error) { await repo.discardTrack(); throw error; }
});

export const pauseRecording = () => inTurn(async () => {
  await (await getRepo()).pauseTrack();
  await end().catch(() => undefined);
});

export const resumeRecording = () => inTurn(async () => {
  const repo = await getRepo();
  const track = await repo.track();
  if (!track) return;
  await begin(track.kind);
  await repo.resumeTrack();
});

export const finishRecording = (title: string) => inTurn(async () => {
  const repo = await getRepo();
  await repo.pauseTrack();
  await end().catch(() => undefined);
  return repo.finishTrack(title, getSetting('keepRoutes', true));
});

export const discardRecording = () => inTurn(async () => {
  await end().catch(() => undefined);
  await (await getRepo()).discardTrack();
});

/** Makes the phone and the saved recording agree, for example after the phone closed the app in the middle of a run. */
export const checkRecording = () => inTurn(async () => {
  const repo = await getRepo();
  const track = await repo.track();
  const measuring = await isMeasuring();
  if (track?.legs.at(-1)?.ended_at !== null) {
    if (measuring) await end();
    return;
  }
  const opened = Date.now();
  const seen = (await repo.lastSeen()) ?? 0;
  if (measuring) {
    await begin(track.kind).catch(() => undefined);
    if (opened - seen < LOST) return;
    await new Promise((resolve) => setTimeout(resolve, LATE));
    // One old position can come from the phone's memory. Several mean that recording never stopped.
    if (await repo.countFixes(seen, opened) >= 3) return;
  }
  await end().catch(() => undefined);
  await repo.stopTrack(seen);
});

/** Checks when the app opens and every time it comes back to the front. */
export function useRecordingCheck() {
  useEffect(() => {
    const check = () => void checkRecording().catch(() => undefined);
    check();
    const app = AppState.addEventListener('change', (state) => { if (state === 'active') check(); });
    return () => app.remove();
  }, []);
}

export type Live = { trace: Trace; now: number; /** The route for the map, refreshed every few seconds to save battery. */ drawn: [number, number][][] };

/** Follows an open recording second by second. Only reads positions that are new. */
export function useTrace(track: Track | null | undefined): Live | null {
  const [live, setLive] = useState<(Live & { id: string }) | null>(null);
  const id = track?.id;
  const kind = track?.kind;
  useEffect(() => {
    if (!id || !kind) return undefined;
    let trace = newTrace(kind);
    let drawn: Live['drawn'] = [];
    let after = 0, drawnAt = 0, drawnPoints = 0;
    let busy = false, over = false;
    const read = async () => {
      if (busy) return;
      busy = true;
      try {
        const fixes = await (await getRepo()).fixes(id, after);
        if (fixes.length) { after = fixes.at(-1)!.id; trace = extend(trace, fixes); }
        const now = Date.now();
        if (trace.points.length !== drawnPoints && now - drawnAt >= 3000) {
          drawn = [];
          for (const p of trace.points) (drawn[p.leg] ??= []).push([p.latitude, p.longitude]);
          drawn = drawn.filter(Boolean);
          drawnAt = now;
          drawnPoints = trace.points.length;
        }
        if (!over) setLive({ id, trace, now, drawn });
      } catch { /* The next second tries again. */ } finally { busy = false; }
    };
    void read();
    const timer = setInterval(() => void read(), 1000);
    return () => { over = true; clearInterval(timer); };
  }, [id, kind]);
  return live && live.id === id ? live : null;
}
