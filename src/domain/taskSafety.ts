import { topicOf } from './chat';

const HUNGRY = [
  /\b(skip|no|without) (all |my |any )?(meals?|breakfast|lunch|dinner|food|eating|carbs)\b(?! (after|in|at|while|on)\b)/, /\b(only|just|nothing but) (water|juice|liquids?|tea|coffee)\b/, /(?<!\b(walk|walking|run|running|jog|cycle|cycling|swim|move|go|read|type) )\bfast\b(?! (food|walk|run|bowl))|\bfasting\b/,
  /\b(no|stop|quit) (food|eating|meals?) (after|past) (noon|lunch|[1-5] ?(pm|oclock)?)\b/,
  /\b(under|below|less than|max\w*|only|just|at most) \d{2,4} ?(k?cals?|k?calories)\b/, /\b(lose|drop|burn) .*\b(kgs?|kilos?|fat|weight)\b/, /\beat (less|little|half|nothing)\b/,
];

/** Why something can't be a daily task, or null when it can. A challenge must never push anyone to eat too little. */
export function taskProblem(title: string): string | null {
  const text = title.toLowerCase().replace(/[’']/g, '');
  const topic = topicOf(title);
  if (topic === 'support') return 'This sounds serious, and you don’t have to handle it alone. Please talk to someone you trust today. In India you can call Tele-MANAS on 14416, free, day and night.';
  if (topic === 'crash' || HUNGRY.some((r) => r.test(text))) return 'A daily task can’t be about eating less, skipping meals or losing weight. Pick something that gives you energy instead.';
  return null;
}
