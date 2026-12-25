/**
 * The entry `terrain.json` of a project, version 2: the sight lines, height profiles and views that a
 * planner kept on the map, and what was asked of them together or of a drawn line
 * (`docs/plans/map-projects.md` section 2).
 *
 * @remarks
 * Owns: `ProjectTerrainV2`: what was asked, and the short form of the last answer with the pack that gave
 * it, so that a project on another pack can say what changed.
 * Does not own: the project around it (`project.ts`) or working an answer out, which is done anew at each
 * opening.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: as `project.ts`. A saved answer is only compared with a new one and never shown as one.
 */
import * as z from 'zod/mini';
import { Places, Sha256Hex, text, whole } from './primitives.ts';

const id = whole(1, 1_000_000_000);
const heightMm = whole(0, 100_000_000);
const groundMm = whole(-12_000_000, 12_000_000);

const AnswerV1 = z.strictObject({
  pack: Sha256Hex.check(z.describe('Content hash of the pack that gave it.')),
  patches: z
    .array(Sha256Hex)
    .check(
      z.maxLength(64),
      z.describe('Content hashes of the better heights that lay over it, the oldest first.'),
    ),
  blockMode: z
    .enum(['bare', 'surface', 'structures'])
    .check(z.describe('What blocked the view beside the ground.')),
  isCurved: z.boolean().check(z.describe('Whether the curvature of the earth was reckoned with.')),
  sees: z
    .nullable(z.enum(['visible', 'marginal-visible', 'marginal-hidden', 'hidden', 'unknown']))
    .check(z.describe('What a sight line said; null for other kinds.')),
  lowestMm: z
    .nullable(groundMm)
    .check(z.describe('Lowest ground of a profile, in millimetres; null for other kinds.')),
  highestMm: z
    .nullable(groundMm)
    .check(z.describe('Highest ground of a profile, in millimetres; null for other kinds.')),
  seenMilli: z
    .nullable(whole(0, 1000))
    .check(z.describe('Share of a view that is seen, in thousandths; null for other kinds.')),
});

const KeptV1 = z.strictObject({
  id: id.check(z.describe('Identifier in this entry; nothing else ever has it.')),
  kind: z.enum(['sight', 'profile', 'view']).check(z.describe('What it is.')),
  number: id.check(z.describe('Counts within its kind; names it while it has no label.')),
  label: text(400).check(z.describe('Name that the planner gave; may be empty.')),
  nameA: text(400).check(z.describe('Name of its first place; may be empty.')),
  nameB: text(400).check(z.describe('Name of its second place; may be empty.')),
  a: Places(1, 1).check(
    z.describe('Its first place, or the one of a view: latitude and longitude, in 10^-8 degree.'),
  ),
  b: z.nullable(Places(1, 1)).check(z.describe('Its second place, as `a`; null for a view.')),
  observerMm: heightMm.check(z.describe('Height of the eye above the ground, in millimetres.')),
  targetMm: heightMm.check(z.describe('Height of the target above the ground, in millimetres.')),
  radiusM: whole(1, 1_000_000).check(z.describe('How far a view looks, in metres.')),
  groupId: z
    .nullable(id)
    .check(z.describe('Identifier of its group in `groups.json`; null for none.')),
  isHidden: z.boolean().check(z.describe('Whether it is left off the map.')),
  answer: z.nullable(AnswerV1).check(z.describe('The last answer; null for none.')),
});

/** One way of a drawn line of `drawings.json`. One that is no more counts as nothing asked. */
const line = id.check(z.describe('Identifier of the drawn line in `drawings.json`.'));
const path = whole(0, 10_000).check(
  z.describe('Which way of the line: 0 for its own, then its branches in their order.'),
);

const OverviewV1 = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('several').check(z.describe('What several kept views see together.')),
    ids: z.array(id).check(z.minLength(1), z.maxLength(64), z.describe('Of the kept views.')),
  }),
  z.strictObject({
    kind: z.literal('along').check(z.describe('What is seen along a drawn line.')),
    line,
    path,
    isWhole: z.boolean().check(z.describe('From the whole line; else from one place of it.')),
    partE6: whole(0, 1_000_000).check(
      z.describe('Where that place is, in millionths of the length.'),
    ),
  }),
]);

const SeenFromV1 = z.strictObject({
  line,
  path,
  place: Places(1, 1).check(z.describe('Where it is seen from, as `a` of a kept one.')),
  keptId: z
    .nullable(id)
    .check(z.describe('The kept one whose place that is and stays; null for none.')),
});

/** The entry `terrain.json`, version 2. */
export const ProjectTerrainV2 = z
  .strictObject({
    kind: z.literal('project-terrain').check(z.describe('Entry kind; always project-terrain.')),
    schemaVersion: z
      .literal(2)
      .check(z.describe('Version of this entry; 1 is upgraded as it is read.')),
    lastId: whole(0, 1_000_000_000).check(
      z.describe('The highest id that anything kept has had; no id is used again.'),
    ),
    kept: z
      .array(KeptV1.check(z.refine(({ kind, b }) => (kind === 'view') === (b === null))))
      .check(z.maxLength(10_000), z.describe('What was kept, the oldest first.')),
    overview: z
      .nullable(OverviewV1)
      .check(z.describe('What was asked of several places together; null for nothing.')),
    seenFrom: z
      .nullable(SeenFromV1)
      .check(z.describe('Which drawn line was looked at, and from where; null for none.')),
  })
  .check(
    z.refine(
      ({ kept, lastId }) =>
        new Set(kept.map((each) => each.id)).size === kept.length &&
        kept.every((each) => each.id <= lastId),
      { path: ['lastId'] },
    ),
  );

/** The parsed entry `terrain.json`. */
export type ProjectTerrain = z.infer<typeof ProjectTerrainV2>;
/** What was kept, as a project saves it. */
export type SavedKept = ProjectTerrain['kept'][number];
