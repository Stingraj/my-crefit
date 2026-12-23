import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { useTheme } from './theme';
import { gutter, radius, space } from './tokens';
import { IconButton, Text } from './ui';

/** Slides up from the bottom for one short job. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const still = useReducedMotion();
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  const up = useSharedValue(0);

  useEffect(() => {
    if (!shown) return;
    const done = () => setShown(false);
    if (still) { up.set(open ? 1 : 0); if (!open) done(); return; }
    up.set(withTiming(open ? 1 : 0, { duration: open ? 280 : 180, easing: Easing.out(Easing.cubic) }, (ended) => { 'worklet'; if (ended && !open) scheduleOnRN(done); }));
  }, [open, shown, still, up]);

  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - up.get()) * 420 }] }));
  const fade = useAnimatedStyle(() => ({ opacity: up.get() }));
  if (!shown) return null;
  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.shade, fade]}><Pressable style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} /></Animated.View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.hold} pointerEvents="box-none">
        <Animated.View style={[styles.sheet, { backgroundColor: theme.background, maxHeight: height * 0.88, paddingBottom: Math.max(insets.bottom, space.l) }, slide]} accessibilityViewIsModal>
          <View style={styles.head}><Text kind="heading" style={{ flex: 1 }}>{title}</Text><IconButton icon="close" label="Close" onPress={onClose} filled /></View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: space.s }}>{children}</ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { backgroundColor: 'rgba(20,17,15,0.5)' },
  hold: { flex: 1, justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: 560, alignSelf: 'center', borderTopLeftRadius: radius.l, borderTopRightRadius: radius.l },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: gutter, paddingTop: space.l, paddingBottom: space.m },
});
