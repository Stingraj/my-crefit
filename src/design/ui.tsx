import { router } from 'expo-router';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text as NativeText, TextInput, View,
  type AccessibilityRole, type AccessibilityState, type StyleProp, type TextInputProps, type TextProps, type ViewStyle, type ScrollViewInstance,
} from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from './Icon';
import { useTheme } from './theme';
import { font, gutter, line, lip, radius, space, type, type Topic } from './tokens';
import { bump } from './touch';

export { Icon, type IconName };
export const tap = (style: 'light' | 'success' = 'light') => bump(style);

type Tone = 'ink' | 'soft' | 'error' | 'onAccent' | 'onStage' | 'onStageSoft';

export function Text({ kind = 'body', tone = 'ink', center, style, ...props }: TextProps & { kind?: keyof typeof type; tone?: Tone; center?: boolean }) {
  const theme = useTheme();
  const large = kind === 'count' || kind === 'big' || kind === 'figure';
  return (
    <NativeText
      maxFontSizeMultiplier={large ? 1.15 : kind === 'button' ? 1.3 : 1.6}
      accessibilityRole={kind === 'title' || kind === 'heading' ? 'header' : undefined}
      {...props}
      style={[type[kind], { color: theme[tone] }, center && styles.center, style]}
    />
  );
}

type PressProps = {
  children: ReactNode; onPress?: () => void; label: string; hint?: string; role?: AccessibilityRole; state?: AccessibilityState; checked?: boolean; disabled?: boolean;
  /** Colour of the surface and of the edge below it. Without an edge the surface shrinks a little instead of sinking. */
  face?: string; edge?: string; round?: number; border?: string;
  /** Layout of the whole control. */
  style?: StyleProp<ViewStyle>;
  /** Layout of what is on the surface. */
  inner?: StyleProp<ViewStyle>;
  hitSlop?: number;
};

