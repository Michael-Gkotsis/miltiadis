/**
 * How the picture of the map is fitted to a printed sheet (`docs/plans/map-print.md` sections 3 and 4).
 *
 * @remarks
 * Owns: the view and the size in dots of each picture of a sheet, and where it lies on the paper.
 * Does not own: the ground of a sheet (`print/sheet-layout.ts` of the domain), drawing the picture
 * (`shared/map-adapter`), or the lines and drawings over it, which are placed by calculation.
 * Runs in: every runtime. No DOM.
 *
 * The map is drawn in Web Mercator, turned so that grid north is up. Against the grid it stretches by
 * different factors to the east and to the north, so a picture has more dots in one direction than its place
 * on the paper would ask for, and is laid into that place. The factors and the turn change from place to
 * place: a sheet of a small scale is cut into pieces, each fitted alone.
 */
import {
  geodeticFromGrid,
  GeoStatus,
  type GridRectMm,
  type PaperRect,
  type SheetGrid,
} from '@miltiadis/domain';

/** The view of a picture, as the camera of the map takes it. */
export interface PictureView {
  readonly center: { readonly latDeg: number; readonly lonDeg: number };
  /** For 512-pixel tiles. */
  readonly zoom: number;
  readonly bearingDeg: number;
  readonly pitchDeg: 0;
  /** Paper shows the flat map, also when the window shows it raised. */
  readonly relief: null;
}

/** One picture of a sheet; a sheet of a large scale has one. */
export interface SheetPicture {
  readonly view: PictureView;
  /** UNITS: dots. */
  readonly widthPx: number;
  readonly heightPx: number;
  /** Where the whole picture lies on the paper; it can be a fraction of a dot larger than its piece. */
  readonly place: PaperRect;
  /** The part of the map that this picture shows, on the paper. */
  readonly piece: PaperRect;
}

/** The pictures of a sheet, all drawn with the same dots and the same size of letters. */
export interface SheetPictures {
  /** Dots to a CSS pixel of the map. */
  readonly pixelRatio: number;
  /** How many times as large lines and letters are drawn as on a screen. */
  readonly grow: number;
  /** The ground under a pixel of a drawing's sizes, for what is as large on every scale: an arrow head. */
  readonly metresPerPx: number;
  readonly pictures: readonly SheetPicture[];
}

const UM_PER_INCH = 25_400;
const CSS_PX_PER_INCH = 96;
const TILE_PX = 512;
/** Of a letter on the screen: the smallest, of 10 CSS pixels, has 6 points on paper. */
const SIZE_ON_PAPER = 0.8;
/** The farthest that a place of the picture may lie from where the grid puts it. */
const MOST_OFF_UM = 300;
/** The most pieces, well within `MAX_PAGE_PICTURES` of the print channel. */
const MOST_PIECES = 16;

/**
 * How many times closer the map is drawn than its scale asks for. The pack holds the contours of 20 m from
 * zoom 14 on, which 1:25 000 and 1:50 000 reach only so; at smaller scales they would run together.
 */
const closerBy = (scale: number): number => (scale < 25_000 ? 1 : scale < 50_000 ? 2 : 4);

/** A place of the world map, both from 0 to 1. */
interface WorldPoint {
  readonly x: number;
  readonly y: number;
}

const scratch = new Float64Array(2);

/** @throws When the grid has no such place, which a sheet around a place of the grid does not reach. */
function geodeticAt(grid: SheetGrid, eastMm: number, northMm: number): PictureView['center'] {
  if (geodeticFromGrid(grid, eastMm / 1000, northMm / 1000, scratch) !== GeoStatus.Ok) {
    throw new Error('print: a sheet leaves its grid');
  }
  return { latDeg: scratch[0] ?? 0, lonDeg: scratch[1] ?? 0 };
}

const worldOf = ({ latDeg, lonDeg }: PictureView['center']): WorldPoint => ({
  x: lonDeg / 360 + 0.5,
  y: 0.5 - Math.asinh(Math.tan((latDeg * Math.PI) / 180)) / (2 * Math.PI),
});

