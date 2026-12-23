/** MOTION's design tokens. Screens use these names and never raw values. */
export const palette = {
  indigo: '#1A2148',
  paper: '#F5F7FA',
  night: '#0E1330',
  turmeric: '#F2B01E',
} as const;

export type Theme = {
  dark: boolean;
  background: string;
  /** Text and the main stroke. */
  ink: string;
  soft: string;
  /** Unfilled part of a line, and dividers. */
  track: string;
  /** Quiet surface for controls. */
  fill: string;
  accent: string;
  /** Text that sits on the accent. */
  onAccent: string;
  error: string;
};

export const light: Theme = {
  dark: false, background: palette.paper, ink: palette.indigo, soft: '#5B6385', track: '#CFD5E3', fill: '#E6EAF2',
  accent: palette.turmeric, onAccent: palette.indigo, error: '#B3261E',
};

export const dark: Theme = {
  dark: true, background: palette.night, ink: '#EEF1F8', soft: '#9AA3C7', track: '#343C68', fill: '#1B2247',
  accent: palette.turmeric, onAccent: palette.indigo, error: '#FFB4AB',
};

/** Spacing in steps of four. */
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

/** Distance from the screen edge to content. */
export const gutter = 24;

/** One stroke width for every line the app draws. */
export const line = { thick: 6, thin: 2, hair: 1 } as const;

export const font = {
  regular: 'AnekLatin_400Regular',
  medium: 'AnekLatin_500Medium',
  semibold: 'AnekLatin_600SemiBold',
  /** Wide cut, for numbers that are read from across the room. */
  wide: 'AnekLatinExpanded_600SemiBold',
} as const;

export const type = {
  count: { fontFamily: font.wide, fontSize: 88, lineHeight: 96 },
  figure: { fontFamily: font.wide, fontSize: 30, lineHeight: 36 },
  title: { fontFamily: font.semibold, fontSize: 30, lineHeight: 35, letterSpacing: -0.3 },
  heading: { fontFamily: font.semibold, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: font.regular, fontSize: 17, lineHeight: 25 },
  strong: { fontFamily: font.semibold, fontSize: 17, lineHeight: 25 },
  label: { fontFamily: font.medium, fontSize: 15, lineHeight: 20 },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
} as const;
