import { File, Paths } from 'expo-file-system';

let count = 0;
/** iPhones can't play sound from memory, so a sentence lies in the cache until it was said. */
export function clipFile(base64: string): { uri: string; remove: () => void } {
  const file = new File(Paths.cache, `mo-${Date.now()}-${count++}.mp3`);
  file.create({ overwrite: true });
  file.writeSync(base64, { encoding: 'base64' });
  return { uri: file.uri, remove: () => { try { file.delete(); } catch { /* The phone clears its cache itself. */ } } };
}
