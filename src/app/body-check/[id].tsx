import { router, useLocalSearchParams } from 'expo-router';

import { LevelLines } from '@/components/LevelLines';
import { Waiting } from '@/components/State';
import { useRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, Card, goBack, Row, Screen, Section, Text } from '@/design/ui';
import { AREA_NAMES, balanceGap, placements, weakLinks, type Area } from '@/domain/bodyCheck';
import { describeDay } from '@/domain/dates';
import { LADDER_BY_ID, LEVELS } from '@/content/path';
import { confirm } from '@/lib/confirm';
import { useToday } from '@/lib/history';
import { keep } from '@/lib/keep';

const MEANING: Record<Area, string> = {
  push: 'It limits every press, and later the handstand.', pull: 'It limits climbing, hanging and your posture.', legs: 'They drive your jumps, landings and runs.',
  core: 'It connects everything. A weak trunk leaks strength in every skill.', balance: 'Board and handstand skills are built on it.',
  mobility: 'Missing range forces other joints to work around it.', engine: 'It decides how long you can practise before you tire.', skill: 'New skills need regular, fresh practice.',
};

export default function BodyCheckResult() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const today = useToday();
  const { data: checks, error, retry } = useRepo((repo) => repo.bodyChecks());
  if (!checks) return <Waiting error={error} retry={retry} />;
  const at = checks.findIndex((c) => c.id === id);
  const check = checks[at];
  if (!check) return <Screen onBack={goBack} title="Body Check"><Text>This Body Check was deleted.</Text></Screen>;

  const now = placements(check.results);
  const older = checks[at + 1];
  const before = older ? placements(older.results) : [];
  const weak = weakLinks(now);
  const gap = balanceGap(check.results);
  const moved = now.filter((p) => { const was = before.find((b) => b.area === p.area)?.level; return p.level !== null && was != null && p.level !== was; });
  const hurt = now.filter((p) => p.pain);

  const remove = async () => {
    if (!await confirm('Delete this Body Check?', 'Its levels disappear from your history. Your training sessions stay.', 'Delete')) return;
    if (await keep((r) => r.deleteBodyCheck(check.id))) goBack();
  };

  return (
    <Screen onBack={goBack} title="Your levels" footer={at === 0 ? <Button title="See today’s plan" onPress={() => router.dismissTo('/')} /> : undefined}>
      <Text tone="soft">Body Check, {describeDay(check.day, today)}</Text>
      <Card style={{ marginTop: space.l }}><LevelLines placements={now} weak={weak} detailed /></Card>

      {weak.length ? (
        <Section title={weak.length === 2 ? 'Your two weak links' : 'Your weak link'}>
          <Text tone="soft">Marked in orange. Work here lifts everything else fastest.</Text>
          {weak.map((area, i) => (
            <Row key={area} title={AREA_NAMES[area]} detail={MEANING[area]} last={i === weak.length - 1}
              onPress={area === 'skill' ? () => router.dismissTo({ pathname: '/train', params: { view: 'skills' } }) : () => router.push(`/ladder/${LADDER_BY_ID[area].id}`)} />
          ))}
        </Section>
      ) : null}

      {gap ? (
        <Section title="Left and right">
          <Text>You held {gap.left} seconds on the left and {gap.right} on the right. Start balance work on your {gap.weaker} side.</Text>
        </Section>
      ) : null}

      {hurt.length ? (
        <Section title="Pain">
          <Text>You reported pain in: {hurt.map((p) => AREA_NAMES[p.area].toLowerCase()).join(', ')}. I leave these out of your plan until you repeat the Body Check without pain. If it continues for more than a few days, see a doctor or physiotherapist.</Text>
        </Section>
      ) : null}

      {moved.length ? (
        <Section title="Since your last Body Check">
          {moved.map((p, i) => {
            const was = before.find((b) => b.area === p.area)!.level!;
            return <Row key={p.area} title={AREA_NAMES[p.area]} value={`${LEVELS[was]} to ${LEVELS[p.level!]}`} last={i === moved.length - 1} />;
          })}
        </Section>
      ) : null}

      <Text kind="small" tone="soft" style={{ marginTop: space.xxl }}>
        These levels are MOTION’s own starting guide, based on what you entered. They are not medical norms. A Body Check can place you up to Advanced. Elite is only reached through training.
      </Text>
      <Button kind="danger" title="Delete this Body Check" onPress={() => void remove()} />
    </Screen>
  );
}
