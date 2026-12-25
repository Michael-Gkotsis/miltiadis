/**
 * The drawings and the planner's own types as a part of the project: their state and their entry
 * (`docs/plans/map-projects.md` section 2; ADR-0074).
 *
 * @remarks
 * Owns: `DRAWINGS_PART`, and how a drawing becomes whole numbers and back (`savedOf`, `drawingOf`), also
 * for the files of other map programs.
 * Does not own: the shape of the entry (`@miltiadis/domain`), or changing the drawings (`drawings.ts`).
 * Runs in: Electron renderer, without the DOM.
 *
 * INVARIANT: whatever is drawn can be saved: a figure outside what the entry takes is held at its end, and
 * never refused.
 */
import {
  ok,
  parseProjectDrawings,
  projectDrawingsEntry,
  type Geodetic,
  type SavedDrawing,
  type SavedDrawingType,
} from '@miltiadis/domain';
import type { ProjectPart } from '@/entities/map-project/index.ts';
import { isWords } from './kinds.ts';
import type { Extent, LabelStyle, Measurement, Way } from './measurement.ts';
import type { OwnType } from './own-types.ts';

export type Drawings = readonly Measurement[];

/** All that the planner has made: what one step of the undo changes. */
export interface Drawn {
  readonly committed: Drawings;
  readonly ownTypes: readonly OwnType[];
}

/** The drawings as the project holds them. */
export interface DrawnInProject extends Drawn {
  /** The last numbers given out; none is given twice, also not after an undo. */
  readonly lastId: number;
  readonly lastTypeId: number;
  /** The content hash of the pack whose roads the ways follow. */
  readonly waysPack: string | null;
}

/** The list without texts that were never written, but that of `but`. */
export const withoutBlanks = (drawings: Drawings, but: number | null = null): Drawings =>
  drawings.filter((each) => !isWords(each.kind) || each.label.trim() !== '' || each.id === but);

/** The list without the ways that were found along the roads. */
export const withoutWays = (drawings: Drawings): Drawings =>
  drawings.map((each) => (each.ways.length === 0 ? each : { ...each, ways: [] }));

const E8 = 100_000_000;
const THOUSANDTHS = 1_000;
const MOST_MM = 40_100_000_000;

const held = (value: number, least: number, most: number): number =>
  Math.min(most, Math.max(least, Math.round(value)));
const mm = (metres: number): number => held(metres * THOUSANDTHS, 0, MOST_MM);
const milliDeg = (deg: number): number => {
  const full = 360 * THOUSANDTHS;
  return ((Math.round(deg * THOUSANDTHS) % full) + full) % full;
};
const words = (typed: string, most: number): string => typed.slice(0, most).toWellFormed();

const flat = (points: readonly Geodetic[]): number[] =>
  points.flatMap(({ latDeg, lonDeg }) => [
    held(latDeg * E8, -90 * E8, 90 * E8),
    held(lonDeg * E8, -180 * E8, 180 * E8),
  ]);
const placesOf = (list: readonly number[]): Geodetic[] =>
  Array.from({ length: list.length / 2 }, (_, i) => ({
    latDeg: (list[2 * i] ?? 0) / E8,
    lonDeg: (list[2 * i + 1] ?? 0) / E8,
  }));
const placeOf = ([latE8 = 0, lonE8 = 0]: readonly number[]): Geodetic => ({
  latDeg: latE8 / E8,
  lonDeg: lonE8 / E8,
});

const savedStyle = ({ turnDeg, sizePx, ...style }: LabelStyle): SavedDrawing['labelStyle'] => ({
  ...style,
  sizePx: held(sizePx, 1, 500),
  turnMilliDeg: milliDeg(turnDeg),
});
const styleOf = ({ turnMilliDeg, ...style }: SavedDrawing['labelStyle']): LabelStyle => ({
  ...style,
  turnDeg: turnMilliDeg / THOUSANDTHS,
});

const savedLook = (look: Measurement['look']): SavedDrawing['look'] => ({
  ...look,
  widthPx: held(look.widthPx, 1, 100),
  strengthPct: held(look.strengthPct, 0, 100),
});

const foundOf = ({ isRoad, isTooLong }: Way): SavedDrawing['ways'][number]['found'] =>
  isRoad ? 'road' : isTooLong === true ? 'too-long' : 'no-road';

/** The size of a drawing; the entry has one place for each sort of size. */
function savedExtent(extent: Extent | null): Pick<SavedDrawing, 'box' | 'sector' | 'strip'> {
  const none = { box: null, sector: null, strip: null };
  switch (extent?.kind) {
    case undefined:
      return none;
    case 'box': {
      const { lengthM, widthM, turnDeg } = extent;
      const box = { lengthMm: mm(lengthM), widthMm: mm(widthM), turnMilliDeg: milliDeg(turnDeg) };
      return { ...none, box };
    }
    case 'sector': {
      const { fromDeg, toDeg, nearM, farM } = extent;
      const edges = { fromMilliDeg: milliDeg(fromDeg), toMilliDeg: milliDeg(toDeg) };
      return { ...none, sector: { ...edges, nearMm: mm(nearM), farMm: mm(farM) } };
    }
    case 'strip': {
      const { widthM, headM } = extent;
      return { ...none, strip: { widthMm: mm(widthM), headMm: headM === null ? null : mm(headM) } };
    }
  }
}

