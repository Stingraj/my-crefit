/**
 * Running in phone-sized browser windows: a plan, today's run, a missed week, midnight at the end of a
 * week and a month, a flight across time zones, goals, challenges, badges and shoes.
 * The browser's clock and time zone are set by the test, so the result doesn't depend on today's date.
 * Start the app first (`npm run web`), then: node e2e/running.js [folder for screenshots]
 */
const { URL, ok, run, phone, onboard, fakeGps } = require('./phone');

/** A phone at a set time and place. `at` moves its clock, `fly` its time zone. */
async function runner(browser, timezoneId, time, gps) {
  const p = await phone(browser);
  const cdp = await p.context.newCDPSession(p.page); // One session has to set every time zone.
  p.asked = [];
  p.page.on('dialog', (d) => { p.asked.push(d.message()); return d.accept(); });
  await p.context.clock.install({ time: new Date(time) });
  if (gps) await p.page.addInitScript(fakeGps);
  // The app looks at the date once a minute, so a minute has to pass after a jump.
  // One jump of the browser's clock can't be longer than 24 days.
  p.at = async (next) => {
    for (let left = new Date(next).getTime() - await p.page.evaluate(() => Date.now()); left > 0; left -= 20 * 86_400_000) await p.context.clock.fastForward(Math.min(left, 20 * 86_400_000));
    await p.context.clock.fastForward(61_000); await p.page.waitForTimeout(400);
  };
  p.fly = (zone) => cdp.send('Emulation.setTimezoneOverride', { timezoneId: zone });
  await p.fly(timezoneId);
  p.text = () => p.page.locator('body').innerText();
  p.count = (name) => p.page.getByText(name).filter({ visible: true }).count();
  await p.page.goto(URL, { timeout: 180000 });
  await p.see('Hi, I’m Mo. Let’s move.', 120000);
  await onboard(p);
  await p.see('I don’t know your level yet');
  return p;
}
const done = (p) => p.count(/^Done$/);
/** Tuesday, Thursday and Sunday, instead of the suggested Wednesday and Sunday. */
const threeDays = async (p) => { for (const day of ['Tue', 'Thu', 'Wed']) await p.tap(day, 'checkbox'); };
const row = (p, name) => p.page.getByRole('button', { name }).filter({ visible: true }).last();
/** Types in a run from some weeks ago, plus one day. A plan for 10 km or more needs one to begin from. */
const ranBefore = async (p, km, weeks = 0) => {
  await p.workouts(); await p.tap('Log a past workout');
  for (let i = 0; i < weeks; i++) await p.tap('A week earlier');
  await p.tap('Add an exercise'); await p.fill('Search', 'easy run'); await p.tap(/^Easy run/);
  await p.fill('Easy run set 1, kilometres', km); await p.fill('Easy run set 1, minutes', km * 7);
  await p.tap('Save workout'); await p.see('How did it feel?'); await p.tap('Done');
};
/** Marks a place that hurts in the profile and returns to Today. */
const hurts = async (p, part, shot) => {
  await p.tap('Profile and settings'); await p.tap(/^Pain and health/); await p.tap(part, 'checkbox'); if (shot) await p.shot(shot, true); await p.tap(/^Save/);
  await row(p, new RegExp(`^Pain and health.*${part}`)).waitFor(); await p.tap('Go back');
};
const plan = async (p, title) => {
  await p.workouts(); await p.tap(/^Running plan/); await p.tap('Choose a plan');
  await p.tap(title, 'radio'); await threeDays(p); await p.tap('Start this plan'); await p.see(/week 1 of/);
};
/** Saves a run of so many kilometres in the open session and finishes it. */
const save = async (p, km) => { await p.fill('distance', km); await p.tap('Save this run'); await p.see('Saved'); await p.tap('Finish session'); await p.see('How did it feel?'); };

