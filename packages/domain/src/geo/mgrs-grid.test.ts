import { expect, test } from 'vitest';
import { abs, max } from '../det-math/exact.ts';
import { gridFromGeodetic, REFERENCE_SYSTEMS, sheetGrid } from './crs.ts';
import {
  mgrsGridLines,
  referenceGridLines,
  type GridView,
  type MgrsGridBuffers,
} from './mgrs-grid.ts';
import { mgrsFromGeodetic } from './mgrs.ts';
import { utmFromGeodetic, utmZone } from './utm.ts';

const buffers = (): MgrsGridBuffers => ({
  coords: new Float64Array(0),
  lineStart: new Uint32Array(0),
  labels: [],
});

/** The written lines, each as its vertices. */
function linesOf(out: MgrsGridBuffers, lines: number): (readonly [number, number])[][] {
  return Array.from({ length: lines }, (_, line) => {
    const start = out.lineStart[line] ?? 0;
    const end = out.lineStart[line + 1] ?? 0;
    return Array.from({ length: end - start }, (_unused, i) => {
      const at = 2 * (start + i);
      return [out.coords[at] ?? NaN, out.coords[at + 1] ?? NaN] as const;
    });
  });
}

test(
  'every grid line runs along its easting or northing inside its own zone, and none is missing',
  { tags: ['hot:geo'] },
  () => {
    const out = buffers();
    // About 5.2 by 3.3 km on both sides of 24 degrees east, the edge of zones 34 and 35.
    const view: GridView = { west: 23.97, south: 38.4, east: 24.03, north: 38.43 };
    const { lines, vertices, levelM } = mgrsGridLines(view, 14.6, out);
    expect(levelM).toBe(100);
    expect(out.lineStart[lines]).toBe(vertices);
    expect(out.labels.length).toBe(lines);
    const names = new Set<string>();
    for (const [index, line] of linesOf(out, lines).entries()) {
      const label = out.labels[index];
      if (label === undefined || label.kind === 'square') throw new Error('no label of the line');
      const isWest = line.every(([lon]) => lon <= 24);
      const name = `${isWest ? '34' : '35'} ${label.kind} ${String(label.valueM)}`;
      names.add(name);
      expect.soft(label.line, name).toBe(index);
      expect.soft(line.length, name).toBeGreaterThan(1);
      expect.soft([label.lonDeg, label.latDeg], name).toEqual(line[0]);
      expect.soft(label.text, name).toBe(String((label.valueM / 100) % 1000).padStart(3, '0'));
      const wrong = line.filter(([lonDeg, latDeg]) => {
        const isInside =
          latDeg >= 38.4 && latDeg <= 38.43 && (isWest ? lonDeg >= 23.97 : lonDeg >= 24);
        const p = utmFromGeodetic({ latDeg, lonDeg }, utmZone(isWest ? 34 : 35));
        const value = p.ok && (label.kind === 'easting' ? p.value.eastingM : p.value.northingM);
        // A clipped end lies on the chord of 1 km, 0.016 m from the line.
        return !(isInside && lonDeg <= 24.03 && abs(Number(value) - label.valueM) < 0.02);
      });
      expect.soft(wrong, name).toEqual([]);
    }
    // A region without gaps meets every line between its extremes, which are by PROJ 9.8.1.
    const span = (name: string, first: number, last: number): string[] =>
      Array.from(
        { length: (last - first) / 100 + 1 },
        (_, i) => `${name} ${String(first + i * 100)}`,
      );
    expect(names).toEqual(
      new Set([
        ...span('34 easting', 759_300, 761_900),
        ...span('34 northing', 4_254_400, 4_257_700),
        ...span('35 easting', 238_100, 240_700),
        ...span('35 northing', 4_254_400, 4_257_700),
      ]),
    );
  },
);

