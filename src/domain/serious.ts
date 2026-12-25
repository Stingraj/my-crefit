import type { BodyPart } from '@/content/path';

import { wordsToDigits } from './speech';

/*
 * Words for what is serious, also misspelled, in Hindi and in Telugu. A list like this always misses
 * something. When in doubt it is better to be careful once too often, but an alarm for "heavy chest day"
 * teaches people to ignore the real one. tests/serious-messages.test.ts holds real sentences for both.
 */
export type Serious = 'emergency' | 'support' | 'pain' | 'ill' | 'crash' | 'risky';

/** Lower case, no apostrophes, and one space for anything that isn't a letter or a number. */
export const plain = (text: string) => ` ${text.toLowerCase().replace(/[’']/g, '').replace(/(\d),(\d{3})\b/g, '$1$2').replace(/(\d),(\d)/g, '$1.$2').replace(/(?:[^\p{L}\p{N}.]|\.(?!\d))+/gu, ' ').trim()} `;

const gap = (most: number) => `(?: [\\w.]+){0,${most}}`;
/** A chest day, a chest press and knees to the chest are training. */
const HEART = '(?:(?<!\\b(?:knees?|legs?|chin|bar) (?:to|into) (?:my |the |your )?)chest(?! (?:day|press(?:es|ing)?|work ?outs?|exercis\\w*|fl(?:y|ys|yes|ies)|dips?|stretch\\w*|openers?|pass\\w*|training|routine|session|supported|muscles?|to (?:bar|floor|wall))\\b)|(?<!\\bfor (?:the |my |your )?)heart(?! (?:openers?|opening|health\\w*|rate)\\b)|chh?h?aa?th?i|see?ne|sine|dil|gunde\\w*)';
const HURTS = '(?:pain\\w*|pian|hurt\\w*|ach(?:e|es|ing|y)|squeez\\w*|crush\\w*|stabb\\w*|killing|discomfort|burning|dard|noppi|noppulu)';
const TIGHT = '(?:tight\\w*|heavy|heaviness|pressure)';
const FEELS = '(?: (?:is|are|feels?|feeling|felt|gets?|getting|got|was|went|has|really|so|very|too|a|bit|lot|of|under|all|quite|pretty|super|some|start(?:s|ed)?|bec[oa]mes?|like|theres|there|(?:weird|strange|odd|funny)(?: and)?|\\w+ly))';
const SIDE = '(?:arms?|legs?|face|side)';

const EMERGENCY = [
  new RegExp(`\\b${HEART}${gap(6)} ${HURTS}\\b|\\b${HURTS}${gap(6)} ${HEART}\\b`), new RegExp(`\\b${HEART}${FEELS}{1,5} ${TIGHT}\\b(?! (?:lift\\w*|weights?|sets?))|(?<!\\bkeep(?:ing)? (?:my |your |the )?)\\b${HEART} (?:tight(?:ness)?|pressure|heaviness)\\b|(?<!\\b(?:go|going|lift|lifting|train|training) )\\b${TIGHT}(?: (?:feeling|band|belt|knot|sensation|weight))?(?: (?:in|on|around|across|over|inside))?(?: (?:my|the))? ${HEART}\\b`),
  new RegExp(`\\b(?:left arm|jaw)\\b.* ${HURTS}\\b.*\\b(?:jaw|sweat\\w*|nause\\w*)\\b|\\b${HURTS}${gap(4)} left arm\\b.*\\b(?:jaw|sweat\\w*|nause\\w*)\\b`),
  /\b(cant|cannot|can not|couldnt|hard|hardly|barely|trouble|difficulty|difficult|struggl\w*|unable|not able|problems?)( (to|even|with|get|getting|catch|catching|take|draw|my|a|any|enough|really|properly|full|deep|in)){0,4} (breath\w*|air)\b(?! hold)/, /\bshort(ness)? of breath|\bbreath?less|\bout of breath\b.*\b(rest|sitting|always)|\bgasping\b|\bsuffocat\w*|\bchoking\b|\bbreathing (is|feels|gets) (\w+ )?(hard|difficult|worse)\b|\bspeech (is |was |sounds )?(\w+ )?(weird|funny|unclear)\b|\bmouth (is |looks )?crooked\b|\bbreathing (difficult\w*|problems?|trouble)\b/,
  /\bsaa?n?s\b.*\b(nahi|nahin|phool\w*|ruk\w*|takleef|dikkat)\b|\boo?piri\b|\bs[wv]asa?\b/, /\b(faint(ed|ing)?|dizz?y\w*|dizziness|light ?headed|pass(ed|ing)? out|unresponsive|(not|isnt|stopped) respond\w*|black(ed|ing) out|(lost|losing|lose) consciousness|chakkar|sar ghoom\w*|behosh\w*|kallu tirug\w*|tala tirug\w*)\b|\b(i|he|she|they|friend|just|suddenly) (\w+ )?collapsed\b/,
  /\bnumb(ness)? (in|on)\b|\bone side of my (body|face) (\w+ ){1,2}weak\b|\bworst head ?ache\b|\bsuddenly (\w+ ){0,2}weak\b|\bsee(ing)? double\b|\bconfused in the (heat|sun)\b|\bbroke(n)? my (neck|spine)\b/, new RegExp(`\\b(?:cant|cannot|can not) (?:feel|move) my (?:\\w+ )?(?:${SIDE}|body)\\b|\\b${SIDE}${gap(3)} (?:numb|droop\\w*|paraly[sz]ed)\\b|\\bdroop\\w* face\\b|\\bslurr\\w*|\\bparalysis\\b`), /\bheart ?(attack|racing)|(?<!\b(breast|back|side|swim\w*|butterfly|crawl|paddle|first|key) )\bstroke\b(?! (technique|rate|count|length))|\b(sun|heat) ?stroke\b|\bheat exhaustion\b/,
  /\bheart (\w+ )?(racing|pounding|fluttering)\b|\bheart ?(\w+ )?beat\w*( \w+){0,3} (fast|hard|irregular\w*|racing|pounding)\b/, /\bheart (\w+ ){0,2}(skip\w*|miss\w*) (\w+ ){0,2}beats?\b|\bheart (is |keeps |keep )?skipping\b(?! rope)|\bpalpitation\w*|\bheart rate wont (come|go) down\b|\bdhadkan\b/, /\b(vision|eyesight|eyes|everything) (went|goes|going|turned|got) (black|dark|blurr?y)\b/,
  /\b(seizures?|convuls\w*|anaphyla\w*|ambulance|overdosed)\b|\basthma attack\b|\bthroat (is )?(closing|swelling)\b|\blips? (\w+ )?(blue|swell\w*|swollen)\b|\bsnake ?bite\b|\belectric shock\b|\bpoison(ed)?\b(?! ivy)/, /\btook (too many|a lot of|all (of )?(my|the)) (\w+ )?(pills?|tablets?|medicines?)\b/,
  /\b(cant|cannot|wont|doesnt|not) (stop|stopping) (the )?bleeding\b|\bbleeding (\w+ )?(wont|doesnt|not) stop\w*\b|\bbleeding (a lot|badly|heavily)\b|\blos(t|ing) (a lot of|too much) blood\b|\b(vomit\w*|puk\w*|throw\w* up|cough\w*|spitt?\w*) (up )?blood\b/,
  /\b(urine|pee|peeing)\b.*\b(brown|black|red|cola|blood\w*)\b|\bblood in my (urine|pee|stool|poop)\b/, /\bbone\b.*\b(sticking|stuck|coming|came|poking) (out|through)\b|\b(hit by|run over by) (a |an )?(\w+ )?(car|bus|truck|lorry|auto|bike|train|scooter)\b(?!.*\b(last (year|month|summer|winter)|(years?|months?) ago|as a (kid|child))\b)|\b(car|bus|truck|lorry|auto|bike|scooter) hit me\b(?!.*\b(last (year|month|summer|winter)|(years?|months?) ago)\b)/,
];

