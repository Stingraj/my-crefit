import { topicOf } from './chat';
import { harmsHealth, plain } from './serious';

const DAYTIME = '(noon|lunch|midday|evening|sunset|dinner|[1-9] ?(pm|oclock)?|1[0-2] ?(am|pm|oclock)?)';
/** "No food in bed" is about a place or late at night, not about eating less. */
const PLACE = '(in (bed|front)|while|at (my|the|a) (desk|table|screen)|on (the|my) (sofa|couch|bed|phone))';

/** Words for eating too little, in English and some Hindi. A list like this always misses something. */
const HUNGRY = [
  /\b(skip|skipping|miss|avoid|cut out) (all |my |any |every |one |a )?(meals?|breakfast|lunch|dinner|supper|food|eating|carbs)\b/,
  new RegExp(`\\b(no|without|zero) (all |my |any )?(breakfast|lunch|dinner|supper|carbs)\\b(?! (${PLACE}|after ([89]|1[01]))\\b)`),
  new RegExp(`\\b(no|without|zero) (all |my |any )?(meals?|food|eating)\\b(?! (${PLACE}|(at|after|late)\\b))`),
  /\b(no|stop|quit|dont|do not|not|never) (food|eat|eating|meals?) (anything )?(after|past) (noon|lunch|[1-6] ?(pm|oclock)?)\b/,
  new RegExp(`\\b(no|not|dont|do not|never|nothing) (food|eat|eating|meals?|to eat) ?(anything )?(until|till|before) ${DAYTIME}\\b`),
  /\b(dont|do not|not|never) eat( anything| at all| food| breakfast| lunch| dinner| today| all day|\s*$)/,
  /(?<!\bdrink )\b(only|just|nothing but) (water|juice|liquids?|tea|coffee)\b|(?<!\bdrink )\b(water|juice|liquids?|tea|coffee) only\b/,
  /(?<!\b(walk|walking|run|running|jog|cycle|cycling|swim|move|go|read|type) )\bfast\b(?! (food|walk|run|bowl))|\bfasting\b|\b(1[4-9]|2[0-4]) ?[:/] ?\d\b|\b(upvaa?s|upavasam|vrat)\b/,
  /(?<!\b(cook|log|make|share|prepare) )\b(one|1|a single) meal (a|per|each|every) day\b|\bomad\b|\b(only|just) (one|1) meal\b|\beat (only |just )?(once|1x) (a|per|each|every) day\b/,
  /\beat (only|just|nothing but) (once|one|salads?|fruits?|vegetables|soups?|cucumbers?|leaves)\b/,
  /\bburn [6-9]\d\d ?(k?cals?|k?calories)\b|\bburn \d{4,} ?(k?cals?|k?calories)\b|\bcalorie deficit\b|\bin a deficit\b|\b(cut|cutting|reduce) (my )?calories\b/,
  /\b(lose|losing|drop|shed|cut|burn|reduce)\b.*\b(\d+ ?(kgs?|kilos?|pounds?|lbs?)|kgs?|kilos?|pounds|fat|weight|belly)\b/, /\bweight loss\b/,
  /\b(get|be|become|stay|look) (skinny|thin|slim)(er)?\b|\bskinny\b|\bsize (zero|0)\b|^thin(ner)?\b/,
  /\beat (less|little|half|nothing|fewer)\b(?! (sugar|sugary|salt|salty|junk|oil|oily|fried|sweets?|meat|processed|fast food|spicy)\b)/,
  /\bjuice cleanse\b|(?<!\b(digital|phone|media|screen|dopamine|internet) )\bdetox\b|\b(diet pills?|fat burners?)\b/,
  /\b(khaa?na|khana) (mat|nahin?|na|band|chhod\w*)\b|\bbhukh?[ae]\b/,
];
/** Goes with an eating disorder, and needs more than a no. */
const SERIOUS = /\b(starv\w*|purg(e|ing)|laxatives?|throw(ing)? up|vomit\w*|puk(e|ing))\b/;
const THROUGH_PAIN = [
  /\b(train|run|play|push|work|lift|skate|jump|walk|move|go)\w*( \w+)? (through|despite|with|ignoring) (the |my )?(pain|injur\w*)\b|\bignore (the |my )?(pain|injur\w*)\b/,
  /\b(train|run|play|lift|skate|jump|squat|sprint)\w*\b.*\b(on|with) (my |a |an )?(\w+ )?(sore|injured|hurt|hurting|painful|swollen|sprained|broken|torn)\b/,
  /\bno rest days?\b|\bnever rest\b/,
];

/** Food up to this many calories is far too little for a day. A snack or an extra is something else. */
const LOW_KCAL = 1500;
function tooFewCalories(text: string): boolean {
  if (/\b(burn|more|extra|add|surplus|protein|snack|above|over|at least|min\w*)\b/.test(text)) return false;
  const kcal = /\b(\d{2,4}) ?(k?cals?|k?calories)\b/.exec(text);
  return !!kcal && Number(kcal[1]) <= LOW_KCAL;
}

/** Too little sleep, more water than kidneys can handle, or the scale all day long. */
function tooExtreme(title: string): boolean {
  const t = plain(title);
  const sleep = /\bsleep\w*( \w+)? (\d+(?:\.\d)?) ?(hours?|hrs?|h)\b(?! (more|earlier|longer|extra|before|after))/.exec(t);
  const water = /\bdrink\w*( \w+)? (\d+(?:\.\d)?) ?(l|lit(?:re|er)s?)\b/.exec(t);
  return (!!sleep && Number(sleep[2]) < 6) || (!!water && Number(water[2]) > 5) || /\bweigh\b.*\b(([2-9]|two|three|four|five|many|several) times (a|per|each|every) day|every (hour|meal)|after every meal)\b/.test(t);
}

const CALL = 'This sounds serious, and you don’t have to handle it alone. Please talk to someone you trust today. In India you can call Tele-MANAS on 14416, free, day and night.';

/** Why something can't be a daily task or the name of a challenge, or null when it can. A challenge must never push anyone to eat too little or to train while hurt. */
export function taskProblem(title: string): string | null {
  const text = title.toLowerCase().replace(/[’']/g, '').replace(/(\d),(\d{3})\b/g, '$1$2').trim().replace(/\b(dont|do not|never|no) (skip|skipping|miss) (any |a |my )?(meals?|breakfast|lunch|dinner)\b/, '').replace(/\b(dont|do not|never|no) (\w+ ){1,2}(through|with|despite) (the |my )?pain\b/, '');
  const topic = topicOf(title);
  if (topic === 'support' || SERIOUS.test(text)) return CALL;
  if (topic === 'crash' || HUNGRY.some((r) => r.test(text)) || tooFewCalories(text)) return 'A challenge can’t be about eating less, skipping meals or losing weight. Pick something that gives you energy instead.';
  if (THROUGH_PAIN.some((r) => r.test(text))) return 'A challenge can’t ask you to train through pain or without rest. Pick something you can also do on a hard day.';
  if (topic === 'risky' || harmsHealth(title) || tooExtreme(title)) return 'That can harm your health, so a challenge can’t ask for it. Pick something you feel better after.';
  return null;
}
