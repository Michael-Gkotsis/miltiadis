/**
 * The lines of the MGRS grid as GeoJSON, and where their labels stand on the screen (M1 plan 4.8).
 *
 * @remarks
 * Owns: which lines are drawn heavier, which lines are labelled, the places of the labels (where a
 * line crosses an edge of the view) and the names of the 100 km squares in view.
 * Does not own: the lines themselves (`referenceGridLines`, `@miltiadis/domain`), when to draw again
 * (`../model/mgrs-grid-controller.ts`) or the look.
 * Runs in: Electron renderer; no DOM.
 */
import {
  referenceText,
  type MgrsGridBuffers,
  type MgrsLineLabel,
  type ReferenceSystemId,
} from '@miltiadis/domain';
import type { MapAdapter, OverlayData, OverlayFeature } from '@/shared/map-adapter/index.ts';

/** The map as it is seen: its size in CSS pixels and the two ways between pixels and places. */
export interface GridScreen {
  readonly width: number;
  readonly height: number;
  readonly metresPerPixel: number;
  readonly camera: Pick<MapAdapter['camera'], 'project' | 'unproject'>;
  /** How far inside the edges the labels stand; by default as the window needs it. UNITS: CSS pixels. */
  readonly inset?: Inset;
  /** What the scale covers at the bottom right; by default as in the window. */
  readonly corner?: Corner;
}

interface Corner {
  readonly width: number;
  readonly height: number;
}

interface Inset {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** How far inside the edges the labels stand, in pixels: at the sides, clear of the map controls and as far in on the left. */
const INSET: Inset = { left: 76, top: 14, right: 76, bottom: 24 };
/** The corner at the bottom right that the scale bar covers: a label there would peek from under it. */
const SCALE_CORNER: Corner = { width: 200, height: 56 };
const isCovered = ({ width, height, corner = SCALE_CORNER }: GridScreen, x: number, y: number) =>
  x > width - corner.width && y > height - corner.height;
/** Two labels closer than this would lie on each other. */
const MIN_GAP_PX = 32;
/** How far inside the values along the edges the names of the squares stand. */
const CLEAR_PX = 24;
/** Lines between the kilometre lines are labelled only when they are this far apart. */
const MIN_MINOR_PX = 48;
/** The places of the screen, along each axis, at which the 100 km square is asked for. */
const SAMPLES = 5;

/** Every tenth line is heavier; a line with no value bounds a 100 km square, and is heavier too. */
const isMajor = (valueM: number | undefined, spacingM: number): boolean =>
  valueM === undefined || valueM % (10 * spacingM) === 0;

const isLineLabel = (label: MgrsGridBuffers['labels'][number]): label is MgrsLineLabel =>
  label.kind !== 'square';

/** The lines in `grid`, each a feature that says whether it is `major`. */
export function lineFeatures(grid: MgrsGridBuffers, lines: number, spacingM: number): OverlayData {
  const values = new Map(grid.labels.filter(isLineLabel).map((l) => [l.line, l.valueM]));
  const features: OverlayFeature[] = [];
  for (let line = 0; line < lines; line += 1) {
    const coordinates: [number, number][] = [];
    const end = grid.lineStart[line + 1] ?? 0;
    for (let vertex = grid.lineStart[line] ?? 0; vertex < end; vertex += 1) {
      coordinates.push([grid.coords[2 * vertex] ?? 0, grid.coords[2 * vertex + 1] ?? 0]);
    }
    features.push({
      type: 'Feature',
      properties: { major: isMajor(values.get(line), spacingM) },
      geometry: { type: 'LineString', coordinates },
    });
  }
  return { type: 'FeatureCollection', features };
}

type Place = readonly [lonDeg: number, latDeg: number];

/** Where the segment from `a` to `b` meets the one from `c` to `d`, if it does. */
function crossingOf(a: Place, b: Place, c: Place, d: Place): Place | null {
  const [abx, aby, cdx, cdy] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
  const cross = abx * cdy - aby * cdx;
  if (cross === 0) return null;
  const t = ((c[0] - a[0]) * cdy - (c[1] - a[1]) * cdx) / cross;
  const u = ((c[0] - a[0]) * aby - (c[1] - a[1]) * abx) / cross;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * abx, a[1] + t * aby] : null;
}

/** Where the line first crosses the first of `edges` that it crosses at all. */
function onEdge(
  grid: MgrsGridBuffers,
  line: number,
  edges: readonly (readonly [Place, Place])[],
): Place | null {
  const first = grid.lineStart[line] ?? 0;
  const end = grid.lineStart[line + 1] ?? 0;
  const at = (vertex: number): Place => [
    grid.coords[2 * vertex] ?? 0,
    grid.coords[2 * vertex + 1] ?? 0,
  ];
  for (const [from, to] of edges) {
    for (let vertex = first + 1; vertex < end; vertex += 1) {
      const found = crossingOf(at(vertex - 1), at(vertex), from, to);
      if (found !== null) return found;
    }
  }
  return null;
}