/** How the world map lies under a rectangle of the grid. */
interface Fit {
  readonly center: PictureView['center'];
  readonly bearingRad: number;
  /** Parts of the world map to a millimetre of ground, to the east and to the north of the grid. */
  readonly perEastMm: number;
  readonly perNorthMm: number;
  /** The farthest that an edge or corner of the rectangle lies from its place. UNITS: mm of ground. */
  readonly offMm: number;
}

/** The part of the way from `a` to `b` on the turned map: to its right, and up. */
function turned(a: WorldPoint, b: WorldPoint, bearingRad: number): { right: number; up: number } {
  const [dx, dy] = [b.x - a.x, a.y - b.y];
  const [sin, cos] = [Math.sin(bearingRad), Math.cos(bearingRad)];
  return { right: dx * cos - dy * sin, up: dx * sin + dy * cos };
}

function fitTo(grid: SheetGrid, { westMm, eastMm, southMm, northMm }: GridRectMm): Fit {
  const [midE, midN] = [(westMm + eastMm) / 2, (southMm + northMm) / 2];
  const at = (e: number, n: number): WorldPoint => worldOf(geodeticAt(grid, e, n));
  const [south, north] = [at(midE, southMm), at(midE, northMm)];
  // The way to grid north, clockwise from the top of the world map.
  const bearingRad = Math.atan2(north.x - south.x, south.y - north.y);
  const east = turned(at(westMm, midN), at(eastMm, midN), bearingRad);
  const perEastMm = east.right / (eastMm - westMm);
  const perNorthMm = turned(south, north, bearingRad).up / (northMm - southMm);
  const center = geodeticAt(grid, midE, midN);
  const middle = worldOf(center);
  const offMm = [westMm, midE, eastMm].flatMap((e) =>
    [southMm, midN, northMm].map((n) => {
      const { right, up } = turned(middle, at(e, n), bearingRad);
      return Math.hypot(right / perEastMm - (e - midE), up / perNorthMm - (n - midN));
    }),
  );
  return { center, bearingRad, perEastMm, perNorthMm, offMm: Math.max(...offMm) };
}

/** How a sheet is cut: columns and rows of pieces. */
type Cut = readonly [across: number, down: number];

/** Every cut, those of fewer pieces first; of the same number, the ones nearest to a square. */
const CUTS: readonly Cut[] = Array.from({ length: MOST_PIECES }, (_, i) => i + 1)
  .flatMap((across) =>
    Array.from({ length: Math.floor(MOST_PIECES / across) }, (_, i): Cut => [across, i + 1]),
  )
  .sort(([a, b], [c, d]) => a * b - c * d || Math.abs(a - b) - Math.abs(c - d));

/** The fit of each piece of `ground`, along each row from the west, the northern row first. */
function fitsOf(grid: SheetGrid, ground: GridRectMm, [across, down]: Cut): Fit[] {
  const width = (ground.eastMm - ground.westMm) / across;
  const height = (ground.northMm - ground.southMm) / down;
  return Array.from({ length: across * down }, (_, i) => {
    const westMm = ground.westMm + (i % across) * width;
    const northMm = ground.northMm - Math.floor(i / across) * height;
    return fitTo(grid, { westMm, northMm, eastMm: westMm + width, southMm: northMm - height });
  });
}

/** A cut with the fit of each piece, and the farthest that any lies off. UNITS: mm of ground. */
interface Pieces {
  readonly cut: Cut;
  readonly fits: readonly Fit[];
  readonly offMm: number;
}

/** The cut into the fewest pieces that all lie true, or else the one that lies truest. */
function fewestPieces(grid: SheetGrid, ground: GridRectMm, mostOffMm: number): Pieces {
  let best: Pieces | null = null;
  for (const cut of CUTS) {
    const fits = fitsOf(grid, ground, cut);
    const offMm = Math.max(...fits.map((fit) => fit.offMm));
    if (best === null || offMm < best.offMm) best = { cut, fits, offMm };
    if (offMm <= mostOffMm) break;
  }
  if (best === null) throw new Error('print: a sheet has no pieces');
  return best;
}

