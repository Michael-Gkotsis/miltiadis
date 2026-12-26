/**
 * The entry `studio.json` of a project, versions 1 and 2: the videos of the studio and their steps
 * (M2 plan 1.11, T105; ADR-0080).
 *
 * @remarks
 * Owns: `ProjectStudioV2`: which things a step can be of, what it can do with them and when;
 * `studioVersionOf`, the version that some videos need.
 * Does not own: what a moment of a video shows (`../studio/timeline.ts` and the renderer), the drawings and
 * kept items that a step names (`drawings.ts`, `kept-terrain.ts`), or the project around it (`project.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * A step names a thing by its id and copies nothing of it. That thing may be gone: the studio then shows
 * the step as one without its thing, so this schema does not ask whether an id is there.
 *
 * Version 2 differs from 1 in one thing: what is kept can change too. An entry without such a step is still
 * written as version 1, so that an older application opens every project that it can show.
 *
 * SECURITY: as `project.ts`.
 */
import * as z from 'zod/mini';
import { DRAWN_LENGTH_MAX_MM, DrawnLook, DrawnPaint } from './drawings.ts';
import { Places, text, whole } from './primitives.ts';
import { MapViewV1 } from './project.ts';

/** The longest video, in milliseconds: one hour. */
export const VIDEO_MAX_MS = 3_600_000;
/** All of a thing: shares are counted in 65,536ths, as on the time line. */
const WHOLE = 65_536;

const id = whole(1, 1_000_000_000);
const share = whole(0, WHOLE);

const ThingV1 = z.discriminatedUnion('of', [
  z.strictObject({
    of: z.literal('drawing').check(z.describe('A drawing, or a part of it.')),
    id: id.check(z.describe('Identifier of the drawing in `drawings.json`.')),
    part: z
      .enum(['all', 'line', 'fill', 'label', 'ring'])
      .check(z.describe('Which part; `ring` is one of its range rings.')),
    ring: z
      .nullable(whole(0, 99))
      .check(z.describe('Which ring, counted from 0; null for another part.')),
  }),
  z.strictObject({
    of: z.literal('kept').check(z.describe('A kept sight line, height profile or view.')),
    id: id.check(z.describe('Identifier in `terrain.json`.')),
  }),
  z.strictObject({
    of: z.literal('layer').check(z.describe('A layer of the map, such as the grid.')),
    layer: z
      .string()
      .check(z.regex(/^[a-z][a-z0-9-]{0,63}$/), z.describe('Its name in the application.')),
  }),
  z.strictObject({ of: z.literal('view').check(z.describe('Where the map is seen from.')) }),
  z.strictObject({
    of: z.literal('words').check(z.describe('Words that belong to the video alone.')),
    id: id.check(z.describe('Identifier in `words` of the video.')),
  }),
]);

/** What a change gives a drawing, what is kept or words; what is null stays as it is. */
const ChangeV1 = z.strictObject({
  paint: z.nullable(DrawnPaint).check(z.describe('Colour.')),
  line: z.nullable(DrawnLook.shape.line).check(z.describe('How the line is drawn.')),
  widthPx: z
    .nullable(DrawnLook.shape.widthPx)
    .check(z.describe('Width of the line, in pixels of the screen.')),
  fill: z.nullable(DrawnLook.shape.fill).check(z.describe('What an area is filled with.')),
  strengthPct: z
    .nullable(DrawnLook.shape.strengthPct)
    .check(
      z.describe(
        'How much of the ground the fill covers, or how strongly what is kept is drawn, in percent.',
      ),
    ),
  text: z.nullable(text(20_000)).check(z.describe('What is written on it.')),
  sizePx: z
    .nullable(whole(1, 500))
    .check(z.describe('Height of the letters, in pixels of the screen.')),
  radiusMm: z
    .nullable(whole(1, DRAWN_LENGTH_MAX_MM))
    .check(z.describe('Radius of the range ring that the step is of, in millimetres.')),
  place: z
    .nullable(Places(1, 1))
    .check(
      z.describe(
        'Where a drawing of one point stands or a kept line ends, latitude and longitude, in 10^-8 degree.',
      ),
    ),
  targetMm: z
    .optional(z.nullable(whole(0, 100_000_000)))
    .check(
      z.describe(
        'Height of the target of a kept view above the ground, in millimetres; may be left out.',
      ),
    ),
});

const StepV1 = z.strictObject({
  id: id.check(z.describe('Identifier in this entry; no other step ever has it.')),
  thing: ThingV1.check(z.describe('What it is of.')),
  kind: z
    .enum(['appears', 'changes', 'leaves'])
    .check(z.describe('What happens; the view only `changes`.')),
  startMs: whole(0, VIDEO_MAX_MS).check(
    z.describe('When it begins, in milliseconds from the start of the video.'),
  ),
  lengthMs: whole(0, VIDEO_MAX_MS).check(z.describe('How long it takes; 0 for at once.')),
  pace: z.enum(['even', 'eased']).check(z.describe('At one speed, or with a soft start and end.')),
  way: z
    .enum(['fade', 'along', 'grow', 'letters'])
    .check(
      z.describe(
        '`fade`: more and more of all of it; `along`: from the start of the line to its end; `grow`: out of its middle; `letters`: one letter after the other.',
      ),
    ),
  fromShare: share.check(
    z.describe('Where a line begins to be there, in 65,536ths of its length.'),
  ),
  toShare: share.check(z.describe('Up to where it is there at the end of the step.')),
  isBackwards: z.boolean().check(z.describe('Whether a line runs from its end to its start.')),
  hasRest: z
    .boolean()
    .check(z.describe('Whether the part of a line that is not there yet is shown faintly.')),
  hasLength: z
    .boolean()
    .check(z.describe('Whether the length so far stands at the tip of a line while it runs.')),
  change: z
    .nullable(ChangeV1)
    .check(
      z.describe('What a step that changes a drawing, what is kept or words gives it; else null.'),
    ),
  view: z
    .nullable(MapViewV1)
    .check(z.describe('Where the map is seen from at the end of a step of the view; else null.')),
  follows: z
    .nullable(id)
    .check(z.describe('The drawn line that a step of the view follows on its way; null for none.')),
});

