/**
 * Checks what happens without internet, and the "forgot my password" email.
 * Needs the app (`npm run web`) connected to a local Supabase (`npx supabase start`), whose mailbox it reads.
 * node e2e/account.js [folder for screenshots]
 */
const { URL, ok, run, phone, onboard } = require('./phone');

const MAIL = process.env.MAIL_URL ?? 'http://127.0.0.1:54324';
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function linkFor(address) {
  for (let i = 0; i < 20; i++) {
    const { messages } = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`)).json();
    if (messages.length) {
      const mail = await (await fetch(`${MAIL}/api/v1/message/${messages[0].ID}`)).json();
      return mail.HTML.match(/href="([^"]+verify[^"]+)"/)[1].replaceAll('&amp;', '&');
    }
    await wait(300);
  }
  throw new Error('The email never arrived');
}

const figure = (page) => page.evaluate(() => [...document.querySelectorAll('svg path')].map((el) => el.getAttribute('d')).filter((d) => d?.length > 300).join());

async function offlineAndReset(browser) {
  const p = await phone(browser);
  p.page.on('dialog', (d) => d.accept());
  const email = `reset-${Date.now()}@example.com`;
  await p.page.goto(URL); await p.see('Train your body. Master your skills.', 60000);
  await onboard(p);
  await p.see('Start the Body Check');
  await p.tap('Profile and settings'); await p.tap(/^Back up your training/); await p.tap('Create an account instead');
  await p.fill('Email', email); await p.fill('Password', 'correct-horse-battery'); await p.tap('Create account');
  ok(await p.see('Up to date'), 'a new account is ready');

  await p.context.setOffline(true);
  await p.tap('Go to Today');
  await p.tap(/250/);
  ok(await p.see('Water: 0.25 of 2.5 litres'), 'logging works without internet');
  await p.tap('Profile and settings'); await p.tap(/^Account/); await p.tap('Sync now');
  ok(await p.see('Not finished', 20000), 'the app says that sync did not finish');
  await p.shot('40-offline');
  await p.tap('Sign out and remove my data');
  ok(await p.see(/isn’t uploaded yet/, 20000), 'data that is not uploaded can’t be removed by signing out');
  await p.context.setOffline(false);
  await p.tap('Sync now');
  ok(await p.see('Up to date', 15000), 'sync finishes when the internet is back');

  await p.tap('Sign out and remove my data');
  await p.see('Your training syncs with your account.'); await p.tap('I forgot my password');
  await p.fill('Email', email); await p.tap('Send reset link');
  ok(await p.see('Check your email'), 'the app says where the reset link went'); await p.shot('41-reset-sent');
  const link = await linkFor(email);
  await p.page.goto(link);
  ok(await p.see('Choose a new password', 20000), 'the link in the email opens the app'); await p.shot('42-new-password');
  await p.fill('New password', 'a-brand-new-password'); await p.tap('Save password');
  ok(await p.see('Up to date', 15000), 'a new password signs you in');
  await p.tap('Go to Today');
  ok(await p.see('Water: 0.25 of 2.5 litres'), 'the training is back, with what was logged offline');
  await p.page.goto(link);
  ok(await p.see('This link didn’t work', 20000), 'a used link explains itself'); await p.shot('43-used-link');
}

async function motion(browser) {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const p = await phone(browser, { reducedMotion });
    await p.page.goto(URL); await p.see('Train your body. Master your skills.', 60000); await wait(600);
    const before = await figure(p.page); await wait(350);
    const moved = before !== await figure(p.page);
    ok(before && moved === (reducedMotion === 'no-preference'), reducedMotion === 'reduce' ? 'the figure stands still when motion is reduced' : 'the figure moves');
    await p.context.close();
  }
}

async function runLog(browser) {
  const p = await phone(browser);
  await p.page.goto(URL); await p.see('Train your body. Master your skills.', 60000);
  await onboard(p);
  await p.see('Start the Body Check');
  await p.page.goto(`${URL}/progress`); ok(await p.see('Your history starts with one entry'), 'an empty history says what to do'); await p.shot('50-progress-empty');
  await p.page.goto(`${URL}/nowhere`); ok(await p.see('This page doesn’t exist'), 'an unknown link explains itself'); await p.shot('51-unknown');
  await p.tap('Go to Today'); await p.tab('Train'); await p.tap(/^Running/); await p.tap(/^Easy run/); await p.tap(/^Practise/);
  await p.fill('minutes', 22); await p.fill('distance', 2.9); await p.shot('52-run');
  await p.tap('Save this run');
  ok(await p.see(/2\.9 km/), 'a run is saved with its time and distance'); await p.shot('53-run-saved');
  await p.tap('Finish session');
  ok(await p.see('Running, today, 22 minutes') || await p.see(/today, 22 minutes/), 'the run counts with its own time'); await p.shot('54-run-review');
}

run((browser) => Promise.all([offlineAndReset(browser), motion(browser), runLog(browser)]));
