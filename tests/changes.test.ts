import { notifyChange, shareRead } from '@/db/changes';

describe('shared reads', () => {
  it('reads once for all screens, and again after something was saved', async () => {
    let reads = 0;
    const read = shareRead(async (add: number) => add + ++reads);
    expect(await Promise.all([read(10), read(10), read(10)])).toEqual([11, 11, 11]);
    notifyChange();
    expect(await read(10)).toBe(12);
    expect(reads).toBe(2);
  });

  it('does not keep a result that was overtaken by a change', async () => {
    let finish = (_: string) => {};
    const answers = [new Promise<string>((r) => { finish = r; }), Promise.resolve('new')];
    const read = shareRead(() => answers.shift()!);
    const slow = read(null);
    notifyChange();
    expect(await read(null)).toBe('new');
    finish('old');
    expect(await slow).toBe('old');
    expect(await read(null)).toBe('new');
  });

  it('tries again after a failed read', async () => {
    const answers = [() => Promise.reject(new Error('busy')), () => Promise.resolve('fine')];
    const read = shareRead(() => answers.shift()!());
    await expect(read(null)).rejects.toThrow('busy');
    expect(await read(null)).toBe('fine');
  });
});