test(
  'the spacing follows the zoom, widens for a view that needs too many lines, and gives nothing for a wrong view',
  { tags: ['hot:geo'] },
  () => {
    const out = buffers();
    const greece: GridView = { west: 22.5, south: 38.2, east: 22.6, north: 38.25 };
    const levels = [18, 14.6, 14.5, 11.3, 11.2, 8, 7.9, 4.6, 4.5].map(
      (zoom) => mgrsGridLines(greece, zoom, out).levelM,
    );
    expect(levels).toEqual([100, 100, 1000, 1000, 10_000, 10_000, 100_000, 100_000, 0]);
    // A count, not a time, holds the cost of a usual view: 8 by 5 km (M1 plan 7.1).
    const usual = { west: 22.5, south: 38, east: 22.5915, north: 38.045 };
    expect(mgrsGridLines(usual, 14.6, out)).toEqual({ lines: 133, vertices: 1064, levelM: 100 });
    // A tilted map sees far: the spacing widens before the lines become too many.
    const tilted = { west: 21, south: 38, east: 21.35, north: 38.25 };
    expect(mgrsGridLines(tilted, 16, out)).toMatchObject({ levelM: 1000 });

    for (const [west, south, east, north] of [
      [23, 38, 23, 39],
      [23, 39, 24, 38],
      [23, 85, 24, 89],
      [NaN, 38, 24, 39],
      [-180, -80, 180, 84],
    ] as const) {
      const counts = mgrsGridLines({ west, south, east, north }, 15, out);
      expect.soft(counts, `${String(west)}, ${String(south)}`).toEqual({
        lines: 0,
        vertices: 0,
        levelM: 0,
      });
      expect.soft(out.labels).toEqual([]);
    }
  },
);

test(
  'zones, hemispheres and 100 km squares are told apart all over the map',
  { tags: ['hot:geo'] },
  () => {
    const out = buffers();
    // Each square bears the letters of the reference at its label; `reference.golden.test.ts` proves those.
    const views: readonly (readonly [string, GridView, number, readonly number[]])[] = [
      ['Greece, zones 34 and 35', { west: 20, south: 35, east: 28, north: 42 }, 6, [34, 35]],
      ['the exceptions of Norway', { west: 0, south: 54, east: 13, north: 66 }, 6, [31, 32, 33]],
      ['Svalbard', { west: 5, south: 70, east: 25, north: 80 }, 6, [31, 32, 33, 34, 35]],
      ['the equator', { west: 20, south: -4, east: 26, north: 4 }, 6, [34, 35]],
      ['180 degrees', { west: 176, south: -20, east: 184, north: -12 }, 6, [60, 1]],
    ];
    for (const [name, view, zoom, zones] of views) {
      const { lines } = mgrsGridLines(view, zoom, out);
      expect.soft(lines, name).toBeGreaterThan(10);
      const refs = out.labels.map((label) => mgrsFromGeodetic(label, 0));
      const squares = refs.map((ref) => ref.ok && ref.value.square);
      expect.soft(squares, name).toEqual(out.labels.map((label) => label.text));
      const found = new Set(refs.map((ref) => ref.ok && Number(ref.value.zone)));
      expect.soft(found, name).toEqual(new Set(zones));
    }
    // The ends of the zone by PROJ 9.8.1: a parallel lies farthest south in the grid at the central
    // meridian, and a zone is widest at the equator. A line that leaves the view is two lines.
    const eastings = (first: number, last: number): string[] =>
      Array.from({ length: last - first + 1 }, (_, i) => `easting ${String((first + i) * 10_000)}`);
    const linesIn = (view: GridView): string[] => {
      mgrsGridLines(view, 8, out);
      return out.labels.map((label) =>
        label.kind === 'square' ? '' : `${label.kind} ${String(label.valueM)}`,
      );
    };
    expect(linesIn({ west: 18, south: 38.02, east: 24, north: 38.2 })).toEqual([
      ...eastings(24, 76),
      'northing 4210000',
      'northing 4220000',
      'northing 4230000',
      'northing 4230000',
    ]);
    const atEquator = linesIn({ west: 23.9, south: -2, east: 23.965, north: 2 });
    expect(atEquator[0]).toBe('easting 830000');
    expect(atEquator.length).toBe(1 + 45);

    // Two principal digits at 1 km; south of the equator the northings count down from 10,000 km.
    mgrsGridLines({ west: 20.99, south: -0.02, east: 21.01, north: 0.02 }, 12, out);
    const northings = out.labels.filter((label) => label.kind === 'northing');
    expect(northings.map((label) => label.text)).toEqual(['98', '99', '00', '01', '02']);
  },
);

