/**
 * The packs of the region as outlines on the map (M16 plan T05).
 *
 * @remarks
 * Owns: the edge and the name of each pack, how both look, and which pack a place lies on.
 * Does not own: the overlay (`shared/map-adapter`) or which packs there are (`../model/region.ts`).
 * Runs in: Electron renderer. Pure.
 *
 * One source holds all of them, so that many packs cost no more than one (`docs/performance/neighbouring-packs.md`).
 */
import { packFrameOf, type ExtentE7, type Geodetic, type ItemId } from '@miltiadis/domain';
import {
  frameRing,
  isOnPack,
  type OpenPack,
  type PackState,
} from '@/entities/terrain-pack/index.ts';
import { gridPointOf } from '@/shared/lib/index.ts';
import type { MapPalette, OverlayData, OverlayLayerSpec } from '@/shared/map-adapter/index.ts';
import type { RegionState } from '../model/region.ts';

/** The name of the overlay; it is for the screen, and no picture or print shows it. */
export const OUTLINES = 'region-packs';

const isWorking: ['get', string] = ['get', 'isWorking'];
/** The open pack over its neighbours, whose edges it shares. */
const LINE = {
  'line-join': 'round',
  'line-sort-key': ['case', isWorking, 1, 0],
} as const satisfies OverlayLayerSpec['layout'];

/** From this zoom on one pack fills the screen, and its name would stand over what is looked at. */
const NAMED_TO_ZOOM = 11;

export const outlineLayers = (color: MapPalette): readonly OverlayLayerSpec[] => [
  {
    id: 'region-packs-casing',
    type: 'line',
    layout: LINE,
    paint: {
      'line-color': ['case', isWorking, color['map-drawing-black'], color['map-halo']],
      'line-width': ['case', isWorking, 6, 4],
      'line-opacity': 0.8,
    },
  },
  {
    id: 'region-packs-edge',
    type: 'line',
    layout: LINE,
    paint: {
      'line-color': ['case', isWorking, color['map-drawing'], color['map-friendly']],
      'line-width': ['case', isWorking, 3.5, 2],
    },
  },
  {
    id: 'region-packs-name',
    type: 'symbol',
    filter: ['has', 'name'],
    maxzoom: NAMED_TO_ZOOM,
    layout: {
      'text-field': ['get', 'name'],
      'text-size': 14,
      'text-max-width': 9,
      'symbol-sort-key': ['case', isWorking, 0, 1],
    },
    paint: {
      'text-color': color['map-ink'],
      'text-halo-color': color['map-halo'],
      'text-halo-width': 2,
    },
  },
];

const boxRing = (extent: ExtentE7): readonly [number, number][] => {
  const [west, south] = [extent.minLonE7 / 1e7, extent.minLatE7 / 1e7];
  const [east, north] = [extent.maxLonE7 / 1e7, extent.maxLatE7 / 1e7];
  return [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ];
};

type Packs = Pick<PackState, 'pack' | 'beside'>;

/** The packs on the map in the order in which they count, the open one first. */
const openOnes = ({ pack, beside }: Packs) => (pack === null ? [] : [pack, ...beside]);

/** Whether `row` is on the map as far as a person can tell: the open pack, or one that is not hidden. */
const shownRows = ({ rows, hidden }: RegionState, { pack }: Packs) =>
  rows.filter(({ item, uid }) => item === pack?.item || !hidden.has(uid));

/**
 * The outlines of the packs that are not hidden; none while there is only one. An open pack is outlined by its
 * edge, another by the box that the library knows of it.
 */
export function outlinesOf(region: RegionState, packs: Packs): OverlayData {
  const open = openOnes(packs);
  const rows = shownRows(region, packs);
  if (rows.length < 2) return { type: 'FeatureCollection', features: [] };
  return {
    type: 'FeatureCollection',
    features: rows.flatMap(({ item, name, extent }) => {
      const found = open.find((pack) => pack.item === item);
      const coordinates = found === undefined ? boxRing(extent) : frameRing(found.manifest);
      const centre = [
        (extent.minLonE7 + extent.maxLonE7) / 2e7,
        (extent.minLatE7 + extent.maxLatE7) / 2e7,
      ] as const;
      const properties = { isWorking: item === packs.pack?.item };
      return [
        {
          type: 'Feature' as const,
          properties,
          geometry: { type: 'LineString' as const, coordinates },
        },
        {
          type: 'Feature' as const,
          properties: { ...properties, name },
          geometry: { type: 'Point' as const, coordinates: centre },
        },
      ];
    }),
  };
}

/** The pack whose ground is seen at `at`; null on the open one, and where there is none. */
export function packAt(region: RegionState, packs: Packs, at: Geodetic): ItemId | null {
  const rows = shownRows(region, packs);
  const seen =
    openOnes(packs).find(({ manifest }) => isOnPack(manifest, at)) ??
    rows.find(({ extent }) => isOnPack({ extentE7: extent }, at));
  return seen === undefined || seen.item === packs.pack?.item ? null : seen.item;
}

/**
 * Another pack than the open one that holds all of `places`, or with `isAnyEnough` one of those that the open one
 * does not hold; null where there is none.
 */
export function packOver(
  region: RegionState,
  packs: Packs,
  places: readonly Geodetic[],
  isAnyEnough = false,
): RegionState['rows'][number] | null {
  const open = openOnes(packs);
  const own = packs.pack;
  const isOnFrame = ({ manifest }: OpenPack, at: Geodetic): boolean =>
    gridPointOf(packFrameOf(manifest), at) !== null;
  const lacks = (at: Geodetic): boolean => own === null || !isOnFrame(own, at);
  const holds = (row: RegionState['rows'][number]): boolean => {
    // The box of a pack reaches over its edge, so it only counts for one that is not open.
    const found = open.find(({ item }) => item === row.item);
    const has = (at: Geodetic): boolean =>
      found === undefined ? isOnPack({ extentE7: row.extent }, at) : isOnFrame(found, at);
    return isAnyEnough ? places.some((at) => lacks(at) && has(at)) : places.every(has);
  };
  return (
    shownRows(region, packs).find((row) => row.item !== packs.pack?.item && holds(row)) ?? null
  );
}
