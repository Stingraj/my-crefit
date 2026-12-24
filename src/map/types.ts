import type { ReactNode } from 'react';

import type { RouteLeg } from '@/domain/track';

/** Everything a screen knows about maps. The map service itself is only used in RouteMap.tsx and cache.ts. */
export type RouteMapProps = {
  /** One line for each stretch between pauses, as [latitude, longitude]. */
  legs: readonly (readonly (readonly [latitude: number, longitude: number, ...unknown[]])[])[] | readonly RouteLeg[];
  /** Where the person is now. The map follows this place. */
  here?: { latitude: number; longitude: number } | null;
  label: string;
  /** How much of the lower edge is hidden under a panel. Nothing important is put there. */
  covered?: number;
  /** Shown on top of the map, for example while GPS is still searching. */
  children?: ReactNode;
};
