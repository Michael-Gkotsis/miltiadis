/**
 * From the settings of the print window to the sheets on the ground, and back from a place or an area to
 * settings (`docs/plans/map-print.md` sections 1 and 3).
 *
 * @remarks
 * Owns: the grid of a printed map, its zone, moving the sheets, and fitting them to an area.
 * Does not own: the division into sheets (`print/sheet-layout.ts` of the domain) or the window.
 * Runs in: every runtime. No DOM.
 */
import {
  geodeticFromGrid,
  GeoStatus,
  gridFromGeodetic,
  PRINT_SCALES,
  REFERENCE_SYSTEMS,
  scaleForOneSheet,
  SHARED_UM,
  sheetFormat,
  sheetGrid,
  sheetsFor,
  sheetsOf,
  utmZoneOf,
  type Geodetic,
  type GridRectMm,
  type PrintSettings,
  type ReferenceSystemId,
  type Sheet,
  type SheetGrid,
  type SheetPlan,
} from '@miltiadis/domain';
import { metresPerPixelAt, type SeenGround } from '@/shared/map-adapter/index.ts';

/** The sheets of a map on the ground. */
export interface PrintPlan {
  readonly grid: SheetGrid;
  readonly plan: SheetPlan;
  readonly sheets: readonly Sheet[];
  /** The ground of all sheets together. */
  readonly ground: GridRectMm;
}

const E8 = 100_000_000;
/** An area is held with this much of its size free on each side. */
const MARGIN = 0.03;

export const centreOf = ({ centre }: Pick<PrintSettings, 'centre'>): Geodetic => ({
  latDeg: centre.latE8 / E8,
  lonDeg: centre.lonE8 / E8,
});
export const savedCentre = ({ latDeg, lonDeg }: Geodetic): PrintSettings['centre'] => ({
  latE8: Math.round(latDeg * E8),
  lonE8: Math.round(lonDeg * E8),
});

export const isSeveral = ({ across, down }: Pick<PrintSettings, 'across' | 'down'>): boolean =>
  across * down > 1;

/** UNITS: m. The strip of ground that two neighbours share. */
export const sharedMetres = (scale: number): number => (SHARED_UM * scale) / 1_000_000;

/** The grid of `system` in the zone of `at`; null where it has none, such as south of the equator. */
function gridAt(system: ReferenceSystemId, at: Geodetic): SheetGrid | null {
  const zone = utmZoneOf(at);
  // `geodeticFromGrid` reads northings north of the equator only.
  if (!zone.ok || at.latDeg < 0) return null;
  return sheetGrid(REFERENCE_SYSTEMS[system].grid.id, zone.value);
}

const isInGrid = (grid: SheetGrid, { westMm, eastMm, southMm, northMm }: GridRectMm): boolean => {
  const place = new Float64Array(2);
  return [westMm, eastMm].every((e) =>
    [southMm, northMm].every(
      (n) => geodeticFromGrid(grid, e / 1000, n / 1000, place) === GeoStatus.Ok,
    ),
  );
};

/** The sheets that `settings` ask for in `system`; null when that system does not reach there. */
export function planOf(settings: PrintSettings, system: ReferenceSystemId): PrintPlan | null {
  const at = centreOf(settings);
  const grid = gridAt(system, at);
  const middle = new Float64Array(2);
  if (grid === null || gridFromGeodetic(grid, at.latDeg, at.lonDeg, middle) !== GeoStatus.Ok) {
    return null;
  }
  const { paper, turn, scale, across, down } = settings;
  const plan: SheetPlan = { format: sheetFormat(paper, turn), scale, across, down };
  const sheets = sheetsOf(plan, (middle[0] ?? 0) * 1000, (middle[1] ?? 0) * 1000);
  const [first, last] = [sheets[0], sheets.at(-1)];
  if (first === undefined || last === undefined) return null;
  const { westMm, northMm } = first.ground;
  const { eastMm, southMm } = last.ground;
  const ground = { westMm, northMm, eastMm, southMm };
  return isInGrid(grid, ground) ? { grid, plan, sheets, ground } : null;
}

/** UNITS: m. A CSS pixel on paper. */
const CSS_PX_M = 0.0254 / 96;

