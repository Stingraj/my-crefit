/**
 * Records a simulated 5 km run in a phone-sized browser window, with a red light, a pause and a restart, and then a ride and a walk, which can be shared too.
 * Start the app first (`npm run web`), then: node e2e/record.js [folder for screenshots]
 * GPS, the voice and the clock are simulated, so half an hour of running takes seconds. A locked screen needs a real phone.
 */
const { URL, ok, run, phone, onboard } = require('./phone');
const { gps, leg, SPEED, stay } = require('../tests/support/positions');

/** A phone whose GPS, clock and voice are in our hands. */
async function runner(browser, options) {
  const p = await phone(browser, options);
  const said = [];
  await p.context.exposeFunction('saidAloud', (text) => { said.push(text); });
  await p.context.addInitScript(() => {
    if (location.protocol === 'about:') return; // The empty page that stands for a closed app.
    let next = 1;
    const watchers = new Map();
    const wrap = (q) => ({ timestamp: q.at, coords: { latitude: q.latitude, longitude: q.longitude, accuracy: q.accuracy, altitude: q.altitude, altitudeAccuracy: null, heading: null, speed: q.speed } });
    window.sendPositions = (points) => { for (const q of points) for (const send of [...watchers.values()]) send(wrap(q)); return watchers.size; };
    Object.defineProperty(navigator, 'permissions', { value: { query: async () => ({ state: 'granted' }) } });
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition: (send) => { watchers.set(next, send); return next++; }, clearWatch: (id) => { watchers.delete(id); } } });
    window.speechSynthesis.speak = (words) => { window.saidAloud(words.text); };
  });
  let now = Date.parse('2026-03-04T06:30:00Z');
  await p.page.clock.install({ time: now });
  const at = async (time) => { now = time; await p.page.clock.setSystemTime(now); };
  const kilometres = async () => Number(((await p.page.getByLabel(/^\d+\.\d+ kilometres$/).filter({ visible: true }).last().getAttribute('aria-label').catch(() => '')) ?? '').split(' ')[0]);
  p.page.on('dialog', (d) => d.accept());
  await p.page.goto(URL, { timeout: 180000 });
  await p.see('Hi, I’m Mo. Let’s move.', 120000);
  await onboard(p);
  await p.see('Start the Body Check', 20000);
  return {
    ...p, said, at, kilometres, now: () => now,
    /** The page's clock runs on while buttons are tapped. The runner starts moving only now, not in the past. */
    sync: async () => { now = await p.page.evaluate(() => Date.now()); },
    until: async (check, timeout = 8000) => { for (let i = 0; i < timeout / 100; i++) { if (await check()) return true; await p.page.waitForTimeout(100); } return false; },
    /** Sends positions in groups of ten seconds and moves the clock along. */
    async go(points) {
      await p.page.waitForFunction(() => window.sendPositions([]) > 0, undefined, { timeout: 8000 });
      for (let i = 0; i < points.length; i += 10) {
        const some = points.slice(i, i + 10);
        await at(some.at(-1).at);
        await p.page.evaluate((list) => window.sendPositions(list), some);
      }
      await p.page.waitForTimeout(2200); // The screen reads new positions once a second.
    },
    isOn: async (name) => await p.page.getByRole('switch', { name }).filter({ visible: true }).last().getAttribute('aria-checked') === 'true',
    count: (name) => p.page.getByRole('button', { name, exact: true }).filter({ visible: true }).count(),
    /** Pauses at the last position. Otherwise the seconds this script needs for looking and tapping would count as running. */
    pause: async () => { await at(now); await p.tap('Pause'); },
    fact: async (name) => (await p.page.getByLabel(new RegExp(`^${name}: `)).filter({ visible: true }).last().getAttribute('aria-label')),
  };
}