/** What a picture of a sheet is drawn for. */
export interface SheetScale {
  /** The denominator of the scale; the overview has one that is not round. */
  readonly scale: number;
  /** Dots to an inch of paper: 300, or fewer where the graphics card draws no more. */
  readonly dpi: number;
  /** Nothing is measured on it, so it is drawn as true as can be where a sheet would be refused. */
  readonly isOverview?: boolean;
}

/**
 * The pictures of the sheet that shows `ground`.
 *
 * @param grid - The grid that the sheet is a rectangle of.
 * @param ground - The rectangle.
 * @param map - The place of the map on the paper.
 * @throws When a sheet cannot be fitted to its grid within `MOST_OFF_UM`.
 */
export function sheetPictures(
  grid: SheetGrid,
  ground: GridRectMm,
  map: PaperRect,
  { scale, dpi, isOverview = false }: SheetScale,
): SheetPictures {
  const mostOffMm = (MOST_OFF_UM / 1000) * scale;
  const { cut, fits, offMm } = fewestPieces(grid, ground, mostOffMm);
  if (offMm > mostOffMm && !isOverview) {
    throw new Error('print: the map cannot be fitted to the grid');
  }
  const closer = closerBy(scale);
  const cssPxPerUm = (CSS_PX_PER_INCH / UM_PER_INCH) * closer;
  const dotsPerUm = dpi / UM_PER_INCH;
  const [widthUm, heightUm] = [map.widthUm / cut[0], map.heightUm / cut[1]];
  const pictures = fits.map(({ center, bearingRad, perEastMm, perNorthMm }, i): SheetPicture => {
    const piece: PaperRect = {
      xUm: map.xUm + (i % cut[0]) * widthUm,
      yUm: map.yUm + Math.floor(i / cut[0]) * heightUm,
      widthUm,
      heightUm,
    };
    // The zoom is right for the way to the east; to the north the picture has `stretch` as many dots.
    const stretch = perNorthMm / perEastMm;
    const widthPx = Math.ceil(widthUm * dotsPerUm);
    const heightPx = Math.ceil(heightUm * dotsPerUm * stretch);
    const [placeWidth, placeHeight] = [widthPx / dotsPerUm, heightPx / dotsPerUm / stretch];
    // UNITS: a micrometre of paper is `scale` micrometres of ground.
    const worldPx = cssPxPerUm / (perEastMm * (scale / 1000));
    return {
      view: {
        center,
        zoom: Math.log2(worldPx / TILE_PX),
        bearingDeg: (bearingRad * 180) / Math.PI,
        pitchDeg: 0,
        relief: null,
      },
      widthPx,
      heightPx,
      place: {
        xUm: piece.xUm - (placeWidth - widthUm) / 2,
        yUm: piece.yUm - (placeHeight - heightUm) / 2,
        widthUm: placeWidth,
        heightUm: placeHeight,
      },
      piece,
    };
  });
  return {
    pixelRatio: dpi / CSS_PX_PER_INCH / closer,
    grow: SIZE_ON_PAPER * closer,
    // UNITS: a micrometre of paper is `scale` micrometres of ground.
    metresPerPx: (UM_PER_INCH / CSS_PX_PER_INCH / 1_000_000) * SIZE_ON_PAPER * scale,
    pictures,
  };
}

/** The view that shows `ground` on `widthPx` of the screen: as good as a map in one piece can. */
export function groundView(grid: SheetGrid, ground: GridRectMm, widthPx: number): PictureView {
  const { center, bearingRad, perEastMm } = fitTo(grid, ground);
  const worldPx = widthPx / (perEastMm * (ground.eastMm - ground.westMm));
  return {
    center,
    zoom: Math.log2(worldPx / TILE_PX),
    bearingDeg: (bearingRad * 180) / Math.PI,
    pitchDeg: 0,
    relief: null,
  };
}
