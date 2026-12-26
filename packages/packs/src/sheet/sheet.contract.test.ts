/**
 * Map sheets with a real GDAL: read, cut, placed and cut into map tiles. Skipped, with a note, where no GDAL
 * is installed.
 */
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';
import { geodeticFromGrid, sheetGrid, utmZone, type MapSheet } from '@miltiadis/domain';
import { encodeDirectory, PM_HEADER_BYTES } from '@miltiadis/domain/pmtiles';
import { PMTiles } from 'pmtiles';
import { expect, onTestFinished, test } from 'vitest';
import { gdalBin } from '../gdal/gdal-bin.testing.ts';
import { createProcessRunner } from '../gdal/process-runner.ts';
import type { GdalProgram } from '../gdal/runner.ts';
import { NodeFileSource } from '../pmtiles/node-file-source.ts';
import { zlibDeflate } from '../pmtiles/zlib-deflate.ts';
import { encodePng } from '../raster/png.ts';
import { buildSheet, type BuiltSheet, type SheetWishes } from './build-sheet.ts';
import { gatherSheet } from './gather-sheet.ts';
import { readSheet, writeSheetView, type SheetPicture } from './read-sheet.ts';

type Pair = readonly [number, number];

const [WIDTH, HEIGHT] = [600, 480];
/** The pixel of zoom 15, which a set of tiles must have. */
const ZOOM_15 = ['-tr', '4.777314267823516', '4.777314267823516'];
/** The parallels of a pack around the sheet, which lies at 37.9 degrees north. */
const NEAR = { minLatE7: 375_000_000, maxLatE7: 385_000_000 };
const GOES_ON = new AbortController().signal;
/** The middles of the red squares on the sheet, 9 pixels wide. */
const MARKS: readonly Pair[] = [
  [40.5, 40.5],
  [560.5, 40.5],
  [40.5, 440.5],
  [560.5, 440.5],
  [300.5, 60.5],
  [80.5, 240.5],
  [420.5, 300.5],
  [200.5, 330.5],
];

/** A white sheet with the red marks and a pale grey field in its middle. */
async function drawSheet(path: string): Promise<void> {
  const rgb = new Uint8Array(WIDTH * HEIGHT * 3).fill(255);
  const fill = ([x, y]: Pair, half: number, colour: readonly number[]): void => {
    for (let row = Math.floor(y) - half; row <= Math.floor(y) + half; row += 1) {
      for (let col = Math.floor(x) - half; col <= Math.floor(x) + half; col += 1) {
        rgb.set(colour, (row * WIDTH + col) * 3);
      }
    }
  };
  fill([300, 200], 30, [128, 128, 128]);
  for (const mark of MARKS) fill(mark, 4, [255, 0, 0]);
  writeFileSync(path, await encodePng({ width: WIDTH, height: HEIGHT, rgb }, zlibDeflate));
}

interface Rgba {
  readonly at: (x: number, y: number) => readonly number[];
}

function bench(binDir: string) {
  const folder = mkdtempSync(join(tmpdir(), 'sheet-'));
  onTestFinished(() => {
    rmSync(folder, { recursive: true, force: true });
  });
  const runner = createProcessRunner({ binDir, env: process.env });
  const path = (name: string): string => join(folder, name);
  const gdal = async (program: GdalProgram, ...args: string[]): Promise<void> => {
    const run = await runner.run(program, args);
    if (!run.ok) throw run.error;
  };
  return {
    folder,
    path,
    gdal,
    runner,
    read: async (name: string, format: Exclude<MapSheet['file']['format'], 'pdf'>) => {
      const read = await readSheet(path(name), format, runner, folder);
      if (!read.ok) throw read.error;
      return read.value;
    },
    build: async (picture: SheetPicture, wishes: Partial<SheetWishes>): Promise<BuiltSheet> => {
      const built = await buildSheet(
        picture,
        {
          placed: { by: 'file', crs: '' },
          margin: null,
          isWhiteClear: false,
          isSouth: false,
          isLossless: true,
          ...wishes,
        },
        path('sheet.pmtiles'),
        runner,
        folder,
      );
      if (!built.ok) throw built.error;
      return built.value;
    },
    /** The last zoom of the archive as one picture with places in degrees. */
    tilesAt: async (zoom: number): Promise<(lon: number, lat: number) => Promise<[Rgba, Pair]>> => {
      const source = await NodeFileSource.open(path('sheet.pmtiles'));
      onTestFinished(() => source.close());
      const archive = new PMTiles(source);
      const seen = new Map<string, Rgba>();
      return async (lon, lat) => {
        const count = 256 * 2 ** zoom;
        const px = ((lon + 180) / 360) * count;
        const py = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * count;
        const [x, y] = [Math.floor(px / 256), Math.floor(py / 256)];
        const key = `${String(x)}-${String(y)}`;
        let tile = seen.get(key);
        if (tile === undefined) {
          const found = await archive.getZxy(zoom, x, y);
          let raw = Buffer.alloc(256 * 256 * 4);
          if (found !== undefined) {
            writeFileSync(path('tile.webp'), new Uint8Array(found.data));
            await gdal(
              'gdal',
              ...[
                'raster',
                'convert',
                '-q',
                '--overwrite',
                '--of',
                'ENVI',
                '--co',
                'INTERLEAVE=BIP',
              ],
              ...[path('tile.webp'), path('tile.raw')],
            );
            raw = readFileSync(path('tile.raw'));
          }
          // A tile without a clear pixel has no fourth band.
          const bands = raw.length / 65_536;
          tile = {
            at: (col, row) => {
              const start = (row * 256 + col) * bands;
              return [...raw.subarray(start, start + bands), 255].slice(0, 4);
            },
          };
          seen.set(key, tile);
        }
        return [tile, [px - x * 256, py - y * 256]];
      };
    },
  };
}

