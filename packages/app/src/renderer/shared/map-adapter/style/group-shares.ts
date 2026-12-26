/**
 * Layer groups of a map that are there in part, as when a video fades one in (M2 plan 1.11, T105).
 *
 * @remarks
 * Owns: `createGroupShares`: every opacity of the layers of a group times its share, and what they were before;
 * the names under a map sheet while a video shows none.
 * Does not own: which groups the map shows otherwise (`../index.ts`) or when one fades (`features/toggle-layers`).
 * Runs in: Electron renderer.
 *
 * INVARIANT: a new style has the opacities as they were designed, so `again` must follow every one, once.
 */
import type { FilterSpecification, LayerSpecification, Map as MapLibreMap } from 'maplibre-gl';
import { filterBefore } from './fragments/sheets.ts';
import { groupOf, type MapGroupId } from './group.ts';
import { times } from './grown.ts';

/** How much of a group is there, 0 to 1; a group that is not named is as the map has it. */
export type GroupShares = ReadonlyMap<MapGroupId, number>;

/** What makes a layer of each kind fainter, with its usual value. */
const FAINTER: Partial<Record<LayerSpecification['type'], Readonly<Record<string, number>>>> = {
  fill: { 'fill-opacity': 1 },
  line: { 'line-opacity': 1 },
  symbol: { 'text-opacity': 1, 'icon-opacity': 1 },
  circle: { 'circle-opacity': 1, 'circle-stroke-opacity': 1 },
  raster: { 'raster-opacity': 1 },
  // It has no opacity; without strength it is not there.
  hillshade: { 'hillshade-exaggeration': 0.5 },
  'fill-extrusion': { 'fill-extrusion-opacity': 1 },
};

const AT_ONCE = { duration: 0, delay: 0 };

export interface FadingGroups {
  readonly set: (shares: GroupShares) => void;
  readonly now: () => GroupShares;
  /** Puts the shares on a style that has just been set; what is on the map is taken for its design. */
  readonly again: () => void;
}

/** `show` makes a layer visible or not; `isUsual` says whether the map shows a group that has no share. */
export function createGroupShares(
  map: MapLibreMap,
  show: (layerId: string, isVisible: boolean) => void,
  isUsual: (group: MapGroupId) => boolean,
): FadingGroups {
  let shares: GroupShares = new Map();
  /** The values that a layer had before it was made fainter. */
  const designed = new Map<string, ReadonlyMap<string, unknown>>();

  const paint = (id: string, share: number): void => {
    // SAFETY: every name in the table is a paint property of the layers of its kind.
    const nameOf = (name: string) => name as 'fill-opacity';
    let its = designed.get(id);
    if (its === undefined) {
      const usual = Object.entries(
        FAINTER[map.getLayer(id)?.type as LayerSpecification['type']] ?? {},
      );
      its = new Map(
        usual.map(([name, value]) => [name, map.getPaintProperty(id, nameOf(name)) ?? value]),
      );
      designed.set(id, its);
    }
    for (const [name, value] of its) {
      // At once: the share is the moment's own, and MapLibre would come to it only after a while.
      map.setPaintProperty(id, nameOf(`${name}-transition`), AT_ONCE as unknown as number);
      map.setPaintProperty(id, nameOf(name), times(value, share) as number);
    }
  };
  const apply = (groups: ReadonlySet<MapGroupId>): void => {
    if (groups.size === 0) return;
    for (const id of map.getLayersOrder()) {
      const group = groupOf(map.getLayer(id) ?? {});
      if (group === undefined || !groups.has(group)) continue;
      const share = shares.get(group);
      // Whether blocks are there at all follows from the ground, which may be flat.
      const isBlock = map.getLayer(id)?.type === 'fill-extrusion';
      if (!isBlock) show(id, share === undefined ? isUsual(group) : share > 0);
      if (share !== 0 || isBlock) paint(id, share ?? 1);
      // From now on others may change what it had, such as the strength of a photo.
      if (share === undefined) designed.delete(id);
    }
  };
  /** The filters of names that stand aside for a sheet, while a video shows none and they stand as ever. */
  const aside = new Map<string, FilterSpecification>();
  const nameAll = (): void => {
    if (shares.get('sheets') !== 0) {
      for (const [id, filter] of aside) if (map.getLayer(id)) map.setFilter(id, filter);
      aside.clear();
      return;
    }
    for (const id of map.getLayersOrder()) {
      const filter = map.getFilter(id);
      const own = filterBefore(filter);
      if (!filter || own === undefined) continue;
      aside.set(id, filter);
      map.setFilter(id, own);
    }
  };
  return {
    set(next) {
      const before = shares;
      shares = next;
      const named = new Set([...before.keys(), ...next.keys()]);
      apply(new Set([...named].filter((group) => before.get(group) !== next.get(group))));
      if ((before.get('sheets') === 0) !== (next.get('sheets') === 0)) nameAll();
    },
    now: () => shares,
    again() {
      designed.clear();
      aside.clear();
      apply(new Set(shares.keys()));
      if (shares.get('sheets') === 0) nameAll();
    },
  };
}