/** The one way to press something in MOTION: it sinks onto its edge like a real button. */
export function Press({ children, onPress, label, hint, role = 'button', state, checked, disabled, face, edge, round = radius.m, border, style, inner, hitSlop }: PressProps) {
  const still = useReducedMotion();
  const down = useSharedValue(0);
  const move = useAnimatedStyle(() => (edge ? { transform: [{ translateY: down.get() * lip }] } : { transform: [{ scale: 1 - down.get() * 0.025 }] }));
  return (
    <Pressable
      accessibilityRole={role} accessibilityLabel={label} accessibilityHint={hint} disabled={disabled} hitSlop={hitSlop}
      accessibilityState={{ disabled: !!disabled, ...state, ...(checked === undefined ? {} : { checked }) }} aria-checked={checked}
      onPressIn={() => { down.set(still ? 1 : withTiming(1, { duration: 60 })); }}
      onPressOut={() => { down.set(still ? 0 : withSpring(0, { duration: 350, dampingRatio: 0.5 })); }}
      onPress={() => { bump(); onPress?.(); }}
      style={[edge ? { paddingBottom: lip } : null, style, disabled && styles.off]}>
      {edge ? <View style={[styles.edge, { backgroundColor: edge, borderRadius: round }]} /> : null}
      <Animated.View style={[styles.face, { backgroundColor: face, borderRadius: round }, border ? { borderWidth: 2, borderColor: border } : null, inner, move]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Page frame: safe areas, scrolling and an action pinned to the bottom. */
export function Screen({ children, footer, scroll = true, inTabs, onBack, title, right, top, over }: {
  children: ReactNode; footer?: ReactNode; scroll?: boolean; inTabs?: boolean; onBack?: () => void; title?: string; right?: ReactNode;
  /** Full-width picture above the content. */
  top?: ReactNode;
  /** Floats above everything, such as the plus button. */
  over?: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = inTabs ? (over ? 96 : space.xl) : Math.max(insets.bottom, space.l);
  const header = (onBack || right) && (
    <View style={[styles.header, top ? { position: 'absolute', left: 0, right: 0, top: insets.top, zIndex: 2 } : null]}>
      {onBack ? <IconButton icon="back" label="Go back" onPress={onBack} filled /> : <View />}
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
    <View style={[styles.flex, { backgroundColor: theme.background, paddingTop: top ? 0 : insets.top }]}>
      <View style={styles.column}>
        {header}
        {scroll ? (
          <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.content, { paddingTop: top ? 0 : header ? space.s : space.l, paddingBottom: footer ? space.xl : bottom }]}>
            {top ? <View style={{ marginHorizontal: -gutter }}>{top}</View> : null}
            {body}
          </ScrollView>
        ) : (
          <View style={[styles.flex, styles.content, { paddingTop: header ? space.s : space.l }]}>{body}</View>
        )}
        {footer ? <View style={[styles.footer, { paddingBottom: bottom }]}>{footer}</View> : null}
        {over}
      </View>
    </View>
  );
}

export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export function Button({ title, onPress, kind = 'primary', disabled, busy, style, accessibilityHint, icon, small }: {
  title: string; onPress: () => void; kind?: 'primary' | 'quiet' | 'text' | 'danger'; disabled?: boolean; busy?: boolean; style?: StyleProp<ViewStyle>; accessibilityHint?: string; icon?: IconName; small?: boolean;
}) {
  const theme = useTheme();
  const flat = kind === 'text' || kind === 'danger';
  const color = kind === 'primary' ? theme.onAccent : kind === 'danger' ? theme.error : theme.ink;
  return (
    <Press label={title} hint={accessibilityHint} disabled={disabled || busy} state={{ busy: !!busy }} onPress={onPress} round={radius.pill}
      face={kind === 'primary' ? theme.accent : kind === 'quiet' ? theme.card : undefined} edge={kind === 'primary' ? theme.accentEdge : kind === 'quiet' ? theme.edge : undefined}
      border={kind === 'quiet' ? theme.edge : undefined} style={style} inner={[styles.button, flat && styles.flatButton, small && styles.smallButton]}>
      {busy ? <ActivityIndicator color={color} aria-hidden /> : (
        <>
          {icon ? <Icon name={icon} size={20} color={color} width={2.4} /> : null}
          <Text kind={flat || small ? 'strong' : 'button'} center style={{ color, flexShrink: 1 }}>{title}</Text>
        </>
      )}
    </Press>
  );
}

/** With `on`, it is a switch: orange while it is on. `count` is a number of things that wait. Say it in the label too. */
export function IconButton({ icon, label, onPress, filled, color, on, count }: { icon: IconName; label: string; onPress: () => void; filled?: boolean; color?: string; on?: boolean; count?: number }) {
  const theme = useTheme();
  return (
    <Press label={label} role={on === undefined ? 'button' : 'switch'} checked={on} hitSlop={4} onPress={onPress} round={radius.pill} face={on ? theme.accentDeep : filled ? theme.card : undefined} border={on ? theme.accentDeep : filled ? theme.track : undefined} inner={styles.icon}>
      <Icon name={icon} size={22} color={on ? theme.onAccent : color} />
      {count ? <View style={[styles.count, { backgroundColor: theme.accentDeep }]}><Text kind="small" maxFontSizeMultiplier={1} style={{ color: theme.onAccent, fontFamily: font.semibold }}>{count > 9 ? '9+' : count}</Text></View> : null}
    </Press>
  );
}

export function Card({ children, style, tint }: { children: ReactNode; style?: StyleProp<ViewStyle>; tint?: string }) {
  const theme = useTheme();
  return <View style={[styles.card, { backgroundColor: tint ?? theme.card, borderColor: tint ?? theme.track }, style]}>{children}</View>;
}

/** An icon on its topic's colour. */
export function Badge({ icon, topic, size = 40 }: { icon: IconName; topic: Topic; size?: number }) {
  const hue = useTheme().hue[topic];
  return <View style={{ width: size, height: size, borderRadius: size * 0.36, backgroundColor: hue.tint, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={size * 0.54} color={hue.text} width={2.2} /></View>;
}

/** A line of a list, tappable or not. */
export function Row({ title, detail, value, onPress, left, right, spoken, last }: { title: string; detail?: string; value?: string; onPress?: () => void; left?: ReactNode; right?: ReactNode; /** What `left` or `right` shows, for screen readers. */ spoken?: string; last?: boolean }) {
  const theme = useTheme();
  const content = (
    <>
      {left}
      <View style={styles.flex}>
        <Text kind="strong">{title}</Text>
        {detail ? <Text kind="small" tone="soft">{detail}</Text> : null}
      </View>
      {value ? <Text kind="label" tone="soft" style={styles.value}>{value}</Text> : null}
      {right}
      {onPress && !right ? <Icon name="next" size={18} color={theme.soft} /> : null}
    </>
  );
  const frame = [styles.row, !last && { borderBottomWidth: line.hair, borderBottomColor: theme.track }];
  if (!onPress) return <View style={frame}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[title, detail, value, spoken].filter(Boolean).join(', ')} onPress={() => { bump(); onPress(); }}
      style={({ pressed }) => [frame, pressed && { opacity: 0.55 }]}>
      {content}
    </Pressable>
  );
}

/** A line of a list with a switch. */
export function Toggle({ title, detail, value, onChange, last }: { title: string; detail?: string; value: boolean; onChange: (value: boolean) => void; last?: boolean }) {
  const theme = useTheme();
  const still = useReducedMotion();
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: still ? (value ? 20 : 0) : withTiming(value ? 20 : 0, { duration: 160 }) }] }), [value, still]);
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={title} accessibilityHint={detail} accessibilityState={{ checked: value }} aria-checked={value} onPress={() => { bump('tick'); onChange(!value); }}
      style={[styles.row, !last && { borderBottomWidth: line.hair, borderBottomColor: theme.track }]}>
      <View style={styles.flex}>
        <Text kind="strong">{title}</Text>
        {detail ? <Text kind="small" tone="soft">{detail}</Text> : null}
      </View>
      <View style={[styles.switch, { backgroundColor: value ? theme.accent : theme.field }]}><Animated.View style={[styles.knob, { backgroundColor: theme.onAccent }, slide]} /></View>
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
          <Press key={option.value} role={multi ? 'checkbox' : 'radio'} checked={on} label={option.label} onPress={() => onToggle(option.value)}
            face={on ? theme.hue.train.tint : theme.card} edge={on ? theme.accent : theme.edge} border={on ? theme.accent : theme.edge}
            style={columns === 1 ? { width: '100%' } : { flexBasis: columns === 2 ? '45%' : '30%', flexGrow: 1 }} inner={styles.choice}>
            <View style={styles.flex}>
              <Text kind="strong" center={columns === 3}>{option.label}</Text>
              {option.detail ? <Text kind="small" tone="soft">{option.detail}</Text> : null}
            </View>
            {on && columns < 3 ? <Icon name="check" size={20} color={theme.hue.train.text} width={3} /> : null}
          </Press>
        );
      })}
    </View>
  );
}

