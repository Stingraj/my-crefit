/** Food: logging, correcting, own recipes, ideas, a plan and its shopping list, the way a person uses them. */
const { URL, ok, onboard, phone, run } = require('./phone');

const number = (text) => Number((text.match(/[\d,]+/) ?? ['NaN'])[0].replace(/,/g, ''));

async function start(browser) {
  const p = await phone(browser, { permissions: ['clipboard-read', 'clipboard-write'] });
  const { page } = p;
  p.shown = (locator) => locator.filter({ visible: true }).last();
  p.read = async (text) => (await p.shown(page.getByText(text)).innerText());
  p.labels = (name) => page.getByRole('button', { name }).filter({ visible: true }).evaluateAll((all) => all.map((x) => x.getAttribute('aria-label')));
  await page.goto(URL);
  await onboard(p);
  if (await p.see('Look around first', 3000)) await p.tap('Look around first');
  await p.tab('Food');
  return p;
}

async function logging(browser) {
  const p = await start(browser);
  const { page, read, labels } = p;

  // Logging, with one tap and undo
  ok(await p.see(/You have .* kcal, .* g protein and ₹200 left/), 'it says what is left: energy, protein and money');
  await p.shot('01-food', true);
  await p.tap('Add to lunch'); await p.fill('Search food', 'anda');
  ok(await p.see('Boiled eggs'), 'food is found by its Hindi name'); await p.shot('02-search');
  await p.tap('Log Boiled eggs now'); ok(await p.see(/Boiled eggs is logged/), 'one tap logs a food');
  await p.tap('Undo'); ok(await p.gone(/Boiled eggs is logged/), 'one tap takes it back');
  await p.fill('Search food', 'boiled eggs'); await p.tap('Log Boiled eggs now'); await p.tap('Done');
  ok(await p.see('143 kcal, 13 g protein'), 'the lunch total is right');
  await p.tap(/^Boiled eggs, 143 kcal/); await p.tap('More servings'); await p.shot('03-edit'); await p.tap('Save');
  ok(await p.see('215 kcal, 19 g protein'), 'a corrected amount corrects the total');
  ok(await p.see(/^215 eaten/), 'and the day');

  // The same as yesterday
  await p.tap('Yesterday', 'radio'); await p.tap('Add to breakfast'); await p.fill('Search food', 'poha'); await p.tap('Log Poha with peanuts now'); await p.tap('Done');
  await p.tap('Today', 'radio');
  await p.tap(/^Same breakfast as yesterday: Poha/); ok(await p.see(/^531 eaten/), 'yesterday’s breakfast is repeated with one tap');

  // An own recipe
  await p.tap('Add to dinner'); await p.tap('Add your own food or recipe');
  await p.fill('What is it?', 'Family dal'); await p.fill('Search ingredients', 'arhar'); await p.tap('Toor dal'); await p.fill('Toor dal, g', 200);
  await p.tap('Cooking oil'); await p.fill('Cooking oil, ml', 20); await p.fill('portions', 4);
  ok(await p.see('212 kcal'), 'a recipe is worked out from its ingredients, for one portion'); await p.shot('04-recipe', true);
  await p.tap('Save and add to dinner');
  ok(await p.see(/^743 eaten/), 'the own recipe is on the day');
  await p.tap('Add to snack'); ok(await p.see('You often eat') && await p.see('Family dal'), 'the recipe is there for next time'); await p.tap('Go back');
  await p.tap(/^Family dal, 212 kcal/); await p.tap('Remove this meal'); ok(await p.see(/^531 eaten/), 'removing a meal corrects the day');

  // Ideas and swapping one
  const first = (await labels(/^Another idea instead of/)).map((x) => x.replace('Another idea instead of ', ''));
  ok(first.length > 0, 'there are ideas for the meals that are left'); await p.shot('05-ideas', true);
  await p.tap(`Another idea instead of ${first[0]}`); await page.waitForTimeout(400);
  const second = (await labels(/^Another idea instead of/)).map((x) => x.replace('Another idea instead of ', ''));
  ok(second[0] !== first[0] && second.slice(1).join() === first.slice(1).join(), 'a swap changes one idea and leaves the others');

  // Training raises the target of the day
  const target = async () => number((await read(/eaten, target about/)).split('about')[1]);
  const before = await target();
  await p.tab('Today'); await p.tap('Log something'); await p.tap('Log workout'); await p.tap('A day later');
  await p.tap('Add an exercise'); await p.fill('Search', 'easy run'); await p.tap(/^Easy run/);
  await p.fill('Easy run set 1, kilometres', 5); await p.fill('Easy run set 1, minutes', 32); await p.tap('Save workout'); await p.see(/5\.00/); await p.tap('Done');
  await p.tab('Food'); ok(await p.see(/training/i), 'the training of today is on the food page'); await p.shot('06-trained');
  const after = await target(); console.log('target', before, '->', after); ok(after > before + 100 && after < before + 700, 'a 5 km run raises the target of the day');

}

