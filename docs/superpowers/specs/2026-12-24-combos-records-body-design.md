# Combos, record book and whole-body coach

**Why.** MOTION is about combining things: skating while juggling, strength on one leg, three skills without a stop.
The user has broken national and world records this way. So the app should give ideas, teach combinations, keep the
official records next to the personal ones, and have a coach who looks after the whole body.

The user asked to build it without another round of questions. The choices below are mine and easy to change.

## 1. Combos

A combo is an exercise made of other exercises. It is stored in `exercises` with two new columns, `parts` and `style`
(`together` = at the same time, `row` = one after another). That way records, stages, notes, videos, workouts, sync and
export work for combos without new code. A separate table would have needed all of that again.

- **Ready combos** in `src/content/combos.ts`, each with a full lesson.
- **Ideas** come from fixed rules in `src/domain/combos.ts`, also offline. A pair must leave hands and feet free for each
  other. Never offered: missing equipment, a painful place, too hard with a health condition, a swinging staff, sword or
  weight on the move. Skills you already have come first, then weak areas and goals.
- **Your own** combo from any two to five exercises. What clashes is pointed out, not forbidden.
- **Steps**: each part alone for one good day (safety), then both together in the easy version, then the full version.
  Studies on doing two things at once favour practising them together early, so the app does not ask for perfection first.
- **A combo is harder than its parts**: one level up when done at the same time. It loads everything its parts load.
- Mo performs the known pairs: legs from one move, arms from the other.
- Train opens on Combos. Today shows one idea a day.

## 2. Record book

Table `official_records`: records the user holds, held before, or wants to break. National, world or other, with the
mark, the date, the organisation and a note. **The user types them in. The app never claims to know a current record.**

- A goal can be linked to an exercise or combo. If both are counted the same way, the page shows best against mark and the
  next step (about 5% more).
- With a date: build, then a lighter last two weeks (about half the amount, same effort), then rest.
- A checklist for proof, from the evidence guide of Guinness World Records. The rules of the record itself always win.
- "I broke it" turns a goal into a held record and keeps the old mark. A result that isn't better is refused.

## 3. Whole body

Eight areas, the same as in the Body Check. Areas that belong to your goals should grow, the others should be kept.
Growing: two days a week. Keeping: one day a week, for running two. States: Growing, Kept, Due, Fading (over two weeks),
Not started, Resting (hurts). One tap makes a session from what is still missing this week. It leaves out what hurts, what
needs missing equipment and hard work for an area trained yesterday. To keep strength it asks for fewer sets, not easier ones.

No score for the body and nothing about looks (see PLAN.md).

## 4. Mo

New answers from fixed rules: combo ideas, official records, the whole body, and training questions (sets, rest, warm-up,
plateau, learning a skill, avoiding injuries, staying in shape, the last weeks before an attempt). Safety answers still come
first. Each training answer names its source.

## Sources

- Strength is kept for up to 32 weeks with one session a week and one set per exercise if the effort stays high, endurance
  for up to 15 weeks with two sessions: Spiering and others, 2021, <https://pubmed.ncbi.nlm.nih.gov/33629972/>
- 150 to 300 active minutes a week and strength for all major muscles on two days: WHO, 2020, <https://www.ncbi.nlm.nih.gov/books/NBK566048/>
- Balance, agility and coordination two or three days a week, stretching two days: ACSM, 2011, <https://pubmed.ncbi.nlm.nih.gov/21694556/>
- Two weeks with 41 to 60% less, same effort: Bosquet and others, 2007, <https://pubmed.ncbi.nlm.nih.gov/17762369/>
- Two things at once are learned better together, tested on balance: 2018, <https://pmc.ncbi.nlm.nih.gov/articles/PMC5857582/>.
  Whether to start alone is not settled, so step one is there for safety only.
- More sets build more muscle: Schoenfeld and others, 2016, <https://pubmed.ncbi.nlm.nih.gov/27433992/>
- Rest longer than 60 seconds helps a little, no clear gain over 90: Singer and others, 2024, <https://pmc.ncbi.nlm.nih.gov/articles/PMC11349676/>
- Strength training cut sports injuries to under a third, stretching didn't: Lauersen and others, 2014, <https://pubmed.ncbi.nlm.nih.gov/24100287/>
- Warming up helped in 79% of the measures: Fradkin and others, 2010, <https://pubmed.ncbi.nlm.nih.gov/19996770/>.
  Long static stretches (over 60 seconds a muscle) cost strength: Chaabene and others, 2019, <https://pmc.ncbi.nlm.nih.gov/articles/PMC6895680/>
- Two independent witnesses and a video from start to finish: <https://www.guinnessworldrecords.com/records/how-to-collect-and-submit-evidence/>

One day a week for balance and mobility, and two for a skill, are MOTION's own rules of thumb. The page says so.
