/**
 * Makes the pictures and the 3D file of Mo from the model in src/mo.
 *
 *   node scripts/mo.js sheet out.png [move,move]   every move on one sheet, to check by eye
 *   node scripts/mo.js wear out.png [cape,medal]   everything he can wear, front and back, or some of it together
 *   node scripts/mo.js wardrobe                    the small pictures for the wardrobe screen
 *   node scripts/mo.js mouths out.png              the shapes of his mouth while he talks, close up
 *   node scripts/mo.js moves chat,listen           the pictures of new moves only
 *   node scripts/mo.js assets                      assets/mo/*.webp and assets/mo/mo.glb
 */
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const entry = `
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { Stage } from './src/mo/stage';
import { MOVES, moodOf } from './src/mo/moves';
import { WARDROBE } from './src/content/wardrobe';
import { mouthAt, readSounds } from './src/domain/mouth';
window.mouthAt = mouthAt; window.readSounds = readSounds;
const canvas = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
window.moves = Object.keys(MOVES); window.moodOf = moodOf; window.wardrobe = WARDROBE;
window.shot = ({ move, mood = 'happy', width = 512, height = 512, at = null, look = [0, 0], spin = 0, zoom = null, background = null, wears = [], mouth = null, near = false }) => {
  renderer.setPixelRatio(1); renderer.setSize(width, height);
  renderer.setClearColor(background ?? '#000000', background ? 1 : 0);
  const stage = new Stage(move);
  stage.setMood(mood); stage.setView(false, false, near); if (mouth) stage.setMouth(() => mouth); stage.setWears(wears); stage.setSize(width, height); stage.watch(...look);
  if (at === null) { stage.still = true; stage.update(0.016); }
  else for (let t = 0; t < at + 1.5 * 0; t += 0.03) stage.update(0.03);
  stage.actor.rotation.y += spin;
  if (zoom) { stage.camera.position.set(...zoom.from); stage.camera.lookAt(...zoom.to); }
  renderer.render(stage.scene, stage.camera);
  const url = canvas.toDataURL('image/png');
  stage.dispose();
  return url;
};
window.glb = async () => {
  const stage = new Stage('idle'); stage.still = true; stage.update(0.016); stage.actor.rotation.y = 0;
  const model = stage.actor.clone(); model.children.forEach((c) => { if (c.material?.transparent) model.remove(c); });
  const data = await new GLTFExporter().parseAsync(model, { binary: true, onlyVisible: true });
  let s = ''; const b = new Uint8Array(data); for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
};
`;

async function open() {
  const built = await esbuild.build({ stdin: { contents: entry, resolveDir: root, loader: 'ts' }, bundle: true, write: false, alias: { '@': path.join(root, 'src') }, format: 'iife', target: 'es2022', logLevel: 'error' });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); });
  page.on('pageerror', (e) => console.error(e));
  await page.setContent('<html><body></body></html>');
  await page.addScriptTag({ content: built.outputFiles[0].text });
  return { browser, page };
}
const save = (file, url) => fs.writeFileSync(file, Buffer.from(url.split(',').pop(), 'base64'));

async function sheet(out, only) {
  const { browser, page } = await open();
  const moves = only ? only.split(',') : await page.evaluate(() => window.moves);
  await page.setViewportSize({ width: 1500, height: 300 });
  await page.evaluate((list) => {
    document.body.style.cssText = 'margin:0;display:grid;grid-template-columns:repeat(8,1fr);background:#FAF6F0;font:12px sans-serif';
    for (const move of list) {
      const cell = document.createElement('div');
      cell.innerHTML = `<img src="${window.shot({ move, width: 360, height: 360 })}" style="width:100%;display:block"><div style="text-align:center">${move}</div>`;
      document.body.append(cell);
    }
  }, moves);
  await page.screenshot({ path: out, fullPage: true });
  await browser.close();
}

/** Where to look for each place something can be worn. */
const CLOSE = {
  head: { zoom: { from: [0, 1.52, 3.5], to: [0, 1.46, 0] }, spin: -0.12 }, eyes: { zoom: { from: [0, 1.46, 2.9], to: [0, 1.38, 0] }, spin: -0.12 },
  neck: { zoom: { from: [0, 1.05, 2.7], to: [0, 0.98, 0] }, spin: -0.1 }, waist: { zoom: { from: [0, 0.95, 2.6], to: [0, 0.82, 0] }, spin: -0.1 },
  wrists: { zoom: { from: [0, 1.1, 4.4], to: [0, 1.02, 0] }, spin: -0.1, move: 'flex' }, back: { zoom: { from: [0, 1.25, 4.9], to: [0, 1.0, 0] }, spin: 2.5 },
};

