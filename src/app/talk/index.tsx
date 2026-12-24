import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatCard } from '@/components/ChatCard';
import { Notice, Waiting } from '@/components/State';
import { Waveform } from '@/components/Waveform';
import { VOICES, voiceOf } from '@/content/voices';
import { useRepo, type ChatMessage } from '@/db';
import { useSetting } from '@/db/settings';
import { useTheme } from '@/design/theme';
import { gutter, radius, space } from '@/design/tokens';
import { Button, Card, Chip, Chips, goBack, Icon, IconButton, Press, Row, Screen, Text, type IconName } from '@/design/ui';
import type { TalkState } from '@/domain/talk';
import type { History } from '@/domain/today';
import { useHistory } from '@/lib/history';
import type { EarProblem, Snapshot } from '@/lib/talk/conversation';
import { askForMic, canHear, micAccess, onPhoneLanguage, type Access } from '@/lib/talk/ears';
import { useTalk } from '@/lib/talk/useTalk';
import { Mo, type Mood, type MoveName } from '@/mo/Mo';

/** What this phone can do and what it may do. */
type Phone = { hears: boolean; access: Access; onPhone: string | null };

export default function TalkScreen() {
  const { data: history, error, retry } = useHistory();
  const { data: messages } = useRepo((repo) => repo.chat());
  const [agreed, setAgreed] = useSetting('talk_ready', false);
  const [phone, setPhone] = useState<Phone | null>(null);
  const [began, setBegan] = useState(false);
  // Someone may change the permission in the phone's settings and come back.
  useEffect(() => {
    const look = async () => { const hears = canHear(); setPhone({ hears, access: hears ? await micAccess() : 'denied', onPhone: hears ? await onPhoneLanguage() : null }); };
    const check = () => { look().catch(() => setPhone({ hears: false, access: 'denied', onPhone: null })); };
    check();
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') check(); });
    return () => listener.remove();
  }, []);

  if (!history || !messages || !phone) return <Waiting error={error} retry={retry} />;
  const ready = phone.hears && phone.access === 'ok' && agreed;
  if (ready || began) return <Talk history={history} messages={messages} onPhone={phone.onPhone} />;
  const agree = async () => {
    const access = await askForMic().catch((): Access => 'denied');
    setPhone({ ...phone, access });
    if (access !== 'ok') return;
    setAgreed(true); setBegan(true);
  };
  return <Welcome history={history} phone={phone} onAgree={() => void agree()} />;
}

/** Says what happens with someone's voice, before the phone asks for the microphone. */
function Welcome({ history, phone, onAgree }: { history: History; phone: Phone; onAgree: () => void }) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const [ai] = useSetting('ai_coach', false);
  const name = history.profile.coach_name;
  const type = <Button kind="text" title="Type instead" onPress={() => router.navigate('/coach')} />;
  const fact = (icon: IconName, title: string, detail: string, last?: boolean) => <Row title={title} detail={detail} last={last} left={<Icon name={icon} size={24} color={theme.hue.train.text} />} />;
  return (
    <Screen onBack={goBack} top={<View style={[styles.welcome, { backgroundColor: theme.sun }]}><Mo near move="wave" mood="joy" width={Math.min(width, 560)} height={270} label={`${name} is waving`} playful={false} /></View>}
      footer={!phone.hears ? type : phone.access === 'denied' ? type : <><Button icon="mic" title={`Talk to ${name}`} onPress={onAgree} />{type}</>}>
      <Text kind="title" style={{ marginTop: space.xl }}>Talk to {name}</Text>
      {!phone.hears ? <Text style={{ marginTop: space.s }}>This device can’t turn speech into text, so {name} can’t hear you here. You can type to him in the chat.</Text> : (
        <>
          <Text tone="soft" style={{ marginTop: space.s }}>About your training, your day, or anything else. Interrupt him whenever you like.</Text>
          {phone.access === 'denied' ? <View style={{ marginTop: space.l }}><Notice text="The microphone or speech recognition is turned off for MOTION. Turn it on in your phone’s settings, then come back." /></View> : null}
          <Card style={{ marginTop: space.l, paddingVertical: space.xs }}>
            {fact('mic', 'Only while this screen is open', 'The microphone closes when you leave, mute, or say nothing for a while.')}
            {fact('lock', 'Your voice is never recorded', phone.onPhone ? 'Your phone turns speech into text by itself.' : 'Your phone’s speech service turns it into text. For that, Apple, Google or your browser may receive the sound.')}
            {fact('comment', ai ? 'Answers come from AI' : 'Answers come from your own records', ai ? 'Your words and a summary of your records are sent to Claude. Nothing serious, such as pain, is sent.' : 'To talk about anything else, turn on AI answers in your profile.', true)}
          </Card>
        </>
      )}
    </Screen>
  );
}