const point = (place: Place, text: string, kind: string): OverlayFeature => ({
  type: 'Feature',
  properties: { text, kind },
  geometry: { type: 'Point', coordinates: [...place] },
});

/** The place at a pixel. */
function placeAt({ camera }: GridScreen, x: number, y: number): Place {
  const out = new Float64Array(2);
  camera.unproject(x, y, out);
  return [out[0] ?? 0, out[1] ?? 0];
}

/** The values of the lines along the edges: eastings along the top first, northings down the left. */
function lineLabels(grid: MgrsGridBuffers, spacingM: number, screen: GridScreen): OverlayFeature[] {
  const { inset = INSET } = screen;
  const [left, right] = [inset.left, screen.width - inset.right];
  const [top, bottom] = [inset.top, screen.height - inset.bottom];
  const [nw, ne] = [placeAt(screen, left, top), placeAt(screen, right, top)];
  const [sw, se] = [placeAt(screen, left, bottom), placeAt(screen, right, bottom)];
  const edges = {
    easting: [
      [nw, ne],
      [nw, sw],
      [ne, se],
      [sw, se],
    ],
    northing: [
      [nw, sw],
      [nw, ne],
      [sw, se],
      [ne, se],
    ],
  } as const;
  const isMinorShown = spacingM > 100 || spacingM / screen.metresPerPixel >= MIN_MINOR_PX;
  const placed: [number, number][] = [];
  const pixel = new Float64Array(2);
  // The heavier lines first, so that theirs stay where two labels would meet.
  return grid.labels
    .filter(isLineLabel)
    .sort((a, b) => Number(isMajor(b.valueM, spacingM)) - Number(isMajor(a.valueM, spacingM)))
    .flatMap((label) => {
      const major = isMajor(label.valueM, spacingM);
      const place = major || isMinorShown ? onEdge(grid, label.line, edges[label.kind]) : null;
      if (place === null) return [];
      screen.camera.project(place[0], place[1], pixel);
      const [x, y] = [pixel[0] ?? 0, pixel[1] ?? 0];
      if (
        isCovered(screen, x, y) ||
        placed.some(([px, py]) => Math.hypot(x - px, y - py) < MIN_GAP_PX)
      ) {
        return [];
      }
      placed.push([x, y]);
      // At 100 m a kilometre line bears its principal digits, as a map's margin does.
      const isKilometre = spacingM === 100 && label.valueM % 1000 === 0;
      const text = isKilometre ? label.text.slice(0, -1) : label.text;
      return [point(place, text, major ? 'major' : 'minor')];
    });
}

/** The name of each 100 km square in view, such as `34S GH`, towards the lower left of its part. */
function squareLabels(system: ReferenceSystemId, screen: GridScreen): OverlayFeature[] {
  const { inset = INSET } = screen;
  const found = new Map<string, { place: Place; rank: number }>();
  const along = (from: number, to: number, i: number): number =>
    from + ((to - from) * i) / (SAMPLES - 1);
  for (let column = 0; column < SAMPLES; column += 1) {
    for (let row = 0; row < SAMPLES; row += 1) {
      // Inside the rows of values along the edges, so that a name lies on none of them.
      const x = along(inset.left + CLEAR_PX, screen.width - inset.right - CLEAR_PX, column);
      const y = along(inset.top + CLEAR_PX, screen.height - inset.bottom - CLEAR_PX, row);
      if (isCovered(screen, x, y)) continue;
      const place = placeAt(screen, x, y);
      const name = referenceText(system, { lonDeg: place[0], latDeg: place[1] }, 0);
      if (!name.ok) continue;
      const known = found.get(name.value);
      if (known === undefined || x - y < known.rank) {
        found.set(name.value, { place, rank: x - y });
      }
    }
  }
  return [...found].map(([text, { place }]) => point(place, text, 'square'));
}

/** The labels of the grid for the map as it is seen. */
export function labelFeatures(
  system: ReferenceSystemId,
  grid: MgrsGridBuffers,
  spacingM: number,
  screen: GridScreen,
): OverlayData {
  // At 100 km the lines have no labels and `grid` names the squares; the Greek Grid has none.
  const squares =
    spacingM >= 100_000
      ? grid.labels.flatMap((label) =>
          label.kind === 'square'
            ? [point([label.lonDeg, label.latDeg], label.text, 'square')]
            : [],
        )
      : system === 'ggrs87-tm87'
        ? []
        : squareLabels(system, screen);
  const features = spacingM === 0 ? [] : [...lineLabels(grid, spacingM, screen), ...squares];
  return { type: 'FeatureCollection', features };
}
