/**
 * The entry `drawings.json` of a project, version 2: what was drawn on the map, and the planner's own
 * types of drawings (`docs/plans/map-projects.md` section 2; ADR-0075).
 *
 * @remarks
 * Owns: `ProjectDrawingsV2`, and what a drawing of each kind has: its points, its size, its marker.
 * Does not own: the project around it (`project.ts`), or how a drawing is made, changed or painted (the
 * interface).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: as `project.ts`. The interface takes for granted that a rectangle has a size and a marker its
 * sign, so an entry where one is missing is refused here.
 */
import * as z from 'zod/mini';
import { MAX_PLACES, Places, Sha256Hex, text, whole } from './primitives.ts';

/**
 * The kinds of drawings, and what one of each has. A line of one point shows nothing and is let through: a
 * project that was saved must open.
 */
const KINDS = {
  distance: { points: [1, MAX_PLACES], size: null },
  bearing: { points: [2, 2], size: null },
  area: { points: [1, MAX_PLACES], size: null },
  rings: { points: [1, 1], size: null },
  text: { points: [1, 1], size: null },
  line: { points: [1, MAX_PLACES], size: null },
  freehand: { points: [1, MAX_PLACES], size: null },
  arrow: { points: [1, MAX_PLACES], size: null },
  corridor: { points: [1, MAX_PLACES], size: 'strip' },
  closed: { points: [1, MAX_PLACES], size: null },
  'free-area': { points: [1, MAX_PLACES], size: null },
  rectangle: { points: [1, 1], size: 'box' },
  circle: { points: [1, 1], size: 'box' },
  ellipse: { points: [1, 1], size: 'box' },
  sector: { points: [1, 1], size: 'sector' },
  'wide-arrow': { points: [1, MAX_PLACES], size: 'strip' },
  marker: { points: [1, 1], size: null },
  note: { points: [2, 2], size: null },
} as const satisfies Record<
  string,
  { points: readonly [number, number]; size: 'box' | 'sector' | 'strip' | null }
>;

// SAFETY: the keys of the table are its own keys.
const Kind = z.enum(Object.keys(KINDS) as (keyof typeof KINDS)[]);

/** Further than any two places on the globe are apart, in millimetres. */
export const DRAWN_LENGTH_MAX_MM = 40_100_000_000;
const lengthMm = whole(0, DRAWN_LENGTH_MAX_MM);
const angleMilliDeg = whole(0, 359_999);
const id = whole(1, 1_000_000_000);

/** The colours that a planner chooses from. */
export const DrawnPaint = z.enum([
  'blue',
  'red',
  'green',
  'yellow',
  'orange',
  'violet',
  'brown',
  'black',
  'white',
]);

/** How a drawing is drawn. */
export const DrawnLook = z.strictObject({
  line: z
    .enum(['solid', 'dashed', 'dotted', 'dash-dot', 'dash-dot-dot', 'double', 'ticks', 'arrows'])
    .check(z.describe('How the line or the edge is drawn.')),
  start: z
    .enum(['none', 'arrow', 'open-arrow', 'dot', 'bar'])
    .check(z.describe('What stands where the line begins.')),
  end: z
    .enum(['none', 'arrow', 'open-arrow', 'dot', 'bar'])
    .check(z.describe('What stands where the line ends.')),
  widthPx: whole(1, 100).check(z.describe('Width of the line, in pixels of the screen.')),
  fill: z
    .enum(['none', 'even', 'stripes', 'crossed', 'dots'])
    .check(z.describe('What an area is filled with.')),
  strengthPct: whole(0, 100).check(
    z.describe('How much of the ground the fill covers, in percent.'),
  ),
  hasPoints: z.boolean().check(z.describe('Whether its points are marked while it is not chosen.')),
});

const LabelStyle = z.strictObject({
  sizePx: whole(1, 500).check(z.describe('Height of the letters, in pixels of the screen.')),
  isBold: z.boolean().check(z.describe('Whether it is bold.')),
  isItalic: z.boolean().check(z.describe('Whether it is italic.')),
  outline: z.enum(['light', 'dark', 'none']).check(z.describe('What the letters are edged with.')),
  paint: z
    .nullable(DrawnPaint)
    .check(z.describe('Colour of the letters; null for the one that suits the edge.')),
  place: z
    .enum(['end', 'middle', 'along'])
    .check(z.describe('Where the label of a line stands; `along` repeats it.')),
  turnMilliDeg: angleMilliDeg.check(
    z.describe('How far a text is turned clockwise, in thousandths of a degree.'),
  ),
});