/** Two to four views of the same place. */
export function Segments<T extends string>({ options, value, onChange }: { options: readonly { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  const theme = useTheme();
  const still = useReducedMotion();
  const [width, setWidth] = useState(0);
  const at = Math.max(0, options.findIndex((o) => o.value === value));
  // Four words don't fit side by side in equal parts on a narrow phone, so longer words get more room.
  const tight = options.length > 3;
  const shares = options.map((o) => (tight ? o.label.length + 4 : 1));
  const unit = (width - 8) / shares.reduce((a, b) => a + b, 0);
  const part = shares[at]! * unit, from = shares.slice(0, at).reduce((a, b) => a + b, 0) * unit;
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: still ? from : withSpring(from, { duration: 380, dampingRatio: 0.8 }) }] }), [from, still]);
  return (
    <View accessibilityRole="radiogroup" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[styles.segments, { backgroundColor: theme.track }]}>
      {width ? <Animated.View style={[styles.segmentOn, { width: part, backgroundColor: theme.card }, slide]} /> : null}
      {options.map((o, i) => (
        <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: o.value === value }} aria-checked={o.value === value} accessibilityLabel={o.label} onPress={() => { bump('tick'); onChange(o.value); }} style={[styles.segment, { flexGrow: shares[i] }, tight && { paddingHorizontal: 0 }]}>
          <Text kind={tight && width < 340 ? 'label' : 'strong'} center tone={o.value === value ? 'ink' : 'soft'} numberOfLines={1} {...(tight && { adjustsFontSizeToFit: true, maxFontSizeMultiplier: 1.15 })}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Scrolls a row of chips to a place in it. */
const ChipRow = createContext<((x: number) => void) | null>(null);

/** A small choice in a row that scrolls sideways. The chosen one is always in sight. */
export function Chip({ label, on, onPress, icon }: { label: string; on?: boolean; onPress: () => void; icon?: ReactNode }) {
  const theme = useTheme();
  const show = useContext(ChipRow);
  const x = useRef<number | null>(null);
  useEffect(() => { if (on && x.current !== null) show?.(x.current); }, [on, show]);
  return (
    <View onLayout={(e) => { const first = x.current === null; x.current = e.nativeEvent.layout.x; if (first && on) show?.(x.current); }}>
    <Press label={label} role={on === undefined ? 'button' : 'radio'} checked={on} onPress={onPress} round={radius.pill} face={on ? theme.ink : theme.card} border={on ? theme.ink : theme.track} inner={styles.chip}>
      {icon}
      <Text kind="label" style={{ color: on ? theme.background : theme.ink }}>{label}</Text>
    </Press>
    </View>
  );
}
export function Chips({ children }: { children: ReactNode }) {
  const row = useRef<ScrollViewInstance>(null);
  const [show] = useState(() => (x: number) => row.current?.scrollTo({ x: Math.max(0, x - gutter * 3), animated: false }));
  return <ChipRow value={show}><ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -gutter, flexGrow: 0 }} contentContainerStyle={{ gap: space.s, paddingHorizontal: gutter, paddingVertical: space.xs }}>{children}</ScrollView></ChipRow>;
}

