/**
 * What the map's own data says of the ground at a place (M2 plan, T38).
 *
 * @remarks
 * Owns: the kinds of ground and which one counts where several lie on each other; the shape of the land
 * from its heights; the nearest named place.
 * Does not own: reading tiles (`shared/lib/vector-tile.ts`), asking for them (`../model/ground.ts`) or
 * words.
 * Runs in: Electron renderer.
 *
 * @see `docs/decisions/0072-the-kind-of-ground-under-the-pointer.md`
 */
import { bearingToWholeDegrees, geodesicInverse, type Geodetic } from '@miltiadis/domain';
import { FEATURE_TYPE, type TileFeature, type TilePoint } from '@/shared/lib/index.ts';

/** `water` is water that only the satellite saw; the map tells the sea, lakes and rivers apart. */
export const GROUND_KINDS = [
  ...(['building', 'sea', 'lake', 'river', 'water'] as const),
  ...(['built', 'wood', 'scrub', 'field', 'open', 'grass'] as const),
  ...(['rock', 'sand', 'bare', 'wetland', 'mangrove', 'moss', 'snow'] as const),
] as const;
export type GroundKind = (typeof GROUND_KINDS)[number];

export const isGroundKind = (key: unknown): key is GroundKind =>
  GROUND_KINDS.some((kind) => kind === key);

/** The layers that say what the ground is. */
export const GROUND_LAYERS = ['building', 'water', 'landcover'] as const;
export type GroundLayers = ReadonlyMap<(typeof GROUND_LAYERS)[number], readonly TileFeature[]>;

/** Whether the rings go round the point: an odd number of their sides lies to the west of it. */
function isIn({ type, paths }: TileFeature, [x, y]: TilePoint): boolean {
  if (type !== FEATURE_TYPE.area) return false;
  let isInside = false;
  for (const ring of paths) {
    let from = ring.at(-1);
    for (const to of ring) {
      if (from !== undefined && from[1] > y !== to[1] > y) {
        const crossing = to[0] + ((y - to[1]) / (from[1] - to[1])) * (from[0] - to[0]);
        if (crossing < x) isInside = !isInside;
      }
      from = to;
    }
  }
  return isInside;
}

/** What the map shows at a point of a tile: a building before water before the cover that is drawn last. */
export function mappedKind(layers: GroundLayers, at: TilePoint): GroundKind | null {
  for (const layer of GROUND_LAYERS) {
    const found = layers.get(layer)?.findLast((feature) => isIn(feature, at));
    if (found === undefined) continue;
    const kind = layer === 'building' ? 'building' : found.properties.get('class');
    if (isGroundKind(kind)) return kind;
  }
  return null;
}

/** How far round a place its land is looked at, and the height differences that part its shapes. */
export const LAND_RADIUS_M = 1000;
const FLAT_UNDER_MM = 50_000;
const HILLY_UNDER_MM = 300_000;
const LAND_STEP_M = 125;

export type LandShape = 'flat' | 'hilly' | 'mountains';

/** The places round one, in metres east and north of it, at which its land is looked at. */
export const LAND_PLACES: readonly TilePoint[] = (() => {
  const places: TilePoint[] = [];
  for (let north = -LAND_RADIUS_M; north <= LAND_RADIUS_M; north += LAND_STEP_M) {
    for (let east = -LAND_RADIUS_M; east <= LAND_RADIUS_M; east += LAND_STEP_M) {
      if (Math.hypot(east, north) <= LAND_RADIUS_M) places.push([east, north]);
    }
  }
  return places;
})();

/** Null where fewer than half of the heights are known, as beside the edge of a pack. */
export function landShapeOf(heightsMm: readonly (number | null)[]): LandShape | null {
  const known = heightsMm.filter((height) => height !== null);
  if (known.length * 2 < LAND_PLACES.length) return null;
  const reliefMm = Math.max(...known) - Math.min(...known);
  if (reliefMm < FLAT_UNDER_MM) return 'flat';
  return reliefMm < HILLY_UNDER_MM ? 'hilly' : 'mountains';
}

/** The kinds of named places, the largest first. */
export const PLACE_KINDS = ['city', 'town', 'village', 'hamlet', 'peak'] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

/** Built-up ground so near the point of a place is called by its name alone. UNITS: metres. */
const PLACE_REACH_M: Readonly<Record<PlaceKind, number>> = {
  ...{ city: 5000, town: 2000, village: 1000, hamlet: 500 },
  peak: 0,
};

export interface NamedPlace {
  readonly kind: PlaceKind;
  readonly names: ReadonlyMap<string, string | number>;
  readonly at: Geodetic;
  readonly reachM: number;
}

/** The towns, villages and summits with a name among the features of the layer `place`. */
export const namedPlacesOf = (
  features: readonly TileFeature[],
  placeAt: (point: TilePoint) => Geodetic,
): readonly NamedPlace[] =>
  features.flatMap(({ properties, paths }) => {
    const kind = PLACE_KINDS.find((each) => each === properties.get('class'));
    const point = paths[0]?.[0];
    const isNamed =
      properties.has('name') || properties.has('name_el') || properties.has('name_en');
    if (kind === undefined || point === undefined || !isNamed) return [];
    return [{ kind, names: properties, at: placeAt(point), reachM: PLACE_REACH_M[kind] }];
  });

/** The name as the map writes it in that language. */
export function nameOf({ names }: NamedPlace, locale: string): string {
  const order = locale === 'el' ? ['name_el', 'name', 'name_en'] : ['name_en', 'name', 'name_el'];
  return String(order.map((key) => names.get(key)).find((name) => name !== undefined) ?? '');
}

export interface NearestPlace {
  readonly place: NamedPlace;
  readonly distanceM: number;
  /** The eighth of the compass in which `from` lies as seen from the place: 0 is north, 2 east. */
  readonly eighth: number;
}

export function nearestOf(places: readonly NamedPlace[], from: Geodetic): NearestPlace | null {
  let nearest: NearestPlace | null = null;
  for (const place of places) {
    const line = geodesicInverse(place.at, from);
    if (!line.ok || line.value.distanceM >= (nearest?.distanceM ?? Infinity)) continue;
    const { distanceM, initial } = line.value;
    nearest = { place, distanceM, eighth: Math.round(bearingToWholeDegrees(initial) / 45) % 8 };
  }
  return nearest;
}
