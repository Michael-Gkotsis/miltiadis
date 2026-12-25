/**
 * Which packs of the library are drawn beside the open one (M16 plan T03).
 *
 * @remarks
 * Owns: the choice for a view: those near the screen, no more than a cap, and the order in which they count.
 * Does not own: opening them (`region.ts`) or drawing them (`shared/map-adapter`).
 * Runs in: Electron renderer. Pure.
 *
 * What a pack costs in memory is its tiles, and those follow the screen; an open one costs a handle for each
 * file and a directory for each archive. So the ones that are far away are closed.
 */
import type { ExtentE7, ItemId, PackSummary } from '@miltiadis/domain';
import type { SeenGround } from '@/shared/map-adapter/index.ts';

/** The most packs beside the open one. The core holds 16 mounts (`main/packs/mounts.ts`). */
export const MOST_BESIDE = 12;
/** The coarsest zoom of the archives: further out there is nothing to draw but outlines. */
const DRAWN_FROM_ZOOM = 8;
/** A pack is opened within half a screen of the view and closed beyond a whole one, so that no small movement does both. */
const NEAR = { opened: 1, closed: 0.5 } as const;
const KEPT_ZOOMS = 0.5;

/** A row that can be drawn: its files are whole, and where it lies is known. */
export type RegionPack = PackSummary & {
  readonly uid: string;
  readonly extent: ExtentE7;
  readonly contentHash: string;
};

/** Whether a row can be drawn on the map, a pack or an overview. */
export const isDrawable = (row: PackSummary): row is RegionPack =>
  row.status === 'ok' && row.uid !== null && row.extent !== null && row.contentHash !== null;

/** What the choice depends on. */
export interface NearRequest {
  readonly rows: readonly RegionPack[];
  /** That of the window, and those of pictures that are being made. */
  readonly views: readonly SeenGround[];
  /** The open pack. */
  readonly working: { readonly contentHash: string; readonly extentE7: ExtentE7 };
  /** Items that are drawn beside it now. */
  readonly drawn: ReadonlySet<ItemId>;
  /** Items that are not to be drawn: a person hid them, or their files do not answer. */
  readonly without: ReadonlySet<ItemId>;
}

const isWithin = (inner: ExtentE7, outer: ExtentE7): boolean =>
  inner.minLonE7 >= outer.minLonE7 &&
  inner.maxLonE7 <= outer.maxLonE7 &&
  inner.minLatE7 >= outer.minLatE7 &&
  inner.maxLatE7 <= outer.maxLatE7;

/** The finer heights count first, then the later pack. */
function byWorth(a: RegionPack, b: RegionPack): number {
  const cell = (row: RegionPack): number => row.finestCellMm ?? Number.MAX_SAFE_INTEGER;
  return cell(a) - cell(b) || b.modifiedAtMs - a.modifiedAtMs || a.item - b.item;
}

/** The packs to draw beside the open one, in the order in which they count. */
export function nearPacks({
  rows,
  views,
  working,
  drawn,
  without,
}: NearRequest): readonly RegionPack[] {
  /** How far a pack lies from the middle of the nearest view, in views: 0 in it, 0.5 at the edge of the screen. */
  const awayOf = ({ item, extent }: RegionPack): number => {
    const beyond = (at: number, from: number, to: number): number =>
      Math.max(0, from / 1e7 - at, at - to / 1e7);
    const zoom = DRAWN_FROM_ZOOM - (drawn.has(item) ? KEPT_ZOOMS : 0);
    return Math.min(
      ...views
        .filter((view) => view.zoom >= zoom)
        .map(({ west, south, east, north }) =>
          Math.max(
            beyond((east + west) / 2, extent.minLonE7, extent.maxLonE7) / (east - west),
            beyond((north + south) / 2, extent.minLatE7, extent.maxLatE7) / (north - south),
          ),
        ),
    );
  };
  const isNear = (row: RegionPack): boolean =>
    awayOf(row) <= NEAR.opened + (drawn.has(row.item) ? NEAR.closed : 0);
  const chosen: RegionPack[] = [];
  for (const row of rows.filter((each) => !without.has(each.item) && isNear(each)).sort(byWorth)) {
    // Under a pack that counts more, nothing of it would show; a copy lies under its original.
    const isHidden = [working.extentE7, ...chosen.map(({ extent }) => extent)].some((extent) =>
      isWithin(row.extent, extent),
    );
    if (row.contentHash !== working.contentHash && !isHidden) chosen.push(row);
  }
  const nearest = [...chosen].sort((a, b) => awayOf(a) - awayOf(b)).slice(0, MOST_BESIDE);
  return chosen.filter((row) => nearest.includes(row));
}

/** The overview to draw under the packs: the latest that has ground in one of the views; null without one. */
export function overviewFor(
  rows: readonly RegionPack[],
  views: readonly SeenGround[],
): RegionPack | null {
  const isSeen = ({ extent }: RegionPack): boolean =>
    views.some(
      ({ west, south, east, north }) =>
        extent.minLonE7 / 1e7 < east &&
        extent.maxLonE7 / 1e7 > west &&
        extent.minLatE7 / 1e7 < north &&
        extent.maxLatE7 / 1e7 > south,
    );
  return rows.filter(isSeen).sort(byWorth)[0] ?? null;
}
