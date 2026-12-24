import { useState } from 'react';
import { View } from 'react-native';

import { CATEGORIES, type Exercise, type Library } from '@/content/library';
import { LEVELS } from '@/content/path';
import { space } from '@/design/tokens';
import { Field, Row, Screen, Section, Text } from '@/design/ui';
import { useBackButton } from '@/lib/leave';

import { Thumb } from './Hero';

/** Finds one exercise by name or by category. Takes over the screen until something is chosen. */
export function ExercisePicker({ library, hide = [], only, title, onPick, onClose }: { library: Library; hide?: readonly string[]; only?: (exercise: Exercise) => boolean; title: string; onPick: (exercise: Exercise) => void; onClose: () => void }) {
  const [search, setSearch] = useState('');
  useBackButton(onClose);
  const words = search.trim().toLowerCase();
  const list = library.all.filter((e) => !hide.includes(e.id) && (!only || only(e)) && (!words || e.title.toLowerCase().includes(words)));
  return (
    <Screen onBack={onClose} title={title}>
      <View style={{ marginTop: space.s }}><Field label="Search" value={search} onChangeText={setSearch} placeholder="Push-up, kickflip, stretch" autoCorrect={false} /></View>
      {list.length ? CATEGORIES.map((category) => {
        const some = list.filter((e) => e.category === category.id);
        return some.length ? (
          <Section key={category.id} title={category.title} card>
            {some.map((e, i) => <Row key={e.id} left={<Thumb move={e.move} />} title={e.title} detail={e.own ? 'Made by you' : LEVELS[e.level]} last={i === some.length - 1} onPress={() => onPick(e)} />)}
          </Section>
        ) : null;
      }) : <Text tone="soft" style={{ marginTop: space.xl }}>Nothing is called “{search.trim()}”. You can create it yourself: open Train, then Exercises, choose a category, then “Create an exercise”.</Text>}
    </Screen>
  );
}
