/**
 * The kind of ground at places of the map (M2 plan, T38).
 *
 * @remarks
 * Owns: asking for the vector tiles, the land cover tiles and the heights that say it, and what is kept of
 * them for the next question.
 * Does not own: the rules (`../lib/ground-kinds.ts`) or words (`../ui/area-readout.tsx`).
 * Runs in: Electron renderer.
 *
 * The map's own data is asked first, because people drew it; the land cover, which a satellite saw, fills
 * what it leaves open. A pack without that layer says only what its map knows.
 */
import type { Geodetic } from '@miltiadis/domain';
import { featuresOfTile, TILE_UNITS, tileUnitsOf, type TilePoint } from '@/shared/lib/index.ts';
import type { BasemapTiles, MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient, TerrainState } from '@/shared/worker-client/index.ts';
import {
  GROUND_LAYERS,
  isGroundKind,
  LAND_PLACES,
  landShapeOf,
  mappedKind,
  namedPlacesOf,
  nearestOf,
  type GroundKind,
  type GroundLayers,
  type LandShape,
  type NamedPlace,
  type NearestPlace,
} from '../lib/ground-kinds.ts';
import { gridPointOf, type GridPlace } from '../lib/places.ts';

export interface GroundArea {
  /** Null where no data says it. */
  readonly kind: GroundKind | null;
  readonly shape: LandShape | null;
  readonly nearest: NearestPlace | null;
}

/** Every place with a name stands in the tiles from this zoom on; one of them is about 7 km wide. */
const PLACE_ZOOM = 12;
const NEAR_TILES = [-1, 0, 1];
/** Tiles kept for the next question, of each sort: a line across a pack passes more, a pointer few. */
const MOST_KEPT = 48;
/** The shape of the land is worked out once for squares of this side. */
const SHAPE_CELL_MM = 100_000;
const COVER_CELLS = 512;

type ReadyTerrain = Extract<TerrainState, { status: 'ready' }>;

/** What was read last, by key; a read that fails is asked again. */
function keptOf<T>() {
  const kept = new Map<string, Promise<T>>();
  return (key: string, read: () => Promise<T>): Promise<T> => {
    const known = kept.get(key);
    if (known !== undefined) {
      kept.delete(key);
      kept.set(key, known);
      return known;
    }
    const asked = read();
    kept.set(key, asked);
    asked.catch(() => kept.delete(key));
    const [oldest] = kept.keys();
    if (kept.size > MOST_KEPT && oldest !== undefined) kept.delete(oldest);
    return asked;
  };
}

const placeAt = ([x, y]: TilePoint, zoom: number): Geodetic => {
  const world = 2 ** zoom * TILE_UNITS;
  return {
    latDeg: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / world))) * 180) / Math.PI,
    lonDeg: (x / world) * 360 - 180,
  };
};

/** Everything that is kept belongs to one opening of a pack. */
function memoryOf(tiles: BasemapTiles | null, state: ReadyTerrain | null) {
  return {
    ...{ tiles, state },
    ground: keptOf<GroundLayers>(),
    places: keptOf<readonly NamedPlace[]>(),
    cover: keptOf<Uint8Array | null>(),
    shapes: keptOf<LandShape | null>(),
  };
}
type Memory = ReturnType<typeof memoryOf>;

async function mappedAt({ tiles, ground }: Memory, place: Geodetic): Promise<GroundKind | null> {
  if (tiles === null) return null;
  const [x, y] = tileUnitsOf(place, tiles.zoom);
  const [col, row] = [Math.floor(x / TILE_UNITS), Math.floor(y / TILE_UNITS)];
  const layers = await ground([col, row].join('/'), async () =>
    featuresOfTile(new Uint8Array(await tiles.read(col, row)), GROUND_LAYERS),
  );
  return mappedKind(layers, [x - col * TILE_UNITS, y - row * TILE_UNITS]);
}

async function coveredAt(
  { state, cover }: Memory,
  terrain: TerrainClient,
  at: GridPlace | null,
): Promise<GroundKind | null> {
  const grid = state?.manifest.analysisGrid;
  const layer = grid?.layers.find(({ key }) => key === 'landcover');
  if (grid === undefined || grid === null || layer === undefined || at === null) return null;
  const level = layer.nativeLevel;
  const cellMm = grid.frame.cellMm * 2 ** level;
  const [x, y] = [Math.floor(at.xMm / cellMm), Math.floor(at.yMm / cellMm)];
  const [col, row] = [Math.floor(x / COVER_CELLS), Math.floor(y / COVER_CELLS)];
  const codes = await cover([col, row].join('/'), async () => {
    const answer = await terrain.coverTiles([{ level, col, row }]);
    if (!answer.ok) throw new Error(answer.error.code);
    return answer.value[0] ?? null;
  });
  const code = codes?.[(y % COVER_CELLS) * COVER_CELLS + (x % COVER_CELLS)];
  const key = grid.surfaceClasses.find((each) => each.code === code)?.key;
  return isGroundKind(key) ? key : null;
}