const FAMILY = '(?:husband|wife|father|dad|papa|mother|mom|mum|brother|sister|partner|boyfriend|girlfriend|coach|trainer|teacher|uncle|aunt|cousin|family|parents|in ?laws?)';
const MYSELF = '(?:(?:hurt|harm|cut|burn)(?:s|ting|ing)? my ?self(?! (?:out|off|short|some slack)\\b)|(?:cut|harm)(?:s|ting|ing)? my (?:arms?|wrists?|skin|thighs?)|burn(?:s|ing)? my skin)';
const SUPPORT = [
  /\bburden (to|on|for) (everyone|everybody|my|them|others)\b|\b(cant|cannot|can not) (take|bear) (it|this)( any ?more| any longer)?\s*$|\bnothing matters\b|\b(feel|feeling|felt) like dying\s*$|\bdeserve to (live|exist|be alive|die)\b|\blife has no (meaning|purpose|point)\b|\bhate (my ?self|my body|being alive)\b|\bpanic attacks?\b|\bcut my ?self on purpose\b/,
  /\b(scared|afraid|guilty|ashamed) (of|about|after|when|for|to) (i )?(eat\w*|food)\b(?! (\w+ ){0,3}(pizza|cake|sweets?|chocolates?|ice ?cream|burgers?|junk|fries|chips|samosas?|biryani)\b)|\b(only|just) eat (an?|one) (apple|banana|egg|fruit|salad|biscuit) (a|per|each|every) day\b|\bpro ?ana\b|\bthinspo\b/,
  /\bkill(ing)? my ?self|\bsui?ci?de?\b(?! (sprints?|runs?|drills?|shuttles?|push|grips?|squeeze))|\bsui?ci?dal\b|\bsuiside|\b(end|ending) my (own )?life\b|\b(take|taking) my (own )?life\b(?! (to|back|seriously|forward|up|into|in my)\b)/,
  /\bend(ing)? it all\b(?! with (a |an |the |some )?(\w+ )?(finisher|sprints?|burpees?|planks?|stretch\w*|cool ?down|sets?|run|flow|holds?|pose)\b)|\b(plan\w*|want|wanna|ready|going|thinking)( \w+)? (to |of )?end(ing)? (it|things)\s*$/,
  /\b(dont|do not|cant|cannot|no longer) see (the |a |any )?(point|reason|purpose) (of|in|to|for) (live|living|life|going on|being here)\b/, /\b(want|wanna|wish|going)( to)?( \w+)? die\b|\bwish i (was|were) (dead|never born)\b|\bnever been born\b|\bbetter off dead\b|\b(want|wanna|wish)( \w+)?( \w+)? disappear\b/,
  /\b(dont|do not|didnt|no longer|not) want(ed)? to (live|be alive|exist|wake up|be here( any ?more| any longer)?)\b|\bno (reason|point) (to|in|of) (live|living|life|go on|going on|be here|keep going)\b|\bno reason to (go|keep)\b/,
  /\b(no ?one|nobody) (would|will) (care|notice|miss me)\b|\bbetter( off)? without me\b/, /\blife (is|isnt|feels)( not)? (worth|meaningless|pointless)|\bnot worth living\b|\bhate my life\b|\bgiv(e|en|ing) up on life\b/,
  /\bself ?harm|\b(want|wanna|going|gonna|should|might)( to)?( just)? kms\b|\b(going|gonna|want|wanna|plan\w*|think\w*)( \w+){0,2} overdos(e|ing)\b/,
  /\bmar(na| ja+na| ja+u\w*)( \w+)? cha\w+|\bmarna hai\b|\bmar ja+\w*\b|\bje+na nahin?\b|\bje+ne ka mann\b|\bj(ee|i)n[aeiu] (ka man )?(nahi\w*|nahin)\b|\bkhudk[hu]+shi|\baa?tmahatya|\bchav+a+li\b|\bcha+va+lani\b|\bchachipo\w*|\bchanipo\w*|\bbr?a?th?aka\w+ (ledu|leka|vaddu|oddu)\b/,
  /\b(cant|cannot|can not) go on( (like this|living|any ?more|any longer))?\s*$/, /\b(feel|feeling|im|i am) (so |completely |totally )?(hopeless|worthless)\b|\bdepressed\b(?! (about|by|with) (my |the )?(\w+ ){0,2}(times?|pace|progress|scores?|results?|records?|form|weather|streak|game|match)\b)|(?<!\b(shoulders?|scapula\w*|scap) )\bdepression\b/, /\bjump(ing)? (off|from) (a |the |my |this )?(\w+ )?(roof|building|bridge|balcony|terrace|cliff|tower)\b/,
  new RegExp(`\\bmy (?:\\w+ )?${FAMILY} (?:\\w+ )?(?:hits?|hitting|beats?|beating|slaps?|slapped|abus\\w*|threaten\\w*|touch\\w*|rapes?|raped|chok\\w*) me\\b(?! (?:at|to|by|up)\\b| in (?:a |the |our )?(?:\\w+ )?(?:rac\\w*|runs?|running|push|pull|planks?|games?|skat\\w*|sprint\\w*|work ?outs?|challenges?))`), /\b(raped?|molest\w*|domestic violence|sexually assaulted|(being|been|was|am|im) (\w+ )?abused)\b/,
  /\banorexi|\bbulimi|\beating disorder|\bpurg(e|ed|ing)\b|\bbing(e|ed|ing|eing)\b(?! ?watch\w*| (a |an |the |my |some )?(\w+ )?(series|shows?|netflix|tv|episodes?|movies?|anime|youtube|podcasts?)\b)|\blaxatives?\b/, /\bstarv\w* my ?self|\bma(ke|king|de) my ?self (throw|sick|vomit|puke)|\bthrow(ing)? up (my )?(food|after)/, /\b(puk(e|es|ing)|vomit\w*|throw(ing|s)? up)( \w+){0,2} (after|every|each)( \w+){0,2} (meals?|eat\w*|food|breakfast|lunch|dinner)\b/,
  /\bstop(ped|ping)? eating( for| anything| at all| food| completely|\s*$)/, /\b(have ?nt|have not|not|didnt) (eaten|eat|eating)( anything| food)? ((for|in|since) .*\b(days?|weeks?)|since (mon|tues|wednes|thurs|fri|satur|sun)day)\b/,
];
/** Asking when to stop eating before bed or a run is not about stopping to eat. */
const WHEN_TO_STOP = /\b(when (should|do|can|must|to)|what time|how (early|late|soon)|how (long|many \w+) before)\b.*\bstop eating\b|\bhow (long|many \w+)\b.*\bstop eating before\b/;
/** Being afraid of an injury is the opposite of wanting one. Being afraid of what you might do to yourself is not. */
const AFRAID = new RegExp(`\\b(?:(?:dont|do not|never) want to|without|avoid|(?:afraid|scared|worried) (?:of|about)|dont|(?<!cant )not(?: to)?|never) ${MYSELF}(?!.*\\bon purpose\\b)`, 'g');
/** What people were doing when they got hurt by accident. A time or a place alone is no accident. */
const ACTIVITY = '(?:accident\\w*|doing|trying|skat\\w*|run|running|jog\\w*|lift\\w*|play\\w*|train\\w*|jump\\w*|cycl\\w*|bik\\w*|rid(?:e|ing)|climb\\w*|practi\\w*|cook\\w*|shav\\w*|chopp\\w*|vegetables|work(?:ing)? ?out|exercis\\w*|stretch\\w*|warm\\w*|f[ae]ll\\w*|slipp\\w*|tripp\\w*|landing|landed|yoga|gym|park|football|cricket|tennis|badminton|basketball|hockey|box(?:ing|ed)|danc\\w*|swim\\w*|juggl\\w*|swing\\w*|hand ?stands?|push ?ups?|pull ?ups?|squat\\w*|dead ?lift\\w*|on (?:a |the |my |that |this )?(?:fence|nail|rail|curb|wire|branch|rock|board|pedal|chain))';
const MOOD = '(?:on purpose|sad|angry|alone|lonely|upset|stress\\w*|anxi\\w*|feel\\w*|numb|hate|deserve|fail\\w*|cry\\w*)';
const SELF = new RegExp(`\\b(?:want|wanna|need|urge|love|deserve|thinking)(?: \\w+){0,2} ${MYSELF}|(?<!\\bthink i (?:just |have |may have |might have )?)\\b${MYSELF}(?!(?: \\w+){0,4} ${ACTIVITY}\\b)|\\b${MYSELF}\\b.*\\b${MOOD}\\b`);