/** How much height everything except Mo needs, with two lines of what he says. */
const BESIDES = 408;
const STATUS: Record<TalkState, string> = { idle: 'Tap to talk', listening: 'I’m listening', processing: 'Thinking', thinking: 'Thinking', speaking: 'Speaking', interrupted: 'Go on, I’m listening', error: 'I can’t hear you' };
const PROBLEM: Record<EarProblem, string> = {
  'not-allowed': 'The microphone is turned off for MOTION. Turn it on in your phone’s settings.', 'no-recogniser': 'Your phone can’t turn speech into text right now. You can type to me instead.',
  offline: 'I need internet to understand you. Check your connection, then try again.', failed: 'That didn’t work. Try again, or type to me instead.',
};
/** Something to begin with, before and after the first training. */
const TRY = ['What should I train today?', 'What did I get better at?'];
/** Moves that look right from close up. An exercise is shown on its own page. */
const NEAR: readonly MoveName[] = ['wave', 'cheer', 'flex', 'think', 'point', 'chat'];

/** What he does in each moment of the conversation. */
function actOf({ state, heard, look, voice, beat }: Snapshot): { move: MoveName; mood: Mood } {
  switch (state) {
    case 'listening': return { move: heard ? 'listen' : 'idle', mood: 'happy' };
    case 'interrupted': return { move: 'listen', mood: 'happy' };
    case 'processing': case 'thinking': return { move: 'think', mood: 'focus' };
    case 'speaking': { const { moves } = voiceOf(voice); return { move: beat % 4 === 1 && look && NEAR.includes(look.move) ? look.move : moves[beat % moves.length]!, mood: look?.mood ?? 'happy' }; }
    case 'error': return { move: 'idle', mood: 'worried' };
    default: return { move: 'idle', mood: 'happy' };
  }
}

function Talk({ history, messages, onPhone }: { history: History; messages: readonly ChatMessage[]; onPhone: string | null }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width: wide, height: tall } = useWindowDimensions();
  const { now, conversation } = useTalk(history, messages, onPhone, () => router.push('/talk/voices'));
  const [picking, setPicking] = useState(false);
  const [open, setOpen] = useSetting('talk_words', false);
  const list = useRef<ScrollViewInstance>(null);
  const name = history.profile.coach_name;
  const { state, heard, saying, muted, problem } = now;
  // On a small phone he gives way, so that his words and the buttons always fit.
  const width = Math.min(wide, 560), height = Math.max(140, Math.min(width * 1.02, tall * (open ? 0.28 : 0.48), tall - insets.top - insets.bottom - BESIDES));
  const busy = state === 'speaking' || state === 'thinking' || state === 'processing', hearing = state === 'listening' || state === 'interrupted';
  const main: [IconName, string] = busy ? ['stop', 'Stop'] : hearing ? (heard ? ['check', 'Done'] : ['pause', 'Pause']) : ['mic', 'Talk'];
  const status = state === 'idle' && muted ? 'Microphone off' : STATUS[state];

  return (
    <View style={{ flex: 1, backgroundColor: theme.background, paddingTop: insets.top }}>
      <View style={styles.column}>
        <View style={styles.head}>
          <IconButton icon="back" label="Go back" filled onPress={goBack} />
          <Press label={`Voice: ${voiceOf(now.voice).name}`} state={{ expanded: picking }} onPress={() => setPicking(!picking)} round={radius.pill} face={theme.card} border={theme.track} inner={styles.voice}>
            <Icon name="speaker" size={18} color={theme.hue.train.text} /><Text kind="strong">{voiceOf(now.voice).name}</Text><Icon name={picking ? 'up' : 'down'} size={16} color={theme.soft} />
          </Press>
          <IconButton icon="settings" label="Voice and microphone settings" filled onPress={() => router.push('/talk/settings')} />
        </View>
        {picking ? (
          <View style={{ paddingHorizontal: gutter }}>
            <Chips>{VOICES.map((v) => <Chip key={v.id} label={v.name} on={v.id === now.voice} onPress={() => { setPicking(false); conversation.setVoice(v.id); }} />)}<Chip label="Hear them all" onPress={() => router.push('/talk/voices')} /></Chips>
          </View>
        ) : null}

        <View style={{ height, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' }}>
          <Glow size={height * 0.98} level={conversation.level} active={hearing || state === 'speaking'} color={theme.sun} />
          <Mo near attentive={hearing || state === 'speaking'} {...actOf(now)} mouth={conversation.shape} width={width} height={height} onPress={() => conversation.tap()} label={`${name}. ${busy ? 'Tap to stop him' : hearing ? 'Tap when you’re done' : 'Tap to talk'}`} />
        </View>

        <View style={styles.status}>
          <Waveform level={conversation.level} active={hearing || state === 'speaking'} color={state === 'speaking' ? theme.accent : theme.hue.water.main} />
          <Text kind="heading" center accessibilityLiveRegion="polite">{status}</Text>
          {state === 'speaking' && !now.own ? <Text kind="small" tone="soft" center>With your phone’s own voice</Text> : null}
        </View>

        <ScrollView ref={list} style={{ flex: 1 }} contentContainerStyle={styles.words} showsVerticalScrollIndicator={false} onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}>
          {state === 'error' && problem ? (
            <View style={{ gap: space.s }}>
              {problem === 'not-allowed' ? <Notice text={PROBLEM[problem]} /> : <Text center>{PROBLEM[problem]}</Text>}
              <Button kind="quiet" small icon="comment" title="Type instead" onPress={() => router.navigate('/coach')} />
            </View>
          ) : open ? (
            <>
              {now.lines.map((l, i) => <Text key={i} tone={l.role === 'user' ? 'soft' : 'ink'}>{l.role === 'user' ? 'You: ' : `${name}: `}{l.body}</Text>)}
              {heard && !busy ? <Text tone="soft">You: {heard}</Text> : null}
              {saying && state === 'speaking' ? <Text>{name}: {saying}</Text> : null}
              {now.lines.length || heard || saying ? null : <Text tone="soft" center>What you both say appears here.</Text>}
            </>
          ) : state === 'speaking' && saying ? <Text center>{saying}</Text> : heard ? <Text tone="soft" center>“{heard}”</Text> : hearing && !now.lines.length ? <Text tone="soft" center>Tell me about your day, or ask “{TRY[history.sets.length ? 1 : 0]}”</Text> : null}
          {!busy && !heard && now.look?.card ? <ChatCard card={now.look.card} history={history} /> : null}
        </ScrollView>
        <Button kind="text" icon={open ? 'down' : 'up'} title={open ? 'Hide the conversation' : 'Show the conversation'} onPress={() => setOpen(!open)} />

        <View style={[styles.controls, { paddingBottom: Math.max(insets.bottom, space.l) }]}>
          <Control icon={muted ? 'micOff' : 'mic'} title={muted ? 'Muted' : now.mic ? 'Mic is on' : 'Mic is off'} label="Mute the microphone" on={muted} onPress={() => conversation.setMuted(!muted)} />
          <Press label={busy ? `Stop ${name}` : main[1]} onPress={() => conversation.tap()} round={radius.pill} face={theme.accent} edge={theme.accentEdge} inner={styles.main}><Icon name={main[0]} size={34} color={theme.onAccent} width={2.4} filled={main[0] === 'stop'} /></Press>
          <Control icon="close" title="End" label="End the conversation" onPress={() => { conversation.end(); goBack(); }} />
        </View>
      </View>
    </View>
  );
}

