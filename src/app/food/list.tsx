import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { amount } from '@/components/food';
import { NumberField } from '@/components/NumberField';
import { Waiting } from '@/components/State';
import { AISLES } from '@/content/ingredients';
import { getRepo, type ShoppingMark } from '@/db';
import { Sheet } from '@/design/Sheet';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Button, Card, Icon, Press, goBack, Screen, Section, Text } from '@/design/ui';
import { bookOf, sayNeed, sayPack, unitOf, type Priced } from '@/domain/kitchen';
import { listText, planDays, shoppingList, upcoming, type ShoppingLine } from '@/domain/shopping';
import { sendText } from '@/lib/send';
import { useHistory } from '@/lib/history';

/** Things most kitchens have, so they are asked about first. */
const PANTRY = ['rice', 'atta', 'oil', 'toor-dal', 'moong-dal', 'besan', 'sugar', 'ginger', 'garlic', 'onion', 'poha', 'rava', 'tea'];

export default function ShoppingListScreen() {
  const theme = useTheme();
  const { data: history, error, retry } = useHistory();
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  if (!history) return <Waiting error={error} retry={retry} />;

  const book = bookOf(history.kitchen);
  const plan = upcoming(history);
  const days = planDays(plan).length;
  const budget = history.profile.food_budget_inr;
  const list = shoppingList(plan, book, history.kitchen.marks, budget, days);
  const period = days === 1 ? '1 day' : `${days} days`;
  const mark = (id: string, state: ShoppingMark['state'] | null) => { bump(state ? 'success' : 'tick'); void getRepo().then((r) => r.markShopping(id, state)).catch(() => setMessage('This wasn’t saved. Try again.')); };
  const buy = list.lines.filter((l) => l.state !== 'have');
  const home = list.lines.filter((l) => l.state === 'have');
  const open = buy.filter((l) => !l.state);
  const ask = open.filter((l) => PANTRY.includes(l.id));
  const send = async () => {
    const how = await sendText(listText(list, days));
    setMessage(how === 'copied' ? 'The list is copied. Paste it anywhere.' : how === 'failed' ? 'The list couldn’t be sent. Try again.' : null);
  };

  if (!list.lines.length) return (
    <Screen onBack={goBack} title="Shopping list">
      <Text tone="soft">Your list comes from your meal plan. Plan your meals first, and everything you need is added up here.</Text>
      <Button style={{ marginTop: space.xl }} title="Plan my meals" onPress={() => router.replace('/food/plan')} />
    </Screen>
  );

  const line = (l: ShoppingLine) => {
    const done = l.state === 'bought';
    return (
      <View key={l.id} style={[styles.line, { borderBottomColor: theme.track }]}>
        <Press role="checkbox" checked={done} label={`${l.name}, ${l.amount}, in the basket`} onPress={() => mark(l.id, done ? null : 'bought')} inner={styles.tick}>
          <View style={[styles.box, { borderColor: done ? theme.hue.food.main : theme.field, backgroundColor: done ? theme.hue.food.main : 'transparent' }]}>{done ? <Icon name="check" size={18} color={theme.background} width={3.4} /> : null}</View>
        </Press>
        <Press label={`${l.name}, ${l.amount}${l.mine ? ', your price' : ''}, ₹${amount(l.price)}. Change the price, or say you have it`} onPress={() => setOpenId(l.id)} style={{ flex: 1 }} inner={styles.what}>
          <View style={{ flex: 1 }}><Text kind="strong" style={done ? { textDecorationLine: 'line-through', color: theme.soft } : undefined}>{l.name}</Text><Text kind="small" tone="soft">{l.amount}{l.mine ? ', your price' : ''}</Text></View>
          <Text kind="strong" tone={done ? 'soft' : 'ink'}>₹{amount(l.price)}</Text>
          <Icon name="next" size={18} color={theme.soft} />
        </Press>
      </View>
    );
  };
  const chosen = list.lines.find((l) => l.id === openId) ?? null;
  const item = chosen && book.find(chosen.id);

  return (
    <>
      <Screen onBack={goBack} title="Shopping list" footer={<>{message ? <Text kind="small" tone="soft" center accessibilityLiveRegion="polite">{message}</Text> : null}<Button icon="send" title="Send list" disabled={!open.length} onPress={() => void send()} /></>}>
        <Card tint={list.over ? theme.hue.train.tint : undefined}>
          <Text kind="small" tone="soft">For {period}, in the shop</Text>
          <Text kind="big">about ₹{amount(list.pay)}</Text>
          <Text>{list.over ? `That’s ₹${amount(list.over)} over your ₹${amount(budget! * days)} for ${period}, because shops sell whole packs. ` : budget ? `That’s within your ₹${amount(budget * days)} for ${period}. ` : ''}The meals use ₹{amount(list.uses)} of food{list.pay > list.uses ? ', and the rest is left for later' : ''}.</Text>
        </Card>

        {ask.length ? (
          <Section title="Do you have these at home?">
            <View style={styles.chips}>{ask.map((l) => <Button key={l.id} kind="quiet" small title={l.name} accessibilityHint="Takes it off the list" onPress={() => mark(l.id, 'have')} />)}</View>
          </Section>
        ) : null}

        {AISLES.map(({ value, label }) => {
          const mine = buy.filter((l) => l.aisle === value);
          return mine.length ? <Section key={value} title={label}><Card style={styles.list}>{mine.map(line)}</Card></Section> : null;
        })}

        {home.length ? (
          <Section title="At home">
            <Card style={styles.list}>
              {home.map((l) => (
                <View key={l.id} style={[styles.line, { borderBottomColor: theme.track, paddingLeft: space.m }]}>
                  <View style={{ flex: 1 }}><Text kind="strong">{l.name}</Text><Text kind="small" tone="soft">You need {sayNeed(book.find(l.id)!, l.need)}</Text></View>
                  <Button kind="text" small title="Buy it" accessibilityHint={`Puts ${l.name} back on the list`} onPress={() => mark(l.id, null)} />
                </View>
              ))}
            </Card>
          </Section>
        ) : null}
        <Text kind="small" tone="soft" style={{ marginTop: space.l }}>Prices are estimates until you enter yours. Salt, spices and water aren’t on the list, so check those at home.</Text>
      </Screen>
      <Sheet open={!!chosen} onClose={() => setOpenId(null)} title={chosen?.name ?? ''}>
        {chosen && item ? (
          <Item key={chosen.id} line={chosen} item={item} meals={[...new Set(plan.filter((m) => book.food(m.food_id)?.recipe.some((r) => r.id === chosen.id)).map((m) => book.food(m.food_id)!.name))]}
            onHave={() => { mark(chosen.id, 'have'); setOpenId(null); }} onClose={() => setOpenId(null)} />
        ) : null}
      </Sheet>
    </>
  );
}