/** From choosing a plan to a missed week. India. */
async function season(browser) {
  const p = await runner(browser, 'Asia/Kolkata', '2026-03-03T07:00:00+05:30'); // a Tuesday
  await p.workouts(); await p.tap(/^Running plan/); await p.shot('80-running-empty');
  await p.tap('Choose a plan'); await p.tap('First 10 km', 'radio');
  ok(await p.see(/needs one run of 3 km or more from the last six weeks\. There is none yet/) && await p.page.getByRole('button', { name: 'Start this plan' }).filter({ visible: true }).isDisabled(), 'without a run, 10 km can’t be started'); await p.shot('80-not-ready', true);
  await p.tap('Go back'); await p.tap('Go back'); await ranBefore(p, 10, 1); await p.workouts(); await p.tap(/^Running plan/); await p.tap('Choose a plan'); await p.tap('First 10 km', 'radio'); ok(await p.see('That leaves 1 of your 3 training days for strength.'), 'the suggested days leave room for strength'); await threeDays(p); ok(await p.see(/Your first run is today\. .*you finish on 3 May/), 'the plan says when it ends');
  await p.shot('81-choose-plan', true);
  await p.tap('First half marathon', 'radio'); await p.tap('Tue', 'checkbox'); ok(await p.see('The half marathon needs at least 3 running days.'), 'the half marathon needs three running days');
  await p.tap('Tue', 'checkbox'); await p.tap('First 10 km', 'radio'); await p.tap('Start this plan');
  ok(await p.see('First 10 km, week 1 of 9'), 'the plan starts'); await p.shot('82-running', true);
  await p.tap('Go back'); await p.tab('Today');
  ok(await p.see('Today’s run') && await p.see('Easy run, 3 km') && await p.see('Week 1 of 9'), 'Today shows today’s run'); await p.shot('83-today-run', true);
  await p.tap(/^Start run/); ok(await p.see('Slow enough to talk in full sentences.'), 'the session says how to run'); await p.shot('84-session', true);
  await save(p, 3); ok(await p.see('1 of 3 runs done'), 'the review shows the week'); await p.shot('85-review', true);
  await p.tap('Done'); ok(await p.see('Done, 3 km') && await p.see(/^Next: easy run, 3 km, on Thursday/), 'Today shows the run as done'); await p.shot('86-today-done', true);

  await p.at('2026-03-06T08:00:00+05:30');
  ok(await p.see('Still open from Thursday') && await p.see('Run it today'), 'a missed run is offered on a free day'); await p.shot('87-catch-up', true);
  await p.at('2026-03-10T08:00:00+05:30');
  ok(await p.see('Most of last week’s runs were missed, so week 1 repeats. The finish is now 10 May.'), 'after a missed week the same week comes again'); await p.shot('88-repeat', true);
  await p.page.reload(); ok(await p.see(/so week 1 repeats/, 30000), 'the plan is the same after a restart');
  await p.at('2026-03-31T08:00:00+05:30'); ok(await p.page.getByRole('button', { name: /^Start run/ }).filter({ visible: true }).waitFor().then(() => true, () => false) && await p.see('Week 1 of 9'), 'a few weeks off keep week 1');
  await p.at('2026-06-02T08:00:00+05:30'); ok(await p.see('Tuesday, 2 June') && await p.see('Build-up week') && await p.see('Today’s run') && await p.see('Easy run, 1.5 km') && await p.see(/^This week builds up to week 1/), 'after two months off the runs are much shorter'); await p.shot('89-build-up', true);


  await hurts(p, 'Knee');
  ok(await p.see('Your running plan is paused') && await p.see('You marked your knee as painful.'), 'a sore knee pauses the plan'); ok(!(await p.page.getByRole('button', { name: /^Start run/ }).filter({ visible: true }).count()), 'no run is offered while it hurts'); await p.shot('89-paused', true);
  await p.page.emulateMedia({ colorScheme: 'dark' }); ok(await p.dark(), 'the dark look works'); await p.shot('90-paused-dark', true);
  await p.tap(/^Today’s run/); await p.see('First 10 km, build-up week'); await p.shot('91-running-dark', true);
  await p.tap('Change plan or running days'); await p.tap('End this plan'); ok(await p.see('Choose a plan') && p.asked.some((q) => q.startsWith('End this plan?')), 'a plan can be ended');
}

