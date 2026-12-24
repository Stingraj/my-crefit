import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text as NativeText, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from './theme';
import { font, gutter, line, space, type } from './tokens';

export function tap(style: 'light' | 'success' = 'light') {
  if (Platform.OS === 'web') return;
  if (style === 'success') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

type Tone = 'ink' | 'soft' | 'error' | 'onAccent';

export function Text({ kind = 'body', tone = 'ink', center, style, ...props }: TextProps & { kind?: keyof typeof type; tone?: Tone; center?: boolean }) {
  const theme = useTheme();
  const numeric = kind === 'count' || kind === 'figure';
  return (
    <NativeText
      maxFontSizeMultiplier={numeric ? 1.2 : 1.6}
      accessibilityRole={kind === 'title' || kind === 'heading' ? 'header' : undefined}
      {...props}
      style={[type[kind], { color: theme[tone] }, numeric && styles.tabular, center && styles.center, style]}
    />
  );
}

/** Page frame: safe areas, scrolling and an action pinned to the bottom. */
export function Screen({ children, footer, scroll = true, inTabs, onBack, title, right }: {
  children: ReactNode; footer?: ReactNode; scroll?: boolean; inTabs?: boolean; onBack?: () => void; title?: string; right?: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = inTabs ? space.xl : Math.max(insets.bottom, space.l);
  const header = (onBack || right) && (
    <View style={styles.header}>
      {onBack ? <IconButton icon="back" label="Go back" onPress={onBack} /> : <View />}
      {right}
    </View>
  );
  const body = (
    <>
      {title ? <Text kind="title" style={styles.title}>{title}</Text> : null}
      {children}
    </>
  );
  return (
    <View style={[styles.flex, { backgroundColor: theme.background, paddingTop: insets.top }]}>
      <View style={styles.column}>
        {header}
        {scroll ? (
          <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.content, { paddingTop: header ? space.s : space.l, paddingBottom: footer ? space.xl : bottom }]}>
            {body}
          </ScrollView>
        ) : (
          <View style={[styles.flex, styles.content, { paddingTop: header ? space.s : space.l }]}>{body}</View>
        )}
        {footer ? <View style={[styles.footer, { paddingBottom: bottom }]}>{footer}</View> : null}
      </View>
    </View>
  );
}

export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export function Button({ title, onPress, kind = 'primary', disabled, busy, style, accessibilityHint }: {
  title: string; onPress: () => void; kind?: 'primary' | 'quiet' | 'text' | 'danger'; disabled?: boolean; busy?: boolean; style?: StyleProp<ViewStyle>; accessibilityHint?: string;
}) {
  const theme = useTheme();
  const filled = kind === 'primary' ? theme.accent : kind === 'quiet' ? theme.fill : 'transparent';
  const color = kind === 'primary' ? theme.onAccent : kind === 'danger' ? theme.error : theme.ink;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={title} accessibilityHint={accessibilityHint} accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }}
      disabled={disabled || busy}
      onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [styles.button, kind === 'text' && styles.textButton, { backgroundColor: filled, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 }, style]}>
      {busy ? <ActivityIndicator color={color} /> : <Text kind="strong" center style={{ color }}>{title}</Text>}
    </Pressable>
  );
}

