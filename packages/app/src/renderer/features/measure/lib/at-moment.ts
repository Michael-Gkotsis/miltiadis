/**
 * The drawings as they are at one moment of a video (M2 plan 1.11, T105).
 *
 * @remarks
 * Owns: what the steps of the studio make of a drawing and its rings: how much of each part is there, a line
 * that runs on, a shape that grows out of its middle, letters that come one by one, and a look that is on the
 * way to another.
 * Does not own: when that is (`entities/moment`), or the features of a drawing (`features.ts`).
 * Runs in: Electron renderer.
 *
 * INVARIANT: it depends on nothing but what it is given, so a frame of a video is the same however the video
 * came to it.
 */
import type { BegunStep, SavedStep } from '@miltiadis/domain';
import { WHOLE_SHARE } from '@miltiadis/domain';
import { shownOf, type DrawingPart, type Moment, type Shown } from '@/entities/moment/index.ts';
import type { OverlayFeature } from '@/shared/map-adapter/index.ts';
import type { Measurement, Ring } from '../model/measurement.ts';
import { lookOf, type DrawnFill, type DrawnLook } from './drawn-look.ts';
import { drawingFeatures, type Drawn } from './features.ts';
import { ringColor, ringsOfOne } from './ring-features.ts';
import type { Palette } from './paints.ts';

type Change = NonNullable<SavedStep['change']>;
type Changes = readonly BegunStep<SavedStep>[];

/** Changes of one drawing that are under way together are blended with one another up to this many. */
const MOST_TOGETHER = 4;

const mix = (a: number, b: number, share: number): number => a + (b - a) * share;

