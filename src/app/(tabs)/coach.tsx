import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { openIdea } from '@/components/combo';
import { FoodIcon } from '@/components/FoodIcon';
import { Thumb } from '@/components/Hero';
import { Waiting } from '@/components/State';
import { focusTint } from '@/components/workout';
import { comboMove } from '@/content/combos';
import { EXPERT } from '@/content/expert';
import { findWorkout } from '@/content/workouts';
import { getRepo, useRepo, type ChatMessage } from '@/db';
import { getSetting } from '@/db/settings';
import { useTheme } from '@/design/theme';
import { font, gutter, radius, space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Button, Chip, Chips, Icon, IconButton, Press, Speech as Bubble, Text } from '@/design/ui';
import { coachFacts, exercisesAreSafe, numbersAreKnown, reply, shareable, STARTERS, keepsToRules, type Card } from '@/domain/chat';
import { decide, type History } from '@/domain/today';
import { buildWorkout } from '@/domain/workouts';
import { askAi } from '@/lib/ai';
import { confirm } from '@/lib/confirm';
import { asMeal, ideaPrice } from '@/domain/food';
import { bookOf } from '@/domain/kitchen';
import { useHistory } from '@/lib/history';
import { keep } from '@/lib/keep';
import { Mo, MoFace, MoPicture, type Mood, type MoveName } from '@/mo/Mo';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export default function CoachScreen() {
  const { data: history, error, retry } = useHistory();
  const { data: messages } = useRepo((repo) => repo.chat());
  if (!history || !messages) return <Waiting error={error} retry={retry} />;
  return <Chat history={history} messages={messages} />;
}

