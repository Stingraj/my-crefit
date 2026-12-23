/**
 * Walks through the app in a phone-sized browser window, the way a new user would.
 * Start the app first (`npm run web`), then: node e2e/phase1.js [folder for screenshots]
 * With accounts connected to a local Supabase it also checks sign-up and a second phone.
 */
const { URL, ok, run, phone, onboard } = require('./phone');

async function bodyCheck(p) {
  await p.tap('Start the Body Check');
  await p.shot('08-check-intro');
  await p.tap('Start the first test');
  const next = () => p.tap('Save and continue');
  await p.tap('I go deep, but something gives', 'radio');
  await p.shot('09-check-choice');
  await next();
  await p.tap('They reach, but my back arches', 'radio'); await next();
  await p.tap('To my toes', 'radio'); await next();
  await p.shot('10-check-timer');
  await p.fill('seconds', 22); await next();
  await p.fill('seconds', 48); await next();
  await p.fill('seconds', 70); await next();
  await p.fill('Push-ups', 22); await next();
  await p.tap('Start timer');
  ok(await p.see('Get into position'), 'the timer counts you in');
  await p.page.waitForTimeout(5300);
  await p.shot('11-check-running');
  await p.tap('Stop');
  const timed = Number(await p.page.getByLabel('seconds', { exact: true }).filter({ visible: true }).last().inputValue());
  ok(timed >= 1 && timed <= 4, `the timer measured about two seconds (${timed})`);
  await p.fill('seconds', 25); await next();
  await p.fill('Pull-ups', 0); await next();
  await p.tap('Not today');
  await p.tap('Save and see my levels');
}

