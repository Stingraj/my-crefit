/**
 * Records a simulated 5 km run in a phone-sized browser window, with a pause and a restart.
 * Start the app first (`npm run web`), then: node e2e/record.js [folder for screenshots]
 * GPS and the clock are simulated, so half an hour of running takes seconds. A locked screen needs a real phone.
 */
const { URL, ok, run, phone, onboard } = require('./phone');
const { gps, leg, SPEED, stay } = require('../tests/support/sampleRun');

/** A phone whose GPS, clock and voice are in our hands. */
async function runner(browser, { permission = 'granted', ...options } = {}) {
  const p = await phone(browser, options);
  const said = [];
  await p.context.exposeFunction('saidAloud', (text) => { said.push(text); });
  await p.context.addInitScript((state) => {
    let next = 1;
    const watchers = new Map();
    const wrap = (q) => ({ timestamp: q.at, coords: { latitude: q.latitude, longitude: q.longitude, accuracy: q.accuracy, altitude: q.altitude, altitudeAccuracy: null, heading: null, speed: null } });
    if (location.protocol === 'about:') return; // The empty page that stands for a closed app.
    window.permission = sessionStorage.getItem('permission') ?? state;
    window.sendPositions = (points) => { for (const q of points) for (const send of [...watchers.values()]) send(wrap(q)); return watchers.size; };
    Object.defineProperty(navigator, 'geolocation', { value: {
      watchPosition: (send) => { watchers.set(next, send); return next++; }, clearWatch: (id) => { watchers.delete(id); },
      getCurrentPosition: (yes) => { window.permission = 'granted'; sessionStorage.setItem('permission', 'granted'); yes(wrap({ at: Date.now(), latitude: 0, longitude: 0, accuracy: 5 })); },
    } });
    navigator.permissions.query = async () => ({ state: window.permission });
    window.speechSynthesis.speak = (words) => { window.saidAloud(words.text); };
  }, permission);
  let now = Date.parse('2026-03-04T06:30:00Z');
  await p.page.clock.install({ time: now });
  const at = async (time) => { now = time; await p.page.clock.setSystemTime(now); };
  /** Everything a screen reader would say about the numbers and the state on the screen. */
  const numbers = () => p.page.evaluate(() => [...document.querySelectorAll('[aria-label^="Distance: "], [aria-live]')].map((e) => e.getAttribute('aria-label') ?? e.textContent).join('|'));
  return {
    ...p, said, at, now: () => now,
    /** Waits until something is true on the page. */
    until: async (check, timeout = 8000) => { for (let i = 0; i < timeout / 100; i++) { if (await check()) return true; await p.page.waitForTimeout(100); } return false; },
    /** Sends positions in groups of ten seconds and moves the clock along. */
    async go(points) {
      await p.page.waitForFunction(() => window.sendPositions([]) > 0, undefined, { timeout: 8000 });
      for (let i = 0; i < points.length; i += 10) {
        const some = points.slice(i, i + 10);
        await at(some.at(-1).at);
        await p.page.evaluate((list) => window.sendPositions(list), some);
      }
      // Until the numbers rest. The screen shows a new time twice a second.
      for (let last = '', same = 0; same < 3;) { await p.page.waitForTimeout(250); const next = await numbers(); same = next === last ? same + 1 : 0; last = next; }
    },
    gone: async (text) => p.page.waitForFunction((words) => ![...document.querySelectorAll('div')].some((e) => e.checkVisibility() && !e.children.length && new RegExp(words).test(e.textContent)), text, { timeout: 8000 }).then(() => true, () => false),
    count: (name) => p.page.getByRole('button', { name, exact: true }).filter({ visible: true }).count(),
    async kilometres() { return Number((await p.page.getByLabel(/^Distance: [\d.]+ k/).filter({ visible: true }).last().getAttribute('aria-label')).match(/[\d.]+/)[0]); },
    async open() { await p.page.goto(URL, { timeout: 180000 }); },
  };
}

async function newcomer(browser, options) {
  const p = await runner(browser, options);
  await p.open();
  await p.see('Hi, I’m Mo. Let’s move.', 120000);
  await onboard(p);
  await p.see('Start the Body Check', 20000);
  return p;
}