const WordsV1 = z.strictObject({
  id: id.check(z.describe('Identifier in this video.')),
  text: text(20_000).check(z.describe('What they say.')),
  xMilli: whole(0, 1000).check(
    z.describe('Where their middle is, in thousandths of the width of the picture.'),
  ),
  yMilli: whole(0, 1000).check(z.describe('That in thousandths of its height, from the top.')),
  sizeMilli: whole(5, 500).check(
    z.describe('Height of the letters, in thousandths of the shorter side of the picture.'),
  ),
});

type Step = z.infer<typeof StepV1>;

/** Whether a step has what its thing needs, and nothing of another. */
function isWhole({ thing, kind, change, view, follows, fromShare, toShare }: Step): boolean {
  const isView = thing.of === 'view';
  const isChanged = kind === 'changes' && thing.of !== 'view' && thing.of !== 'layer';
  return (
    (view !== null) === isView &&
    (!isView || kind === 'changes') &&
    (follows === null || isView) &&
    (change !== null) === isChanged &&
    (kind !== 'changes' || isView || isChanged) &&
    fromShare <= toShare &&
    (thing.of !== 'drawing' || (thing.ring !== null) === (thing.part === 'ring'))
  );
}

const areIds = (items: readonly { readonly id: number }[]): boolean =>
  new Set(items.map((item) => item.id)).size === items.length;

const VideoV1 = z
  .strictObject({
    id: id.check(z.describe('Identifier in this entry; no other video ever has it.')),
    name: text(400).check(z.describe('Name that the planner gave; may be empty.')),
    shape: z.enum(['wide', 'four-three', 'square']).check(z.describe('16:9, 4:3 or 1:1.')),
    lengthMs: whole(1, VIDEO_MAX_MS).check(z.describe('How long it is, in milliseconds.')),
    hasTitle: z.boolean().check(z.describe('Whether its name stands on it.')),
    hasScale: z.boolean().check(z.describe('Whether the scale and north stand on it.')),
    view: MapViewV1.check(z.describe('Where the map is seen from at the start.')),
    words: z.array(WordsV1).check(z.maxLength(1000), z.describe('Words of its own.')),
    steps: z
      .array(StepV1.check(z.refine(isWhole, { error: 'A step has what its thing needs.' })))
      .check(z.maxLength(10_000), z.describe('Its steps, as the list of the studio shows them.')),
  })
  .check(z.refine(({ words }) => areIds(words), { path: ['words'] }));

/**
 * The version of the entry that `videos` need: the older one, unless something kept changes in them or a
 * change has the height of a target, which the older one does not know.
 */
export const studioVersionOf = (
  videos: readonly { readonly steps: readonly Pick<Step, 'thing' | 'change'>[] }[],
): 1 | 2 =>
  videos.some(({ steps }) =>
    steps.some(
      ({ thing, change }) =>
        change !== null && (thing.of === 'kept' || change.targetMm !== undefined),
    ),
  )
    ? 2
    : 1;

/** The entry `studio.json`, versions 1 and 2. */
export const ProjectStudioV2 = z
  .strictObject({
    kind: z.literal('project-studio').check(z.describe('Entry kind; always project-studio.')),
    schemaVersion: z
      .literal([1, 2])
      .check(z.describe('Version of this entry; 2 where a step changes something kept.')),
    lastId: whole(0, 1_000_000_000).check(
      z.describe('The highest id that a video, a step or words have had; no id is used again.'),
    ),
    videos: z.array(VideoV1).check(z.maxLength(1000), z.describe('The videos, in their order.')),
  })
  .check(
    z.refine(
      ({ videos, lastId }) => {
        const steps = videos.flatMap((video) => video.steps);
        const all = [...videos, ...steps, ...videos.flatMap((video) => video.words)];
        return areIds(videos) && areIds(steps) && all.every((each) => each.id <= lastId);
      },
      { path: ['lastId'] },
    ),
    z.refine(({ videos, schemaVersion }) => schemaVersion >= studioVersionOf(videos), {
      path: ['schemaVersion'],
    }),
  );

/** The parsed entry `studio.json`. */
export type ProjectStudio = z.infer<typeof ProjectStudioV2>;
/** A video as a project saves it. */
export type SavedVideo = ProjectStudio['videos'][number];
/** A step of a video as a project saves it. */
export type SavedStep = SavedVideo['steps'][number];
