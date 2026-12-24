/** A phone-sized browser window with a made-up GPS signal and a clock that can jump ahead. Used by the walk-throughs. */
const { URL, phone, onboard } = require('./phone');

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
  await p.see('Train your body. Master your skills.', 120000);
  await onboard(p);
  await p.see('I don’t know your level yet');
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

module.exports = { runner };