/** What it is for, and what you really pay for it. */
function Item({ line, item, meals, onHave, onClose }: { line: ShoppingLine; item: Priced; meals: string[]; onHave: () => void; onClose: () => void }) {
  const [pack, setPack] = useState(item.pack);
  const [price, setPrice] = useState(item.price);
  const [failed, setFailed] = useState(false);
  const save = async (values: { pack: number; price: number } | null) => { try { await (await getRepo()).savePrice(item.id, values); bump('success'); onClose(); } catch { setFailed(true); } };
  const changed = pack !== item.pack || price !== item.price;
  return (
    <View style={{ gap: space.l }}>
      <Text tone="soft">You need {sayNeed(item, line.need)} for {meals.length > 3 ? `${meals.slice(0, 3).join(', ')} and ${meals.length - 3} more` : meals.join(', ')}. That’s {line.packs === 1 ? 'one pack' : `${line.packs} packs`} of {sayPack(item, item.pack)}.</Text>
      <View style={{ gap: space.s }}>
        <Text kind="label">What do you pay?</Text>
        <View style={styles.price}>
          <NumberField label="Rupees for one pack" unit="rupees for" value={price} max={100000} onChange={setPrice} />
          <NumberField label="Pack size" unit={item.piece ? (pack === 1 ? item.piece.one : item.piece.many) : unitOf(item).unit} value={pack} max={99999} onChange={setPack} />
        </View>
        <Text kind="small" tone="soft">{item.mine ? 'This is your own price.' : 'This is an estimate.'} Your price is used in every meal and list from now on.</Text>
      </View>
      {failed ? <Text tone="error" kind="small" accessibilityLiveRegion="assertive">This wasn’t saved. Try again.</Text> : null}
      <Button title="Save my price" disabled={!changed || !(pack > 0)} onPress={() => void save({ pack, price })} />
      {line.state === 'have' ? null : <Button kind="quiet" title="I have it at home" onPress={onHave} />}
      {item.mine ? <Button kind="text" title="Use the estimate again" onPress={() => void save(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: 0, overflow: 'hidden' },
  line: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, paddingRight: space.m, minHeight: 60 },
  tick: { width: 52, height: 56, alignItems: 'center', justifyContent: 'center' },
  box: { width: 28, height: 28, borderRadius: 9, borderWidth: 2.4, alignItems: 'center', justifyContent: 'center' },
  what: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 56, borderRadius: radius.s },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  price: { flexDirection: 'row', flexWrap: 'wrap', gap: space.m },
});
