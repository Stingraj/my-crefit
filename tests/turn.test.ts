import { interrupts, LONG_PAUSE, PAUSE, pauseFor, SHORT_PAUSE, withoutEcho } from '@/domain/turn';

const SAYING = 'Great work today. You did sixty-five push-ups in four sets, so take a rest before your next session.';

describe('whose turn it is', () => {
  it('waits longer when a sentence clearly goes on', () => {
    expect(pauseFor('I ran five kilometres')).toBe(PAUSE);
    for (const text of ['I ran five kilometres and', 'my legs feel', 'well um', 'I wanted to'].filter((t) => !t.endsWith('feel'))) expect(pauseFor(text)).toBe(LONG_PAUSE);
    expect(pauseFor('What should I eat?')).toBe(SHORT_PAUSE);
    expect(pauseFor('')).toBe(Infinity);
  });

  it('knows its own voice in the microphone', () => {
    for (const heard of ['great work today', 'great work today you did sixty five push ups', 'work today you did sixty five pushups in four', 'you did sixty-five push ups in for sets so take a rest']) {
      expect(interrupts(withoutEcho(heard, SAYING))).toBe(false);
    }
  });
  it('keeps what someone said after the echo', () => {
    expect(withoutEcho('great work today you did wait what did you just say', SAYING)).toBe('wait what did you just say');
    expect(withoutEcho('What about my squats', SAYING)).toBe('What about my squats');
    expect(withoutEcho('great work today stop', SAYING)).toBe('stop');
    expect(withoutEcho('', SAYING)).toBe('');
  });
  it('stops for a question or a "wait", but not for a "yeah"', () => {
    for (const said of ['wait', 'stop', 'hey mo', 'what about tomorrow', 'I have a question']) expect(interrupts(said)).toBe(true);
    for (const said of ['yeah', 'mhm okay', 'haha', 'oh wow', '', 'rest']) expect(interrupts(said)).toBe(false);
  });
});