async function fiveKilometres(browser) {
  const p = await newcomer(browser);
  const measure = gps();
  /** Runs along the route. The app is given time around each full kilometre, because it doesn't speak about old news. */
  const runTo = async (from, to) => {
    const stops = [1000, 2000, 3000, 4000].flatMap((k) => [k - 40, k + 60]).filter((m) => m > from && m < to);
    for (const [i, end] of [...stops, to].entries()) await p.go(leg({ start: p.now(), from: stops[i - 1] ?? from, to: end, measure }));
  };
  await p.tap('Log something'); await p.shot('60-plus');
  await p.tap('Record with GPS');
  ok(await p.see('Looking for GPS. This works best outside'), 'Record looks for GPS');
  await p.tap('Skate', 'radio');
  const autoPause = async () => p.page.getByRole('switch', { name: 'Auto-pause' }).last().getAttribute('aria-checked');
  ok(await p.until(async () => await autoPause() === 'false'), 'auto-pause starts off for skating');
  await p.tap('Run', 'radio');
  ok(await p.until(async () => await autoPause() === 'true'), 'auto-pause starts on for running');
  await p.go(stay({ start: p.now(), at: 0, seconds: 5, measure }));
  ok(await p.see('GPS is good'), 'Record says when GPS is ready'); await p.shot('61-ready');

  await p.tap('Start run');
  ok(await p.see('kilometres'), 'the run starts');
  ok(await p.count('Finish') === 0, 'a run can’t be finished by accident');
  await runTo(0, 1200); await p.shot('62-running');
  ok(await p.see(/^\/km$|Pace, \/km/), 'a run shows its pace');
  // A red light for half a minute.
  await p.go(stay({ start: p.now(), at: 1200, seconds: 30, measure }));
  ok(await p.see('Paused by itself. Move to go on'), 'standing still pauses the run'); await p.shot('63-still');
  await runTo(1200, 2000);
  await p.tap('Pause');
  ok(await p.see('Paused') && await p.count('Finish') === 1, 'Finish appears after Pause'); await p.shot('64-paused');
  const before = await p.kilometres();
  const pausedAt = p.now();
  await p.go(stay({ start: pausedAt, at: 2000, seconds: 90, radius: 45, measure }));
  ok(await p.kilometres() === before, `walking around in a pause isn’t counted (${before} km)`);
  await p.tap('Resume'); await p.see('Pause');
  await runTo(2000, 3480);

  // The phone closes the app. The runner goes on for 40 seconds.
  await p.page.goto('about:blank');
  await p.at(p.now() + 40_000);
  await p.open();
  ok(await p.see('Continue your run', 60000), 'Today offers to continue the run after a restart'); await p.shot('65-continue');
  await p.tap(/^Continue your run/);
  await runTo(3480 + 40 * SPEED, 5000);
  await p.tap('Pause'); await p.tap('Finish');
  ok(await p.see('Run saved'), 'the run is saved'); await p.shot('66-saved');
  const fact = async (name) => (await p.page.getByLabel(new RegExp(`^${name}: `)).filter({ visible: true }).last().getAttribute('aria-label'));
  const metres = Number((await fact('Distance')).match(/[\d.]+/)[0]) * 1000;
  ok(metres >= 4950 && metres <= 5050, `5 km with a pause and a restart is saved as ${metres / 1000} km`);
  const [minutes, seconds] = (await fact('Time')).match(/\d+/g).map(Number);
  ok(Math.abs(minutes * 60 + seconds - 5000 / SPEED) < 15, `the time leaves out both pauses (${minutes}:${String(seconds).padStart(2, '0')})`);
  const spoken = p.said.map((s) => s.split('.')[0]);
  ok(['1 kilometre', '2 kilometres', '3 kilometres', '4 kilometres'].every((k) => spoken.filter((s) => s === k).length === 1), `every kilometre is spoken once (${p.said.join(' ') || 'nothing was said'})`);

  await p.page.reload();
  ok(await p.see(/km$|Distance/, 60000) && Number((await fact('Distance')).match(/[\d.]+/)[0]) * 1000 === metres, 'the run is still there after a reload');
  await p.tap('Done');
  ok(await p.see('Coach') && await p.gone('^Continue your run$'), 'Today no longer offers to continue it');
  await p.tab('Train'); await p.shot('67-train'); await p.tap(/^Record with GPS/);
  ok(await p.see(/km run$/), 'Record lists the run'); await p.shot('68-list', true);
  p.page.on('dialog', (d) => d.accept());
  await p.tap(/km run, Today/); await p.tap('Delete this run');
  ok(await p.gone('km run$'), 'a run can be deleted');
}

async function lostAndRide(browser) {
  const p = await newcomer(browser, { colorScheme: 'dark' });
  p.page.on('dialog', (d) => d.accept());
  await p.tap('Log something'); await p.tap('Record with GPS');
  await p.tap('Ride', 'radio');
  await p.tap('Voice', 'switch');
  await p.go(stay({ start: p.now(), at: 0, seconds: 3 })); await p.shot('70-ready-dark');
  await p.tap('Start ride'); await p.see('kilometres');
  await p.go(leg({ start: p.now(), to: 1500, speed: 6 }));
  ok(await p.see('Speed, km/h'), 'a ride shows its speed'); await p.shot('71-ride-dark');
  ok(p.said.length === 0, 'the voice stays quiet when it is off');
  await p.page.goto('about:blank'); await p.at(p.now() + 300_000); await p.open();
  await p.see('Continue your ride', 60000); await p.tap(/^Continue your ride/);
  ok(await p.see('Looking for GPS') && await p.see('Time and distance wait until GPS is back.'), 'the screen says that it waits for GPS');
  await p.go(leg({ start: p.now(), from: 3000, to: 3300, speed: 6 }));
  ok(await p.see('GPS was gone for 5 minutes. That part isn’t counted.'), 'a long gap is left out, and the app says so'); await p.shot('72-lost-dark');
  const km = await p.kilometres();
  ok(km >= 1.77 && km <= 1.81, `only what GPS saw is counted (${km} km)`);
  await p.tap('Pause'); await p.shot('73-paused-dark'); await p.tap('Throw this ride away');
  ok(await p.see('Start ride'), 'a ride can be thrown away');
}

async function permission(browser) {
  const p = await newcomer(browser, { permission: 'prompt' });
  await p.page.goto(`${URL}/record`);
  ok(await p.see(/^MOTION needs your location/, 60000), 'Record explains why it needs the location'); await p.shot('74-ask');
  await p.tap('Allow location');
  ok(await p.see('Looking for GPS. This works best outside'), 'allowing it turns GPS on');
  const no = await newcomer(browser, { permission: 'denied' });
  await no.page.goto(`${URL}/record`);
  ok(await no.see(/^MOTION may not use your location/, 60000), 'a refused location is explained'); await no.shot('75-denied');
}

run((browser) => Promise.all([fiveKilometres(browser), lostAndRide(browser), permission(browser)]));
