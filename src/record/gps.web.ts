import type { Position } from '@/domain/track';

import type { Access, Gps } from './recorder';

/** GPS in a browser. It stops when the page is closed or the screen goes off. */
let deliver: (points: Position[]) => Promise<void> = async () => undefined;
export function onPositions(take: (points: Position[]) => Promise<void>) { deliver = take; }

const OPTIONS: PositionOptions = { enableHighAccuracy: true, maximumAge: 0 };
const toPosition = ({ timestamp, coords }: GeolocationPosition): Position => ({ at: Math.round(timestamp), latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy, altitude: coords.altitude });

/** Browsers only ask when a position is wanted. */
const request = () => new Promise<Access>((resolve) => {
  navigator.geolocation.getCurrentPosition(() => resolve('ok'), (error) => resolve(error.code === error.PERMISSION_DENIED ? 'denied' : 'ok'), { timeout: 10_000 });
});

let watching: number | null = null;

export const gps: Gps = {
  async access(ask) {
    if (!('geolocation' in navigator)) return 'off';
    const state = await navigator.permissions.query({ name: 'geolocation' }).then((p) => p.state, () => 'prompt' as const);
    if (state === 'granted') return 'ok';
    if (state === 'denied') return 'denied';
    return ask ? request() : 'ask';
  },
  async start() {
    watching ??= navigator.geolocation.watchPosition((p) => void deliver([toPosition(p)]), undefined, OPTIONS);
  },
  async stop() {
    if (watching !== null) navigator.geolocation.clearWatch(watching);
    watching = null;
  },
};

/** Positions while a screen is open, to show how good GPS is before the start. Returns how to stop. */
export function watch(listener: (point: Position) => void): () => void {
  const id = navigator.geolocation.watchPosition((p) => listener(toPosition(p)), undefined, OPTIONS);
  return () => navigator.geolocation.clearWatch(id);
}
