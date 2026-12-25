/**
 * What goes wrong in real life: a double tap, leaving without saving, a tap on the wrong button, midnight, and a phone that can't save.
 * Start the app first (`npm run web`), then: node e2e/careful.js [folder for screenshots]
 * PART=forms|taps|deletes|full runs one part.
 */
const { URL, ok, run, phone, onboard } = require('./phone');

/** A clock that can jump ahead, and a database that can refuse to write, as on a full phone. */
function helpers() {
  const real = Date.now.bind(Date), RealDate = Date;
  window.ahead = 0;
  window.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [real() + window.ahead])); } static now() { return real() + window.ahead; } };
  const post = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function send(message, ...rest) { if (window.full && message?.type === 'run') throw new Error('database or disk is full'); return post.call(this, message, ...rest); };
}

async function start(browser) {
  const p = await phone(browser);
  p.asked = []; p.yes = true;
  p.page.on('dialog', (d) => { p.asked.push(d.message()); void (p.yes ? d.accept() : d.dismiss()); });
  p.twice = (name, role = 'button') => p.page.getByRole(role, { name, exact: typeof name === 'string' }).filter({ visible: true }).last().dblclick();
  p.count = (name, role = 'button') => p.page.getByRole(role, { name }).filter({ visible: true }).count();
  p.open = async (path, text) => { await p.page.goto(`${URL}${path}`); return p.see(text, 60000); };
  p.calm = () => p.page.waitForTimeout(700);
  await p.page.addInitScript(helpers);
  await p.open('/', 'Hi, I’m Mo. Let’s move.');
  await onboard(p);
  await p.see('Start the Body Check');
  return p;
}

async function forms(browser) {
  const p = await start(browser);

  // A pain area that isn't saved would let the app plan exercises that hurt.
  await p.tab('Today'); await p.open('/profile', 'Asha'); await p.tap(/^(Pain|Health)/); await p.tap('Knee', 'checkbox');
  p.yes = false; await p.tap('Go back');
  ok(p.asked.some((t) => t.startsWith('Leave without saving?')), 'leaving a changed setting asks first');
  ok(await p.count('Knee', 'checkbox') === 1, 'and saying no stays there');
  p.yes = true; p.asked = [];
  if (!await p.count('Knee', 'checkbox')) { await p.tap(/^(Pain|Health)/); await p.tap('Knee', 'checkbox'); }
  await p.tap('Save'); await p.calm(); await p.tap(/^(Pain|Health)/); await p.calm(); await p.tap('Go back');
  ok(p.asked.length === 0, 'leaving a saved or untouched setting does not ask');

  // An emptied number is not a number.
  await p.open('/profile', 'Asha'); await p.tap(/^Water/); await p.fill('millilitres a day', ''); await p.page.keyboard.press('Tab');
  ok(await p.page.getByLabel('millilitres a day', { exact: true }).filter({ visible: true }).last().inputValue() === '2500', 'an emptied number goes back to what it was');
  await p.fill('millilitres a day', 3000); await p.tap('Save'); await p.calm();

  p.asked = []; p.yes = false;
  await p.open('/food/own', 'What goes in'); await p.fill('What is it?', 'Family dal'); await p.tap('Go back');
  ok(p.asked.some((t) => t.startsWith('Leave without saving?')) && await p.see('What goes in', 2000), 'leaving a half-written recipe asks first');
  p.yes = true;
  await p.open('/food/own', 'What goes in'); await p.fill('What is it?', 'Family dal'); await p.fill('Search ingredients', 'arhar'); await p.tap('Toor dal'); await p.fill('Toor dal, g', 20000);
  ok(await p.see(/more than one meal can have/, 3000) && await p.page.getByRole('button', { name: 'Save' }).filter({ visible: true }).last().isDisabled(), 'a meal with impossible numbers can’t be saved, and it says why');
  await p.shot('170-too-much');

  ok(await p.open('/track?kind=run&step=nonsense', /Allow location|GPS|Start run/), 'an old link to an unknown exercise still opens the recorder');
}