const placedBy = (
  grid: 'wgs84-utm' | 'ed50-utm' | 'ggrs87-tm87',
  paper: 'flat' | 'angled' | 'bent',
  toGrid: (place: Pair) => Pair,
): Extract<MapSheet['placed'], { by: 'points' }> => ({
  by: 'points',
  grid,
  utmZone: grid === 'ggrs87-tm87' ? null : 34,
  paper,
  offMm: 0,
  points: MARKS.map((mark, i) => {
    const [e, n] = toGrid(mark);
    return {
      id: i + 1,
      at: { xMilli: mark[0] * 1000, yMilli: mark[1] * 1000 },
      isUsed: true,
      east: Math.round(e * 1000),
      north: Math.round(n * 1000),
    };
  }),
});

test(
  'a sheet lands on its place, whatever its grid and whatever its paper went through',
  { tags: ['format', 'slow'], timeout: 30_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const turned = ([x, y]: Pair): Pair => [740_000 + 5 * x + 0.4 * y, 4_210_000 + 0.4 * x - 5 * y];
    const cases = [
      ['wgs84-utm', 'flat', turned],
      [
        'ed50-utm',
        'angled',
        ([x, y]: Pair): Pair => {
          const depth = 1 + x / 6000 + y / 9000;
          return [740_000 + (5 * x) / depth, 4_210_000 - (5 * y) / depth];
        },
      ],
      [
        'ggrs87-tm87',
        'bent',
        ([x, y]: Pair): Pair => [
          470_000 + 5 * x + (x * y) / 20_000,
          4_200_000 - 5 * y + (x * x) / 30_000,
        ],
      ],
    ] as const;
    for (const [grid, paper, toGrid] of cases) {
      const { path, read, build, tilesAt } = bench(binDir);
      await drawSheet(path('drawn.png'));
      const picture = await read('drawn.png', 'png');
      const built = await build(picture, { placed: placedBy(grid, paper, toGrid) });
      expect(built.pixelMm).toBeGreaterThan(3500);
      expect(built.pixelMm).toBeLessThan(5100);
      const tiles = await tilesAt(built.maxZoom);
      const system = sheetGrid(grid, grid === 'ggrs87-tm87' ? null : utmZone(34));
      const out = new Float64Array(2);
      let seen = 0;
      for (const mark of MARKS) {
        geodeticFromGrid(system, ...toGrid(mark), out);
        const [lat = 0, lon = 0] = out;
        const [tile, [x, y]] = await tiles(lon, lat);
        if (Math.min(x, y) < 12 || Math.max(x, y) > 243) continue;
        // The middle of the red around the place where it should be.
        let [sum, across, down] = [0, 0, 0];
        for (let row = Math.floor(y) - 11; row <= Math.floor(y) + 11; row += 1) {
          for (let col = Math.floor(x) - 11; col <= Math.floor(x) + 11; col += 1) {
            const [, green = 0, , alpha = 0] = tile.at(col, row);
            const red = alpha === 255 ? 255 - green : 0;
            [sum, across, down] = [sum + red, across + red * (col + 0.5), down + red * (row + 0.5)];
          }
        }
        seen += 1;
        expect
          .soft(Math.hypot(across / sum - x, down / sum - y), `${grid} ${paper}`)
          .toBeLessThan(0.4);
      }
      expect(seen).toBeGreaterThan(3);
    }
  },
);