const sign = z.enum(['dot', 'ring', 'triangle', 'cross', 'star', 'flag', 'house', 'number']);
const signPx = whole(1, 500);

const place = Places(1, 1);

const DrawingV1 = z.strictObject({
  id: id.check(z.describe('Identifier in this entry; no other drawing ever has it.')),
  kind: Kind.check(z.describe('What it is.')),
  label: text(20_000).check(z.describe('What the planner wrote on it; may be empty.')),
  labelStyle: LabelStyle.check(z.describe('How the label is written.')),
  paint: z.nullable(DrawnPaint).check(z.describe('Colour; null for the one of its kind.')),
  look: DrawnLook.check(z.describe('How it is drawn.')),
  hasFigures: z.boolean().check(z.describe('Whether its figures stand on the map.')),
  points: Places(1, MAX_PLACES).check(
    z.describe(
      'Its points on WGS 84, in 10^-8 degree: latitude and longitude of the first, then of the next. One with a size has only its middle.',
    ),
  ),
  branches: z
    .array(Places(2, MAX_PLACES))
    .check(z.maxLength(10_000), z.describe('Further lines of a line, each as `points`.')),
  shape: z
    .enum(['straight', 'curved', 'roads'])
    .check(z.describe('How it runs between its points.')),
  bends: z
    .array(
      z.strictObject({
        a: place.check(z.describe('Where the leg begins, as `points`.')),
        b: place.check(z.describe('Where the leg ends, as `points`.')),
        via: place.check(z.describe('Where the leg passes halfway, as `points`.')),
      }),
    )
    .check(z.maxLength(100_000), z.describe('The legs that were bent by hand.')),
  ways: z
    .array(
      z.strictObject({
        a: place.check(z.describe('Where the leg begins, as `points`.')),
        b: place.check(z.describe('Where the leg ends, as `points`.')),
        found: z
          .enum(['road', 'no-road', 'too-long'])
          .check(z.describe('Whether a road leads there, none does, or none was looked for.')),
        points: Places(0, MAX_PLACES).check(z.describe('Its course, as `points`.')),
      }),
    )
    .check(z.maxLength(100_000), z.describe('What was found along the roads, leg by leg.')),
  waysPack: z
    .nullable(Sha256Hex)
    .check(z.describe('Content hash of the pack whose roads `ways` follow; null for none.')),
  box: z
    .nullable(
      z.strictObject({
        lengthMm: lengthMm.check(z.describe('Length, in millimetres.')),
        widthMm: lengthMm.check(z.describe('Width, in millimetres.')),
        turnMilliDeg: angleMilliDeg.check(
          z.describe('True bearing of the length, in thousandths of a degree.'),
        ),
      }),
    )
    .check(z.describe('Size of a rectangle, a circle or an ellipse; null for other kinds.')),
  sector: z
    .nullable(
      z.strictObject({
        fromMilliDeg: angleMilliDeg.check(
          z.describe('True bearing of its first edge, in thousandths of a degree.'),
        ),
        toMilliDeg: angleMilliDeg.check(z.describe('That of its last edge, clockwise.')),
        nearMm: lengthMm.check(z.describe('Where it begins, in millimetres from its point.')),
        farMm: lengthMm.check(z.describe('Where it ends, in millimetres from its point.')),
      }),
    )
    .check(z.describe('Size of a sector; null for other kinds.')),
  strip: z
    .nullable(
      z.strictObject({
        widthMm: lengthMm.check(z.describe('Width, in millimetres.')),
        headMm: z
          .nullable(lengthMm)
          .check(z.describe('Width of the head of an arrow, in millimetres; null for none.')),
      }),
    )
    .check(z.describe('Size of a corridor or a wide arrow; null for other kinds.')),
  marker: z
    .nullable(
      z.strictObject({
        icon: sign.check(z.describe('Its sign.')),
        sizePx: signPx.check(z.describe('Its size, in pixels of the screen.')),
        number: whole(0, 1_000_000_000).check(z.describe('The number in the sign `number`.')),
      }),
    )
    .check(z.describe('The sign of a marker; null for other kinds.')),
  rings: z
    .array(
      z.strictObject({
        radiusMm: lengthMm.check(z.describe('Radius, in millimetres.')),
        paint: z
          .nullable(DrawnPaint)
          .check(z.describe('What it is filled with; null for nothing.')),
        label: text(400).check(z.describe('What stands before the radius; may be empty.')),
      }),
    )
    .check(z.maxLength(100), z.describe('Range rings; empty for other kinds.')),
  groupId: z
    .nullable(id)
    .check(z.describe('Identifier of its group in `groups.json`; null for none.')),
  typeId: z
    .nullable(id)
    .check(z.describe('Identifier of the type in `types` that it is of; null for none.')),
  isLocked: z.boolean().check(z.describe('Whether it is kept from changes.')),
  isHidden: z.boolean().check(z.describe('Whether it is left off the map.')),
});

