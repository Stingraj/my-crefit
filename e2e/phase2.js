/**
 * Training and skills in phone-sized browser windows: past workouts, corrections, own tricks,
 * own targets, workouts with weights, notes and trends. After the first screen everything runs offline.
 * Start the app first (`npm run web`), then: node e2e/phase2.js [folder for screenshots]
 * The three parts use separate phones and run one after the other, because drawing Mo without a graphics card is slow.
 * PART=records, PART=skills or PART=workouts runs only one.
 */
const { URL, ok, run, phone, onboard } = require('./phone');

const value = (p, label) => p.page.getByLabel(label, { exact: true }).filter({ visible: true }).last().inputValue();
const row = (p, name) => p.page.getByRole('button', { name }).filter({ visible: true }).last().innerText();
const gone = async (p, name) => { await p.page.waitForTimeout(600); return !(await p.page.getByRole('button', { name }).filter({ visible: true }).count()); };

async function offlinePhone(browser) {
  const p = await phone(browser);
  p.asked = [];
  p.page.on('dialog', (d) => { p.asked.push(d.message()); return d.accept(); });
  await p.page.goto(URL, { timeout: 180000 });
  await p.see('Hi, I’m Mo. Let’s move.', 120000);
  await onboard(p);
  await p.see('I don’t know your level yet');
  await p.context.setOffline(true);
  return p;
}

/** Past workouts, corrections, trends and deleting. */
async function records(browser) {
  const p = await offlinePhone(browser);
  const log = async (weeks, reps) => {
    await p.tab('Train'); await p.tap('Log a past workout');
    for (let i = 0; i < weeks; i++) await p.tap('A week earlier');
    await p.tap('Add an exercise'); await p.fill('Search', 'diamond'); await p.tap(/^Diamond push-up/);
    await p.fill('Diamond push-up set 1, reps', reps[0]);
    for (let i = 1; i < reps.length; i++) { await p.tap('Add a set'); await p.fill(`Diamond push-up set ${i + 1}, reps`, reps[i]); }
  };
  await p.tab('Train'); await p.tap('Log a past workout'); await p.tap('Go back'); ok(!p.asked.length, 'an untouched form closes without a question');
  await p.tap('Log a past workout'); await p.tap('A week earlier'); await p.tap('Add an exercise'); await p.tap('Go back');
  ok(await p.see('How long did it take?'), 'leaving the exercise list returns to the form'); await p.tap('Go back');
  ok(p.asked.some((q) => q.startsWith('Leave without saving?')), 'a changed form asks before it is lost');
  await log(5, [6, 5]); await p.tap('Save workout'); ok(await p.see('Your first record here'), 'a past workout is saved'); await p.tap('Done');
  await log(1, [80, 7]); await p.shot('63-log'); await p.tap('Save workout');
  ok(await p.see('New best: 80 reps, up from 6'), 'a mistyped set becomes a record');
  await p.tap('Edit this session'); await p.fill('Diamond push-up set 1, reps', 8); await p.tap('Save changes');
  ok(await p.see('New best: 8 reps, up from 6'), 'correcting the set corrects the record'); await p.shot('64-review');
  await p.tap(/^Diamond push-up/); ok(await p.see('Your best is 8 reps. Aim for 9 reps next time.'), 'the next practice follows from the record'); await p.shot('65-record');
  await p.tap('Go back'); await p.tap('Done');

  await log(0, [9]); await p.tap('Add an exercise'); await p.fill('Search', '5 k'); await p.shot('66-picker');
  await p.fill('Search', 'easy'); await p.tap(/^Easy/); await p.tap('Save workout'); await p.see('How did it feel?'); await p.tap('Done');
  await p.tab('Progress'); ok(await p.see(/by this point last week/i), 'the week is compared with the one before'); await p.shot('75-week');
  await p.tap('Month', 'radio'); ok(await p.see('This month'), 'Progress shows the month'); await p.shot('76-month');
  await p.tap('Year', 'radio'); ok(await p.see('This year'), 'Progress shows the year'); await p.shot('77-year');

  await p.tap(/^Diamond push-up, .*reps/).catch(() => p.tap(/^Diamond push-up/)); await p.see('Practice history'); await p.shot('78-history');
  for (const reps of [/9 reps/, /8 reps; 7 reps/]) { await p.tap(reps); await p.tap('Delete this session'); await p.see('Practice history'); }
  await p.tap('Go back');
  await p.tab('Progress'); ok(await p.see('6 reps'), 'deleting sessions brings back the older record');
}

