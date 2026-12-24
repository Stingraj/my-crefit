/**
 * The page of one finished run: route, pace and elevation charts, a new name, a picture to share, deleting.
 * A simulated GPS signal records the runs, and the internet is off from before the start.
 * Start the app first (`npm run web`), then: node e2e/run.js [folder for screenshots]
 */
const { readFileSync, writeFileSync } = require('node:fs');

const { URL, OUT, ok, run, phone, onboard, fakeGps } = require('./phone');

const visible = (locator) => locator.filter({ visible: true }).last();
const ORANGE = [255, 90, 31];
/** Reads a PNG in the page: its size, and whether one colour is near a point. */
const readPicture = (page, png, spots) => page.evaluate(async ({ data, colour, spots }) => {
  const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
  const canvas = new OffscreenCanvas(image.width, image.height), c = canvas.getContext('2d');
  c.drawImage(image, 0, 0);
  const near = ({ x, y }) => {
    if (x < 0 || y < 0 || x >= image.width || y >= image.height) return false;
    const { data: px } = c.getImageData(Math.max(0, x - 6), Math.max(0, y - 6), 13, 13);
    for (let i = 0; i < px.length; i += 4) if (colour.every((v, n) => Math.abs(px[i + n] - v) < 12)) return true;
    return false;
  };
  return { width: image.width, height: image.height, near: spots.map(near) };
}, { data: png.toString('base64'), colour: ORANGE, spots });
/** Points of a drawn line, by their share of its length, and the middle of the gap after its first stretch. */
const along = (locator, shares) => locator.evaluate((el, at) => {
  const length = el.getTotalLength();
  const [first, second] = el.getAttribute('d').split('M').filter(Boolean).map((part) => part.split('L').map((p) => p.trim().split(' ').map(Number)));
  const end = first.at(-1);
  return { length, gap: second && { x: (end[0] + second[0][0]) / 2, y: (end[1] + second[0][1]) / 2 }, points: at.map((s) => { const { x, y } = el.getPointAtLength(s * length); return { x, y }; }) };
}, shares);
const there = (p, id) => visible(p.page.getByTestId(id)).waitFor().then(() => true, () => false);
const text = (p, id) => visible(p.page.getByTestId(id)).innerText();

async function start(browser, options) {
  const p = await phone(browser, options);
  p.asked = []; p.answer = true;
  p.page.on('dialog', (d) => { p.asked.push(d.message()); return p.answer ? d.accept() : d.dismiss(); });
  await p.page.clock.install();
  await p.page.addInitScript(fakeGps);
  await p.page.goto(URL, { timeout: 180000 });
  await p.see('Hi, I’m Mo. Let’s move.', 120000);
  await onboard(p);
  await p.see('Start the Body Check');
  await p.page.evaluate(() => { localStorage.asked = '1'; });
  await p.context.setOffline(true);
  p.requests = [];
  p.page.on('request', (r) => { if (!r.url().startsWith(URL) && !/^(data|blob):/.test(r.url())) p.requests.push(r.url()); }); // The app's own pictures are not the internet.
  const distance = async () => (await visible(p.page.getByLabel(/^\d+\.\d+ kilometres$/)).getAttribute('aria-label'));
  /** Moves for some seconds, and waits until all positions in between are saved. */
  p.move = async (speed, seconds) => {
    await p.page.evaluate((v) => { window.gps.speed = v; }, speed);
    await p.page.clock.fastForward(seconds * 1000);
    await p.page.waitForTimeout(1200);
    for (let before = '', i = 0; i < 12; i++) { const now = await distance(); if (now === before) break; before = now; await p.page.waitForTimeout(700); }
  };
  p.go = async (name) => { await p.tap(name); await visible(p.page.getByRole('button', { name: 'Pause', exact: true })).waitFor(); };
  p.record = async () => { await p.tap('Start a run'); await p.see(/GPS is ready/); await p.tap('Easy run', 'radio'); await p.go('Start run'); };
  p.finish = async () => { await p.tap('Pause'); await p.tap('Finish run'); return p.see('How did it feel?'); };
  return p;
}

