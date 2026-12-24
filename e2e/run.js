/**
 * The page of one finished run, in a phone-sized browser window, with the sample run.
 * The first part has no internet at all: the route, splits, charts, renaming, sharing and deleting.
 * The second part is online and checks that streets lie exactly under the route. It uses stand-in
 * streets, so the test needs no map server. REAL_STREETS=1 loads the real ones, to look at.
 * Start the app first (`npm run web`), then: node e2e/run.js [folder for screenshots]
 */
const { URL, OUT, ok, run, phone, onboard } = require('./phone');

const STREETS = 'https://tiles.openfreemap.org/';
const visible = (locator) => locator.filter({ visible: true }).last();
/** Reads a PNG in the page: its size, and whether one colour is near a point. */
const readPicture = (page, png, colour, spots) => page.evaluate(async ({ data, colour, spots }) => {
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
}, { data: png.toString('base64'), colour, spots });
/** Points of a drawn line, by their share of its length. */
const along = (locator, shares) => locator.evaluate((el, at) => { const length = el.getTotalLength(); return { length, points: at.map((s) => { const { x, y } = el.getPointAtLength(s * length); return { x, y }; }) }; }, shares);
const text = (p, id) => visible(p.page.getByTestId(id)).innerText();

async function start(browser, options) {
  const p = await phone(browser, options);
  p.asked = []; p.answer = true;
  p.page.on('dialog', (d) => { p.asked.push(d.message()); return p.answer ? d.accept() : d.dismiss(); });
  p.requests = [];
  p.page.on('request', (r) => p.requests.push(r.url()));
  await p.page.goto(URL, { timeout: 180000 });
  await p.see('Train your body. Master your skills.', 120000);
  await onboard(p);
  await p.see('I don’t know your level yet');
  return p;
}
const open = async (p) => { await p.tap('Profile and settings'); await p.tap(/^Open the sample run/); return p.see('Morning run'); };

