/**
 * Counting with the camera, with joints that were found in real exercise videos (tests/support/poses.json says where they come from).
 * A browser has no body model, so this tests everything around it: the guide, the live count, the voice, saving and correcting.
 * It says nothing about how well a phone finds the joints. Start the app first (`npm run web`), then: node e2e/camera.js [folder for screenshots]
 */
const { URL, ok, run, phone, onboard } = require('./phone');
const { clips } = require('../tests/support/poses.json');
const JOINTS = ['leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow', 'leftWrist', 'rightWrist', 'leftHip', 'rightHip', 'leftKnee', 'rightKnee', 'leftAnkle', 'rightAnkle'];

/** Turns on the browser's stand-in for the camera, and a voice that writes down what it says. */
function helpers(options) {
  window.motionPoseTest = { width: 640, height: 360, ...options };
  window.said = [];
  window.speechSynthesis.speak = (m) => { window.said.push(m.text); };
}
/** Shows a clip to the camera, about ten times as fast as it was filmed. The pictures keep their real times. `until` stops it at that second. */
const film = (p, name, { from = 0, until = Infinity, start = 0 } = {}) => {
  const { frames } = clips[name];
  const bodies = frames.filter(([at]) => at >= from * 1000 && at <= until * 1000).map(([at, ...r]) => ({ at: at + start, body: r.length ? Object.fromEntries(JOINTS.map((n, i) => [n, { x: r[i * 3], y: r[i * 3 + 1], seen: r[i * 3 + 2] / 100 }])) : null }));
  return p.page.evaluate(async (list) => {
    for (const detail of list) { window.dispatchEvent(new CustomEvent('motion-pose', { detail })); await new Promise((r) => setTimeout(r, 12)); }
  }, bodies);
};
/** An empty room, for the given seconds. */
const empty = (p, from, seconds) => p.page.evaluate(([a, n]) => { for (let i = 1; i <= n * 8; i++) window.dispatchEvent(new CustomEvent('motion-pose', { detail: { at: a * 1000 + i * 125, body: null } })); }, [from, seconds]);
const said = (p) => p.page.evaluate(() => window.said);

async function start(browser, exercises, options = {}) {
  const p = await phone(browser, options.phone);
  await p.page.addInitScript(helpers, options.camera ?? {});
  await p.page.goto(URL, { timeout: 180000 });
  await p.see('Hi, I’m Mo. Let’s move.', 120000);
  await onboard(p);
  await p.see('Start the Body Check');
  if (!exercises) return p;
  await p.page.goto(`${URL}/workout/edit`);
  await p.fill('Name', 'Camera test');
  for (const [search, title] of exercises) { await p.tap(/^Add an exercise/); await p.fill('Search', search); await p.tap(title); }
  await p.tap('Save workout'); await p.tap('Start workout');
  await p.see(/^Exercise 1 of/);
  return p;
}

async function counting(browser) {
  const p = await start(browser, [['push-up', /^Push-up/], ['squat', /^Squat/], ['plank', /^One-minute plank/]]);
  await p.shot('199-button'); await p.tap('Use the camera (beta)');
  ok(await p.see(/with your side to the phone/) && await p.see(/^This is a beta/) && await p.see(/^The picture is looked at on this phone/), 'the guide says where to stand, that it is a beta, and that nothing is recorded'); await p.shot('200-guide');
  await p.tap('Count out loud', 'switch');
  await p.tap('Open the camera');
  ok(await p.see('Starting the camera'), 'the camera needs a moment to start');
  await empty(p, 0, 4); ok(await p.see('I can’t see you yet'), 'an empty picture is not counted'); await p.shot('201-nobody');
  await film(p, 'pushups', { until: 27, start: 5000 });
  ok(await p.see(/^of \d+ reps/) && await p.page.getByLabel('6 reps').filter({ visible: true }).count() === 1, 'six push-ups are counted live'); await p.shot('202-live');
  const words = await said(p);
  ok(['Go', '1', '2', '3', '4', '5', '6'].every((w) => words.some((t) => t === w || t.startsWith(`${w}. `))), 'the voice counts every one');
  // Then the person gets up and walks away.
  await empty(p, 33, 5);
  ok(await p.see('Saved: 6 reps') && await p.see(/^The camera counted this set/), 'leaving ends the set, saves it and asks to check it'); await p.shot('203-saved');
  ok((await said(p)).some((t) => t.startsWith('Saved. Rest')), 'the voice says that it is saved');
  await p.tap('One rep more'); ok(await p.see('Saved: 7 reps'), 'the number can be corrected');
  await p.tap('Skip the rest');

  await p.tap('Use the camera (beta)');
  ok(await p.see('Starting the camera'), 'the second time, the camera opens right away');
  await film(p, 'pushups', { until: 6 }); await p.tap('Finish set');
  ok(await p.see('Saved: 1 rep'), 'a set can also be ended by hand');
  await p.tap('Skip the rest');
  await p.tap('Use the camera (beta)'); await film(p, 'lunges', { until: 8 }); await p.tap('Stop');
  ok(await p.see('No full rep counted'), 'another exercise is not counted, and nothing is saved'); await p.shot('204-nothing');
  await p.tap('Count it myself'); ok(await p.see(/^Set 3 of/) && await p.see('Save set 3'), 'counting by hand is always there');
  await p.tap(/^Skip to the next exercise/);

  await p.tap('Use the camera (beta)'); ok(await p.see(/close to level with the floor/), 'squats have their own guide'); await p.tap('Open the camera');
  await film(p, 'squats'); ok(await p.page.getByLabel('6 reps').filter({ visible: true }).count() === 1, 'six squats are counted'); await p.shot('205-squat'); await p.tap('Finish set'); ok(await p.see('Saved: 6 reps'), 'and saved');
  await p.tap(/^Skip to the next exercise/);
  await p.tap('Use the camera (beta)'); await p.tap('Open the camera');
  await film(p, 'plank', { until: 25 }); ok(await p.see(/^of 1:00/) && await p.see('Hold it'), 'the plank is timed'); await p.shot('206-plank');
  await empty(p, 25, 4); ok(await p.see(/^Saved: 2[2-5] seconds/), 'it stops when nobody is there, at the time they were last seen');
  await p.tap('Finish session'); await p.see('First records');
  await p.page.goto(`${URL}/device-check`);
  ok(await p.see(/^The camera has counted 4 sets for you. You left its number as it was in 3, and corrected it in 1\.$/), 'the phone check says how often the camera was corrected'); await p.shot('207-check');
}

