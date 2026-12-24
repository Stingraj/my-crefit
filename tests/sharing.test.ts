import { shareExport } from '@/lib/export';
import { removeSharedFiles, shareFile } from '@/lib/shareFile';

/** The phone's files, and what each file held when the share sheet opened. Writing takes a moment, as on a phone. */
const mockFiles = new Map<string, string>();
type MockPart = string | { uri: string };
const mockShared: { uri: string; content: string | undefined }[] = [];
let mockFull = false;

jest.mock('expo-file-system', () => {
  const join = (parts: MockPart[]) => parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
  class File {
    uri: string;
    constructor(...parts: MockPart[]) { this.uri = join(parts); }
    create() { mockFiles.set(this.uri, ''); }
    async write(content: string) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (mockFull) throw new Error('No space left');
      mockFiles.set(this.uri, content);
    }
  }
  class Directory {
    uri: string;
    constructor(...parts: MockPart[]) { this.uri = join(parts); }
    get exists() { return [...mockFiles.keys()].some((uri) => uri.startsWith(`${this.uri}/`)); }
    create() { /* Folders need no entry of their own here. */ }
    delete() { for (const uri of [...mockFiles.keys()]) if (uri.startsWith(`${this.uri}/`)) mockFiles.delete(uri); }
  }
  return { File, Directory, Paths: { cache: { uri: 'cache' }, document: { uri: 'document' } } };
});
jest.mock('expo-sharing', () => ({ shareAsync: async (uri: string) => { mockShared.push({ uri, content: mockFiles.get(uri) }); } }));

beforeEach(() => { mockFiles.clear(); mockShared.length = 0; mockFull = false; });

describe('sharing a file', () => {
  it('opens the share sheet only after the whole export is written', async () => {
    await shareExport({ runs: [{ id: 'r1' }] });
    expect(mockShared).toHaveLength(1);
    expect(JSON.parse(mockShared[0]!.content!)).toEqual({ runs: [{ id: 'r1' }] });
  });
  it('fails instead of sharing an incomplete file when the phone is full', async () => {
    mockFull = true;
    await expect(shareExport({ runs: [] })).rejects.toThrow('No space left');
    expect(mockShared).toEqual([]);
  });
  it('leaves no shared copy behind after deleting, and touches nothing else', async () => {
    mockFiles.set('document/videos/v1.mp4', 'video');
    await shareExport({ runs: [] });
    await shareFile('motion-run.png', 'AAAA', { encoding: 'base64' }, { mimeType: 'image/png' });
    expect(mockFiles.size).toBe(3);
    removeSharedFiles();
    expect([...mockFiles.keys()]).toEqual(['document/videos/v1.mp4']);
    expect(() => removeSharedFiles()).not.toThrow();
  });
});
