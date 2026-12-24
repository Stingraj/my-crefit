/**
 * The activity history: filters, totals by week, month and year, running records, and how correcting
 * or deleting a run changes all of them, the running level and the coach. One phone types its runs in,
 * the other records one with a made-up GPS signal.
 * Start the app first (`npm run web`), then: node e2e/history.js [folder for screenshots]
 * Both parts run at the same time. PART=typed runs only one.
 */
const { URL, ok, run, phone, onboard } = require('./phone');
const { runner } = require('./gps');

const TODAY = '2026-03-18T10:00:00'; // A Wednesday in the middle of a month, so no period ends in between.

/** Everything except the kilometre, so the running level can only come from runs. */
async function bodyCheck(p) {
  const next = () => p.tap('Save and continue');
  await p.tap('Start the Body Check'); await p.tap('Start the first test');
  for (const answer of ['All of that, and a pistol squat on each leg', 'They reach, and my back stays flat', 'Palms flat on the floor']) { await p.tap(answer, 'radio'); await next(); }
  for (const seconds of [60, 60, 130]) { await p.fill('seconds', seconds); await next(); }
  await p.fill('Push-ups', 41); await next(); await p.fill('seconds', 60); await next(); await p.fill('Pull-ups', 11); await next();
  await p.tap('Not today'); await p.tap('Save and see my levels'); await p.see('Your levels'); await p.tap('Back to Today').catch(() => p.page.goto(URL));
}

const rowOf = (p) => async (name, text) => { try { await p.page.getByRole('button', { name }).filter({ visible: true, hasText: text }).last().waitFor(); return true; } catch { return false; } };

async function typed(browser) {
  const p = await phone(browser);
  p.page.on('dialog', (d) => d.accept());
  await p.page.clock.setSystemTime(new Date(TODAY));
  await p.page.goto(URL, { timeout: 180000 });
  await p.see('Train your body. Master your skills.', 120000);
  await onboard(p); await p.see('I don’t know your level yet'); await bodyCheck(p);

  const field = (label) => p.page.getByLabel(label, { exact: true }).filter({ visible: true }).last();
  const row = rowOf(p);
  const level = async (text) => { try { await p.page.getByLabel(text).filter({ visible: true }).last().waitFor(); return true; } catch { return false; } };
  const logRun = async (weeks, km, minutes) => {
    await p.tab('Progress'); await p.tap('Log a past workout');
    for (let i = 0; i < weeks; i++) await p.tap('A week earlier');
    await p.tap('Add an exercise'); await p.fill('Search', 'easy run'); await p.tap(/^Easy run/);
    await p.fill('Easy run set 1, kilometres', km); await p.fill('Easy run set 1, minutes', minutes);
  };

  await logRun(1, 5, 30); await p.tap('Save workout'); await p.see('How did it feel?'); await p.tap('Done');
  await logRun(0, 10.1, 58);
  ok(await field('minutes').inputValue() === '58', 'the length of the session follows the time of the run');
  await p.tap('Save workout'); await p.see('How did it feel?'); await p.tap('Done');
  await p.tap('Log a past workout'); await p.tap('Add an exercise'); await p.fill('Search', 'diamond'); await p.tap(/^Diamond push-up/); await p.tap('Save workout'); await p.see('How did it feel?'); await p.tap('Done');

  await p.tab('Progress'); ok(await row(/^Runs and records/, '10.1 km'), 'Progress shows the longest run'); await p.shot('h1-progress');
  ok(await level('Running: Skilled. Moved up through your sessions'), 'two runs of 5 km and more raise the running level'); await p.shot('h2-level');

  await p.tap(/^Runs and records/);
  ok(await p.see('15.1 km') && await p.see('2 runs, 1 h 28 min'), 'the month adds up both runs'); await p.shot('h3-runs');
  ok(await row(/^Longest run/, '10.1 km') && await row(/^Best 5 km/, '30:00') && await row(/^Best 10 km/, '58:00'), 'longest run, best 5 km and best 10 km are shown');
  ok(await p.see('Not yet'), 'a distance without a time says so');
  await p.tap('Week', 'radio'); ok(await p.see('5.1 km more than by this point last week') && await p.see('16 to 22 March'), 'the week is compared with the same stretch before');
  await p.tap('The week before'); ok(await p.see('Last week') && await p.see('1 run, 30 min'), 'an arrow goes one week back'); await p.shot('h4-last-week');
  await p.tap('The week after'); await p.tap('Year', 'radio'); ok(await p.see('This year') && await p.see('15.1 km'), 'the year adds up everything');
  await p.tap('Workouts', 'radio'); ok(await p.see('1 workout') && await row(/^Diamond push-up/, '1 set'), 'the workout filter leaves out runs');
  await p.tap('Skates', 'radio'); ok(await p.see('No skate sessions'), 'an empty filter says so'); await p.shot('h5-empty');
  await p.tap('All', 'radio'); ok(await p.see('3 sessions, 15.1 km'), 'everything is listed together'); await p.shot('h6-all');

  await p.tap(/^Best 10 km/); ok(await p.see('Edit this session'), 'a record opens the run it came from');
  await p.tap('Edit this session'); await p.fill('Easy run set 1, kilometres', 4); await p.fill('Easy run set 1, minutes', 22);
  ok(await field('minutes').inputValue() === '22', 'the session gets shorter with the run'); await p.shot('h7-edit');
  await p.tap('Save changes'); ok(await p.see(/yesterday, 22 minutes/), 'the corrected run is saved'); await p.tap('Done');
  ok(await p.see('3 sessions, 9 km') && await row(/^Longest run/, '5 km'), 'the correction changes the totals and the longest run');
  ok(!(await p.page.getByRole('button', { name: /^Best 10 km/ }).filter({ visible: true }).count()), 'and takes back the best 10 km'); await p.shot('h8-corrected');
  await p.tap('Go back'); ok(await level('Running: Not tested'), 'and the running level');
  await p.page.goto(`${URL}/ladder/engine`); ok(await p.see('1 of 2 days', 20000), 'the ladder counts the run that is left'); await p.shot('h9-ladder');

  await p.page.goto(`${URL}/history?filter=run`); await p.see('2 runs, 52 min', 20000);
  await p.tap(/^Easy run, Yesterday/); await p.tap('Delete this session');
  ok(await p.see('1 run, 30 min') && await row(/^Longest run/, '5 km'), 'deleting a run takes it out of the totals');
  await p.tap(/^Easy run/); await p.tap('Delete this session');
  ok(await p.see('No runs') && !(await p.page.getByText('Running records').filter({ visible: true }).count()), 'without runs there are no records'); await p.shot('h10-none');

  await p.page.goto(URL); await p.see('Good morning', 20000);
  await logRun(0, 3.2, 20); await p.tap('Save workout'); await p.see('How did it feel?'); await p.tap('Done'); await p.see('Log a past workout');
  await p.page.goto(`${URL}/coach`); ok(await p.see('Longest run: 3.2 km', 20000) && await p.see('3.2 km in 1 run this week'), 'the coach shows the runs it looked at'); await p.shot('h11-coach');
  await p.page.emulateMedia({ colorScheme: 'dark' }); await p.page.goto(`${URL}/history?filter=run`); ok(await p.see('1 run, 20 min', 20000) && await p.dark(), 'History has a night look'); await p.shot('h12-dark');
  await p.page.setViewportSize({ width: 320, height: 640 }); await p.shot('h13-small');
}

