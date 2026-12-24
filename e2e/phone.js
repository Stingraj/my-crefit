/** A phone-sized browser window, with small helpers to use the app the way a person does. */
const { chromium } = require('playwright');
const { mkdirSync } = require('node:fs');

const URL = process.env.APP_URL ?? 'http://localhost:8081';
/** How long a screen may take. Drawing Mo without a graphics card is slow, so a slow computer can ask for more. */
const WAIT = Number(process.env.WAIT ?? 8000);
const OUT = process.argv[2] ?? 'e2e/screenshots';
mkdirSync(OUT, { recursive: true });

const problems = [];
let checks = 0;
const ok = (condition, text) => { checks++; if (!condition) { problems.push(text); console.log('FAILED ', text); } else console.log('ok     ', text); };

/** Runs a walk-through, prints the result and sets the exit code. */
async function run(walk) {
  // Mo is 3D. This computer has no graphics card, so the browser draws him in software.
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try { await walk(browser); } catch (e) { problems.push(e.message.slice(0, 600)); }
  if (problems.length) for (const [i, page] of browser.contexts().flatMap((c) => c.pages()).entries()) await page.screenshot({ path: `${OUT}/stopped-${i}.png` }).catch(() => {});
  await browser.close();
  const unique = [...new Set(problems)];
  console.log(unique.length ? `\n${unique.length} problems:\n${unique.join('\n')}` : `\nAll ${checks} checks passed.`);
  process.exit(unique.length ? 1 : 0);
}

async function phone(browser, { celebrate = 'close', ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, locale: 'en-IN', ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(WAIT);
  page.setDefaultNavigationTimeout(45000); // The first visit waits for the app to be bundled.
  page.on('pageerror', (e) => problems.push(`Page error: ${e.message.slice(0, 300)}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource|GPU stall/.test(m.text())) problems.push(`Console error: ${m.text().slice(0, 300)}`); });
  // Today celebrates new achievements by itself. Like a person, close that and go on. e2e/challenges.js looks at it closely.
  if (celebrate === 'close') await page.addLocatorHandler(page.getByText(/^You earned (something|\d+ achievements)$/).filter({ visible: true }).first(), async () => { await page.getByRole('button', { name: 'Close' }).filter({ visible: true }).last().click(); });
  // Screens below the top one stay in the page, so only look at what is visible.
  const seen = (locator) => locator.filter({ visible: true }).last();
  return {
    context, page,
    tap: (name, role = 'button') => seen(page.getByRole(role, { name, exact: typeof name === 'string' })).click(),
    fill: (label, value) => seen(page.getByLabel(label, { exact: true })).fill(String(value)),
    see: async (text, timeout = WAIT) => { try { await seen(page.getByText(text)).waitFor({ timeout }); return true; } catch { return false; } },
    gone: async (text, timeout = WAIT) => { try { await page.waitForFunction((t) => ![...document.querySelectorAll('div,span')].some((x) => !x.children.length && x.checkVisibility() && new RegExp(t).test(x.textContent)), text.source ?? text, { timeout }); return true; } catch { return false; } },
    shot: async (name, full) => { await page.waitForTimeout(450); await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: !!full }); },
    // Night background: whatever is painted at the left edge of the screen.
    dark: async () => {
      try {
        await page.waitForFunction(() => {
          let el = document.elementFromPoint(3, innerHeight / 2);
          while (el && getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)') el = el.parentElement;
          return !!el && getComputedStyle(el).backgroundColor === 'rgb(18, 16, 14)';
        }, undefined, { timeout: 5000 });
        return true;
      } catch { return false; }
    },
    tab: (name) => seen(page.getByRole('tab', { name })).click(),
  };
}

async function onboard(p) {
  await p.tap('Set up my training');
  await p.fill('Name', 'Asha');
  await p.shot('02-name');
  await p.tap('Continue');
  await p.tap('Get stronger', 'checkbox');
  await p.tap('Learn skills', 'checkbox');
  await p.shot('03-goals');
  await p.tap('Continue');
  await p.tap('I train now and then', 'radio');
  await p.tap('Continue');
  await p.tap('More minutes a day');
  await p.shot('04-time');
  await p.tap('Continue');
  await p.tap('Pull-up bar', 'checkbox');
  await p.tap('Skateboard', 'checkbox');
  await p.tap('Continue');
  await p.tap('₹200', 'radio');
  await p.shot('05-food');
  await p.tap('Continue');
  await p.tap('Enter my numbers');
  await p.fill('height', 168); await p.fill('weight', 62); await p.fill('year of birth', 1998);
  await p.shot('05-body');
  await p.tap('Continue');
  await p.shot('06-safety');
  await p.tap('Finish setup');
}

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

module.exports = { URL, OUT, ok, run, phone, onboard, fakeGps };
