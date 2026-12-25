/**
 * The steps with a real GDAL: what the recorded tests cannot show. It is skipped, with a note, where no
 * GDAL is installed.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { GRID_TILE_CELLS } from '@miltiadis/domain';
import { PMTiles } from 'pmtiles';
import { expect, onTestFinished, test } from 'vitest';
import { NodeFileSource } from './pmtiles/node-file-source.ts';
import { parsePackBuildConfig } from './config.ts';
import { createProcessRunner } from './gdal/process-runner.ts';
import { GridFile } from './grid/grid-file.ts';
import { builtGridKernels } from './grid/read-layer.ts';
import { buildGrid, buildPack } from './pipeline.ts';
import { basemap } from './steps/basemap.ts';
import { blocks } from './steps/blocks.ts';
import { contours } from './steps/contours.ts';
import { demUtm } from './steps/dem-utm.ts';
import type { PackFraming } from './steps/frame.ts';
import { validate } from './steps/validate.ts';
import { aBuildConfig } from './testing.ts';

/** The GDAL of `MILTIADIS_GDAL_BIN`, or else the pinned one of `ci/gdal.sh` when it is installed. */
function gdalBin(): string | undefined {
  const named = process.env['MILTIADIS_GDAL_BIN'];
  if (named !== undefined) return named;
  const script = resolve(import.meta.dirname, '../../..', 'ci/gdal.sh');
  const pinned = spawnSync('bash', [script, 'bin'], { encoding: 'utf8' });
  return pinned.status === 0 ? pinned.stdout.trim() : undefined;
}

/** A frame in zone 34 around 24 E 38 N, and its box in WGS 84. */
const framing: PackFraming = {
  frame: {
    utmZone: 34,
    hemisphere: 'N',
    originEastingM: 762_880,
    originNorthingM: 4_209_664,
    widthM: 1536,
    heightM: 1536,
  },
  extentE7: {
    minLonE7: 239_936_961,
    minLatE7: 379_961_191,
    maxLonE7: 240_117_320,
    maxLatE7: 380_103_904,
  },
  grid: { maxScaleErrorPpm: 0, convergence: { c0: 0, cE: 0, cN: 0, maxFitError: 0 } },
};

/** A hill on a slope from 100 m, and features that reach beyond the frame. */
function writeInputs(folder: string): void {
  const [west, south, cell, columns, rows] = [23.98, 37.98, 0.0002, 250, 200];
  const heights = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (__, column) => {
      const hill = Math.exp(-((column - 100) ** 2 + (row - 90) ** 2) / 400);
      return (100 + column * 0.4 + 150 * hill).toFixed(2);
    }).join(' '),
  );
  const header = `ncols ${String(columns)}\nnrows ${String(rows)}\nxllcorner ${String(west)}\nyllcorner ${String(south)}\ncellsize ${String(cell)}\n`;
  writeFileSync(join(folder, 'dem.asc'), header + heights.join('\n'));
  writeFileSync(
    join(folder, 'dem.prj'),
    'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["Degree",0.0174532925199433]]',
  );
  const feature = (properties: object, type: string, coordinates: unknown) => ({
    type: 'Feature',
    properties,
    geometry: { type, coordinates },
  });
  const lake = [
    [23.9, 37.9],
    [23.996, 37.9],
    [23.996, 38.1],
    [23.9, 38.1],
    [23.9, 37.9],
  ];
  const features = [
    feature({ highway: 'track' }, 'LineString', [
      [23.9, 38.002],
      [24.1, 38.004],
    ]),
    feature({ natural: 'water' }, 'Polygon', [lake]),
  ];
  writeFileSync(
    join(folder, 'osm.geojson'),
    JSON.stringify({ type: 'FeatureCollection', features }),
  );
}

/** A grey ramp of 8 m pixels in UTM zone 34 over the middle of the frame, as an ENVI raster. */
function writeImagery(folder: string): void {
  const side = 100;
  const pixels = Uint8Array.from({ length: 3 * side * side }, (_, i) => i % 251);
  writeFileSync(join(folder, 'imagery.bin'), pixels);
  const header = [
    'ENVI',
    `samples = ${String(side)}`,
    `lines = ${String(side)}`,
    'bands = 3',
    'data type = 1',
    'interleave = bsq',
    'byte order = 0',
    'map info = {UTM, 1, 1, 763250, 4210800, 8, 8, 34, North, WGS-84}',
    '',
  ];
  writeFileSync(join(folder, 'imagery.hdr'), header.join('\n'));
}