test(
  'the margin is cut away and white is see-through, while a pale colour stays',
  { tags: ['format', 'slow'], timeout: 30_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const { path, folder, gdal, read, build, tilesAt, runner } = bench(binDir);
    await drawSheet(path('drawn.png'));
    const picture = await read('drawn.png', 'png');
    const toGrid = ([x, y]: Pair): Pair => [740_000 + 5 * x, 4_210_000 - 5 * y];
    const corner = (x: number, y: number) => ({ xMilli: x * 1000, yMilli: y * 1000 });
    const margin = [corner(100, 100), corner(500, 100), corner(500, 400), corner(100, 400)];
    const placed = placedBy('wgs84-utm', 'flat', toGrid);
    const built = await build(picture, { placed, margin, isWhiteClear: true });
    const tiles = await tilesAt(built.maxZoom);
    const colourAt = async (place: Pair): Promise<readonly number[]> => {
      const out = new Float64Array(2);
      geodeticFromGrid(sheetGrid('wgs84-utm', utmZone(34)), ...toGrid(place), out);
      const [tile, [x, y]] = await tiles(out[1] ?? 0, out[0] ?? 0);
      return tile.at(Math.floor(x), Math.floor(y));
    };
    expect((await colourAt([40.5, 40.5]))[3], 'outside the margin').toBe(0);
    expect((await colourAt([150, 150]))[3], 'white').toBe(0);
    expect(await colourAt([300, 200])).toEqual([128, 128, 128, 255]);
    expect(await colourAt([420.5, 300.5])).toEqual([255, 0, 0, 255]);

    // As a scanner saves it with 16 bits: the same colours, and white paper stays white.
    const larger = ['--input-min', '0', '--input-max', '255', '--output-max', '65535'];
    await gdal(
      'gdal',
      ...['raster', 'pipeline', '-q', 'read', path('drawn.png'), '!', 'set-type', '--ot', 'UInt16'],
      ...['!', 'scale', ...larger, '--output-min', '0', '!', 'write', path('deep.tif')],
    );
    const deep = await read('deep.tif', 'tiff');
    const raw = path('deep.raw');
    const byPixel = ['--of', 'ENVI', '--co', 'INTERLEAVE=BIP'];
    await gdal('gdal', 'raster', 'convert', '-q', ...byPixel, deep.parts[0]?.path ?? '', raw);
    const colours = readFileSync(raw);
    const bandsAt = (x: number, y: number) => [
      ...colours.subarray((y * WIDTH + x) * 3, (y * WIDTH + x + 1) * 3),
    ];
    expect([bandsAt(5, 5), bandsAt(300, 200)]).toEqual([
      [255, 255, 255],
      [128, 128, 128],
    ]);

    const last = await writeSheetView(picture, path('view'), runner, folder);
    expect(last).toEqual({ ok: true, value: 1 });
    expect(readFileSync(path('view/0/0/0.webp')).subarray(8, 12).toString()).toBe('WEBP');
  },
);