/** One run of about two kilometres with a pause, less than a full lap, so its start and finish are passed only once. */
async function whole(browser) {
  const p = await start(browser);
  await p.record();
  await p.move(2.6, 400); await p.tap('Pause'); await p.move(2.6, 70); await p.go('Resume'); await p.move(3.4, 300);
  ok(await p.finish(), 'a run is recorded and opened without internet');

  // The page.
  const map = visible(p.page.getByRole('img', { name: /^Map of your run/ }));
  const route = map.locator('path');
  await there(p, 'height-chart');
  const metres = Number((await map.getAttribute('aria-label')).match(/([\d.]+) km/)[1]) * 1000;
  const box = await route.boundingBox();
  ok(box && Math.min(box.width, box.height) > 200 && await route.evaluate((el) => getComputedStyle(el).stroke !== 'none'), `the route is drawn without internet (${Math.round(box?.width)} by ${Math.round(box?.height)})`);
  ok(metres > 2000 && await p.page.getByLabel(/^Kilometre [12]: \d:\d\d/).filter({ visible: true }).count() === 2, `each kilometre has its time (${metres} m)`);
  await p.shot('60-run', true);

  for (const [chart, unit, place] of [['pace', /^\d+:\d\d per km/, /After \d\.\d km/], ['height', /^[+−]?\d+ m/, /After \d\.\d km, compared with the start/]]) {
    const before = await text(p, `${chart}-reading`);
    const plot = visible(p.page.getByTestId(`${chart}-chart`));
    await plot.scrollIntoViewIfNeeded();
    ok(await plot.locator('path').count() > 0, `the ${chart} chart has a line`);
    const { width } = await plot.boundingBox();
    await plot.click({ position: { x: width * 0.3, y: 60 } });
    await p.page.waitForTimeout(150);
    const early = await text(p, `${chart}-reading`);
    await plot.click({ position: { x: width * 0.8, y: 60 } });
    await p.page.waitForTimeout(150);
    const later = await text(p, `${chart}-reading`);
    ok(early !== before && later !== early && unit.test(early) && unit.test(later) && place.test(later), `tapping the ${chart} chart reads that place: ${early.replace(/\s+/g, ' ')} | ${later.replace(/\s+/g, ' ')}`);
    if (chart === 'pace') { const seconds = (t) => { const [m, s] = t.match(/(\d+):(\d\d)/).slice(1).map(Number); return m * 60 + s; }; ok(seconds(early) > seconds(later) + 40, 'the chart shows that the second half was faster'); }
  }
  await p.shot('61-run-charts');
  // A finger that starts on a chart still scrolls the page.
  const plot = visible(p.page.getByTestId('pace-chart'));
  await plot.scrollIntoViewIfNeeded();
  const at = await plot.boundingBox(), touch = await p.context.newCDPSession(p.page);
  const finger = (type, y) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: at.x + at.width / 2, y }] });
  await finger('touchStart', at.y + 90); for (let n = 1; n <= 12; n++) await finger('touchMove', at.y + 90 - n * 12); await finger('touchEnd');
  await p.page.waitForTimeout(300);
  ok(at.y - (await plot.boundingBox()).y > 60, 'the page scrolls when the finger starts on a chart');

  // The picture to share. Its line has to be one part of the line on the map, away from the start and the finish.
  const STEP = 5, steps = Math.floor(metres / STEP);
  const whole = await along(route, Array.from({ length: steps + 1 }, (_, i) => (i * STEP) / metres));
  await p.tap('Share as image');
  ok(await p.see(/^At least 200 m around your start and finish/), 'the page says what the picture leaves out');
  const drawn = visible(p.page.getByTestId('picture-route'));
  const picture = await along(drawn, Array.from({ length: 21 }, (_, i) => i / 20));
  /** Lays the picture over the map from one step to another, and says how far apart the two lines are. */
  const lay = (from, to) => {
    const spots = picture.points.map((_, i) => whole.points[Math.round(from + ((to - from) * i) / 20)]);
    const scale = picture.length / (((to - from) / steps) * whole.length);
    const mean = (all, axis) => all.reduce((sum, q) => sum + q[axis], 0) / all.length;
    const [dx, dy] = ['x', 'y'].map((axis) => mean(picture.points, axis) - mean(spots, axis) * scale);
    const place = (q) => ({ x: Math.round(q.x * scale + dx), y: Math.round(q.y * scale + dy) });
    return { from, to, place, off: Math.max(...spots.map((q, i) => Math.hypot(place(q).x - picture.points[i].x, place(q).y - picture.points[i].y))) };
  };
  let best = { off: Infinity };
  for (let from = 0; from < steps; from += 2) for (let to = from + 40; to <= steps; to += 2) { const laid = lay(from, to); if (laid.off < best.off) best = laid; }
  for (let from = Math.max(0, best.from - 2); from <= best.from + 2; from++) for (let to = best.to - 2; to <= Math.min(steps, best.to + 2); to++) { const laid = lay(from, to); if (laid.off < best.off) best = laid; }
  ok(best.off < 20, `the picture has exactly the route from ${best.from * STEP} m to ${best.to * STEP} m (at most ${best.off.toFixed(1)} of 1080 pixels off)`);
  // The hidden circle has a radius of 306 m, and its middle is up to 106 m away from the start.
  const { place } = best, pixel = metres / whole.length;
  const away = [whole.points[0], whole.points.at(-1)].map((end) => Math.round(Math.min(...whole.points.slice(best.from, best.to + 1).map((q) => Math.hypot(q.x - end.x, q.y - end.y))) * pixel));
  ok(away.every((m) => m >= 200 && m < 430), `its line stays ${away.join(' m and ')} m away from the start and the finish`);
  await p.shot('62-run-share');
  const [file] = await Promise.all([p.page.waitForEvent('download'), p.tap('Share')]);
  const png = readFileSync(await file.path());
  writeFileSync(`${OUT}/63-shared-picture.png`, png);
  const seen = await readPicture(p.page, png, [0, 20, steps - 20, steps].map((i) => whole.points[i]).concat(whole.gap, whole.points[best.from + 20], whole.points[best.to - 20]).map(place));
  ok(/\.png$/.test(file.suggestedFilename()) && seen.width === 1080 && seen.height === 1350, `the shared file is a picture of ${seen.width} by ${seen.height}`);
  ok(seen.near.slice(5).every(Boolean), 'the route is in the shared file');
  ok(!seen.near.slice(0, 4).some(Boolean), 'the start, the finish and the way next to them are not in the shared file');
  ok(!seen.near[4], 'the way walked during the pause is not drawn either');
  await p.tap('Go back');

  // A new name.
  await p.tap('Rename');
  const save = visible(p.page.getByRole('button', { name: 'Save', exact: true }));
  await p.fill('Name', '   ');
  ok(await save.isDisabled(), 'an empty name can’t be saved');
  await p.fill('Name', 'x'.repeat(80));
  ok((await visible(p.page.getByLabel('Name', { exact: true })).inputValue()).length === 60, 'a name stops at 60 characters');
  p.answer = false; await p.tap('Go back'); await p.page.waitForTimeout(400);
  ok(/^Leave without saving\?/.test(p.asked.at(-1)) && await save.isVisible(), 'going back asks before a typed name is lost');
  p.answer = true; await p.tap('Go back');
  ok(await p.see(/^Easy run, today/), 'and keeps the old name');
  await p.tap('Rename'); await p.fill('Name', ' Sunday loop '); await p.shot('64-run-rename'); await visible(p.page.getByRole('button', { name: 'Save', exact: true })).dblclick();
  ok(await p.see(/^Sunday loop, today/) && await p.see('Each kilometre') && await there(p, 'pace-chart'), 'the new name shows, and the kilometre times and charts stay');
  // The longest name still fits.
  await p.tap('Rename'); await p.fill('Name', 'W'.repeat(60)); await p.tap('Save');
  const long = visible(p.page.getByText(/^W{60}, today/));
  await long.scrollIntoViewIfNeeded();
  ok(await long.evaluate((el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth), 'the longest name fits on the page');
  await p.tap('Share as image');
  await visible(p.page.getByTestId('picture')).waitFor();
  const words = await visible(p.page.getByTestId('picture')).locator('text').evaluateAll((all) => all.map((el) => { const b = el.getBBox(); return { left: b.x, right: b.x + b.width, bottom: b.y + b.height }; }));
  ok(words.length > 6 && new Set(words.map((w) => w.bottom)).size > 5 && words.every((w) => w.left >= 60 && w.right <= 1020 && w.bottom <= 1330), `all words stay inside the picture (up to ${Math.round(Math.max(...words.map((w) => w.right)))} of 1080)`);
  await p.shot('65-run-share-long');
  await p.tap('Go back');

  // Deleting only the route, then the run.
  await p.tap('Delete only the route');
  const chartsGone = await p.page.getByTestId(/-chart$/).filter({ visible: true }).first().waitFor({ state: 'detached', timeout: 15000 }).then(() => true, () => false);
  ok(chartsGone && await p.see('Each kilometre'), 'without the route there are no charts, but the kilometre times stay');
  await p.tap('Share as image');
  ok(await p.see(/^No route is saved for this run/) && !await p.page.getByTestId('picture-route').count(), 'then the picture has only the numbers');
  await p.tap('Go back');
  p.answer = false; await p.tap('Delete this session'); await p.page.waitForTimeout(400);
  ok(/^Delete this session\?/.test(p.asked.at(-1)) && await p.see(/^W{60}, today/), 'deleting asks first, and “Cancel” keeps the run');
  p.answer = true; await p.tap('Delete this session');
  ok(await p.see('Start a run') && !await p.page.getByText(/W{60}/).filter({ visible: true }).count(), 'the run is gone');
  ok(!p.requests.length, `nothing was asked of the internet the whole time (${p.requests.slice(0, 3).join(', ') || 'no requests'})`);
}