test(
  'the grids of ED50 and of the Greek Grid lie where these systems have their lines, not where WGS 84 has its own',
  { tags: ['hot:geo'] },
  () => {
    const out = buffers();
    const own = buffers();
    const at = new Float64Array(2);
    // Around 24 degrees east, where the zones of ED50 meet at 23.99938 degrees of WGS 84.
    const view: GridView = { west: 23.97, south: 38.4, east: 24.03, north: 38.43 };
    // How far lines and labels lie from the value they bear, and the values in order.
    const linesOn = (id: 'ed50-mgrs' | 'ggrs87-tm87', zoom: number) => {
      const { lines } = referenceGridLines(id, view, zoom, out);
      let worstM = 0;
      const names = linesOf(out, lines).map((line, index) => {
        const label = out.labels[index];
        if (label === undefined || label.kind === 'square') throw new Error('no label of the line');
        const isWest = line.every(([lon]) => lon < 23.9994);
        const grid = sheetGrid(REFERENCE_SYSTEMS[id].grid.id, utmZone(isWest ? 34 : 35));
        for (const [lon, lat] of [...line, [label.lonDeg, label.latDeg] as const]) {
          gridFromGeodetic(grid, lat, lon, at);
          const value = at[label.kind === 'easting' ? 0 : 1] ?? NaN;
          worstM = max(worstM, abs(value - label.valueM));
        }
        const zone = grid.utmZone === null ? '' : `${String(grid.utmZone)} `;
        return `${zone}${label.kind} ${label.text}`;
      });
      expect.soft(worstM, `${id} at zoom ${String(zoom)}`).toBeLessThan(zoom > 14 ? 0.02 : 0.5);
      return names;
    };
    const span = (name: string, first: number, last: number): string[] =>
      Array.from({ length: last - first + 1 }, (_, i) => `${name} ${String(first + i)}`);
    // The extremes of the view are by PROJ 9.8.1 (`gen-crs-reference.py`).
    expect(linesOn('ed50-mgrs', 12)).toEqual([
      ...span('34 easting', 60, 61),
      ...span('34 northing', 55, 57),
      ...span('35 easting', 39, 40),
      ...span('35 northing', 55, 57),
    ]);
    expect(linesOn('ggrs87-tm87', 12)).toEqual([
      ...span('easting', 498, 502),
      ...span('northing', 4250, 4253),
    ]);
    expect(linesOn('ed50-mgrs', 15).length).toBeGreaterThan(100);
    expect(linesOn('ggrs87-tm87', 15)).toContain('easting 4999');

    // The caps are shared, WGS 84 is the grid of `mgrsGridLines`, and a datum ends with its area.
    const greece: GridView = { west: 20, south: 35, east: 28, north: 42 };
    expect(referenceGridLines('ggrs87-tm87', greece, 15, out).levelM).toBe(10_000);
    expect(referenceGridLines('ed50-mgrs', greece, 6, out).levelM).toBe(100_000);
    expect(out.labels.map((label) => label.text)).toContain('GH');
    const counts = mgrsGridLines(view, 15, own);
    expect(referenceGridLines('wgs84-mgrs', view, 15, out)).toEqual(counts);
    expect(linesOf(out, counts.lines)).toEqual(linesOf(own, counts.lines));
    const away: GridView = { west: 40, south: 35, east: 41, north: 36 };
    for (const id of ['ed50-mgrs', 'ggrs87-tm87'] as const) {
      expect(referenceGridLines(id, away, 12, out)).toEqual({ lines: 0, vertices: 0, levelM: 0 });
    }
  },
);
