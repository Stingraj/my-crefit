import { View } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

import type { FoodLook } from '@/content/foods';
import { useTheme } from '@/design/theme';

const LINE = '#3A2418';
const s = { stroke: LINE, strokeWidth: 2, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

/** Small drawings, one for each kind of food. */
const LOOKS: Record<FoodLook, React.ReactNode> = {
  bowl: <><Ellipse cx={24} cy={21} rx={16} ry={6} fill="#F7B733" {...s} /><Circle cx={18} cy={20} r={2.5} fill="#1F9D55" /><Circle cx={27} cy={22} r={2} fill="#C23A00" /><Path d="M8 21c0 10 6 17 16 17s16-7 16-17c-2 4-8 6-16 6S10 25 8 21z" fill="#FF7A45" {...s} /></>,
  plate: <><Ellipse cx={24} cy={28} rx={19} ry={9} fill="#FFFFFF" {...s} /><Path d="M12 27c0-8 5-12 12-12s12 4 12 12c-3 3-7 4-12 4s-9-1-12-4z" fill="#FFE3A3" {...s} /><Path d="M19 21l2 2M26 19l1 3M30 24l2-1" stroke="#1F9D55" strokeWidth={2.6} strokeLinecap="round" /></>,
  bread: <><Ellipse cx={24} cy={30} rx={18} ry={8} fill="#E9A85B" {...s} /><Ellipse cx={24} cy={24} rx={18} ry={8} fill="#F6CB88" {...s} /><Path d="M16 23h3M24 21h4M29 26h3M20 27h2" stroke="#B9722B" strokeWidth={2.4} strokeLinecap="round" /></>,
  thali: <><Ellipse cx={19} cy={19} rx={15} ry={11} fill="#F6CB88" {...s} /><Path d="M12 15h3M19 12h4M15 21h3" stroke="#B9722B" strokeWidth={2.4} strokeLinecap="round" /><Path d="M16 28c0 8 5 13 13 13s13-5 13-13z" fill="#FFFFFF" {...s} /><Ellipse cx={29} cy={28} rx={13} ry={5} fill="#E8702A" {...s} /><Path d="M25 28l2-1M32 29l2-1" stroke="#1F9D55" strokeWidth={2.6} strokeLinecap="round" /></>,
  toast: <><Path d="M12 20c-5-2-4-11 4-11h16c8 0 9 9 4 11v16c0 2-1 3-3 3H15c-2 0-3-1-3-3V20z" fill="#E9A85B" {...s} /><Path d="M17 19c-4-1-3-6 1-6h12c4 0 5 5 1 6v13c0 1-1 2-2 2H19c-1 0-2-1-2-2V19z" fill="#FFE3A3" /><Path d="M20 21c3-3 6 1 8-1M20 27c3-2 5 1 8-1" stroke="#C98A3D" strokeWidth={2.6} strokeLinecap="round" fill="none" /></>,
  drink: <><Path d="M14 14h20l-3 25H17L14 14z" fill="#FFFFFF" {...s} /><Path d="M15.5 22h17L31 39H17l-1.5-17z" fill="#F9C9A3" {...s} /><Path d="M25 14l4-8" {...s} fill="none" /></>,
  fruit: <><Path d="M9 14c1 14 10 22 24 20 4-.6 6-3 5-5-12 1-19-6-21-17-1-3-8-3-8 2z" fill="#FFD23F" {...s} /><Path d="M12 12l-1-4" {...s} /></>,
  egg: <><Path d="M8 28c-1-9 7-17 16-16 6 0 7 4 11 6 6 3 6 13-1 16-5 2-9-1-14 1-6 2-11-1-12-7z" fill="#FFFFFF" {...s} /><Circle cx={23} cy={25} r={6} fill="#FFB020" {...s} /></>,
  meat: <><Path d="M13 17c5-7 17-7 21 1 4 9-3 17-11 17-6 0-7-4-9-8-1-3-4-6-1-10z" fill="#D9713F" {...s} /><Path d="M32 32l6 6M36 40l4-4" stroke="#FFFFFF" strokeWidth={5} strokeLinecap="round" /><Path d="M20 19c2-2 5-2 7-1" stroke="#F4B28C" strokeWidth={2.6} strokeLinecap="round" /></>,
  snack: <><Path d="M10 22h28l-3 17H13l-3-17z" fill="#FFE3A3" {...s} /><Circle cx={17} cy={19} r={4} fill="#C98A3D" {...s} /><Circle cx={25} cy={17} r={4.5} fill="#E0A558" {...s} /><Circle cx={32} cy={20} r={3.5} fill="#C98A3D" {...s} /></>,
};

export function FoodIcon({ look, size = 48 }: { look: FoodLook; size?: number }) {
  const theme = useTheme();
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size * 0.34, backgroundColor: theme.hue.food.tint, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size * 0.8} height={size * 0.8} viewBox="0 0 48 48">{LOOKS[look]}</Svg>
    </View>
  );
}
