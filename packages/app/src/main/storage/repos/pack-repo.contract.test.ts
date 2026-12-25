import { utimesSync } from 'node:fs';
import { join } from 'node:path';
import {
  catalogueSources,
  utmFromGeodetic,
  type ExtentE7,
  type PackDetail,
} from '@miltiadis/domain';
import { checkPackCatalogueContract, createMemoryPackCatalogue } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import { foldText } from '../../../common/text-fold.ts';
import { listedFiles } from '../../packs/listed-files.ts';
import { addGrid, packShelf } from '../../packs/pack-folder.testing.ts';
import { NOW_MS, openLibrary } from '../library.testing.ts';
import { temporaryCatalogue } from '../temp-folder.ts';
import { createSqlPackCatalogue } from './pack-repo.ts';

/** A box of two hundredths of a degree with its south-west corner `east` such widths along. */
const box = (east: number): ExtentE7 => ({
  minLonE7: 200_000_000 + east * 200_000,
  minLatE7: 370_000_000,
  maxLonE7: 200_200_000 + east * 200_000,
  maxLatE7: 370_200_000,
});

/** A frame of 512 m near the middle of `extent`: a manifest's box must hold its frame. */
function frameIn(extent: ExtentE7) {
  const middle = utmFromGeodetic({
    latDeg: (extent.minLatE7 + extent.maxLatE7) / 2e7,
    lonDeg: (extent.minLonE7 + extent.maxLonE7) / 2e7,
  });
  if (!middle.ok) throw new Error(middle.error.code);
  const { zone, eastingM, northingM } = middle.value;
  return {
    utmZone: zone,
    hemisphere: 'N' as const,
    originEastingM: Math.floor(eastingM / 512) * 512,
    originNorthingM: Math.floor(northingM / 512) * 512,
    widthM: 512,
    heightM: 512,
  };
}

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
        const plain = shelf.pack(`maps/${folder}`, {
          manifest: {
            id: `pack-${folder}`,
            name,
            frame: frameIn(box(east)),
            extentE7: box(east),
          },
        });
        // The first pack has heights for analysis too.
        const written = index === 0 ? addGrid(plain) : plain;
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
          bytes: listedFiles(manifest).reduce((sum, layer) => sum + layer.bytes, 0),
          extent: manifest.extentE7,
          isOverview: false,
          status: 'ok',
          modifiedAtMs: seconds * 1000,
          layers: listedFiles(manifest).map((layer) => ({
            key: layer.key,
            format: layer.format,
            cellMm: layer.cellMm,
            path: layer.path,
            bytes: layer.bytes,
            contentHash: layer.contentHash,
          })),
          sources: catalogueSources(manifest.sources),
        };
      });
      const library = openLibrary(catalogue.folder);
      await library.call('library.add', { path: join(shelf.root, 'maps'), nowMs: NOW_MS });
      await library.idle();

      const facts = 'SELECT vertical_error_mm, acquired_on FROM terrain_layer WHERE layer_key = ?';
      expect(library.driver.prepare<[string], unknown>(facts).all('grid.elevation')).toEqual([
        { vertical_error_mm: 500, acquired_on: '2020-05-01' },
      ]);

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