function Chat({ history, messages }: { history: History; messages: ChatMessage[] }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const list = useRef<ScrollViewInstance>(null);
  const [text, setText] = useState('');
  const [thinking, setThinking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [act, setAct] = useState<{ mood: Mood; move: MoveName; talking: boolean }>({ mood: 'happy', move: messages.length ? 'idle' : 'wave', talking: false });
  const name = history.profile.coach_name;

  // He goes back to standing after each answer.
  useEffect(() => {
    if (act.move === 'idle' && !act.talking) return;
    const talk = setTimeout(() => setAct((a) => ({ ...a, talking: false })), 2600);
    const rest = setTimeout(() => setAct({ mood: 'happy', move: 'idle', talking: false }), 6000);
    return () => { clearTimeout(talk); clearTimeout(rest); };
  }, [act]);
  useEffect(() => () => { void Speech.stop(); }, []);

  const send = async (raw: string) => {
    const question = raw.trim().slice(0, 500);
    if (!question || thinking) return;
    setText(''); setThinking(true); setFailed(false);
    setAct({ mood: 'focus', move: 'think', talking: false });
    try {
      const repo = await getRepo();
      await repo.addChat({ role: 'user', body: question, card: null, source: 'rules' });
      const answer = reply(question, history, new Date());
      let body = answer.body, source: ChatMessage['source'] = 'rules';
      // Safety, combos, official records and sourced answers always come from the fixed rules.
      if (getSetting('ai_coach', false) && !keepsToRules(question, history.library)) {
        const facts = coachFacts(history);
        const smart = await askAi(question, facts, shareable(messages, history.library));
        if (smart && numbersAreKnown(smart, facts, question) && exercisesAreSafe(smart, history)) { body = smart; source = 'ai'; }
      } else await wait(550);
      await repo.addChat({ role: 'coach', body, card: answer.card, source });
      bump();
      setAct({ mood: answer.mood, move: answer.move, talking: true });
    } catch { setFailed(true); setText(question); setAct({ mood: 'worried', move: 'idle', talking: false }); } finally { setThinking(false); }
  };
  const clear = async () => { if (await confirm('Delete this chat?', 'Your training, food and sleep stay as they are.', 'Delete')) await (await getRepo()).clearChat(); };

  const unknown = messages.at(-1)?.role === 'coach' && messages.at(-1)!.body.startsWith('I didn’t get');
  return (
    <View style={{ flex: 1, backgroundColor: theme.background, paddingTop: insets.top }}>
      <KeyboardAvoidingView style={styles.column} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        <View style={[styles.head, { backgroundColor: theme.sun }]}>
          <Mo move={act.move} mood={act.mood} talking={act.talking} width={150} height={140} label={`${name}, your coach. Tap to play`} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text kind="title">{name}</Text>
            <Text kind="small">{getSetting('ai_coach', false) ? 'AI answers. Numbers are checked with your records' : 'Answers from your own records'}</Text>
          </View>
          {messages.length ? <IconButton icon="trash" label="Delete this chat" onPress={() => void clear()} /> : null}
        </View>

        <ScrollView ref={list} style={{ flex: 1 }} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} onContentSizeChange={() => list.current?.scrollToEnd({ animated: messages.length > 0 })}>
          {messages.length ? null : (
            <Bubble tail="none"><Text>Hi{history.profile.name ? ` ${history.profile.name}` : ''}, I’m {name}. Ask me what to combine, what to train, what to eat or how to do an exercise. I only use what you saved, and I’m not a doctor.</Text></Bubble>
          )}
          {messages.map((m) => (m.role === 'user' ? (
            <View key={m.id} accessible accessibilityLabel={`You: ${m.body}`} style={[styles.mine, { backgroundColor: theme.accentDeep }]}><Text style={{ color: '#FFFFFF' }}>{m.body}</Text></View>
          ) : (
            <View key={m.id} style={styles.his}>
              <MoFace size={32} background={theme.sun} />
              <View style={{ flex: 1, gap: space.s }}>
                <Bubble tail="none" style={{ alignSelf: 'flex-start', paddingVertical: space.m }}>
                  <Text>{m.body}</Text>
                  <View style={styles.foot}>
                    {m.source === 'ai' ? <Text kind="small" tone="soft">Written by AI</Text> : null}
                    <IconButton icon="speaker" label="Read this answer aloud" color={theme.soft} onPress={() => { void Speech.stop(); Speech.speak(m.body, { language: 'en-IN' }); }} />
                  </View>
                </Bubble>
                {m.card ? <ChatCard card={m.card} history={history} /> : null}
              </View>
            </View>
          )))}
          {thinking ? <View style={styles.his} accessibilityLiveRegion="polite"><MoFace size={32} background={theme.sun} mood="focus" /><Bubble tail="none" style={{ paddingVertical: space.m }}><Text tone="soft">{name} is thinking…</Text></Bubble></View> : null}
          {failed ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">That message wasn’t saved. Try sending it again.</Text> : null}
        </ScrollView>

        <View style={{ paddingHorizontal: gutter, paddingBottom: space.m, gap: space.s }}>
          <Chips>{(unknown || messages.length < 6 ? STARTERS : STARTERS.slice(0, 5)).map((s) => <Chip key={s} label={s} onPress={() => void send(s)} />)}</Chips>
          <View style={[styles.composer, { backgroundColor: theme.card, borderColor: theme.field }]}>
            <TextInput accessibilityLabel="Message" placeholder={`Ask ${name}`} placeholderTextColor={theme.soft} value={text} onChangeText={setText} onSubmitEditing={() => void send(text)} returnKeyType="send" submitBehavior="submit" maxLength={500} style={[styles.input, { color: theme.ink }]} />
            <Press label="Send" disabled={!text.trim() || thinking} onPress={() => void send(text)} round={radius.pill} face={theme.accent} inner={styles.send}><Icon name="send" size={22} color={theme.onAccent} width={2.4} /></Press>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/** What you can do with an answer. */
function ChatCard({ card, history }: { card: Card; history: History }) {
  const theme = useTheme();
  const link = (picture: React.ReactNode, title: string, detail: string, go: () => void) => (
    <Press key={title} label={`${title}. ${detail}`} onPress={go} face={theme.card} edge={theme.edge} border={theme.edge} inner={styles.link}>
      {picture}<View style={{ flex: 1 }}><Text kind="strong">{title}</Text><Text kind="small" tone="soft">{detail}</Text></View><Icon name="next" size={18} color={theme.soft} />
    </Press>
  );
  const workout = (id: string, key: string) => {
    const def = findWorkout(id);
    if (!def) return null;
    const { plan, minutes } = buildWorkout(def, history);
    return <View key={key}>{link(<Thumb move={def.move} size={52} tint={focusTint(theme, def.focus)} />, def.title, `${minutes} min, ${plan.length} exercises`, () => router.push(`/workout/${def.id}`))}</View>;
  };
  switch (card.kind) {
    case 'today': { const a = decide(history); return a.plan.length ? link(<Thumb move={history.library.find(a.plan[0]!.step_id)!.move} size={52} />, a.title, `${a.minutes} min, ${a.plan.length} ${a.plan.length === 1 ? 'exercise' : 'exercises'}`, () => router.push('/workout/today')) : null; }
    case 'workout': return workout(card.id, card.id);
    case 'week': return <View style={{ gap: space.s }}>{card.ids.map((id, i) => workout(id, `${id}${i}`))}</View>;
    case 'exercise': { const step = history.library.find(card.id); return step ? link(<Thumb move={step.move} size={52} />, step.title, step.own ? 'Open it' : 'See Mo do it', () => router.push(`/exercise/${step.id}`)) : null; }
    case 'food': {
      const book = bookOf(history.kitchen);
      return <View style={{ gap: space.s }}>{card.ids.flatMap((id, i) => {
        const food = book.food(id), servings = card.servings?.[i] ?? 1;
        if (!food) return [];
        const x = asMeal(food, 'lunch', servings);
        return [link(<FoodIcon look={food.look} size={52} />, food.name, `${servings === 1 ? '' : `${servings} servings, `}${x.kcal} kcal, ${Math.round(x.protein)} g protein, ₹${ideaPrice({ food, servings })}`, () => router.push('/food'))];
      })}</View>;
    }
    case 'water': return <Button kind="quiet" small icon="drop" title="Add a glass, 250 ml" onPress={() => void keep((r) => r.addWater(250)).then((saved) => { if (saved) bump('success'); })} />;
    case 'sleep': return <Button kind="quiet" small icon="moon" title="Open sleep" onPress={() => router.push('/sleep')} />;
    case 'runs': return <Button kind="quiet" small icon="run" title="See my runs" onPress={() => router.push('/history?filter=run&period=ever')} />;
    case 'progress': return <Button kind="quiet" small icon="progress" title="See my progress" onPress={() => router.push('/progress')} />;
    case 'check': return <Button kind="quiet" small title="Start the Body Check" onPress={() => router.push('/body-check')} />;
    case 'challenge': return <Button kind="quiet" small icon="calendar" title={card.id ? 'Open my challenge' : 'See the challenges'} onPress={() => router.push(card.id ? `/challenges/${card.id}` : '/challenges')} />;
    case 'achievements': return <Button kind="quiet" small icon="medal" title="See my achievements" onPress={() => router.push('/achievements')} />;
    case 'reminders': return <Button kind="quiet" small icon="bell" title="Open reminders" onPress={() => router.push('/profile/reminders')} />;
    case 'profile': return <Button kind="quiet" small icon="person" title="Open my profile" onPress={() => router.push('/profile')} />;
    case 'ideas': return (
      <View style={{ gap: space.s }}>
        {card.ideas.map((i) => {
          const parts = i.parts.flatMap((p) => history.library.find(p) ?? []);
          return parts.length === i.parts.length ? link(<Thumb move={(i.id ? history.library.find(i.id)?.move : null) ?? comboMove(i.style, parts)} size={52} />, i.title, parts.map((p) => p.title).join(' + '), () => openIdea(i)) : null;
        })}
      </View>
    );
    case 'records': return <Button kind="quiet" small icon="trophy" title="Open my record book" onPress={() => router.push('/records')} />;
    case 'body': return <Button kind="quiet" small title="See my whole body" onPress={() => router.push('/body')} />;
    case 'source': { const e = EXPERT.find((x) => x.id === card.id); return e ? <Button kind="quiet" small title="Read the study" accessibilityHint="Opens a website" onPress={() => void Linking.openURL(e.url)} /> : null; }
    default: return null;
  }
}

const styles = StyleSheet.create({
  column: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s, marginHorizontal: gutter, marginTop: space.s, paddingRight: space.s, borderRadius: radius.l, overflow: 'hidden' },
  list: { padding: gutter, gap: space.m, flexGrow: 1, justifyContent: 'flex-end' },
  mine: { alignSelf: 'flex-end', maxWidth: '84%', borderRadius: radius.m, borderBottomRightRadius: 6, paddingHorizontal: space.l, paddingVertical: space.m },
  his: { flexDirection: 'row', gap: space.s, alignItems: 'flex-start', paddingRight: space.l },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginBottom: -space.s, marginRight: -space.s, marginTop: -space.xs },
  composer: { flexDirection: 'row', alignItems: 'center', borderWidth: 2, borderRadius: radius.pill, paddingLeft: space.l, padding: 4 },
  input: { flex: 1, minWidth: 0, minHeight: 44, fontFamily: font.regular, fontSize: 16 },
  send: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  link: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.s, paddingRight: space.m },
});
