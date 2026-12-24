import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import type { Topic } from '@/design/tokens';
import { Text } from '@/design/ui';
import type { Achievement, AchievementGroup } from '@/domain/achievements';

export const TOPIC_OF: Record<AchievementGroup, Topic> = { 'Training days': 'train', 'Weeks in a row': 'train', 'Skills and records': 'train', Sleep: 'sleep', 'Food and water': 'food', Challenges: 'train' };

/** An achievement. The ring around it closes as it gets nearer, and it fills with colour once it is earned. */
export function Medal({ achievement: a, size = 76 }: { achievement: Achievement; size?: number }) {
  const theme = useTheme();
  const hue = theme.hue[a.id.startsWith('water') ? 'water' : TOPIC_OF[a.group]];
  const r = size / 2 - 4, round = 2 * Math.PI * r, part = Math.min(1, a.have / a.need);
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" aria-hidden style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill={a.earnedOn ? hue.main : 'none'} stroke={a.earnedOn ? hue.main : theme.track} strokeWidth={5} />
        {a.earnedOn ? <Circle cx={size / 2} cy={size / 2} r={r - 6} fill="none" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={2} />
          : part > 0 ? <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={hue.main} strokeWidth={5} strokeLinecap="round" strokeDasharray={`${round * part} ${round}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} /> : null}
      </Svg>
      <Text kind="figure" maxFontSizeMultiplier={1} style={{ color: a.earnedOn ? theme.onAccent : theme.soft, fontSize: size * (a.mark.length > 2 ? 0.26 : 0.32), lineHeight: size * 0.4 }}>{a.mark}</Text>
    </View>
  );
}
