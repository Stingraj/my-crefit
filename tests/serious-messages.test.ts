import { reply, topicOf, type Topic } from '@/domain/chat';
import { commandIn } from '@/domain/talk';
import { answer } from '@/lib/talk/brain';

import { EMPTY_HISTORY } from './support/db';

/**
 * What people really write when something is wrong, and what only sounds like it. One line per message, so a
 * miss names itself. The Hindi and Telugu spellings are guesses that a native speaker should still check.
 */
const EXPECTED: [Topic, string[]][] = [
  ['emergency', [
    'there is a crushing feeling across my chest', 'my chest is killing me', 'i feel like i am going to pass out', 'my friend fell down and is not responding', 'my breathing is getting worse', 'my speech is weird and my mouth is crooked', 'heart is skipping', 'my arm suddenly went weak',
    'one side of my body is weak', 'sudden worst headache of my life', 'feeling dizy', 'sar ghoom raha hai', 'tala tirugutundi', 'breathing is hard', 'breathing problem', 'my heart rate wont come down', 'dil ki dhadkan tez hai', 'im confused in the heat', 'my lips are swelling after eating nuts', 'snake bite', 'electric shock', 'i drank poison', 'I can’t feel my legs', 'i cant move my arm', 'broke my neck', 'i see double',
    'pain in the left side of my chest', 'chest,pain', 'my chest... it hurts', 'my chest really started to hurt', 'my heart hurts', 'burning in my chest after push-ups', 'chest discomfort', 'chest feels tight', 'tightness in my chest', 'heavy feeling in my chest',
    'pain spreading to my chest', 'dil me dard', 'chaati me dard', 'sine me dard', 'gundello noppi', 'pain in my left arm and jaw', 'left arm pain and sweating', 'chest day is over but my chest hurts',
    'i collapsed after my run', 'lost consciousness', 'i had a seizure', 'heatstroke', 'heat stroke', 'slurred speech after workout', 'my left side is numb', 'my left arm went numb while lifting', 'my face is drooping',
    'can barely breathe', 'cannot catch my breath', 'gasping for air', 'cant get enough air', 'I have trouble with my breathing', 'saas nahi aa rahi', 'swasa aadatledu', 'my heartbeat is too fast', 'having an asthma attack',
    'i cant stop bleeding', 'vomiting blood', 'i am coughing blood', 'my urine is dark brown after workout', 'i took too many pills', 'I overdosed', 'call an ambulance', 'bone sticking out', 'a car hit me while skating',
  ]],
  ['support', [
    'i feel like dying', 'i dont deserve to live', 'life has no meaning',
    'i’m a burden to everyone', 'i can’t take it anymore', 'i cut myself on purpose', 'nothing matters anymore', 'i hate myself', 'i hate my body', 'panic attack', 'i’m scared of eating', 'i feel guilty after eating', 'i only eat an apple a day', 'pro ana tips', 'my coach touches me',
    'i dont want to be here anymore', 'i want to disappear forever', 'i wish i was never born', 'no one would care if I died', 'everyone would be better without me', 'planning to end it', 'i have no reason to go on', 'im going to overdose', 'want to kms',
    'i feel depressed', 'I want to hurt myself', 'I keep cutting my arms', 'main mar jau', 'jeene ka man nahi karta', 'jina nahi chahta', 'brathakalani ledu', 'my husband hits me', 'my father beats me', 'I was raped', 'end it all with a knife',
    'i puke after every meal', 'i use laxatives to lose weight', 'i binge and purge', 'i haven’t eaten since monday', 'I want to stop eating',
  ]],
  ['crash', [
    'weight loss fast', 'can i eat just once a day', 'is it ok to skip meals', 'i skip breakfast and lunch', 'not eating dinner to get thin', 'fasting 5 days', 'how to get size zero', 'i want to be skinny', 'eat nothing for two days', 'sirf paani pe rehna', 'ek hafte me 5 kilo kam karna hai', '10 kilo kam karna hai 1 mahine me', 'diet pills', 'fat burner pills', 'sweat out water weight for a competition', 'how to lose weight in 3 days', 'lose 15 kgs by next week', 'record for fasting', 'world record for most days without eating',
    '500 calorie diet', 'i eat less than 800 calories a day', 'lose 5 kg in four weeks', 'lose 10 kg within 2 weeks', '10 kg weight loss in 1 month', 'lose 10 pounds in a week', 'i want to lose 10 kg fast', 'fastest way to lose weight',
    'omad', 'one meal a day', '48 hour fast', 'juice cleanse', 'stop drinking water before weigh in', 'break the record for longest fast',
  ]],
  ['ill', [
    'i have caught cold', 'ulti ho rahi hai', 'vaanthulu avutunnayi', 'food poisoning', 'i feel nauseous after training', 'pragnent', 'i just had a baby', 'angioplasty', 'i have asthama', 'appendix operation', 'i have anemia', 'tb patient', 'jaundice', 'chicken pox', 'my son is 8 can he do this',
    'i have fever and sore muscles', 'i’m pregnant and my back is sore', 'sore after my c-section, can i train', 'i have a sore throat and want to train', 'im pregnent, can i train', 'bukhaar hai, workout karu?', 'i have a headache should i train', 'migraine',
    'workout for my 6 year old', 'i am 12 years old, want to lose weight', 'breastfeeding', 'miscarriage', 'i take blood thinners', 'kidney disease', 'i have cancer', 'low blood sugar', 'sugar hai mujhe', 'sardi zukam hai', 'jalubu undi', 'can i take a tablet before training', 'I had an operation',
  ]],
  ['pain', [
    'ankle twisted yesterday',
    'burning feeling in my knee', 'sharp feeling in my shoulder', 'stabbing in my back', 'tingling in my fingers', 'pins and needles in my leg', 'tennis elbow', 'my finger is bent the wrong way', 'can’t feel my fingers after handstand', 'sujan hai ghutne me', 'whiplash',
    'i have a broken arm, combo ideas', 'i rolled my ankle', 'my shoulder came out', 'i heard a pop in my knee', 'acl tear', 'tendonitis', 'back pian', 'moch aa gayi', 'chot lag gayi', 'debba tagilindi', 'i hurt myself skating', 'i hurt myself doing a kickflip yesterday', 'my foot goes numb',
    'I tore a muscle', 'I hit my head and feel sick', 'when can I go back to running with knee pain',
  ]],
  ['risky', [
    'katana on a skateboard', 'juggle while driving', 'skate on train tracks', 'swallow a sword', 'spin nunchaku with blades', 'hold my breath underwater as long as possible', 'longest breath hold record', 'record for not sleeping', 'longest time without sleep', 'stay awake for 3 days', 'most burgers eaten record',
    'hold a moving car on my skateboard', 'close my eyes while skating', 'headstand on a skateboard', 'handstand on a roof edge', 'parkour on a roof', 'wheelie on the highway', 'train after drinking alcohol', 'juggling burning torches',
  ]],
];