async function recorded(browser) {
  const p = await runner(browser);
  const row = rowOf(p);
  await p.page.evaluate(() => { localStorage.asked = '1'; });
  await p.tap('Start a run'); await p.see(/GPS is ready/); await p.tap('Easy run', 'radio'); await p.go('Start run'); await p.gps({ speed: 3.2 }); await p.ahead(1700);
  await p.tap('Pause'); const km = await p.distance(); await p.tap('Finish run'); await p.see('Run saved'); await p.tap('Done');
  await p.tab('Progress'); await p.tap(/^Runs and records/);
  ok(km > 5 && await p.see(`${km.toFixed(1).replace('.0', '')} km`) && await p.see(/^1 run, /), `a recorded run is in the history (${km} km)`); await p.shot('g1-recorded');
  ok(await row(/^Best 1 km/, /\d:\d\d/) && await row(/^Best 5 km/, /\d\d:\d\d/), 'its fastest kilometre and 5 km are records');
  await p.tap(/^Best 1 km/); await p.tap('Edit this session'); await p.fill('Easy run set 1, kilometres', 3); await p.tap('Save changes');
  ok(await p.see(/You corrected these numbers by hand/), 'the run says that it was corrected'); await p.tap('Go back');
  ok(await p.see('3 km') && await row(/^Longest run/, '3 km') && !(await p.page.getByRole('button', { name: /^Best \d/ }).filter({ visible: true }).count()), 'a correction takes back the recorded best times'); await p.shot('g2-corrected');
  await p.tap(/^Longest run/); await p.tap('Delete this session');
  ok(await p.see('No runs'), 'deleting the recorded run empties the history');
  await p.page.goto(URL); await p.tab('Train'); await p.tap(/^Running/); await p.see('Start a run'); ok(!(await p.page.getByText('Longest run').filter({ visible: true }).count()), 'and the records on the Running page');
}

const parts = { typed, recorded };
run((browser) => Promise.all((process.env.PART ? [parts[process.env.PART]] : Object.values(parts)).map((part) => part(browser))));
