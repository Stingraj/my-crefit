/**
 * Runs Mo on a stand-in for a phone's graphics.
 *
 * It allows only the calls that expo-gl has, read from its own source, and fails like expo-gl does on the rest.
 * It cannot prove that Mo looks right on a real phone, but it proves he asks for nothing the phone can't do.
 */
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const common = path.join(root, 'node_modules/expo-gl/common');
const read = (f) => fs.readFileSync(path.join(common, f), 'utf8');
const known = [...read('EXWebGLMethods.def').matchAll(/\w*METHOD\w*\((\w+)/g)].map((m) => m[1]);
const source = ['EXWebGLMethods.cpp', 'EXWebGLMethodsDraw.cpp', 'EXWebGLMethodsTextures.cpp'].map(read).join('\n');
const missing = [...source.matchAll(/UNIMPL_NATIVE_METHOD\((\w+)\)/g)].map((m) => m[1]);
const unreadable = [...source.split('// Unimplemented...')[1].split('throw')[0].matchAll(/GL_(\w+)/g)].map((m) => m[1]);

const entry = `
import { play } from './src/mo/player';
import { Stage } from './src/mo/stage';
import { MOVES } from './src/mo/moves';
window.test = async ({ known, missing, unreadable }) => {
  const real = document.createElement('canvas'); real.width = 600; real.height = 700;
  const gl = real.getContext('webgl2', { alpha: true, preserveDrawingBuffer: true });
  const problems = new Set(), warnings = new Set(), used = new Set();
  const phone = {};
  for (const key in gl) if (typeof gl[key] === 'number') phone[key] = gl[key];
  const blocked = new Set(unreadable.map((n) => gl[n]));
  for (const name of known) phone[name] = (...args) => {
    used.add(name);
    if (missing.includes(name)) { problems.add(name + ' is not implemented'); throw new Error(name); }
    if (name === 'getParameter' && blocked.has(args[0])) { problems.add('getParameter ' + args[0]); throw new Error(name); }
    if (name === 'pixelStorei' && ![gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_ALIGNMENT].includes(args[0])) { warnings.add('pixelStorei ' + args[0]); return null; }
    if (name === 'getContextAttributes') return { alpha: true, depth: true, stencil: true, antialias: false, premultipliedAlpha: false };
    if (name === 'endFrameEXP' || name === 'flushEXP') return null;
    return gl[name](...args);
  };
  phone.drawingBufferWidth = 600; phone.drawingBufferHeight = 700;
  const canvas = { width: 600, height: 700, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => phone };
  const stage = new Stage('idle');
  let frames = 0;
  const player = play(stage, { canvas, gl: phone, width: 600, height: 700, pixelRatio: 1, shown: () => { frames++; phone.endFrameEXP(); } });
  player.run(true);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (const move of Object.keys(MOVES)) { stage.setMove(move); await wait(25); }
  stage.setMove('wave'); await wait(700);
  const picture = real.toDataURL('image/png');
  const error = gl.getError();
  // With "reduce motion" he is drawn once for each change, and not again.
  stage.setView(false, true); await wait(100);
  const drawn = frames, standing = real.toDataURL('image/png'); await wait(200);
  const calm = frames === drawn;
  stage.setMove('pushup'); await wait(200);
  const still = calm && frames === drawn + 1 && real.toDataURL('image/png') !== standing;
  player.stop(); stage.dispose();
  return { still, problems: [...problems], warnings: [...warnings], used: [...used], frames, error, picture };
};`;

(async () => {
  const built = await esbuild.build({ stdin: { contents: entry, resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'iife', target: 'es2022', logLevel: 'error' });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setContent('<html><body></body></html>');
  await page.addScriptTag({ content: built.outputFiles[0].text });
  const result = await page.evaluate((x) => window.test(x), { known, missing, unreadable });
  await browser.close();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], Buffer.from(result.picture.split(',')[1], 'base64'));
  const bad = [...result.problems, ...(result.still ? [] : ['with reduce motion he is not drawn again after a new move']), ...errors, ...(result.error ? [`GL error ${result.error}`] : []), ...(result.frames < 20 ? [`only ${result.frames} pictures`] : [])];
  console.log(`${result.frames} pictures, ${result.used.length} kinds of calls, ignored on phones: ${result.warnings.join(', ') || 'none'}`);
  if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
  console.log('Mo only asks for what expo-gl supports, and holds still when motion is reduced.');
})();
