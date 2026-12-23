import { utimesSync } from 'node:fs';
import { join } from 'node:path';
import type { ExtentE7, PackDetail } from '@miltiadis/domain';
import { checkPackCatalogueContract, createMemoryPackCatalogue } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import { foldText } from '../../../common/text-fold.ts';
import { packShelf } from '../../packs/pack-folder.testing.ts';
import { NOW_MS, openLibrary } from '../library.testing.ts';
import { temporaryCatalogue } from '../temp-folder.ts';
import { createSqlPackCatalogue } from './pack-repo.ts';

/** A box of one hundredth of a degree with its south-west corner `east` hundredths along. */
const box = (east: number): ExtentE7 => ({
  minLonE7: 200_000_000 + east * 100_000,
  minLatE7: 370_000_000,
  maxLonE7: 200_100_000 + east * 100_000,
  maxLatE7: 370_100_000,
});

/**
 * The packs of the suite, as `[folder, name, box, time of the manifest in seconds]`, in the order
 * of the folders, which is the order of their ids. Two names fold alike and two times are equal;
 * two boxes share an edge.
 */
const PACKS = [
  ['a', 'Βήτα', 0, 1_700_000_300],
  ['b', 'alpha', 1, 1_700_000_100],
  ['c', 'Άλφα', 5, 1_700_000_300],
  ['d', 'Alphá', 9, 1_700_000_200],
  ['e', 'αλφάδι', 9, 1_700_000_400],
] as const;

// slow: it writes pack folders and a database file.
test(
  'the SQL and the in-memory catalogue meet the PackCatalogue port contract',
  { tags: ['format', 'slow'] },
  async () => {
    const shelf = packShelf();
    const catalogue = temporaryCatalogue();
    try {
      const held = PACKS.map(([folder, name, east, seconds], index): PackDetail => {
        const written = shelf.pack(`maps/${folder}`, {
          manifest: { id: `pack-${folder}`, name, extentE7: box(east) },
        });
        utimesSync(join(written.folder, 'manifest.json'), seconds, seconds);
        const { manifest } = written;
        return {
          item: index + 1,
          uid: manifest.id,
          name,
          contentHash: manifest.contentHash,
          utmZone: manifest.frame.utmZone,
          finestCellMm: manifest.resolution.finestCellMm,
          verticalDatum: manifest.verticalDatum,
          licence: manifest.licence,
          bytes: manifest.layers.reduce((sum, layer) => sum + layer.bytes, 0),
          extent: manifest.extentE7,
          status: 'ok',
          modifiedAtMs: seconds * 1000,
          layers: manifest.layers.map((layer) => ({
            key: layer.key,
            format: 'pmtiles',
            cellMm: layer.sourceCellMm,
            path: layer.path,
            bytes: layer.bytes,
            contentHash: layer.contentHash,
          })),
          sources: manifest.sources,
        };
      });
      const library = openLibrary(catalogue.folder);
      await library.call('library.add', { path: join(shelf.root, 'maps'), nowMs: NOW_MS });
      await library.idle();

      const sql = createSqlPackCatalogue(library.driver, { validateRows: true });
      expect(await checkPackCatalogueContract(sql, held, foldText)).toEqual([]);
      const memory = createMemoryPackCatalogue(held, foldText);
      expect(await checkPackCatalogueContract(memory, held, foldText)).toEqual([]);
      library.close();
    } finally {
      shelf.remove();
      catalogue.remove();
    }
  },
);
