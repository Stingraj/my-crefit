import { FITS, type Style } from '@/content/combos';
import { ASK_FIRST, EXPERT, MAINTAIN } from '@/content/expert';
import { onBoard, STANDARD, type Exercise, type Library } from '@/content/library';
import { LEVELS, type BodyPart } from '@/content/path';
import { findWorkout } from '@/content/workouts';
import type { MoveName } from '@/mo/moves';

import { achievements, earnedOnly, nextUp, soFar } from './achievements';
import { currentChallenge } from './challenge';
import { bodyPlan, bodyState, movingMinutes, type BodyState } from './body';
import { clash, comboDraft, danger, ideas, knows, partsIn, sameParts, whyNot, type Idea } from './combos';
import { countAnswer, countIn, lastDays } from './counted';
import { describeDay, weekOf, weekStreak } from './dates';
import { bestOf, describeRule, formatAmount, formatBest } from './evidence';
import { addUp, asMeal, ideaPrice, latestWeight, missingForTarget, trainingFood } from './food';
import { attempt, formatMark, heldText } from './officialRecords';
import { outdoorRecords, tripsOf, type OutdoorRecord } from './outings';
import { foodToday } from './shopping';
import { bedtimeFor, cyclesOf, QUALITIES, readiness, sayLength, sayTime, sleepMinutes, sleepWeek } from './sleep';
import { harmsHealth, hitTheHead, isAboutAChild, partsNamed, plain, RISKY, seriousIn, wantsToPrevent } from './serious';
import { partName, sorePlaces } from './sore';
import { allProgress, decide, neglected, trainedDays, type History } from './today';
import { allowed, buildWorkout, planKcal, targetFor, tooHard, weekPlan } from './workouts';

/** Something to tap below an answer. */
export type Card =
  | { kind: 'today' } | { kind: 'workout'; id: string } | { kind: 'week'; ids: string[] } | { kind: 'exercise'; id: string }
  | { kind: 'food'; ids: string[]; /** One for each id, or one serving. */ servings?: number[] } | { kind: 'sleep' } | { kind: 'water' } | { kind: 'progress' } | { kind: 'runs' } | { kind: 'check' } | { kind: 'profile' }
  | { kind: 'challenge'; id: string | null } | { kind: 'achievements' } | { kind: 'reminders' }
  | { kind: 'ideas'; ideas: { id: string | null; title: string; style: Style; parts: string[] }[] } | { kind: 'records' } | { kind: 'body' } | { kind: 'source'; id: string };

export type Topic = 'emergency' | 'support' | 'pain' | 'ill' | 'crash' | 'risky' | 'reminder' | 'count' | 'well' | 'low' | 'challenge' | 'achievement' | 'combine' | 'official' | 'body' | 'tips' | 'time' | 'bedtime' | 'sleep' | 'food' | 'protein' | 'water' | 'weight' | 'record' | 'howto' | 'week' | 'waiting' | 'yoga' | 'motivation' | 'streak' | 'today' | 'hello' | 'thanks' | 'who' | 'unknown';
export type ChatReply = { topic: Topic; body: string; card: Card | null; mood: 'happy' | 'joy' | 'sleepy' | 'focus' | 'worried' | 'proud'; move: MoveName };

export const STARTERS = ['What should I train today?', 'Give me a combo idea', 'Is my whole body covered?', 'I only have 10 minutes', 'What should I eat?', 'My next record attempt', 'How many sets should I do?', 'How did I sleep?', 'I feel tired', 'Suggest some yoga', 'Plan my week', 'Show my records', 'Give me a challenge', 'How much water?'];

/** "Push-ups" and "push up" are the same thing. */
const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
const OTHER_NAMES: [string, string][] = [
  ['juggl', 'bal-juggle'],
  ['plank', 'core-1'], ['bicepcurl', 'str-curl'], ['dumbbellrow', 'str-row'], ['shoulderpress', 'str-press'], ['jumprope', 'bal-rope'], ['skipping', 'bal-rope'], ['farmerswalk', 'str-carry'],
  ['catcow', 'mob-cat-cow'], ['childpose', 'mob-child-pose'], ['warrior1', 'yoga-warrior-one'], ['warrior2', 'yoga-warrior-two'], ['warriorpose2', 'yoga-warrior-two'], ['virabhadrasana2', 'yoga-warrior-two'],
  ['savasana', 'yoga-rest'], ['corpsepose', 'yoga-rest'], ['sunsalutation', 'yoga-sun'], ['warriorpose', 'yoga-warrior-one'], ['virabhadrasana', 'yoga-warrior-one'], ['downwardfacingdog', 'mob-down-dog'], ['downdog', 'mob-down-dog'],
];
const NAMES = new WeakMap<Library, [string, string][]>();
/** Every name in the library, the user's own exercises too. */
function namesIn(library: Library): [string, string][] {
  let names = NAMES.get(library);
  if (!names) NAMES.set(library, names = [...library.all.map((e): [string, string] => [squash(e.title), e.id]), ...library.all.flatMap((e): [string, string][] => (e.asana ? [[squash(e.asana), e.id]] : [])), ...OTHER_NAMES]);
  return names;
}
const LADDER_WORDS: [RegExp, string][] = [
  [/\bchin ?-?ups?\b/, 'pull'], [/\bhand ?stands?\b/, 'handstand'], [/\b(run|running|jog|jogging)\b/, 'engine'],
  [/\b(ollie|skateboard|skating)\b/, 'skateboard'], [/\b(katana|sword)\b/, 'katana'],
];
const WORDS: [RegExp, string][] = [[/\bcurls?\b/, 'str-curl'], [/\bdips?\b/, 'cal-dip'], [/\brows?\b/, 'str-row']];

/** The exercise a message names. "Handstand" or "run" is the step they are on, because no step has that name. */
export function exerciseIn(text: string, h: Pick<History, 'checks' | 'sets' | 'library'>): Exercise | null {
  // A name counts only where a word begins: "interesting poses" isn't the resting pose.
  const words = text.toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9]+/);
  const starts = words.map((_, i) => words.slice(0, i).join('').length);
  const flat = words.join('');
  const named = namesIn(h.library).filter(([name]) => name.length > 4 && starts.some((at) => flat.startsWith(name, at))).sort((a, b) => b[0].length - a[0].length)[0];
  const lower = text.toLowerCase();
  const ladder = LADDER_WORDS.find(([r]) => r.test(lower))?.[1];
  const step = named ? h.library.find(named[1]) : null;
  if (step) return step;
  if (ladder) { const p = allProgress(h)[ladder as keyof ReturnType<typeof allProgress>]; return h.library.find(p.ladder.steps[p.current].id); }
  const word = WORDS.find(([r]) => r.test(lower))?.[1];
  return word ? h.library.find(word) : null;
}

/** All exercises a message names, in its own order. The longest name wins where two overlap. */
function exercisesIn(text: string, library: Library): string[] {
  const words = text.toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9]+/), flat = words.join('');
  const starts = words.map((_, i) => words.slice(0, i).join('').length);
  const found: { at: number; end: number; id: string }[] = [];
  for (const [name, id] of [...namesIn(library)].sort((a, b) => b[0].length - a[0].length)) {
    if (name.length <= 4 || library.find(id)?.parts) continue;
    for (const at of starts) if (flat.startsWith(name, at) && !found.some((f) => at < f.end && f.at < at + name.length)) found.push({ at, end: at + name.length, id });
  }
  return [...new Set(found.sort((a, b) => a.at - b.at).map((f) => f.id))];
}

