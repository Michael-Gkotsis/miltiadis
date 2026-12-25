import type { GeoJSONSourceDiff, Map as MapLibreMap } from 'maplibre-gl';
import { expect, test } from 'vitest';
import type { MapPalette } from '../style/look.ts';
import { INSTANCE_BYTES } from './instance-buffer.ts';
import { worldFromGeodetic } from './mercator-grid.ts';
import { createPointPaths } from './point-paths.ts';

/** The members of the map that path A uses, with a source that takes a diff when told to. */
function aMap() {
  const given: GeoJSONSourceDiff[] = [];
  const takes: (() => void)[] = [];
  let source: object | undefined;
  let layer: object | undefined;
  const map = {
    getLayer: () => layer,
    getSource: () => source,
    hasImage: () => false,
    addImage: () => undefined,
    addSource: () => {
      const take = () => new Promise<void>((resolve) => takes.push(resolve));
      source = {
        setData: take,
        updateData: (diff: GeoJSONSourceDiff) => {
          given.push(diff);
          return take();
        },
      };
    },
    addLayer: (added: object) => (layer = added),
    removeLayer: () => (layer = undefined),
    removeSource: () => (source = undefined),
  };
  return { map: map as unknown as MapLibreMap, given, takes };
}

const ORIGIN = worldFromGeodetic(38, 24);

/** A tick of one point, `east` degrees of longitude from the origin, heading east. */
function aTick(east: number) {
  const view = new DataView(new ArrayBuffer(INSTANCE_BYTES));
  view.setFloat32(8, east / 360, true);
  view.setUint16(18, 16_384, true);
  return { buffer: view.buffer, count: 1, tickId: 0 };
}

test(
  'path A gives its source one diff at a time, and a newer tick replaces one that waits',
  { tags: ['hot:view'] },
  async () => {
    const { map, given, takes } = aMap();
    let isStyleLoaded = false;
    const palette = new Proxy({}, { get: () => '#000000' }) as MapPalette;
    const paths = createPointPaths(
      map,
      () => palette,
      () => isStyleLoaded,
    );
    const live = paths.add('geojson', { origin: ORIGIN, capacity: 1 });
    // Before the style takes a source, a tick is only kept, and the source starts with it.
    await live.publish(aTick(0));
    isStyleLoaded = true;
    paths.restore();
    const first = live.publish(aTick(0.001));
    const taken: number[] = [];
    const second = live.publish(aTick(0.002)).then(() => taken.push(2));
    const third = live.publish(aTick(0.003)).then(() => taken.push(3));
    expect([takes.length, given.length]).toEqual([1, 1]);

    takes[0]?.();
    await first;
    expect([takes.length, given.length, taken]).toEqual([2, 2, []]);
    takes[1]?.();
    await Promise.all([second, third]);

    const [update] = given[1]?.update ?? [];
    const geometry = update?.newGeometry as { coordinates: [number, number] };
    expect(geometry.coordinates[0]).toBeCloseTo(24.003, 6);
    expect(geometry.coordinates[1]).toBeCloseTo(38, 6);
    expect(update?.addOrUpdateProperties).toEqual([{ key: 'heading', value: 90 }]);
    expect(live.counters()).toMatchObject({ uploads: 2, droppedTicks: 1 });

    // A source that is gone answers nothing: whoever waits is let go.
    const fourth = live.publish(aTick(0.004));
    paths.lost();
    await fourth;
  },
);
