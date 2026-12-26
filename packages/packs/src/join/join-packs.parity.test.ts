/**
 * Two packs joined into one, cell for cell and pixel for pixel those of its parts, or of two zones and made again
 * from their files, with a real GDAL. Skipped, with a note, where no GDAL is installed.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import {
  geodeticFromGridMm,
  packFrameOf,
  parseTerrainPatch,
  type PackManifest,
} from '@miltiadis/domain';
import { PMTiles } from 'pmtiles';
import { expect, onTestFinished, test } from 'vitest';
import { inspectFile, type InspectedFile } from '../from-files/inspect.ts';
import { makePack, sourceTextOf, type PackWishes } from '../from-files/make-pack.ts';
import { gdalBin } from '../gdal/gdal-bin.testing.ts';
import { createProcessRunner } from '../gdal/process-runner.ts';
import { dumpGrid } from '../grid/read-layer.ts';
import { makePatch } from '../patch/make-patch.ts';
import { NodeFileSource } from '../pmtiles/node-file-source.ts';
import { tileRange } from '../raster/mercator.ts';
import { verifyPack } from '../verify.ts';
import { joinPacks, type JoinedPack } from './join-packs.ts';
import { estimateJoin } from './look.ts';
import { boxesOf, SquareMask } from './value-boxes.ts';

/** A raster of 2 m cells in UTM zone 34, as ENVI: `cols` by `rows` from the north-west corner. */
function writeUtm(
  path: string,
  [west, north, cols, rows]: readonly [number, number, number, number],
  bands: readonly (Uint8Array | Float32Array)[],
): string {
  const place = ['UTM', 1, 1, west, north, 2, 2, 34, 'North', 'WGS-84'].join(', ');
  const header = ['ENVI', `samples = ${String(cols)}`, `lines = ${String(rows)}`];
  header.push(`bands = ${String(bands.length)}`, 'interleave = bsq', 'byte order = 0');
  header.push(`data type = ${bands[0] instanceof Uint8Array ? '1' : '4'}`);
  header.push(`map info = {${place}}`, '');
  writeFileSync(path.replace(/bin$/, 'hdr'), header.join('\n'));
  writeFileSync(path, Buffer.concat(bands.map((band) => new Uint8Array(band.buffer))));
  return path;
}

/** The tiles of the photo of a pack in the box of `within`, by `z/x/y`, at the deepest zoom. */
async function photoTiles(folder: string, within: PackManifest): Promise<Map<string, Buffer>> {
  const source = await NodeFileSource.open(join(folder, 'imagery.pmtiles'));
  onTestFinished(() => source.close());
  const archive = new PMTiles(source);
  const { maxZoom: z } = await archive.getHeader();
  const { minX, maxX, minY, maxY } = tileRange(within.extentE7, z);
  const found = new Map<string, Buffer>();
  for (let x = minX; x <= maxX; x += 1) {
    for (let y = minY; y <= maxY; y += 1) {
      const tile = await archive.getZxy(z, x, y);
      if (tile !== undefined) found.set([z, x, y].join('/'), Buffer.from(tile.data));
    }
  }
  return found;
}

const DATUM = 'EPSG:5716';
/** Rough ground in whole centimetres, by the place of a cell. */
const heightCm = (east: number, north: number): number =>
  ((east * 31 + north * 17) % 4001) + 10_000;
const JOINED = [23.965, 37.999, 23.98, 38.004] as const;
/** What the ground of the eastern pack lies higher, so that every height says which pack it is of. */
const STEP_CM = 5000;