const ICONS = {
  back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18', minus: 'M6 12h12', plus: 'M6 12h12M12 6v12', check: 'M5 12.5l4.5 4.5L19 7.5',
  person: 'M4.5 20c1-4 4-5.5 7.5-5.5s6.5 1.5 7.5 5.5M12 11a3.8 3.8 0 100-7.6A3.8 3.8 0 0012 11z',
  today: 'M3 19h18M12 15V9M12 9l-4 3M12 9l4 3M12 5.2v.1',
  train: 'M4 9v6M7.5 7v10M16.5 7v10M20 9v6M7.5 12h9',
  skills: 'M12 20v-8M12 12c0-4 3-6 7-6 0 4-3 6-7 6zM12 15c0-3-2.500-5-7-5 0 3.500 2.500 5 7 5z',
  food: 'M4 12h16c0 4.500-3.500 7.500-8 7.500S4 16.500 4 12zM9 8.500c-1-1.500 1-2 0-4M14 8.500c-1-1.500 1-2 0-4',
  progress: 'M4 18l5-6 4 3 7-9',
  speaker: 'M4 10v4h3.500L12 18V6L7.500 10H4zM15.500 9.500a4 4 0 010 5M18 7a7.500 7.500 0 010 10',
  next: 'M9 5l7 7-7 7', up: 'M5 15l7-7 7 7',
  friends: 'M2.500 19c.7-3.500 3-5 6-5s5.300 1.500 6 5M8.500 11a3.300 3.300 0 100-6.600 3.300 3.300 0 000 6.600zM15.500 4.700a3.300 3.300 0 010 6M17.500 14.300c2.200.6 3.500 2.100 4 4.700',
  heart: 'M12 19.500S4.500 15 4.500 9.700A4 4 0 0112 7.800a4 4 0 017.500 1.900C19.500 15 12 19.500 12 19.500z',
  comment: 'M5.500 5h13A1.500 1.500 0 0120 6.500v8a1.500 1.500 0 01-1.500 1.500H11l-4.500 3.800V16h-1A1.500 1.500 0 014 14.500v-8A1.500 1.500 0 015.500 5z',
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 24, color, width = 2, fill = 'none' }: { name: IconName; size?: number; color?: string; width?: number; fill?: string }) {
  const theme = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <Path d={ICONS[name]} fill={fill} stroke={color ?? theme.ink} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** `badge` is a number of things that wait. Say it in the label too. */
export function IconButton({ icon, label, onPress, filled, badge }: { icon: IconName; label: string; onPress: () => void; filled?: boolean; badge?: number }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [styles.icon, filled && { backgroundColor: theme.fill }, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} />
      {badge ? <View style={[styles.badge, { backgroundColor: theme.accent }]}><Text kind="small" maxFontSizeMultiplier={1} style={{ color: theme.onAccent, fontFamily: font.semibold }}>{badge > 9 ? '9+' : badge}</Text></View> : null}
    </Pressable>
  );
}

/** A tappable line of a list. */
export function Row({ title, detail, value, onPress, left, last }: { title: string; detail?: string; value?: string; onPress?: () => void; left?: ReactNode; last?: boolean }) {
  const theme = useTheme();
  const content = (
    <>
      {left}
      <View style={styles.flex}>
        <Text kind="strong">{title}</Text>
        {detail ? <Text kind="small" tone="soft">{detail}</Text> : null}
      </View>
      {value ? <Text kind="label" tone="soft" style={styles.value}>{value}</Text> : null}
      {onPress ? <Icon name="next" size={18} color={theme.soft} /> : null}
    </>
  );
  const frame = [styles.row, !last && { borderBottomWidth: line.hair, borderBottomColor: theme.track }];
  if (!onPress) return <View style={frame}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[title, detail, value].filter(Boolean).join(', ')} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [frame, pressed && { opacity: 0.6 }]}>
      {content}
    </Pressable>
  );
}