async function fiveKilometres(browser) {
  const p = await runner(browser);
  const measure = gps();
  /** Runs along the route. The app is given time around each full kilometre, because it doesn't speak about old news. */
  const runTo = async (from, to) => {
    const stops = [1000, 2000, 3000, 4000].flatMap((k) => [k - 40, k + 60]).filter((m) => m > from && m < to);
    for (const [i, end] of [...stops, to].entries()) await p.go(leg({ start: p.now(), from: stops[i - 1] ?? from, to: end, measure }));
  };
  await p.tap('Start a run'); await p.see(/^Finding GPS/);
  await p.go(stay({ start: p.now(), at: 0, seconds: 5, measure }));
  ok(await p.see(/^GPS is ready/), 'the app says when GPS is ready');
  await p.tap('Skate', 'radio');
  ok(await p.until(async () => !(await p.isOn('Auto-pause'))), 'auto-pause starts off for skating');
  await p.tap('Run', 'radio');
  ok(await p.until(async () => await p.isOn('Auto-pause') && await p.isOn('Voice')), 'auto-pause and the voice start on for running'); await p.shot('61-ready', true);
  await p.tap('Easy run', 'radio');
  await p.tap('Start run'); await p.see('kilometres'); await p.sync();
  ok(await p.count('Finish run') === 0, 'a run can’t be finished by accident');
  await runTo(0, 1200); await p.shot('62-running');
  await p.go(stay({ start: p.now(), at: 1200, seconds: 40, measure }));
  ok(await p.see('Paused by itself. Move on and your time runs again.'), 'a red light pauses the run'); await p.shot('63-resting');
  await runTo(1200, 2000);
  ok(await p.page.getByText(/^Paused by itself/).filter({ visible: true }).count() === 0, 'and moving on ends that pause');
  await p.pause(); await p.see('Paused. Moving now isn’t counted.');
  ok(await p.count('Finish run') === 1, 'Finish appears after Pause');
  const before = await p.kilometres();
  await p.at(p.now() + 90_000);
  await p.tap('Resume'); await p.page.getByRole('button', { name: 'Pause', exact: true }).waitFor(); await p.sync();
  ok(await p.kilometres() === before, `a pause adds no distance (${before} km)`);
  await runTo(2000, 3480);

  // The phone closes the app. The runner goes on for 40 seconds.
  await p.page.goto('about:blank');
  await p.at(p.now() + 40_000);
  await p.page.goto(URL);
  ok(await p.see('Back to your run', 60000) && await p.see('Recording with GPS'), 'after a restart the run goes on by itself'); await p.shot('64-today');
  await p.tap(/^Back to your run/);
  await runTo(3480 + 40 * SPEED, 5000);
  await p.pause(); await p.tap('Finish run');
  ok(await p.see('Run saved'), 'the run is saved'); await p.shot('65-saved', true);
  const metres = Number((await p.fact('Distance')).match(/[\d.]+/)[0]) * 1000;
  ok(metres >= 4950 && metres <= 5050, `5 km with a red light, a pause and a restart is saved as ${metres / 1000} km`);
  const [minutes, seconds] = (await p.fact('Time')).match(/\d+/g).map(Number);
  ok(Math.abs(minutes * 60 + seconds - 5000 / SPEED) < 15, `the time leaves out both pauses (${minutes}:${String(seconds).padStart(2, '0')})`);
  const spoken = p.said.map((s) => s.split('.')[0]);
  ok(['1 kilometre', '2 kilometres', '3 kilometres', '4 kilometres'].every((k) => spoken.filter((s) => s === k).length === 1), `every kilometre is spoken once (${p.said.join(' ') || 'nothing was said'})`);
}

async function rideAndWalk(browser) {
  const p = await runner(browser, { colorScheme: 'dark' });
  const shared = async (one, figure) => {
    await p.tap('Share as image');
    const picture = p.page.getByTestId('picture').filter({ visible: true }).last();
    const words = await picture.waitFor({ timeout: 8000 }).then(() => picture.locator('text').allTextContents(), () => []);
    ok(words.includes(figure) && words.includes('Distance'), `a ${one} can be shared as a picture (${words.join(', ') || 'no picture'})`); await p.shot(`72-share-${one}`);
    await p.tap('Go back');
  };
  await p.tap('Start a run'); await p.tap('Ride', 'radio');
  await p.go(stay({ start: p.now(), at: 0, seconds: 3 })); await p.see(/^GPS is ready/);
  await p.tap('Voice', 'switch'); ok(await p.until(async () => !(await p.isOn('Voice'))), 'the voice can be switched off'); await p.shot('66-ready-dark', true);
  await p.tap('Start ride'); await p.see('kilometres'); await p.sync();
  await p.go(leg({ start: p.now(), to: 3000, speed: 7 }));
  ok(await p.see('km/h now') && await p.see('km/h average'), 'a ride shows its speed'); await p.shot('67-ride-dark');
  ok(p.said.length === 0, 'the voice stays quiet when it is off');
  await p.tap('Pause'); await p.shot('68-paused-dark'); await p.tap('Finish ride');
  ok(await p.see('Ride saved') && await p.see('Top speed') && await p.see('Each kilometre'), 'the ride is saved with its speed'); await p.shot('69-ride-saved-dark', true);
  await shared('ride', 'Average speed'); await p.tap('Done');
  await p.tab('Train'); await p.tap('Exercises', 'radio'); await p.shot('70-categories', true); await p.tap(/^Cycling\. /);
  ok(await p.see('Latest rides') && await p.see('Longest distance'), 'Cycling shows records and earlier rides'); await p.shot('71-cycling', true);
  await p.tap('Go back'); await p.tap(/^Walking\. /); await p.tap('Start a walk');
  await p.go(stay({ start: p.now(), at: 0, seconds: 3 })); await p.see(/^GPS is ready/); await p.tap('Start walk'); await p.see('kilometres'); await p.sync();
  await p.go(leg({ start: p.now(), to: 700, speed: 1.4 }));
  ok(await p.see('per km average'), 'a walk shows its pace'); await p.tap('Pause'); await p.tap('Finish walk');
  ok(await p.see('Walk saved'), 'the walk is saved');
  await shared('walk', 'Pace per km'); await p.tap('Done');
  await p.tab('Progress'); await p.see('Cycled');
  const totals = await p.page.locator('div').filter({ hasText: 'Training days' }).filter({ hasText: 'Cycled' }).filter({ visible: true }).last().textContent();
  ok(/Walked0\.\d km/.test(totals) && /Cycled3 km/.test(totals) && !totals.includes('Running'), 'Progress keeps walks and rides apart from runs');
}

run((browser) => Promise.all([fiveKilometres(browser), rideAndWalk(browser)]));