/** A run across midnight on the last evening of a week and a month. India. */
async function midnight(browser) {
  const p = await runner(browser, 'Asia/Kolkata', '2026-05-26T19:00:00+05:30'); // a Tuesday
  await ranBefore(p, 10, 4);
  await plan(p, 'First 10 km'); await p.tap('Go back'); await p.tab('Today'); await p.tap(/^Start run/); await save(p, 3); await p.tap('Done');
  await p.at('2026-05-31T22:00:00+05:30'); await p.workouts(); await p.tap(/^First 10 km, week 1 of 9/); await p.see('Add a challenge'); await p.page.waitForTimeout(500);
  await p.tap(/^Running this week/); await p.fill('kilometres', 8); await p.tap('Save goal'); ok(await p.see('Running this week: 3 of 8 km'), 'the weekly goal is set');
  await p.tap('Add a challenge'); await p.tap('One long run', 'radio'); await p.fill('kilometres', 5); await p.tap('Save challenge');
  ok(await p.see('Longest so far 3 km, last day'), 'the challenge knows it is the last day'); await p.tap('Go back'); await p.tab('Today');
  ok(await p.see('Long run, 5 km'), 'the long run is on Sunday'); ok(await p.see('Good evening, Asha') && await p.see('Sunday, 31 May'), 'the greeting and the date follow the clock');
  await p.at('2026-05-31T23:50:00+05:30'); await p.tap(/^Start run/); await p.see('Saved', 100);
  await p.at('2026-06-01T00:20:00+05:30'); await save(p, 5);
  ok(await p.see('8 of 8 km') && await p.see('First weekly goal') && await p.see('First challenge'), 'the run counts for the evening it started'); await p.shot('92-midnight-review', true);
  await p.tap('Done').catch(() => {}); if (await p.count('Done')) await p.tab('Today').catch(() => {});
  ok(await p.see('Running this week: 0 of 8 km'), 'the new week starts at zero');
  ok(await p.see('Week 2 of 9'), 'the plan moves on to week 2'); await p.shot('93-midnight-today', true);
  await p.tap(/^(No run today|Today’s run)/); ok(await p.see('Earlier challenges') && await p.see('Done yesterday'), 'the challenge stays done after the month ended'); await p.shot('94-midnight-running', true);
}

/** An evening run in New York, then a flight to Auckland and back. */
async function flight(browser) {
  const p = await runner(browser, 'America/New_York', '2026-03-03T18:00:00-05:00'); // a Tuesday
  await plan(p, 'First 5 km'); await p.tap('Go back'); await p.tab('Today'); await p.tap(/^Start run/); ok(await p.see(/^Run 1 minute, walk 2 minutes/), 'a first run says how to walk and run');
  await p.shot('95-walk-run', true);
  await p.fill('minutes', 18); await p.fill('distance', 2); await p.tap('Save this run'); await p.tap('Finish session'); await p.see('How did it feel?'); await p.tap('Done');
  await p.fly('Pacific/Auckland'); await p.at('2026-03-05T09:00:00+13:00');
  ok(await p.see('Today’s run') && await p.see(/^Walk and run, 18 minutes/), 'after the flight it is Thursday, with Thursday’s run');
  await p.tap('First 5 km, week 1 of 8'); ok(await p.see('If you keep going like this, you finish on 26 April.') && await done(p) === 1, 'Tuesday’s run stays on Tuesday'); await p.tap('Go back');
  await p.tap(/^Start run/); await p.fill('minutes', 18); await p.tap('Save this run'); await p.tap('Finish session'); await p.see('How did it feel?'); await p.tap('Done');
  await p.fly('America/New_York'); await p.at('2026-03-04T18:00:00-05:00');
  ok(await p.see('Running this week: 2 km'), 'back a day earlier nothing is lost'); await p.shot('96-flown-back', true);
  await p.tap(/^(No run today|Still open|Today’s run)/); ok(await p.see(/A run saved with only its time adds no kilometres/), 'a run without a distance is explained');
  ok(await done(p) === 2, 'both runs keep their days');
  await p.at('2026-03-08T12:00:00-04:00'); ok(await p.see(/Sunday/) && await p.see('Today'), 'the clock change moves no run'); await p.shot('97-clock-change', true);
  await p.tap('Go back'); await p.tab('Progress'); await p.page.getByRole('button', { name: /^Walk and run.*1 set, \d+ min$/ }).filter({ visible: true }).first().click(); await p.tap('Edit this session');
  await p.page.getByLabel(/set 1, kilometres$/).filter({ visible: true }).fill('2.5'); await p.tap('Save changes'); await p.see('How did it feel?'); await p.tap('Done'); await p.tab('Today');
  ok(await p.see('Running this week: 4.5 km'), 'a distance can be added to a timed run later');
}

