/**
 * Which packs of the library are drawn beside the open one (M16 plan T03).
 *
 * @remarks
 * Owns: the choice for a view: those near the screen, no more than a cap, and the order in which they count;
 * which views of a video to ask for (`thinned`), whether the choice for all of them lacks one
 * (`isLacking`), and which ones a crowded view goes without (`leftOutOf`).
 * Does not own: opening them (`region.ts`) or drawing them (`shared/map-adapter`).
 * Runs in: Electron renderer. Pure.
 *
 * What a pack costs in memory is its tiles, and those follow the screen; an open one costs a handle for each
 * file and a directory for each archive. So the ones that are far away are closed.
 */
import type { ExtentE7, ItemId, PackManifest, PackSummary } from '@miltiadis/domain';
import type { SeenGround } from '@/shared/map-adapter/index.ts';

/** The most packs beside the open one. The core holds 16 mounts (`main/packs/mounts.ts`). */
export const MOST_BESIDE = 12;
/** The first zoom of the archives of a pack (8 in older ones): further out there is nothing to draw but outlines. */
const DRAWN_FROM_ZOOM = 5;
/** Further out a view takes in a whole region, and may show fewer packs than it has. */
const COMPLETE_FROM_ZOOM = 8;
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
  readonly working: Pick<PackManifest, 'contentHash' | 'extentE7' | 'frame'>;
  /** Items that are drawn beside it now. */
  readonly drawn: ReadonlySet<ItemId>;
  /** Items that are not to be drawn: a person hid them, or their files do not answer. */
  readonly without: ReadonlySet<ItemId>;
}

/** The ground of a pack: a rectangle of its zone, of which the extent is the box around it. */
interface Lying {
  readonly extent: ExtentE7;
  readonly utmZone: number | null;
}

/**
 * Whether `inner` lies under `outer` for certain. A frame leans in its extent, by up to 2 degrees, so the corners
 * of the extent are not its ground: what the lean can take away is left off on every side.
 */
function isUnder(inner: Lying, outer: Lying): boolean {
  const { minLonE7, maxLonE7, minLatE7, maxLatE7 } = outer.extent;
  const [a, b] = [inner.extent, outer.extent];
  const isSame =
    inner.utmZone === outer.utmZone &&
    (['minLonE7', 'maxLonE7', 'minLatE7', 'maxLatE7'] as const).every(
      (side) => a[side] === b[side],
    );
  if (isSame) return true;
  if (outer.utmZone === null) return false;
  const middleE7 = (outer.utmZone * 6 - 183) * 1e7;
  const offE7 = Math.max(Math.abs(minLonE7 - middleE7), Math.abs(maxLonE7 - middleE7));
  const radians = Math.PI / 180e7;
  const highest = Math.max(Math.abs(minLatE7), Math.abs(maxLatE7)) * radians;
  const lean = offE7 * radians * Math.sin(highest);
  const lonE7 = ((maxLatE7 - minLatE7) * lean) / Math.cos(highest);
  const latE7 = (maxLonE7 - minLonE7) * lean;
  return (
    a.minLonE7 >= minLonE7 + lonE7 &&
    a.maxLonE7 <= maxLonE7 - lonE7 &&
    a.minLatE7 >= minLatE7 + latE7 &&
    a.maxLatE7 <= maxLatE7 - latE7
  );
}

/** The finer heights count first, then the later pack. */
export function byWorth(a: RegionPack, b: RegionPack): number {
  const cell = (row: RegionPack): number => row.finestCellMm ?? Number.MAX_SAFE_INTEGER;
  return cell(a) - cell(b) || b.modifiedAtMs - a.modifiedAtMs || a.item - b.item;
}

/** How far a pack lies from the middle of the nearest of `views`, in views: 0 in it, 0.5 at the edge of the screen. */
function awayFrom(extent: ExtentE7, views: readonly SeenGround[]): number {
  const beyond = (at: number, from: number, to: number): number =>
    Math.max(0, from / 1e7 - at, at - to / 1e7);
  let least = Infinity;
  for (const { west, south, east, north } of views) {
    const away = Math.max(
      beyond((east + west) / 2, extent.minLonE7, extent.maxLonE7) / (east - west),
      beyond((north + south) / 2, extent.minLatE7, extent.maxLatE7) / (north - south),
    );
    least = Math.min(least, away);
  }
  return least;
}

