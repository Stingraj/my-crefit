/**
 * Doing sets: the timer that saves by itself, the rest, correcting a set, the coach's voice, and all of it on a small phone.
 * Start the app first (`npm run web`), then: node e2e/session.js [folder for screenshots]
 */
const { URL, ok, run, phone, onboard } = require('./phone');

/** A clock that can jump ahead, and a voice that writes down what it says. */
function helpers() {
  const real = Date.now.bind(Date);
  window.ahead = 0;
  Date.now = () => real() + window.ahead;
  window.said = [];
  window.speechSynthesis.speak = (m) => { window.said.push(m.text); };
}

async function start(browser, options) {
  const p = await phone(browser, options);
  await p.page.addInitScript(helpers);
  await p.page.goto(URL, { timeout: 180000 });
  await p.see('Hi, I’m Mo. Let’s move.', 120000);
  await onboard(p);
  await p.see('Start the Body Check');
  await p.page.goto(`${URL}/workout/edit`);
  await p.fill('Name', 'Sides and squats');
  for (const [search, title] of [['side plank', /^Side plank/], ['push-up', /^Push-up/]]) { await p.tap(/^Add an exercise/); await p.fill('Search', search); await p.tap(title); }
  await p.tap('Save workout'); await p.tap('Start workout');
  await p.see(/^Exercise 1 of 2/);
  return p;
}

const jump = (p, seconds) => p.page.evaluate((s) => { window.ahead += s * 1000; }, seconds);
const said = (p) => p.page.evaluate(() => window.said);
/** Whether a button can be tapped without scrolling. */
const reachable = (p, name) => p.page.getByRole('button', { name }).filter({ visible: true }).last().evaluate((el) => {
  const b = el.getBoundingClientRect();
  return [b.top + 6, b.bottom - 8].every((y) => { const top = document.elementFromPoint(b.x + b.width / 2, y); return !!top && el.contains(top); });
});

async function sets(browser) {
  const p = await start(browser);
  ok((await said(p)).length === 0, 'nothing speaks until someone turns the voice on');
  await p.tap('Coach voice', 'switch');
  ok(await p.page.waitForFunction(() => window.said.some((t) => t.startsWith('Side plank')), undefined, { timeout: 5000 }).then(() => true, () => false), 'the voice explains the exercise'); await p.shot('130-voice');

  ok(await p.see(/^Set 1 of \d, left side$/), 'the set and the side are named');
  await p.tap(/^Start set 1, left/); await p.see('Get into position'); await p.shot('131-count-in');
  await jump(p, 5); await p.see(/^of \d+ seconds$/); await jump(p, 12); await p.page.waitForTimeout(300); await jump(p, 100);
  ok(await p.see('Target reached'), 'the ring says when the target is reached'); await p.shot('132-target');
  await p.tap('Stop and save');
  ok(await p.see(/^Next: Set 1 of \d, right side/), 'the other side is next');
  const before = await said(p);
  ok(before.includes('Go') && before.includes('Target reached. Stop when you like.') && before.some((t) => /^Saved. Rest for/.test(t)), 'the voice says go, the target and the rest');

  ok(await reachable(p, 'Skip the rest') && await reachable(p, '+15 s'), 'the rest buttons are not covered');
  const left = async () => { const [m, s] = (await p.page.getByRole('timer').filter({ visible: true }).last().innerText()).split(':').map(Number); return m * 60 + s; };
  const was = await left(); await p.tap('+15 s'); await p.page.waitForTimeout(300); const now = await left();
  ok(now - was >= 12 && now - was <= 15, `fifteen seconds more rest (${was} to ${now})`); await p.shot('133-rest');
  const saved = p.page.getByText(/^Saved: \d+/).filter({ visible: true }).last(), first = await saved.innerText();
  for (let i = 0; i < 3; i++) await p.tap('One second less');
  ok(await p.see(`Saved: ${Number(first.match(/\d+/)[0]) - 3} seconds`), 'three quick taps all count');
  await jump(p, 300);
  ok(await p.see(/^Set 1 of \d, right side$/), 'the rest ends by itself'); ok((await said(p)).some((t) => /^Next: Set 1 of \d, right side/.test(t)), 'and the voice says what is next');

  await p.page.reload();
  ok(await p.see(/^Set 1 of \d, right side$/, 30000), 'a reload goes on with the same set');
  ok(await p.page.getByRole('switch', { name: 'Coach voice' }).last().getAttribute('aria-checked') === 'true', 'the voice stays on');
  await p.tap('Coach voice', 'switch'); await p.page.evaluate(() => { window.said = []; });

  for (const next of [/^Next: Set 2 of 2, left/, /^Next: Set 2 of 2, right/, /^All 2 sets done$/]) {
    await p.tap('Type it in instead'); await p.fill('seconds', 20); await p.tap(/^Save set/); await p.see(next);
    if (next.source.startsWith('^Next')) await p.tap('Skip the rest');
  }
  ok(await p.see(/^All 2 sets done$/), 'both sides of both sets are done');
  ok(await p.see('Next exercise') && await reachable(p, 'Next exercise'), 'when all sets are done, the next exercise is one tap away'); await p.shot('134-done');
  await p.tap('Do an extra set'); ok(await p.see('Extra set'), 'an extra set is possible'); await p.tap('Type it in instead'); await p.fill('seconds', 21); await p.tap('Save an extra set'); await p.see(/^All \d sets done$/);
  await p.tap('Next exercise'); await p.tap(/^Save set 1/); await p.shot('135-reps-rest');
  ok(await p.see(/^Saved: \d+ reps$/), 'repetitions are saved in one tap'); await p.tap('One rep more');
  ok((await said(p)).length === 0, 'switched off, the voice is silent');
  await p.tap('Finish session'); await p.shot('136-finish');
  ok(await p.see('First records') && await p.see('1 of 3 training days'), 'the end shows first records and the week'); await p.shot('137-finish-all', true);
  await p.page.reload(); await p.see('How did it feel?', 30000);
  await p.tap('Done'); ok(await p.see('You trained today.', 15000), 'Today knows about it');
}

/** A small phone, with reduced motion and at night. */
async function small(browser) {
  const p = await start(browser, { viewport: { width: 360, height: 640 }, colorScheme: 'dark', reducedMotion: 'reduce' });
  ok(await reachable(p, /^Start set 1, left/), 'on a common small phone the start button needs no scrolling'); await p.shot('140-small-set');
  await p.tap(/^Start set 1, left/); await jump(p, 5); await p.see(/^of \d+ seconds$/); await p.shot('141-small-hold');
  await jump(p, 20); await p.tap('Stop and save'); await p.see(/^Next: Set 1/); await p.shot('142-small-rest');
  await p.tap('Skip the rest'); await p.tap('Skip to the next exercise'); await p.tap(/^Save set 1/); await p.tap('Finish session');
  ok(await p.see('How did it feel?'), 'a small phone gets through a session too'); await p.shot('143-small-finish');
  await p.tap('Done'); await p.see(/training days$/); await p.shot('144-small-today'); await p.shot('145-small-today-all', true);
  for (let i = 0; i < 3; i++) await p.tap(/add 250 millilitres of water$/);
  ok(await p.see('0.75 of 2.5 litres', 1500), 'three quick glasses are on the screen at once');
  await p.tap(/^Water: /); ok(await p.see(/^Water: (total|average|latest)/), 'the water line opens the water chart') ; await p.shot('146-small-water');
}

const parts = { sets, small };
run((browser) => (process.env.PART ? parts[process.env.PART](browser) : Promise.all([sets(browser), small(browser)])));
