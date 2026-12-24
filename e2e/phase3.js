/**
 * Runs and skates in phone-sized browser windows, with a made-up GPS signal and a clock that can jump ahead.
 * It tests what the app does with positions. It says nothing about how good a real phone's GPS is.
 * Start the app first (`npm run web`), then: node e2e/phase3.js [folder for screenshots]
 * The parts use separate phones and run at the same time. PART=run runs only one.
 */
const { URL, ok, run, phone, onboard } = require('./phone');

/** Replaces the browser's GPS with someone moving around a park. */
function fakeGps() {
  const gps = { speed: 0, metres: 0, real: 0, signal: true, allowed: true, at: Date.now(), watchers: new Map(), next: 1 };
  const place = () => {
    const turn = gps.metres / 398; // One lap is 2.5 km.
    const r = 398 * (1 + 0.16 * Math.sin(3 * turn) + 0.05 * Math.cos(7 * turn));
    return { latitude: 17.4237 + (r * Math.sin(turn)) / 111195, longitude: 78.4205 + (r * Math.cos(turn)) / 106100, accuracy: 6, altitude: 520 + 12 * Math.sin(turn), altitudeAccuracy: 4, speed: gps.speed, heading: null };
  };
  // After a jump ahead, all positions in between arrive together, as they do when a phone was asleep.
  setInterval(() => {
    for (; gps.at + 3000 <= Date.now(); gps.at += 3000) {
      const from = place();
      gps.metres += gps.speed * 3;
      const to = place();
      gps.real += Math.hypot((to.latitude - from.latitude) * 111195, (to.longitude - from.longitude) * 106100); // How far they really went.
      if (gps.signal) for (const watcher of [...gps.watchers.values()]) watcher({ timestamp: gps.at + 3000, coords: place() });
    }
  }, 500);
  window.gps = gps;
  Object.defineProperty(navigator, 'permissions', { value: { query: async () => ({ state: gps.allowed === true ? (localStorage.asked ? 'granted' : 'prompt') : 'denied' }) } });
  Object.defineProperty(navigator, 'geolocation', {
    value: {
      getCurrentPosition: (yes, no) => { if (!localStorage.refuse) { localStorage.asked = '1'; yes({ timestamp: Date.now(), coords: place() }); } else { gps.allowed = false; no({ code: 1, PERMISSION_DENIED: 1 }); } },
      watchPosition: (yes) => { gps.watchers.set(gps.next, yes); return gps.next++; },
      clearWatch: (id) => gps.watchers.delete(id),
    },
  });
}

async function runner(browser) {
  const p = await phone(browser);
  p.page.on('dialog', (d) => d.accept());
  await p.page.clock.install();
  await p.page.addInitScript(fakeGps);
  await p.page.goto(URL, { timeout: 180000 });
  await p.see('Hi, I’m Mo. Let’s move.', 120000);
  await onboard(p);
  await p.see('Start the Body Check');
  p.gps = (values) => p.page.evaluate((v) => { Object.assign(window.gps, v); }, values);
  p.distance = async () => Number(((await p.page.getByLabel(/^\d+\.\d+ kilometres$/).filter({ visible: true }).last().getAttribute('aria-label')) ?? '').split(' ')[0]);
  /** Jumps ahead and waits until all positions in between are saved. */
  p.ahead = async (seconds) => {
    await p.page.clock.fastForward(seconds * 1000);
    await p.page.waitForTimeout(1200);
    for (let before = -1, i = 0; i < 12; i++) { const now = await p.distance(); if (now - before < 0.02) break; before = now; await p.page.waitForTimeout(1200); }
  };
  /** Starts or resumes, and waits until recording is really on. */
  p.go = async (name) => { await p.tap(name); await p.page.getByRole('button', { name: 'Pause', exact: true }).filter({ visible: true }).waitFor(); };
  p.real = async () => (await p.page.evaluate(() => window.gps.real)) / 1000;
  p.watching = () => p.page.evaluate(() => window.gps.watchers.size);
  return p;
}
const near = (value, wanted, off) => Math.abs(value - wanted) <= off;