/** The packs to draw beside the open one, `most` of them at most, in the order in which they count. */
export function nearPacks(
  { rows, views, working, drawn, without }: NearRequest,
  most = MOST_BESIDE,
): readonly RegionPack[] {
  const awayOf = ({ item, extent }: RegionPack): number => {
    const zoom = DRAWN_FROM_ZOOM - (drawn.has(item) ? KEPT_ZOOMS : 0);
    return awayFrom(
      extent,
      views.filter((view) => view.zoom >= zoom),
    );
  };
  const isNear = (row: RegionPack): boolean =>
    awayOf(row) <= NEAR.opened + (drawn.has(row.item) ? NEAR.closed : 0);
  const open = { extent: working.extentE7, utmZone: working.frame.utmZone };
  const chosen: RegionPack[] = [];
  for (const row of rows.filter((each) => !without.has(each.item) && isNear(each)).sort(byWorth)) {
    // Under a pack that counts more, nothing of it would show; a copy lies under its original.
    const isHidden = [open, ...chosen].some((above) => isUnder(row, above));
    if (row.contentHash !== working.contentHash && !isHidden) chosen.push(row);
  }
  const nearest = [...chosen].sort((a, b) => awayOf(a) - awayOf(b)).slice(0, most);
  return chosen.filter((row) => nearest.includes(row));
}

/** Whether ground of the pack lies on the screen of `view`. */
const isShown = ({ extent }: RegionPack, view: SeenGround): boolean =>
  awayFrom(extent, [view]) <= 0.5;

/** Whether a picture of `view` has to show every pack that it would show alone. */
export const isCloseUp = ({ zoom }: SeenGround): boolean => zoom >= COMPLETE_FROM_ZOOM;

/** UNITS: views. Closer than this, two views need the same packs: one is opened from further away. */
const SAME_VIEW = 0.25;

/**
 * `views` of a video without those that lie on the one before, so that an hour of them is asked for quickly. One
 * that shows a pack of `rows` which the one before does not show is kept, however close it lies, and so is the first close one
 * after a wide one: the close ones have their packs first.
 */
export function thinned(
  views: readonly SeenGround[],
  rows: readonly RegionPack[],
): readonly SeenGround[] {
  const kept: SeenGround[] = [];
  let lastShown = new Set<RegionPack>();
  for (const view of views) {
    const last = kept.at(-1);
    const shown = view.zoom >= DRAWN_FROM_ZOOM ? rows.filter((row) => isShown(row, view)) : [];
    const [width, height] = [view.east - view.west, view.north - view.south];
    const isSame =
      last !== undefined &&
      Math.abs(view.west - last.west) + Math.abs(view.east - last.east) < SAME_VIEW * width &&
      Math.abs(view.south - last.south) + Math.abs(view.north - last.north) < SAME_VIEW * height &&
      Math.abs(view.zoom - last.zoom) < SAME_VIEW &&
      isCloseUp(view) === isCloseUp(last) &&
      shown.every((row) => lastShown.has(row));
    if (isSame) continue;
    kept.push(view);
    lastShown = new Set(shown);
  }
  return kept;
}

/**
 * Whether one of the close `views` alone would show a pack that is not among those drawn: together they need more
 * than the cap. A pack that no view could have, such as one whose files do not answer, is not lacking.
 */
export const isLacking = ({ views, drawn, ...request }: NearRequest): boolean =>
  views
    .filter(isCloseUp)
    .some((view) =>
      nearPacks({ ...request, views: [view], drawn: new Set() }).some(
        (row) => !drawn.has(row.item) && isShown(row, view),
      ),
    );

/** The packs with ground on the screen of a view that the cap leaves no room for, when nothing else is drawn. */
export function leftOutOf(request: Omit<NearRequest, 'drawn'>): readonly RegionPack[] {
  const alone = { ...request, drawn: new Set<ItemId>() };
  const taken = nearPacks(alone);
  return nearPacks(alone, Infinity).filter(
    (row) => !taken.includes(row) && request.views.some((view) => isShown(row, view)),
  );
}

/**
 * `first` with as many of `others` as the cap leaves room for, in the order in which they count: what is being
 * saved goes before what the window shows.
 */
export function withRoomFor(
  first: readonly RegionPack[],
  others: readonly RegionPack[],
): readonly RegionPack[] {
  const more = others.filter(({ item }) => !first.some((row) => row.item === item));
  return [...first, ...more.slice(0, MOST_BESIDE - first.length)].sort(byWorth);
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