test(
  'packs of one zone join without a changed height or photo pixel, and what was added to them comes along',
  { tags: ['format', 'slow'], timeout: 60_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const folder = mkdtempSync(join(tmpdir(), 'join-packs-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    const runner = createProcessRunner({ binDir, env: process.env });
    const scratch = (name: string): string => {
      const made = join(folder, 'work', name);
      mkdirSync(made, { recursive: true });
      return made;
    };
    const inspected = async (raw: string): Promise<InspectedFile> => {
      const path = raw.replace(/bin$/, 'tif');
      // The system by its number, as files have it: that of ENVI is only like it, and the cells would be moved.
      const crs = ['-s_srs', 'EPSG:32634', '-t_srs', 'EPSG:32634'];
      const made = await runner.run('gdalwarp', ['-q', ...crs, raw, path]);
      if (!made.ok) throw made.error;
      return inspectFile(
        { path, shownName: basename(path) },
        { runner, workDir: scratch(`inspect-${basename(raw)}`) },
      );
    };

    /** Ground and photo of 3 by 1.6 km; the pack is the part of them in `box`. */
    const [fromEast, fromNorth, cols, rows] = [759_000, 4_211_400, 1500, 800] as const;
    const pack = async (
      name: string,
      box: PackWishes['box'],
      stepAt: (east: number) => number,
      more: PackWishes['files'] = [],
    ) => {
      const step = stepAt(fromEast);
      const ground = Float32Array.from({ length: cols * rows }, (_, i) => {
        const [x, y] = [i % cols, Math.floor(i / cols)];
        const east = fromEast + x * 2;
        return (heightCm(east, fromNorth - (y + 1) * 2) + stepAt(east)) / 100;
      });
      const colours = [3, 5, 7].map((times) =>
        Uint8Array.from({ length: cols * rows }, (_, i) => ((i * times) >> 3) + step),
      );
      const place = [fromEast, fromNorth, cols, rows] as const;
      const files = [
        await inspected(writeUtm(join(folder, `${name}-ground.bin`), place, [ground])),
        await inspected(writeUtm(join(folder, `${name}-photo.bin`), place, colours)),
      ];
      const outDir = join(folder, `${name}.tpack`);
      const built = await makePack(
        {
          name,
          box,
          quality: 'exact',
          verticalDatum: DATUM,
          verticalErrorMm: step === 0 ? 100 : 300,
          verticalErrorBasis: 'declared-by-user',
          builtOn: '2026-12-25',
          files: [...files.map((file) => ({ file, source: sourceTextOf(file) })), ...more],
        },
        { runner, workDir: scratch(name), outDir },
      );
      if (!built.ok) throw built.error;
      return { folder: outDir, manifest: built.value.manifest, patches: [] };
    };
    // A survey says for all of the eastern pack that something stands there 5 m high. In the western one it took in
    // only the west, and a house nobody measured stands beside it.
    const survey = async (name: string, columns: number, step: number) => {
      const top = Float32Array.from({ length: columns * rows }, (_, i) => {
        const [x, y] = [i % columns, Math.floor(i / columns)];
        return (heightCm(fromEast + x * 2, fromNorth - (y + 1) * 2) + step) / 100 + 5;
      });
      const raw = join(folder, `${name}.bin`);
      const file = await inspected(writeUtm(raw, [fromEast, fromNorth, columns, rows], [top]));
      return { file, source: sourceTextOf(file), role: 'surface' as const };
    };
    const [lon, lat] = [23.968, 38.001];
    const corners = [
      [lon, lat],
      [lon + 0.0004, lat],
      [lon + 0.0004, lat + 0.0003],
      [lon, lat + 0.0003],
      [lon, lat],
    ];
    const geometry = { type: 'Polygon', coordinates: [corners] };
    const house = { type: 'Feature', properties: { building: 'yes', height: 8 }, geometry };
    const path = join(folder, 'house.geojson');
    writeFileSync(path, JSON.stringify({ type: 'FeatureCollection', features: [house] }));
    const outline = await inspectFile(
      { path, shownName: 'house' },
      { runner, workDir: scratch('house') },
    );
    const partly = [
      await survey('partly', 700, 0),
      { file: outline, source: sourceTextOf(outline) },
    ];
    const [left, right] = await Promise.all([
      pack('left', [23.963, 37.998, 23.972, 38.005], () => 0, partly),
      pack('right', [23.971, 37.998, 23.982, 38.005], () => STEP_CM, [
        await survey('all', cols, STEP_CM),
      ]),
    ]);

    // Better heights that were added to the eastern pack: 100 m square, all at 77 m.
    const flat = new Float32Array(50 * 50).fill(77);
    const hill = await inspected(
      writeUtm(join(folder, 'hill.bin'), [761_500, 4_210_300, 50, 50], [flat]),
    );
    if (hill.kind !== 'heights') throw new Error('no heights');
    const patchDir = join(folder, 'patches', 'p0001');
    const patch = await makePatch(
      right.folder,
      {
        patchId: 'p0001',
        name: 'Hill',
        source: sourceTextOf(hill),
        acquiredOn: null,
        verticalDatum: DATUM,
        verticalErrorMm: 200,
        verticalErrorBasis: 'declared-by-user',
        files: [hill],
      },
      { runner, workDir: scratch('patch'), outDir: patchDir },
    );
    if (!patch.ok) throw patch.error;

    const outDir = join(folder, 'joined.tpack');
    // As if the ground of the eastern pack came from laser points that nobody sorted.
    const sources = right.manifest.sources.map((source) => ({
      ...source,
      isEstimate: source.id === 'elevation-1',
    }));
    // And as if it were flat, so that its contours begin with the finest lines.
    const layers = right.manifest.layers.map((layer) =>
      layer.key === 'contours' ? { ...layer, minZoom: 14 } : layer,
    );
    const patched: JoinedPack = {
      folder: right.folder,
      manifest: { ...right.manifest, sources, layers },
      patches: [{ folder: patchDir, patch: patch.value }],
    };
    const joined = await joinPacks(
      {
        name: 'Joined',
        box: JOINED,
        builtOn: '2026-12-25',
        packs: [left, patched],
      },
      { runner, workDir: scratch('join'), outDir },
    );
    if (!joined.ok) throw joined.error;
    const { manifest } = joined.value;
    expect((await verifyPack(outDir)).problems).toEqual([]);
    expect(manifest.quality).toBe('exact');
    expect(manifest.layers.find(({ key }) => key === 'contours')?.minZoom).toBe(13);
    expect(manifest.joinedFrom.map(({ name }) => name)).toEqual(['left', 'right']);
    const ground = manifest.sources.filter(({ id }) => id.startsWith('elevation'));
    expect(ground.map(({ title, isEstimate }) => [title, isEstimate])).toEqual([
      ['right-ground.tif', true],
      ['left-ground.tif', false],
    ]);
    // Nothing was changed, so the error is the larger of the two and no more.
    expect(manifest.analysisGrid?.layers[0]?.verticalErrorMm).toBe(300);

    // What a survey measured counts before a pack whose survey left gaps, also where that one lies on top; what it
    // only estimates stays. Where the lower ground of the western pack counts, the survey lies 55 m above it.
    const above = new Map<string, number>();
    const eastM = right.manifest.frame.originEastingM - manifest.frame.originEastingM;
    for (let tile = 0; tile * 1024 < manifest.frame.widthM; tile += 1) {
      const lines = await dumpGrid(join(outDir, 'grid', 'surface.tgs'), `1/${String(tile)}/0`);
      for (const line of lines) {
        line.split(' ').forEach((quarters, col) => {
          if (quarters === '-') return;
          const side = (tile * 512 + col) * 2 < eastM ? 'west' : 'east';
          const key = `${side} ${quarters}`;
          above.set(key, (above.get(key) ?? 0) + 1);
        });
      }
    }
    expect([...above.keys()].sort()).toEqual([
      'east 20',
      'east 220',
      'west 0',
      'west 20',
      'west 32',
    ]);
    expect(manifest.analysisGrid?.objects).toMatchObject({ withHeight: 1 });

    // Surveys of two corners do not take in what lies between them.
    const corner = new SquareMask(100, 100);
    for (const at of [3, 4, 97]) corner.add(at, at);
    expect(boxesOf(corner)).toEqual([
      [0, 0, 8, 8],
      [96, 96, 100, 100],
    ]);

    // The first pack counts where both have ground.
    const [own, edgeM] = [
      manifest.frame,
      left.manifest.frame.originEastingM + left.manifest.frame.widthM,
    ];
    const wrong: string[] = [];
    const seen = new Set<number>();
    const cellsX = own.widthM / 2;
    for (let tile = 0; tile * 512 < cellsX; tile += 1) {
      const lines = await dumpGrid(join(outDir, 'grid', 'elevation.tgs'), `1/${String(tile)}/0`);
      lines.forEach((line, fromTop) => {
        const y = own.originNorthingM + (511 - fromTop) * 2;
        line.split(' ').forEach((cm, col) => {
          if (cm === '-') return;
          const x = own.originEastingM + (tile * 512 + col) * 2;
          const step = x < edgeM ? 0 : STEP_CM;
          seen.add(step);
          if (Number(cm) !== heightCm(x, y) + step) wrong.push(`${String(x)} ${String(y)} ${cm}`);
        });
      });
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    expect([...seen]).toEqual([0, STEP_CM]);
    // The same ground in one pack from the start: every tile at every level is the same, byte for byte, and so is
    // every sight line, slope and profile that is worked out from them. Only the joined one says that its heights
    // come from several sources.
    const woodsOnly = async () => {
      // Woods come along too where no pack has the outline of a building.
      const trees = new Float32Array(400 * 200).fill(9);
      const raw = writeUtm(join(folder, 'woods.bin'), [760_400, 4_210_600, 400, 200], [trees]);
      const file = await inspected(raw);
      const wood = { file, source: sourceTextOf(file), role: 'canopy' as const };
      const small = [23.966, 38.0, 23.969, 38.002] as const;
      const woods = await pack('woods', small, () => -STEP_CM, [wood]);
      const joinedAs = async (name: string, packs: readonly JoinedPack[]) => {
        const outDir = join(folder, `${name}.tpack`);
        const made = await joinPacks(
          { name, box: small, builtOn: '2026-12-25', packs },
          { runner, workDir: scratch(`join-${name}`), outDir },
        );
        if (!made.ok) throw made.error;
        return { outDir, sources: made.value.manifest.sources };
      };
      const [alone, withLeft] = await Promise.all([
        joinedAs('woods-alone', [woods]),
        joinedAs('woods-first', [woods, left]),
      ]);
      const lines = await dumpGrid(join(withLeft.outDir, 'grid', 'surface.tgs'), '1/0/0');
      const quarters = lines.flatMap((line) => line.split(' ').filter((cell) => cell !== '-'));
      // The same surface as the map in 3D shows it, in metres.
      const surface = join(folder, 'work', 'join-woods-first', 'steps', 'dem_surface.tif');
      const info = await runner.run('gdalinfo', ['-json', '-stats', surface]);
      if (!info.ok) throw info.error;
      const { bands } = JSON.parse(info.value.stdout) as { bands: { maximum: number }[] };
      return {
        highestM: bands[0]?.maximum ?? NaN,
        estimated: alone.sources.filter(({ isEstimate }) => isEstimate).map(({ id }) => id),
        onLowerGround: new Set(quarters),
      };
    };
    /** Whether a pack of laser points calls its ground an estimate, by whether nobody sorted the points. */
    const pointGround = async (isEstimate: boolean) => {
      const name = `points-${String(isEstimate)}`;
      const path = resolve(import.meta.dirname, '../../fixtures/slope.laz');
      const file = await inspectFile(
        { path, shownName: 'slope.laz' },
        { runner, workDir: scratch(`inspect-${name}`) },
      );
      if (file.kind !== 'heights' || file.points === undefined) throw new Error('no points');
      const read = { ...file, points: { ...file.points, isEstimate } };
      const built = await makePack(
        {
          ...{ name, box: file.box, quality: 'exact', builtOn: '2026-12-25' },
          ...{ verticalDatum: DATUM, verticalErrorMm: 300 },
          verticalErrorBasis: 'declared-by-user',
          files: [{ file: read, source: sourceTextOf(read) }],
        },
        { runner, workDir: scratch(name), outDir: join(folder, `${name}.tpack`) },
      );
      if (!built.ok) throw built.error;
      return built.value.manifest.sources.find(({ id }) => id === 'elevation-1')?.isEstimate;
    };
    expect(await Promise.all([true, false].map(pointGround))).toEqual([true, false]);
    const [whole, { estimated, onLowerGround, highestM }] = await Promise.all([
      pack('whole', JOINED, (east) => (east < edgeM ? 0 : STEP_CM)),
      woodsOnly(),
    ]);
    expect(estimated).toEqual(['canopy']);
    // The survey of the western pack has gaps, and its ground lies 50 m above that of the woods, which counts here.
    // That is no obstacle: what stands there is as high as in its own pack.
    expect(onLowerGround).toEqual(new Set(['0', '20', '32']));
    // The ground of the woods lies from 50 to 90 m, and the house is 8 m high.
    expect(highestM).toBeGreaterThan(91);
    expect(highestM).toBeLessThan(98.1);
    const gridOf = async (of: string): Promise<readonly string[]> => {
      const file = join(of, 'grid', 'elevation.tgs');
      const [, ...tiles] = await dumpGrid(file);
      const cells = tiles.flatMap((line) => /^value (\S+):/.exec(line)?.[1] ?? []);
      const heights = await Promise.all(cells.map((tile) => dumpGrid(file, tile)));
      return [...tiles.map((line) => line.replace(' mixedSources', '')), ...heights.flat()];
    };
    expect(await gridOf(outDir)).toEqual(await gridOf(whole.folder));

    // The window says beforehand what happens: cells that a much larger pack has no room for are not copied.
    const { analysisGrid } = left.manifest;
    if (analysisGrid === null) throw new Error('a pack with heights has a grid');
    const fine: JoinedPack = {
      ...left,
      manifest: {
        ...left.manifest,
        analysisGrid: { ...analysisGrid, frame: { ...analysisGrid.frame, cellMm: 500 } },
      },
    };
    expect(estimateJoin([left], JOINED)?.heights).toBe('copied');
    expect(estimateJoin([fine], [23.2, 37.6, 24.2, 38.4])?.heights).toBe('converted');

    // A photo tile that lies in one pack keeps its bytes; at the border every pixel is that of one of the two.
    const [ours, west, east] = [
      await photoTiles(outDir, manifest),
      await photoTiles(left.folder, manifest),
      await photoTiles(right.folder, manifest),
    ];
    const pixels = async (bytes: Buffer | undefined): Promise<Uint32Array> => {
      if (bytes === undefined) return new Uint32Array(256 * 256);
      const [from, to] = [join(folder, 'tile.webp'), join(folder, 'tile.bin')];
      writeFileSync(from, bytes);
      const made = await runner.run('gdal', [
        ...[
          'raster',
          'pipeline',
          '--quiet',
          '!',
          'read',
          from,
          '!',
          'select',
          '--band',
          '1,2,3,mask',
        ],
        ...['!', 'write', '--overwrite', '--of', 'ENVI', '--co', 'INTERLEAVE=BIP', to],
      ]);
      if (!made.ok) throw made.error;
      return new Uint32Array(new Uint8Array(readFileSync(to)).buffer);
    };
    let [copied, mixed] = [0, 0];
    for (const [at, bytes] of ours) {
      if ([west, east].some((tiles) => tiles.get(at)?.equals(bytes))) {
        copied += 1;
        continue;
      }
      const [made, a, b] = [
        await pixels(bytes),
        await pixels(west.get(at)),
        await pixels(east.get(at)),
      ];
      // Beyond the frames of both packs nothing is drawn.
      const drawn = [...made.keys()].filter((i) => (made[i] ?? 0) >>> 24 !== 0);
      expect(drawn.filter((i) => made[i] !== a[i] && made[i] !== b[i])).toEqual([]);
      const isOfBoth = drawn.some((i) => made[i] !== a[i]) && drawn.some((i) => made[i] !== b[i]);
      if (isOfBoth && drawn.length === made.length) mixed += 1;
    }
    expect(copied).toBeGreaterThan(3);
    expect(mixed).toBeGreaterThan(0);

    const brought = join(outDir, 'patches', 'p0001');
    const read = parseTerrainPatch(readFileSync(join(brought, 'patch.json')));
    if (!read.ok) throw read.error;
    expect(read.value.source.verticalErrorMm).toBe(200);
    const level = String(read.value.layers[0]?.nativeLevel);
    const heights = (await dumpGrid(join(brought, 'elevation.tgs')))
      .filter((line) => line.startsWith(`value ${level}/`))
      .map((line) => line.split(/[:,]/)[1]?.trim());
    expect(new Set(heights)).toEqual(new Set(['7700 to 7700']));
  },
);

const HOUSE_LAT = 38;
/** Smooth and gentle hills: at the edge of a file, where a cell has no neighbour, a steep one is read less well. */
const hillsM = (latDeg: number, lonDeg: number): number =>
  300 + 3 * Math.sin(lonDeg * 1800) + 2 * Math.cos(latDeg * 2200);

test(
  'packs of two zones are made again from their files, also those whose system was said, or brought into one zone within the error that is stated',
  { tags: ['format', 'slow'], timeout: 60_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const folder = mkdtempSync(join(tmpdir(), 'join-zones-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    const runner = createProcessRunner({ binDir, env: process.env });
    const at = new Float64Array(2);

    /** Ground of 1.9 by 2 km in cells of 10 m from the east of a zone, in a file that does not name the zone. */
    const pack = async (utmZone: 34 | 35, west: number, box: PackWishes['box']) => {
      const name = `zone-${String(utmZone)}`;
      const [cols, rows, south] = [190, 200, 4_209_600];
      const frame = packFrameOf({
        frame: {
          ...{ utmZone, hemisphere: 'N', originEastingM: west, originNorthingM: south },
          ...{ widthM: cols * 10, heightM: rows * 10 },
        },
      });
      const lines = [`ncols ${String(cols)}`, `nrows ${String(rows)}`, `xllcorner ${String(west)}`];
      lines.push(`yllcorner ${String(south)}`, 'cellsize 10');
      for (let row = rows - 1; row >= 0; row -= 1) {
        const heights = Array.from({ length: cols }, (_, col) => {
          geodeticFromGridMm(frame, col * 10_000 + 5000, row * 10_000 + 5000, at);
          return hillsM(at[0] ?? 0, at[1] ?? 0).toFixed(3);
        });
        lines.push(heights.join(' '));
      }
      const path = join(folder, `${name}.asc`);
      writeFileSync(path, `${lines.join('\n')}\n`);
      const seen = join(folder, `${name}-seen`);
      mkdirSync(seen);
      const said = { crs: `EPSG:326${String(utmZone)}`, shapes: null };
      const file = await inspectFile(
        { path, shownName: basename(path) },
        { runner, workDir: seen },
        said,
      );
      // A house in the middle, 8 m high, whose height nobody measured.
      const houses = join(folder, `${name}-houses.geojson`);
      const [lon, lat] = [(box[0] + box[2]) / 2, HOUSE_LAT];
      const ring = [
        [lon, lat],
        [lon + 0.0008, lat],
        [lon + 0.0008, lat + 0.0006],
        [lon, lat + 0.0006],
        [lon, lat],
      ];
      const geometry = { type: 'Polygon', coordinates: [ring] };
      const feature = { type: 'Feature', properties: { building: 'yes', height: 8 }, geometry };
      writeFileSync(houses, JSON.stringify({ type: 'FeatureCollection', features: [feature] }));
      const outlines = await inspectFile(
        { path: houses, shownName: basename(houses) },
        { runner, workDir: seen },
      );
      const outDir = join(folder, `${name}.tpack`);
      const built = await makePack(
        {
          ...{ name, box, quality: 'exact', verticalDatum: DATUM, builtOn: '2026-12-25' },
          ...{ verticalErrorMm: 300, verticalErrorBasis: 'declared-by-user', isKeepingFiles: true },
          files: [file, outlines].map((each) => ({ file: each, source: sourceTextOf(each) })),
        },
        { runner, workDir: join(folder, `${name}-work`), outDir },
      );
      if (!built.ok) throw built.error;
      return { folder: outDir, manifest: built.value.manifest, patches: [] };
    };
    const packs: readonly JoinedPack[] = await Promise.all([
      pack(34, 761_800, [23.988, 37.997, 24.0005, 38.003]),
      pack(35, 236_400, [23.9995, 37.997, 24.012, 38.003]),
    ]);
    const box = [23.99, 37.998, 24.01, 38.002] as const;

    /** The joined pack, and by how much its heights are off the hills at most, in millimetres. */
    const joined = async (name: string, from: readonly JoinedPack[]) => {
      const outDir = join(folder, `${name}.tpack`);
      const made = await joinPacks(
        { name, box, builtOn: '2026-12-25', packs: from },
        { runner, workDir: join(folder, `${name}-work`), outDir },
      );
      if (!made.ok) throw made.error;
      const { manifest } = made.value;
      const frame = packFrameOf(manifest);
      const layer = manifest.analysisGrid?.layers.find(({ key }) => key === 'elevation');
      const level = layer?.nativeLevel ?? 0;
      const cellMm = (manifest.analysisGrid?.frame.cellMm ?? 0) * 2 ** level;
      let [offMm, blank, count] = [0, 0, 0];
      /** Where the surface is higher than the ground: longitude, and quarter metres. */
      const above: (readonly [lon: number, quarters: number])[] = [];
      const across = Math.ceil((manifest.frame.widthM * 1000) / (cellMm * 512));
      for (let tile = 0; tile < across; tile += 1) {
        const lines = await dumpGrid(
          join(outDir, 'grid', 'elevation.tgs'),
          `${String(level)}/${String(tile)}/0`,
        );
        lines.forEach((line, fromTop) => {
          line.split(' ').forEach((cm, col) => {
            const [x, y] = [(tile * 512 + col + 0.5) * cellMm, (511.5 - fromTop) * cellMm];
            geodeticFromGridMm(frame, x, y, at);
            const [lat = 0, lon = 0] = at;
            if (lon < box[0] || lon > box[2] || lat < box[1] || lat > box[3]) return;
            count += 1;
            if (cm === '-') blank += 1;
            else offMm = Math.max(offMm, Math.abs(Number(cm) * 10 - hillsM(lat, lon) * 1000));
          });
        });
      }
      for (let tile = 0; tile < across; tile += 1) {
        const lines = await dumpGrid(
          join(outDir, 'grid', 'surface.tgs'),
          `${String(level)}/${String(tile)}/0`,
        );
        lines.forEach((line, fromTop) => {
          line.split(' ').forEach((quarters, col) => {
            if (quarters === '-' || quarters === '0') return;
            const [x, y] = [(tile * 512 + col + 0.5) * cellMm, (511.5 - fromTop) * cellMm];
            geodeticFromGridMm(frame, x, y, at);
            above.push([at[1] ?? 0, Number(quarters)]);
          });
        });
      }
      return { manifest, offMm, blank, count, above, errorMm: layer?.verticalErrorMm ?? 0 };
    };

    const without = packs.map((each) => ({
      ...each,
      manifest: { ...each.manifest, originals: [] },
    }));
    // The same file as something else in another pack: then the files do not say which of the two counts.
    const [first] = packs;
    if (first === undefined) throw new Error('two packs were made');
    const houses = first.manifest.originals.find(({ name }) => name === 'zone-34-houses.geojson');
    const sources = first.manifest.sources.map((source, i) => ({
      ...source,
      id: i === houses?.sourceIx ? 'canopy' : source.id,
    }));
    const other = { ...first, manifest: { ...first.manifest, sources } };
    const [again, converted, differing] = await Promise.all([
      joined('again', packs),
      joined('converted', without),
      joined('differing', [first, other]),
    ]);
    expect(differing.manifest.originals).toEqual([]);
    expect(again.manifest.originals.map(({ name }) => name).sort()).toEqual([
      'zone-34-houses.geojson',
      'zone-34.asc',
      'zone-35-houses.geojson',
      'zone-35.asc',
    ]);
    expect(again.count).toBeGreaterThan(5000);
    expect(again.blank).toBe(0);
    expect(again.offMm).toBeLessThan(again.errorMm);

    expect(converted.blank).toBe(0);
    // More than either part states, and the heights lie within it.
    expect(converted.errorMm).toBeGreaterThan(300);
    expect(converted.offMm).toBeLessThan(converted.errorMm);
    // Houses whose heights nobody measured stay what they are: as high as in their pack, on the map as blocks, and
    // named as estimates, without an error that somebody could take for a measured one.
    for (const { manifest, above } of [again, converted]) {
      const heights = above.map(([, quarters]) => quarters);
      expect(Math.max(...heights)).toBe(32);
      expect(above.some(([lon]) => lon < 24)).toBe(true);
      expect(above.some(([lon]) => lon > 24)).toBe(true);
      expect(manifest.analysisGrid?.objects).toMatchObject({ withHeight: 2, typicalMm: 8000 });
      const surface = manifest.analysisGrid?.layers.find(({ key }) => key === 'surface');
      expect(surface?.verticalErrorMm).toBeNull();
      expect(surface?.sourceIxs.map((ix) => manifest.sources[ix]?.isEstimate)).toEqual([true]);
      expect(manifest.layers.find(({ key }) => key === 'objects')?.vectorLayers).toEqual([
        'buildings',
      ]);
      // The ground is worth no more than it was, though a house needs smaller cells.
      expect(manifest.resolution.finestCellMm).toBe(10_000);
    }
    expect([packs, without].map((from) => estimateJoin(from, box)?.heights)).toEqual([
      'from-files',
      'converted',
    ]);
  },
);