/** A sore muscle is normal after training. A sore joint isn't. */
const JOINTS: readonly BodyPart[] = ['wrist', 'elbow', 'knee', 'ankle'];

const HOWTO = /\b(how|teach|explain|show me|form|technique|kaise)\b.*\b(do|to|does|is|a|an|the|my|kare\w*)\b/;
const YOGA = /\b(yoga|yogasanas?|asanas?|pranayam\w*|meditat\w*|breathing exercises?)\b/;
/** Yoga is only mentioned: the question is about food, water or records, or the answer should be anything but yoga. */
const NOT_YOGA = /\b(eat|eating|foods?|meals?|snacks?|breakfast|lunch|dinner|protein|water|drink\w*|hydrat\w*|calories?|kcal|streak|records?)\b|\b(dont|do not) (want|like|feel like)( to)?( do)?( any)? yoga\b|\b(no|not|hate|instead of) yoga\b(?! mat)/;

/** The whole message is an answer to “How are you?”. */
const FEELING = (words: string) => new RegExp(`^\\W*(?:(?:yeah|yes|oh|well|hey|hi|mo|im|i am|i feel|feeling|doing|its|it was|been|ive been|today|all|just|a|bit|little|quite|pretty|really|very|so|kind of|not|too)\\W+)*(?:${words})(?:\\W+(?:today|actually|thanks|thank you|and you|you|right now|now|mo|really|day|how about|how are|about))*\\W*$`);
const WELL = FEELING('good|great|fine|well|amazing|awesome|fantastic|wonderful|happy|excited|alright|energetic|strong|bad');
const LOW = FEELING('good|great|well|happy|bad|low|down|meh|so so|sad|rough|terrible|awful|horrible|lonely|anxious|stressed|upset|frustrated|overwhelmed');
/** “Not bad” is good and “not great” isn't. */
const feelsWell = (t: string) => WELL.test(t) && /\bnot\b/.test(t) === /\bbad\b/.test(t);
const feelsLow = (t: string) => LOW.test(t) && !feelsWell(t);
const OFFICIAL = /\b(national|world|guinness|official|limca|india book|asia book) (book of )?records?\b|\brecord (attempts?|book)\b|\bguinness\b|\bbreak(ing)? (a|an|the|another) (\w+ ){0,3}record\b/;
/** Food and sleep around an attempt are still about food and sleep. */
const DAILY = /\b(eat|eating|foods?|meals?|breakfast|lunch|dinner|snacks?|protein|water|drink\w*|hydrat\w*|sleep|slept|bed ?time)\b/;
/** It happened, so this is news and not a question. */
const DID_IT = /\b(i|ive|we|weve|have|just) (\w+ ){0,2}(broke|broken|set|smashed)\b/;
const BODY = /\b(whole|full|entire|complete) body\b|\ball over (the|my) body\b|\b(am i|is my \w+|are my \w+) balanced\b|\bmaintain\w* (\w+ ){0,3}(body|strength|muscles?|fitness|shape|gains|endurance|health|level|physique|everything|it|what)\b|\bmaintain\w*\W*$|\bmaintenance\b|\bkeep (my |the )?(body|strength|muscles?|fitness|shape|gains)\b|\bstay (in shape|fit|strong)\b|\bweakest\b|\bweak (areas?|spots?|points?|links?)\b/;
/** "What can I combine with eggs?" is about dinner. */
const EDIBLE = /\b(rice|da+ls?|eggs?|rotis?|chapatis?|chicken|fish|paneer|curd|milk|oats|idlis?|dosas?|sambar|bananas?|fruits?|nuts|sprouts|chana|chickpeas|vegetables?|veg|bread|whey|ingredients?|kitchen|fridge)\b/;
const COMBINE = /\b(combin\w*|combos?|at the same time|creative|(?<!\bno )ideas?(?! (how|what|when|why|where|if)\b)|something (new|else|different|fun|crazy)|surprise me|challenge me|new tricks?)\b/;
const JOINED = /\b(while|and|with|plus)\b|\+/;
/** Two things named together, such as "skating while juggling", unless the question is how much of each was done. */
const isPair = (t: string) => partsIn(t).length > 1 && (JOINED.test(t) || (/\b(on|in)\b/.test(t) && (!clash(partsIn(t)) || partsIn(t).includes('ride-easy')))) && !/\bhow (much|many|far|long|often)\b|\b(records?|best|today|plan|yesterday)\b|\bi (did|ran|trained|finished|completed)\b/.test(t);
/** How much you did yourself is in your records, not in a study. */
const OWN_PAST = /\bhow (much|many|often|long)\b.*\b(did i|have i|i did|ive done)\b/;
const expertIn = (t: string) => (OWN_PAST.test(t) ? null : EXPERT.find((e) => e.match.test(t)) ?? null);

/** What a message is about. Safety is checked first, whatever else the message says. */
export function topicOf(text: string, library: Library = STANDARD): Topic {
  const t = ` ${text.toLowerCase().replace(/[’']/g, '')} `;
  const is = (r: RegExp) => r.test(t);
  const serious = seriousIn(text);
  if (serious) return serious;
  if (wantsToPrevent(text)) return 'tips';
  if (is(OFFICIAL) && !is(DAILY)) return 'official';
  if (feelsWell(t)) return 'well';
  if (feelsLow(t)) return 'low';
  // The day doesn't matter here, only whether something is to be counted.
  const counted = countIn(text, '2000-01-01');
  if (counted && countAnswer(counted, { library, sets: [], sessions: [] })) return 'count';
  // “Remind me how to do a push-up” is a question about push-ups.
  if (is(/\bremind(er|ers|ing)?\b(?! me (how|what|which|who|when|where|why|of|about)\b)|\bnotif(y|ication|ications)\b|\balarm\b/)) return 'reminder';
  if (is(/\bchallenges?\b/)) return 'challenge';
  if (is(/\b(achievements?|badges?|awards?|troph(y|ies)|medals?|wardrobe|outfits?)\b/)) return 'achievement';
  if (is(YOGA) && !is(NOT_YOGA)) {
    const named = exerciseIn(text, { checks: [], sets: [], library });
    return named && (named.asana || (is(HOWTO) && !is(/\byoga (for|before|after|and|or)\b/))) ? 'howto' : 'yoga';
  }
  if (is(/\b(when|what time|kab)\b.*\b(sleep|bed)\b|\bbed ?time\b/)) return 'bedtime';
  if (is(/\b(\d+|ten|five|fifteen|twenty)\s*-?\s*(mins?|minutes?)\b|\b(no|not much|short on|less|little) time\b|\bbusy\b|\bin a hurry\b/)) return 'time';
  if (is(/\b(sleep|slept|tired|exhausted|sleepy|insomnia|rested|neend|thak\w*|nap)\b/)) return 'sleep';
  if (is(/\bprotein\b/)) return 'protein';
  if (is(/\b(water|drink|hydrat\w*|thirsty|pani|paani)\b/)) return 'water';
  if (is(/\b(eat|eating|food|foods|meal|meals|breakfast|lunch|dinner|snack|snacks|hungry|calorie\w*|kcal|diet|recipe|cook|khana|khau|khaun)\b/)) return 'food';
  if (is(/\b(weight|weigh|bmi|lose (fat|\d+)|kilos?)\b/)) return 'weight';
  if (is(COMBINE) && is(EDIBLE)) return 'food';
  if (expertIn(t)) return 'tips';
  if (is(BODY)) return 'body';
  if (is(COMBINE) || isPair(t)) return 'combine';
  if (is(RUN_BEST)) return 'record';
  if (is(/\b(record|records|best|pr|prs|personal best|progress|level|levels|improv\w*)\b/)) return 'record';
  if (is(/\b(neglect\w*|forgot(ten)?|skipped|left out|long time|(have ?nt|have not|didnt) (train|do|practi[sc]e)\w*)\b/)) return 'waiting';
  if (is(/\b(week|weekly|schedule|routine)\b/)) return 'week';
  if (is(HOWTO) && exerciseIn(text, { checks: [], sets: [], library })) return 'howto';
  if (is(/\bstreak\b/)) return 'streak';
  if (is(/\b(motivat\w*|lazy|dont feel like|dont want to|stuck in (my )?life|give up|quit|bored|sad|stress\w*|discipline)\b/)) return 'motivation';
  if (is(/\b(today|train|training|workout|work out|exercise|exercises|gym|what should i do|start|aaj|kya karu)\b/)) return 'today';
  if (exerciseIn(text, { checks: [], sets: [], library })) return 'howto';
  if (is(/\b(thanks|thank you|thx|great|nice|awesome|cool|shukriya)\b/)) return 'thanks';
  if (is(/\b(who are you|your name|are you (an )?ai|are you real|robot|chatgpt)\b/)) return 'who';
  if (is(/\b(hi|hii+|hello|hey|namaste|good (morning|evening|afternoon|night)|yo)\b/)) return 'hello';
  return 'unknown';
}

