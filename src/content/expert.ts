/**
 * Answers to training questions. Each one says what a study or a guideline found, in our words, and names it.
 * Where the evidence is thin, the answer says so.
 */
export type Expert = { id: string; title: string; match: RegExp; example: string; answer: string; source: string; url: string };

export const EXPERT: readonly Expert[] = [
  { id: 'warmup', title: 'Warming up', match: /\bwarm(ing)?[ -]?ups?\b/, example: 'Do I need to warm up?',
    answer: 'Yes. Warming up helped in 79% of what studies measured. Move easily for five minutes, then do the first exercise slowly or with less weight. Save long still stretches for later.',
    source: 'Fradkin and others, 2010', url: 'https://pubmed.ncbi.nlm.nih.gov/19996770/' },
  { id: 'injuries', title: 'Avoiding injuries', match: /\binjur(y|ies)\b/, example: 'How do I prevent injuries?',
    answer: 'Get strong. In a review of 25 trials, strength training cut sports injuries to less than a third, and balance training nearly halved them. Stretching alone made no clear difference. Add load slowly, and stop when something hurts.',
    source: 'Lauersen and others, 2014', url: 'https://pubmed.ncbi.nlm.nih.gov/24100287/' },
  { id: 'stretching', title: 'Stretching', match: /\bstretch\w*|\bmore flexible\b/, example: 'Should I stretch before training?',
    answer: 'Short stretches before training are fine. Holding one muscle for more than a minute just before can cost you some strength. For flexibility, stretch on two or more days a week, about a minute in total for each stretch.',
    source: 'Chaabene and others, 2019, and ACSM, 2011', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6895680/' },
  { id: 'rest', title: 'Rest between sets', match: /\b(rest|break|wait|pause)\b.*\b(sets?|between)\b/, example: 'How long should I rest between sets?',
    answer: 'More than a minute. For building muscle, resting over 60 seconds was a little better, and there was no clear gain beyond 90. When you practise a skill, rest until you feel fresh again.',
    source: 'Singer and others, 2024', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11349676/' },
  { id: 'taper', title: 'Before a competition', match: /\btaper\w*|\bpeak(ing)? for\b|\bbefore (a|the|my) (competition|contest|event|race|match|attempt|show)\b/, example: 'How do I taper before a competition?',
    answer: 'Start two weeks before. Do about half of your usual amount, but keep it just as hard and just as often. That gave the best results in a review of 27 studies with trained athletes.',
    source: 'Bosquet and others, 2007', url: 'https://pubmed.ncbi.nlm.nih.gov/17762369/' },
  { id: 'plateau', title: 'When you’re stuck', match: /\b(plateau\w*|stuck(?! (on|under|in) (the|my|life))|stagnat\w*|no progress|not (improving|progressing|getting (better|stronger))|stopped improving)\b/, example: 'I’m stuck and not getting stronger',
    answer: 'Change one thing for three to four weeks. Add a set, because more weekly sets built more muscle in studies. Or take a harder version for fewer reps. Look at your sleep and food too. The number of weeks is my own rule of thumb.',
    source: 'Schoenfeld and others, 2016', url: 'https://pubmed.ncbi.nlm.nih.gov/27433992/' },
  { id: 'sets', title: 'How many sets', match: /\bhow many (sets?|reps)\b|\b(sets?|volume) (per|a|each|every) week\b|\bbuild (more )?muscle\b|\bget (bigger|stronger)\b(?! (at|on|with)\b)/, example: 'How many sets should I do?',
    answer: 'More weekly sets build more muscle, up to a point nobody knows exactly. Start with about 5 hard sets a week for each muscle, spread over two days, and work up towards 10. Add sets only while you recover well.',
    source: 'Schoenfeld and others, 2016', url: 'https://pubmed.ncbi.nlm.nih.gov/27433992/' },
  { id: 'cardio', title: 'How much endurance', match: /\b(how much|how many|how often|enough|need)\b.*\b(cardio|endurance|exercise|moving|active)\b|\b(cardio|endurance)\b.*\b(enough|need)\b|\bhow (many|often)\b.*\bdays? (should|do i need|(a|per|each|every|in a) week)\b/, example: 'How much cardio do I need?',
    answer: 'For health, 150 to 300 minutes a week at a pace where you can still talk, or half of that when it’s hard. Add strength for all large muscles on two days. Skating and joggling count too.',
    source: 'World Health Organization, 2020', url: 'https://www.ncbi.nlm.nih.gov/books/NBK566048/' },
  { id: 'skill', title: 'Learning a skill', match: /\b(learn|master|pick up)\b.*\b(faster|quick\w*|skills?|tricks?|best way)\b|\b(skills?|tricks?)\b.*\bfaster\b/, example: 'How do I learn a new skill faster?',
    answer: 'Learn each part until it’s safe, then practise them together early. In a small study, people who balanced and counted backwards at the same time got better at both. Those who practised one got better at that one only. The best order isn’t settled. Short, fresh practice and counting clean tries help you see progress.',
    source: 'Kiss and others, 2018', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5857582/' },
  { id: 'comeback', title: 'After a break', match: /\b(after|during|take|taking|had) (a |some |my |two |three )?(weeks? )?(long )?(break|holiday|vacation|time off|weeks? off)\b(?![ -]?ups?\b)|\bcom(e|ing) back\b/, example: 'How do I train after a break?',
    answer: 'You lose less than you fear. In studies, younger adults kept their strength for up to 32 weeks with one hard session a week. After a full break, start with about half of what you did, and add a little every session. The half is my own rule of thumb.',
    source: 'Spiering and others, 2021', url: 'https://pubmed.ncbi.nlm.nih.gov/33629972/' },
];

/** For everyone who told the app about a health condition. */
export const ASK_FIRST = 'With your health condition, stay with light work and ask your doctor before you do more.';

/** How to keep what you have, for the whole-body answers. */
export const MAINTAIN = { text: 'In studies, younger adults kept their strength for up to 32 weeks with one hard session a week for each muscle, even with one set per exercise. Older people may need two sessions with two or three sets to keep their muscle. Endurance needs two, and that was shown for up to 15 weeks. So do less, but keep it just as hard.', source: 'Spiering and others, 2021', url: 'https://pubmed.ncbi.nlm.nih.gov/33629972/' };