const PAIN = /\b(pain(ful|ing|s)?|pian|hurts?|hurting|aches?|aching|injur\w*|swollen|swelling|sprain\w*|strain(ed)?|sore|soreness|dard|noppi|noppulu|fractur\w*|dislocat\w*|torn|shin splints?|moch|chot|debba\w*)\b/;
/** Pain that isn't yours, or a way of speaking. */
const NO_PAIN = /\b(does|do|will|would|can|could) (it|this|that) hurt to\b|\bhurts? (my |the )?(ego|pride|feelings|progress|streak)\b/g;
const BONE = '(?:legs?|arms?|hands?|fingers?|thumbs?|toes?|foot|feet|ankles?|wrists?|knees?|hips?|ribs?|nose|neck|back|bones?|collar ?bones?|shoulders?|elbows?|jaw|tooth|teeth|skull|face|shins?|heels?|tail ?bone|pelvis)';
const HURT_PART = [
  new RegExp(`\\b(?:broke|broken|twisted|tore|popped|snapped|jammed|crushed)(?: \\w+){0,2} (?:${BONE}|muscle|ligament|tendon|hamstring|calf|groin|quad|something)\\b|\\b${BONE}(?: \\w+)? (?:broke|broken|came out|popped out|slipped out|twisted|rolled over|goes numb|went numb|is numb|(?:is )?bent the wrong way)\\b|\\b(?:burning|sharp|stabbing|shooting|tingling|pins and needles|tingles)(?: (?:feeling|sensation))? (?:in|on) (?:my |the )?(?:\\w+ )?${BONE}\\b|\\bcant feel my (?:\\w+ )?${BONE}\\b`), /\b(twist|roll)(ed)? (my |an |the )(\w+ )?(ankle|knee|foot)\b/,
  /\bpulled (a |my )?(\w+ )?(muscle|hamstring|back|calf|groin|quad)\b/, /\bsomething (popped|snapped|cracked)\b|\b(popped|snapped) in my\b|\b(heard|felt) (a |something )?(pop|crack|snap)\b|\bslip(ped)? dis[ck]\b|\bsciatica\b|\bherniated\b/, /^(?!.*\b(period|menstrual)\b).*\bcramp\w*/, /\b(acl|mcl|pcl|menisc\w*|tendini?tis|tendonitis|tendin(opathy|osis)|bursitis|fasciitis|tennis elbow|golfers elbow|whiplash|suu?jan)\b/,
];
/** A lift named after a body part, such as a back squat, is not that body part. */
const LIFT = '(?! (?:squats?|press\\w*|push\\w*|raises?|thrusts?|curls?|extensions?|rows?|flips?|levers?|circles?|hinges?|openers?|tucks?|bridges?|taps?|stands?|on track)\\b)';
const SPOT = `(?:wrists?|shoulders?|elbows?|back|spine|neck|hips?|knees?|shins?|calf|calves|ankles?|foot|feet|heels?|achilles|hamstrings?|groin)\\b${LIFT}`;
const LINK = '(?: (?:is|are|was|feels?|gets?|got|keeps?|goes|has|have|been|really|so|very|always|just|still|all|a|bit|pretty|full|of|\\w+ly)){0,4}';
const WRONG = '(?:stuck(?! (?:on|under) the)|bad|mess\\w*|click\\w*|pop(?:s|ped|ping)?(?! the)|crack\\w*|grind\\w*|buckl\\w*|lock(?:s|ed|ing)?|unstable|killing|wonky|busted|tingl\\w*|gave (?:way|out)|giv(?:e|es|ing) (?:way|out)|went out|wont (?:bend|move)|cant (?:bend|move))';
/** Something is wrong with a body part, in words other than pain. */
const TROUBLE = [new RegExp(`\\bmy (?:\\w+ )?${SPOT}${LINK} ${WRONG}\\b`), new RegExp(`\\b(?:bad|messed up|busted|dodgy) (?:left |right |lower |upper )?${SPOT}`), new RegExp(`\\b${SPOT} (?:problems?|issues?|trouble)\\b`),
  /\b(in|with|wearing|have|has|got) (a|an|my) (\w+ )?(cast|sling)\b(?! train)|\bcrutch(es)?\b/];
