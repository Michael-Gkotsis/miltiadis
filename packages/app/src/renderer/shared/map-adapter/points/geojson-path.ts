/**
 * Path A of the point layer: one GeoJSON source and one symbol layer, updated by a diff per tick
 * (M1 plan 4.12; PERF-REN-01).
 *
 * @remarks
 * Owns: the source, its four pictures and its layer on the map, and the diff of each tick.
 * Does not own: the pictures' pixels (`icons.ts`) or keeping paths through a new style
 * (`point-paths.ts`).
 * Runs in: Electron renderer.
 *
 * The source takes one diff at a time: a tick that comes while a diff is under way waits, and a newer
 * one replaces it (back-pressure). `setAlpha` does nothing: the points stand at the newest tick.
 *
 * UNITS: it reads the instance buffer of `instance-buffer.ts`, so both paths show the same ticks.
 *
 * PERF: every diff moves and turns every point, and names its picture or hiding only when they change.
 * Bench: map.r1000.path-a.update-turnaround.scripted-60hz.p95
 */
import { InvariantError } from '@miltiadis/domain';
import type { GeoJSONSource, Map as MapLibreMap, SymbolLayerSpecification } from 'maplibre-gl';
import type { MapPalette } from '../style/look.ts';
import { ICON_COUNT, ICON_CSS_PX, ICON_PX, iconPixels } from './icons.ts';
import { FLAG_HIDDEN, INSTANCE_BYTES, INSTANCE_FIELD } from './instance-buffer.ts';
import { geodeticFromWorld } from './mercator-grid.ts';
import type { AttachedPointPath, PointPathOptions, PointTick } from './point-path.ts';

/** The zoom of the source's deepest tiles; 0.25 m a unit at latitude 38. */
const SOURCE_MAX_ZOOM = 14;
const PICTURE = 'point-mark-';

interface Point {
  readonly coordinates: [number, number];
  /** Degrees clockwise from true north. */
  readonly heading: number;
  readonly icon: number;
  readonly hidden: boolean;
}

const featureOf = (id: number, { coordinates, ...properties }: Point) => ({
  type: 'Feature' as const,
  properties: { id, ...properties },
  geometry: { type: 'Point' as const, coordinates },
});

/** One `publish` that waits for the source to take its tick. */
interface Publish {
  readonly resolve: () => void;
  readonly reject: (error: unknown) => void;
}

function layerOf(id: string): SymbolLayerSpecification {
  return {
    id,
    type: 'symbol',
    source: id,
    filter: ['!', ['get', 'hidden']],
    layout: {
      'icon-image': ['concat', PICTURE, ['get', 'icon']],
      'icon-rotate': ['get', 'heading'],
      'icon-rotation-alignment': 'map',
      'icon-pitch-alignment': 'viewport',
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'symbol-z-order': 'source',
    },
  };
}

export function createGeoJsonPath(
  map: MapLibreMap,
  id: string,
  palette: MapPalette,
  { origin, capacity }: PointPathOptions,
): AttachedPointPath {
  const latest = new Uint8Array(capacity * INSTANCE_BYTES);
  const view = new DataView(latest.buffer);
  const place = new Float64Array(2);
  const counted = { draws: 0, uploads: 0, uploadBytes: 0, droppedTicks: 0 };
  let count = 0;
  /** What the source holds, or is being given. */
  let held: Point[] = [];
  let isStale = false;
  let isSending = false;
  /** A source that is made anew ends the sending to the one before. */
  let generation = 0;
  // The publishes that wait: for the tick of the diff under way, and for the next one.
  let flying: Publish[] = [];
  let waiting: Publish[] = [];

  const points = (): Point[] =>
    Array.from({ length: count }, (_unused, index) => {
      const at = index * INSTANCE_BYTES;
      geodeticFromWorld(
        origin.x + view.getFloat32(at + INSTANCE_FIELD.curr, true),
        origin.y + view.getFloat32(at + INSTANCE_FIELD.curr + 4, true),
        place,
      );
      return {
        coordinates: [place[0] ?? 0, place[1] ?? 0],
        heading: (view.getUint16(at + INSTANCE_FIELD.currHeading, true) * 360) / 65_536,
        icon: view.getUint8(at + INSTANCE_FIELD.icon),
        hidden: (view.getUint8(at + INSTANCE_FIELD.flags) & FLAG_HIDDEN) !== 0,
      };
    });

  const collection = () => ({
    type: 'FeatureCollection' as const,
    features: held.map((point, index) => featureOf(index, point)),
  });

  /** Gives the source the newest tick. */
  const send = (source: GeoJSONSource): Promise<void> => {
    const before = held;
    held = points();
    counted.uploads += 1;
    if (before.length !== held.length) return source.setData(collection());
    return source.updateData({
      update: held.map((point, index) => ({
        id: index,
        newGeometry: { type: 'Point', coordinates: point.coordinates },
        addOrUpdateProperties: (['heading', 'icon', 'hidden'] as const)
          .filter((key) => key === 'heading' || point[key] !== before[index]?.[key])
          .map((key) => ({ key, value: point[key] })),
      })),
    });
  };

  /** Gives the source one diff at a time until no tick waits. */
  const drain = async (started: number): Promise<void> => {
    while (isStale && started === generation) {
      const source = map.getSource<GeoJSONSource>(id);
      if (source === undefined) break;
      isStale = false;
      flying = waiting;
      waiting = [];
      try {
        await send(source);
        for (const publish of flying) publish.resolve();
      } catch (error) {
        for (const publish of flying) publish.reject(error);
      }
    }
    if (started === generation) isSending = false;
  };

  /** A source that is gone answers no diff: whoever waits for one is let go. */
  const release = (): void => {
    generation += 1;
    isSending = false;
    for (const publish of [...flying, ...waiting]) publish.resolve();
    flying = [];
    waiting = [];
  };

  return {
    publish(tick: PointTick) {
      if (tick.count > capacity) {
        throw new InvariantError('point-source.over-capacity', { data: { count: tick.count } });
      }
      latest.set(new Uint8Array(tick.buffer, 0, tick.count * INSTANCE_BYTES));
      if (isStale) counted.droppedTicks += 1;
      isStale = true;
      count = tick.count;
      // Without a source, `attach` makes one with the newest tick.
      if (map.getSource(id) === undefined) return Promise.resolve();
      const taken = new Promise<void>((resolve, reject) => {
        waiting.push({ resolve, reject });
      });
      if (!isSending) {
        isSending = true;
        void drain(generation);
      }
      return taken;
    },
    setAlpha() {
      // The points stand at the newest tick.
    },
    counters: () => ({ ...counted }),
    attach() {
      if (map.getLayer(id) !== undefined) return;
      release();
      for (let icon = 0; icon < ICON_COUNT; icon += 1) {
        const name = `${PICTURE}${String(icon)}`;
        if (map.hasImage(name)) continue;
        const data = iconPixels(icon, palette);
        map.addImage(
          name,
          { width: ICON_PX, height: ICON_PX, data },
          {
            pixelRatio: ICON_PX / ICON_CSS_PX,
          },
        );
      }
      held = points();
      isStale = false;
      map.addSource(id, {
        type: 'geojson',
        promoteId: 'id',
        maxzoom: SOURCE_MAX_ZOOM,
        data: collection(),
      });
      map.addLayer(layerOf(id));
    },
    lost() {
      release();
    },
    remove() {
      release();
      // A style that is loading holds neither, and the next one is built without them.
      if (map.getLayer(id) !== undefined) map.removeLayer(id);
      if (map.getSource(id) !== undefined) map.removeSource(id);
      count = 0;
    },
  };
}
