import { BadgeMark } from '@/components/BadgeMark';
import { Waiting } from '@/components/State';
import { goBack, Row, Screen, Section, Text } from '@/design/ui';
import { describeDay } from '@/domain/dates';
import { badges } from '@/domain/rewards';
import { useHistory } from '@/lib/history';

export default function Badges() {
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const all = badges(history);
  const groups = [...new Set(all.map((b) => b.group))];
  return (
    <Screen onBack={goBack} title="Badges">
      <Text tone="soft">{all.filter((b) => b.earnedOn).length} of {all.length} earned. They come from your saved runs, so correcting a run can change them.</Text>
      {groups.map((group) => (
        <Section key={group} title={group} card>
          {all.filter((b) => b.group === group).map((b, i, list) => <Row key={b.id} left={<BadgeMark mark={b.mark} earned={!!b.earnedOn} />} title={b.title} detail={b.earnedOn ? `Earned ${describeDay(b.earnedOn, history.today)}` : b.how} last={i === list.length - 1} />)}
        </Section>
      ))}
    </Screen>
  );
}