async function wear(out, only) {
  const { browser, page } = await open();
  await page.setViewportSize({ width: 1500, height: 300 });
  await page.evaluate(({ only: together, close }) => {
    document.body.style.cssText = 'margin:0;display:grid;grid-template-columns:repeat(6,1fr);background:#FAF6F0;font:12px sans-serif';
    const add = (name, options) => { const cell = document.createElement('div'); cell.innerHTML = `<img src="${window.shot({ move: 'idle', width: 360, height: 360, ...options })}" style="width:100%;display:block"><div style="text-align:center">${name}</div>`; document.body.append(cell); };
    if (together) { const wears = together.split(','); for (const move of ['idle', 'wave', 'cheer', 'flex', 'sit', 'pushup']) add(move, { move, wears }); add('back', { wears, spin: 2.6 }); add('side', { wears, spin: 1.4 }); return; }
    for (const w of window.wardrobe) { add(w.id, { wears: [w.id] }); add(`${w.id}, close`, { move: 'idle', wears: [w.id], ...close[w.slot] }); }
  }, { only, close: CLOSE });
  await page.screenshot({ path: out, fullPage: true });
  await browser.close();
}

module.exports = { open, save, root };
if (require.main === module) {
  const [command, ...rest] = process.argv.slice(2);
  if (command === 'wear') wear(rest[0], rest[1]).catch((e) => { console.error(e); process.exit(1); });
  if (command === 'sheet') sheet(rest[0], rest[1]).catch((e) => { console.error(e); process.exit(1); });
}

/** Mo with each thing on, close up. */
async function wardrobePictures(page) {
  const ids = await page.evaluate((close) => window.wardrobe.map((w) => ({ id: w.id, options: { move: 'idle', ...close[w.slot], wears: [w.id] } })), CLOSE);
  for (const { id, options } of ids) save(path.join(root, `assets/mo/wear-${id}.webp`), await page.evaluate(async (o) => {
    const image = new Image(); image.src = window.shot({ ...o, width: 640, height: 640 }); await image.decode();
    const c = document.createElement('canvas'); c.width = c.height = 320;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, 320, 320);
    return c.toDataURL('image/webp', 0.86);
  }, options));
  fs.writeFileSync(path.join(root, 'src/mo/wearPictures.ts'), `// Made by scripts/mo.js. Do not edit.\n/* eslint-disable */\nimport type { WearId } from '@/content/wardrobe';\n\nexport const WEAR_PICTURES: Record<WearId, number> = {\n${ids.map(({ id }) => `  '${id}': require('@assets/mo/wear-${id}.webp'),`).join('\n')}\n};\n`);
}
async function wardrobe() { const { browser, page } = await open(); await wardrobePictures(page); await browser.close(); }

/** What his mouth does for some sounds, from closed to wide open. */
async function mouths(out) {
  const { browser, page } = await open();
  await page.setViewportSize({ width: 1500, height: 300 });
  await page.evaluate(() => {
    document.body.style.cssText = 'margin:0;display:grid;grid-template-columns:repeat(5,1fr);background:#FAF6F0;font:14px sans-serif';
    const add = (name, options) => { const cell = document.createElement('div'); cell.innerHTML = `<img src="${window.shot({ width: 360, height: 360, at: 1.2, ...options })}" style="width:100%;display:block"><div style="text-align:center">${name}</div>`; document.body.append(cell); };
    const close = { zoom: { from: [0, 1.42, 2.6], to: [0, 1.36, 0] } };
    for (const [name, sound] of [['closed, m', 'm'], ['s', 's'], ['f', 'f'], ['ee', 'i'], ['oo', 'u'], ['oh', 'O'], ['eh', 'ɛ'], ['ah', 'ɑ'], ['sh', 'ʃ'], ['r', 'ɹ']]) add(name, { ...close, mouth: window.mouthAt(window.readSounds([[0, sound]]), 900) });
    for (const mood of ['happy', 'joy', 'focus', 'worried', 'proud']) add(`${mood}, talking`, { move: 'chat', near: true, mood, mouth: { open: 0.6, wide: 1 } });
    for (const [move, mood] of [['listen', 'happy'], ['think', 'focus'], ['chat', 'happy'], ['wave', 'joy'], ['cheer', 'joy']]) add(`${move}, near`, { move, near: true, mood });
  });
  await page.screenshot({ path: out, fullPage: true });
  await browser.close();
}