/** Messages with a fixed safe answer. They never go to the AI. */
const PRIVATE: readonly Topic[] = ['emergency', 'support', 'pain', 'ill', 'crash'];
export const staysPrivate = (text: string, library: Library = STANDARD) => PRIVATE.includes(topicOf(text, library));

/** Topics where a wrong detail could hurt someone or be made up. The rules answer these, also when AI answers are on. */
const FIXED: readonly Topic[] = ['risky', 'combine', 'official', 'tips'];
export const keepsToRules = (text: string, library: Library = STANDARD) => [...PRIVATE, ...FIXED].includes(topicOf(text, library));

/** The last messages the AI may read: without private ones, without greetings (the answer has your name in it), without challenges (the answer lists tasks you wrote), and without the answers to them. */
export function shareable<M extends { role: 'user' | 'coach'; body: string }>(messages: readonly M[], library: Library = STANDARD): M[] {
  let hidden = false;
  return messages.filter((m) => { if (m.role === 'user') hidden = [...PRIVATE, 'hello', 'challenge'].includes(topicOf(m.body, library)); return !hidden; }).slice(-6);
}

const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const minutesIn = (text: string) => { const words: Record<string, number> = { five: 5, ten: 10, fifteen: 15, twenty: 20 }; const m = /(\d+|ten|five|fifteen|twenty)\s*-?\s*(?:mins?|minutes?)/i.exec(text); return m ? (words[m[1]!.toLowerCase()] ?? Number(m[1])) : null; };

/** Asks for a best run, such as "my fastest 5k", "longest run" or "running records". */
const FAR = '(1|5|10|one|five|ten) ?k(m|ilomet\\w+)?';
const RUN_BEST = new RegExp(`\\b(fastest|quickest|longest|furthest|farthest) (runs?|kilomet\\w+|${FAR})\\b|\\b(best|records?|pb|pr) ((time|for|in|on|over|the|a|my) )*(runs?|running|${FAR})\\b(?! (shoe|app|music|plan|gear|watch))|\\b(running|${FAR}) (best|record|pb|pr|time)s?\\b`);
const runRecords = (h: History) => outdoorRecords('run', tripsOf('run', h), h.checks);

function recordLine(step: Exercise, h: History): string | null {
  const best = bestOf(step, h.sets);
  return best ? `${step.title}: ${formatBest(step, best)}, ${describeDay(best.day, h.today)}` : null;
}

/** What to go for after a record. Never less than the best, and nothing at all for what has to rest. */
function nextAim(step: Exercise, h: History): string {
  const why = allowed(step, h), best = bestOf(step, h.sets)!.amount, target = targetFor(step, h);
  if (why) return `It ${why}, so leave it for now. The record stays.`;
  if (target > best) return `Next time aim for ${formatAmount(step, target)} a set, and add one more when it still looks clean.`;
  if (step.measure === 'distance') return 'Keep most of your training shorter and easier than that, and go further in small steps.';
  return `To beat it, try ${formatAmount(step, best + (step.measure === 'hold' ? 5 : 1))} in one set on a day when you feel fresh.`;
}

