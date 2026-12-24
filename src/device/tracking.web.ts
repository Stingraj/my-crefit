/** In a browser, positions only arrive while the page is open. Good for trying the app, not for a real run. */
import { getRepo } from '@/db';
import type { Fix, Kind } from '@/domain/track';
import { sayKilometres } from '@/lib/voice';

export type Access = 'ok' | 'ask' | 'denied' | 'approximate' | 'off';
export type Spot = { latitude: number; longitude: number; accuracy: number | null };

const options: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 };
let recording: number | null = null;

export async function access(): Promise<Access> {
  if (!navigator.geolocation) return 'off';
  const { state } = await navigator.permissions.query({ name: 'geolocation' });
  return state === 'granted' ? 'ok' : state === 'denied' ? 'denied' : 'ask';
}

export function ask(): Promise<Access> {
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(() => resolve('ok'), (error) => resolve(error.code === error.PERMISSION_DENIED ? 'denied' : 'ok'), options);
  });
}

export const isMeasuring = () => Promise.resolve(recording !== null);

let waiting: Fix[] = [];
let saving = false;
/** Saves everything that has arrived so far in one go. A page that was asleep gets many positions at once. */
async function save() {
  if (saving) return;
  saving = true;
  try {
    const repo = await getRepo();
    while (waiting.length) {
      const batch = waiting;
      waiting = [];
      if (await repo.addFixes(batch)) void sayKilometres();
    }
  } finally { saving = false; }
}

export async function begin(_kind: Kind) {
  const now = await access();
  if (now !== 'ok') throw new Error(`No location: ${now}`);
  if (recording !== null) return;
  recording = navigator.geolocation.watchPosition(({ timestamp, coords }) => {
    waiting.push({ at: timestamp, latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy, altitude: coords.altitude, altitude_accuracy: coords.altitudeAccuracy, speed: coords.speed });
    void save();
  }, () => undefined, options);
}

export async function end() {
  if (recording !== null) navigator.geolocation.clearWatch(recording);
  recording = null;
}

export function watch(onSpot: (spot: Spot) => void): () => void {
  const id = navigator.geolocation.watchPosition(({ coords }) => onSpot(coords), () => undefined, options);
  return () => navigator.geolocation.clearWatch(id);
}
