import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, test, vi } from 'vitest';
import { fileNameOf, saveExport } from './save-file.ts';

const folder = mkdtempSync(join(tmpdir(), 'export-'));
afterAll(() => {
  rmSync(folder, { recursive: true });
});
const bytes = new TextEncoder().encode('a,b\r\n');

test(
  'a proposed name cannot leave the folder, name a device or be another kind of file',
  { tags: ['security'] },
  () => {
    expect(fileNameOf('Elevation profile · Way 1', 'png')).toBe('Elevation profile · Way 1.png');
    expect(fileNameOf('../../etc/passwd', 'csv')).toBe('etc passwd.csv');
    expect(fileNameOf('C:\\x\u0000y.exe ', 'csv')).toBe('C x y.exe.csv');
    expect(fileNameOf('con', 'csv')).toBe('export con.csv');
    expect(fileNameOf(' .. ', 'png')).toBe('export.png');
    expect(fileNameOf('α'.repeat(300), 'png')).toBe(`${'α'.repeat(100)}.png`);
  },
);

test(
  'the bytes go where the person says, and nowhere after "Cancel" or for a picture that is none',
  { tags: ['security'] },
  async () => {
    const target = join(folder, 'mine.csv');
    const chooseTarget = vi.fn(() => Promise.resolve<string | null>(target));
    await expect(saveExport({ chooseTarget }, { kind: 'csv', name: 'Way', bytes })).resolves.toBe(
      true,
    );
    expect(chooseTarget).toHaveBeenCalledWith('Way.csv', 'csv');
    expect(new Uint8Array(readFileSync(target))).toEqual(bytes);

    await expect(
      saveExport({ chooseTarget }, { kind: 'png', name: 'Way', bytes }),
    ).rejects.toThrow();
    await expect(
      saveExport({ chooseTarget }, { kind: 'svg', name: 'Way', bytes }),
    ).rejects.toThrow();
    chooseTarget.mockResolvedValue(null);
    await expect(saveExport({ chooseTarget }, { kind: 'csv', name: 'B', bytes })).resolves.toBe(
      false,
    );
    expect(readdirSync(folder)).toEqual(['mine.csv']);

    // What cannot take its place leaves nothing beside it, and what was there stays.
    const taken = join(folder, 'taken.csv');
    mkdirSync(join(taken, 'inside'), { recursive: true });
    chooseTarget.mockResolvedValue(taken);
    await expect(saveExport({ chooseTarget }, { kind: 'csv', name: 'B', bytes })).rejects.toThrow();
    expect(readdirSync(folder)).toEqual(['mine.csv', 'taken.csv']);
  },
);
