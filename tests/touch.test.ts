import { readFileSync } from 'fs';

/** A browser works without it, a phone doesn't: there, charts, dials and Mo would ignore every finger, without an error. */
it('the whole app is inside the root that gestures need on a phone', () => {
  const layout = readFileSync('src/app/_layout.tsx', 'utf8');
  const root = layout.slice(layout.indexOf('export default function RootLayout'), layout.indexOf('function Screens'));
  expect(root).toMatch(/return \(\s*<GestureHandlerRootView style=\{\{ flex: 1 \}\}>[\s\S]*<Screens \/>[\s\S]*<\/GestureHandlerRootView>\s*\);/);
});
