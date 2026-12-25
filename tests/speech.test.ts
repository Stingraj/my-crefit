import { cutSentences, forSpeech, sayNumber, wordsToDigits } from '@/domain/speech';

describe('text for speaking', () => {
  it.each([
    [0, 'zero'], [15, 'fifteen'], [65, 'sixty-five'], [100, 'one hundred'], [112, 'one hundred twelve'], [2340, 'two thousand three hundred forty'], [14416, 'fourteen thousand four hundred sixteen'], [5.25, 'five point two five'],
  ])('says %s', (n, words) => expect(sayNumber(n)).toBe(words));

  it.each([
    ['You ran 5.2 km in 31:10.', 'You ran five point two kilometres in thirty-one minutes ten seconds.'],
    ['Your 10 km took 1:01:20.', 'Your ten kilometres took one hour one minute twenty seconds.'],
    ['5:52 per km', 'five minutes fifty-two seconds per kilometre'],
    ['Bed at 10:30 pm, up at 6:00 am.', 'Bed at ten thirty p.m., up at six a.m.'],
    ['Eat for ₹167 and 1,499 kcal, 73 g protein.', 'Eat for one hundred sixty-seven rupees and one thousand four hundred ninety-nine calories, seventy-three grams protein.'],
    ['1 km', 'one kilometre'], ['1:00', 'one minute'], ['3 × 12 reps', 'three times twelve reps'], ['8–12 reps', 'eight to twelve reps'],
    ['7 h 30 min', 'seven hours thirty minutes'], ['Great work! 🎉 **Really**', 'Great work! Really'],
    ['Your latest bests:\n• Push-up: 20 reps, today\n• Plank: 45 seconds, yesterday', 'Your latest bests: Push-up: twenty reps, today. Plank: forty-five seconds, yesterday'],
    ['It’s warm — drink water', 'It’s warm, drink water'],
  ])('%s', (written, spoken) => expect(forSpeech(written)).toBe(spoken));

  it('says the emergency number digit by digit', () => {
    expect(forSpeech('Call 112 or get help.')).toBe('Call one one two or get help.');
    expect(forSpeech('Call Tele-MANAS on 14416, free.')).toBe('Call Tele-MANAS on one four four one six, free.');
  });

  it('leaves no digit for the voice to stumble over', () => {
    for (const text of ['3 sets of 12', '₹1,20,000', '12.5 kg', '95%', '10 km/h', '2 l', '400 m']) expect(forSpeech(text)).not.toMatch(/\d/);
  });
});

describe('sentences from a growing text', () => {
  it('hands out a sentence as soon as the next one has begun', () => {
    expect(cutSentences('You ran three times this week.', false)).toEqual({ ready: [], rest: 'You ran three times this week.' });
    expect(cutSentences('You ran three times this week. That', false)).toEqual({ ready: ['You ran three times this week.'], rest: ' That' });
    expect(cutSentences('You ran 5.', false).ready).toEqual([]);
    expect(cutSentences('You ran 5.2 km in the park today. Nice', false).ready).toEqual(['You ran 5.2 km in the park today.']);
  });
  it('keeps a very short sentence together with the next one', () => {
    expect(cutSentences('Nice! You did it again. Now', false).ready).toEqual([]);
    expect(cutSentences('Nice! You did it again. Now rest for a day. And', false).ready).toEqual(['Nice! You did it again. Now rest for a day.']);
    expect(cutSentences('Nice!', true).ready).toEqual(['Nice!']);
  });
  it('loses and repeats nothing, whatever the pieces are', () => {
    const text = 'Hey! Good to see you. You did 65 push-ups yesterday, e.g. in the morning. How are you feeling today? I’d rest your arms, and maybe go for a slow walk…\nThen eat something warm.';
    for (let size = 1; size < 40; size += 3) {
      let buffer = ''; const said: string[] = [];
      for (let i = 0; i < text.length; i += size) { const cut = cutSentences(buffer + text.slice(i, i + size), false); said.push(...cut.ready); buffer = cut.rest; }
      said.push(...cutSentences(buffer, true).ready);
      expect(said.join(' ').replace(/\s+/g, ' ')).toBe(text.replace(/\s+/g, ' '));
    }
  });
  it('breaks up a sentence that never ends', () => {
    const { ready } = cutSentences(`${'and then we walk on, '.repeat(40)}`, true);
    expect(Math.max(...ready.map((s) => s.length))).toBeLessThanOrEqual(280);
    expect(ready.join(' ')).toBe('and then we walk on, '.repeat(40).trim());
  });
});

describe('numbers written as words', () => {
  it.each([
    ['You did sixty-five push-ups', 'You did 65 push-ups'], ['two hundred and ten reps', '210 reps'], ['three sets', '3 sets'], ['two thousand three hundred forty calories', '2340 calories'],
    ['One more thing', 'One more thing'], ['Give me two minutes', 'Give me two minutes'], ['a hundred percent', 'a 100 percent'], ['someone often', 'someone often'],
  ])('%s', (words, digits) => expect(wordsToDigits(words)).toBe(digits));
});