/** A number the user can nudge or type. */
export function Stepper({ value, onChange, step = 1, min = 0, max = 9999, label, unit, big }: {
  value: number; onChange: (value: number) => void; step?: number; min?: number; max?: number; label: string; unit?: string; big?: boolean;
}) {
  const theme = useTheme();
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n * 100) / 100));
  // Holds half-typed text such as "1." until it is a number again.
  const [draft, setDraft] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const nudge = (by: number) => { setDraft(null); onChange(clamp(value + by)); };
  const key = (icon: 'minus' | 'plus') => (
    <Press label={`${icon === 'plus' ? 'More' : 'Less'} ${label}`} onPress={() => nudge(icon === 'plus' ? step : -step)} face={theme.card} edge={theme.edge} border={theme.edge} inner={styles.nudge}><Icon name={icon} width={2.8} /></Press>
  );
  return (
    <View style={styles.stepper}>
      {key('minus')}
      <View style={styles.stepperValue}>
        <TextInput
          accessibilityLabel={label} value={draft ?? String(value)} keyboardType="decimal-pad" selectTextOnFocus
          onChangeText={(text) => { const clean = text.replace(',', '.').replace(/[^0-9.]/g, ''); setDraft(clean); const n = Number(clean); if (clean && Number.isFinite(n)) onChange(clamp(n)); }}
          onFocus={() => setFocused(true)} onBlur={() => { setDraft(null); setFocused(false); }}
          style={[big ? type.count : type.big, styles.number, noOutline, { color: theme.ink, borderColor: focused ? theme.accent : 'transparent' }]}
        />
        {unit ? <Text kind="label" tone="soft" center>{unit}</Text> : null}
      </View>
      {key('plus')}
    </View>
  );
}

export function Field({ label, hint, error, hideLabel, ...props }: TextInputProps & { label: string; hint?: string; error?: string; hideLabel?: boolean }) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space.xs }}>
      {hideLabel ? null : <Text kind="label">{label}</Text>}
      <TextInput accessibilityLabel={label} placeholderTextColor={theme.soft} {...props} onFocus={(e) => { setFocused(true); props.onFocus?.(e); }} onBlur={(e) => { setFocused(false); props.onBlur?.(e); }}
        style={[styles.field, noOutline, { backgroundColor: theme.card, color: theme.ink, borderColor: error ? theme.error : focused ? theme.accent : theme.field }]} />
      {error ? <Text kind="small" tone="error" accessibilityLiveRegion="polite">{error}</Text> : hint ? <Text kind="small" tone="soft">{hint}</Text> : null}
    </View>
  );
}