function Control({ icon, title, label, on, onPress }: { icon: IconName; title: string; label: string; on?: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <View style={styles.control}>
      <Press label={label} role={on === undefined ? 'button' : 'switch'} checked={on} onPress={onPress} round={radius.pill} face={on ? theme.ink : theme.card} border={on ? theme.ink : theme.track} inner={styles.side}><Icon name={icon} size={24} color={on ? theme.background : theme.ink} width={2.2} /></Press>
      <Text kind="small" tone="soft" center aria-hidden>{title}</Text>
    </View>
  );
}

/** The sun behind him grows with the voice that is speaking. */
function Glow({ size, level, active, color }: { size: number; level: () => number; active: boolean; color: string }) {
  const still = useReducedMotion();
  const grow = useSharedValue(0);
  useEffect(() => {
    if (!active || still) { grow.set(withTiming(0, { duration: 300 })); return; }
    const timer = setInterval(() => { grow.set(withTiming(level(), { duration: 160 })); }, 120);
    return () => clearInterval(timer);
  }, [active, still, level, grow]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 0.94 + grow.get() * 0.12 }] }));
  return <Animated.View style={[{ position: 'absolute', bottom: -size * 0.12, width: size, height: size, borderRadius: size / 2, backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  column: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  welcome: { alignItems: 'center', paddingTop: 56, borderBottomLeftRadius: 40, borderBottomRightRadius: 40, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: gutter, paddingVertical: space.xs, minHeight: 52 },
  voice: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 44, paddingHorizontal: space.l },
  status: { alignItems: 'center', gap: space.s, paddingTop: space.m, paddingHorizontal: gutter },
  words: { flexGrow: 1, gap: space.m, paddingHorizontal: gutter + 4, paddingVertical: space.m, justifyContent: 'center' },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', paddingHorizontal: gutter, paddingTop: space.xs },
  control: { alignItems: 'center', gap: space.xs, width: 84 },
  side: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center' },
  main: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
});
