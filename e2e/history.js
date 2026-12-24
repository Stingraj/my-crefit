/**
 * The history: filters, totals by week, month and year, running records, and how correcting or deleting a run
 * changes all of them, the running level and Mo's answers. One phone types its runs in, the other records one with a made-up GPS signal.
 * Start the app first (`npm run web`), then: node e2e/history.js [folder for screenshots]
 * Both parts run at the same time. PART=typed runs only one.
 */
const { URL, ok, run, phone, onboard, fakeGps } = require('./phone');

async function open(browser, time) {
  const p = await phone(browser);
  p.asked = [];
  p.answer = true;
  p.page.on('dialog', (d) => { p.asked.push(d.message()); return p.answer ? d.accept() : d.dismiss(); });
  if (time) await p.page.clock.setSystemTime(new Date(time)); else { await p.page.clock.install(); await p.page.addInitScript(fakeGps); }
  await p.page.goto(URL, { timeout: 180000 });
  await p.see('Hi, I’m Mo. Let’s move.', 120000);
  await onboard(p);
  await p.see('Start the Body Check');
  const button = (name) => p.page.getByRole('button', { name }).filter({ visible: true });
  /** A row with this name shows this value. */
  p.row = async (name, value) => { try { await button(name).filter({ hasText: value }).last().waitFor(); return true; } catch { return false; } };
  p.none = async (name) => !(await button(name).count());
  p.value = (label) => p.page.getByLabel(label, { exact: true }).filter({ visible: true }).last().inputValue();
  p.done = async () => { await p.see('How did it feel?'); await p.tap('Done'); };
  return p;
}

async function typed(browser) {
  const p = await open(browser, '2026-03-18T10:00:00'); // A Wednesday in the middle of a month, so no period ends in between.
  const log = async (weeks, km, minutes) => {
    await p.tab('Progress'); await p.tap('Log a past workout');
    for (let i = 0; i < weeks; i++) await p.tap('A week earlier');
    await p.tap('Add an exercise'); await p.fill('Search', 'easy run'); await p.tap(/^Easy run/);
    await p.fill('Easy run set 1, kilometres', km); await p.fill('Easy run set 1, minutes', minutes);
  };
  await p.tab('Progress'); ok(await p.see('Your first session appears here. You can also type in one you already did.'), 'an empty history says what to do');
  await log(1, 5, 30); await p.tap('Save workout'); await p.done();
  await log(0, 101, 58); p.answer = false; await p.tap('Save workout');
  ok(p.asked.length === 1 && /101 km in 58:00 is faster than the world record/.test(p.asked[0]), 'a slip in the distance is asked about'); ok(await p.see('Log a past workout'), 'and saying no goes back to the form');
  await p.fill('Easy run set 1, kilometres', 10.1); await p.tap('Save workout'); ok(p.asked.length === 2 && /10\.1 km is more than twice your longest run, 5 km/.test(p.asked[1]), 'a run far beyond the longest one is asked about too');
  p.answer = true; ok(await p.value('minutes') === '58', 'the length of the session follows the time of the run'); await p.shot('h0-form');
  await p.tap('Save workout'); await p.done();
  await p.tap('Log a past workout'); await p.tap('Add an exercise'); await p.fill('Search', 'diamond'); await p.tap(/^Diamond push-up/); ok(await p.value('minutes') === '30', 'other workouts start with half an hour'); await p.tap('Save workout'); await p.done();

  await p.tab('Progress'); ok(await p.row(/^Easy run, Yesterday/, '10.1 km'), 'Progress lists the latest sessions'); await p.shot('h1-progress', true);
  await p.tap('See your whole history');
  ok(await p.see('1 h 58 min') && await p.see('3 sessions, 15.1 km') && await p.see('Nothing by this point last month'), 'the month adds up everything'); await p.shot('h2-all', true);
  await p.tap('Runs', 'radio'); ok(await p.see('15.1 km') && await p.see('2 runs, 1 h 28 min') && await p.none(/^Diamond/), 'Runs shows only runs, by distance');
  ok(await p.row(/^Longest run/, '10.1 km') && await p.row(/^Fastest 5 km/, '30:00') && await p.row(/^Fastest 10 km/, '58:00') && await p.none(/^Fastest 1 km/), 'running records come from typed runs too'); await p.shot('h3-runs', true);
  await p.tap('Week', 'radio'); ok(await p.see('5.1 km more than by this point last week') && await p.see('16 to 22 March'), 'a week is compared with the same stretch before');
  await p.tap('Earlier week'); ok(await p.see('Last week') && await p.see('1 run, 30 min') && await p.none(/^Earlier week$/), 'the arrow goes back as far as there is something'); await p.shot('h4-last-week');
  await p.tap('Later week'); await p.tap('Year', 'radio'); ok(await p.see('This year') && await p.see('15.1 km'), 'the year adds up everything');
  await p.tap('Workouts', 'radio'); ok(await p.see('1 workout') && await p.row(/^Diamond push-up/, '30 min') && await p.none(/^Fastest/), 'Workouts leaves out runs');
  ok(!(await p.page.getByRole('radio', { name: 'Skates' }).filter({ visible: true }).count()), 'nothing is offered that was never done');
  await p.tap('All time', 'radio'); await p.tap('All', 'radio'); ok(await p.see('3 sessions, 15.1 km') && await p.none(/^(Earlier|Later)/), 'all time has no arrows'); await p.shot('h5-ever');

  await p.tap(/^Fastest 10 km/); ok(await p.see('Edit this session'), 'a record opens the run it came from');
  await p.page.goto(`${URL}/ladder/engine`); ok(await p.see('Below your Body Check level', 20000) || await p.row(/10 km/, '1 of 2'), 'the running path counts both runs'); await p.shot('h6-ladder');
  await p.page.goto(`${URL}/exercise/engine-2`); ok(await p.see('2 of 2 good days.', 20000) || await p.see(/^2 of 2 good days/), 'and so does the step for 5 km'); ok(await p.see(/Every run that far counts, whatever you saved it as/), 'which says so'); await p.shot('h7-step', true);

  await p.page.goto(`${URL}/history?filter=run&period=ever`); await p.see('2 runs, 1 h 28 min', 20000); await p.tap(/^Easy run, Yesterday/);
  await p.tap('Edit this session'); await p.fill('Easy run set 1, kilometres', 4); await p.fill('Easy run set 1, minutes', 22); ok(await p.value('minutes') === '22', 'the session gets shorter with the run');
  await p.tap('Save changes'); await p.see('How did it feel?'); await p.tap('Done');
  ok(await p.see('2 runs, 52 min') && await p.row(/^Longest run/, '5 km') && await p.none(/^Fastest 10 km/), 'a correction changes totals and takes back records'); await p.shot('h8-corrected', true);
  await p.page.goto(`${URL}/exercise/engine-2`); ok(await p.see(/^1 of 2 good days/, 20000), 'and the running step');
  await p.page.goto(`${URL}/history?filter=run&period=ever`); await p.see('2 runs, 52 min', 20000);
  await p.tap(/^Easy run, Yesterday/); await p.tap('Delete this session'); ok(await p.see('1 run, 30 min'), 'deleting a run takes it out of the totals');
  await p.page.goto(`${URL}/coach`); await p.page.getByLabel(/^(Message|Ask)/).filter({ visible: true }).last().waitFor({ timeout: 20000 });
  await p.page.getByLabel(/^(Message|Ask)/).filter({ visible: true }).last().fill('What is my fastest 5 km?'); await p.tap(/^Send/); ok(await p.see(/^Fastest 5 km: 30:00/), 'Mo answers with the same record'); await p.shot('h9-mo');
  await p.tap('See my runs'); ok(await p.see('1 run, 30 min'), 'and opens the runs');
  await p.tap(/^Easy run/); await p.tap('Delete this session'); ok(await p.see('1 session') && await p.none(/^Longest run/), 'without runs there are no running records');
  await p.page.emulateMedia({ colorScheme: 'dark' }); await p.page.setViewportSize({ width: 320, height: 640 }); ok(await p.dark(), 'History has a night look'); await p.shot('h10-dark-small');
}