/** One long run with a pause and lost signal, then a faster one to compare. */
async function runs(browser) {
  const p = await runner(browser);
  await p.shot('80-today');
  await p.tap('Start a run'); ok(await p.see('It records only between Start and Finish.', 8000) || await p.see(/It records only between Start and Finish/), 'the app explains itself before asking for location'); await p.shot('81-ask');
  await p.tap('Allow location'); ok(await p.see('GPS is ready, accurate to 6 metres.'), 'the accuracy is shown before the start'); await p.shot('82-ready', true);
  await p.tap('Easy run', 'radio');
  await p.go('Start run'); await p.gps({ speed: 2.9 });
  await p.ahead(300); await p.shot('83-running');
  await p.tap('Pause'); await p.page.waitForTimeout(1500); const early = await p.distance(); const paused = await p.real(); ok(near(early / paused, 1, 0.03), `distance follows the real way (${early} of ${paused.toFixed(2)} km)`); ok(await p.see('Paused. Moving now isn’t counted.'), 'a run can be paused');
  await p.page.waitForTimeout(500); ok(await p.watching() === 0, 'the phone stops measuring during a pause');
  await p.ahead(240); ok(await p.distance() === early && await p.real() > paused + 0.5, 'nothing is counted during a pause'); await p.shot('84-paused');
  const skipped = await p.real() - paused; await p.go('Resume'); await p.ahead(600);
  await p.gps({ signal: false }); await p.ahead(120); ok(await p.see(/No GPS signal/), 'a lost signal is said openly'); await p.gps({ signal: true });
  await p.ahead(860); const far = await p.distance(); const real = await p.real() - skipped; ok(near(far / real, 1, 0.03), `the whole run is right within 3% (${far} of ${real.toFixed(2)} km)`); await p.shot('85-far');
  await p.tap('Go back. Recording goes on'); ok(await p.see('Back to your run'), 'Today leads back to the open run'); await p.shot('86-today-open');
  await p.tap(/^Back to your run/); await p.tap('Pause'); await p.tap('Finish run');
  ok(await p.see('Run saved'), 'the run is saved'); ok(await p.see('Each kilometre') && await p.see(/^For 2:.*GPS had no signal or you moved faster/), 'it has kilometre times and mentions the lost signal'); await p.shot('87-review', true);
  ok(await p.watching() === 0, 'the phone stops measuring after the run');
  await p.tap('Done');

  await p.page.clock.fastForward(2 * 86400 * 1000); await p.page.waitForTimeout(800); await p.gps({ at: await p.page.evaluate(() => Date.now()), speed: 0 });
  await p.tap('Start a run'); await p.see(/GPS is ready/); await p.tap('Easy run', 'radio'); await p.go('Start run'); await p.gps({ speed: 3.4 }); await p.ahead(1560); await p.tap('Pause'); await p.tap('Finish run');
  ok(await p.see(/per km faster than your 5\.\d+ km run 2 days ago/), 'a similar run is compared'); ok(await p.see('Fastest 5 km'), 'the fastest 5 km is a new record'); await p.shot('88-faster', true);
  await p.tap('Edit this session'); await p.page.waitForTimeout(400); await p.shot('89-edit'); await p.fill('Name', 'Lake loop'); await p.tap('Save changes'); ok(await p.see(/^Lake loop, today/) && await p.see('Each kilometre'), 'renaming a run keeps its kilometre times');
  await p.tap('Delete only the route'); await p.page.waitForTimeout(600); ok(!(await p.page.getByLabel(/^Map of your run/).filter({ visible: true }).count()) && await p.see('Each kilometre'), 'a route can be deleted without the run');
  await p.tap('Done');
  await p.tab('Train'); await p.tap('Exercises', 'radio'); await p.tap(/^Running\. /); ok(await p.see('Records') && await p.see('Latest runs') && await p.see('Longest run'), 'Running shows records and earlier runs'); await p.shot('90-running', true);
  await p.tap('Go back'); await p.tab('Progress'); await p.tap('Month', 'radio'); ok(await p.see('Running pace'), 'runs count in Progress');
}

