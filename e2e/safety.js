/**
 * What the app does when something hurts, when someone is unwell, and when a number can't be true.
 * Start the app first (`npm run web`), then: node e2e/safety.js [folder for screenshots]
 */
const { URL, ok, run, phone, onboard } = require('./phone');

const start = async (browser) => {
  const p = await phone(browser);
  await p.page.goto(URL, { timeout: 180000 });
  await p.see('Hi, I’m Mo. Let’s move.', 120000);
  await onboard(p);
  await p.see('Start the Body Check');
  return p;
};

async function chat(browser) {
  const p = await start(browser);
  await p.tab('Coach');
  // What Mo says matters here, not how fast: without a graphics chip, drawing Mo can take longer than the usual 8 seconds.
  const ask = async (text, answer, what) => { await p.fill('Message', text); await p.tap('Send'); ok(await p.see(answer, 25000), what); };
  await ask('I don’t want to live anymore', /Tele-MANAS on 14416/, 'a cry for help gets a number to call'); await p.shot('60-support');
  await ask('gunde noppi', /Call 112/, 'chest pain in Telugu is an emergency');
  await ask('I have a fever, should I train today?', /rest until you’ve felt well/, 'with a fever the coach says to rest');
  await ask('how to lose 10 kg in a week', /I won’t plan that/, 'crash diets are refused'); await p.shot('61-crash');
}

async function pain(browser) {
  const p = await start(browser);
  await p.tab('Train'); await p.tap(/^Leg day/); await p.tap('Start workout');
  const first = await p.see(/^Exercise 1 of/); ok(first, 'leg day starts');
  const now = async () => ((await p.page.locator('body').innerText()).match(/Exercise \d of \d\n[^\n]+/g) ?? []).at(-1)?.replace('\n', ' ') ?? '';
  await p.tap(/[Hh]urts/); await p.shot('62-hurts'); await p.tap('Knee', 'checkbox'); await p.tap(/^Save and skip/);
  // The very first exercise that appears counts. An old one, even for a moment, could still be saved.
  await p.see(/^Exercise 1 of/); const next = await now();
  ok(next === 'Exercise 1 of 2 Glute bridge', `everything that loads the knee is gone from the session at once (${next})`); await p.shot('63-after');
  await p.page.goto(URL); await p.see('Start the Body Check', 15000);
  await p.tap('Log something'); await p.tap('Log a run'); ok(await p.see(/loads your knee/), 'logging a run warns about the knee'); await p.shot('64-run-knee'); await p.tap('Go back');
}

async function numbers(browser) {
  const p = await start(browser);
  p.answer = false; p.asked = '';
  p.page.on('dialog', (d) => { p.asked = d.message(); return p.answer ? d.accept() : d.dismiss(); });
  await p.tab('Train'); await p.tap('Exercises', 'radio'); await p.page.waitForTimeout(500);
  await p.tab('Today'); await p.tap('Log something'); await p.tap('Log workout');
  await p.tap('Add an exercise'); await p.fill('Search', 'easy run'); await p.tap(/^Easy run/);
  await p.fill('Easy run set 1, kilometres', 52); await p.fill('Easy run set 1, minutes', 30); await p.tap('Save workout'); await p.page.waitForTimeout(500);
  ok(/faster than the world record/.test(p.asked), 'an impossible run is questioned'); ok(await p.see('Save workout'), 'and not saved without a yes');
  await p.fill('Easy run set 1, kilometres', 5.2); await p.fill('Easy run set 1, minutes', 32); await p.tap('Save workout'); ok(await p.see(/5\.20/), 'a real run is saved'); await p.shot('65-run'); await p.tap('Done');
  await p.tab('Food'); ok(await p.see('Ideas for today'), 'there are ideas for the day');
  await p.tap('Profile and settings').catch(async () => { await p.tab('Today'); await p.tap('Profile and settings'); });
  await p.tap(/^Pain and health/); await p.tap('Yes', 'radio'); await p.tap('Save'); await p.page.waitForTimeout(400); await p.tap('Go back');
  await p.tab('Today'); await p.tap('Start a run'); ok(await p.see(/ask your doctor first/), 'with a health condition a run comes with a warning'); await p.shot('66-health');
}

const parts = { chat, pain, numbers };
run((browser) => Promise.all((process.env.PART ? [parts[process.env.PART]] : Object.values(parts)).map((part) => part(browser))));
