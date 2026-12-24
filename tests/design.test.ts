import { dark, light, type Theme } from '@/design/tokens';

const channel = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const brightness = (hex: string) => [1, 3, 5].reduce((sum, at, i) => sum + channel(parseInt(hex.slice(at, at + 2), 16) / 255) * [0.2126, 0.7152, 0.0722][i]!, 0);
const contrast = (a: string, b: string) => { const [x, y] = [brightness(a), brightness(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

describe.each([['light', light], ['dark', dark]] as [string, Theme][])('colours in %s', (_, t) => {
  it('keeps every text readable', () => {
    const text: [string, string, string][] = [
      ...(['background', 'card', 'fill'] as const).flatMap((on): [string, string, string][] => [[`ink on ${on}`, t.ink, t[on]], [`soft on ${on}`, t.soft, t[on]], [`error on ${on}`, t.error, t[on]]]),
      ...(['train', 'food', 'sleep', 'water'] as const).flatMap((h): [string, string, string][] => [[`${h} on its tint`, t.hue[h].text, t.hue[h].tint], [`${h} on a card`, t.hue[h].text, t.card], [`ink on ${h}`, t.ink, t.hue[h].tint], [`${h} on the background`, t.hue[h].text, t.background]]),
      ['title on the plan card', t.onStage, t.stage], ['detail on the plan card', t.onStageSoft, t.stage], ['ink on the sun', t.ink, t.sun], ['your chat message', '#FFFFFF', t.accentDeep], ['error on its tint', t.error, t.errorTint],
      ['the picked chip', t.background, t.ink], ['ink on the track', t.ink, t.track], ['soft on the track', t.soft, t.track],
    ];
    expect(text.filter(([, a, b]) => contrast(a, b) < 4.5).map(([name, a, b]) => `${name}: ${contrast(a, b).toFixed(2)}`)).toEqual([]);
  });

  it('keeps buttons and charts visible', () => {
    // Button titles are 19 px bold, which counts as large text.
    const shapes: [string, string, string][] = [['button title', t.onAccent, t.accent], ['line around a field', t.field, t.background], ...(['train', 'food', 'sleep', 'water'] as const).map((h): [string, string, string] => [`${h} chart`, t.hue[h].main, t.card])];
    expect(shapes.filter(([, a, b]) => contrast(a, b) < 3).map(([name, a, b]) => `${name}: ${contrast(a, b).toFixed(2)}`)).toEqual([]);
    // A button stands out by its colour or by the edge below it.
    expect(Math.max(contrast(t.accent, t.background), contrast(t.accentEdge, t.background))).toBeGreaterThan(3);
  });
});