run(async (browser) => {
  const p = await phone(browser);
  await p.page.goto(URL, { timeout: 180000 });
  ok(await p.see('Train your body. Master your skills.', 120000), 'the welcome screen opens');
  await p.shot('01-welcome');

  await onboard(p);
  ok(await p.see('I don’t know your level yet'), 'Today asks for a Body Check first');
  await p.shot('07-today-new');

  await bodyCheck(p);
  ok(await p.see('Your two weak links'), 'the Body Check ends with two weak links');
  await p.shot('12-levels');
  ok(await p.see('You held 22 seconds on the left and 48 on the right'), 'the left and right difference is reported');
  await p.tap('See today’s plan');
  ok(await p.see(/Start session, about/), 'Today has a plan');
  await p.shot('13-today');

  await p.tap('Ask the coach why');
  ok(await p.see('What I looked at'), 'the coach shows its sources');
  await p.shot('14-coach');
  await p.tap('Go back');

  await p.tap(/Start session, about/);
  await p.shot('15-session');
  let sets = 0;
  for (let guard = 0; guard < 60; guard++) {
    if (await p.page.getByRole('button', { name: 'Skip the rest' }).filter({ visible: true }).count()) {
      if (sets === 1) await p.shot('16-rest');
      await p.tap('Skip the rest');
    }
    const finish = p.page.getByRole('button', { name: 'Finish session', exact: true }).filter({ visible: true });
    const extra = p.page.getByRole('button', { name: 'Save an extra set' }).filter({ visible: true });
    if (await extra.count()) { if (await finish.count()) break; await p.tap('Next exercise'); await p.page.waitForTimeout(400); continue; }
    if (sets === 2) {
      await p.page.reload();
      ok(await p.see('Saved'), 'a reload in the middle of a session keeps the saved sets');
    }
    const seconds = p.page.getByLabel('seconds', { exact: true }).filter({ visible: true });
    if (await seconds.count()) await seconds.last().fill('31');
    else if (await p.page.getByRole('button', { name: 'Clean', exact: true }).filter({ visible: true }).count()) { for (let i = 0; i < 7; i++) await p.tap('Clean'); for (let i = 0; i < 3; i++) await p.tap('Missed'); await p.shot('16-tries'); }
    await p.tap(/^Save (set|these tries)/);
    sets++;
    await p.page.waitForTimeout(250);
  }
  ok(sets >= 3, `a full session can be logged (${sets} sets)`);
  await p.tap('Finish session');
  ok(await p.see('How did it feel?'), 'the review opens');
  await p.tap('Just right', 'radio');
  await p.shot('17-review');
  await p.tap('Done');
  ok(await p.see('You trained today.'), 'Today knows the session is done');
  await p.tap('Add 250 millilitres of water');
  ok(await p.see('Water: 0.25 of 2.5 litres'), 'water is counted');
  await p.shot('18-today-done');

  await p.page.reload();
  ok(await p.see('You trained today.', 60000) && await p.see('Water: 0.25 of 2.5 litres'), 'everything is still there after a reload');

  await p.tab('Train'); ok(await p.see('Your workouts'), 'Train opens'); await p.shot('19-train'); await p.tap(/^Calisthenics/);
  await p.tap(/^Push, /); ok(await p.see('Below your Body Check level'), 'a ladder shows placed steps honestly'); await p.shot('20-ladder');
  await p.tap(/Your current step/); ok(await p.see('How you move up') || await p.see('Think about'), 'an exercise opens'); await p.shot('21-lesson');
  await p.tap('Go back'); await p.tap('Go back'); await p.tap('Go back');

  await p.tab('Skills'); ok(await p.see('Katana spin'), 'Skills opens'); await p.shot('22-skills');
  await p.tap(/^Katana spin/); await p.tap('Rename this skill'); await p.fill('Name of this skill', 'Moon spin'); await p.tap('Save name');
  ok(await p.see('Moon spin'), 'the Katana spin can be renamed'); await p.shot('23-skill');
  await p.tap('Go back');

  await p.tab('Food'); await p.tap('Add 500 ml'); ok(await p.see('750 ml'), 'Food adds water'); await p.shot('24-food');
  await p.tap('Undo the last drink'); ok(await p.see('2,250 ml to go until today’s target'), 'the last drink can be undone');
  await p.tab('Progress'); ok(await p.see('Your bests'), 'Progress shows records'); await p.shot('25-progress');

  await p.tab('Today'); await p.tap('Profile and settings'); await p.shot('26-profile');
  await p.tap(/^Training time/); await p.fill('days a week', 5); await p.tap('Save');
  ok(await p.see('35 minutes, 5 days a week'), 'a profile answer can be changed');
  await p.tap('Dark', 'radio');
  await p.dark();
  await p.page.reload(); await p.see('About you');
  ok(await p.dark(), 'the dark look is still there after a reload'); await p.shot('27-profile-dark');
  const [file] = await Promise.all([p.page.waitForEvent('download'), p.tap('Export my data')]);
  const data = JSON.parse(require('node:fs').readFileSync(await file.path(), 'utf8'));
  ok(data.training_sets.length === sets && data.profiles[0].name === 'Asha', 'the export holds the real records');
  await p.tap('Go back'); await p.shot('28-today-dark');

  await p.tap('Profile and settings');
  if (await p.see('Accounts aren’t connected in this build', 1500)) console.log('skipped  accounts: this build has no backend');
  else {
    const email = `e2e-${Date.now()}@example.com`;
    await p.tap(/^Back up your training/); await p.tap('Create an account instead');
    await p.fill('Email', email); await p.fill('Password', 'correct-horse-battery'); await p.shot('29-account-new');
    await p.tap('Create account');
    ok(await p.see('Up to date'), 'a guest’s training is uploaded to a new account'); await p.shot('30-account');

    const second = await phone(browser, { colorScheme: 'dark' });
    await second.page.goto(URL); await second.see('Train your body. Master your skills.', 60000);
    await second.tap('I already have an account'); await second.fill('Email', email); await second.fill('Password', 'wrong-password'); await second.tap('Sign in');
    ok(await second.see('That email and password don’t match'), 'a wrong password is explained');
    await second.fill('Password', 'correct-horse-battery'); await second.tap('Sign in');
    ok(await second.see('Up to date'), 'the second phone signs in');
    await second.tap('Go to Today');
    ok(await second.see('You trained today.') && await second.see('Water: 0.25 of 2.5 litres'), 'the second phone has the same training');
    await second.shot('31-second-phone');

    // A different person signs in on a phone that still holds the first person's training.
    await p.tap('Sign out and keep my data here');
    await p.see('Sign in'); await p.tap('Create an account instead');
    await p.fill('Email', `other-${email}`); await p.fill('Password', 'correct-horse-battery'); await p.tap('Create account');
    ok(await p.see('This phone has someone else’s training'), 'one person’s training is never uploaded to another account'); await p.shot('32-conflict');
    p.page.on('dialog', (d) => d.accept());
    await p.tap('Use my account on this phone');
    ok(await p.see('Set up my training'), 'the other account starts empty');

    second.page.on('dialog', (d) => d.accept());
    await second.tap('Profile and settings'); await second.tap(/^Account/); await second.tap('Delete my account');
    ok(await second.see('Train your body. Master your skills.') || await second.see('Sign in'), 'an account can be deleted');
  }
});