/** Everything the phone can do on its own. */
async function offline(browser) {
  const p = await start(browser);
  await p.context.setOffline(true);
  ok(await open(p), 'the sample run opens without internet');
  ok(await p.see(/sample run, so it doesn’t count/), 'it says that it is a sample');
  for (const [figure, name] of [['5.2 km', 'distance'], ['29:48', 'time'], ['5:44', 'pace']]) ok(await p.see(figure), `the ${name} is ${figure}`);

  const route = visible(p.page.getByTestId('route'));
  const box = await route.boundingBox();
  ok(box && box.width > 80 && box.height > 180, `the route is drawn without internet (${Math.round(box?.width)} by ${Math.round(box?.height)})`);
  ok(await route.evaluate((el) => el.getTotalLength() > 400 && getComputedStyle(el).stroke !== 'none'), 'the route is a real line');
  ok(await p.see(/Streets couldn’t load/), 'the map says why there are no streets');
  await p.shot('80-run-offline');

  const rows = await p.page.getByTestId('split').filter({ visible: true }).allInnerTexts();
  ok(rows.length === 6, `there are six splits (${rows.length})`);
  ok(rows.slice(0, 5).every((row, i) => row.startsWith(`${i + 1} km`) && /\d:\d\d/.test(row)) && rows[5]?.startsWith('0.2 km'), `each kilometre has its pace: ${rows.map((r) => r.replace(/\s+/g, ' ')).join(' | ')}`);

  for (const [chart, unit] of [['pace', /per km/], ['height', /^\d+ m\n/]]) {
    const before = await text(p, `${chart}-reading`);
    const plot = visible(p.page.getByTestId(`${chart}-chart`));
    await plot.scrollIntoViewIfNeeded();
    ok(await plot.locator('path').count() > 0, `the ${chart} chart has a line`);
    const { width } = await plot.boundingBox();
    await plot.click({ position: { x: width * 0.25, y: 40 } });
    const quarter = await text(p, `${chart}-reading`);
    await plot.click({ position: { x: width * 0.7, y: 40 } });
    const later = await text(p, `${chart}-reading`);
    ok(quarter !== before && later !== quarter && unit.test(later) && /After \d\.\d km/.test(later), `tapping the ${chart} chart reads that point: ${later.replace(/\s+/g, ' ')}`);
  }
  await p.shot('81-run-charts');

  // The picture to share. 200 m are missing at both ends, so every point from 200 m to 5,000 m must match the map.
  const marks = Array.from({ length: 25 }, (_, i) => 200 + i * 200);
  const map = await along(route, [...marks.map((m) => m / 5200), 0, 100 / 5200, 5100 / 5200, 1]);
  await p.tap('Share as image');
  ok(await p.see(/first and last 200 m/), 'the page says what the picture leaves out');
  const drawn = visible(p.page.getByTestId('picture-route'));
  const picture = await along(drawn, marks.map((m) => (m - 200) / 4800));
  const scale = (picture.length / 4800) / (map.length / 5200);
  const place = (q) => ({ x: Math.round(picture.points[12].x + (q.x - map.points[12].x) * scale), y: Math.round(picture.points[12].y + (q.y - map.points[12].y) * scale) });
  const worst = Math.max(...picture.points.map((q, i) => Math.hypot(q.x - place(map.points[i]).x, q.y - place(map.points[i]).y)));
  ok(worst < 12, `the picture has exactly the route from 200 m to 5,000 m (at most ${worst.toFixed(1)} of 1080 pixels off)`);
  ok(!await p.page.getByTestId('picture').getByTestId(/-mark$/).count(), 'the picture has no start or finish mark');
  await p.shot('84-run-share');
  const [file] = await Promise.all([p.page.waitForEvent('download'), p.tap('Share')]);
  const png = require('node:fs').readFileSync(await file.path());
  require('node:fs').writeFileSync(`${OUT}/85-shared-picture.png`, png);
  const hidden = map.points.slice(-4).map(place), shown = [place(map.points[5]), place(map.points[15])];
  const seen = await readPicture(p.page, png, [242, 176, 30], [...hidden, ...shown]);
  ok(/\.png$/.test(file.suggestedFilename()) && seen.width === 1080 && seen.height === 1350, `the shared file is a picture of ${seen.width} by ${seen.height}`);
  ok(seen.near.slice(4).every(Boolean), 'the route is in the shared file');
  ok(!seen.near.slice(0, 4).some(Boolean), 'the start, the finish and the way next to them are not in the shared file');
  await p.tap('Go back');

  // A new name.
  await p.tap('Rename');
  const save = visible(p.page.getByRole('button', { name: 'Save', exact: true }));
  await p.fill('Name', '   ');
  ok(await save.isDisabled(), 'an empty name can’t be saved');
  await p.fill('Name', 'x'.repeat(80));
  ok((await visible(p.page.getByLabel('Name', { exact: true })).inputValue()).length === 60, 'a name stops at 60 characters');
  await p.fill('Name', 'Forgotten'); await p.tap('Go back');
  ok(await p.see('Morning run'), 'going back keeps the old name');
  await p.tap('Rename'); await p.fill('Name', ' Sunday loop '); await p.shot('83-run-rename'); await p.tap('Save');
  ok(await p.see('Sunday loop'), 'the new name shows without internet');
  // The longest name still fits in the picture.
  await p.tap('Rename'); await p.fill('Name', 'W'.repeat(60)); await p.tap('Save'); await p.see('W'.repeat(60));
  const heading = visible(p.page.getByRole('heading', { name: 'W'.repeat(60) }));
  await heading.scrollIntoViewIfNeeded();
  ok(await heading.evaluate((el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth), 'the longest name fits on the page');
  await p.shot('86-run-long-name');
  await p.tap('Share as image');
  await visible(p.page.getByTestId('picture')).waitFor();
  const words = await visible(p.page.getByTestId('picture')).locator('text').evaluateAll((all) => all.map((el) => { const b = el.getBBox(); return { left: b.x, right: b.x + b.width, bottom: b.y + b.height }; }));
  ok(words.length > 6 && words.every((w) => w.left >= 60 && w.right <= 1020 && w.bottom <= 1330), `all words stay inside the picture (up to ${Math.round(Math.max(...words.map((w) => w.right)))} of 1080)`);
  await p.shot('87-run-share-long');
  await p.tap('Go back'); await p.tap('Rename'); await p.fill('Name', 'Sunday loop'); await p.tap('Save');
  await p.see('Sunday loop');
  await p.tap('Go back'); await p.tap(/^Open the sample run/);
  ok(await p.see('Sunday loop'), 'the new name is still there when the run is opened again');

  // Deleting.
  p.answer = false; await p.tap('Delete this run'); await p.page.waitForTimeout(400);
  ok(p.asked.at(-1)?.startsWith('Delete this run?') && await p.see('Sunday loop'), 'deleting asks first, and “Cancel” keeps the run');
  p.answer = true; await p.tap('Delete this run');
  ok(await p.see('Coming next'), 'deleting goes back');
  ok(!await p.page.getByText('Sunday loop').filter({ visible: true }).count(), 'the run is gone');
  await p.tap(/^Open the sample run/);
  ok(await p.see('Morning run'), 'the sample can be made again');
  ok(!p.requests.some((url) => /supabase/.test(url)), 'nothing was sent to a server');
}

/** Streets below the route. */
async function online(browser, colorScheme) {
  const p = await phone(browser, { colorScheme });
  // A pink disc on the start of the run, drawn by the map library.
  const start_ = [77.59873, 12.97696];
  const style = { version: 8, sources: { start: { type: 'geojson', data: { type: 'Point', coordinates: start_ } } }, layers: [
    { id: 'land', type: 'background', paint: { 'background-color': colorScheme === 'dark' ? '#222222' : '#dddddd' } },
    { id: 'start', type: 'circle', source: 'start', paint: { 'circle-radius': 30, 'circle-color': '#ff00ff' } }] };
  if (!process.env.REAL_STREETS) await p.context.route(`${STREETS}**`, (r) => r.fulfill({ json: style }));
  await p.page.goto(URL, { timeout: 180000 });
  await p.see('Train your body. Master your skills.', 120000);
  await onboard(p);
  await p.see('I don’t know your level yet');
  ok(await open(p), 'the sample run opens');
  ok(await p.see(/OpenStreetMap/, 30000), `the makers of the streets are named (${colorScheme})`);
  await p.page.waitForTimeout(process.env.REAL_STREETS ? 4000 : 800);
  await p.shot(`82-run-streets-${colorScheme}`);
  if (process.env.REAL_STREETS) return;
  const mark = await visible(p.page.getByTestId('start-mark')).boundingBox();
  const shot = (await p.page.screenshot()).toString('base64');
  const disc = await p.page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(image.width, image.height), c = canvas.getContext('2d');
    c.drawImage(image, 0, 0);
    const { data: px } = c.getImageData(0, 0, image.width, image.height);
    let left = Infinity, right = -1, top = Infinity, bottom = -1;
    for (let i = 0; i < px.length; i += 4) if (px[i] > 240 && px[i + 1] < 20 && px[i + 2] > 240) {
      const x = (i / 4) % image.width, y = Math.floor(i / 4 / image.width);
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    const scale = image.width / innerWidth;
    return { x: (left + right + 1) / 2 / scale, y: (top + bottom + 1) / 2 / scale };
  }, shot);
  const off = Math.hypot(disc.x - (mark.x + mark.width / 2), disc.y - (mark.y + mark.height / 2));
  ok(off < 1.5, `the route lies exactly on the streets (${off.toFixed(2)} pixels apart)`);
}

run((browser) => Promise.all([offline(browser), online(browser, 'light'), online(browser, 'dark')]));
