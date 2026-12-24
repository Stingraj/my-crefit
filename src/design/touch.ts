import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** A small knock in the hand. Browsers stay quiet. */
export function bump(style: 'light' | 'success' | 'tick' = 'light') {
  if (Platform.OS === 'web') return;
  if (style === 'success') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  else if (style === 'tick') void Haptics.selectionAsync().catch(() => undefined);
  else void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}
