import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { zlibDeflate } from './pmtiles/zlib-deflate.ts';
import { LayerHash } from './content-hash.ts';
import { everyPixelZoom, exactCellMm } from './quality.ts';
import { maxZoomFor } from './raster/mercator.ts';
import { emptyOpenGround } from './raster/open-ground.ts';
import { heightResampling } from './steps/grid.ts';
import { decodePng, encodePng } from './raster/png.ts';
import { encodeTerrarium } from './raster/terrarium.ts';

test(
  'heights, tiles and their hash are the bytes that the plan gives, and a damaged PNG is refused',
  { tags: ['format'] },
  async () => {
    // Expected values of M1 plan 10.1; a cell without data is drawn at 0 m.
    const heights = Float32Array.of(0, 287.5, -12.25, -9999);
    const rgb = new Uint8Array(12);
    encodeTerrarium(heights, 64, rgb);
    expect([...rgb]).toEqual([128, 0, 0, 129, 31, 128, 127, 243, 192, 128, 0, 0]);

    // The zoom rule of M1 plan 3.4 at its two examples, the fixture, and a source coarser than zoom 8.
    expect([
      maxZoomFor(1, 39, 512),
      maxZoomFor(30, 39, 512),
      maxZoomFor(2, 38, 512),
      maxZoomFor(2000, 38, 256),
    ]).toEqual([15, 11, 14, 8]);
    // An exact pack: 10 m and 5 cm pictures, and the cells for heights that are turned or lie on the grid.
    const zooms = { min: 8, max: 22 };
    const zoomOf = (...pictures: [cellMm: number, turnDeg: number][]) => {
      const pixels = pictures.map(([cellMm, turnDeg]) => ({ cellMm, turnDeg }));
      return everyPixelZoom(pixels, [41, 42], 256, zooms);
    };
    expect([zoomOf([10_000, 1]), zoomOf([50, 1])]).toEqual([14, 22]);
    // A picture turned by 45 degrees needs finer tiles; of several the finest counts.
    expect([zoomOf([8000, 0]), zoomOf([8000, 45]), zoomOf([8000, 0], [900, 0])]).toEqual([
      14, 15, 18,
    ]);
    const lattice = { crs: 'EPSG:32634', cellMm: 2000 } as const;
    const cells = [30_000, 10_000, 5000, 1000, 100].map((cellMm) => ({ cellMm, lattice: null }));
    expect(cells.map((file) => exactCellMm([file], 'EPSG:32634'))).toEqual([
      4000, 2000, 1000, 1000, 125,
    ]);
    const onGrid = { cellMm: 2000, lattice };
    expect(exactCellMm([onGrid], 'EPSG:32634')).toBe(2000);
    expect(exactCellMm([onGrid], 'EPSG:32635')).toBe(1000);

    // A survey of 10 cm on cells of 25 cm: averaging would make steps of the coarse heights around it.
    expect(heightResampling(true, 250, [100, 20_000])).toBe('cubic');
    expect(heightResampling(false, 250, [100, 20_000])).toBe('bilinear');
    expect(heightResampling(false, 2000, [1000])).toBe('average');
    expect(heightResampling(false, 16_000, [30_000])).toBe('bilinear');

    const png = await encodePng({ width: 2, height: 2, rgb }, zlibDeflate);
    expect(decodePng(png)).toEqual({ width: 2, height: 2, rgb });
    const damaged = Uint8Array.from(png);
    damaged[20] = (damaged[20] ?? 0) ^ 1;
    expect(() => decodePng(damaged)).toThrow('PNG: wrong CRC');
    expect(() => decodePng(png.subarray(0, 50))).toThrow('PNG: a chunk leaves the file');

    // The stream of M1 plan 3.3, written out by hand: one tile, id 258, two bytes.
    const stream = Buffer.concat([
      Buffer.from('TPL1'),
      Uint8Array.of(9),
      Buffer.from('elevation'),
      Uint8Array.of(2, 1, 0, 0, 0, 0, 0, 0),
      Uint8Array.of(2, 0, 0, 0),
      Uint8Array.of(7, 8),
    ]);
    const hash = new LayerHash('elevation');
    hash.add(258, Uint8Array.of(7, 8));
    expect(hash.digest()).toBe(createHash('sha256').update(stream).digest('hex'));
  },
);

test(
  'a gap that heights surround stays filled, and ground beyond the last heights is emptied',
  { tags: ['format'] },
  () => {
    const folder = mkdtempSync(join(tmpdir(), 'open-ground-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    // `#` a height, `o` filled from near and from far, `+` from far only, `.` never.
    const before = [
      '##########',
      '#+#+++####', // holes, whose corners touch a bay
      '#+#o#+####',
      '######+++#',
      '##+++###+#',
      '#+#.#+##+#', // too wide in its middle
      '##+++##o++',
      '##########',
    ];
    const after = [
      '##########',
      '#+#+++####',
      '#+#o#+####',
      '######...#',
      '##...###.#',
      '#+#.#+##.#',
      '##...##o..',
      '##########',
    ];
    const [cols, rows] = [10, before.length];
    const write = (name: string, empty: string): string => {
      const path = join(folder, name);
      const cells = Array.from(before.join(''), (cell) => (empty.includes(cell) ? -9999 : 7));
      writeFileSync(path, new Uint8Array(Float32Array.from(cells).buffer));
      return path;
    };
    const far = write('far.bin', '.');
    emptyOpenGround({ near: write('near.bin', '+.'), far, cols, rows, noData: -9999 });
    const cells = new Float32Array(new Uint8Array(readFileSync(far)).buffer);
    expect([...cells].map((cell) => cell === -9999)).toEqual(
      Array.from(after.join(''), (cell) => cell === '.'),
    );
  },
);
