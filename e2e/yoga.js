/**
 * Yoga: finding a session, doing it, what it leaves behind, and yoga when something hurts.
 * Start the app first (`npm run web`), then: node e2e/yoga.js [folder for screenshots]
 */
const { URL, ok, run, phone, onboard } = require('./phone');

const start = async (browser, options) => {
  const p = await phone(browser, options);
  await p.page.goto(URL, { timeout: 180000 });
  await p.see('Hi, I’m Mo. Let’s move.', 120000);
  await onboard(p);
  await p.see('Start the Body Check');
  return p;
};

async function practise(browser) {
  const p = await start(browser);
  await p.tab('Train'); await p.tap('Yoga', 'radio');
  for (const title of ['First yoga', 'Sun salutations', 'Strong yoga', 'Evening yoga', 'Breathe and rest']) ok(await p.see(title), `${title} is offered`);
  ok(!await p.see('Leg day', 500), 'the filter shows only yoga'); await p.shot('110-yoga-filter', true);

  await p.tap(/^Breathe and rest/); ok(await p.see('Alternate nostril breathing'), 'a session lists its poses'); await p.shot('111-yoga-session');
  await p.tap('Start workout');
  for (const [i, pose] of ['Easy seat', 'Alternate nostril breathing', 'Resting pose'].entries()) {
    ok(await p.see(`Exercise ${i + 1} of 3`) && await p.see(pose), `${pose} is number ${i + 1}`); await p.shot(`112-pose-${i + 1}`);
    await p.fill('seconds', i ? 120 : 60); await p.tap(/^Save set 1/);
    await p.see('Save an extra set'); await p.tap(i < 2 ? 'Next exercise' : 'Finish session');
  }
  ok(await p.see('How did it feel?'), 'the session is saved'); await p.shot('113-yoga-done', true);
  await p.page.goto(URL); ok(await p.see('Start the Body Check', 15000) && !await p.see('Done for today', 500), 'five minutes of breathing don’t end the training day');
  await p.page.goto(`${URL}/train?view=exercises`);
  const card = p.page.getByRole('button', { name: /^Yoga\. Last trained today/ }).filter({ visible: true });
  ok(await card.waitFor({ timeout: 15000 }).then(() => true, () => false), 'the exercise list shows yoga for today'); await p.shot('114-exercises');
  await card.click();
  ok(await p.see('Ready sessions') && await p.see('Vrikshasana') && await p.see('Bhujangasana'), 'the Yoga page has sessions and poses with their Sanskrit names, also cobra'); await p.shot('115-yoga-page', true);
  await p.tap(/^Tree pose/); ok(await p.see(/^Vrikshasana\. Yoga/), 'a pose has its own page'); await p.shot('116-tree', true);
  await p.page.goto(`${URL}/workout/edit`); await p.tap(/^Add an exercise/); await p.fill('Search', 'surya namaskar'); ok(await p.see('Sun salutation'), 'the search finds a pose by its Sanskrit name'); await p.shot('119-search');
}

async function coach(browser) {
  const p = await start(browser, { colorScheme: 'dark' });
  const ask = async (text, answer, what) => { await p.fill('Message', text); await p.tap('Send'); ok(await p.see(answer), what); };
  await p.tab('Coach');
  await ask('Suggest some yoga', /First yoga takes about/, 'Mo suggests a first yoga session'); await p.shot('117-coach-yoga');
  await ask('how to do surya namaskar', /One round counts as one rep/, 'Mo explains the sun salutation');
  await ask('I’m pregnant, can I do yoga?', /please ask one before you train/, 'a pregnancy goes to a doctor first');
  await ask('What should I eat before yoga?', /eat something small with quick energy/, 'a food question stays a food question');
  await p.tab('Train'); await p.tap('Yoga', 'radio'); await p.shot('118-yoga-dark', true);
  await p.page.goto(`${URL}/train`); await p.tap('Yoga', 'radio'); await p.tap(/^First yoga/); await p.tap('Start workout'); await p.see(/^Exercise 1 of/);
  await p.tap('Something hurts'); await p.tap('Knee', 'checkbox'); await p.tap(/^Save and skip/); await p.see(/^Exercise 1 of/);
  const seen = new Set();
  for (let guard = 0; guard < 12; guard++) {
    const now = ((await p.page.locator('body').innerText()).match(/Exercise \d of \d\n[^\n]+/g) ?? []).at(-1)?.split('\n')[1] ?? '';
    seen.add(now);
    if (!await p.page.getByRole('button', { name: 'Skip to the next exercise' }).filter({ visible: true }).count()) break;
    await p.tap('Skip to the next exercise'); await p.page.waitForTimeout(400);
  }
  ok(seen.has('Resting pose') && !seen.has('Warrior two') && !seen.has('Child’s pose'), `a sore knee takes out the poses that load it (${[...seen].join(', ')})`);
}

const parts = { practise, coach };
run((browser) => Promise.all((process.env.PART ? [parts[process.env.PART]] : Object.values(parts)).map((part) => part(browser))));