async function shopping(browser) {
  const p = await start(browser);
  const { page, read, labels, shown } = p;

  // A plan
  await p.tap(/^Plan my meals|^Plan meals/);
  await p.tap('3 days', 'radio'); await p.tap('Tomorrow', 'radio'); await p.shot('07-plan-new'); await p.tap('Make my plan');
  ok(await p.see('Tap a meal to change it. The shopping list follows.'), 'a plan is made'); await p.shot('08-plan', true);
  const meal = shown(page.getByRole('button', { name: /, Dinner, / }));
  await meal.click(); await p.shot('09-change'); await p.tap('More servings'); await p.tap('Save'); await page.waitForTimeout(500);
  await meal.click(); await p.tap('Choose it myself'); await p.fill('Search meals', 'rajma'); await p.tap(/^Rajma and rice/); ok(await p.see('Rajma and rice'), 'you can choose a meal yourself');
  await p.tap('Close'); await page.waitForTimeout(400);

  // The shopping list
  await p.tap(/^Shopping list, ₹/); await p.shot('10-list', true);
  const sum = async () => (await labels(/Change the price, or say you have it$/)).reduce((n, x) => n + number(x.match(/₹([\d,]+)\./)[1]), 0);
  const total = async () => number((await read(/^about ₹/)).slice(6));
  ok(await sum() === await total(), 'the total is the sum of the list');
  const all = await total();
  ok(all <= 600 || await p.see(`That’s ₹${all - 600} over your ₹600 for 3 days`.replace(/(\d)(\d{3})\b/, '$1,$2'), 1000) || await p.see(/over your ₹600 for 3 days/), 'going over the budget is said');
  const price = async (name) => number((await labels(new RegExp(`^${name}, .*Change the price`)))[0].match(/₹([\d,]+)\./)[1]);
  const home = await price('Cooking oil') + await price('Onions');
  const until = async (test) => { for (let i = 0; i < 40; i++) { if (await test()) return true; await page.waitForTimeout(100); } return false; };
  await p.tap('Cooking oil'); await p.tap('Onions'); ok(await p.see('At home'), 'what is at home leaves the list');
  ok(await until(async () => await total() === all - home && await sum() === all - home), 'and the total follows');
  await p.tap(/^Buy it/); ok(await until(async () => await total() > all - home && await sum() === await total()), 'and comes back when it isn’t there after all');
  const paid = await price('Tomatoes'); await p.tap(/^Tomatoes, .*Change the price/); await p.fill('Rupees for one pack', 31); await p.shot('11-price'); await p.tap('Save my price'); 
  ok(await until(async () => (await price('Tomatoes')) % 31 === 0 && (await price('Tomatoes')) !== paid), 'your own price is used'); ok(await sum() === await total(), 'and the total is still the sum');
  await p.tap(/^Tomatoes, .* in the basket$/, 'checkbox'); ok(await page.getByRole('checkbox', { name: /^Tomatoes/, checked: true }).filter({ visible: true }).count().then(async (n) => n || (await page.waitForTimeout(400), page.getByRole('checkbox', { name: /^Tomatoes/, checked: true }).count())), 'what is in the basket is ticked');
  await p.tap('Send list'); ok(await p.see(/The list is copied/), 'the list can be sent');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const open = await page.getByRole('checkbox', { name: /in the basket$/, checked: false }).filter({ visible: true }).count();
  ok(open > 5 && text.match(/^- /gm).length === open && !text.includes('Tomatoes') && /About ₹/.test(text), 'the message holds only what is still to buy');
  await p.shot('12-list', true);

  // Everything is still there after closing the app
  await page.reload(); ok(await p.see('Shopping list') && await sum() === await total(), 'the list is still there after closing the app');
  page.on('dialog', (d) => d.accept());
  await page.goto(`${URL}/food/plan`); await p.see('My meal plan');
  const plates = () => labels(/, (Breakfast|Lunch|Snack|Dinner), /).then((x) => x.join());
  const old = await plates(); await p.tap('Make a new plan'); await p.tap('Tomorrow', 'radio'); await p.tap('Make my plan'); await p.see('My meal plan');
  ok(await until(async () => { const x = await plates(); return !!x && x !== old; }), 'a new plan is another plan');
  await p.tap('Delete this plan'); ok(await p.see('How many days?'), 'the plan can be deleted');
  await page.goto(`${URL}/food/list`); ok(await p.see(/Your list comes from your meal plan/), 'and its list goes with it');
}

run((browser) => Promise.all([logging(browser), shopping(browser)]));