/** Two pairs of shoes, badges and corrections. */
async function shoes(browser) {
  const p = await runner(browser, 'Asia/Kolkata', '2026-03-03T07:00:00+05:30');
  await p.workouts(); await p.tap(/^Running plan/);
  await p.tap('Add a pair'); await p.fill('Name', 'Blue road shoes'); await p.fill('kilometres before', 698);
  await p.fill('kilometres until the reminder', 0.5); await p.page.keyboard.press('Tab'); ok(await p.page.getByLabel('kilometres until the reminder', { exact: true }).inputValue() === '1', 'a reminder is never set below 1 km'); await p.fill('kilometres until the reminder', 700); await p.shot('98-shoe', true); await p.tap('Save shoes');
  ok(await p.see('In use. New runs count for this pair'), 'the new pair is in use'); await p.tap('Go back'); await p.tab('Today'); await p.tap('Log something'); await p.tap('Log a run');
  await p.fill('minutes', 40); await p.fill('distance', 6); await p.tap('Save this run'); await p.tap('Finish session'); ok(await p.see(/Blue road shoes has 704 km on it/), 'worn shoes are pointed out'); await p.shot('99-shoes-review', true); await p.tap('Done');
  await p.workouts(); await p.tap(/^Running plan/); ok(await p.see('Time to look at the soles'), 'the reminder is on the running screen');
  await p.tap('Add a pair'); await p.fill('Name', 'Red trail shoes'); await p.tap('Save shoes'); await p.see('Red trail shoes'); await p.tap('Go back');
  await p.tab('Progress'); await p.page.getByRole('button', { name: /, Today, /i }).filter({ visible: true }).last().click(); await p.tap('Red trail shoes', 'radio'); await p.tap('Done');
  await p.workouts(); await p.tap(/^Running plan/); ok(/6 km/.test(await row(p, /^Red trail shoes/).innerText()) && /698 km/.test(await row(p, /^Blue road shoes/).innerText()), 'a run can move to the other pair');
  await p.tap(/^Blue road shoes/); await p.tap('Retire this pair'); ok(await p.see('Retired'), 'a pair can be retired'); await p.shot('100-shoes', true);
  await p.tap(/^All badges/); ok(await p.see(/^2 of 21 earned/), 'the badges are counted'); await p.shot('101-badges', true); await p.tap('Go back'); await p.tap('Go back');
  await p.tab('Progress'); await p.page.getByRole('button', { name: /, Today, /i }).filter({ visible: true }).last().click(); await p.tap('Delete this session');
  await p.workouts(); await p.tap(/^Running plan/); ok(/0 of 21/.test(await row(p, /^All badges/).innerText()), 'without the run its badges are gone');
}

/** The first 5 km, and the next plan chosen the same evening. India. */
async function nextPlan(browser) {
  const p = await runner(browser, 'Asia/Kolkata', '2026-03-08T19:00:00+05:30'); // a Sunday
  await p.workouts(); await p.tap(/^Running plan/); await p.tap('Choose a plan'); await threeDays(p); ok(await p.see(/Your first run is on Tuesday\./), 'the plan screen says when it begins'); await p.tap('Start this plan'); await p.see(/week 1 of/); await p.tap('Go back'); await p.tab('Today');
  ok(await p.see('Your plan starts on Tuesday') && await p.see('No run today', 100) === false, 'chosen on a Sunday evening, the plan waits for a whole week'); await p.shot('102-waiting', true);
  await p.at('2026-03-09T08:00:00+05:30'); ok(await p.see(/^Next: walk and run/) && !(await p.count(/were missed/)), 'on Monday nothing was missed');
  await p.at('2026-03-10T08:00:00+05:30'); await p.tap('Log something'); await p.tap('Log a run'); await p.fill('distance', 5); await p.fill('minutes', 40); await p.tap('Save this run'); await p.tap('Finish session'); await p.see('How did it feel?'); await p.tap('Done');
  await p.workouts(); await p.tap(/^First 5 km, week 1/); await p.tap('Change plan or running days'); await p.tap('First 10 km', 'radio'); await p.tap('Start this plan');
  ok(await p.see('First 10 km, week 1 of 9') && !(await done(p)) && p.asked.some((q) => q.startsWith('Switch to First 10 km?')), 'a run from before the switch does not count for the new plan'); await p.shot('103-next-plan', true);
  await p.tap('Change plan or running days'); await p.tap('Sat', 'checkbox'); await p.tap('Save running days'); ok(await p.see('Saturday'), 'running days can change in the middle of a week');
}

