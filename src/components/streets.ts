/** What the two street maps, for phones and for browsers, have in common. */
export type StreetMapProps = { lon: number; lat: number; zoom: number; dark: boolean; onState: (state: 'streets' | 'none') => void };

export const STREETS = { light: 'https://tiles.openfreemap.org/styles/positron', dark: 'https://tiles.openfreemap.org/styles/dark' } as const;
