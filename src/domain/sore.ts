import { areasOf, type Exercise } from '@/content/library';
import type { BodyPart } from '@/content/path';

import { latestResults, placements, worksWhatHurt, type Area } from './bodyCheck';
import type { History } from './today';

/** How a body part is called inside a sentence. */
export const partName = (part: BodyPart) => (part === 'ankle' ? 'foot or ankle' : part === 'shin' ? 'shin or calf' : part);

/** What to leave alone: body parts chosen in the profile, and whatever works the same parts as a test that hurt. */
export function sorePlaces(h: Pick<History, 'profile' | 'checks'>) {
  const results = latestResults(h.checks);
  const areas = new Set(placements(results).filter((p) => p.pain).map((p) => p.area));
  const parts = new Set<BodyPart>(h.profile.pain_areas);
  return {
    parts, areas,
    /** Why an exercise is left out, or null when nothing speaks against it. */
    why(step: Pick<Exercise, 'loads' | 'ladder' | 'area' | 'areas'>): string | null {
      const part = step.loads.find((l) => parts.has(l));
      if (part) return `loads your ${partName(part)}`;
      return areasOf(step).some((a) => areas.has(a as Area)) || worksWhatHurt(step.loads, results) ? 'works what hurt in your Body Check' : null;
    },
  };
}