/** The colour `share` of the way from one to the other, each as #rrggbb. */
export function colorBetween(a: string, b: string, share: number): string {
  if (a === b) return a;
  const channels = [1, 3, 5].map((at) => {
    const [from, to] = [a, b].map((color) => Number.parseInt(color.slice(at, at + 2), 16));
    return Math.round(mix(from ?? 0, to ?? 0, share))
      .toString(16)
      .padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

/** The fill on its way to another. One that comes or goes does so by its strength; patterns change halfway. */
function fillBetween(a: DrawnFill | null, b: DrawnFill | null, share: number): DrawnFill | null {
  if (a === null || b === null) {
    const one = a ?? b;
    return one && { ...one, strength: one.strength * (a === null ? share : 1 - share) };
  }
  return {
    pattern: share < 0.5 ? a.pattern : b.pattern,
    color: colorBetween(a.color, b.color, share),
    strength: mix(a.strength, b.strength, share),
  };
}

function lookBetween(a: DrawnLook, b: DrawnLook, share: number): DrawnLook {
  const nearer = share < 0.5 ? a : b;
  return {
    stroke: {
      color: colorBetween(a.stroke.color, b.stroke.color, share),
      edge: colorBetween(a.stroke.edge, b.stroke.edge, share),
      edgePx: mix(a.stroke.edgePx, b.stroke.edgePx, share),
      px: mix(a.stroke.px, b.stroke.px, share),
      gapPx: mix(a.stroke.gapPx, b.stroke.gapPx, share),
      dash: nearer.stroke.dash,
    },
    fill: fillBetween(a.fill, b.fill, share),
    label: {
      ...nearer.label,
      ink: colorBetween(a.label.ink, b.label.ink, share),
      halo: colorBetween(a.label.halo, b.label.halo, share),
      haloPx: mix(a.label.haloPx, b.label.haloPx, share),
      sizePx: mix(a.label.sizePx, b.label.sizePx, share),
    },
  };
}

/** `drawing` with `change` of its `part` done. */
function changed(drawing: Measurement, change: Change, part: DrawingPart): Measurement {
  const { look, labelStyle, marker } = drawing;
  // What is all words has the colour of its words.
  const isWords = part === 'label' || drawing.kind === 'text';
  const paint = change.paint ?? drawing.paint;
  const sizePx = change.sizePx ?? labelStyle.sizePx;
  return {
    ...drawing,
    paint: isWords ? drawing.paint : paint,
    label: change.text ?? drawing.label,
    look: {
      ...look,
      line: change.line ?? look.line,
      widthPx: change.widthPx ?? look.widthPx,
      fill: change.fill ?? look.fill,
      strengthPct: change.strengthPct ?? look.strengthPct,
    },
    labelStyle: {
      ...labelStyle,
      sizePx: marker === null ? sizePx : labelStyle.sizePx,
      paint: isWords ? (change.paint ?? labelStyle.paint) : labelStyle.paint,
    },
    marker: marker && { ...marker, sizePx: change.sizePx ?? marker.sizePx },
  };
}

/**
 * What `read` gives of `drawing` in the middle of `changes`. Where two overlap, each goes on as if the other
 * were not under way, so neither jumps when the other ends.
 */
function blended<T>(
  drawing: Measurement,
  [first, ...rest]: Changes,
  read: (drawing: Measurement) => T,
  between: (a: T, b: T, share: number) => T,
  together = MOST_TOGETHER,
): T {
  if (first === undefined) return read(drawing);
  const { share } = first;
  const { change, thing } = first.step;
  const part = thing.of === 'drawing' ? thing.part : 'all';
  const after = change === null ? drawing : changed(drawing, change, part);
  if (share >= WHOLE_SHARE) return blended(after, rest, read, between, together);
  if (share <= 0) return blended(drawing, rest, read, between, together);
  if (together === 0) {
    return blended(share * 2 < WHOLE_SHARE ? drawing : after, rest, read, between, 0);
  }
  return between(
    blended(drawing, rest, read, between, together - 1),
    blended(after, rest, read, between, together - 1),
    share / WHOLE_SHARE,
  );
}

const nearer = <T>(a: T, b: T, share: number): T => (share < 0.5 ? a : b);
const same = (drawing: Measurement): Measurement => drawing;

const segments = new Intl.Segmenter();

/** The first `share` of the letters of `text`. */
function lettersOf(text: string, share: number): string {
  if (share >= 1) return text;
  const letters = [...segments.segment(text)].map(({ segment }) => segment);
  return letters.slice(0, Math.floor(letters.length * share)).join('');
}

type Position = readonly [number, number];

const positionsOf = ({ geometry }: OverlayFeature): readonly Position[] => {
  if (geometry.type === 'Point') return [geometry.coordinates];
  return geometry.type === 'LineString' ? geometry.coordinates : geometry.coordinates.flat();
};

/** `features` so far grown out of their common middle; a picture and its words grow in place. */
function grownTo(features: readonly OverlayFeature[], share: number): readonly OverlayFeature[] {
  if (share >= 1) return features;
  const all = features.flatMap(positionsOf);
  const middle = ([0, 1] as const).map((axis) => {
    const [least, most] = all.reduce(
      ([low, high], place) => [Math.min(low, place[axis]), Math.max(high, place[axis])],
      [Infinity, -Infinity],
    );
    return (least + most) / 2;
  });
  const [x = 0, y = 0] = middle;
  const moved = ([lon, lat]: Position): Position => [mix(x, lon, share), mix(y, lat, share)];
  return features.map((each) => {
    const { geometry, properties } = each;
    const grown = Object.fromEntries(
      Object.entries(properties).map(([name, value]) => [
        name,
        (name === 'scale' || name === 'size') && typeof value === 'number' ? value * share : value,
      ]),
    );
    switch (geometry.type) {
      case 'Point':
        return {
          ...each,
          properties: grown,
          geometry: { type: 'Point', coordinates: moved(geometry.coordinates) },
        };
      case 'LineString':
        return {
          ...each,
          properties: grown,
          geometry: { type: 'LineString', coordinates: geometry.coordinates.map(moved) },
        };
      case 'Polygon':
        return {
          ...each,
          properties: grown,
          geometry: {
            type: 'Polygon',
            coordinates: geometry.coordinates.map((ring) => ring.map(moved)),
          },
        };
    }
  });
}

/** Two things that are said of the same: a part, and the whole that it is in. */
const both = (all: Shown, part: Shown): Omit<Shown, 'changes'> => ({
  opacity: all.opacity * part.opacity,
  from: Math.max(all.from, part.from),
  to: Math.min(all.to, part.to),
  grown: all.grown * part.grown,
  letters: Math.min(all.letters, part.letters),
});

/** What the map needs to know beside the drawings. */
export type Scene = Pick<Drawn, 'metresPerPx' | 'palette'>;

/** One drawing but range rings as it is at `moment`; `textOf` gives the words of what a change makes of it. */
export function drawingAt(
  drawing: Measurement,
  moment: Moment,
  textOf: (drawing: Measurement) => string,
  { palette, metresPerPx }: Scene,
  height: number,
): readonly OverlayFeature[] {
  const of = (part: DrawingPart): Shown =>
    shownOf(moment, { of: 'drawing', id: drawing.id, part, ring: null });
  const [all, line, fill, label] = [of('all'), of('line'), of('fill'), of('label')];
  if (all.opacity <= 0) return [];
  const read = ({ changes }: Shown): DrawnLook =>
    blended(drawing, [...all.changes, ...changes], (each) => lookOf(each, palette), lookBetween);
  const changes = [...all.changes, ...line.changes, ...fill.changes, ...label.changes];
  const now = blended(drawing, changes, same, nearer);
  const widthPx = blended(drawing, changes, ({ look }) => look.widthPx, mix);
  const drawn = both(all, line);
  const features = drawingFeatures(
    { ...now, look: { ...now.look, widthPx } },
    {
      text: lettersOf(textOf(now), Math.min(all.letters, label.letters)),
      metresPerPx,
      palette,
      from: drawn.from,
      share: drawn.to,
      height,
      seen: { stroke: read(line).stroke, fill: read(fill).fill, label: read(label).label },
    },
  );
  const parts: Readonly<Record<string, Shown>> = { line, point: line, fill, label };
  const seen = features.flatMap((each) => {
    const part = parts[String(each.properties['part'])];
    const opacity = both(all, part ?? all).opacity;
    // What is not there takes no room from other words either.
    return opacity <= 0 ? [] : [{ ...each, properties: { ...each.properties, opacity } }];
  });
  return grownTo(seen, Math.min(all.grown, line.grown));
}

/** The range rings of one drawing as they are at `moment`. */
export function ringsAt(
  drawing: Measurement,
  moment: Moment,
  textOf: (ring: Ring) => string,
  palette: Palette,
): readonly OverlayFeature[] {
  const of = (part: DrawingPart, ring: number | null): Shown =>
    shownOf(moment, { of: 'drawing', id: drawing.id, part, ring });
  const all = of('all', null);
  const label = of('label', null);
  const style = blended(drawing, [...all.changes, ...label.changes], same, nearer).labelStyle;
  const drawnOf = (ring: Ring, index: number) => {
    const one = of('ring', index);
    const shown = both(all, one);
    /** The ring as a drawing of its own, so that a change is made and blended in one way. */
    const alone: Measurement = { ...drawing, paint: ring.paint, label: ring.label };
    const changes = [...all.changes, ...one.changes];
    const now = blended(alone, changes, same, nearer);
    const text = label.opacity <= 0 ? '' : textOf({ ...ring, label: now.label });
    return {
      text: lettersOf(text, Math.min(shown.letters, label.letters)),
      color: blended(alone, changes, (each) => ringColor(each, palette), colorBetween),
      grown: shown.grown,
      from: shown.from,
      share: shown.to,
      opacity: shown.opacity,
    };
  };
  return ringsOfOne({ ...drawing, labelStyle: style }, drawnOf, palette);
}
