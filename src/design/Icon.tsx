import Svg, { Path } from 'react-native-svg';

import { useTheme } from './theme';

const ICONS = {
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18', minus: 'M6 12h12', plus: 'M5 12h14M12 5v14', check: 'M5 12.5l4.5 4.5L19 7.5', down: 'M5 9l7 7 7-7', up: 'M5 15l7-7 7 7',
  edit: 'M4 20l1-4.5L16 4.5a1.8 1.8 0 012.5 0l1 1a1.8 1.8 0 010 2.5L8.5 19 4 20zM14 6.5l3.5 3.5',
  person: 'M4.5 20c1-4 4-5.5 7.5-5.5s6.5 1.5 7.5 5.5M12 11a3.8 3.8 0 100-7.6A3.8 3.8 0 0012 11z',
  today: 'M4 11l8-7 8 7v8.5a.5.5 0 01-.5.5H15v-6H9v6H4.5a.5.5 0 01-.5-.5V11z',
  train: 'M3.5 10v4M7 7v10M17 7v10M20.5 10v4M7 12h10',
  food: 'M7 3v7a2.5 2.5 0 01-5 0V3M4.5 3v18M20 21V3c-3 1-4.5 4-4.5 8.5V14H20',
  progress: 'M5 20v-7M12 20V5M19 20v-10',
  speaker: 'M4 10v4h3.5L12 18V6L7.5 10H4zM15.5 9.5a4 4 0 010 5M18 7a7.5 7.5 0 010 10',
  silent: 'M4 10v4h3.5L12 18V6L7.5 10H4zM16 9.8l4.5 4.5M20.5 9.8L16 14.3',
  play: 'M8 5.5v13l10.5-6.5L8 5.5z', clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3.5 2',
  moon: 'M20 14.5A8.5 8.5 0 119.5 4a6.8 6.8 0 0010.5 10.5z', drop: 'M12 3.5c3.5 4 6 7 6 10.3a6 6 0 01-12 0c0-3.3 2.5-6.3 6-10.3z',
  repeat: 'M17 3.5L20 6.5l-3 3M20 6.5H8a4 4 0 00-4 4V12M7 20.5L4 17.5l3-3M4 17.5h12a4 4 0 004-4V12', basket: 'M4 10h16l-1.6 9a1 1 0 01-1 .8H6.6a1 1 0 01-1-.8L4 10zM8 10l3-6M16 10l-3-6M9.5 13.5v3M14.5 13.5v3', calendar: 'M5 6h14a1 1 0 011 1v12a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1zM4 10.5h16M8.5 3.5v4M15.5 3.5v4',
  flame: 'M12 21a6.5 6.5 0 006.5-6.5c0-4-3-5.5-3.5-9-2 .8-3.5 2.5-3.8 5C10 10 9.7 9 9.7 8 7 9.7 5.5 12 5.5 14.5A6.5 6.5 0 0012 21z',
  trophy: 'M8 4h8v6a4 4 0 01-8 0V4zM8 6H4.5c0 3 1.2 4.8 3.7 5M16 6h3.5c0 3-1.2 4.8-3.7 5M12 14v3.5M8.5 20.5h7M10 17.5h4',
  scale: 'M5 4h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1zM8 9.5a5.5 5.5 0 018 0M12 11.5l1.5-3',
  send: 'M4 12L20 4.5 14 20l-3-6.5L4 12z', search: 'M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.5 15.5L20 20', bolt: 'M13 3L5.5 13.5H12L11 21l7.5-10.5H12L13 3z',
  camera: 'M4 8h3.2L9 5.5h6L16.8 8H20a1 1 0 011 1v9.5a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1zM12 17a3.7 3.7 0 100-7.4 3.7 3.7 0 000 7.4z', help: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.6 9.4a2.5 2.5 0 114 2.3c-1 .7-1.6 1.2-1.6 2.3M12 17v.1',
  share: 'M12 15V3.5M8 7.5l4-4 4 4M7 11H5v9.5h14V11h-2',
  trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13', sun: 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4',
  lock: 'M7 11V8a5 5 0 0110 0v3M6 11h12v9H6zM12 14.5v2', bell: 'M6 17V11a6 6 0 0112 0v6l1.5 1.5h-15L6 17zM10 21h4', medal: 'M12 21a5.5 5.5 0 100-11 5.5 5.5 0 000 11zM8.5 11L5 3.5h4.5L12 9l2.5-5.5H19L15.5 11',
  skate: 'M3 9c1 2 2.3 2.7 4.3 2.7h9.4c2 0 3.3-.7 4.3-2.7M7.5 18a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6zM16.5 18a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6z', pause: 'M8.5 6v12M15.5 6v12',
  friends: 'M2.5 19c.7-3.5 3-5 6-5s5.3 1.5 6 5M8.5 11a3.3 3.3 0 100-6.6 3.3 3.3 0 000 6.6zM15.5 4.7a3.3 3.3 0 010 6M17.5 14.3c2.2.6 3.5 2.1 4 4.7',
  heart: 'M12 19.5S4.5 15 4.5 9.7A4 4 0 0112 7.8a4 4 0 017.5 1.9C19.5 15 12 19.5 12 19.5z',
  comment: 'M5.5 5h13A1.5 1.5 0 0120 6.5v8a1.5 1.5 0 01-1.5 1.5H11l-4.5 3.8V16h-1A1.5 1.5 0 014 14.5v-8A1.5 1.5 0 015.5 5z',
  walk: 'M13 5.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM9 21l2-5.5M11 15.5L10.5 11l1.5-3M12 8l1.5 3 3 1M11 15.5l3 2 1 3.5M12 8l-3 1.5L8 13',
  ride: 'M6 19a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM18 19a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM6 15.5l3.5-7h6l2.5 7M9.5 8.5l3.5 7h-7M13 15.5l3-7M8 6.5h3M15.5 8.5L15 6h2.5',
  run: 'M14.5 5.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM8 21l3-5-2.5-3 2-5L7 9.5 5.5 13M10.5 8l3.5 1 2 3h3M11 16l3.5 2 .5 4', swap: 'M5 8h13l-3.5-3.5M19 16H6l3.5 3.5', refresh: 'M19.5 9A8 8 0 105 16.5M19.5 4v5h-5',
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 24, color, width = 2, filled }: { name: IconName; size?: number; color?: string; width?: number; filled?: boolean }) {
  const theme = useTheme();
  const ink = color ?? theme.ink;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <Path d={ICONS[name]} stroke={ink} fill={filled || name === 'play' ? ink : 'none'} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