/** The ground of each page, in their order, as a picture of it sees it: several sheets have an overview before them. */
export function groundsOf({ grid, plan, ground, sheets }: PrintPlan): readonly SeenGround[] {
  const metresPerPx = CSS_PX_M * plan.scale;
  const place = new Float64Array(2);
  const own = sheets.map((sheet) => sheet.ground);
  return (own.length === 1 ? own : [ground, ...own]).map((page) => {
    let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
    let first: number | null = null;
    // Between two corners a side bends, mostly the farthest near its middle.
    for (const eMm of [page.westMm, (page.westMm + page.eastMm) / 2, page.eastMm]) {
      for (const nMm of [page.southMm, (page.southMm + page.northMm) / 2, page.northMm]) {
        // `planOf` gives no sheets that leave the grid, so each of these has a place.
        geodeticFromGrid(grid, eMm / 1000, nMm / 1000, place);
        const [lat = 0, own = 0] = place;
        first ??= own;
        // The ground of a sheet over the 180th meridian goes on beyond 180 degrees.
        const lon = own - 360 * Math.round((own - first) / 360);
        [west, south] = [Math.min(west, lon), Math.min(south, lat)];
        [east, north] = [Math.max(east, lon), Math.max(north, lat)];
      }
    }
    const zoom = Math.log2(metresPerPixelAt((south + north) / 2, 0) / metresPerPx);
    return { west, south, east, north, zoom };
  });
}

/** The middle of the sheets after a move over the grid; null when it leaves the grid. */
export function movedCentre(
  { grid, ground }: PrintPlan,
  eastMm: number,
  northMm: number,
): Geodetic | null {
  const place = new Float64Array(2);
  const [e, n] = [
    (ground.westMm + ground.eastMm) / 2 + eastMm,
    (ground.southMm + ground.northMm) / 2 + northMm,
  ];
  if (geodeticFromGrid(grid, e / 1000, n / 1000, place) !== GeoStatus.Ok) return null;
  return { latDeg: place[0] ?? 0, lonDeg: place[1] ?? 0 };
}

/** A place in degrees: longitude, latitude. */
export type Place = readonly [lonDeg: number, latDeg: number];

/**
 * `settings` with the sheets over all of `places`: one sheet at the largest scale that holds them, several
 * at the chosen scale, or at the next one that 5 by 5 sheets can hold.
 *
 * @returns Null for no places, or when no scale holds them.
 */
export function fitted(
  settings: PrintSettings,
  system: ReferenceSystemId,
  places: readonly Place[],
): PrintSettings | null {
  if (places.length === 0) return null;
  const range = (axis: 0 | 1): readonly [number, number] => {
    let [least, most] = [Infinity, -Infinity];
    for (const place of places) {
      least = Math.min(least, place[axis]);
      most = Math.max(most, place[axis]);
    }
    return [least, most];
  };
  const [west, east] = range(0);
  const [south, north] = range(1);
  const grid = gridAt(system, { latDeg: (south + north) / 2, lonDeg: (west + east) / 2 });
  if (grid === null) return null;
  let [westMm, eastMm, southMm, northMm] = [Infinity, -Infinity, Infinity, -Infinity];
  const place = new Float64Array(2);
  for (const [lonDeg, latDeg] of places) {
    if (gridFromGeodetic(grid, latDeg, lonDeg, place) !== GeoStatus.Ok) return null;
    const [e, n] = [(place[0] ?? 0) * 1000, (place[1] ?? 0) * 1000];
    [westMm, eastMm] = [Math.min(westMm, e), Math.max(eastMm, e)];
    [southMm, northMm] = [Math.min(southMm, n), Math.max(northMm, n)];
  }
  const [freeEast, freeNorth] = [(eastMm - westMm) * MARGIN, (northMm - southMm) * MARGIN];
  const area: GridRectMm = {
    westMm: westMm - freeEast,
    eastMm: eastMm + freeEast,
    southMm: southMm - freeNorth,
    northMm: northMm + freeNorth,
  };
  const middle = [(westMm + eastMm) / 2000, (southMm + northMm) / 2000] as const;
  if (geodeticFromGrid(grid, ...middle, place) !== GeoStatus.Ok) return null;
  const centre = savedCentre({ latDeg: place[0] ?? 0, lonDeg: place[1] ?? 0 });
  const format = sheetFormat(settings.paper, settings.turn);
  if (!isSeveral(settings)) {
    const scale = scaleForOneSheet(area, format);
    return scale && { ...settings, centre, scale };
  }
  for (const scale of PRINT_SCALES.filter((each) => each >= settings.scale)) {
    const plan = sheetsFor(area, format, scale);
    if (plan !== null) return { ...settings, centre, scale, across: plan.across, down: plan.down };
  }
  return null;
}
