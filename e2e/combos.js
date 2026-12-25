/**
 * Combining things, the record book and the whole body in phone-sized browser windows.
 * After the first screen everything runs offline.
 * Start the app first (`npm run web`), then: node e2e/combos.js [folder for screenshots]
 * PART=combos, PART=records, PART=coach or PART=looks runs only one.
 */
const { URL, ok, run, phone, onboard } = require('./phone');

const visible = (locator) => locator.filter({ visible: true }).last();
const button = (p, name) => visible(p.page.getByRole('button', { name }));
const count = (p, name) => p.page.getByRole('button', { name }).filter({ visible: true }).count();
/** The list is read again after a change, so an entry may take a moment to leave. */
const gone = async (p, name) => { for (const end = Date.now() + Number(process.env.WAIT ?? 8000); Date.now() < end;) { if (!await count(p, name)) return true; await p.page.waitForTimeout(150); } return false; };
const value = (p, label) => visible(p.page.getByLabel(label, { exact: true })).inputValue();

async function offlinePhone(browser, options) {
  const p = await phone(browser, options);
  p.asked = []; p.answer = true;
  p.page.on('dialog', (d) => { p.asked.push(d.message()); return p.answer ? d.accept() : d.dismiss(); });
  await p.page.goto(URL, { timeout: 180000 });
  await p.see('Hi, I’m Mo. Let’s move.', 120000);
  await onboard(p);
  await p.see('I don’t know your level yet');
  await p.context.setOffline(true);
  return p;
}
/** Types in a past workout with one exercise, some days ago. */
async function log(p, exercise, days, fields) {
  await p.workouts(); await p.tap('Log a past workout');
  for (let i = 1; i < days; i++) await p.tap('A day earlier');
  await p.tap('Add an exercise'); await p.fill('Search', exercise); await p.tap(new RegExp(`^${exercise}`));
  for (const [label, n] of Object.entries(fields)) await p.fill(`${exercise} set 1, ${label}`, n);
  await p.tap('Save workout'); await p.see(/record here|Session saved|Done/); await p.tap('Done');
}