async function recorded(browser) {
  const p = await open(browser);
  const gps = (values) => p.page.evaluate((v) => { Object.assign(window.gps, v); }, values);
  const distance = async () => Number(((await p.page.getByLabel(/^\d+\.\d+ kilometres$/).filter({ visible: true }).last().getAttribute('aria-label')) ?? '').split(' ')[0]);
  await p.page.evaluate(() => { localStorage.asked = '1'; });
  await p.tap('Start a run'); await p.see(/GPS is ready/); await p.tap('Easy run', 'radio'); await p.tap('Start run'); await p.page.getByRole('button', { name: 'Pause', exact: true }).filter({ visible: true }).waitFor();
  await gps({ speed: 3.2 }); await p.page.clock.fastForward(1700_000);
  for (let before = -1, i = 0; i < 15; i++) { await p.page.waitForTimeout(1200); const now = await distance(); if (now - before < 0.02) break; before = now; }
  await p.tap('Pause'); const km = await distance(); await p.tap('Finish run'); await p.see('Run saved'); await p.tap('Done');
  await p.page.clock.fastForward(60_000); // The moment to celebrate is over. From now on, Done leads back to where the run was opened.
  await p.tab('Progress'); await p.tap('See your whole history');
  const shown = `${km.toFixed(1).replace('.0', '')} km`;
  ok(km > 5 && await p.see(new RegExp(`^1 session, ${shown.replace('.', '\\.')}$`)), `a recorded run is in the history (${km} km)`); await p.shot('g1-recorded', true);
  ok(await p.row(/^Fastest 1 km/, /\d:\d\d/) && await p.row(/^Fastest 5 km/, /\d\d:\d\d/), 'its fastest kilometre and 5 km are records');
  await p.tap(/^Fastest 1 km/); await p.tap('Edit this session'); await p.fill('Easy run set 1, kilometres', 3); await p.tap('Save changes');
  ok(!p.asked.length && await p.see(/^You corrected a recording by hand/), 'the run says that it was corrected'); await p.tap('Done');
  ok(await p.see('1 session, 3 km') && await p.row(/^Longest run/, '3 km') && await p.none(/^Fastest/), 'a correction takes back the recorded best times'); await p.shot('g2-corrected');
  await p.tap(/^Longest run/); await p.tap('Delete this session'); ok(await p.see('Nothing saved yet'), 'deleting the only run empties the history'); await p.shot('g3-empty');
  await p.tap('Go back'); await p.tab('Train'); await p.tap('Exercises', 'radio'); await p.tap(/^Running\. /); await p.see('Start a run'); ok(await p.none(/^Longest run/), 'and the records on the Running page');
}

const parts = { typed, recorded };
run((browser) => Promise.all((process.env.PART ? [parts[process.env.PART]] : Object.values(parts)).map((part) => part(browser))));
