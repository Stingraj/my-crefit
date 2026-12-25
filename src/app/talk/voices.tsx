import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Waiting } from '@/components/State';
import { SAMPLES } from '@/content/voiceSamples';
import { DEFAULT_VOICE, voiceOf, VOICES, type VoiceId } from '@/content/voices';
import { useRepo } from '@/db';
import { setSetting, useSetting } from '@/db/settings';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Button, goBack, Icon, Press, Screen, Text } from '@/design/ui';
import { notSaved } from '@/lib/confirm';
import { MoMouth, readyToTalk } from '@/lib/talk/mouth';
import { Mo } from '@/mo/Mo';

/** Five voices to listen to before choosing one. The samples were made with the voices that speak in a conversation. */
export default function VoicesScreen() {
  const theme = useTheme();
  const { data: profile, error, retry } = useRepo((repo) => repo.profile());
  const [saved] = useSetting<string>('talk_voice', DEFAULT_VOICE);
  const [picked, setPicked] = useState<VoiceId>(voiceOf(saved).id);
  const [playing, setPlaying] = useState<VoiceId | null>(null);
  const [mouth] = useState(() => new MoMouth());
  const [shape] = useState(() => () => mouth.shape());
  // Without the voice server a conversation sounds different from these samples, and that has to be said here.
  const [reached, setReached] = useState<boolean | null>(null);
  useEffect(() => { void readyToTalk(false); void mouth.wake().then(setReached); return () => mouth.stop(); }, [mouth]);
  if (!profile) return <Waiting error={error} retry={retry} />;

  const hear = (id: VoiceId) => {
    setPicked(id);
    if (playing === id) { mouth.stop(); return; }
    const { file, sounds, seconds } = SAMPLES[id];
    void mouth.playFile(file, sounds, seconds, () => undefined).then(() => setPlaying((p) => (p === id ? null : p)));
    setPlaying(id);
  };
  const voice = voiceOf(picked), acting = playing ? voiceOf(playing) : null;
  return (
    <Screen onBack={goBack} title="Choose a voice" footer={<Button title={picked === saved ? `Keep ${voice.name}` : `Use ${voice.name}`} onPress={() => { mouth.stop(); void setSetting('talk_voice', picked).then(goBack, notSaved); }} />}>
      <View style={{ alignItems: 'center', borderRadius: radius.l, overflow: 'hidden', backgroundColor: theme.sun, marginTop: space.s }}>
        <Mo near attentive move={acting ? acting.moves[1] ?? 'chat' : 'idle'} mood={acting && acting.id !== 'calm' && acting.id !== 'coach' ? 'joy' : 'happy'} mouth={shape} width={320} height={210} label={`${profile.coach_name}, speaking with the voice you tap`} playful={false} />
      </View>
      <View accessibilityRole="radiogroup" style={{ gap: space.s, marginTop: space.l }}>
        {VOICES.map((v) => {
          const on = v.id === picked;
          return (
            <Press key={v.id} role="radio" checked={on} label={`${v.name}. ${v.about}`} hint="Plays this voice" onPress={() => hear(v.id)} face={on ? theme.hue.train.tint : theme.card} edge={on ? theme.accent : theme.edge} border={on ? theme.accent : theme.edge}
              inner={{ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? theme.accentDeep : theme.fill }}><Icon name={playing === v.id ? 'stop' : 'play'} size={20} color={on ? theme.onAccent : theme.ink} filled /></View>
              <View style={{ flex: 1 }}><Text kind="strong">{v.name}</Text><Text kind="small" tone="soft">{v.about}</Text></View>
            </Press>
          );
        })}
      </View>
      <Text kind="small" tone="soft" style={{ marginTop: space.l }}>{reached === false ? `These voices come from MOTION’s voice server, which can’t be reached right now or isn’t set up. Until then ${profile.coach_name} speaks with your phone’s own voice, a little different for each choice.` : 'All five are computer voices. None of them copies a real person.'}</Text>
    </Screen>
  );
}