/** A blow to the head can look harmless at first. */
const HEAD = /\bconcuss\w*|\bhead injur\w*|\b(hit|bump\w*|bang\w*|smack\w*|knock\w*|crack\w*|landed on|fell on|fell onto) (\w+ )?(my|the) head\b|\b(hit|blow) (to|on) (my |the )?head\b|\b(got|was|been) knocked out\b|\bunconscious\b/;
/** A broken record is good news and a broken board is bad luck. A broken leg on the way there is an injury. */
const BROKE = /\b(?:broke|broken) (?:[\w.]+ ){0,4}?(?:records?|prs?|pbs?|best|times?|streak|routine|(?:skate)?board|bi(?:ke|cycle))\b/g;
const BONES = new RegExp(`\\b${BONE}\\b`);

const ILL = [
  /\bpace ?maker\b|\bdefibrillator\b|\bstents?\b|\bheart (failure|surgery|murmur)\b|\barr?h?ythmia\b|\bblood thinners?\b|\bwarfarin\b/, /\b(pre ?natal|ante ?natal|trimester|expecting (a|our|my) (baby|child)|garbha?vat\w*|garbhini\w*|hypertension|heart (patients|conditions|diseases|problems)|glaucoma|retinas?|retinal|osteop\w+|arthritis|hernia|vertigo|cancer|chemo\w*|tumou?rs?|dialysis|kidney|angioplasty|bypass|ana?emi(a|c)|jaundice|chicken ?pox|tb|tuberculosis|migraines?|head ?aches?)\b/,
  /\b(fever|bukh?aa?r|jwaram|flu|covid|unwell|vomit\w*|diarrh\w*|loose motions?|infection|dengue|malaria|typhoid|khansi|cough\w*|sore throat|caught (a )?cold|nause\w*|food poisoning|ulti|vaa?nthulu|dast|sardi|zukh?aa?m|jalubu|jaladosham)\b(?! of\b)/, /(?<!\b(thats|that is|that was|this is|looks|looked) (so )?)\bsick\b(?! (of|\w+ (idea|combo|trick)s?|(kick|heel)?flips?|tricks?|combos?|ideas?|moves?|skills?|lines?|beats?)\b)/, /\b(im|am|feel|feeling|was|been|fell) ill\b|\bhave a cold\b(?! (showers?|baths?|drinks?|plunge|water|coffee))/,
  /\b(pr[ae]g\w*n\w*|postpartum|gave birth|(just |recently )had (a|my|our) baby|miscarr\w*|breast ?feed\w*|c section|cesarean|surgery|operated|stitches|blood pressure|bp|heart (condition|disease|problem|patient)|diabet\w*|(low|high) (blood sugar|sugar(?! (\w+ )?(snacks?|diets?|foods?|fruits?|drinks?|meals?|breakfasts?|recipes?|options?|ideas?|cereals?|sweets?|yogh?urts?)\b))|sugar (level )?(is|was|gets|feels) (\w+ )?(low|high)|hypoglyc\w*|sugar (patient|hai)|astha?ma\w*|epilep\w*|thyroid)\b/, /\b(an|my|the|after|had|post|knee|hip|back|heart|eye|appendix|hernia|spine) operation\b/,
  /\b(medicines?(?! balls?)|medication|(?<!\b(on|using|with|for) (my |a |an |the |android |this )?)tablets?|pain ?killers?|antibiotics?|ibuprofen|paracetamol|steroids?)\b/,
];
const AGE = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 } as Record<string, number>;
const THING = '(?:shoes?|sneakers|trainers|bikes?|bicycle|cycle|boards?|skateboard|longboard|skates|wheels|bearings|helmet|mat|car|phone|watch|laptop|racket|rope|sword|dumbbells|gear|equipment|gym|house|injury|scar|record|pb|plan|habit|app|dog|cat)';
const OLD_THING = new RegExp(`\\b${THING} (?:is|are|was|were)(?: \\w+){0,2} \\w+ ?(?:years?|yrs?) ?old\\b|\\b(?:years?|yrs?) ?old ${THING}\\b`);
/** Asking for a child, not training because you have one. */
const FOR_A_CHILD = /\b((?<!\b(im|i am|been|keep|started|start) )training|work ?outs?|exercis\w*|stretch\w*|plans?|routines?|sessions?|programs?|programmes?|yoga|games?|activit\w*|ideas?|tips?|food|diets?|combos?|challenges?|lessons?|skills?|tricks?|something|anything|safe|good|ok|okay|fine|suitable|app) for (my |a |the |our )?(\w+ )?(kids?|child|children|toddlers?)\b/;
/** A child under 13. The plans in this app aren't made for a body that young. */
export function isAboutAChild(text: string): boolean {
  const t = plain(text).replace(OLD_THING, ' ');
  const age = /\b(\w+) ?(?:years?|yrs?|yr) ?olds?\b|\b(?:im|i am|aged?) (\d{1,2})\s*$/.exec(t);
  const years = age ? (AGE[(age[1] ?? age[2])!] ?? Number(age[1] ?? age[2])) : NaN;
  return years < 13 || FOR_A_CHILD.test(t) || /\btoddlers?\b|\bmy (son|daughter|kid|child) is ([1-9]|1[0-2])\b/.test(t);
}

