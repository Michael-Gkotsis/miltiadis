/**
 * The golden of the pack builder (M1 plan 10.3): the fixture pack built twice from its synthetic
 * inputs, with a real GDAL. It is skipped, with a note, where no GDAL is installed.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { PackManifest } from '@miltiadis/domain';
import { expect, onTestFinished, test } from 'vitest';
import {
  buildFixture,
  filesBelow,
  FIXTURE_LANDMARKS,
  FIXTURE_PACK,
  gdalBin,
} from './golden-update.ts';

const ROOT = resolve(import.meta.dirname, '../../../..');

const manifestOf = (folder: string): PackManifest =>
  JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')) as PackManifest;

test(
  'building the fixture pack twice gives the same files, and the content of the committed one',
  // Slow: it runs GDAL itself, twice over the whole pack.
  { tags: ['determinism', 'slow'], timeout: 300_000 },
  async (context) => {
    const binDir = gdalBin(ROOT);
    context.skip(binDir === undefined, 'no GDAL: run `bash ci/gdal.sh install`');
    const folder = mkdtempSync(join(tmpdir(), 'golden-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    const [first, second] = [join(folder, 'first'), join(folder, 'second')];
    await buildFixture(binDir ?? '', join(folder, 'a'), first);
    await buildFixture(binDir ?? '', join(folder, 'b'), second);

    const files = filesBelow(first);
    expect(filesBelow(second)).toEqual(files);
    for (const file of files) {
      const same = readFileSync(join(second, file)).equals(readFileSync(join(first, file)));
      expect.soft(same, `${file}: same bytes twice`).toBe(true);
    }

    // Another GDAL may cut its tiles in another way; the committed pack is that of the pinned one.
    const committed = manifestOf(join(ROOT, FIXTURE_PACK));
    const built = manifestOf(first);
    if (built.builder.gdal !== committed.builder.gdal) return;
    expect(built.contentHash).toBe(committed.contentHash);
    expect(built.inputsHash).toBe(committed.inputsHash);
    const layers = ({ layers: all }: PackManifest) =>
      all.map(({ key, contentHash, tileCount }) => ({ key, contentHash, tileCount }));
    expect(layers(built)).toEqual(layers(committed));
    expect(readFileSync(join(folder, 'a/inputs/landmarks.json'), 'utf8')).toBe(
      readFileSync(join(ROOT, FIXTURE_LANDMARKS), 'utf8'),
    );
  },
);