/** Own tricks with own milestones, notes, and changed targets. */
async function skills(browser) {
  const p = await offlinePhone(browser);
  await p.tab('Train'); await p.tap('Skills', 'radio'); await p.tap('Add a skill'); await p.fill('Name', 'Varial kickflip');
  await p.fill('Clean tries', 3); await p.fill('Good days for Consistent', 1); await p.fill('Good days for Mastered', 4); await p.shot('66-own-skill');
  await p.tap('Save skill'); ok(await p.see('Not started'), 'an own trick starts at the first stage');
  await p.tap('Practise Varial kickflip');
  for (let i = 0; i < 4; i++) await p.tap('Clean');
  for (let i = 0; i < 6; i++) await p.tap('Missed');
  await p.shot('67-tries'); await p.tap('Finish session'); // Not saved by hand. The counted tries must still be there.
  ok(await p.see('How did it feel?'), 'counted tries are kept when the session is finished'); await p.tap('Done');
  await p.tab('Train'); ok(/Consistent/.test(await row(p, /^Varial kickflip/)), 'its stage follows the user’s own milestones'); await p.shot('68-skills');
  await p.tap(/^Varial kickflip/); ok(await p.see('4, or 40%') && await p.see('Missed'), 'clean and missed tries are counted');
  await p.tap('Write a note'); await p.fill('New note', 'Scoop with the back foot'); await p.tap('Save note'); ok(await p.see('Scoop with the back foot'), 'a note is saved'); await p.shot('69-skill');
  await p.tap('Edit this exercise'); ok(await p.see('This can’t change any more'), 'how a trick is counted is locked once it has records');
  await p.fill('Clean tries', 6); await p.tap('Save changes'); ok(await p.see('Learning'), 'a stricter target changes the stage at once');
  await p.tap('Go back');

  await p.tap('Skate tricks'); await p.tap(/^Heelflip/); await p.tap('Your record', 'radio');
  await p.tap('Change what counts'); await p.fill('Good days for Mastered', 12); await p.shot('70-goal'); await p.tap('Save');
  ok(await p.see(/Mastered with 12/), 'the target of a built-in skill can be changed');
  await p.tap('Change what counts'); await p.tap('Use MOTION’s target'); ok(await p.see(/Mastered with 6/), 'and set back to the standard');
  await p.tap('Go back'); await p.tap('Go back');

  await p.tap(/^Varial kickflip/); await p.tap('Edit this exercise'); await p.tap('Remove this skill');
  await p.see('More skills'); ok(await gone(p, /^Varial kickflip/), 'a removed trick leaves the library');
  await p.tab('Progress'); ok(/Varial kickflip/.test(await row(p, /^Varial kickflip/)), 'its records stay in the history');
}

/** Categories, a workout with weights, a restart and the night look. */
async function workouts(browser) {
  const p = await offlinePhone(browser);
  await p.tab('Train'); await p.tap('Exercises', 'radio');
  ok(await p.see('Calisthenics') && await p.see('Spins and rotations'), 'Train shows the categories'); await p.shot('60-train');
  await p.tap(/^Strength/); ok(await p.see('Bench press'), 'a category lists its exercises'); await p.shot('61-category');
  await p.tap(/^Bench press/); ok(await p.see('Think about'), 'an exercise opens on its lesson before the first practice'); await p.shot('62-lesson');
  await p.tap('Go back'); await p.tap('Go back');

  await p.tap('Workouts', 'radio'); await p.tap('Build a workout'); await p.fill('Name', 'Heavy day');
  await p.tap('Add an exercise'); await p.fill('Search', 'plank'); await p.tap(/plank/i);
  await p.tap('Add an exercise'); await p.fill('Search', 'bench press'); await p.tap(/^Bench press/);
  await p.tap('Move Bench press up'); await p.fill('Bench press, sets', 2); await p.shot('71-builder'); await p.tap('Save workout');
  ok(await p.see(/^2 × /), 'a workout can be built'); await p.shot('72-workout');
  await p.tap('Start workout');
  await p.fill('kilograms', 40); await p.shot('73-lift'); await p.tap(/^Save set 1/); ok(await p.see(/^Next: Set 2 of 2/), 'the rest says what comes next'); await p.page.waitForTimeout(2200); await p.tap('Skip the rest');
  ok(await value(p, 'kilograms') === '40', 'the weight stays for the next set');
  await p.fill('kilograms', 42.5); await p.tap(/^Save set 2/); await p.tap('Next exercise');
  await p.tap('Add an exercise'); await p.fill('Search', 'burpee'); await p.tap(/^Burpee/); ok(await p.see('Target: 3 sets of 10 reps'), 'an exercise can be added while training');
  await p.tap(/^Save set 1/); await p.tap('Finish session'); ok(await p.see('How did it feel?'), 'the session ends with a review');
  await p.tap(/^Bench press/); ok(await p.see(/42.5 kg for/), 'the heaviest set is the record'); ok(await p.see(/Rest about ([2-9]|1\d) seconds/), 'rest between sets is recorded'); await p.shot('74-lift-record');
  await p.tap('Go back'); await p.tap('Done');

  await p.context.setOffline(false);
  await p.page.reload(); await p.see('You trained today.', 60000);
  await p.tab('Train'); ok(await p.see('Heavy day', 20000), 'everything written offline is there after a restart');
  await p.page.emulateMedia({ colorScheme: 'dark' }); ok(await p.dark(), 'the night look follows the phone');
  await p.shot('80-train-dark'); await p.tab('Progress'); await p.shot('81-progress-dark'); await p.tap(/^Bench press/); await p.shot('82-record-dark');
}

const parts = { records, skills, workouts };
run(async (browser) => { for (const part of process.env.PART ? [parts[process.env.PART]] : Object.values(parts)) await part(browser); });