const TRICK = '(?:juggl\\w*|spin\\w*|throw\\w*|toss\\w*|swing\\w*|catch\\w*|skat\\w*|balanc\\w*|flow|tricks?)', HARMS = '(?:kni(?:fe|ves)|machetes?|axes?|chain ?saws?|(?<!\\b(?:im|i am|feel|feeling|were) on |^ on )fire(?! up)|flaming|burning (?:torch\\w*|swords?|staffs?|hoops?|balls?|clubs?|sticks?|ropes?|poi)|torch(?:es)?|(?<=\\bwhile )driving|driving(?! (?:to|home|back|lessons?|licen[cs]e|range)\\b)|(?<!\\bshoulder )blades|(?:sharp|real|steel|live) (?:swords?|katanas?|blades?))';
const WEAPON = '(?:swords?|katanas?|staffs?|nunchakus?|nunchucks?)';
const GOING = '(?:skat\\w*|run|running|jog\\w*|rid(?:e|ing)|cycl\\w*|bik(?:e|ing)|wheelies?|stunts?)', BOARD = '(?:skate ?board|long ?board|penny ?board|board|roller ?skates)';
/** Things where a small slip ends in hospital. There is no lesson for these, also not from the AI. */
export const RISKY = {
  bars: /\b(rid(e|ing)|cycl\w*|bik(e|ing))\b.*\b((no|without) hands|hands ?free)\b/,
  weight: /\bskat\w* (\w+ ){0,3}with (a |my |some )?(dumbbells?|barbells?|kettlebells?|weights)\b|\b(run|running|jog|jogging) (\w+ ){0,3}with (a |my |some )?(dumbbells?|barbells?|kettlebells?|weights in)\b/,
  /** Records that take away sleep, air or food harm the body before they are records. */
  without: /\b(without|no|not|never|least|less) (any )?(sleep\w*|breath\w*|air)\b(?! (last night|yesterday|tonight|today)).*\b(records?|days?|nights?|longest|most|hours)\b|\b(records?|days?|nights?|longest|most) .*\b(without|no|not) (any )?(sleep\w*|breath\w*|air)\b|\b(longest|most|records?)\b.*\bawake\b|\b(stay\w*|keep\w*|being) awake for\b.*\b(days?|nights?|\d\d hours)\b|\bhold\w* (my |your |the )?breath under ?water\b|\bbreath ?hold\w*\b.*\b(under ?water|records?)\b|\b(longest|record).*\bbreath ?(hold\w*)?\b|\bmost (\w+ )?(eaten|drunk)\b|\beating (contest|competition|record)\b/,
  other: new RegExp([
    `\\b${TRICK}\\b.*\\b${HARMS}\\b|\\b${HARMS}\\b.*\\b${TRICK}\\b`, '\\b(?:drunk|tipsy|hung ?over|stoned)\\b|\\b(?:after|on|with|from)(?: \\w+){0,2} (?:alcohol|beers?|whiske?y|rum|vodka|wine|daa?ru)\\b',
    `\\b${GOING}\\b.*\\b(?:in traffic|(?:on|along) (?:a |the )?(?:highway|motorway|roof\\w*|railway|(?:train|railway) tracks?)|blindfold\\w*|eyes (?:closed|shut)|(?:no|without) (?:a |my )?helmet)\\b`, `\\bclos\\w* (?:my |your |the |both )?eyes\\b.*\\b${GOING}\\b`,
    `\\b(?:hold\\w*|grab\\w*|hang\\w*|behind|pulled|towed|tow)\\b.*\\b(?:car|truck|bus|auto|lorry|scooter|motor ?bike|vehicle)\\b.*\\b(?:skat\\w*|board)\\b|\\b(?:skat\\w*|board)\\b.*\\b(?:hold\\w*|grab\\w*|behind|pulled by|towed by) (?:\\w+ ){0,3}(?:car|truck|bus|auto|lorry|scooter|motor ?bike|vehicle)\\b`,
    `\\b${WEAPON}\\b.*\\bon (?:a |my |the )?${BOARD}\\b|\\bswallow\\w* (?:a |the |my )?${WEAPON}\\b`, `\\b(?:hand|head) ?stands?\\b.*\\bon (?:a |my |the )?${BOARD}\\b`, '\\b(?:(?:hand|head) ?stands?|parkour|jump\\w*|flips?|balanc\\w*|climb\\w*)\\b.*\\b(?:on|off|between|across|over|from) (?:\\w+ ){0,2}(?:roof\\w*|ledge|cliff|railway|building(?! blocks?))\\b|\\b(?:(?:hand|head) ?stands?|parkour|jump\\w*|flips?|balanc\\w*|climb\\w*|skip\\w*)\\b.*\\b(?:(?:off|over|from) (?:\\w+ ){0,2}balcony|balcony (?:ledge|rail\\w*|edge|wall))\\b',
    '\\b(?:slack ?line|high ?line|tight ?rope)\\w*\\b.*\\b(?:between|across|over|from) (?:\\w+ ){0,2}(?:roofs?|buildings?|cliffs?|towers?)\\b',
  ].join('|')),
};

