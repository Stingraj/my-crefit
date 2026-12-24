/**
 * Four people use Friends at the same time: following, sharing, kudos, comments, the week, reports and blocking.
 * Needs the app (`npm run web`) connected to a local Supabase (`npx supabase start`).
 * node e2e/friends.js [folder for screenshots]
 */
const { URL, ok, run, phone, onboard, fakeGps } = require('./phone');

const stamp = Date.now().toString(36);

/** A new phone with training set up, an account and a username. */
async function join(browser, name, options) {
  const p = await phone(browser, options);
  p.asked = [];
  p.page.on('dialog', (d) => { p.asked.push(d.message()); void d.accept(); });
  p.sent = [];
  p.page.on('request', (r) => { if (r.method() !== 'GET' && r.url().includes('/rest/')) p.sent.push(`${r.url()} ${r.postData() ?? ''}`); });
  if (name === 'Asha') { await p.page.clock.install(); await p.page.addInitScript(fakeGps); } // Asha goes for a run.
  p.username = `${name.toLowerCase()}_${stamp}`;
  p.friends = async (view) => { await p.page.goto(`${URL}/friends${view ? `?view=${view}` : ''}`); await p.see('This week'); };
  await p.page.goto(URL); await p.see('Hi, I’m Mo. Let’s move.', 60000);
  await onboard(p);
  await p.see('Start the Body Check');
  await p.tap('Friends');
  ok(await p.see(/You need an account for this/), `${name} is told that Friends needs an account`);
  if (name === 'Asha') await p.shot('60-needs-account');
  await p.tap('Create an account or sign in'); await p.tap('Create an account instead');
  await p.fill('Email', `${p.username}@example.com`); await p.fill('Password', 'correct-horse-battery'); await p.tap('Create account');
  await p.see('Up to date');
  await p.tap('Go to Today'); await p.tap('Friends');
  await p.see('Choose a username');
  if (name === 'Asha') { await p.fill('Username', 'no spaces'); await p.tap('Save and continue'); ok(await p.see('Use 3 to 20 letters, numbers or underscores.'), 'a wrong username explains itself'); await p.shot('61-username'); }
  await p.fill('Username', p.username); await p.fill('Name', name); await p.tap('Save and continue');
  ok(await p.see('Nothing shared yet'), `${name} has a username and an empty feed`);
  return p;
}

async function ask(p, other) {
  await p.friends('people'); await p.tap('Find a friend');
  await p.fill('Username', other.username); await p.tap('Find');
  await p.see(`@${other.username}`);
}