async function nearestTo({ tiles, places }: Memory, at: Geodetic): Promise<NearestPlace | null> {
  if (tiles === null) return null;
  const zoom = Math.min(PLACE_ZOOM, tiles.zoom);
  const [x, y] = tileUnitsOf(at, zoom);
  const [col, row] = [Math.floor(x / TILE_UNITS), Math.floor(y / TILE_UNITS)];
  const around = NEAR_TILES.flatMap((dx) =>
    NEAR_TILES.map((dy) => {
      const [tileX, tileY] = [col + dx, row + dy];
      return places([tileX, tileY].join('/'), async () => {
        const bytes = new Uint8Array(await tiles.read(tileX, tileY, zoom));
        const named = featuresOfTile(bytes, ['place']).get('place') ?? [];
        const corner = [tileX * TILE_UNITS, tileY * TILE_UNITS] as const;
        return namedPlacesOf(named, ([px, py]) => placeAt([corner[0] + px, corner[1] + py], zoom));
      });
    }),
  );
  return nearestOf((await Promise.all(around)).flat(), at);
}

function shapeAt(
  { shapes }: Memory,
  terrain: TerrainClient,
  at: GridPlace | null,
): Promise<LandShape | null> {
  if (at === null) return Promise.resolve(null);
  const [col, row] = [Math.floor(at.xMm / SHAPE_CELL_MM), Math.floor(at.yMm / SHAPE_CELL_MM)];
  return shapes([col, row].join('/'), async () => {
    const answer = await terrain.heightsAt(
      LAND_PLACES.map(([eastM, northM]) => ({
        xMm: (col + 0.5) * SHAPE_CELL_MM + eastM * 1000,
        yMm: (row + 0.5) * SHAPE_CELL_MM + northM * 1000,
      })),
    );
    if (!answer.ok) throw new Error(answer.error.code);
    return landShapeOf(answer.value.groundMm);
  });
}

/** What cannot be read says nothing; the adapter and the service tell of files that stopped answering. */
const orNull = <T>(asked: Promise<T | null>): Promise<T | null> => asked.catch(() => null);

export interface GroundTeller {
  kindAt(place: Geodetic): Promise<GroundKind | null>;
  /** The kind at each of `places`, in their order. */
  kindsAt(places: readonly Geodetic[]): Promise<readonly (GroundKind | null)[]>;
  areaAt(place: Geodetic): Promise<GroundArea>;
}

/** `map` and `terrain` show the same pack, or one of them is a moment behind. */
export function groundOf(
  map: Pick<MapAdapter, 'basemapTiles'>,
  terrain: TerrainClient,
): GroundTeller {
  let memory = memoryOf(null, null);
  const current = (): Memory => {
    const tiles = map.basemapTiles();
    const state = terrain.store.getState();
    const ready = state.status === 'ready' ? state : null;
    if (memory.tiles !== tiles || memory.state !== ready) memory = memoryOf(tiles, ready);
    return memory;
  };
  const gridPlaceOf = ({ state }: Memory, place: Geodetic): GridPlace | null =>
    state === null ? null : gridPointOf(state.frame, place);
  const kindIn = async (now: Memory, place: Geodetic): Promise<GroundKind | null> =>
    (await orNull(mappedAt(now, place))) ??
    (await orNull(coveredAt(now, terrain, gridPlaceOf(now, place))));

  return {
    kindAt: (place) => kindIn(current(), place),
    kindsAt(places) {
      const now = current();
      return Promise.all(places.map((place) => kindIn(now, place)));
    },
    async areaAt(place) {
      const now = current();
      const [kind, shape, nearest] = await Promise.all([
        kindIn(now, place),
        orNull(shapeAt(now, terrain, gridPlaceOf(now, place))),
        orNull(nearestTo(now, place)),
      ]);
      return { kind, shape: kind === 'sea' ? null : shape, nearest };
    },
  };
}