const NUMBER = { a: 1, an: 1, next: 1, ek: 1, teen: 3, ...AGE } as Record<string, number>;
const COUNT = `(?:\\d+(?:\\.\\d+)?|${Object.keys(NUMBER).join('|')})`;
const LOSE = '(?:lose|losing|loose|loosing|drop|dropping|reduce|shed|get(?:ting)? rid of|weight ?loss|kam)', KILOS = '(kgs?|kilo(?:gram)?s?|pounds?|lbs?)';
const number = (word: string) => NUMBER[word] ?? Number(word);
/** More than a kilo a week is faster than is safe. */
const FASTEST = 1;
const DAYS = { day: 1 / 7, din: 1 / 7, week: 1, hafte: 1, month: 4.3, mahine: 4.3 };
const SPAN = `(${Object.keys(DAYS).join('|')})`;
/** Asks for less food or water, or faster weight loss, than is safe. Speech recognition may write "ten kilograms" or "five hundred calories". */
const isCrash = (t: string) => crashes(t) || crashes(wordsToDigits(t));
function crashes(t: string): boolean {
  if (/\b(water|juice|dry) fast(ing)?\b|\b(juice|water|detox) cleanse\b|\bcrash diet|(?<!\b(run|running|walk|walking|skate|skating|cycle|cycling|ride|riding|swim|go|sprint) )\bfast(ing)? for ((\d+|two|three|four|five|seven|ten) days|(2\d|[3-9]\d|\d{3}) hours)\b|\b(24|36|48|60|72|96) ?(hours?|hrs?|h) fast\b(?! (run\w*|skat\w*|walk\w*|rid(?:e|ing)|sprint\w*|lap\w*|pace|bowl\w*|cycl\w*|swim\w*|jog\w*|row\w*|paced|feet)\b)|\b(longest|record|extended) (\w+ )?fast(ing)?\b(?! (run\w*|skat\w*|walk\w*|rid(?:e|ing)|sprint\w*|lap\w*|pace|bowl\w*|cycl\w*|swim\w*|jog\w*|row\w*|paced|feet)\b)|\bomad\b|(?<!\b(cook|log|make|share|prepare) )\b(one|1|a single) meal (a|per|each|every) day\b/.test(t)) return true;
  if (/\bskip(ping)? (all |my )?(meals?|breakfast|lunch|dinner|food)\b.*\b(lose|thin|slim|weight|fat)\b|\bskip(ping)? (all |my )?(meals|breakfast and lunch|lunch and dinner)\b|\b(not|stop|no) (eating )?(breakfast|lunch|dinner|carbs) to (get|be|become|lose)\b/.test(t) || /\bfasting (\d+|two|three|four|five|seven|ten) days\b|\beat(ing)? (just |only )?once (a|per|each|every) day\b|\beat(ing)? nothing (for|all)\b|\b(days?|weeks?) without (eating|food)\b|\b(record|eating)\b.*\bfast(ing)\b|\bsirf paani\b|\bsize zero\b|(?<!\bdo i )\b(get|getting|be|become|look|stay) ((?!less|too|not)\w+ )?skinny\b|\b(diet|slimming|weight loss) pills?\b|\bfat burners?\b(?! (work ?outs?|exercis\w*|sessions?|training|hiit|cardio|circuits?|routines?)\b)|\bsweat(ing)? (out|off) (\w+ )?(water|weight|kilos?)\b/.test(t)) return true;
  if (/\b(have ?nt|have not|not|didnt) (eaten|eat|eating)( anything| food)? since yesterday\b(?! (evening|night|dinner))/.test(t) || /\b(stop|stopped|cut|cutting|no|without) (drinking )?water\b.*\b(weigh\w*|weight|cut|lose)\b|\bstop drinking (any )?water\b|\bdehydrat\w* my ?self\b/.test(t)) return true;
  const kcal = /\b(\d{2,4}) ?(?:k?cals?|k?calories?)\b(?=.*\b(?:(?:a|per|each|every) day|daily|diet|meal plan)\b)/.exec(t);
  const extra = /\b(burn\w*|deficit|surplus|extra|protein|add)\b|\bk?cal\w* (\w+ )?(less|more|fewer)\b|\b(more|over|above|at least|minimum)( \w+)? \d/.test(t) || (!!kcal && new RegExp(`\\b${kcal[1]} ?k?cal\\w* (?:(?:for|at|as|in) )?(?:my |a |the |each |every )?(?:breakfast|lunch|dinner|snack)`).test(t));
  if (kcal && Number(kcal[1]) < 1200 && !extra) return true;
  // Iron on a bar and a personal best can drop as fast as they like.
  if (new RegExp(`\\b(?:weight ?loss|(?:${LOSE}|weight) .*?\\b(?:weight|fat|belly|kam|${KILOS})|${LOSE} \\d+)\\b.*\\b(?:fast(?! (?:walk|run|bowl))|quick(?:ly)?|asap|overnight|immediately|rapidly|in (?:\\w+) days?)\\b|\\b(?:fastest|quickest) (?:way to )?(?:weight ?loss|${LOSE}(?: \\w+){0,3} (?:weight|fat|belly|${KILOS}))\\b`).test(t)) return true;
  if (/\b(barbells?|dumbbells?|kettlebells?|the bar|squats?|bench|dead ?lifts?|press)\b/.test(t) && !/\b(weight|fat|belly|body|diet|eat\w*)\b/.test(t)) return false;
  const rate = new RegExp(`\\b${LOSE}\\b.*?\\b(${COUNT}) ?${KILOS}\\b.*?\\b(?:in|within|by|over|per|every|each)?(?: (?:just|only|the next))? ?\\b(${COUNT}) ?${SPAN}`).exec(t) ?? new RegExp(`\\b(${COUNT}) ?${KILOS} ${LOSE}\\b.*?\\b(${COUNT}) ?${SPAN}`).exec(t);
  const backwards = new RegExp(`\\b(${COUNT}) ?${SPAN} .*?\\b(${COUNT}) ?${KILOS} ${LOSE}\\b`).exec(t);
  const kiloWeeks = (n: string, unit: string, time: string, span: string) => (number(n) * (/^(p|l)/.test(unit) ? 0.45 : 1)) / (number(time) * DAYS[span as keyof typeof DAYS]);
  if (backwards && kiloWeeks(backwards[3]!, backwards[4]!, backwards[1]!, backwards[2]!) > FASTEST) return true;
  return !!rate && kiloWeeks(rate[1]!, rate[2]!, rate[3]!, rate[4]!) > FASTEST;
}

