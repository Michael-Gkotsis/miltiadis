/**
 * The project file, version 1 (`docs/plans/map-projects.md` section 2; `docs/formats/project-v1.md`): its
 * manifest, and the entry that holds the view of the map.
 *
 * @remarks
 * Owns: `ProjectManifestV1`, the shape of `manifest.json`, `ProjectMapV1`, that of `map.json`,
 * `MapViewV1`, a view of the map as every entry saves it, and `ProjectStateV1`, a state in the store.
 * Does not own: the byte limits, digests and rules across entries (`../formats/project.ts`), or the
 * entries of other parts, which each have a schema and a version of their own.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: a project comes from another person's machine. Every object is strict, every text and list
 * has a limit, and the path of an entry has no `..`, no drive and no separator of Windows.
 *
 * @see ADR-0075
 */
import * as z from 'zod/mini';
import { PackManifestV1 } from './pack-manifest.ts';
import { EpochMs, Sha256Hex } from './primitives.ts';

/** A whole number from `low` to `high`. */
const whole = (low: number, high: number): z.ZodMiniNumber =>
  z.number().check(z.int(), z.gte(low), z.lte(high));

/** Text that a planner typed. The limit is above that of every field in the interface. */
const text = (most: number): z.ZodMiniString =>
  z.string().check(
    z.maxLength(most),
    z.refine((value) => value.isWellFormed()),
  );

/** The most entries of a project. */
const MAX_ENTRIES = 256;

/** One entry of a project file. */
const EntryV1 = z.strictObject({
  path: z.string().check(
    z.maxLength(120),
    z.regex(/^[a-z0-9][a-z0-9_-]*(?:[./][a-z0-9_-]+)*$/),
    z.refine((path) => path !== 'manifest.json' && path !== 'meta.json'),
    z.describe('Path in the zip, with forward slashes; each path once, in the order of the text.'),
  ),
  class: z
    .enum(['map', 'content', 'history'])
    .check(
      z.describe(
        '`map`: read by no calculation; `content`: a calculation reads it; `history`: how content came about.',
      ),
    ),
  items: z
    .nullable(whole(0, 1_000_000_000))
    .check(z.describe('How many things it lists, for the list of projects; null for no list.')),
  bytes: whole(0, 67_108_864).check(z.describe('Size of the entry, in bytes.')),
  sha256: Sha256Hex.check(z.describe('SHA-256 of the bytes of the entry.')),
});

/** The manifest of a project file, version 1. */
export const ProjectManifestV1 = z.strictObject({
  kind: z.literal('project').check(z.describe('File kind; always project.')),
  schemaVersion: z.literal(1).check(z.describe('Format version; this schema reads only 1.')),
  uid: z
    .string()
    .check(
      z.regex(/^[0-9a-f]{32}$/),
      z.describe('The project, whatever its name: 32 random hexadecimal digits.'),
    ),
  name: text(400).check(z.describe('Name that the planner gave; empty before there is one.')),
  marking: text(400).check(z.describe('Marking printed on every output; empty for none.')),
  pack: z
    .nullable(
      z.strictObject({
        id: PackManifestV1.shape.id.check(z.describe('Identifier of the pack.')),
        name: PackManifestV1.shape.name.check(z.describe('Name of the pack.')),
        contentHash: Sha256Hex.check(z.describe('Content hash of the pack.')),
        patches: z
          .array(Sha256Hex)
          .check(
            z.maxLength(64),
            z.describe('Content hashes of the better heights that lay over it, the oldest first.'),
          ),
      }),
    )
    .check(z.describe('The terrain pack that was open at the last change; null for none.')),
  entries: z
    .array(EntryV1)
    .check(z.maxLength(MAX_ENTRIES), z.describe('Every other entry of the file but `meta.json`.')),
});

/** What the map shows and from where, as every entry of a project saves it. */
export const MapViewV1 = z.strictObject({
  latE8: whole(-9_000_000_000, 9_000_000_000).check(
    z.describe('Latitude of the centre on WGS 84, in 10^-8 degree.'),
  ),
  lonE8: whole(-18_000_000_000, 18_000_000_000).check(
    z.describe('Longitude of the centre on WGS 84, in 10^-8 degree.'),
  ),
  zoomMilli: whole(0, 30_000).check(z.describe('Zoom, in thousandths.')),
  bearingMilliDeg: whole(0, 359_999).check(
    z.describe('True bearing of the top of the map, in thousandths of a degree.'),
  ),
  pitchMilliDeg: whole(0, 90_000).check(
    z.describe('Tilt from looking straight down, in thousandths of a degree.'),
  ),
  is3d: z.boolean().check(z.describe('Whether the ground is shown with its heights.')),
  heightScaleMilli: whole(1000, 3000).check(
    z.describe('How many times higher the ground is shown than it is, in thousandths.'),
  ),
  centreHeightMm: z
    .nullable(whole(-12_000_000, 12_000_000))
    .check(z.describe('Height of the ground at the centre, in millimetres; null when not known.')),
});

/** The entry `map.json`, version 1. */
export const ProjectMapV1 = z.strictObject({
  kind: z.literal('project-map').check(z.describe('Entry kind; always project-map.')),
  schemaVersion: z.literal(1).check(z.describe('Version of this entry; this schema reads only 1.')),
  description: text(20_000).check(z.describe('What the planner wrote about the project.')),
  view: z.nullable(MapViewV1).check(z.describe('The view at the last save; null for none.')),
  lastViewId: whole(0, 1_000_000_000).check(
    z.describe('The highest id that a named view has had; no id is used again.'),
  ),
  views: z
    .array(
      z.strictObject({
        id: whole(1, 1_000_000_000).check(z.describe('Identifier of the view in this entry.')),
        name: text(400).check(z.describe('Name that the planner gave.')),
        view: MapViewV1.check(z.describe('What it shows.')),
      }),
    )
    .check(z.maxLength(1000), z.describe('The named views, in the order of their list.')),
});

/**
 * A state of a project in the application's folder, version 1: the present one, the one before it, or a
 * version that was kept. The manifest and the entries lie beside it, each under its digest.
 */
export const ProjectStateV1 = z.strictObject({
  kind: z.literal('project-state').check(z.describe('File kind; always project-state.')),
  schemaVersion: z.literal(1).check(z.describe('Format version; this schema reads only 1.')),
  savedAtMs: EpochMs.check(z.describe('When it was saved, in milliseconds since the Unix epoch.')),
  name: z
    .nullable(text(400))
    .check(z.describe('Name that the planner gave a version; null for none, and for no version.')),
  manifest: Sha256Hex.check(z.describe('SHA-256 of the bytes of its manifest.')),
});

/** A parsed manifest of a project file. */
export type ProjectManifest = z.infer<typeof ProjectManifestV1>;
/** What a project file says of one of its entries. */
export type ProjectEntryFacts = z.infer<typeof EntryV1>;
/** A parsed state of a project in the application's folder. */
export type ProjectState = z.infer<typeof ProjectStateV1>;
/** A view of the map as a project saves it. */
export type SavedMapView = z.infer<typeof MapViewV1>;
/** The parsed entry `map.json`. */
export type ProjectMap = z.infer<typeof ProjectMapV1>;
