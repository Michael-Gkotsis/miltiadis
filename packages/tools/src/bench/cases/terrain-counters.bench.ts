/**
 * The exact sizes of two outputs on the fixture pack (M1 plan 5.1; PERF-MSR-03): the tiles that its
 * archives hold, and the vertices of the MGRS grid over its box.
 *
 * @remarks
 * Owns: reading the committed pack and counting.
 * Does not own: building the pack (`../../pack/`) or the grid lines (`@miltiadis/domain`).
 * Runs in: Node 24 and 26 only.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { referenceGridLines, type MgrsGridBuffers } from '@miltiadis/domain';
import { PMTiles } from 'pmtiles';
import { NodeFileSource } from '../../pmtiles/node-file-source.ts';
import type { CounterCase } from '../registry.ts';

const PACK = fileURLToPath(
  new URL('../../../../app/e2e/fixtures/packs/fixture-tiny.tpack', import.meta.url),
);
/** The zoom of the view whose grid is counted: the lines are 100 m apart. */
const ZOOM = 15;

interface Manifest {
  readonly extentE7: Record<'minLatE7' | 'maxLatE7' | 'minLonE7' | 'maxLonE7', number>;
  readonly layers: readonly { readonly key: string; readonly path: string }[];
}

const manifest = (): Manifest =>
  // SAFETY: the committed manifest, which the builder's golden tests hold to its schema.
  JSON.parse(readFileSync(join(PACK, 'manifest.json'), 'utf8')) as Manifest;

/** The tiles that each archive's header says it holds, by layer. */
async function tilesByLayer(): Promise<Record<string, number>> {
  const found: Record<string, number> = {};
  for (const { key, path } of manifest().layers) {
    const source = await NodeFileSource.open(join(PACK, path));
    try {
      found[key] = (await new PMTiles(source).getHeader()).numAddressedTiles;
    } finally {
      await source.close();
    }
  }
  return found;
}

const tiles: CounterCase<{ byLayer: Record<string, number>; total: number }> = {
  kind: 'counter',
  id: 'pack.fixture.tiles',
  budgetIds: ['pack.fixture.tiles'],
  runtime: 'node',
  kernelSet: 'none',
  unit: 'tiles',
  expectedChecksum: null,
  setup: async () => ({ byLayer: await tilesByLayer(), total: 0 }),
  run(state) {
    state.total = Object.values(state.byLayer).reduce((sum, count) => sum + count, 0);
    return state.total;
  },
  // The first counter is the value.
  counters: ({ total, byLayer }) => ({ total, ...byLayer }),
};

interface Grid {
  readonly buffers: MgrsGridBuffers;
  counts: ReturnType<typeof referenceGridLines> | null;
}

const vertices: CounterCase<Grid> = {
  kind: 'counter',
  id: 'geo.mgrs-grid.fixture-view.vertices',
  budgetIds: ['geo.mgrs-grid.fixture-view.vertices'],
  runtime: 'node',
  kernelSet: 'none',
  unit: 'vertices',
  expectedChecksum: null,
  setup: () =>
    Promise.resolve({
      buffers: { coords: new Float64Array(0), lineStart: new Uint32Array(0), labels: [] },
      counts: null,
    }),
  run(state) {
    const { minLatE7, maxLatE7, minLonE7, maxLonE7 } = manifest().extentE7;
    const view = {
      west: minLonE7 / 1e7,
      south: minLatE7 / 1e7,
      east: maxLonE7 / 1e7,
      north: maxLatE7 / 1e7,
    };
    state.counts = referenceGridLines('wgs84-mgrs', view, ZOOM, state.buffers);
    return state.counts.vertices;
  },
  counters: ({ counts }) => ({
    vertices: counts?.vertices ?? 0,
    lines: counts?.lines ?? 0,
    spacingM: counts?.levelM ?? 0,
  }),
};

export const terrainCounterCases = [tiles, vertices];