/** An answer from fixed rules. Every number in it is a saved record, a setting or part of a rule. */
export function reply(text: string, h: History, now: Date): ChatReply {
  const topic = topicOf(text, h.library);
  const { profile, today } = h;
  const night = h.nights.find((n) => n.day === today);
  const say = (body: string, card: Card | null = null, mood: ChatReply['mood'] = 'happy', move: MoveName = 'idle'): ChatReply => ({ topic, body, card, mood, move });

  switch (topic) {
    case 'emergency':
      return say('Stop training now and sit down. Chest pain, trouble breathing, fainting, sudden weakness or heavy bleeding can be serious. Call 112 or get someone to take you to a hospital now, even if it gets better.', null, 'worried', 'think');
    case 'support':
      return say('I’m glad you told me. This matters more than any workout, and you don’t have to handle it alone. Please talk to someone you trust today. In India you can call Tele-MANAS on 14416, free, day and night. If you’re in danger right now, call 112.', null, 'worried', 'sit');

    case 'pain': {
      if (hitTheHead(text)) return say('After a blow to the head, stop for today and don’t train again until a doctor says it’s fine. Call 112 or go to a hospital now if you feel sick, sleepy or confused, if your head hurts more and more, or if you were unconscious. Don’t stay alone for the first day.', null, 'worried', 'sit');
      const named = partsNamed(text), unmarked = named.filter((part) => !profile.pain_areas.includes(part)), parts = unmarked.length ? unmarked : named;
      const joint = named.some((part) => JOINTS.includes(part)), names = list(parts.map(partName)), them = parts.length > 1 ? 'them' : 'it';
      if (!joint && /\bsore(ness)?\b/i.test(text) && !/\b(pain|hurts?|injur|swollen|sharp|dard)/i.test(text)) {
        return say('Sore muscles a day or two after training are normal. Move lightly, drink, eat enough and sleep. If it’s sharp, in a joint, or lasts more than a few days, that’s pain and not soreness. Then rest it and see a doctor.', { kind: 'workout', id: 'desk' }, 'worried', 'think');
      }
      if (named.length && !unmarked.length) return say(`Your ${names} ${parts.length > 1 ? 'are' : 'is'} marked as painful, so I leave out everything that loads ${them}. If it gets worse, swells, or lasts more than two weeks, see a doctor or physiotherapist.`, { kind: 'today' }, 'worried', 'think');
      return say(`Don’t train through pain. ${parts.length ? `Mark your ${names} in your profile and I’ll leave out everything that loads ${them}.` : 'Mark where it hurts in your profile and I’ll leave out everything that loads it.'} If it’s strong, swollen, or doesn’t get better in a few days, see a doctor or physiotherapist.`, { kind: 'profile' }, 'worried', 'think');
    }

    case 'ill':
      if (isAboutAChild(text)) return say('My plans aren’t made for a body that young, so I don’t make one here. From the age of 5, about an hour of moving a day is good: running, climbing, ball games, swimming. Food and weight are for a doctor who knows the child, never for a diet.', null, 'happy', 'idle');
      return say('I’m not a doctor, so please ask one before you train with an illness, a pregnancy, an operation or medicine. With a fever or an infection, rest until you’ve felt well again for a day or two. If a doctor limits your exercise, say so in your profile under Pain and health. Then I only plan light work.', { kind: 'profile' }, 'worried', 'sit');
    case 'crash':
      return say('I won’t plan that. Eating or drinking very little, or losing weight that fast, costs you muscle and energy, and it can make you ill. Eat regular meals and go slowly. A doctor or dietitian can help you find a safe pace. If food worries you a lot, you can call Tele-MANAS on 14416, free, day and night.', null, 'worried', 'sit');

    case 'risky': {
      const t = plain(text);
      return say(RISKY.bars.test(t) ? 'Keep both hands on the bars and your eyes on the road. For balance, practise standing on one leg or on a board that can’t roll.'
        : RISKY.weight.test(t) ? 'Not with a weight in your hands. You can’t catch yourself when you trip. Lift standing still, and run or skate with free hands.'
          : RISKY.without.test(t) ? 'I won’t coach that one. Going without sleep or air, or eating as much as you can, harms your body long before it’s a record. Pick a mark in strength, skill or endurance, and I’ll plan it with you.'
          : 'I won’t plan that one. With sharp or burning things, alcohol, traffic, heights, closed eyes or no helmet, a small slip can become a serious injury. Practise the same move with soft balls or a light wooden staff, on flat, empty ground, and wear a helmet on a board.', null, 'worried', 'think');
    }

    case 'count': {
      const answer = countAnswer(countIn(text, today)!, h)!;
      return say(answer.body, answer.exercise ? { kind: 'exercise', id: answer.exercise } : { kind: 'progress' }, 'proud', 'point');
    }

    case 'well': {
      const advice = decide(h);
      return advice.kind === 'train' && advice.plan.length ? say(`That’s good to hear! I have about ${advice.minutes} minutes ready for you today: ${advice.title.toLowerCase()}. Or we just talk.`, { kind: 'today' }, 'joy', 'cheer')
        : say(`That’s good to hear! ${advice.message}`, advice.kind === 'check' ? { kind: 'check' } : null, 'joy', 'cheer');
    }
    case 'low':
      return say('I’m sorry it’s one of those days. You don’t have to do much. Five quiet minutes of breathing or a short walk is enough, and resting is fine too. If it stays heavy, talk to someone you trust.', { kind: 'workout', id: 'yoga-breath' }, 'worried', 'sit');

    case 'reminder':
      return say('I can remind you on your phone to train, drink water, go to bed or finish your challenge. Pick what helps. I stay quiet when it’s already done.', { kind: 'reminders' }, 'happy', 'point');

    case 'challenge': {
      const running = currentChallenge(h.challenges, h);
      if (!running) return say('Pick a few small things and do them every day. Start with 7 days if it’s your first one. What you save here ticks itself.', { kind: 'challenge', id: null }, 'focus', 'flex');
      const { challenge, state } = running;
      const left = state.tasks.filter((t) => !t.done).map((t) => t.title);
      const at = `You’re on day ${state.number} of ${challenge.days}.`;
      return state.status === 'soon' ? say(`Your challenge starts tomorrow, for ${challenge.days} days. Sleep well tonight.`, { kind: 'challenge', id: challenge.id }, 'happy', 'wave')
        : say(left.length ? `${at} Left for today:\n${left.map((t) => `• ${t}`).join('\n')}` : `${at} Today is complete. Well done.`, { kind: 'challenge', id: challenge.id }, left.length ? 'focus' : 'joy', left.length ? 'point' : 'cheer');
    }

    case 'achievement': {
      const all = achievements(h);
      const got = earnedOnly(all).length;
      const next = nextUp(all, 2);
      return say(`You’ve earned ${got} of ${all.length} achievements.${next.length ? ` Next up:\n${next.map((a) => `• ${a.title}: ${soFar(a)}`).join('\n')}` : ''}`, { kind: 'achievements' }, got ? 'proud' : 'focus', got ? 'flex' : 'point');
    }

    case 'combine': {
      const pairs = partsIn(text), all = exercisesIn(text, h.library);
      // Two halves that can go together, or else whatever is named.
      const parts = pairs.length > 1 || all.length < 2 ? pairs : all;
      const again = /\b(another|other|else|more|different|new)\b/i.test(text);
      const card = (all: readonly (Pick<Idea, 'id' | 'title' | 'style' | 'parts'>)[]): Card => ({ kind: 'ideas', ideas: all.map(({ id, title, style, parts: p }) => ({ id, title, style, parts: p })) });
      const some = (part: string | null) => ideas(h, again ? 1 + (Math.floor(now.getTime() / 60_000) % 997) : 0, 3, part);
      const offer = (found: Idea[], first: string) => (found.length ? say(`${first}\n${found.map((i) => `• ${i.title}. ${i.why}`).join('\n')}`, card(found), 'joy', found[0]!.move)
        : say('With what hurts right now, I have no combination that is good for you. Let it settle first.', null, 'worried', 'sit'));
      if (parts.length > 1) {
        const pair = parts.slice(0, 3), no = clash(pair, h.library), row = !!no || !pair.every((id) => FITS[id]);
        // "Running and cycling" doesn't ask for both at once.
        const asked = !!no && (!/\b(and|plus)\b|\+/i.test(text) || /\b(while|with|same time|can i)\b/i.test(text)), risk = asked ? danger(pair, h.library) : null;
        const ready = h.library.all.find((e) => e.parts && !e.deleted && e.style === (row ? 'row' : 'together') && sameParts(e.parts, pair));
        const steps = pair.map((id) => h.library.find(id)!);
        const blocked = [...(ready ? [ready] : []), ...steps].map((e) => ({ e, why: allowed(e, h) })).find((x) => x.why);
        if (blocked) return offer(ideas(h), risk ? `Not at the same time. ${risk} Try one of these instead:` : `Not now: ${blocked.e.title.toLowerCase()} ${blocked.why}. Try one of these instead:`);
        const draft = comboDraft(row ? 'row' : 'together', pair, h), whole = ready ? null : whyNot(draft.style, pair, h);
        if (whole) return offer(ideas(h), `Not now: ${draft.title.toLowerCase()} ${whole}. Try one of these instead:`);
        // Hands get busy only once the records show that the board is safe ground.
        const board = row ? [] : steps.filter((e) => onBoard(e) && !knows(e, h));
        const first = board.length ? `First learn ${list(board.map((e) => e.title.toLowerCase()))} on its own, with nothing in your hands. ` : '';
        if (ready) return say([`${first}${ready.title}. ${ready.setup ?? ''}`.trim(), ready.easier ? `Start the easy way: ${ready.easier.charAt(0).toLowerCase()}${ready.easier.slice(1)}` : '', ready.caution ?? ''].filter(Boolean).join('\n'), { kind: 'exercise', id: ready.id }, 'joy', ready.move);
        const care = !row && steps.some((e) => e.needs === 'skateboard') ? ' Wear a helmet and wrist guards, and choose flat, empty ground.' : '';
        return say(asked ? `Not at the same time. ${no} Do it in a row instead. ${draft.how}` : row ? `Do them in a row, without a break. ${draft.how}` : `${first}${draft.title}: that has no page yet, so make it yours. ${draft.how}${first ? '' : ' Get safe in each part on its own first.'}${care}`, card([{ id: null, ...draft }]), 'joy', draft.move);
      }
      const named = parts[0] ?? exerciseIn(text, h)?.id ?? null;
      const mine = some(named);
      if (named && !mine.length) return offer(some(null), `I have no ready idea with ${h.library.find(named)!.title.toLowerCase()} for you now. You can put it in a combo of your own, or try one of these:`);
      return offer(mine, named ? `Some ideas with ${h.library.find(named)!.title.toLowerCase()}:` : 'Some ideas for you:');
    }

    case 'official': {
      const said = text.toLowerCase().replace(/[’']/g, '');
      if (DID_IT.test(said) && !/\b(how|do i|can i|should i|want|will|going to)\b/.test(said)) return say('Congratulations! That deserves a place in your record book. Add it with the mark and the day. If it was a goal there, open it and tap “I broke it”.', { kind: 'records' }, 'proud', 'cheer');
      const goals = h.official.filter((r) => r.status === 'goal').map((r) => ({ r, a: attempt(r, h) }));
      // A day that has passed comes first, because I want to know how it went. Then the next one.
      const next = goals.sort((x, y) => Number(y.a.phase === 'after') - Number(x.a.phase === 'after') || (x.a.days ?? Infinity) - (y.a.days ?? Infinity))[0];
      const held = heldText(h.official);
      // Someone else's record, not their own next one.
      const asksForMark = /\b(what|whats|who|whos|which|current|latest|how (many|much|long|fast|far))\b/i.test(text) && !/\bmy\b/i.test(text);
      if (!next || asksForMark) return say(`${held ? `${held} That’s something. ` : ''}I can’t look up current records, so ask the organisation that keeps them. Save the mark you want to beat in your record book, and I’ll coach you there.`, { kind: 'records' }, held ? 'proud' : 'focus', 'flex');
      const { r, a } = next;
      const when = a.days !== null && a.days > 0 ? `Your attempt is in ${a.days} ${a.days === 1 ? 'day' : 'days'}. ` : '';
      return say(`${held ? `${held} ` : ''}${r.title}: the mark you saved is ${formatMark(r.unit, r.value)}. ${a.standing ? `${a.standing} ` : ''}${when}${a.stop ?? a.advice}`, { kind: 'records' }, a.stop ? 'worried' : 'focus', a.stop ? 'think' : 'flex');
    }

    case 'body': {
      const rows = bodyState(h);
      const keep = /\b(maintain|keep|stay)\w*/i.test(text) ? `${MAINTAIN.text} That’s from ${MAINTAIN.source}.${profile.medical_flag ? ` ${ASK_FIRST}` : ''}` : '';
      if (rows.every((r) => !r.last)) return say([keep, 'Nothing is recorded yet, so I can’t say what your body gets enough of. Do one session, and the picture starts to fill in.'].filter(Boolean).join('\n'), { kind: 'body' }, 'focus', 'point');
      const lines = (['Growing', 'Kept', 'Due', 'Fading', 'Not started', 'Resting'] as BodyState[]).flatMap((state) => { const names = rows.filter((r) => r.state === state).map((r) => r.title.toLowerCase()); return names.length ? [`• ${state}: ${list(names)}`] : []; });
      const { plan, minutes } = bodyPlan(h);
      return say([keep, 'Your last seven days:', ...lines, plan.length ? `I can make you a session for what’s missing. It takes about ${minutes} minutes.` : 'Nothing is missing that I’d train today.'].filter(Boolean).join('\n'), { kind: 'body' }, 'focus', 'reach');
    }

    case 'tips': {
      const found = expertIn(` ${text.toLowerCase().replace(/[’']/g, '')} `) ?? EXPERT.find((e) => e.id === 'injuries')!;
      return say(`${found.answer}${profile.medical_flag ? ` ${ASK_FIRST}` : ''}\nSource: ${found.source}.`, { kind: 'source', id: found.id }, 'focus', 'point');
    }

    case 'time': {
      const minutes = minutesIn(text);
      const advice = decide(h);
      if (minutes && minutes >= 25 && advice.kind === 'train' && advice.minutes <= minutes) return say(`${minutes} minutes is enough for today’s plan. It takes about ${advice.minutes}.`, { kind: 'today' }, 'focus', 'flex');
      const id = minutes && minutes <= 7 ? 'morning' : 'quick-10';
      const built = buildWorkout(findWorkout(id)!, h);
      return built.plan.length ? say(`A short session still counts. ${findWorkout(id)!.title} takes about ${built.minutes} minutes and needs no equipment.`, { kind: 'workout', id }, 'joy', 'jumpingJack')
        : say('With what hurts right now, rest is the better plan. A slow walk is fine if it feels good.', null, 'worried', 'think');
    }

    case 'yoga': {
      const minutes = minutesIn(text);
      // A cobra in a mobility workout is not a yoga session. Breathing is yoga, but no reason to move on to harder poses.
      const done = h.sets.filter((s) => h.library.find(s.step_id)?.category === 'yoga');
      const days = [...new Set(done.map((s) => s.day))];
      const moved = done.some((s) => !h.library.find(s.step_id)!.restful);
      const week = weekOf(today).filter((d) => days.includes(d)).length;
      const asked = (minutes && minutes <= 7) || /pranayam|breath|meditat|calm/i.test(text) ? 'yoga-breath' : /evening|night|\bbed|sleep|relax|slow/i.test(text) ? 'yoga-evening'
        : /strong|strength|hard|power/i.test(text) ? 'yoga-strong' : moved || /morning|\bsun\b/i.test(text) ? 'yoga-sun' : 'yoga-first';
      const fits = asked === 'yoga-strong' ? !profile.medical_flag : asked !== 'yoga-sun' || buildWorkout(findWorkout(asked)!, h).plan.some((p) => p.step_id === 'yoga-sun');
      const id = fits ? asked : 'yoga-first';
      const def = findWorkout(id)!;
      const { minutes: takes, left } = buildWorkout(def, h);
      return say(`${week ? `You did yoga on ${week} ${week === 1 ? 'day' : 'days'} this week. ` : /\bdid i\b|\bhave i\b|\bhow (many|often)\b/i.test(text) ? 'There is no yoga in your records this week. ' : ''}${def.title} takes about ${takes} minutes. ${def.about}${left.length ? ` I left out ${list(left.map((l) => l.title.toLowerCase()))} for you.` : ''} If you’re pregnant or have a health condition, ask your doctor first.`, { kind: 'workout', id }, 'happy', def.move);
    }

    case 'bedtime': {
      const bed = bedtimeFor(profile.wake_time, profile.sleep_goal_min);
      return say(`Be in bed by ${sayTime(bed)}. You want to wake up at ${sayTime(profile.wake_time)} after ${sayLength(profile.sleep_goal_min)} of sleep, and I added 15 minutes to fall asleep.`, { kind: 'sleep' }, 'sleepy', 'sleep');
    }

    case 'sleep': {
      const tired = /tired|exhausted|sleepy|thak/i.test(text);
      if (!night) return say(tired ? 'Tell me how you slept last night, and I’ll adjust today’s training. If you’re worn out, a rest day is fine too.' : 'You haven’t logged last night yet. It takes ten seconds, and it sets how hard today should be.', { kind: 'sleep' }, 'sleepy', 'sit');
      const length = sleepMinutes(night.bed_time, night.wake_time);
      const level = readiness(night);
      const week = sleepWeek(h.nights, today, profile.sleep_goal_min);
      const feel = `You slept ${sayLength(length)}, about ${cyclesOf(length)} sleep cycles, and it felt ${QUALITIES[night.quality - 1]!.label.toLowerCase()}.`;
      const next = level === 'light' ? 'Today should be light: one set less for each exercise. Go to bed earlier tonight.' : level === 'strong' ? (profile.medical_flag || profile.pain_areas.length || decide(h).kind !== 'train' ? 'That’s a good night.' : 'That’s a good night. Today is a good day to go for a record.') : 'That’s fine for a normal session.';
      const average = week.nights.length >= 3 ? ` Your average this week is ${sayLength(week.average!)}.` : '';
      return say(`${feel} ${next}${average}`, { kind: 'sleep' }, level === 'light' ? 'sleepy' : 'happy', level === 'light' ? 'sit' : 'reach');
    }

    case 'protein':
    case 'food': {
      const kg = latestWeight(h.weights);
      const { day, planned, target, left, logged, book } = foodToday(h);
      const eaten = addUp(logged);
      if (topic === 'protein') {
        const ids = trainingFood(profile, today, 'after', 3, book).map((x) => x.id);
        const have = `You’ve logged ${Math.round(eaten.protein)} g of protein today.`;
        return target ? say(`${have} Your target is about ${target.protein} g. ${eaten.protein >= target.protein ? 'You’re there, well done.' : 'These would help:'}`, eaten.protein >= target.protein ? null : { kind: 'food', ids }, 'happy', 'eat')
          : say(`${have} I can work out a target when I know your ${list(missingForTarget(profile, kg))}. These are good sources that fit your diet:`, { kind: 'food', ids }, 'happy', 'eat');
      }
      const advice = decide(h);
      if (/\b(before|pre)\b/i.test(text)) return say('About an hour before training, eat something small with quick energy. Keep it low in fat so it sits well.', { kind: 'food', ids: trainingFood(profile, today, 'before', 3, book).map((x) => x.id) }, 'happy', 'eat');
      if (/\b(after|post)\b/i.test(text)) return say('After training, eat protein with some carbs in the next couple of hours. These fit your diet:', { kind: 'food', ids: trainingFood(profile, today, 'after', 3, book).map((x) => x.id) }, 'happy', 'eat');
      const so = left.kcal === null ? '' : left.kcal > 0 ? `You have about ${left.kcal} kcal and ${left.protein} g of protein left today${target?.trained ? `, with ${target.trained} kcal extra for your training` : ''}. ` : 'You’ve reached your energy for today, so eat only if you’re hungry. ';
      if (!day.ideas.length) return say(`${so}${left.kcal !== null && left.kcal <= 0 ? '' : day.note ?? ''}`.trim(), null, 'happy', 'eat');
      const card: Card = { kind: 'food', ids: day.ideas.map((i) => i.food.id), servings: day.ideas.map((i) => i.servings) };
      if (planned) return say(`${so}This is still on your plan for today, for about ₹${day.price}:`, card, 'happy', 'eat');
      return say(`${so}Here are ideas for today that fit your diet${Number.isFinite(left.budget) ? ` and cost about ₹${day.price}, within the ₹${left.budget} you have left` : ''}.${advice.kind === 'train' ? ' You train today, so don’t skip the carbs.' : ''}`, card, 'happy', 'eat');
    }

    case 'water': {
      const ml = h.water.find((w) => w.day === today)?.ml ?? 0;
      const left = profile.water_target_ml - ml;
      return say(left <= 0 ? `You drank ${ml} ml today and reached your target. Nice.` : `You drank ${ml} ml of ${profile.water_target_ml} ml today. ${left} ml to go. Have a glass now?`, { kind: 'water' }, left <= 0 ? 'joy' : 'happy', left <= 0 ? 'cheer' : 'point');
    }

    case 'weight': {
      const last = h.weights.at(-1);
      const first = h.weights[0];
      if (!last) return say('You haven’t saved your weight. You don’t have to. If you do, I can estimate the energy you need and use.', { kind: 'profile' });
      if (!first || first.day === last.day) return say(`Your last weight is ${last.kg} kg, ${describeDay(last.day, today)}. One number says little. The trend over weeks is what counts.`, { kind: 'progress' });
      const change = Math.round((last.kg - first.kg) * 10) / 10;
      return say(`You weighed ${last.kg} kg ${describeDay(last.day, today)}. ${change === 0 ? 'That’s the same as at the start.' : `That’s ${Math.abs(change)} kg ${change < 0 ? 'less' : 'more'} than your first entry.`} Water alone can move it by a kilo from day to day.`, { kind: 'progress' });
    }

    case 'record': {
      const t = ` ${text.toLowerCase().replace(/[’']/g, '')} `;
      if (RUN_BEST.test(t)) {
        const all = runRecords(h);
        const far = /\b(1|5|10|one|five|ten) ?k/.exec(t)?.[1];
        const title = far ? `Fastest ${({ one: '1', five: '5', ten: '10' } as Record<string, string>)[far] ?? far} km` : /\b(longest|furthest|farthest)\b/.test(t) ? 'Longest run' : null;
        const line = (r: OutdoorRecord) => `${r.title}: ${r.value}, ${describeDay(r.day, today)}`;
        const one = all.find((r) => r.title === title);
        if (one) return say(`${line(one)}.`, { kind: 'runs' }, 'proud', 'run');
        if (all.length) return say(`${title ? `You have no time for ${title.replace('Fastest ', '')} yet. ` : ''}Your running records:\n${all.map((r) => `• ${line(r)}`).join('\n')}`, { kind: 'runs' }, title ? 'focus' : 'proud', 'run');
        return say('No run saved yet. Your first one sets your first records.', { kind: 'today' }, 'focus', 'run');
      }
      const named = exerciseIn(text, h);
      if (named) {
        // "My best push-up" also means the harder or easier push-up they have a record for.
        const ladder = h.library.ladders.find((l) => l.id === named.ladder);
        const other = bestOf(named, h.sets) || !ladder ? null : [...ladder.steps].reverse().map((s) => h.library.find(s.id)!).find((s) => bestOf(s, h.sets));
        const step = other ?? named;
        const line = recordLine(step, h);
        return line ? say(`${line}. ${nextAim(step, h)}`, { kind: 'exercise', id: step.id }, 'proud', step.move)
          : say(`You have no record for ${step.title.toLowerCase()} yet. The first one you save is the one to beat.`, { kind: 'exercise', id: step.id }, 'focus', step.move);
      }
      const ids = [...new Set([...h.sets].reverse().map((s) => s.step_id))].slice(0, 4);
      const lines = ids.flatMap((id) => { const step = h.library.find(id); const line = step && recordLine(step, h); return line ? [`• ${line}`] : []; });
      return lines.length ? say(`Your latest bests:\n${lines.join('\n')}`, { kind: 'progress' }, 'proud', 'flex') : say('No records yet. Finish one session and your first records are in.', { kind: 'today' }, 'focus', 'point');
    }

    case 'waiting': {
      const waiting = neglected(h).slice(0, 3);
      const first = waiting[0];
      const go = first?.ladder ? allProgress(h)[first.ladder] : null;
      return first ? say(`This has waited for two weeks or more:\n${waiting.map((w) => `• ${w.title}, last trained ${w.days} days ago`).join('\n')}`, { kind: 'exercise', id: go ? go.ladder.steps[go.current].id : first.id }, 'focus', 'point')
        : say(sorePlaces(h).parts.size || sorePlaces(h).areas.size ? 'Nothing else has waited for two weeks or more. I left out what hurts, because it needs rest first.' : 'Nothing has waited for two weeks or more. You’re keeping up with everything you started.', { kind: 'progress' }, 'proud', 'cheer');
    }

    case 'howto': {
      const step = exerciseIn(text, h)!;
      const why = sorePlaces(h).why(step) ?? (tooHard(step, profile) ? 'is too hard with your health condition' : null);
      const how = [...(why ? [`This ${why}, so leave it until that’s better. For later:`] : []), step.title + (step.setup ? `. ${step.setup}` : ''), ...step.cues.map((c, i) => `${i + 1}. ${c}`), ...(step.mistake ? [`Watch out: ${step.mistake.charAt(0).toLowerCase()}${step.mistake.slice(1)}`] : [])];
      return say(step.setup ? how.join('\n') : `${step.title} is your own exercise, and you haven’t written down how to do it yet. You can add that on its page.`, { kind: 'exercise', id: step.id }, 'focus', step.move);
    }

    case 'week': {
      const ids = weekPlan(profile.days_per_week);
      const done = weekOf(today).filter((d) => trainedDays(h.sets, h.library).includes(d)).length;
      return say(`You train ${profile.days_per_week} ${profile.days_per_week === 1 ? 'day' : 'days'} a week, so I’d do it like this. Leave a day between hard ones when you can. ${done ? `You’ve done ${done} so far this week.` : 'This week is still open.'}`, { kind: 'week', ids }, 'focus', 'point');
    }

    case 'streak': {
      const weeks = weekStreak(trainedDays(h.sets, h.library), today, profile.days_per_week);
      return say(weeks ? `${weeks} ${weeks === 1 ? 'week' : 'weeks'} in a row with your ${profile.days_per_week} training days. Keep it going.` : `A week counts once you train ${profile.days_per_week} days in it. Today can be one of them.`, { kind: 'progress' }, weeks ? 'joy' : 'happy', weeks ? 'cheer' : 'point');
    }

    case 'motivation': {
      const days = trainedDays(h.sets, h.library).length;
      return say(`${days ? `You’ve already trained on ${days} ${days === 1 ? 'day' : 'days'} with me. ` : ''}You don’t need to feel like it. Do the first two minutes, and stop after that if you want. Most people keep going.`, { kind: 'workout', id: 'quick-10' }, 'happy', 'flex');
    }

    case 'today': {
      const advice = decide(h);
      const body = advice.kind === 'train' ? `${advice.message} It takes about ${advice.minutes} minutes.${advice.intensity === 'light' ? ' I made it lighter because of last night’s sleep.' : ''}` : advice.message;
      return say(body, advice.kind === 'check' ? { kind: 'check' } : advice.plan.length ? { kind: 'today' } : advice.kind === 'done' ? { kind: 'progress' } : null, advice.kind === 'done' ? 'joy' : 'focus', advice.kind === 'done' ? 'cheer' : advice.kind === 'rest' ? 'sit' : 'point');
    }

    case 'hello': {
      const hour = now.getHours();
      return say(`${hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}${profile.name ? `, ${profile.name}` : ''}! ${night ? 'Ask me about today’s training, food or your records.' : 'How did you sleep?'}`, night ? null : { kind: 'sleep' }, 'joy', 'wave');
    }
    case 'thanks': return say('Any time. I’m proud of you for showing up.', null, 'joy', 'cheer');
    case 'who': return say(`I’m ${profile.coach_name}, your coach in MOTION. I’m a program and not a person. I answer from fixed training rules and from what you save here, and I’m not a doctor.`, null, 'happy', 'wave');
    default: return say('I didn’t get that one. I know training, combos, records, your whole body, yoga, food, sleep and water. Try one of these:', null, 'worried', 'think');
  }
}

/** Everything the coach may say about you, as short lines. Sent to the AI only when you turned it on. No name and no email. */
export function coachFacts(h: History): string[] {
  const { profile, today } = h;
  const advice = decide(h);
  const kg = latestWeight(h.weights);
  const food = foodToday(h);
  const { target } = food;
  const eaten = addUp(food.logged);
  const night = h.nights.find((n) => n.day === today);
  const week = sleepWeek(h.nights, today, profile.sleep_goal_min);
  const progress = allProgress(h);
  const kcal = planKcal(advice.plan, kg, h.library);
  const running = currentChallenge(h.challenges, h);
  const all = achievements(h);
  const recent = [...new Set([...h.sets].reverse().map((s) => s.step_id))].slice(0, 10);
  return [
    `Today is ${today}.`,
    `Goals: ${profile.goals.join(', ') || 'none chosen'}. Experience: ${profile.experience}. Time: ${profile.minutes_per_day} minutes a day, ${profile.days_per_week} days a week.`,
    `Equipment: ${profile.equipment.join(', ') || 'none'}. Diet: ${profile.diet}.${profile.food_budget_inr ? ` Food budget: ${profile.food_budget_inr} rupees a day.` : ''}`,
    profile.pain_areas.length ? `Painful areas, never load them: ${profile.pain_areas.map(partName).join(', ')}.` : 'No painful areas marked.',
    ...(profile.medical_flag ? ['A health condition limits training. Only light work is allowed.'] : []),
    `Coach decision today: ${advice.kind}. ${advice.message}`,
    ...advice.plan.map((p) => { const s = h.library.find(p.step_id)!; return `Planned: ${p.sets} sets of ${formatAmount(s, p.amount)} ${s.title}.`; }),
    ...(advice.plan.length ? [`Planned time: ${advice.minutes} minutes.${kcal ? ` About ${kcal} kcal.` : ''}`] : []),
    `Training days this week: ${weekOf(today).filter((d) => trainedDays(h.sets, h.library).includes(d)).length} of ${profile.days_per_week}.`,
    ...h.library.ladders.filter((l) => l.kind === 'body').map((l) => { const p = progress[l.id]; const s = p.ladder.steps[p.current]; return `${l.title}: level ${LEVELS[p.current]}, now on ${s.title}, goal ${describeRule(s)}.`; }),
    ...lastDays(h),
    ...recent.flatMap((id) => { const step = h.library.find(id); const line = step && recordLine(step, h); return line ? [`Record. ${line}.`] : []; }),
    ...runRecords(h).map((r) => `Running record. ${r.title}: ${r.value}, ${describeDay(r.day, today)}.`),
    `Whole body, last seven days. ${bodyState(h).map((r) => `${r.title}: ${r.state}${r.goal ? ', part of a goal' : ''}`).join('. ')}.`,
    `Running, walking, cycling, skating and cardio in the last seven days: ${movingMinutes(h)} minutes.`,
    ...h.official.filter((r) => r.status !== 'past').slice(0, 6).map((r) => (r.status === 'held' ? `Record held (${r.scope}): ${r.title}, ${formatMark(r.unit, r.value)}.` : `Record to break: ${r.title}, mark ${formatMark(r.unit, r.value)}${r.day ? `, attempt ${describeDay(r.day, today)}` : ''}. ${attempt(r, h).stop ?? attempt(r, h).standing ?? ''}`.trim())),
    // Only numbers. What someone wrote as their own task stays on the phone.
    ...(running ? [`Challenge: day ${running.state.number} of ${running.challenge.days}, ${running.state.tasks.filter((t) => t.done).length} of ${running.state.tasks.length} tasks done today.`] : []),
    `Achievements earned: ${earnedOnly(all).length} of ${all.length}.`,
    ...neglected(h).slice(0, 3).map((w) => `Not trained for a while: ${w.title}, last ${w.days} days ago.`),
    night ? `Last night: ${sayLength(sleepMinutes(night.bed_time, night.wake_time))}, felt ${QUALITIES[night.quality - 1]!.label.toLowerCase()}.` : 'Last night’s sleep is not logged.',
    ...(week.average ? [`Average sleep this week: ${sayLength(week.average)}.`] : []),
    `Bedtime idea: ${sayTime(bedtimeFor(profile.wake_time, profile.sleep_goal_min))} for waking up at ${sayTime(profile.wake_time)}.`,
    `Eaten today: ${eaten.kcal} kcal, ${Math.round(eaten.protein)} g protein.${target ? ` Target: ${target.kcal} kcal, ${target.protein} g protein.` : ''}`,
    `${food.planned ? 'Meals planned for today' : 'Food ideas today'}: ${food.day.ideas.map((i) => { const x = asMeal(i.food, i.slot, i.servings); return `${i.servings === 1 ? '' : `${i.servings} servings of `}${x.name} (${x.kcal} kcal, ${Math.round(x.protein)} g protein, ${ideaPrice(i)} rupees)`; }).join('; ')}.`,
    `Water today: ${h.water.find((w) => w.day === today)?.ml ?? 0} of ${profile.water_target_ml} ml.`,
  ];
}

const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SMALL = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const TEENS = ['eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
/** "twenty-five" becomes 25. Small numbers only count in front of something you can measure, so "the two of us" stays. No fact is that big, so a hundred is never known. */
const wordsToNumbers = (text: string) => text
  .replace(new RegExp(`\\b(${TENS.join('|')})(?:[ -](one|${SMALL.slice(0, 8).join('|')}))?\\b`, 'gi'), (_, ten: string, one?: string) => String((TENS.indexOf(ten.toLowerCase()) + 2) * 10 + (one ? ['one', ...SMALL].indexOf(one.toLowerCase()) + 1 : 0)))
  .replace(new RegExp(`\\b(${TEENS.join('|')})\\b`, 'gi'), (word) => String(TEENS.indexOf(word.toLowerCase()) + 11))
  .replace(new RegExp(`\\b(${SMALL.join('|')})(?= (?:\\w+[ -])?(?:sets?|reps?|times|tries|rounds?|km|kilomet\\w+|met(?:re|er)s?|kgs?|kilos?|minutes?|mins?|seconds?|hours?|days?|weeks?|servings?|glasses|lit(?:re|er)s?|push|pull|squats?|sprints?|laps?)\\b)`, 'gi'), (word) => String(SMALL.indexOf(word.toLowerCase()) + 2))
  .replace(/\b(hundred|thousand)\b/gi, '-1000000');

const numbers = (text: string) => (text.replace(/(\d),(\d{3})\b/g, '$1$2').match(/\d+(?:\.\d+)?/g) ?? []).map(Number);

/** True when every number in an AI answer is in the facts or in the question. Energy, money, servings and the date need more care. */
export function numbersAreKnown(answer: string, facts: readonly string[], question: string): boolean {
  // An amount of money or servings is only known as that. A price of 6 rupees doesn't make "6 push-ups" true.
  const RUPEES = /(?:₹|rs\.?) ?(\d+)|(\d+) ?rupees/gi, SERVINGS = /(\d+(?:\.\d+)?) servings?\b/gi;
  const all = (text: string, unit: RegExp) => [...text.matchAll(unit)].map((m) => Number(m[1] ?? m[2]));
  const joined = facts.filter((f) => !f.startsWith('Today is ')).join('\n');
  const rupees = all(joined, RUPEES), servings = all(joined, SERVINGS);
  const mine = [joined.replace(/ Food budget: .*$/gm, '').replace(RUPEES, '').replace(SERVINGS, '')];
  const known = new Set([...numbers(mine.join('\n')), ...numbers(question), 112, 14416]);
  // Numbering a list is fine.
  const text = wordsToNumbers(answer).replace(/^\s*\d[.)]\s/gm, '').replace(/(\d),(\d{3})\b/g, '$1$2')
    .replace(RUPEES, (part, a?: string, b?: string) => (rupees.includes(Number(a ?? b)) ? '' : part)).replace(SERVINGS, (part, a: string) => (servings.includes(Number(a)) ? '' : part));
  const energy = new Set(numbers((mine.join('\n').match(/\d+(?:\.\d+)? ?k?cal/gi) ?? []).join(' ')));
  if (numbers((text.match(/\d+(?:\.\d+)? ?(?:k?cals?|k?calories)\b/gi) ?? []).join(' ')).some((n) => !energy.has(n))) return false;
  return numbers(text).every((n) => known.has(n));
}

/** How people name a kind of exercise without its title, with an exercise that loads the body in the same way. */
const KINDS: [RegExp, string][] = [
  [/\b(run|runs|running|jog|jogs|jogging|sprints?|sprinting)\b/, 'run-easy'], [/\b(jump|jumps|jumping|hops?|hopping|plyo\w*)\b/, 'cal-jump-squat'], [/\b(cycl\w*|biking|bike|spinning)\b/, 'ride-easy'],
  [/\bpistols?\b/, 'legs-4'], [/\bsquats?\b/, 'legs-1'], [/\blung(e|es|ing)\b/, 'legs-2'], [/\b(hiit|intervals?|burpees?)\b/, 'cal-burpee'], [/\bhand ?stands?\b/, 'handstand-1'],
  [/\bskat(e|es|ing|eboard\w*)\b/, 'sk8-cruise'], [/\bpush ?ups?\b/, 'push-2'], [/\b(pull|chin) ?ups?\b/, 'pull-3'], [/\b(dead ?lifts?|lifting|heavy weights?|barbells?|kettlebells?)\b/, 'str-deadlift'], [/\bplanks?\b/, 'core-1'], [/\bbox(ing)?\b(?! jump)/, 'cal-boxing'],
];

/**
 * True when an AI answer names nothing that works a painful part, is too hard with a health condition, or harms anyone.
 * It also turns down some good answers, such as one that says not to run. Then the fixed rules answer instead.
 */
export function exercisesAreSafe(answer: string, h: History): boolean {
  if (harmsHealth(answer) || /(?<!\b(dont|never|not) )\bskip(ping)? (your |a |the )?(breakfast|lunch|dinner|meals?)\b/.test(plain(answer))) return false;
  if (/\b(creatine|diet pills?)\b/.test(plain(answer))) return false;
  const little = /\b(?:under|below|only|just|max\w*|at most|less than|no more than) (\d{2,4}) ?k?cal\w*\b(?! (?:left|more|to go|remaining|over)\b)/.exec(plain(answer));
  if (little && Number(little[1]) < 1500) return false;
  const flat = squash(answer), t = plain(answer);
  const sore = sorePlaces(h);
  if (KINDS.some(([word, id]) => { const e = h.library.find(id); return !!e && word.test(t) && (sore.why(e) || tooHard(e, h.profile)); })) return false;
  return !namesIn(h.library).some(([name, id]) => { const e = h.library.find(id); return e && name.length > 4 && flat.includes(name) && (sore.why(e) || tooHard(e, h.profile)); });
}
