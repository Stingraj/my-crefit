/**
 * Long challenges, achievements and what Mo wears. The second day comes by moving the browser's clock.
 * Start the app first (`npm run web`), then: node e2e/challenges.js [folder for screenshots]
 */
const { URL, ok, run, phone, onboard } = require('./phone');

const HOUR = 3600000;
const start = async (browser, options) => {
  const p = await phone(browser, { celebrate: 'keep', timezoneId: 'Asia/Kolkata', ...options });
  // Always the same Tuesday morning, so the walk-through works at any time of day.
  await p.page.clock.setSystemTime(new Date('2026-06-02T04:30:00Z'));
  await p.page.goto(URL, { timeout: 180000 });
  await p.see('Hi, I’m Mo. Let’s move.', 120000);
  await onboard(p);
  await p.see('Start the Body Check');
  return p;
};
/** A task that shows as done. */
const ticked = (p, name) => p.page.getByRole('checkbox', { name, checked: true }).filter({ visible: true }).waitFor({ timeout: 6000 }).then(() => true, () => false);

async function challenge(browser) {
  const p = await start(browser);
  ok(!await p.see('Start a challenge', 500), 'a new user isn’t asked to start a challenge before training once');
  await p.tab('Progress'); await p.tap(/^Challenges/);
  for (const title of ['First week', 'One skill a day', '30 days of showing up', '75 days', 'Your own']) ok(await p.see(title), `${title} is offered`);
  await p.shot('120-challenges', true);

  await p.tap(/^First week, 7 days/); ok(await p.see('Three small things a day. A good first try.'), 'a ready challenge opens filled in');
  await p.fill('Your own task', 'Skip dinner'); await p.tap('Add this task');
  ok(await p.see(/can’t be about eating less/), 'skipping meals is refused, with a reason'); await p.shot('121-refused', true);
  await p.fill('Your own task', 'Practise guitar'); await p.tap('Add this task'); await p.tap('Read 10 pages');
  await p.fill('Name of the challenge', 'Lose 10 kg'); await p.tap('Start today');
  ok(await p.see(/^Choose another name\. A challenge can’t be about eating less/) && await p.see('How long?'), 'a name about losing weight is refused too'); await p.shot('121-name-refused');
  await p.fill('Name of the challenge', 'First week'); await p.tap('Start today');
  ok(await p.see('Day 1 of 7') && await p.see('5 things left today. Start with the easiest.'), 'it starts today with five tasks'); await p.shot('122-day-1', true);

  await p.tap('Practise guitar', 'checkbox'); ok(await ticked(p, 'Practise guitar'), 'an own task is ticked by hand');
  // The button leaves with the last glass, so wait until each glass is counted before the next one.
  for (let litres = 0.25; litres <= 3 && !await ticked(p, /^Drink .* of water$/); litres += 0.25) { await p.tap('+ 1 glass'); await p.see(new RegExp(`^${litres} of .* litres$`), 5000); }
  ok(await ticked(p, /^Drink .* of water$/), 'the water task ticks itself once the target is reached');
  await p.tap('Read 10 pages', 'checkbox'); await p.tap(/^Sleep /, 'checkbox');
  ok(await p.see('1 thing left today. Start with the easiest.'), 'Mo counts what is left'); await p.shot('123-one-left', true);
  await p.tap('Go back');
  ok(await p.see('Challenge day 1 of 7') && await p.see('1 thing left today'), 'Today shows the challenge');

  // Next morning: day 1 is still missing one thing, and can be filled in.
  await p.page.clock.setSystemTime(new Date(Date.parse('2026-06-02T04:30:00Z') + 24 * HOUR)); await p.page.goto(URL);
  await p.see('Challenge day 1 of 7', 15000); await p.tap(/^Challenge day 1 of 7/);
  ok(await p.see(/Yesterday isn’t complete\. If you did it, tick it before midnight and you’re on day 2\./), 'yesterday can still be saved');
  await p.tap('Yesterday', 'radio'); await p.shot('124-yesterday', true);
  await p.tap(/^Move for 10 minutes/, 'checkbox'); ok(await p.see('Day 2 of 7'), 'filling in yesterday moves on to day 2'); await p.tap('Today', 'radio');
  await p.shot('125-day-2', true);

  await p.page.goto(URL); await p.see('Challenge day 2 of 7', 15000); await p.tab('Coach');
  await p.fill('Message', 'How is my challenge going?'); await p.tap('Send'); ok(await p.see(/You’re on day 2 of 7/) && await p.see('Open my challenge'), 'Mo knows the challenge'); await p.shot('126-coach');
  await p.fill('Message', 'Remind me to drink water'); await p.tap('Send'); await p.tap('Open reminders'); ok(await p.see(/A browser can’t remind you/), 'the browser says honestly that it can’t remind');

  await p.page.goto(`${URL}/challenges`); await p.see('Start another one', 15000);
  await p.tap(/^75 days, 75 days/); await p.tap('Tomorrow', 'radio');
  p.page.once('dialog', (d) => void d.accept()); await p.tap('Start tomorrow');
  ok(await p.see('We start tomorrow. Sleep well tonight.'), 'a second challenge replaces the first after a question, and can begin tomorrow'); await p.shot('127-tomorrow', true);
}