/** From an idea to a combo of your own, with practice and a record. */
async function combos(browser) {
  const p = await offlinePhone(browser);
  ok(await count(p, /^Combine something new/) === 1, 'Today has an idea for the day'); await button(p, /^Combine something new/).scrollIntoViewIfNeeded(); await p.shot('200-today-idea');
  await p.tab('Train'); ok(await p.see('Your idea for today'), 'Train opens on combos'); await p.shot('201-combos'); await p.shot('201-combos-full', true);
  const seen = new Set();
  for (let i = 0; i < 4; i++) { seen.add(await p.page.locator('body').innerText().then((t) => t.match(/(?:Your idea for today|Another idea for you)\n(.+)/)?.[1])); await p.tap('Another idea'); await p.page.waitForTimeout(250); }
  ok(seen.size === 4 && !seen.has(undefined), `“Another idea” brings new ones (${[...seen].join('; ')})`);

  await p.tap(/^Skate and juggle|^Rolling juggle|^Juggle on a (moving )?(skate)?board/); ok(await p.see('How to get there'), 'a ready combo shows the way to it'); ok(await count(p, /Step 1, not done yet$/), 'a screen reader hears which steps are done'); await p.shot('202-ready-combo', true);
  ok(await p.see(/helmet/i), 'with its safety note'); await p.tap('Go back');

  await p.tap('Make your own combo'); ok(await button(p, 'Save combo').isDisabled(), 'an empty combo can’t be saved');
  await p.tap('Add the first exercise'); await p.fill('Search', 'jugg'); await p.shot('203-picker'); await p.tap(/juggl/i);
  await p.tap('Add another'); await p.fill('Search', 'shadow'); await p.tap(/^Shadow box/i);
  ok(await p.see(/Both need your hands at the same time\./), 'two things for the hands are pointed out'); await p.shot('204-clash');
  await p.tap(/^Take out Shadow box/i); await p.tap('Add another'); await p.fill('Search', 'wall sit'); await p.tap(/^Wall sit/i);
  ok(!await p.see(/Both need your/, 500), 'and gone when they fit'); ok((await value(p, 'Name')).length > 5, `it gets a name by itself (${await value(p, 'Name')})`);
  await p.fill('Name', 'Chairless juggler'); await p.shot('205-editor', true); await p.tap('Save combo');
  ok(await p.see('How to get there') && await p.see('Chairless juggler'), 'the new combo opens with its steps'); await p.shot('206-own-combo', true);

  await p.tap(/^Practise Chairless juggler/); ok(await p.see(/^Exercise 1 of 1|Chairless juggler/), 'it can be practised'); await p.shot('207-practice');
  await p.tap('Type it in instead'); await p.fill('seconds', 21); await p.tap(/^Save set 1/); await p.tap('Finish session'); ok(await p.see('Your first record here'), 'and the first practice is a record'); await p.tap('Done');
  await p.tab('Train'); await p.tap('Combos', 'radio'); ok(/Learning|Practicing/.test(await button(p, /^Chairless juggler/).innerText()), 'it stands under your combos, with its stage'); await button(p, /^Chairless juggler/).scrollIntoViewIfNeeded(); await p.shot('208-your-combos');
  await p.tap(/^Chairless juggler/); ok(await p.see('21 seconds, today'), 'the combo keeps its own record');
  await p.tap('Edit this combo'); ok(await p.see(/The way and the parts can’t change any more/) && !await count(p, /^Take out/), 'with records its parts stay as they are');
  await p.fill('Name', 'Wall juggler'); await p.tap('Save changes'); ok(await p.see('Wall juggler'), 'it can be renamed');
  await p.tap('Go for an official record'); ok(await value(p, 'What is the record?') === 'Wall juggler' && await p.see('Which time wins?'), 'a record attempt can start from it'); await p.fill('Mark to beat', '60'); await p.tap('Save record');
  ok(await p.see(/Your best is 21 s\. You need 39 s more/), 'and knows its best'); await p.tap('Go back'); await p.tap('Open your record attempt'); ok(await p.see(/60 s|1:00/), 'and is found again from the combo'); await p.tap('Go back');

  await p.tap('Edit this combo'); await p.tap('Remove this combo'); ok(p.asked.at(-1).startsWith('Remove Wall juggler?') && await p.see(/^(Your idea for today|Another idea for you)$/) && await gone(p, /^Wall juggler/), 'it can be removed');
  await p.tap('Another idea');
  for (let i = 0; i < 12 && !await count(p, 'Make this combo'); i++) { await p.tap('Another idea'); await p.page.waitForTimeout(150); }
  await p.tap('Make this combo'); ok((await value(p, 'Name')).length > 5 && !await button(p, 'Save combo').isDisabled(), 'an idea opens filled in and can be saved at once'); await p.tap('Go back'); ok(!p.asked.at(-1).startsWith('Leave'), 'and leaving it untouched asks nothing');

  await p.tap('Make your own combo'); await p.tap('Add the first exercise'); await p.fill('Search', 'jugg'); await p.tap(/juggl/i); await p.tap('Add another'); await p.fill('Search', 'wall sit'); await p.tap(/^Wall sit/i); const before = await value(p, 'Name');
  await p.tap('Save combo'); await p.see('How to get there'); await p.tap('Edit this combo'); await p.tap(/^Take out Wall sit/i); await p.tap('Add another'); await p.fill('Search', 'calf'); await p.tap(/^Calf raise/i);
  const after = await value(p, 'Name'); ok(before !== after && /calf/i.test(after) && !/wall/i.test(await value(p, 'How do you do it?')), `new parts bring a new name and lesson (${before} → ${after})`);
}
/** Goals, the way to them, breaking them, and losing them again. */
async function records(browser) {
  const p = await offlinePhone(browser);
  await p.tab('Train'); await p.tap(/^Record book/); ok(await p.see(/Write down the national and world records/), 'an empty record book says what it is for'); await p.shot('210-empty');
  await p.tap('Add a record you hold');
  await p.tap('Save record'); ok(await p.see('Give the record a name.'), 'a record without a name isn’t saved');
  await p.fill('What is the record?', 'Most knee juggles in a minute'); await p.fill('Who keeps it?', 'Example Book of Records'); await p.fill('Mark', '1,204'); ok(await p.see('That’s 1,204.'), 'the mark is read back');
  await p.fill('The mark you beat, if you know it', '1300'); await p.fill('Day', '31'); await p.fill('Month', '2'); await p.fill('Year', '2024'); await p.tap('Save record');
  ok(await p.see(/That day doesn’t exist/), 'a day that doesn’t exist is refused'); await p.fill('Day', '29'); await p.tap('Save record');
  ok(await p.see(/The mark you beat is as good as yours or better/), 'and so is a mark that wasn’t beaten'); await p.fill('The mark you beat, if you know it', '1100'); await p.shot('211-form', true); await p.tap('Save record');
  ok(await p.see('Your record') && await p.see('Set 29 February 2024.'), 'a record you hold is saved'); await p.shot('212-held'); await p.tap('Go back');
  ok(await p.see('You hold 1 national record.'), 'the book counts it'); await p.tap('Go back');

  await log(p, 'Wall sit', 2, { seconds: 100 });
  await p.tab('Train'); await p.tap('Combos', 'radio'); await p.tap(/^Record book/);
  await p.tap('Add a record'); await p.tap('Choose an exercise or combo'); await p.fill('Search', 'wall sit'); await p.tap(/^Wall sit/);
  await p.tap('World', 'radio'); await p.fill('Mark to beat', '2:00'); ok(await p.see('That’s 2:00.'), 'a time can be typed with a colon');
  const day = new Date(Date.now() + 40 * 86_400_000); await p.fill('Day', day.getDate()); await p.fill('Month', day.getMonth() + 1); await p.fill('Year', day.getFullYear()); await p.tap('Save record');
  ok(await p.see(/Your best is 1:40\. You need 20 s more/), 'a goal is compared with your best in training'); ok(await p.see(/Build up now/), 'and says what the weeks before are for'); await p.shot('213-goal', true);
  await p.tap(/^I have the rules/, 'checkbox'); ok(await p.see('Ready for the attempt: 1 of 8'), 'the checklist can be ticked');
  await p.tap('I broke it'); await p.fill('Your official mark', '1:59'); await p.tap('Save my record'); ok(await p.see(/1:59 isn’t better than 2:00/), 'a result that isn’t better doesn’t count');
  await p.fill('Your official mark', '2:04.5'); await p.shot('214-broke'); await p.tap('Save my record'); ok(await p.see('Your record') && await p.see('2:04.5') && await p.see('You beat'), 'a better one becomes your record'); await p.shot('215-broken');
  await p.tap('Someone beat it'); ok(await p.see('Someone has beaten it since.'), 'a record can be lost'); await p.tap('Take it back');
  ok(await value(p, 'What is the record?') === 'Wall sit' && await value(p, 'Mark to beat') === '', 'going for it again keeps the name and asks for the new mark'); await p.fill('Mark to beat', '2:30'); await p.tap('Save record'); ok(await p.see(/You need 50 s more/), 'and is a new goal');
  await p.tap('Edit this record'); p.answer = false; await p.fill('Mark to beat', '2:31'); await p.tap('Go back'); ok(p.asked.at(-1)?.startsWith('Leave without saving?') && await p.see('Edit record'), 'a changed form asks before it is lost');
  p.answer = true; await p.tap('Delete this record'); ok(await p.see('Held before') && await gone(p, /Mark to beat: 2:30/), 'a record can be deleted'); await p.shot('216-book', true);
}
/** What Mo says, and the whole body. */
async function coach(browser) {
  const p = await offlinePhone(browser);
  await p.workouts(); await p.tap(/^Your whole body/); ok(await p.see('Growing for your goals') && await p.see('Not started'), 'without records nothing is claimed'); await p.shot('220-body-empty', true); await p.tap('Go back');
  await log(p, 'Push-up', 2, { reps: 15 }); await log(p, 'Wall sit', 20, { seconds: 60 });
  await p.workouts(); await p.tap(/^Your whole body/); await p.shot('221-body', true); ok(await p.see(/1 day in the last seven/), 'one push-up session counts for push'); ok(await count(p, /^Push, 1 day.*, Kept$/), 'a screen reader hears that it is kept');
  await p.tap(/^Train what’s missing/); ok(await p.see('What your body is missing') && !await count(p, /^Show Push-up\./), 'one tap makes a session for the rest'); await p.shot('222-missing', true); await p.tap('Start workout'); ok(await p.see(/^Exercise 1 of/), 'and starts it');
  await p.tap('Go back'); // The page behind it can take a moment. A second tap too early would leave the chat again.
  while (!await p.page.getByRole('tab', { name: 'Coach' }).filter({ visible: true }).first().waitFor({ timeout: 4000 }).then(() => true, () => false)) await p.tap('Go back');
  await p.tab('Coach');
  const ask = async (text, answer, what) => { await p.fill('Message', text); await p.tap('Send'); ok(await p.see(answer, 25000), what); };
  await ask('Can I juggle while skating?', /helmet|cruise|on its own|step off/i, 'Mo knows how to juggle on a board'); ok(await count(p, /^Skate and juggle/) === 1, 'and opens the lesson'); await p.shot('223-chat-combine');
  await ask('What is the world record for push-ups?', /can’t look up current records/, 'he doesn’t make up a record'); await ask('How do I stay in shape?', /one hard session a week/, 'he knows how to keep a body');
  await ask('How long should I rest between sets?', /Source: Singer/, 'a training answer names its source'); ok(await count(p, 'Read the study') === 1, 'and links to it'); await p.shot('224-chat-source');
  await ask('My chest hurts when I juggle', /Call 112/, 'a warning sign still comes first');
}
/** Narrow, dark and with large letters. */
async function looks(browser) {
  const p = await offlinePhone(browser, { viewport: { width: 320, height: 640 }, colorScheme: 'dark' });
  await p.tab('Train'); ok(await p.see('Your idea for today'), 'combos fit a narrow phone'); await p.shot('230-narrow'); ok(await p.dark(), 'in dark colours');
  const wide = () => p.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  ok(await wide(), 'nothing sticks out on Combos');
  const cut = await p.page.getByRole('radio').filter({ visible: true }).evaluateAll((all) => all.flatMap((r) => { const t = r.firstElementChild; return t.scrollWidth > t.clientWidth ? [r.textContent] : []; })); ok(!cut.length, `no word is cut off in the views (${cut.join(', ')})`); await p.tap(/^Record book/); await p.shot('231-narrow-book'); ok(await wide(), 'nor in the record book');
  await p.tap('Add a record'); await p.shot('232-narrow-form', true); ok(await wide(), 'nor in its form'); await p.tap('Go back'); await p.tap('Go back');
  await p.workouts(); await p.tap(/^Your whole body/); await p.shot('233-narrow-body', true); ok(await wide(), 'nor on the whole body'); await p.tap('Go back');

  await p.tab('Train'); await p.tap('Combos', 'radio'); await p.tap('Make your own combo'); await p.tap('Add the first exercise'); await p.fill('Search', 'free skate'); await p.tap(/^Free skate/); await p.tap('Add another'); await p.fill('Search', 'figure'); await p.tap(/^Figure eight/);
  ok(await p.see(/Swinging something long on the move.*I advise against it\./) && !await p.see(/If you know a way/, 300), 'a dangerous pair gets a clear warning'); await p.shot('234-danger', true);
  p.answer = false; await p.tap('Save combo'); ok(p.asked.at(-1)?.startsWith('Save ') && await p.see('Make a combo'), 'and is only saved after a second question'); p.answer = true;
  await p.tap('Do them one after another'); ok(!await p.see(/I advise against it/, 500), 'one after another it’s fine');
}

const parts = { combos, records, coach, looks };
void run(async (browser) => { for (const [name, part] of Object.entries(parts)) if (!process.env.PART || process.env.PART === name) await part(browser); });