run(async (browser) => {
  const [asha, ravi, meera, stranger] = await Promise.all([join(browser, 'Asha'), join(browser, 'Ravi'), join(browser, 'Meera'), join(browser, 'Zoya', { colorScheme: 'dark' })]);
  await asha.shot('62-feed-empty');

  // Following
  await ravi.tap('Find a friend'); await ravi.fill('Username', 'nobody_at_all'); await ravi.tap('Find');
  ok(await ravi.see('Nobody has this username. Check the spelling.'), 'an unknown username explains itself');
  for (const p of [ravi, meera]) { await ask(p, asha); if (p === ravi) await p.shot('63-stranger'); await p.tap('Ask to follow'); ok(await p.see('Waiting for Asha to approve you.'), 'a request waits for an answer'); }
  await asha.page.goto(URL);
  ok(await asha.see('Start the Body Check') && await asha.page.getByRole('button', { name: 'Friends, 2 waiting for your answer' }).waitFor().then(() => true, () => false), 'Today shows that two people wait'); await asha.shot('64-today-badge');
  await asha.tap(/^Friends, 2/); await asha.see('Wants to follow you'); await asha.shot('65-requests');
  await asha.tap('Approve'); await asha.page.waitForTimeout(800); await asha.tap('Approve');
  ok(await asha.see('Your followers'), 'both requests are approved'); await asha.shot('66-people');

  // Private until shared
  await asha.page.goto(URL); await asha.tap('Start a run'); await asha.tap('Allow location'); await asha.see(/GPS is ready/); await asha.tap('Easy run', 'radio');
  await asha.tap('Start run'); await asha.page.getByRole('button', { name: 'Pause', exact: true }).filter({ visible: true }).waitFor();
  await asha.page.evaluate(() => { window.gps.speed = 2.9; });
  await asha.page.clock.fastForward(600_000); await asha.page.waitForTimeout(2500);
  await asha.tap('Pause'); await asha.tap('Finish run'); await asha.see('Run saved');
  ok(await asha.see('Only you can see this session.'), 'a new session is private'); await asha.shot('67-private', true);
  const session = asha.page.url().split('/').pop();
  await asha.page.waitForTimeout(4500); // Long enough for the session itself to sync.
  await ravi.friends(); ok(await ravi.see('Nothing shared yet'), 'a follower sees nothing before it is shared');
  await asha.tap('Share with followers');
  ok(await asha.see('You have 2 followers.') && await asha.see('They see this'), 'sharing shows who sees what first'); await asha.shot('68-preview');
  await asha.tap('Share with followers');
  ok(await asha.see('Your followers can see the title, day, minutes and results of this session.', 15000), 'the session is shared'); await asha.shot('69-shared', true);
  ok(await asha.page.getByLabel(/^Map of your run/).count() > 0, 'the phone itself does have the route');
  ok(!asha.sent.some((r) => /latitude|longitude|17\.4[12]|78\.4[12]/.test(r)), 'no position left the phone, so no start or end point');
  await asha.tap('Rename'); await asha.fill('Name', 'Lake loop'); await asha.tap('Save');
  await ravi.page.waitForTimeout(4000); await ravi.friends(); ok(await ravi.see(/Lake loop/, 15000), 'followers see a new name of a shared session');
  const shares = asha.sent.filter((r) => r.includes('activity_shares'));
  ok(shares.length > 0 && shares.every((r) => !/started_at|finished_at|feeling/.test(r)), 'the shared copy has no clock time or feeling');

  // The feed, kudos and comments
  await ravi.friends(); ok(await ravi.see(/Today, 1\d minutes/), 'a follower sees the session'); await ravi.shot('70-feed');
  await ravi.tap('Give kudos, 0 so far'); ok(await ravi.see('1 kudos'), 'kudos count');
  await ravi.page.reload(); await ravi.see(/Today, 1\d minutes/); ok(await ravi.see('1 kudos'), 'kudos are saved');
  await ravi.tap(/^0 comments/); await ravi.see('Comments'); await ravi.fill('Write a comment', 'Strong run!'); await ravi.tap('Send comment');
  ok(await ravi.see('Strong run!'), 'a comment appears'); await ravi.shot('71-activity', true);
  await meera.page.goto(`${URL}/friends/activity/${session}`); await meera.see('Strong run!'); await meera.fill('Write a comment', 'Well done'); await meera.tap('Send comment');
  ok(await meera.see('Well done'), 'a second person comments');
  await stranger.page.goto(`${URL}/friends/activity/${session}`);
  ok(await stranger.see('This session isn’t shared with you.'), 'a stranger with the link sees nothing'); await stranger.shot('72-stranger-dark');

  // The week
  await ravi.friends('week'); ok(await ravi.see(/^1 day, 1\d minutes/) && await ravi.see('0 days, 0 minutes'), 'the week ranks shared training'); await ravi.shot('73-week');

  // Report, delete a comment
  await asha.page.goto(`${URL}/friends/activity/${session}`); await asha.see('Well done'); await asha.shot('74-own-activity', true);
  await asha.page.getByRole('button', { name: 'Report', exact: true }).first().click(); await asha.see('Report Ravi’s comment'); await asha.tap('Spam', 'radio'); await asha.shot('75-report'); await asha.tap('Send report');
  ok(await asha.see('Report saved'), 'a report is saved'); await asha.shot('76-reported'); await asha.tap('Done');
  await asha.see('Strong run!'); await asha.page.getByRole('button', { name: 'Delete', exact: true }).last().click();
  await asha.page.getByText('Well done').waitFor({ state: 'detached' }); ok(true, 'you can delete a comment on your session');

  // Without internet
  await meera.friends(); await meera.context.setOffline(true); await meera.tap('This week', 'radio');
  ok(await meera.see(/Friends need the internet/, 15000), 'Friends says when there is no internet'); await meera.shot('77-offline');
  await meera.context.setOffline(false); await meera.tap('Try again'); ok(await meera.see(/^1 day, 1\d minutes/), 'it works again with internet');

  // Blocking
  await asha.page.goto(`${URL}/friends/person/${ravi.username}`); await asha.see(/follows you/); await asha.shot('78-person');
  await asha.tap('Block Ravi'); ok(await asha.see('Blocked') && asha.asked.some((m) => m.startsWith('Block Ravi?')), 'blocking asks first'); await asha.shot('79-blocked', true);
  await asha.page.getByRole('button', { name: 'Report', exact: true }).last().click(); await asha.see('Report Ravi'); await asha.tap('Harassment or bullying', 'radio'); await asha.tap('Send report');
  ok(await asha.see('Report saved'), 'you can still report someone you blocked'); await asha.tap('Done');
  await ravi.friends(); ok(await ravi.see('Nothing shared yet'), 'the blocked person sees nothing in the feed');
  await ravi.page.goto(`${URL}/friends/activity/${session}`); ok(await ravi.see('This session isn’t shared with you.'), 'nor with the link');
  await ravi.page.goto(`${URL}/friends/person/${asha.username}`); ok(await ravi.see('Nobody has this username.'), 'nor by username');
  await ravi.friends('week'); await ravi.see('0 days, 0 minutes'); ok(!await ravi.see(/^1 day, 1\d minutes/, 1500), 'nor in the week');
  await meera.friends(); ok(await meera.see(/Today, 1\d minutes/), 'the other follower still sees it');

  // A new username
  const renamed = `a_${stamp}`;
  await asha.page.goto(`${URL}/friends/person/${asha.username}`); await asha.tap('Change name or username'); await asha.fill('Username', ravi.username); await asha.tap('Save');
  ok(await asha.see('This username is taken. Try another one.'), 'a taken username explains itself');
  await asha.fill('Username', renamed); await asha.tap('Save');
  ok(await asha.see(`@${renamed}`) && await asha.see('How friends see you'), 'a new username is saved');

  // Stop sharing
  await asha.page.goto(`${URL}/session/${session}`); await asha.see('Your followers can see the title'); await asha.tap('Stop sharing');
  ok(await asha.see('Only you can see this session.', 15000), 'sharing stops');
  await meera.friends(); ok(await meera.see('Nothing shared yet'), 'and it is gone for followers');

  // A no counts for a while
  await ask(stranger, meera); await stranger.tap('Ask to follow'); await stranger.see('Waiting for Meera to approve you.');
  await meera.page.goto(`${URL}/friends/person/${stranger.username}`); await meera.tap('Decline'); await meera.see('Ask to follow');
  await ask(stranger, meera); await stranger.tap('Ask to follow');
  ok(await stranger.see(/said no to your last request/), 'after a no you can’t ask again right away'); await stranger.shot('82-said-no');

  // Dark
  await ask(stranger, meera); ok(await stranger.dark(), 'Friends follows the dark look'); await stranger.shot('80-person-dark');
  await stranger.friends('people'); await stranger.shot('81-people-dark');

  // Leaving
  await meera.page.goto(`${URL}/friends/me`); await meera.see('Leave Friends'); await meera.shot('83-leave'); await meera.tap('Leave Friends');
  ok(await meera.see(/^(Good|Still)/) && meera.asked.some((m) => m.startsWith('Leave Friends?')), 'leaving Friends asks first and goes back to Today');
  await meera.page.goto(`${URL}/friends`); ok(await meera.see('Choose a username'), 'and the username is gone');
});