async function taps(browser) {
  const p = await start(browser);
  await p.workouts(); await p.open('/workout/morning', 'Start workout');
  await p.twice('Start workout'); await p.see(/^Exercise 1 of/); await p.calm();
  await p.tap('Go back'); await p.calm();
  ok(await p.see('Start workout', 3000), 'two taps on start open one workout');

  await p.tab('Food').catch(() => p.open('/food', 'Today’s meals')); await p.see('Today’s meals');
  await p.tap('Yesterday', 'radio'); await p.tap('Add to breakfast'); await p.fill('Search food', 'poha'); await p.tap('Log Poha with peanuts now'); await p.tap('Done');
  await p.tap('Today', 'radio'); await p.twice(/^Same breakfast as yesterday/); await p.calm();
  const logged = () => p.count(/Change or remove$/);
  ok(await logged() === 1, `two taps repeat breakfast once (${await logged()})`);
  await p.page.getByRole('button', { name: /^I ate / }).filter({ visible: true }).first().dblclick(); await p.calm();
  ok(await logged() === 2, `two taps on an idea log one meal (${await logged()})`);

  // Two glasses, one right after the other, are two glasses.
  await p.tap('Add 250 ml'); await p.tap('Add 250 ml');
  ok(await p.see('500 ml'), 'two glasses of water are both counted');

  // Someone looked at today by tapping it, and leaves the screen open over night.
  await p.tap('Today', 'radio'); await p.page.evaluate(() => { window.ahead += 24 * 3600 * 1000; document.dispatchEvent(new Event('visibilitychange')); }); await p.calm();
  ok(await p.see('Today’s meals', 3000) && !await p.count(/Change or remove$/), 'the next morning, Food shows the new day');
}

async function deletes(browser) {
  const p = await start(browser);
  await p.open('/exercise/push-2', 'Your numbers'); await p.tap('Your record', 'radio'); await p.tap('Write a note'); await p.fill('New note', 'Elbows closer'); await p.tap('Save note'); await p.see('Elbows closer');
  p.yes = false; await p.tap(/^Note from today/i); await p.tap('Delete note'); await p.calm();
  ok(p.asked.some((t) => /Delete this note/.test(t)), 'deleting a note asks first'); p.asked = [];
  await p.open('/exercise/push-2', 'Your numbers'); await p.tap('Your record', 'radio'); ok(await p.see('Elbows closer'), 'and saying no keeps it');

  await p.tap(/^Practise/); await p.see(/^Exercise 1 of 1/); await p.tap(/^Save set 1/); await p.tap('Skip the rest'); await p.see('Remove last set');
  await p.tap('Remove last set'); await p.calm();
  ok(p.asked.some((t) => /Remove/.test(t)) && await p.see('Remove last set', 2000), 'removing a set asks first, and saying no keeps it');
  p.yes = true; await p.tap('Remove last set'); ok(await p.gone(/^Remove last set$/), 'saying yes removes it');
}

/** Nothing may look saved when it isn't. */
async function full(browser) {
  const p = await start(browser);
  const broken = (on) => p.page.evaluate((v) => { window.full = v; }, on);
  const told = async (text, work) => { p.asked = []; await broken(true); await work(); await p.calm(); ok(p.asked.some((t) => /wasn’t saved/.test(t)), text); await broken(false); };
  await p.tap('Log something'); await p.tap('Log water'); await told('water from the log button', () => p.tap(/^A glass/));
  await p.open('/', 'Start the Body Check'); await p.tap('Log something'); await p.tap('Log weight'); await told('a weight', () => p.tap('Save weight'));
  await p.tab('Food').catch(() => p.open('/food', 'Today’s meals')); await p.open('/food', 'Today’s meals');
  await told('a meal idea', () => p.page.getByRole('button', { name: /^I ate / }).filter({ visible: true }).first().click());
  await told('water on Food', () => p.tap('Add 250 ml'));
  await p.open('/sleep', 'Sleep each night'); await told('a sleep goal', () => p.tap('Sleep each night: 15 minutes earlier or less'));
  await p.open('/profile/location', 'Save the route when I record'); await told('a switch', () => p.tap('Save the route when I record', 'checkbox'));
  await p.open('/workout/morning', 'Start workout'); await told('starting a workout', () => p.tap('Start workout'));
  await p.tap('Start workout'); ok(await p.see(/^Exercise 1 of/), 'and once there is room, it works');
}

const PARTS = { forms, taps, deletes, full };
run(async (browser) => { for (const [name, part] of Object.entries(PARTS)) if (!process.env.PART || process.env.PART === name) await part(browser); });
