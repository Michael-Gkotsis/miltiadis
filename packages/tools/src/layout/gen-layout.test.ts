import { resolve } from 'node:path';
import { layoutFaults, TERRAIN_LAYOUT } from '@miltiadis/domain/layout';
import { expect, test } from 'vitest';
import { layoutHashOf, staleLayoutFiles } from './gen-layout.ts';

test(
  'the committed layout constants and format page are what the generator writes, and a layout that overlaps or misaligns is refused',
  { tags: ['format'] },
  () => {
    expect(staleLayoutFiles(resolve(import.meta.dirname, '../../../..'))).toEqual([]);

    const [first, second] = TERRAIN_LAYOUT.parts;
    if (first === undefined || second === undefined) throw new Error('the layout has no parts');
    const parts = [first, { ...second, at: 0 }, { ...second, name: 'lost', region: 'nowhere' }];
    const records = TERRAIN_LAYOUT.records.map((record) =>
      record.name === 'BlockEntry' ? { ...record, bytes: 20 } : record,
    );
    const faults = layoutFaults({ ...TERRAIN_LAYOUT, parts, records });
    expect(faults).toEqual([
      'BlockEntry has 16 bytes of fields, not 20',
      `${second.name} overlaps the part before it`,
      'lost is in the unknown region nowhere',
    ]);
    // A text for people does not change the hash; an offset does.
    const renamed = { ...TERRAIN_LAYOUT, parts: [{ ...first, doc: 'x' }] };
    const kept = { ...TERRAIN_LAYOUT, parts: [first] };
    expect(layoutHashOf(renamed)).toBe(layoutHashOf(kept));
    expect(layoutHashOf(TERRAIN_LAYOUT)).not.toBe(layoutHashOf(kept));
  },
);
