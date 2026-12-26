import { createMemorySettings } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import type { OverlayData, OverlayFeature, ViewState } from '@/shared/map-adapter/index.ts';
import { followChosenGrid, followGrid } from './mgrs-grid-controller.ts';

const SIZE = { clientWidth: 1000, clientHeight: 800 };

/** A north-up map whose pixels are even steps of degrees, and what the grid tells it. */
function fakeMap(first: ViewState) {
  let view = first;
  const listeners = new Set<(view: ViewState) => void>();
  const reliefListeners = new Set<() => void>();
  const raised: { times: number | null; box: [number, number, number, number] | null } = {
    times: null,
    box: null,
  };
  const data = new Map<string, OverlayData[]>();
  const map = {
    camera: {
      view: () => view,
      unproject(x: number, y: number, out: Float64Array) {
        out[0] = view.west + ((view.east - view.west) * x) / SIZE.clientWidth;
        out[1] = view.north - ((view.north - view.south) * y) / SIZE.clientHeight;
      },
      project(lon: number, lat: number, out: Float64Array) {
        out[0] = ((lon - view.west) / (view.east - view.west)) * SIZE.clientWidth;
        out[1] = ((view.north - lat) / (view.north - view.south)) * SIZE.clientHeight;
      },
    } as Parameters<typeof followGrid>[0]['camera'],
    createGeoJsonOverlay(id: string) {
      data.set(id, []);
      return {
        setData: (next: OverlayData) => data.get(id)?.push(next),
        remove: () => data.delete(id),
      };
    },
    onMoveEnd(listener: (view: ViewState) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    frameBoxes: () => (raised.box === null ? [] : [raised.box]),
    onBasePack: () => () => undefined,
    relief: {
      get: () => raised.times,
      onChange(listener: () => void) {
        reliefListeners.add(listener);
        return () => reliefListeners.delete(listener);
      },
    } as unknown as Parameters<typeof followGrid>[0]['relief'],
  };
  const drawn = (id: string): readonly OverlayFeature[] => data.get(id)?.at(-1)?.features ?? [];
  return {
    map,
    data,
    listeners,
    raise(box: [number, number, number, number]) {
      Object.assign(raised, { times: 1, box });
      for (const listener of reliefListeners) listener();
    },
    move(next: ViewState) {
      view = next;
      for (const listener of listeners) listener(view);
    },
    built: () => data.get('mgrs-grid-lines')?.length ?? 0,
    lines: () =>
      drawn('mgrs-grid-lines').map(({ geometry }) =>
        geometry.type === 'LineString' ? geometry.coordinates : [],
      ),
    labels: () =>
      drawn('mgrs-grid-labels').map(({ geometry, properties }) => {
        const [lon, lat] = geometry.type === 'Point' ? geometry.coordinates : [NaN, NaN];
        return { lon, lat, text: String(properties['text']), kind: String(properties['kind']) };
      }),
  };
}

/** A view around a place on the border of zones 34 and 35, `halfDeg` of latitude to each side. */
const around = (lon: number, halfDeg: number, zoom: number, metresPerPixel: number): ViewState => ({
  west: lon - 1.5 * halfDeg,
  east: lon + 1.5 * halfDeg,
  south: 38 - halfDeg,
  north: 38 + halfDeg,
  zoom,
  bearingDeg: 0,
  pitchDeg: 0,
  metresPerPixel,
});

test(
  'the grid follows the view: built again only when it leaves what was built or the spacing changes, ' +
    'with its values on the edges and each square named',
  { tags: ['hot:view'] },
  () => {
    const start = around(24, 0.01, 14, 3);
    const fake = fakeMap(start);
    const grid = followGrid(fake.map, SIZE);

    // The lines of each zone end at 24 degrees east.
    const ends = fake.lines().map((line) => line.map(([lon]) => lon));
    expect
      .soft(ends.filter((lons) => Math.min(...lons) < 24 && Math.max(...lons) > 24))
      .toEqual([]);
    expect.soft(ends.filter((lons) => lons.at(-1) === 24).length).toBeGreaterThan(0);
    expect.soft(ends.filter((lons) => lons[0] === 24).length).toBeGreaterThan(0);

    // Every value stands on an edge of the view, clear of the map controls, and each square is named.
    const labels = fake.labels();
    const [top, bottom] = [start.north - (0.02 * 14) / 800, start.north - (0.02 * 776) / 800];
    const [left, right] = [start.west + 0.03 * 0.076, start.west + 0.03 * 0.924];
    const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
    const values = labels.filter((label) => label.kind !== 'square');
    expect.soft(values.length).toBeGreaterThan(3);
    expect
      .soft(
        values.filter(
          (l) =>
            ![
              near(l.lat, top),
              near(l.lat, bottom),
              near(l.lon, left),
              near(l.lon, right),
            ].includes(true),
        ),
      )
      .toEqual([]);
    const squares = labels.filter((label) => label.kind === 'square');
    expect.soft(squares.map((label) => label.text).sort()).toEqual(['34S GH', '35S KC']);

    // A small pan moves the values and keeps the lines.
    fake.move(around(24.002, 0.01, 14, 3));
    expect.soft(fake.built()).toBe(1);
    expect.soft(fake.data.get('mgrs-grid-labels')).toHaveLength(2);

    // A nearer view takes 100 m lines: kilometre lines bear two digits, those between them three.
    const textsOf = (kind: string): string[] =>
      fake
        .labels()
        .filter((label) => label.kind === kind)
        .map((label) => label.text);
    fake.move(around(24, 0.006, 15, 1.3));
    expect.soft(fake.built()).toBe(2);
    expect.soft(textsOf('minor').length).toBeGreaterThan(3);
    expect.soft(textsOf('minor').filter((text) => !/^\d{3}$/.test(text))).toEqual([]);
    expect.soft(textsOf('major').filter((text) => !/^\d{2}$/.test(text))).toEqual([]);
    // Where the lines are too close for them, only the kilometre lines are labelled.
    fake.move(around(24, 0.006, 15, 2.5));
    expect.soft(textsOf('minor')).toEqual([]);
    expect.soft(textsOf('major').length).toBeGreaterThan(0);

    // Far away the lines are built again, as for another system.
    fake.move(around(23.5, 0.006, 15, 1.3));
    expect.soft(fake.built()).toBe(3);
    grid.setSystem('ed50-mgrs');
    expect.soft(fake.built()).toBe(4);

    // In 3D no value stands beside the pack, where there is no ground.
    fake.move(around(24, 0.01, 14, 3));
    expect.soft(Math.min(...fake.labels().map(({ lon }) => lon))).toBeLessThan(24);
    fake.raise([24, 37, 25, 39]);
    expect.soft(fake.labels().length).toBeGreaterThan(0);
    expect.soft(Math.min(...fake.labels().map(({ lon }) => lon))).toBeGreaterThan(24);

    grid.stop();
    expect.soft(fake.data.size).toBe(0);
    expect.soft(fake.listeners.size).toBe(0);
  },
);

test(
  'the grid is that of the stored reference system and follows its change: the Greek Grid without ' +
    'zones or squares, ED50 with the zones of its own meridian, and nothing outside its area',
  { tags: ['hot:view'] },
  async () => {
    const settings = createMemorySettings({ 'map.reference.system': 'ggrs87-tm87' });
    const fake = fakeMap(around(24, 0.01, 14, 3));
    // A change of a setting is read before the grid draws it.
    const read = (): Promise<unknown> => new Promise((done) => setTimeout(done));
    const grid = followChosenGrid(fake.map, SIZE, settings);
    await read();
    const values = (): string[] => fake.labels().map((label) => label.text);
    /** The lines that run from west of `from` to east of `to`. */
    const crossing = (from: number, to = from): number =>
      fake.lines().filter((line) => {
        const lons = line.map(([x]) => x);
        return Math.min(...lons) < from && Math.max(...lons) > to;
      }).length;

    // Kilometres of TM87, whose one zone goes on past 24 degrees east.
    expect.soft(values().length).toBeGreaterThan(3);
    expect.soft(values().filter((text) => !/^\d{3,4}$/.test(text))).toEqual([]);
    expect.soft(crossing(24)).toBeGreaterThan(0);

    // ED50's zones 34 and 35 meet on its own 24th meridian, some 55 m west of that of WGS 84.
    await settings.set('map.reference.system', 'ed50-mgrs');
    await read();
    const ends = fake.lines().map((line) => line.at(-1)?.[0] ?? 0);
    expect.soft(ends.filter((lon) => lon > 23.9992 && lon < 23.9995).length).toBeGreaterThan(0);
    expect.soft(crossing(23.9992, 23.9995)).toBe(0);
    expect.soft(values().filter((text) => text.startsWith('3')).length).toBeGreaterThan(1);
    expect.soft(values()).toEqual(expect.arrayContaining(['34S GH', '35S KC']));

    // Cairo: ED50 is not used there, so there is no grid; WGS 84 has one.
    fake.move({ ...around(31.25, 0.01, 14, 3), south: 30.04, north: 30.06 });
    expect.soft([fake.lines().length, fake.labels().length]).toEqual([0, 0]);
    await settings.set('map.reference.system', 'wgs84-mgrs');
    await read();
    expect.soft(fake.lines().length).toBeGreaterThan(0);

    grid.stop();
    await settings.set('map.reference.system', 'ggrs87-tm87');
    await read();
    expect.soft(fake.data.size).toBe(0);
  },
);