/** At night: a run that never gets far from its start, and a skate. */
async function others(browser) {
  const p = await start(browser, { colorScheme: 'dark' });
  await p.record(); await p.move(3, 105); await p.finish();
  ok(await there(p, 'pace-chart') && await there(p, 'height-chart'), 'a run of 300 m has its charts');
  await p.shot('66-short-run-dark', true);
  await p.tap('Share as image');
  ok(await p.see(/too little of this route is left/) && !await p.page.getByTestId('picture-route').count(), 'its picture has no route at all'); await p.shot('67-short-share');
  await p.tap('Go back'); await p.tap('Done');

  await p.tap('Start a skate'); await p.see(/GPS is ready/); await p.go('Start skate'); await p.move(4.2, 400); await p.tap('Pause'); await p.tap('Finish skate'); await p.see('How did it feel?');
  await p.tap('Share as image'); await p.see(/^At least 200 m around your start and finish/); await visible(p.page.getByTestId('picture')).waitFor();
  ok(await p.page.getByTestId('picture-route').count() === 1 && await visible(p.page.getByTestId('picture')).getByText('Average speed').isVisible(), 'a skate can be shared the same way, with its speed'); await p.shot('68-skate-share');
}

run((browser) => Promise.all([whole(browser), others(browser)]));