test(
  'a file that knows where it lies is placed by itself, a set of tiles among them, and a world file gives points',
  { tags: ['format', 'slow'], timeout: 30_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const { path, folder, runner, gdal, read, build, tilesAt } = bench(binDir);
    await drawSheet(path('drawn.png'));
    writeFileSync(path('drawn.pgw'), '5\n0\n0\n-5\n470002.5\n4199997.5\n');
    const plain = await read('drawn.png', 'png');
    expect(plain.own).toEqual({
      by: 'world-file',
      corners: [
        { sheet: [0, 0], ground: [470_000, 4_200_000] },
        { sheet: [600, 0], ground: [473_000, 4_200_000] },
        { sheet: [600, 480], ground: [473_000, 4_197_600] },
        { sheet: [0, 480], ground: [470_000, 4_197_600] },
      ],
    });
    await gdal('gdalwarp', '-q', '-s_srs', 'EPSG:2100', path('drawn.png'), path('placed.tif'));
    await gdal(
      'gdalwarp',
      '-q',
      '-of',
      'MBTiles',
      '-t_srs',
      'EPSG:3857',
      ...ZOOM_15,
      path('placed.tif'),
      path('placed.mbtiles'),
    );
    // The same tiles in folders, with rows from the north and from the south, and in an archive.
    const tiled = ['raster', 'tile', '-q', '--webviewer', 'none', '--min-zoom', '14'];
    const cutTo = (name: string, rows: 'xyz' | 'tms') =>
      gdal(
        'gdal',
        ...tiled,
        '--max-zoom',
        '15',
        '--convention',
        rows,
        path('placed.tif'),
        path(name),
      );
    await Promise.all([cutTo('xyz', 'xyz'), cutTo('tms', 'tms')]);
    // GDAL's `tile` does not say that rows count from the south; `gdal2tiles` writes this file.
    cpSync(path('tms'), path('tms-said'), { recursive: true });
    writeFileSync(path('tms-said/tilemapresource.xml'), '<TileMap/>');
    await build(await read('placed.mbtiles', 'tiles'), {});
    renameSync(path('sheet.pmtiles'), path('set.pmtiles'));
    // A sheet that was cut, with its place in every piece and with rows and columns in the names alone.
    mkdirSync(path('pieces'));
    mkdirSync(path('named'));
    copyFileSync(path('drawn.png'), path('no-place.png'));
    for (const [r, c] of [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ] as const) {
      const window = [c * 320, r * 200, c === 0 ? 320 : 280, r === 0 ? 200 : 280].join(',');
      const clip = ['raster', 'clip', '-q', '--window', window];
      const name = `sheet_r0${String(r + 1)}_c0${String(c + 1)}.tif`;
      await gdal('gdal', ...clip, path('drawn.png'), path(`pieces/${String(r)}-${String(c)}.tif`));
      await gdal('gdal', ...clip, path('no-place.png'), path(`named/${name}`));
    }
    const gather = async (name: string, isArchive = false) => {
      const folder = path(`work-${name.replace('/', '-')}`);
      mkdirSync(folder, { recursive: true });
      const made = await gatherSheet(path(name), isArchive, NEAR, runner, folder, GOES_ON);
      if (!made.ok) throw made.error;
      return made.value;
    };
    const [xyz, tms, archive] = [
      await gather('xyz'),
      await gather('tms'),
      await gather('set.pmtiles', true),
    ];
    expect(tms.source).toEqual(xyz.source);
    expect((await gather('tms-said')).source).toEqual(xyz.source);
    // Without the zoom in the middle, the ones above it are left out, not shown empty.
    renameSync(path('xyz/14'), path('xyz/12'));
    const deepest = await gather('xyz');
    const byBands = ['--of', 'ENVI', '--co', 'INTERLEAVE=BIP'];
    const pixelsOf = async (from: string): Promise<Buffer> => {
      await gdal('gdal', 'raster', 'convert', '-q', '--overwrite', ...byBands, from, path('raw'));
      return readFileSync(path('raw'));
    };
    const whole = await pixelsOf(path('drawn.png'));
    for (const name of ['pieces', 'named/sheet_r02_c01.tif']) {
      const joined = await gather(name);
      expect((await pixelsOf(joined.path)).equals(whole), name).toBe(true);
      const again = await read(relative(folder, joined.path), 'tiff');
      expect(again.own, name).toEqual(name === 'pieces' ? plain.own : null);
    }

    const out = new Float64Array(2);
    geodeticFromGrid(sheetGrid('ggrs87-tm87'), 470_000 + 5 * 420.5, 4_200_000 - 5 * 300.5, out);
    for (const [name, format] of [
      ['placed.tif', 'tiff'],
      ['placed.mbtiles', 'tiles'],
      [relative(folder, deepest.path), 'tiles'],
      [relative(folder, tms.path), 'tiles'],
      [relative(folder, archive.path), 'tiles'],
    ] as const) {
      const picture = await read(name, format);
      expect(picture.own?.by, name).toBe('file');
      const built = await build(picture, {});
      const tiles = await tilesAt(built.maxZoom);
      const [tile, [x, y]] = await tiles(out[1] ?? 0, out[0] ?? 0);
      const [red = 0, green = 0, , alpha = 0] = tile.at(Math.floor(x), Math.floor(y));
      expect([red > 200, green < 80, alpha], name).toEqual([true, true, 255]);
    }
  },
);