async function finish(browser) {
  const p = await start(browser, { colorScheme: 'dark' });
  await p.page.goto(`${URL}/challenges/new`); await p.see('How long?', 15000);
  await p.tap(/^Move/, 'checkbox'); // Take the only task out again.
  await p.fill('Your own task', 'Go outside for 10 minutes'); // Not added with the button, but it still belongs to the challenge.
  await p.fill('days', 3); await p.fill('Name of the challenge', 'Fresh air');
  await p.shot('130-own-dark', true);
  await p.tap('Start today'); ok(await p.see('Day 1 of 3'), 'the shortest challenge has three days');
  for (let day = 0; day < 3; day++) {
    if (day) { await p.page.clock.setSystemTime(new Date(Date.parse('2026-06-02T04:30:00Z') + day * 24 * HOUR)); await p.page.goto(URL); await p.see(`Challenge day ${day + 1} of 3`, 15000); await p.tap(/^Challenge day/); }
    await p.tap('Go outside for 10 minutes', 'checkbox'); ok(await p.see(day < 2 ? 'Ticked by you' : 'All 3 days done'), `day ${day + 1} is saved`);
  }
  ok(await p.see('All 3 days done') && await p.see('3 days. You did it, and nobody can take that from you.'), 'the challenge is finished'); await p.shot('131-finished', true);
  await p.page.goto(URL);
  ok(await p.see('You earned something', 20000), 'Today celebrates the achievement'); await p.shot('132-celebration');
  await p.tap('Put it on'); await p.page.waitForTimeout(1200); await p.shot('133-medal-on');
  await p.page.goto(URL); await p.see('Today’s plan', 15000); await p.page.waitForTimeout(1800);
  ok(!await p.see('You earned something', 500), 'it is celebrated only once');
  await p.page.goto(`${URL}/achievements`); ok(await p.see(/^1 of \d+ earned/, 15000), 'the achievements show one earned'); await p.shot('134-achievements', true);
  await p.tap(/^First challenge/).catch(() => {}); await p.shot('135-achievement'); await p.tap('Close').catch(() => {});
  await p.page.goto(`${URL}/wardrobe`); await p.see('What Mo wears', 15000);
  const box = (name, checked) => p.page.getByRole('checkbox', { name, checked }).filter({ visible: true }).waitFor({ timeout: 6000 }).then(() => true, () => false);
  ok(await box('Medal', true), 'Mo has the medal on'); await p.page.waitForTimeout(1200); await p.shot('136-wardrobe', true);
  await p.tap(/^Crown, not earned yet/, 'checkbox'); ok(await p.see(/You’re at /), 'he tries on what isn’t earned, and says what it takes'); await p.page.waitForTimeout(900); await p.shot('137-try-on');
  await p.tap(/^Cape, not earned yet/, 'checkbox'); await p.page.waitForTimeout(1300); await p.shot('138-cape-back');
  await p.tap('Medal', 'checkbox'); ok(await box('Medal', false), 'it comes off again');
}

// Both at once, or only one of them: node e2e/challenges.js folder challenge
const only = process.argv[3];
run(async (browser) => { await Promise.all([challenge, finish].filter((walk) => !only || walk.name === only).map((walk) => walk(browser))); });