/** Pick one or several answers. */
export function Choice<T extends string | number>({ options, selected, onToggle, multi, columns = 1 }: {
  options: readonly { value: T; label: string; detail?: string }[]; selected: readonly T[]; onToggle: (value: T) => void; multi?: boolean; columns?: 1 | 2 | 3;
}) {
  const theme = useTheme();
  return (
    <View accessibilityRole={multi ? undefined : 'radiogroup'} style={styles.choices}>
      {options.map((option) => {
        const on = selected.includes(option.value);
        return (
          <Pressable key={option.value} accessibilityRole={multi ? 'checkbox' : 'radio'} accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={option.label}
            onPress={() => { tap(); onToggle(option.value); }}
            style={({ pressed }) => [styles.choice, columns > 1 && { flexBasis: columns === 2 ? '45%' : '30%', flexGrow: 1, width: 'auto' }, { backgroundColor: on ? theme.ink : theme.fill, opacity: pressed ? 0.8 : 1 }]}>
            <View style={styles.flex}>
              <Text kind="strong" center={columns === 3} style={{ color: on ? theme.background : theme.ink }}>{option.label}</Text>
              {option.detail ? <Text kind="small" style={{ color: on ? theme.background : theme.soft }}>{option.detail}</Text> : null}
            </View>
            {on && columns < 3 ? <Icon name="check" size={20} color={theme.accent} width={3} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** A number the user can nudge or type. */
export function Stepper({ value, onChange, step = 1, min = 0, max = 9999, label, unit, big }: {
  value: number; onChange: (value: number) => void; step?: number; min?: number; max?: number; label: string; unit?: string; big?: boolean;
}) {
  const theme = useTheme();
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n * 100) / 100));
  // Holds half-typed text such as "1." until it is a number again.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <View style={styles.stepper}>
      <IconButton icon="minus" label={`Less ${label}`} filled onPress={() => { setDraft(null); onChange(clamp(value - step)); }} />
      <View style={styles.stepperValue}>
        <TextInput
          accessibilityLabel={label} value={draft ?? String(value)} keyboardType="decimal-pad" selectTextOnFocus
          onChangeText={(text) => { const clean = text.replace(',', '.').replace(/[^0-9.]/g, ''); setDraft(clean); const n = Number(clean); if (Number.isFinite(n)) onChange(clamp(n)); }}
          onBlur={() => setDraft(null)}
          style={[big ? type.count : type.figure, styles.tabular, styles.number, { color: theme.ink }]}
        />
        {unit ? <Text kind="label" tone="soft" center>{unit}</Text> : null}
      </View>
      <IconButton icon="plus" label={`More ${label}`} filled onPress={() => { setDraft(null); onChange(clamp(value + step)); }} />
    </View>
  );
}

export function Field({ label, hint, error, ...props }: TextInputProps & { label: string; hint?: string; error?: string }) {
  const theme = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <Text kind="label">{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={theme.soft} {...props}
        style={[styles.field, { backgroundColor: theme.fill, color: theme.ink, borderColor: error ? theme.error : 'transparent' }]} />
      {error ? <Text kind="small" tone="error" accessibilityLiveRegion="polite">{error}</Text> : hint ? <Text kind="small" tone="soft">{hint}</Text> : null}
    </View>
  );
}

/** The app's stroke as a measure: how much of something is done. */
export function Stroke({ value, label, height = line.thick }: { value: number; label?: string; height?: number }) {
  const theme = useTheme();
  const part = Math.min(1, Math.max(0, value));
  return (
    <View accessible={!!label} accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(part * 100) }}
      style={[styles.stroke, { height, backgroundColor: theme.track }]}>
      <View style={{ width: `${part * 100}%`, height, borderRadius: height, backgroundColor: theme.accent }} />
    </View>
  );
}

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}><Text kind="heading">{title}</Text>{action}</View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
  column: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: gutter - 12, minHeight: 48 },
  content: { paddingHorizontal: gutter, flexGrow: 1 },
  title: { marginBottom: space.s },
  footer: { paddingHorizontal: gutter, paddingTop: space.m, gap: space.xs },
  button: { minHeight: 56, borderRadius: 16, paddingHorizontal: space.xl, paddingVertical: space.m, justifyContent: 'center' },
  textButton: { minHeight: 48, paddingHorizontal: space.s },
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 64, paddingVertical: space.m },
  value: { textAlign: 'right', flexShrink: 0, maxWidth: '45%' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  choice: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 56, paddingHorizontal: space.l, paddingVertical: space.m, borderRadius: 16 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m },
  stepperValue: { flex: 1, alignItems: 'center' },
  number: { textAlign: 'center', width: '100%', padding: 0, minWidth: 60 },
  field: { ...type.body, fontFamily: font.regular, minHeight: 56, borderRadius: 16, paddingHorizontal: space.l, paddingVertical: space.m, borderWidth: 1.5 },
  stroke: { borderRadius: line.thick, overflow: 'hidden' },
  section: { marginTop: space.xxl },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.s, minHeight: 32 },
});