async function describe(path: string) {
  const source = await NodeFileSource.open(path);
  onTestFinished(() => source.close());
  const archive = new PMTiles(source);
  const header = await archive.getHeader();
  const metadata = (await archive.getMetadata()) as { vector_layers: { id: string }[] };
  return { header, layers: metadata.vector_layers.map((layer) => layer.id).sort() };
}

test(
  'a real GDAL writes both vector archives, clipped to the pack, with the same bytes twice',
  // Slow: it runs GDAL itself, a few seconds.
  { tags: ['format', 'slow'], timeout: 120_000 },
  async (context) => {
    const binDir = gdalBin();
    context.skip(binDir === undefined, 'no GDAL: run `bash ci/gdal.sh install`');
    const folder = mkdtempSync(join(tmpdir(), 'gdal-build-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    writeInputs(folder);
    const written = aBuildConfig();
    const text = JSON.stringify({
      ...written,
      elevation: [{ ...written.elevation[0], path: 'dem.asc' }],
    });
    const config = parsePackBuildConfig(text, folder);
    if (!config.ok) throw config.error;
    const runner = createProcessRunner({ binDir: binDir ?? '', env: process.env });

    const validated = await validate(config.value, runner);
    if (!validated.ok) throw validated.error;
    // A geographic raster of 0.0002 degrees: 17.6 m east by 22 m north.
    expect(validated.value.finestCellMm / 1000).toBeCloseTo(17.6, 0);
    expect(validated.value.isVectorLonLat).toBe(true);

    const build = async (name: string) => {
      const [work, out] = [join(folder, name, 'work'), join(folder, name, 'pack')];
      for (const made of [work, out]) mkdirSync(made, { recursive: true });
      const dem = await demUtm(config.value, validated.value, framing.frame, runner, work);
      if (!dem.ok) throw dem.error;
      const lines = await contours(config.value, dem.value, runner, work, out);
      if (!lines.ok || lines.value === null) throw new Error('no contours');
      const map = await basemap(config.value, validated.value, framing, runner, work, out);
      if (!map.ok) throw map.error;
      return [map.value.path, lines.value.path] as const;
    };
    const [map, lines] = await build('first');
    const again = await build('second');
    expect(readFileSync(again[0]).equals(readFileSync(map))).toBe(true);
    expect(readFileSync(again[1]).equals(readFileSync(lines))).toBe(true);

    const basemapArchive = await describe(map);
    expect(basemapArchive.layers).toEqual(['boundary', 'road', 'water']);
    expect([basemapArchive.header.minZoom, basemapArchive.header.maxZoom]).toEqual([8, 15]);
    // The road and the lake go on far beyond the pack; the archive does not.
    expect(basemapArchive.header.minLon).toBeGreaterThan(23.99);
    expect(basemapArchive.header.maxLon).toBeLessThan(24.02);
    const contourArchive = await describe(lines);
    expect(contourArchive.layers).toEqual(['contour_100', 'contour_25', 'contour_5']);
    expect([contourArchive.header.minZoom, contourArchive.header.maxZoom]).toEqual([11, 15]);
  },
);

test(
  'a hole in the elevation is filled for display only, and imagery is cut and packed in tile order',
  // Slow: it builds a whole pack with a real GDAL.
  { tags: ['format', 'slow'], timeout: 120_000 },
  async (context) => {
    const binDir = gdalBin();
    context.skip(binDir === undefined, 'no GDAL: run `bash ci/gdal.sh install`');
    const folder = mkdtempSync(join(tmpdir(), 'gdal-holes-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    writeInputs(folder);
    writeImagery(folder);
    // A block of cells without data inside the frame.
    const dem = readFileSync(join(folder, 'dem.asc'), 'utf8').split('\n');
    const [rows, header] = [dem.slice(5), [...dem.slice(0, 5), 'NODATA_value -9999']];
    for (let row = 90; row < 110; row += 1) {
      const cells = (rows[row] ?? '').split(' ');
      rows[row] = cells.map((cell, i) => (i >= 90 && i < 110 ? '-9999' : cell)).join(' ');
    }
    writeFileSync(join(folder, 'dem.asc'), [...header, ...rows].join('\n'));
    const written = aBuildConfig();
    const source = { title: 'Ramp', licence: 'CC0-1.0', attribution: 'Synthetic data' };
    const config = parsePackBuildConfig(
      JSON.stringify({
        ...written,
        extent: { minLon: 23.996, minLat: 37.998, maxLon: 24.004, maxLat: 38.004 },
        elevation: [{ ...written.elevation[0], path: 'dem.asc' }],
        imagery: { ...source, path: 'imagery.bin', format: 'png' },
      }),
      folder,
    );
    if (!config.ok) throw config.error;
    const runner = createProcessRunner({ binDir: binDir ?? '', env: process.env });
    const out = join(folder, 'pack');
    const built = await buildPack(config.value, {
      runner,
      workDir: join(folder, 'work'),
      outDir: out,
    });
    // A build ends with `verify`, which has read every tile of every archive back.
    if (!built.ok) throw built.error;

    const [, , heights, pictures] = built.value.manifest.layers;
    expect([heights?.key, heights?.noDataFilled]).toEqual(['elevation', true]);
    expect(pictures).toMatchObject({
      key: 'imagery',
      encoding: 'png',
      tileSizePx: 256,
      sourceCellMm: 8000,
      // 8 m pixels of the source: at zoom 14 a pixel would be 7.5 m, finer than it.
      minZoom: 8,
      maxZoom: 13,
    });
    // The working raster, which M2 reads numbers from, keeps its hole.
    const info = await runner.run('gdalinfo', ['-json', '-stats', built.value.dem.path]);
    expect(info.ok && info.value.stdout).toMatch(/"STATISTICS_VALID_PERCENT":"(?!100")/);
  },
);

/** The corner of the synthetic town: that of the frame that the builder makes of its extent. */
const TOWN = { west: 762_880, south: 4_209_664, cellM: 4, sideM: 1536 } as const;

/** Cells of the town, from its south-west corner: the first column and row, and how many. */
type Block = readonly [col: number, row: number, cols: number, rows: number];

/** Raw values of `size`-metre cells over the town as an ENVI raster; `at` gets the metres of the centre. */
function writeTownRaster(
  file: string,
  size: number,
  noData: number,
  at: (east: number, north: number) => number,
): void {
  const side = TOWN.sideM / size;
  const values = Float32Array.from({ length: side * side }, (_, i) =>
    at(((i % side) + 0.5) * size, TOWN.sideM - (Math.floor(i / side) + 0.5) * size),
  );
  writeFileSync(`${file}.bin`, new Uint8Array(values.buffer));
  const header = [
    ...['ENVI', `samples = ${String(side)}`, `lines = ${String(side)}`, 'bands = 1'],
    ...['data type = 4', 'interleave = bsq', 'byte order = 0'],
    `data ignore value = ${String(noData)}`,
    `map info = {UTM, 1, 1, ${String(TOWN.west)}, ${String(TOWN.south + TOWN.sideM)}, ${String(size)}, ${String(size)}, 34, North, WGS-84}`,
  ];
  writeFileSync(`${file}.hdr`, `${header.join('\n')}\n`);
}

const isIn = ([col, row, cols, rows]: Block, east: number, north: number): boolean => {
  const [x, y] = [east / TOWN.cellM - col, north / TOWN.cellM - row];
  return x >= 0 && x < cols && y >= 0 && y < rows;
};

/** An outline over `block`, whose parts of a cell are parts of 4 m. */
const outline = ([col, row, cols, rows]: Block, known: object) => {
  const [west, south] = [TOWN.west + col * TOWN.cellM, TOWN.south + row * TOWN.cellM];
  const [east, north] = [west + cols * TOWN.cellM, south + rows * TOWN.cellM];
  const corners = [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ];
  const geometry = { type: 'Polygon', coordinates: [corners] };
  return { type: 'Feature', properties: { height: null, floors: null, ...known }, geometry };
};

/**
 * The grid of a made-up town on flat ground of 100 m in cells of 32 m, and how to read a cell of it in quarter
 * metres. With `isSurveyed` a surface was measured where nothing stands: over its western
 * half, or wholly.
 */
async function aTown(binDir: string, folder: string, isSurveyed: boolean | 'wholly') {
  writeTownRaster(join(folder, 'dem'), 32, -9999, () => 100);
  const woods: readonly (readonly [Block, number])[] = [
    [[60, 60, 4, 4], 5],
    [[70, 60, 4, 4], 2.5],
    // Lower than the building with the typical height, and higher.
    [[30, 10, 1, 3], 6],
    [[31, 10, 1, 3], 11],
  ];
  writeTownRaster(join(folder, 'chm'), 2, 255, (east, north) =>
    // The map of trees ends before the northern edge.
    north > 1400 ? 255 : (woods.find(([block]) => isIn(block, east, north))?.[1] ?? 0),
  );
  if (isSurveyed)
    writeTownRaster(join(folder, 'dsm'), 2, -9999, (east) =>
      isSurveyed === 'wholly' || east < 64 ? 100 : -9999,
    );
  const features = [
    outline([10, 10, 3, 3], { height: 12, floors: 9 }),
    outline([20, 10, 3, 3], { floors: 5 }),
    outline([30, 10, 3, 3], {}),
    // A quarter of each cell, and half of each.
    outline([40, 10, 0.25, 3], { height: 12 }),
    outline([45, 10, 0.5, 3], { height: 12 }),
    // Overlapping outlines, the higher one first, and one higher than the grid holds.
    outline([50, 10, 3, 3], { height: 20 }),
    outline([51, 10, 3, 3], { height: 6 }),
    outline([60, 10, 1, 2], { height: 100 }),
    // Outside the pack.
    outline([500, 10, 3, 3], { height: 12 }),
  ];
  const crs = { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::32634' } };
  writeFileSync(
    join(folder, 'town.geojson'),
    JSON.stringify({ type: 'FeatureCollection', crs, features }),
  );
  const written = aBuildConfig();
  const source = { title: 'Town', licence: 'CC0-1.0', attribution: 'Synthetic data' };
  const config = parsePackBuildConfig(
    JSON.stringify({
      ...written,
      elevation: [{ ...written.elevation[0], path: 'dem.bin' }],
      vector: { ...written.vector, path: 'town.geojson' },
      grid: {
        verticalErrorMm: 3000,
        verticalErrorBasis: 'declared-by-user',
        dsm: isSurveyed ? { ...source, path: 'dsm.bin' } : null,
        canopy: { ...source, path: 'chm.bin' },
        objects: {
          buildings: {
            ...source,
            path: 'town.geojson',
            sql: 'SELECT geometry, height, floors FROM town ORDER BY rowid',
          },
        },
      },
    }),
    folder,
  );
  if (!config.ok) throw config.error;
  const runner = createProcessRunner({ binDir, env: process.env });
  const outDir = join(folder, 'pack');
  const built = await buildGrid(config.value, { runner, workDir: join(folder, 'work'), outDir });
  if (!built.ok) throw built.error;
  const grid = built.value;
  if (grid === null) throw new Error('no grid');
  const kernels = await builtGridKernels();
  const reader = (key: string) => {
    const layer = grid.layers.find((made) => made.key === key);
    if (layer === undefined) throw new Error(`no ${key}`);
    const file = GridFile.open(layer.path);
    const cells = file.tile(0, kernels);
    file.close();
    return (col: number, row: number) => cells[row * GRID_TILE_CELLS + col];
  };
  /** The blocks of a layer: height, how it was found, and west, south, east and north in cells of 4 m. */
  const blocksOf = async (layer: string) => {
    if (grid.blocks === null) throw new Error('no blocks');
    const made = await blocks(grid.blocks, runner, join(folder, 'work'), outDir);
    if (!made.ok || made.value === null) throw new Error('no archive');
    const read = join(folder, `${layer}.geojson`);
    const run = await runner.run('ogr2ogr', [
      ...['-f', 'GeoJSON', '-t_srs', 'EPSG:32634', read, made.value.path, layer],
    ]);
    if (!run.ok) throw run.error;
    // SAFETY: GDAL wrote it, from an archive with these fields.
    const { features: found } = JSON.parse(readFileSync(read, 'utf8')) as {
      features: {
        properties: { height_m: number; basis?: string };
        geometry: { coordinates: unknown[] };
      }[];
    };
    return found
      .map(({ properties, geometry }) => {
        const flat = geometry.coordinates.flat(Infinity) as number[];
        const cells = (from: number, corner: number) =>
          flat.filter((_, i) => i % 2 === from).map((at) => (at - corner) / TOWN.cellM);
        const [xs, ys] = [cells(0, TOWN.west), cells(1, TOWN.south)];
        const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
        return [properties.height_m, properties.basis, ...box.map((at) => Math.round(at * 4) / 4)];
      })
      .sort((a, b) => Number(a[2]) - Number(b[2]));
  };
  return { grid, surface: reader('surface'), canopy: reader('canopy'), blocksOf };
}

/** A folder for one test, and the GDAL, without which the test is skipped. */
function townPlace(context: { skip: (condition: boolean, note: string) => void }) {
  const binDir = gdalBin();
  context.skip(binDir === undefined, 'no GDAL: run `bash ci/gdal.sh install`');
  const folder = mkdtempSync(join(tmpdir(), 'gdal-town-'));
  onTestFinished(() => {
    rmSync(folder, { recursive: true, force: true });
  });
  return [binDir ?? '', folder] as const;
}

test(
  'outlines and trees become blocks: the known height, floors, the typical height, the higher of two',
  // Slow: it runs GDAL itself, about a second.
  { tags: ['format', 'slow'], timeout: 60_000 },
  async (context) => {
    const { grid, surface, canopy, blocksOf } = await aTown(...townPlace(context), false);
    // Ground of 32 m is brought onto cells of 4 m, on which the houses stand.
    const cellsMm = grid.layers.map(({ key, nativeLevel }) => [
      key,
      grid.frame.cellMm << nativeLevel,
    ]);
    expect(cellsMm).toEqual([
      ['elevation', 4000],
      ['surface', 4000],
      ['canopy', 4000],
    ]);
    expect(grid.objects).toEqual({
      withHeight: 6,
      withFloors: 1,
      withTypical: 1,
      floorMm: 3000,
      typicalMm: 8000,
    });
    const row = (y: number, cols: readonly number[]) => cols.map((col) => surface(col, y));
    // Quarter metres: 12 m, five floors of 3 m; open ground beside them.
    expect(row(11, [9, 10, 12, 13, 20, 22])).toEqual([0, 48, 48, 0, 60, 60]);
    // The typical 8 m, but where trees of 6 m and 11 m stand, the higher counts.
    expect(row(11, [30, 31, 32])).toEqual([32, 44, 32]);
    expect([30, 31, 32].map((col) => canopy(col, 11))).toEqual([0, 44, 0]);
    // A quarter of a cell is no building, half of it is one.
    expect(row(11, [40, 45, 46])).toEqual([0, 48, 0]);
    expect(row(11, [50, 51, 52, 53])).toEqual([80, 80, 80, 24]);
    expect([surface(60, 11), grid.layers[1]?.saturatedCells]).toEqual([254, 2]);
    // Trees of 5 m are a wood, growth of 2.5 m is not; beyond the map of trees nothing is known of them.
    expect([surface(61, 61), canopy(61, 61), surface(71, 61), canopy(71, 61)]).toEqual([
      20, 20, 0, 0,
    ]);

    // For the map in 3D: every outline as it is, and woods in shapes of 8 m, their heights in steps of 4 m.
    expect(await blocksOf('buildings')).toEqual([
      [12, 'withHeight', 10, 10, 13, 13],
      [15, 'withFloors', 20, 10, 23, 13],
      [8, 'withTypical', 30, 10, 33, 13],
      [12, 'withHeight', 40, 10, 40.25, 13],
      [12, 'withHeight', 45, 10, 45.5, 13],
      [20, 'withHeight', 50, 10, 53, 13],
      [6, 'withHeight', 51, 10, 54, 13],
      [63.5, 'withHeight', 60, 10, 61, 12],
    ]);
    expect(await blocksOf('woods')).toEqual([
      [12, undefined, 30, 10, 32, 12],
      [4, undefined, 60, 60, 64, 64],
    ]);
  },
);

test(
  'where a surface was measured no estimate is used, up to the last cell of the survey',
  // Slow: it runs GDAL itself, about a second.
  { tags: ['format', 'slow'], timeout: 60_000 },
  async (context) => {
    const { grid, surface } = await aTown(...townPlace(context), true);
    // The survey ends at 64 m, between column 15 and 16, and found nothing where an outline stands.
    expect([10, 12, 20, 30].map((col) => surface(col, 11))).toEqual([0, 0, 60, 32]);
    // The survey raises the map itself: a block on it would show each house twice.
    expect(grid.blocks).toBeNull();
    expect(grid.layers.map(({ key, sourceIxs }) => [key, sourceIxs])).toEqual([
      ['elevation', [0]],
      // The survey, the outlines and the trees.
      ['surface', [2, 4, 3]],
      ['canopy', [3]],
    ]);
    // Without a gap in the survey nothing is estimated, so nothing is called an estimate.
    const whole = await aTown(...townPlace(context), 'wholly');
    expect([whole.surface(20, 11), whole.grid.objects]).toEqual([0, null]);
  },
);