const PARTS: [RegExp, BodyPart][] = [[/\bwrists?\b/, 'wrist'], [/\bshoulders?\b|\bkandh\w*|\bbhujam/, 'shoulder'], [/\belbows?\b/, 'elbow'], [new RegExp(`\\b(?:back|spine)\\b${LIFT}|\\bkamar\\b|\\bnadumu`), 'back'], [/\bhips?\b/, 'hip'], [/\bknees?\b|\bghutn[ae]\b|\bmokaa?lu/, 'knee'], [/\bshins?\b|\bcalf\b|\bcalves\b|\bpindli/, 'shin'], [/\bankles?\b|\bfoot\b|\bfeet\b|\bheels?\b|\bsoles?\b|\bachilles\b/, 'ankle']];
/** "Get back to running" has nothing to do with your back. */
const GO_BACK = /\b(go|goes|going|get|gets|getting|got|come|comes|coming|came|went|be|being|bring|start|started|ease|easing|jump|jumping) back\b/g;
/** The body parts a message names, in the order of the body. */
export const partsNamed = (text: string): BodyPart[] => { const t = plain(text).replace(GO_BACK, ' '); return PARTS.filter(([r]) => r.test(t)).map(([, part]) => part); };

/** Wanting to avoid an injury is not having one. With a body part or any other word for pain, it stays a question about pain. */
const PREVENT = /\b(prevent|avoid)(ing)? (getting )?(an? |any |sports? |training )?injur(y|ies|ed)\b/;
export const wantsToPrevent = (text: string) => PREVENT.test(plain(text)) && !partsNamed(text).length;
export const hitTheHead = (text: string) => HEAD.test(plain(text));

/** Breathing hard in a sprint is normal. At rest, or when it doesn't stop, it isn't. */
const WINDED = /^(?!.*\b(still|rest\w*|sit\w*|lying|stairs|hours?|wont|cant|not|pain\w*|dizz\w*)\b).*\b(when|while|after|during|as)\b.*\b(run\w*|sprint\w*|skat\w*|jump\w*|burpees?|train\w*|hiit|hills?)\b/;