/** How much of something is done. */
export function Stroke({ value, label, height = line.thick, color, track }: { value: number; label?: string; height?: number; color?: string; track?: string }) {
  const theme = useTheme();
  const still = useReducedMotion();
  const part = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  const grow = useAnimatedStyle(() => ({ width: still ? `${part * 100}%` : withTiming(`${part * 100}%`, { duration: 500 }) }), [part, still]);
  return (
    <View {...(label ? { accessible: true, accessibilityRole: 'progressbar', accessibilityLabel: label, accessibilityValue: { min: 0, max: 100, now: Math.round(part * 100) } } : { 'aria-hidden': true })}
      style={{ height, borderRadius: height, overflow: 'hidden', backgroundColor: track ?? theme.track }}>
      <Animated.View style={[{ height, borderRadius: height, backgroundColor: color ?? theme.accent }, grow]} />
    </View>
  );
}

export function Section({ title, children, action, card }: { title: string; children: ReactNode; action?: ReactNode; card?: boolean }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}><Text kind="heading" style={{ flexShrink: 1 }}>{title}</Text>{action}</View>
      {card ? <Card style={styles.list}>{children}</Card> : children}
    </View>
  );
}

/** What Mo says. The tail points at him. */
export function Speech({ children, tail = 'bottom', style }: { children: ReactNode; tail?: 'bottom' | 'left' | 'none'; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View style={[styles.speech, { backgroundColor: theme.card, borderColor: theme.track }, style]}>
      {tail === 'none' ? null : <View style={[styles.tail, { backgroundColor: theme.card, borderColor: theme.track }, tail === 'bottom' ? styles.tailBottom : styles.tailLeft]} />}
      {children}
    </View>
  );
}

/** The border already shows which field is active, so browsers don't need their own frame. */
const noOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  off: { opacity: 0.45 },
  edge: { position: 'absolute', left: 0, right: 0, bottom: 0, top: lip },
  face: { flexGrow: 1 },
  column: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: gutter, paddingVertical: space.xs, minHeight: 52 },
  content: { paddingHorizontal: gutter, flexGrow: 1 },
  title: { marginBottom: space.s },
  footer: { paddingHorizontal: gutter, paddingTop: space.m, gap: space.xs },
  button: { minHeight: 54, flexDirection: 'row', gap: space.s, paddingHorizontal: space.xl, paddingVertical: space.m, alignItems: 'center', justifyContent: 'center' },
  flatButton: { minHeight: 48, paddingHorizontal: space.m },
  smallButton: { minHeight: 44, paddingHorizontal: space.l, paddingVertical: space.s },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: -6, right: -6, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radius.l, padding: space.l, borderWidth: line.hair },
  list: { paddingVertical: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 60, paddingVertical: space.m },
  value: { textAlign: 'right', flexShrink: 0, maxWidth: '45%' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  choice: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 54, paddingHorizontal: space.l, paddingVertical: 10 },
  segments: { flexDirection: 'row', borderRadius: radius.pill, padding: 4 },
  segment: { flexBasis: 0, minWidth: 0, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xs },
  segmentOn: { position: 'absolute', left: 4, top: 4, bottom: 4, borderRadius: radius.pill },
  chip: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.l },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m },
  stepperValue: { flex: 1, alignItems: 'center' },
  nudge: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  number: { textAlign: 'center', width: '100%', padding: 0, minWidth: 60, borderWidth: 2, borderRadius: radius.m },
  field: { fontFamily: font.regular, fontSize: 17, minHeight: 56, borderRadius: radius.m, paddingHorizontal: space.l, paddingVertical: space.m, borderWidth: 2 },
  section: { marginTop: space.xxl },
  switch: { width: 52, height: 32, borderRadius: radius.pill, padding: 3 },
  knob: { width: 26, height: 26, borderRadius: radius.pill },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, marginBottom: space.s, minHeight: 32 },
  speech: { borderRadius: radius.m, borderWidth: line.hair, padding: space.l },
  tail: { position: 'absolute', width: 16, height: 16, transform: [{ rotate: '45deg' }] },
  tailBottom: { bottom: -9, left: '50%', marginLeft: -8, borderRightWidth: line.hair, borderBottomWidth: line.hair, borderBottomRightRadius: 4 },
  tailLeft: { left: -9, top: 22, borderLeftWidth: line.hair, borderBottomWidth: line.hair, borderBottomLeftRadius: 4 },
});