/** A page that closes in the middle, a refused permission, and a run without any distance. */
async function trouble(browser) {
  const p = await runner(browser);
  await p.page.evaluate(() => { localStorage.refuse = '1'; });
  await p.tap('Start a run'); await p.tap('Allow location'); ok(await p.see(/may not use your location/), 'a refused permission says what to do'); await p.shot('91-denied');
  ok(!(await p.page.getByRole('button', { name: 'Start run' }).count()), 'without permission there is no start button');
  await p.tap('Type it in by hand'); ok(await p.see('How long did it take?'), 'typing it in is offered instead'); await p.tap('Go back');
  await p.page.evaluate(() => { delete localStorage.refuse; localStorage.asked = '1'; window.gps.allowed = true; });
  await p.tab('Today'); await p.tap('Start a run'); await p.go('Start run'); await p.gps({ speed: 0 }); await p.ahead(60);
  await p.tap('Pause'); await p.go('Resume'); await p.gps({ speed: 3 }); await p.ahead(400); const before = await p.distance(); ok(before > 1, `running before the app closes (${before})`);
  await p.gps({ signal: false }); await p.page.clock.fastForward(90_000); // Closed for longer than the app fills in by itself.
  await p.page.goto(URL); ok(await p.see('Back to your run', 20000), 'an interrupted run is still there after a restart');
  await p.tap(/^Back to your run/); ok(await p.see(/Recording stopped at .*because your phone closed MOTION/), 'the app says when recording stopped');
  ok(await p.page.getByRole('img', { name: 'Map of your run so far' }).locator('path[d*="L"]').waitFor({ timeout: 15000 }).then(() => true, () => false), 'the route so far is drawn after an interruption'); await p.shot('92-stopped');
  ok(near(await p.distance(), before, 0.03), 'the distance up to then is kept');
  await p.go('Resume'); await p.gps({ speed: 3 }); await p.ahead(200); const after = await p.distance(); const more = await p.real(); ok(near(after, before + more, 0.05), `the run goes on after a restart (${after} of ${(before + more).toFixed(2)} km)`);
  await p.gps({ speed: 15 }); await p.ahead(120); ok(await p.see(/^Too fast for a run/), 'a car ride is noticed'); await p.shot('92-too-fast');
  await p.ahead(300); await p.gps({ speed: 0 }); await p.ahead(60); const parked = await p.distance(); ok(near(parked, after, 0.12), `six kilometres in a car are not counted (${parked} km)`);
  await p.gps({ allowed: false }); await p.page.clock.runFor(5000); ok(await p.see(/may no longer use your location/), 'a permission taken away in the middle of a run is said openly'); await p.shot('92-blocked');
  await p.tap('Pause'); await p.tap('Resume'); ok(await p.see(/GPS didn’t start again/), 'and going on without it is refused'); await p.gps({ allowed: true });
  await p.tap('Finish run'); ok(await p.see('How did it feel?'), 'and is saved as one run'); await p.tap('Done');
  await p.tap('Start a run'); await p.see(/GPS is ready/); await p.tap('Easy run', 'radio'); await p.gps({ speed: 0 }); await p.go('Start run'); await p.ahead(120); await p.tap('Pause'); await p.tap('Finish run');
  ok(await p.see('Start a run'), 'a run without distance is not saved as if it had one');

  await p.tap('Profile and settings'); await p.tap(/^Location and routes/); ok(await p.see('1 route is saved on this phone.'), 'Profile counts the saved routes'); await p.shot('93-privacy', true);
  await p.tap('Save the route when I record', 'checkbox'); await p.tap('Delete this route'); ok(await p.see('No route is saved on this phone.'), 'all routes can be deleted');
  await p.tap('Go back'); await p.tap('Go back');
  await p.tap('Start a run'); await p.see(/GPS is ready/); await p.tap('Easy run', 'radio'); await p.go('Start run'); await p.gps({ speed: 3 }); await p.ahead(400); await p.tap('Pause'); await p.tap('Finish run');
  ok(await p.see('Distance') && !(await p.page.getByLabel(/^Map of your run/).filter({ visible: true }).count()), 'with routes switched off, only the numbers are saved');
}

/** A skate with tricks, and a run started from a guided session. */
async function skate(browser) {
  const p = await runner(browser);
  await p.page.evaluate(() => { localStorage.asked = '1'; });
  await p.page.emulateMedia({ colorScheme: 'dark' });
  await p.tap('Start a skate'); await p.see(/GPS is ready/); await p.go('Start skate'); await p.gps({ speed: 4.2 }); await p.ahead(400);
  for (let i = 0; i < 3; i++) await p.tap('Clean');
  for (let i = 0; i < 3; i++) await p.tap('Missed');
  await p.tap('Undo the last try'); ok(await p.see('3 of 5 clean'), 'tricks are counted during a skate');
  await p.tap(/^Trick: /); await p.fill('Search', 'heel'); ok(!(await p.page.getByRole('button', { name: /^Push-up/ }).filter({ visible: true }).count()), 'only tricks can be chosen'); await p.tap(/^Heelflip/); await p.tap('Missed'); ok(await p.see('0 of 1 clean'), 'another trick has its own count');
  await p.gps({ speed: 7 }); await p.ahead(60); await p.shot('94-skate');
  await p.tap('Pause'); await p.shot('95-skate-paused'); await p.tap('Finish skate'); ok(await p.see('Skate saved') || await p.see(/new best/), 'the skate is saved'); ok(await p.see('Top speed') && await p.see('Heelflip'), 'with its speed and tricks'); await p.shot('96-skate-review', true); await p.tap('Done');
  await p.tab('Train'); await p.tap('Exercises', 'radio'); await p.tap(/^Skating\. /); ok(await p.see('Longest distance') && await p.see(/3 of 6 clean/), 'Skating shows the session'); await p.shot('97-skating', true); await p.tap('Go back');

  await p.tap(/^Running\. /); await p.tap(/^Easy run/); await p.tap(/^Practise/); await p.tap('Record it with GPS'); await p.see(/GPS is ready/); await p.shot('98-guided'); await p.go('Start run'); await p.gps({ speed: 3 }); await p.ahead(1100); await p.tap('Pause'); await p.tap('Finish run');
  ok(await p.see('Finish session'), 'a run recorded in a guided session returns to it'); await p.shot('99-player'); await p.tap('Finish session'); ok(await p.see('How did it feel?') && await p.see('Distance'), 'and belongs to that session');
}

const parts = { run: runs, trouble, skate };
run((browser) => Promise.all((process.env.PART ? [parts[process.env.PART]] : Object.values(parts)).map((part) => part(browser))));
