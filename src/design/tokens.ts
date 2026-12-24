/** MOTION's design tokens. Screens use these names and never raw values. */

/** One part of the day has one colour, everywhere in the app. */
export type Topic = 'train' | 'food' | 'sleep' | 'water';
/** `main` for shapes, `tint` for quiet surfaces, `text` for words on a tint or a card. */
export type Hue = { main: string; tint: string; text: string };

export type Theme = {
  dark: boolean;
  background: string;
  /** Raised surface. */
  card: string;
  /** Text and the main shapes. */
  ink: string;
  soft: string;
  /** Unfilled part of a measure, and dividers. */
  track: string;
  /** Quiet surface for controls. */
  fill: string;
  /** The edge under a quiet control. */
  edge: string;
  /** The line around a text field. */
  field: string;
  accent: string;
  /** Large, bold text on the accent. */
  onAccent: string;
  /** The edge under an accent button. */
  accentEdge: string;
  /** Orange that is dark enough for white text of any size. */
  accentDeep: string;
  /** The black card. Always dark, so its text is always `onStage`. */
  stage: string;
  onStage: string;
  onStageSoft: string;
  /** The sun Mo stands in front of. */
  sun: string;
  error: string;
  errorTint: string;
  hue: Record<Topic, Hue>;
  /** Third colour next to orange and blue, for fat. */
  amber: string;
};

export const light: Theme = {
  dark: false, background: '#FAF6F0', card: '#FFFFFF', ink: '#14110F', soft: '#6A6058', track: '#EBE1D6', fill: '#F3EBE1', edge: '#DDCFC0', field: '#94877B',
  accent: '#FF5A1F', onAccent: '#FFFFFF', accentEdge: '#C23A00', accentDeep: '#C23A00', stage: '#14110F', onStage: '#FFF8F1', onStageSoft: '#C9BDB1', sun: '#FFDDBF',
  error: '#B3261E', errorTint: '#FCE5E2', amber: '#C98A00',
  hue: {
    train: { main: '#FF5A1F', tint: '#FFE7DB', text: '#B53600' }, food: { main: '#1F9D55', tint: '#DDF2E4', text: '#136638' },
    sleep: { main: '#6A3FE0', tint: '#EAE3FD', text: '#4F2BB8' }, water: { main: '#1692C8', tint: '#DBEFF9', text: '#0B5F86' },
  },
};

export const dark: Theme = {
  dark: true, background: '#12100E', card: '#1E1B18', ink: '#FBF5EE', soft: '#B8ACA0', track: '#3A342E', fill: '#2B2722', edge: '#0A0908', field: '#7A7068',
  accent: '#F9602A', onAccent: '#FFFFFF', accentEdge: '#A63200', accentDeep: '#C23A00', stage: '#2E2017', onStage: '#FFF8F1', onStageSoft: '#D3C3B4', sun: '#4A2C18',
  error: '#FFB4AB', errorTint: '#45211D', amber: '#C99413',
  hue: {
    train: { main: '#F9602A', tint: '#3D2417', text: '#FFB08F' }, food: { main: '#35AE6C', tint: '#17321F', text: '#8FE0B0' },
    sleep: { main: '#8258EA', tint: '#2B2148', text: '#C9B8FF' }, water: { main: '#3FA6D0', tint: '#14303D', text: '#9AD8F2' },
  },
};

/** Spacing in steps of four. */
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
/** Bigger surfaces have rounder corners. */
export const radius = { s: 12, m: 18, l: 26, pill: 99 } as const;

/** Distance from the screen edge to content. */
export const gutter = 20;
export const line = { thick: 8, thin: 2, hair: 1 } as const;
/** How far a button stands out, and how far it sinks when pressed. */
export const lip = 4;

export const font = {
  regular: 'Inter_400Regular', medium: 'Inter_500Medium', semibold: 'Inter_600SemiBold',
  display: 'BricolageGrotesque_700Bold', heavy: 'BricolageGrotesque_800ExtraBold',
} as const;

export const type = {
  count: { fontFamily: font.heavy, fontSize: 84, lineHeight: 90, letterSpacing: -2 },
  big: { fontFamily: font.heavy, fontSize: 46, lineHeight: 50, letterSpacing: -1.2 },
  figure: { fontFamily: font.display, fontSize: 25, lineHeight: 30, letterSpacing: -0.4 },
  title: { fontFamily: font.heavy, fontSize: 31, lineHeight: 35, letterSpacing: -0.7 },
  heading: { fontFamily: font.display, fontSize: 20, lineHeight: 25, letterSpacing: -0.2 },
  /** Large and bold on purpose: white on orange is only readable at this size. */
  button: { fontFamily: font.display, fontSize: 19, lineHeight: 24, letterSpacing: -0.1 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 24 },
  strong: { fontFamily: font.semibold, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: font.medium, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
} as const;
