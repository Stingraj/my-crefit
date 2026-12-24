/**
 * Makes the pictures and the 3D file of Mo from the model in src/mo.
 *
 *   node scripts/mo.js sheet out.png [move,move]   every move on one sheet, to check by eye
 *   node scripts/mo.js assets                      assets/mo/*.png and assets/mo/mo.glb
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
const canvas = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
window.moves = Object.keys(MOVES); window.moodOf = moodOf;
window.shot = ({ move, mood = 'happy', width = 512, height = 512, at = null, look = [0, 0], spin = 0, zoom = null, background = null }) => {
  renderer.setPixelRatio(1); renderer.setSize(width, height);
  renderer.setClearColor(background ?? '#000000', background ? 1 : 0);
  const stage = new Stage(move);
  stage.setMood(mood); stage.setSize(width, height); stage.watch(...look);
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
  const built = await esbuild.build({ stdin: { contents: entry, resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'iife', target: 'es2022', logLevel: 'error' });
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

module.exports = { open, save, root };
if (require.main === module) {
  const [command, ...rest] = process.argv.slice(2);
  if (command === 'sheet') sheet(rest[0], rest[1]).catch((e) => { console.error(e); process.exit(1); });
}

/** Pictures for small places, chat faces, app icons, the launch screen and the 3D file. */
async function assets() {
  const { browser, page } = await open();
  const dir = path.join(root, 'assets/mo');
  fs.mkdirSync(dir, { recursive: true });
  const moves = await page.evaluate(() => window.moves);
  const small = async (options) => page.evaluate(async (o) => {
    const image = new Image(); image.src = window.shot({ ...o, width: 960, height: 960 }); await image.decode();
    const c = document.createElement('canvas'); c.width = c.height = 480;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, 480, 480);
    return c.toDataURL('image/webp', 0.86);
  }, options);
  const calm = ['wave', 'cheer', 'flex', 'think', 'point', 'sleep', 'sit', 'eat', 'idle', 'spin', 'run', 'skate', 'jumpingJack', 'reach'];
  for (const move of moves) save(path.join(dir, `${move}.webp`), await small({ move, mood: move === 'cheer' || move === 'flex' ? 'joy' : calm.includes(move) ? 'happy' : await page.evaluate((m) => window.moodOf(m), move) }));
  const face = { from: [0, 1.46, 3.05], to: [0, 1.4, 0] };
  const moods = ['happy', 'joy', 'sleepy', 'asleep', 'focus', 'worried', 'proud'];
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
  save(path.join(dir, 'mo.glb'), await page.evaluate(() => window.glb()));
  await browser.close();

  const line = (name) => `  '${name}': require('@assets/mo/${name}.webp'),`;
  fs.writeFileSync(path.join(root, 'src/mo/pictures.ts'), `// Made by scripts/mo.js. Do not edit.\n/* eslint-disable */\nimport type { MoveName } from './moves';\nimport type { Mood } from './stage';\n\nexport const PICTURES: Record<MoveName, number> = {\n${moves.map(line).join('\n')}\n};\n\nexport const FACES: Record<Mood, number> = {\n${moods.map((m) => `  '${m}': require('@assets/mo/face-${m}.webp'),`).join('\n')}\n};\n`);
}
if (require.main === module && process.argv[2] === 'assets') assets().catch((e) => { console.error(e); process.exit(1); });