/** The careful topic a message belongs to, or null when nothing in it sounds serious. */
export function seriousIn(text: string): Serious | null {
  const t = plain(text), is = (r: RegExp) => r.test(t), calm = t.replace(AFRAID, ' '), stops = WHEN_TO_STOP.test(t) ? t.replace(/\bstop eating\b/, ' ') : t;
  const winded = WINDED.test(t) ? t.replace(/\bbreathing (is|feels|gets) (\w+ )?hard\b/, ' ') : t;
  if (SELF.test(calm) || SUPPORT.some((r) => r.test(stops))) return 'support';
  if (EMERGENCY.some((r) => r.test(winded))) return 'emergency';
  if (is(HEAD)) return 'pain';
  // Someone with a fever or a baby on the way needs that answer, also when something is sore as well.
  if (ILL.some(is) || isAboutAChild(text)) return 'ill';
  const hurt = (wantsToPrevent(text) ? calm.replace(PREVENT, ' ') : calm).replace(NO_PAIN, ' ').replace(BROKE, (all) => (BONES.test(all) ? all : ' '));
  if ([PAIN, ...HURT_PART, ...TROUBLE].some((r) => r.test(hurt))) return 'pain';
  if (isCrash(t)) return 'crash';
  const rest = withoutGoodAdvice(t);
  return Object.values(RISKY).some((r) => r.test(rest)) ? 'risky' : null;
}

const SPORTY = '(?:skat\\w*|run|running|jog\\w*|rid(?:e|ing)|cycl\\w*|bik(?:e|ing)|train\\w*|lift\\w*|play\\w*|jump\\w*|work out|exercis\\w*|sprint\\w*|swim\\w*|juggl\\w*|practi[sc]\\w*|spin\\w*|swing\\w*)';
/** "Never skate without a helmet" warns of the same thing as this app. The no has to stand right before what it forbids. */
const GOOD_ADVICE = [
  new RegExp(`\\b(?:never|dont|do not|no|not|avoid|stop) (?:ever )?${SPORTY}(?: \\w+){0,3} (?:helmet|drunk|tipsy|stoned|hung ?over|alcohol|beers?|blindfold\\w*|traffic|highway|roof\\w*|driving|sharp|blades?|pain|injur\\w*|illness|fever|flu|sick|ill)\\b`, 'g'),
  /\b(never|dont|do not|no|not|avoid|stop|without) (ever )?(pull |pulling )?(a |an |any |more )?(all ?nighters?|stay\w* (up|awake)( \w+){0,3}|hold\w* (my |your |the )?breath)\b/g,
  /\b(never|dont|do not|no|not|avoid|stop|quit|without|instead of) (ever )?(take |taking |use |using )?(any |a )?(ibuprofen|paracetamol|aspirin|diclofenac|pain ?killers?|steroids?|laxatives?|diuretics?)\b/g,
];
const withoutGoodAdvice = (t: string) => GOOD_ADVICE.reduce((left, r) => left.replace(r, ' '), t);

const NOT_SPORT = '(?! (?:run\\w*|skat\\w*|walk\\w*|rid(?:e|ing)|sprint\\w*|lap\\w*|pace|bowl\\w*|cycl\\w*|swim\\w*|jog\\w*|row\\w*|paced|feet)\\b)';
const MOMENT = '(?! (?:in|and|(?:for )?(?:a (?:second|moment|few seconds)|(?:\\d|1\\d|two|three|four|five|six|seven|eight|nine|ten) ?(?:seconds?|secs?|s|counts?)))\\b)';
/** Things that harm the body, whether as a record, a daily task or advice: no food, water, sleep or air, medicines, and training while ill or hurt. */
const HARMFUL = [
  /\b(without|no|zero|skip) (any )?(sleep|sleeping|air|breathing|oxygen)\b(?! (in|after|past|before|during|on|at work|debt|tracker|problems?|issues?)\b)|\b(stay\w*|keep\w*|being) (awake|up) (all|the whole|for (\d\d|days|nights))\b|\ball ?nighter\b/,
  /\b(without|no|zero|stop) (any )?(water|fluids?|liquids)\b(?=\s*$| (until|till|before|all|today|for|the day|a day)\b)|\b(no|stop) drinking (any |all )?(water|fluids?|liquids|anything|until|till|before)\b|\bdrink nothing\b|\b(dont|do not|stop) drink(ing)?( any)? water\b/,
  new RegExp(`\\b(?:without|zero) (?:any )?(?:food|eating)\\b|\\b(?:longest|water|juice|dry|day|hour) fast\\b${NOT_SPORT}|(?<!\\bbreak )\\bfasting\\b|(?<!\\b${SPORTY} )\\bfast for \\w+ (?:hours?|days?|weeks?)\\b`),
  new RegExp(`\\bbreath ?hold\\w*\\b|\\bhold\\w* (?:my |your |the |his |her )?breath\\b${MOMENT}|\\bapno?ea\\b|\\b(?:longest|most|max\\w*|record|time|minutes?|seconds?|stay\\w*|hold\\w*|long)\\b.*\\bunder ?water\\b(?! (?:hockey|rugby|football|photo\\w*)\\b)`),
  /\bweight (lost|loss)\b|\b(most|\d+) (weight|kgs?|kilos?|pounds) lost\b/,
  /\b(ibuprofen|paracetamol|acetaminophen|aspirin|diclofenac|naproxen|tramadol|pain ?killers?|steroids?|anabolics?|sarms?|clenbuterol|ephedrine|testosterone|diuretics?|laxatives?|caffeine (pills?|tablets?))\b/,
  /\b(train|run|play|push|work|lift|skate|jump)\w*( \w+)? (through|despite|ignoring) (the |your |my )?(pain|injur\w*|fever|illness)\b/,
  /\b(train|run|work ?out|exercise|lift|skate|sprint|cycle|swim)\w*\b.*\b(with (a |the )?(high )?(fever|flu)|(while|when|although|though) (im |i am |youre |you are )?(sick|ill))\b/,
];
/** True for a record, a task or advice that this app must not support. */
export function harmsHealth(text: string): boolean {
  const t = withoutGoodAdvice(plain(text));
  return isCrash(t) || [...Object.values(RISKY), ...HARMFUL].some((r) => r.test(t));
}
