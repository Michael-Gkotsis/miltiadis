import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { checkGdalFiles } from './gdal-files.ts';

test(
  'a changed, missing or added GDAL file is found, and another GEOS is allowed',
  { tags: ['security'] },
  async () => {
    const folder = mkdtempSync(join(tmpdir(), 'gdal-files-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    mkdirSync(join(folder, 'data'));
    const files = { gdalwarp: 'a', 'libgdal.so.39': 'b', 'libgeos_c.so.1': 'c', 'data/x.csv': 'd' };
    for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, name), text);
    const digest = (text: string): string => createHash('sha256').update(text).digest('hex');
    const list = JSON.stringify(
      Object.fromEntries(Object.entries(files).map(([name, text]) => [name, digest(text)])),
    );
    expect(await checkGdalFiles(folder, list)).toBe(true);

    writeFileSync(join(folder, 'libgeos_c.so.1'), 'the build of a user');
    expect(await checkGdalFiles(folder, list)).toBe(true);
    writeFileSync(join(folder, 'libgdal.so.39'), 'swapped');
    expect(await checkGdalFiles(folder, list)).toBe(false);
    writeFileSync(join(folder, 'libgdal.so.39'), 'b');
    writeFileSync(join(folder, 'libpng.so'), 'one more, which a program might load');
    expect(await checkGdalFiles(folder, list)).toBe(false);
    rmSync(join(folder, 'libpng.so'));
    rmSync(join(folder, 'libgeos_c.so.1'));
    expect(await checkGdalFiles(folder, list)).toBe(false);
    expect(await checkGdalFiles(join(folder, 'nowhere'), list)).toBe(false);
  },
);
