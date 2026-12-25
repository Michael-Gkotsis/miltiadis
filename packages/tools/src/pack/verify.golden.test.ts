/**
 * The golden of `pack verify`: the hashes of the committed fixture pack, computed again, and the
 * command line over it. No GDAL is needed: reading a pack back is our own code and the `pmtiles` reader.
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { verifyPack } from '@miltiadis/packs';
import { runPack } from './cli.ts';
import { FIXTURE_PACK } from './golden-update.ts';

const FIXTURE = resolve(import.meta.dirname, '../../../..', FIXTURE_PACK);

/** A way to spoil a copy of the fixture, and what `verify` then has to say. */
type Spoil = readonly [label: string, spoil: (pack: string) => void, found: RegExp];

interface Listed {
  contentHash: string;
  layers: { key: string; tileCount: number }[];
}

function manifestEdit(change: (manifest: Listed) => void) {
  return (pack: string): void => {
    const file = join(pack, 'manifest.json');
    const manifest = JSON.parse(readFileSync(file, 'utf8')) as Listed;
    change(manifest);
    writeFileSync(file, JSON.stringify(manifest));
  };
}

const SPOILS: readonly Spoil[] = [
  [
    'one byte of a tile',
    (pack) => {
      const file = join(pack, 'elevation.pmtiles');
      const bytes = readFileSync(file);
      const at = bytes.length - 30;
      bytes[at] = (bytes[at] ?? 0) ^ 1;
      writeFileSync(file, bytes);
    },
    /^elevation: /,
  ],
  [
    'one byte of the vector tiles',
    (pack) => {
      const file = join(pack, 'contours.pmtiles');
      const bytes = readFileSync(file);
      const at = bytes.length - 30;
      bytes[at] = (bytes[at] ?? 0) ^ 1;
      writeFileSync(file, bytes);
    },
    /^contours: /,
  ],
  [
    'one byte of a height for analysis',
    (pack) => {
      const file = join(pack, 'grid', 'elevation.tgs');
      const bytes = readFileSync(file);
      const at = bytes.length - 100;
      bytes[at] = (bytes[at] ?? 0) ^ 1;
      writeFileSync(file, bytes);
    },
    /^grid elevation: grid\/elevation\.tgs cannot be read: grid\.invalid/,
  ],
  [
    'a missing archive',
    (pack) => {
      rmSync(join(pack, 'basemap.pmtiles'));
    },
    /^basemap: basemap\.pmtiles is not there$/,
  ],
  [
    'another content hash of the pack',
    manifestEdit((manifest) => {
      manifest.contentHash = '0'.repeat(64);
    }),
    /^pack: contentHash /,
  ],
  [
    'another tile count',
    manifestEdit((manifest) => {
      for (const layer of manifest.layers) layer.tileCount += 1;
    }),
    /^basemap: tileCount /,
  ],
  [
    'no manifest',
    (pack) => {
      rmSync(join(pack, 'manifest.json'));
    },
    /^manifest\.json: not there$/,
  ],
];

test(
  'the committed fixture pack verifies, a changed one does not, and the command line says which',
  // Slow: it reads every tile of the pack once for each way of spoiling it.
  { tags: ['format', 'slow'], timeout: 60_000 },
  async () => {
    const good = await verifyPack(FIXTURE);
    expect([good.problems, good.warnings]).toEqual([[], []]);
    expect(good.manifest?.fictional).toBe(true);
    expect(good.manifest?.layers.map((layer) => layer.key)).toEqual([
      'basemap',
      'contours',
      'elevation',
    ]);

    const folder = mkdtempSync(join(tmpdir(), 'verify-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    for (const [index, [label, spoil, found]] of SPOILS.entries()) {
      const pack = join(folder, `${String(index)}.tpack`);
      cpSync(FIXTURE, pack, { recursive: true });
      spoil(pack);
      const { problems } = await verifyPack(pack);
      expect.soft(problems[0], label).toMatch(found);
    }

    // Exit status of M1 plan 7: 0 done, 1 a check failed, 2 wrong arguments or configuration.
    const config = join(folder, 'bad.json');
    writeFileSync(config, '{}');
    const commands: readonly (readonly [string[], number])[] = [
      [['verify', FIXTURE], 0],
      [['verify', join(folder, String(SPOILS.length - 1) + '.tpack')], 1],
      [['info', FIXTURE], 0],
      [['info', folder], 1],
      [['build', '--config', config, '--out', join(folder, 'out')], 2],
      [['build', '--config', join(folder, 'absent.json'), '--out', folder], 2],
      [['build', '--nonsense'], 2],
      [['synth-inputs', '--out', folder], 2],
      [['publish'], 2],
    ];
    for (const [args, status] of commands) {
      expect.soft((await runPack(args)).status, args.join(' ')).toBe(status);
    }
  },
);