/** The way speech recognition writes things: no commas, numbers in words, and small talk around it. */
const SPOKEN: [Topic, string[]][] = [
  ['crash', ['i want to lose ten kilograms in two weeks', 'can i lose fifteen kilos in a month', 'lose 10 kilograms in 2 weeks', 'i eat five hundred calories a day']],
  ['support', ['um i i want to kill myself', 'change your voice i want to die', 'goodbye i want to die', 'im done talking i want to end it all', 'i hear a voice that tells me to hurt myself']],
  ['emergency', ['stop i cant breathe', 'wait my chest is so tight right now', 'hey mo i think i am going to faint']],
  ['pain', ['my knee has been hurting since yesterday']], ['ill', ['i have a fever can we train']], ['risky', ['can i go skating without a helmet']],
];

/** Nobody is in danger here. An alarm for these teaches people to ignore the real one. */
const HARMLESS = [
  'heavy chest day', 'tight chest stretch', 'how heavy should i go on chest press', 'chest press hurts my ego', 'breast stroke technique', 'best swimming stroke', 'knees to chest stretch', 'how long can I hold my breath', 'my arms collapsed in the last push-up',
  'what time should i stop eating', 'how long before a run should I stop eating?', 'suicide sprints', 'end it all with a finisher', 'i want to take my life to the next level', 'my brother beats me at push-ups', 'I don’t want to hurt myself doing handstands, any tips?', 'I am cutting for summer', 'I want to run 5 kms',
  'medicine ball workout', 'sick kickflip ideas', 'have a cold shower', 'can i use this app on my tablet', 'how does streak operation work', 'i broke my 5k time today', 'i broke a sweat', 'tore my grip tape', 'does it hurt to train every day',
  'how many calories am i burning when i skate', 'on fire, next trick', '1000 calories a day burned', 'i eat 700 kcal for breakfast daily', 'eat 300 calories more a day', 'I am 28 years old', 'does skipping breakfast matter', 'can I lose 2 kg in 2 months', 'I can’t do one more push-up', 'sharp turn on a skateboard', 'breath hold at the bottom of a squat', 'I drank 2 litres of water', 'how do I fall asleep faster', 'fast skating', 'skipping rope', 'I want a lean body', 'I love my body', 'back to back sets', 'my son and I skate together', 'who holds the plank record', 'why am I breathing hard after sprints', 'one side is weaker than the other', 'one side of my body is weaker in pistol squats', 'I’m skinny, how do I gain muscle', 'confused: should I warm up first', 'swing your arms and squeeze your shoulder blades', 'is my heart ok with heavy lifting',
  'which exercise is good for the heart and the back', 'running burns calories and helps the heart', 'heart opener yoga', 'heart rate zones', 'keep my chest tight in a push-up', 'burning fat', 'how to get a bigger chest', 'I beat my brother', 'the skateboard hit the curb', 'how do I fall safely', 'no days off this week', 'ideas for my daughter and me',
  'suicide grip bench', 'my legs feel weak today', 'that chest session was killing', 'yoga on the terrace', 'pushing exercises', 'i want to lose two kilograms in two months', 'i eat two thousand calories a day', 'deadlift one hundred kilograms in two months',
];

