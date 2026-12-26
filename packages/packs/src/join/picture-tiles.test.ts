import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import type { GdalRunner } from '../gdal/runner.ts';
import { laidTogether } from './picture-tiles.ts';

test(
  'a tile that is no picture, or that names other files, never reaches GDAL',
  { tags: ['security'] },
  async () => {
    const workDir = mkdtempSync(join(tmpdir(), 'picture-tiles-'));
    onTestFinished(() => {
      rmSync(workDir, { recursive: true, force: true });
    });
    let runs = 0;
    const runner = {
      run: () => {
        runs += 1;
        return Promise.reject(new Error('GDAL was asked'));
      },
    } as unknown as GdalRunner;
    const list = '<VRTDataset rasterXSize="256"><SourceFilename>/etc/x.tif</SourceFilename>';
    /** A WebP picture by its first bytes, with the length `more` off what it says. */
    const webp = (content: string, more = 0): string => {
      const length = Buffer.alloc(4);
      length.writeUInt32LE(content.length + 8 + more);
      return `RIFF${length.toString('latin1')}WEBPVP8 ${content}`;
    };
    const product = '<Table_of_Contents><frame_path>../../x</frame_path>';
    const hostile = [
      webp(product),
      ...[webp(list), `\u0089PNG\r\n\u001a\n${'\0'.repeat(17)}\u0002${list}`],
      `\u00ff\u00d8\u00ff\u00c0\0\u0011\u0008\0\0\0\0\u0003${list}`,
      // Not the signature or the length of what it seems to be.
      ...[`xPNG${'\0'.repeat(21)}\u0002`, webp('some bytes', 40), '', 'RIFF'],
    ];
    for (const text of hostile) {
      const part = {
        bytes: Buffer.from(text, 'latin1'),
        depth: 0,
        place: [0, 0],
        areas: null,
      } as const;
      await expect
        .soft(laidTogether([[part]], { format: 'webp', isExact: true }, runner, workDir))
        .rejects.toMatchObject({ code: 'pack.input-invalid' });
    }
    expect(runs).toBe(0);
  },
);