const smallPicture = (page, options) => page.evaluate(async (o) => {
  const image = new Image(); image.src = window.shot({ ...o, width: 960, height: 960 }); await image.decode();
  const c = document.createElement('canvas'); c.width = c.height = 480;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, 480, 480);
  return c.toDataURL('image/webp', 0.86);
}, options);
const CALM = ['wave', 'cheer', 'flex', 'think', 'point', 'chat', 'listen', 'sleep', 'sit', 'eat', 'idle', 'spin', 'run', 'skate', 'jumpingJack', 'reach'];
async function movePictures(page, dir, moves) {
  for (const move of moves) save(path.join(dir, `${move}.webp`), await smallPicture(page, { move, mood: move === 'cheer' || move === 'flex' ? 'joy' : CALM.includes(move) ? 'happy' : await page.evaluate((m) => window.moodOf(m), move) }));
}
/** The lists of pictures that the app reads. */
function writeLists(moves, moods) {
  const line = (name) => `  '${name}': require('@assets/mo/${name}.webp'),`;
  fs.writeFileSync(path.join(root, 'src/mo/pictures.ts'), `// Made by scripts/mo.js. Do not edit.\n/* eslint-disable */\nimport type { MoveName } from './moves';\nimport type { Mood } from './stage';\n\nexport const PICTURES: Record<MoveName, number> = {\n${moves.map(line).join('\n')}\n};\n\nexport const FACES: Record<Mood, number> = {\n${moods.map((m) => `  '${m}': require('@assets/mo/face-${m}.webp'),`).join('\n')}\n};\n`);
}
const MOODS = ['happy', 'joy', 'sleepy', 'asleep', 'focus', 'worried', 'proud'];
async function newMoves(only) {
  const { browser, page } = await open();
  await movePictures(page, path.join(root, 'assets/mo'), only.split(','));
  writeLists(await page.evaluate(() => window.moves), MOODS);
  await browser.close();
}

/** Pictures for small places, chat faces, app icons, the launch screen and the 3D file. */
async function assets() {
  const { browser, page } = await open();
  const dir = path.join(root, 'assets/mo');
  fs.mkdirSync(dir, { recursive: true });
  const moves = await page.evaluate(() => window.moves);
  const small = (options) => smallPicture(page, options);
  await movePictures(page, dir, moves);
  const face = { from: [0, 1.46, 3.05], to: [0, 1.4, 0] };
  const moods = MOODS;
  for (const mood of moods) save(path.join(dir, `face-${mood}.webp`), await small({ move: 'idle', mood, spin: -0.12, zoom: face }));

  const big = (o) => page.evaluate((x) => window.shot(x), { move: 'idle', spin: -0.1, width: 1024, height: 1024, ...o });
  save(path.join(root, 'assets/icon.png'), await big({ background: '#FFE2C4', zoom: { from: [0, 1.4, 3.35], to: [0, 1.36, 0] } }));
  save(path.join(root, 'assets/android-icon-foreground.png'), await big({ zoom: { from: [0, 1.42, 4.9], to: [0, 1.38, 0] } }));
  save(path.join(root, 'assets/splash-icon.png'), await big({ move: 'wave', zoom: { from: [0, 1.05, 6.4], to: [0, 0.98, 0] } }));
  save(path.join(root, 'assets/favicon.png'), await big({ width: 96, height: 96, zoom: { from: [0, 1.42, 3.05], to: [0, 1.38, 0] } }));
  // One flat shape for Android's single-colour icons.
  save(path.join(root, 'assets/android-icon-monochrome.png'), await page.evaluate(async (url) => {
    const image = new Image(); image.src = url; await image.decode();
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const g = c.getContext('2d'); g.drawImage(image, 0, 0);
    const d = g.getImageData(0, 0, 1024, 1024);
    for (let i = 0; i < d.data.length; i += 4) { const light = (d.data[i] + d.data[i + 1] + d.data[i + 2]) / 765; d.data[i + 3] *= light < 0.25 ? 0 : 1; d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; }
    g.putImageData(d, 0, 0);
    return c.toDataURL('image/png');
  }, await big({ zoom: { from: [0, 1.42, 4.9], to: [0, 1.38, 0] } })));
  await wardrobePictures(page);
  save(path.join(dir, 'mo.glb'), await page.evaluate(() => window.glb()));
  await browser.close();

  writeLists(moves, moods);
}
if (require.main === module && process.argv[2] === 'assets') assets().catch((e) => { console.error(e); process.exit(1); });
if (require.main === module && process.argv[2] === 'wardrobe') wardrobe().catch((e) => { console.error(e); process.exit(1); });
if (require.main === module && process.argv[2] === 'mouths') mouths(process.argv[3]).catch((e) => { console.error(e); process.exit(1); });
if (require.main === module && process.argv[2] === 'moves') newMoves(process.argv[3]).catch((e) => { console.error(e); process.exit(1); });