const OwnTypeV1 = z.strictObject({
  id: id.check(z.describe('Identifier in this entry; no other type ever has it.')),
  name: text(400).check(z.describe('Name that the planner gave.')),
  meaning: text(20_000).check(z.describe('What it means, in the words of the planner.')),
  kind: Kind.check(z.describe('What a new drawing of the type is.')),
  look: DrawnLook.check(z.describe('How it is drawn.')),
  paint: z.nullable(DrawnPaint).check(z.describe('Colour; null for the one of its kind.')),
  labelStyle: LabelStyle.check(z.describe('How its label is written.')),
  marker: z
    .nullable(
      z.strictObject({
        icon: sign.check(z.describe('Its sign.')),
        sizePx: signPx.check(z.describe('Its size, in pixels of the screen.')),
      }),
    )
    .check(z.describe('The sign of a marker; null for other kinds.')),
});

type Drawing = z.infer<typeof DrawingV1>;

/** Whether a drawing has what its kind has, and nothing of another. */
function isWhole(drawing: Drawing): boolean {
  const { points, size } = KINDS[drawing.kind];
  const count = drawing.points.length / 2;
  return (
    count >= points[0] &&
    count <= points[1] &&
    (['box', 'sector', 'strip'] as const).every(
      (each) => (drawing[each] !== null) === (each === size),
    ) &&
    (drawing.marker !== null) === (drawing.kind === 'marker')
  );
}

/** Whether every id is there once and none is above `last`. */
const areIds = (items: readonly { readonly id: number }[], last: number): boolean =>
  new Set(items.map((item) => item.id)).size === items.length &&
  items.every((item) => item.id <= last);

/** One drawing, whole: with the points and the size of its kind. */
export const SavedDrawingV1 = DrawingV1.check(
  z.refine(isWhole, { error: 'A drawing has the points and the size of its kind.' }),
);

/** The entry `drawings.json`, version 2. */
export const ProjectDrawingsV2 = z
  .strictObject({
    kind: z.literal('project-drawings').check(z.describe('Entry kind; always project-drawings.')),
    schemaVersion: z
      .literal(2)
      .check(z.describe('Version of this entry; 1 is upgraded as it is read.')),
    lastId: whole(0, 1_000_000_000).check(
      z.describe('The highest id that a drawing has had; no id is used again.'),
    ),
    drawings: z
      .array(SavedDrawingV1)
      .check(z.maxLength(100_000), z.describe('The drawings, the lowest on the map first.')),
    lastTypeId: whole(0, 1_000_000_000).check(
      z.describe('The highest id that a type has had; no id is used again.'),
    ),
    types: z
      .array(OwnTypeV1)
      .check(z.maxLength(10_000), z.describe("The planner's own types of drawings.")),
  })
  .check(
    z.refine(({ drawings, lastId }) => areIds(drawings, lastId), { path: ['lastId'] }),
    z.refine(({ types, lastTypeId }) => areIds(types, lastTypeId), { path: ['lastTypeId'] }),
  );

/** The parsed entry `drawings.json`. */
export type ProjectDrawings = z.infer<typeof ProjectDrawingsV2>;
/** One drawing as a project saves it. */
export type SavedDrawing = ProjectDrawings['drawings'][number];
/** A type of the planner's own as a project saves it. */
export type SavedDrawingType = ProjectDrawings['types'][number];
