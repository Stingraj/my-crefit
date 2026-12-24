/** Things Mo can wear. They are earned by showing up and by skills, never by weight or looks. */
export type Slot = 'head' | 'eyes' | 'neck' | 'wrists' | 'waist' | 'back';
export type WearId = 'wristbands' | 'cap' | 'shades' | 'headphones' | 'medal' | 'belt' | 'skateboard' | 'sword' | 'nightcap' | 'chef' | 'cape' | 'laurel' | 'crown';
export type Wear = { id: WearId; slot: Slot; title: string; /** The achievement that earns it. */ needs: string };

export const WARDROBE: readonly Wear[] = [
  { id: 'wristbands', slot: 'wrists', title: 'Wristbands', needs: 'days-1' },
  { id: 'cap', slot: 'head', title: 'Cap', needs: 'days-10' },
  { id: 'headphones', slot: 'head', title: 'Headphones', needs: 'days-25' },
  { id: 'shades', slot: 'eyes', title: 'Sunglasses', needs: 'weeks-4' },
  { id: 'nightcap', slot: 'head', title: 'Nightcap', needs: 'nights-7' },
  { id: 'chef', slot: 'head', title: 'Chef’s hat', needs: 'food-7' },
  { id: 'belt', slot: 'waist', title: 'Black belt', needs: 'steps-5' },
  { id: 'skateboard', slot: 'back', title: 'Skateboard', needs: 'skate-5' },
  { id: 'sword', slot: 'back', title: 'Practice sword', needs: 'sword-5' },
  { id: 'medal', slot: 'neck', title: 'Medal', needs: 'challenge-1' },
  { id: 'cape', slot: 'back', title: 'Cape', needs: 'challenge-30' },
  { id: 'laurel', slot: 'head', title: 'Laurel wreath', needs: 'days-100' },
  { id: 'crown', slot: 'head', title: 'Crown', needs: 'challenge-75' },
];
export const WEAR_BY_ID = new Map<string, Wear>(WARDROBE.map((w) => [w.id, w]));

/** Puts something on or takes it off. Only one thing fits in each place. */
export function dress(wears: readonly string[], id: WearId): string[] {
  if (wears.includes(id)) return wears.filter((w) => w !== id);
  const { slot } = WEAR_BY_ID.get(id)!;
  return [...wears.filter((w) => WEAR_BY_ID.get(w)?.slot !== slot), id];
}
