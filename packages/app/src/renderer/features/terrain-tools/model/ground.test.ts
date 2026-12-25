import { packFrameOf, type Geodetic } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createStore } from 'zustand/vanilla';
import { TILE_UNITS, tileUnitsOf, type TilePoint } from '@/shared/lib/index.ts';
import { tileLayer } from '@/shared/lib/vector-tile.testing.ts';
import type { TerrainClient, TerrainState } from '@/shared/worker-client/index.ts';
import { nameOf } from '../lib/ground-kinds.ts';
import { placeOf } from '../lib/places.ts';
import { groundOf } from './ground.ts';

const frame = packFrameOf({
  frame: {
    ...{ utmZone: 35, hemisphere: 'N', originEastingM: 500_000, originNorthingM: 4_200_000 },
    ...{ widthM: 6000, heightM: 6000 },
  },
});
const at = (eastM: number, northM: number): Geodetic => {
  const place = placeOf(frame, { xMm: eastM * 1000, yMm: northM * 1000 });
  if (place === null) throw new Error('not on the grid');
  return place;
};

interface Drawn {
  readonly layer: string;
  readonly type: 1 | 3;
  /** Rings by their corners: west, south, east, north, in metres of the grid. */
  readonly rings: readonly (readonly [number, number, number, number])[];
  readonly properties?: Readonly<Record<string, string>>;
}
const DRAWN: readonly Drawn[] = [
  {
    layer: 'landcover',
    type: 3,
    rings: [[2000, 2000, 4000, 4000]],
    properties: { class: 'field' },
  },
  // A wood on the fields, with a clearing.
  {
    ...{ layer: 'landcover', type: 3, properties: { class: 'wood' } },
    rings: [
      [2000, 2000, 3000, 3000],
      [2400, 2400, 2600, 2600],
    ],
  },
  {
    layer: 'landcover',
    type: 3,
    rings: [[3500, 3500, 4000, 4000]],
    properties: { class: 'built' },
  },
  { layer: 'water', type: 3, rings: [[2000, 2000, 2200, 2200]], properties: { class: 'lake' } },
  { layer: 'building', type: 3, rings: [[3600, 3600, 3620, 3620]] },
  {
    ...{ layer: 'place', type: 1, rings: [[3800, 3800, 3800, 3800]] },
    properties: { class: 'village', name: 'Μέση', name_en: 'Mesi' },
  },
  {
    ...{ layer: 'place', type: 1, rings: [[3000, 3000, 3000, 3000]] },
    properties: { class: 'peak', name: 'Summit' },
  },
];

/** The tile of `DRAWN` that `x`, `y` name at `zoom`. */
function tileAt(x: number, y: number, zoom: number): ArrayBuffer {
  const here = (eastM: number, northM: number): TilePoint => {
    const [ux, uy] = tileUnitsOf(at(eastM, northM), zoom);
    return [Math.round(ux - x * TILE_UNITS), Math.round(uy - y * TILE_UNITS)];
  };
  const bytes = ['landcover', 'water', 'building', 'place'].flatMap((name) =>
    tileLayer(
      name,
      DRAWN.filter(({ layer }) => layer === name).map(({ type, rings, properties = {} }) => ({
        ...{ type, properties },
        paths: rings.map(([west, south, east, north]) =>
          type === 1
            ? [here(west, south)]
            : [here(west, south), here(east, south), here(east, north), here(west, north)],
        ),
      })),
    ),
  );
  return new Uint8Array(bytes).buffer;
}

/** A pack with the drawn map and a land cover of cells of 16 m: shrubs in the west, no data in the east. */
function setUp() {
  const read: string[] = [];
  const ready = {
    ...{ status: 'ready', frame },
    manifest: {
      analysisGrid: {
        frame: { cellMm: 1000 },
        layers: [{ key: 'landcover', nativeLevel: 4 }],
        surfaceClasses: [{ code: 20, key: 'scrub', label: 'Shrubland' }],
      },
    },
  } as unknown as TerrainState;
  const service = {
    store: createStore<TerrainState>()(() => ready),
    coverTiles: () => {
      read.push('cover');
      const codes = Uint8Array.from({ length: 512 * 512 }, (_, i) => (i % 512 < 100 ? 20 : 255));
      return Promise.resolve({ ok: true, value: [codes] });
    },
    // A slope that climbs 100 m on each km to the east.
    heightsAt: (points: readonly { readonly xMm: number }[]) =>
      Promise.resolve({ ok: true, value: { groundMm: points.map(({ xMm }) => xMm / 10) } }),
  };
  const tiles = {
    ...{ zoom: 15, hasRoads: false },
    read: (x: number, y: number, zoom = 15) => {
      read.push(`${String(zoom)}/${String(x)}/${String(y)}`);
      return Promise.resolve(tileAt(x, y, zoom));
    },
  };
  // SAFETY: only these parts of the service are used.
  const ground = groundOf({ basemapTiles: () => tiles }, service as unknown as TerrainClient);
  return { ground, read };
}

test(
  'the ground is what the map draws on top, then what the satellite saw, then not known',
  { tags: ['hot:view'] },
  async () => {
    const { ground, read } = setUp();
    const kinds = await Promise.all(
      [
        at(2100, 2100), // lake over wood
        at(2300, 2300), // wood over fields
        at(2500, 2500), // the clearing
        at(3610, 3610), // a building in the village
        at(3700, 3700),
        at(500, 500), // nothing drawn; shrubs seen
        at(5000, 500), // nothing at all
      ].map((place) => ground.kindAt(place)),
    );
    expect(kinds).toEqual(['lake', 'wood', 'field', 'building', 'built', 'scrub', null]);
    // Each tile once, however many places lie on it.
    expect(new Set(read).size).toBe(read.length);
  },
);

test(
  'an area has the shape of its land and the nearest village, not the nearer summit',
  { tags: ['hot:view'] },
  async () => {
    const { ground } = setUp();
    const { kind, shape, nearest } = await ground.areaAt(at(3000, 3000));
    expect({ kind, shape }).toEqual({ kind: 'field', shape: 'hilly' });
    expect(nearest?.distanceM).toBeCloseTo(Math.hypot(800, 800), -1);
    expect(nearest?.eighth).toBe(5);
    expect(nearest && [nameOf(nearest.place, 'en'), nameOf(nearest.place, 'el')]).toEqual([
      'Mesi',
      'Μέση',
    ]);
  },
);
