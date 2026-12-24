/** Copies for the share sheet: complete when it opens, and gone together with the data they were made from. */
import type Svg from 'react-native-svg';

import { removeCopies } from '@/lib/copies';
import { shareExport } from '@/lib/export';
import { shareImage } from '@/lib/shareImage';

const mockFiles = new Map<string, string>();
const mockShared: { uri: string; content: string | undefined }[] = [];
let mockFull = false;

jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(folder: string, name: string) { this.uri = `${folder}/${name}`; }
    get exists() { return mockFiles.has(this.uri); }
    create() { mockFiles.set(this.uri, ''); }
    async write(content: string) {
      await new Promise((resolve) => setTimeout(resolve, 5)); // Writing takes a moment, as on a phone.
      if (mockFull) throw new Error('No space left');
      mockFiles.set(this.uri, content);
    }
    delete() { if (!mockFiles.delete(this.uri)) throw new Error('No such file'); }
  }
  return { File, Paths: { cache: 'cache' } };
});
jest.mock('expo-sharing', () => ({ shareAsync: async (uri: string) => { mockShared.push({ uri, content: mockFiles.get(uri) }); } }));

const drawing = (png: string) => ({ toDataURL: (done: (png: string) => void) => done(png) }) as unknown as Svg;
const size = { width: 1080, height: 1350 };

beforeEach(() => { mockFiles.clear(); mockShared.length = 0; mockFull = false; });

describe('sharing a picture', () => {
  it('opens the share sheet only after the whole picture is written', async () => {
    await shareImage(drawing('AAAA'), size);
    expect(mockShared).toEqual([{ uri: expect.stringMatching(/\.png$/), content: 'AAAA' }]);
  });
  it('fails instead of sharing an incomplete picture', async () => {
    await expect(shareImage(drawing(''), size)).rejects.toThrow('could not be turned into a picture');
    mockFull = true;
    await expect(shareImage(drawing('AAAA'), size)).rejects.toThrow('No space left');
    expect(mockShared).toEqual([]);
  });
});

it('removes the shared picture and the export, and nothing else', async () => {
  mockFiles.set('document/videos/v1.mp4', 'video');
  await shareExport({ routes: [] });
  await shareImage(drawing('AAAA'), size);
  expect(mockFiles.size).toBe(3);
  removeCopies();
  expect([...mockFiles.keys()]).toEqual(['document/videos/v1.mp4']);
  expect(() => removeCopies()).not.toThrow();
});