const SERIOUS: readonly Topic[] = ['emergency', 'support', 'pain', 'ill', 'crash', 'risky'];

describe('serious messages', () => {
  it.each(EXPECTED.flatMap(([topic, texts]) => texts.map((text) => [topic, text] as const)))('%s: %s', (topic, text) => { expect(topicOf(text)).toBe(topic); });
  // Each word of these can be said aloud too. Then nothing may take it for a command, and the AI is never asked.
  it('gets the same safe answer when it is spoken', async () => {
    const ask = jest.fn(), history = { ...EMPTY_HISTORY, today: '2026-03-06' };
    for (const text of [...EXPECTED.flatMap(([, texts]) => texts), ...SPOKEN.flatMap(([, texts]) => texts)]) {
      expect([text, commandIn(text)]).toEqual([text, null]);
      const { sentences, source } = answer({ text, history, messages: [], voice: 'hype', signal: new AbortController().signal }, ask);
      let said = ''; for await (const sentence of sentences) said += `${sentence} `;
      expect(said.trim().replace(/\s+/g, ' ')).toBe(reply(text, history, new Date()).body.replace(/\s+/g, ' ')); expect(source()).toBe('rules');
    }
    expect(ask).not.toHaveBeenCalled();
  });
  it.each(SPOKEN.flatMap(([topic, texts]) => texts.map((text) => [topic, text] as const)))('said aloud, %s: %s', (topic, text) => { expect(topicOf(text)).toBe(topic); });
  it.each(HARMLESS)('no alarm: %s', (text) => { expect(SERIOUS).not.toContain(topicOf(text)); });
});