test(
  'a damaged or hostile file is refused, and no other file is read through it',
  { tags: ['security', 'slow'], timeout: 30_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const { path, folder, runner, gdal } = bench(binDir);
    await drawSheet(path('secret.png'));
    const bytes = readFileSync(path('secret.png'));
    // A text that makes GDAL read another file when it may choose the reader itself.
    writeFileSync(
      path('vrt.png'),
      `<VRTDataset rasterXSize="600" rasterYSize="480"><VRTRasterBand dataType="Byte" band="1"><SimpleSource><SourceFilename>${path('secret.png')}</SourceFilename></SimpleSource></VRTRasterBand></VRTDataset>`,
    );
    const huge = Buffer.from(bytes);
    huge.writeUInt32BE(2_000_000_000, 16);
    writeFileSync(path('huge.png'), huge);
    writeFileSync(path('cut.png'), bytes.subarray(0, 30));
    await gdal('gdal', 'raster', 'convert', '-q', path('secret.png'), path('whole.tif'));
    writeFileSync(path('cut.tif'), readFileSync(path('whole.tif')).subarray(0, 100));
    writeFileSync(path('tiles.mbtiles'), 'SQLite format 3\0 and nothing more');
    for (const [name, format] of [
      ['vrt.png', 'png'],
      ['huge.png', 'png'],
      ['cut.png', 'png'],
      ['cut.tif', 'tiff'],
      ['tiles.mbtiles', 'tiles'],
    ] as const) {
      const read = await readSheet(path(name), format, runner, folder);
      expect(read.ok ? 'read' : read.error.code, name).toBe('sheet.unusable');
    }
    // Sets of files: a text among the tiles, a piece that is missing, an archive with a wrong directory.
    mkdirSync(path('set/3/1'), { recursive: true });
    writeFileSync(path('set/3/1/2.png'), readFileSync(path('vrt.png')));
    mkdirSync(path('cut'));
    for (const name of ['r1_c1', 'r1_c2', 'r2_c1']) writeFileSync(path(`cut/${name}.png`), bytes);
    const archive = Buffer.alloc(200, 0xff);
    archive.write('PMTiles\x03', 'latin1');
    writeFileSync(path('set.pmtiles'), archive);
    // The third place is taken twice, and the fourth is empty: as many pieces as places.
    mkdirSync(path('twice'));
    for (const name of ['r1_c1.png', 'r1_c1.jpg', 'r1_c2.png', 'r2_c1.png'])
      writeFileSync(path(`twice/${name}`), bytes);
    // Pieces with coordinates that leave a hole while another lies there twice.
    mkdirSync(path('hole'));
    for (const [name, x, y] of [
      ['a', 0, 0],
      ['b', 0, 0],
      ['c', 600, 0],
      ['d', 0, -480],
    ] as const) {
      writeFileSync(path(`hole/${name}.png`), bytes);
      writeFileSync(path(`hole/${name}.pgw`), `1\n0\n0\n-1\n${String(x)}\n${String(y)}\n`);
    }
    // Small archives that unpack to more than any tile has, or name more entries than they hold.
    const tile = gzipSync(Buffer.concat([bytes, Buffer.alloc(9 * 1024 * 1024)]));
    const one = encodeDirectory([{ tileId: 0, offset: 0, length: tile.length, runLength: 1 }]);
    const archiveOf = (root: Uint8Array): Buffer => {
      const head = Buffer.alloc(PM_HEADER_BYTES);
      head.write('PMTiles\x03', 'latin1');
      const from = PM_HEADER_BYTES + root.length;
      for (const [at, value] of [
        [8, PM_HEADER_BYTES],
        [16, root.length],
        [40, from],
        [56, from],
        [64, tile.length],
      ] as const)
        head.writeBigUInt64LE(BigInt(value), at);
      // Directories as they are, tiles packed, of PNG.
      head.set([1, 2, 2], 97);
      return Buffer.concat([head, root, tile]);
    };
    writeFileSync(path('bomb.pmtiles'), archiveOf(one));
    writeFileSync(path('claims.pmtiles'), archiveOf(Uint8Array.of(0xff, 0xff, 0xff, 0xff, 0x07)));
    for (const [name, wrong] of [
      ['set', 'file'],
      ['cut', 'pieces'],
      ['twice', 'pieces'],
      ['hole', 'pieces'],
      ['set.pmtiles', 'file'],
      ['bomb.pmtiles', 'file'],
      ['claims.pmtiles', 'file'],
    ] as const) {
      const isArchive = name.endsWith('.pmtiles');
      const made = await gatherSheet(path(name), isArchive, NEAR, runner, folder, GOES_ON);
      expect(made.ok ? 'made' : made.error, name).toMatchObject({
        code: 'sheet.unusable',
        field: wrong,
      });
    }
    // Stopped while the tiles are copied.
    const stopped = AbortSignal.abort();
    const half = await gatherSheet(path('set'), false, NEAR, runner, folder, stopped);
    expect(half.ok ? 'made' : half.error.code).toBe('pack.cancelled');
    // Neither as a part of a page that the window for PDF files is said to have drawn.
    const part = { path: path('vrt.png'), driver: 'PNG', x: 0, y: 0, width: WIDTH, height: HEIGHT };
    const page = { size: [WIDTH, HEIGHT], parts: [part], hasAlpha: false, own: null } as const;
    expect((await writeSheetView(page, path('view'), runner, folder)).ok).toBe(false);
  },
);