/** A planned run, recorded with GPS from its session. India. */
async function gps(browser) {
  const p = await runner(browser, 'Asia/Kolkata', '2026-03-03T07:00:00+05:30', true);
  await ranBefore(p, 10, 1);
  await plan(p, 'First 10 km'); await p.tap('Add a pair'); await p.fill('Name', 'Blue road shoes'); await p.tap('Save shoes'); await p.see('In use. New runs count for this pair'); await p.tap('Go back'); await p.tab('Today');
  await p.tap(/^Start run/); await p.tap('Record it with GPS'); await p.tap('Allow location'); await p.see(/GPS is ready/); await p.tap('Start run');
  await p.page.getByRole('button', { name: 'Pause', exact: true }).filter({ visible: true }).waitFor();
  ok(await p.page.getByRole('progressbar', { name: /target .*3 km/ }).filter({ visible: true }).count() === 1 && await p.see('Slow enough to talk in full sentences.'), 'recording aims at the distance of the plan');
  await p.page.evaluate(() => { window.gps.speed = 3; }); await p.context.clock.fastForward(1_040_000); await p.see(/^3\.\d\d$/, 15000); await p.shot('104-recording');
  await p.tap('Pause'); await p.tap('Finish run'); await p.tap('Finish session');
  ok(await p.see('1 of 3 runs done'), 'the recorded run ticks the plan');
  ok(await p.page.getByRole('radio', { name: 'Blue road shoes' }).filter({ visible: true }).getAttribute('aria-checked') === 'true', 'and counts for the shoes in use'); await p.shot('105-gps-review', true);
  await p.tap('Done'); ok(await p.see(/^Done, 3\.\d+ km/), 'Today shows it as done');
}

/** What keeps the plans safe: a build-up, a missed long run, moving the long run, and pain in the shin. India. */
async function careful(browser) {
  const p = await runner(browser, 'Asia/Kolkata', '2026-03-03T07:00:00+05:30'); // a Tuesday
  await ranBefore(p, 5, 1); await p.workouts(); await p.tap(/^Running plan/); await p.tap('Choose a plan'); await p.tap('First half marathon', 'radio');
  ok(await p.see(/^3 build-up weeks come before week 1/) && await p.see(/^Long run, 6 km/), 'from 5 km, the half marathon starts with build-up weeks'); await p.shot('106-build-ups', true);
  await p.tap('Start this plan'); ok(await p.see('First half marathon, build-up week'), 'the plan starts with a build-up week'); await p.shot('107-build-up', true);
  await p.tap('Go back'); await p.tab('Today'); ok(await p.see('Build-up week'), 'Today says so too');
  await p.workouts(); await p.tap(/^First half marathon/); await p.tap('Change plan or running days'); await p.tap('First 10 km', 'radio'); await p.tap('Start this plan'); await p.see('First 10 km, week 1 of 9'); await p.tap('Go back');
  const logRun = async (km) => { await p.tab('Today'); await p.tap('Log something'); await p.tap('Log a run'); await save(p, km); await p.tap('Done'); };
  await logRun(3); await p.at('2026-03-05T08:00:00+05:30'); await logRun(3);
  await p.at('2026-03-06T08:00:00+05:30'); await p.workouts(); await p.tap(/^First 10 km/); await p.tap('Change plan or running days');
  await p.tap('Tue', 'radio');
  await p.tap('Save running days'); ok(await p.see('Long run, 5 km'), 'moving the long run to a day that is over keeps this week’s long run'); await p.shot('108-long-moved', true); await p.tap('Go back');
  await p.at('2026-03-10T08:00:00+05:30'); await p.tab('Today');
  ok(await p.see('Last week’s long run was missed or too short, so week 1 repeats. The finish is now 5 May.'), 'without the long run the week comes again'); await p.shot('109-long-missed', true);
  await hurts(p, 'Shin or calf', '110-shin');
  ok(await p.see('You marked your shin or calf as painful.') && !(await p.page.getByRole('button', { name: /^Start run/ }).filter({ visible: true }).count()), 'a sore shin pauses the plan');
  await p.tap('Log something'); await p.tap('Log a run'); ok(await p.see(/loads your shin or calf/), 'and logging a run warns about it');
}

const WALKS = { season, midnight, flight, shoes, nextPlan, gps, careful };
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
run((browser) => Promise.all(Object.entries(WALKS).filter(([name]) => !only || only.includes(name)).map(([name, walk]) => walk(browser).catch((e) => { throw new Error(`${name}: ${e.message}`); }))));
