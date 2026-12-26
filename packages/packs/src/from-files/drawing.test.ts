/**
 * Drawings of CAD programs as roads, buildings and heights of a pack, with a real GDAL. Skipped, with a note,
 * where no GDAL is installed.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { createProcessRunner } from '../gdal/process-runner.ts';
import { gdalBin } from '../gdal/gdal-bin.testing.ts';
import { inspectFile } from './inspect.ts';

type Place = readonly [number, number];

/** Group codes and values, a line each, as the format has them. */
const codes = (...pairs: readonly (readonly [number, string | number])[]): string =>
  pairs.map(([code, value]) => `${String(code)}\n${String(value)}\n`).join('');

/** A line on `layer` through `places`, in metres from the corner of the drawing. */
const line = (layer: string, places: readonly Place[], { height = 0, isClosed = false } = {}) =>
  codes(
    ...([
      [0, 'LWPOLYLINE'],
      [8, layer],
      [90, places.length],
      [70, isClosed ? 1 : 0],
      [38, height],
    ] as const),
    ...places.flatMap(
      ([x, y]) =>
        [
          [10, 430_000 + x],
          [20, 4_440_000 + y],
        ] as const,
    ),
  );

/** A text on `layer`; one on a printed sheet has the coordinates of the paper. */
const text = (layer: string, [x, y]: Place, words: string, isOnSheet = false) =>
  codes(
    ...([
      [0, 'TEXT'],
      [8, layer],
      [67, isOnSheet ? 1 : 0],
      [10, isOnSheet ? x : 430_000 + x],
      [20, isOnSheet ? y : 4_440_000 + y],
      [40, 2],
      [1, words],
    ] as const),
  );

const square = (x: number, y: number): Place[] => [
  [x, y],
  [x + 10, y],
  [x + 10, y + 10],
  [x, y + 10],
];
const across = (y: number): Place[] => [0, 50, 100, 150, 200].map((x) => [x, y]);

test(
  'a drawing gives what its layers are named after or said to be, once its system is known',
  { tags: ['format', 'slow'], timeout: 60_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const folder = mkdtempSync(join(tmpdir(), 'drawing-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    const workDir = join(folder, 'work');
    mkdirSync(workDir);
    const path = join(folder, 'village.dxf');
    // The drawing names an old code page beside its version, whose text is always UTF-8.
    const header = codes([9, '$ACADVER'], [1, 'AC1027'], [9, '$DWGCODEPAGE'], [3, 'ANSI_1253']);
    const entities = [
      line('ΔΡΟΜΟΙ', across(20)),
      line('BUILDINGS', square(20, 40), { isClosed: true }),
      line('BUILDINGS', square(60, 40), { isClosed: true }),
      ...[0, 1, 2, 3, 4].map((i) => line('CONTOUR_5M', across(i * 25), { height: 300 + 5 * i })),
      // Its height was never entered.
      line('CONTOUR_5M', across(60)),
      text('CONTOUR_5M', [100, 50], '310'),
      ...[0, 1, 2, 3].map((i) => text('LEVELS', [50 * i, 110], `${String(322 + i)},5`)),
      line('FRAME', square(-20, -20), { isClosed: true }),
      text('ΔΡΟΜΟΙ', [1, 1], 'sheet 1', true),
    ];
    const section = (name: string, body: string): string =>
      codes([0, 'SECTION'], [2, name]) + body + codes([0, 'ENDSEC']);
    // Together their names are longer than the arguments of a program may be.
    const others = Array.from({ length: 1000 }, (_, i) =>
      line(`XREF-${String(i)}`.padEnd(150, '-'), across(i).slice(0, 2)),
    );
    const drawn = (own: readonly string[]): string =>
      section('HEADER', header) + section('ENTITIES', own.join('')) + codes([0, 'EOF']);

    const context = { runner: createProcessRunner({ binDir, env: process.env }), workDir };
    const look = (crs: string | null, layers = {}) =>
      inspectFile({ path, shownName: 'village.dxf' }, context, { crs, shapes: null, layers });
    writeFileSync(path, drawn(others));
    expect(await look('EPSG:32634')).toMatchObject({ kind: 'drawing', gives: [] });
    // Its first half alone would be a drawing with fewer lines.
    const whole = drawn(entities);
    writeFileSync(path, whole.slice(0, whole.length / 2));
    expect(await look('EPSG:32634')).toMatchObject({ kind: 'unusable', reason: 'unreadable' });

    // As old programs end a file: the mark of DOS, and zeros.
    writeFileSync(path, `${whole.trimEnd()}\x1a\0\0`);
    expect(await look(null)).toMatchObject({ kind: 'unusable', reason: 'no-system' });
    // Metres are no degrees.
    expect(await look('EPSG:4326')).toMatchObject({ kind: 'unusable', reason: 'no-system' });

    const drawing = await look('EPSG:32634');
    if (drawing.kind !== 'drawing') throw new Error(drawing.kind);
    expect(drawing.layers).toMatchObject([
      { name: 'ΔΡΟΜΟΙ', lines: 1, points: 0, shapes: 'road' },
      { name: 'BUILDINGS', lines: 0, areas: 2, shapes: 'building', hasHeights: false },
      { name: 'CONTOUR_5M', lines: 6, points: 1, shapes: 'height', hasHeights: true },
      { name: 'LEVELS', points: 4, shapes: 'height', hasHeights: true },
      { name: 'FRAME', areas: 1, shapes: null },
    ]);
    // Neither the line without a height nor the label beside the lines counts as 0 m.
    expect(drawing.gives).toMatchObject([
      { kind: 'features', holds: ['road'], ownPath: path },
      { kind: 'features', holds: ['building'], buildings: { withNeither: 2 } },
      { kind: 'heights', minM: 300, maxM: 326, ownPath: path },
    ]);

    const said = await look('EPSG:32634', { FRAME: 'wood', LEVELS: null, BUILDINGS: 'height' });
    if (said.kind !== 'drawing') throw new Error(said.kind);
    // What a layer cannot be is not taken.
    expect(said.layers.map(({ shapes }) => shapes)).toEqual(['road', null, 'height', null, 'wood']);
    expect(said.gives.at(-1)).toMatchObject({ kind: 'heights', maxM: 320 });
  },
);