function extentOf({ box, sector, strip }: SavedDrawing): Extent | null {
  if (box !== null) {
    return {
      kind: 'box',
      lengthM: box.lengthMm / THOUSANDTHS,
      widthM: box.widthMm / THOUSANDTHS,
      turnDeg: box.turnMilliDeg / THOUSANDTHS,
    };
  }
  if (sector !== null) {
    return {
      kind: 'sector',
      fromDeg: sector.fromMilliDeg / THOUSANDTHS,
      toDeg: sector.toMilliDeg / THOUSANDTHS,
      nearM: sector.nearMm / THOUSANDTHS,
      farM: sector.farMm / THOUSANDTHS,
    };
  }
  if (strip === null) return null;
  const { widthMm, headMm } = strip;
  return {
    kind: 'strip',
    widthM: widthMm / THOUSANDTHS,
    headM: headMm === null ? null : headMm / THOUSANDTHS,
  };
}

/** A drawing in whole numbers; `waysPack` is the pack whose roads its ways follow. */
export const savedOf = (drawing: Measurement, waysPack: string | null): SavedDrawing => ({
  id: drawing.id,
  kind: drawing.kind,
  label: words(drawing.label, 20_000),
  labelStyle: savedStyle(drawing.labelStyle),
  paint: drawing.paint,
  look: savedLook(drawing.look),
  hasFigures: drawing.hasFigures,
  points: flat(drawing.points),
  branches: drawing.branches.map(flat),
  shape: drawing.shape,
  bends: drawing.bends.map(({ a, b, via }) => ({ a: flat([a]), b: flat([b]), via: flat([via]) })),
  ways: drawing.ways.map((way) => ({
    a: flat([way.a]),
    b: flat([way.b]),
    found: foundOf(way),
    points: flat(way.points),
  })),
  waysPack: drawing.ways.length === 0 ? null : waysPack,
  ...savedExtent(drawing.extent),
  marker: drawing.marker && {
    icon: drawing.marker.icon,
    sizePx: held(drawing.marker.sizePx, 1, 500),
    number: held(drawing.marker.number, 0, 1_000_000_000),
  },
  rings: drawing.rings.map(({ radiusM, paint, label }) => ({
    radiusMm: mm(radiusM),
    paint,
    label: words(label, 400),
  })),
  group: drawing.group === null ? null : words(drawing.group, 400),
  typeId: drawing.typeId,
  isLocked: drawing.isLocked,
  isHidden: drawing.isHidden === true,
});

/** The drawing that `savedOf` made these numbers of. */
export const drawingOf = (drawing: SavedDrawing): Measurement => ({
  id: drawing.id,
  kind: drawing.kind,
  label: drawing.label,
  labelStyle: styleOf(drawing.labelStyle),
  paint: drawing.paint,
  look: drawing.look,
  hasFigures: drawing.hasFigures,
  extent: extentOf(drawing),
  marker: drawing.marker,
  points: placesOf(drawing.points),
  branches: drawing.branches.map(placesOf),
  shape: drawing.shape,
  bends: drawing.bends.map(({ a, b, via }) => ({
    a: placeOf(a),
    b: placeOf(b),
    via: placeOf(via),
  })),
  ways: drawing.ways.map(({ a, b, found, points }) => ({
    a: placeOf(a),
    b: placeOf(b),
    points: placesOf(points),
    isRoad: found === 'road',
    ...(found === 'too-long' ? { isTooLong: true } : {}),
  })),
  rings: drawing.rings.map(({ radiusMm, paint, label }) => ({
    radiusM: radiusMm / THOUSANDTHS,
    paint,
    label,
  })),
  group: drawing.group,
  typeId: drawing.typeId,
  isLocked: drawing.isLocked,
  ...(drawing.isHidden ? { isHidden: true } : {}),
});

const savedType = (type: OwnType): SavedDrawingType => ({
  id: type.id,
  name: words(type.name, 400),
  meaning: words(type.meaning, 20_000),
  kind: type.kind,
  look: savedLook(type.look),
  paint: type.paint,
  labelStyle: savedStyle(type.labelStyle),
  marker: type.marker && { icon: type.marker.icon, sizePx: held(type.marker.sizePx, 1, 500) },
});

export const DRAWINGS_PART: ProjectPart<DrawnInProject> = {
  path: 'drawings.json',
  empty: { committed: [], ownTypes: [], lastId: 0, lastTypeId: 0, waysPack: null },
  write: ({ committed, ownTypes, lastId, lastTypeId, waysPack }) =>
    lastId === 0 && lastTypeId === 0
      ? null
      : projectDrawingsEntry({
          kind: 'project-drawings',
          schemaVersion: 1,
          lastId,
          drawings: withoutBlanks(committed).map((each) => savedOf(each, waysPack)),
          lastTypeId,
          types: ownTypes.map(savedType),
        }),
  read(data) {
    const read = parseProjectDrawings(data);
    if (!read.ok) return read;
    const { drawings, types, lastId, lastTypeId } = read.value;
    const waysPack = drawings.find((each) => each.waysPack !== null)?.waysPack ?? null;
    return ok({
      committed: drawings.map((each) =>
        drawingOf(each.waysPack === waysPack ? each : { ...each, ways: [] }),
      ),
      ownTypes: types.map(({ labelStyle, ...type }) => ({
        ...type,
        labelStyle: styleOf(labelStyle),
      })),
      lastId,
      lastTypeId,
      waysPack,
    });
  },
  settle: ({ committed, ownTypes, waysPack }, present) => ({
    committed: withoutBlanks(waysPack === present.waysPack ? committed : withoutWays(committed)),
    ownTypes,
    lastId: present.lastId,
    lastTypeId: present.lastTypeId,
    waysPack: present.waysPack,
  }),
};
