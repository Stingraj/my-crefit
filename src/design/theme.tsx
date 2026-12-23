import { createContext, use, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { useSetting } from '@/db/settings';

import { dark, light, type Theme } from './tokens';

const ThemeContext = createContext<Theme>(light);

export type Appearance = 'system' | 'light' | 'dark';

export function MotionTheme({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [appearance] = useSetting<Appearance>('appearance', 'system');
  const isDark = appearance === 'system' ? system === 'dark' : appearance === 'dark';
  return <ThemeContext value={isDark ? dark : light}>{children}</ThemeContext>;
}

export const useTheme = () => use(ThemeContext);