async function leaving(browser) {
  const p = await start(browser, [['push-up', /^Push-up/]], { phone: { viewport: { width: 360, height: 640 }, colorScheme: 'dark' } });
  await p.tap('Use the camera (beta)'); await p.shot('210-guide-dark'); await p.tap('Open the camera');
  await film(p, 'pushups', { until: 10 }); await p.shot('211-live-small');
  p.page.once('dialog', (d) => { ok(/won’t be saved/.test(d.message()), 'leaving asks before counted reps are lost'); void d.dismiss(); });
  await p.tap('Leave the camera'); ok(await p.see(/^of \d+ reps/), 'and staying goes on');
  await p.tap('Use the back camera'); ok(await p.page.getByRole('button', { name: 'Use the front camera' }).filter({ visible: true }).waitFor().then(() => true, () => false) && await p.page.getByLabel('2 reps').filter({ visible: true }).count() === 1, 'changing the camera keeps the count');
  p.page.once('dialog', (d) => void d.dismiss()); await p.tap('Where to put the phone'); ok(await p.page.getByLabel('2 reps').filter({ visible: true }).count() === 1, 'the help page asks too');
  p.page.once('dialog', (d) => void d.accept());
  await p.tap('Leave the camera'); ok(await p.see(/^Set 1 of/) && !(await p.see(/^Saved:/, 800)), 'leaving saves nothing');
  const breakDown = () => p.page.evaluate(() => { window.dispatchEvent(new Event('motion-pose-broken')); });
  await p.tap('Use the camera (beta)'); await p.see('Starting the camera'); await breakDown();
  ok(await p.see('No camera') && await p.see(/^The camera didn’t start/), 'a camera that doesn’t start is explained'); await p.shot('212-no-camera'); await p.tap('Try again');
  ok(await p.see('Starting the camera'), 'and can be tried again'); await film(p, 'pushups', { until: 10 }); await breakDown();
  ok(await p.see('Saved: 2 reps'), 'when it breaks down in the middle of a set, the counted reps are saved');
}

async function refused(browser) {
  const p = await start(browser, [['push-up', /^Push-up/]], { camera: { denied: true } });
  await p.tap('Use the camera (beta)'); await p.tap('Open the camera');
  ok(await p.see('No camera') && await p.see(/^MOTION may not use the camera/), 'without permission the app says what to do'); await p.shot('220-denied');
  await p.tap('Count it myself'); await p.tap(/^Save set 1/); ok(await p.see(/^Saved: \d+ reps/) && !(await p.see(/^The camera counted/, 800)), 'counting by hand still works');
}

async function bodyCheck(browser) {
  const p = await start(browser);
  await p.page.goto(`${URL}/body-check`); await p.tap('Start the first test');
  for (let i = 0; i < 12 && !(await p.see('Plank', 600)); i++) await p.tap(/^Skip this test|^I have no bar|^Not today/);
  await p.tap('Use the camera (beta)'); await p.tap('Open the camera'); await film(p, 'plank', { until: 20 }); await p.tap('Finish set');
  ok(await p.page.getByLabel('seconds', { exact: true }).filter({ visible: true }).last().inputValue().then((v) => Number(v) >= 17 && Number(v) <= 20), 'the plank test takes over the time, and it can still be changed'); await p.shot('230-body-check');
  await p.tap('Save and continue'); ok(await p.see('Push-ups'), 'the push-up test is next');
  await p.tap('Use the camera (beta)'); await p.tap('Open the camera'); await film(p, 'kneePushups'); await p.tap('Finish set');
  ok(await p.page.getByLabel('Push-ups', { exact: true }).filter({ visible: true }).last().inputValue() === '12', 'the push-up test takes over the count');
}

/** Without the stand-in, a browser can't count, so it doesn't offer to. */
async function plain(browser) {
  const p = await start(browser, [['push-up', /^Push-up/]], { camera: {} });
  await p.page.addInitScript(() => { delete window.motionPoseTest; });
  await p.page.reload(); await p.see(/^Set 1 of/);
  ok(await p.page.getByRole('button', { name: 'Use the camera (beta)' }).count() === 0, 'a browser doesn’t offer what it can’t do');
}

const parts = { counting, leaving, refused, bodyCheck, plain };
run(async (browser) => { for (const name of (process.env.ONLY || Object.keys(parts).join()).split(',')) await parts[name](browser); });
