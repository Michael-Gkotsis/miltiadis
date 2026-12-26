/**
 * The project file: its entries as bytes, and the one door by which they are read
 * (`docs/plans/map-projects.md` section 2).
 *
 * @remarks
 * Owns: `writeProject` and `readProject`, the reading of a state of the store, the byte limits, the digests,
 * which entries this version knows, and the outcome for a file of a later version.
 * Does not own: the shape of the entries (`../schemas/project.ts`), the zip around them and the store of
 * the application (main), or the advisory `meta.json`, which is passed over.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * INVARIANT: an entry that this version does not know is given back byte for byte, so that opening and
 * saving a project in an older application loses nothing of it.
 *
 * SECURITY: as `pack-manifest.ts`: limited, strict, and no text of the file in an error.
 *
 * @see docs/formats/project-v1.md
 * @see ADR-0075
 */
import type * as z from 'zod/mini';
import { toHex } from '../bytes/hex.ts';
import { DataError } from '../core/errors.ts';
import { err, ok, type Result } from '../core/result.ts';
import { sha256 } from '../hash/sha256.ts';
import {
  ProjectDrawingsV2,
  SavedDrawingV1,
  type ProjectDrawings,
  type SavedDrawing,
} from '../schemas/drawings.ts';
import { ProjectSheetsV1, type ProjectSheets } from '../schemas/map-sheet.ts';
import { PrintSettings } from '../schemas/print.ts';
import { ProjectGroupsV1, type ProjectGroups } from '../schemas/project-groups.ts';
import { ProjectTerrainV2, type ProjectTerrain } from '../schemas/kept-terrain.ts';
import {
  PROJECT_ENTRY_MAX_BYTES,
  ProjectManifestV1,
  ProjectMapV1,
  ProjectStateV1,
  type ProjectEntryFacts,
  type ProjectManifest,
  type ProjectMap,
  type ProjectState,
} from '../schemas/project.ts';
import { ProjectStudioV2, type ProjectStudio } from '../schemas/studio.ts';
import { canonicalJson } from './canonical-json.ts';
import { drawingsFromV1, groupNamesOf, terrainFromV1 } from './named-groups.ts';
import { readJson, versionOf, type JsonFault } from './read-json.ts';

/** The largest `manifest.json` that is read, in bytes. */
export const PROJECT_MANIFEST_MAX_BYTES = 262_144;

/** The largest `map.json` that is read, in bytes. */
const MAP_MAX_BYTES = 4_194_304;

/** The largest `groups.json` that is read, in bytes. */
const GROUPS_MAX_BYTES = 8_388_608;

/** The largest `terrain.json` that is read, in bytes. */
const TERRAIN_MAX_BYTES = 33_554_432;

/** The largest `studio.json` that is read, in bytes. */
const STUDIO_MAX_BYTES = 33_554_432;

/** The largest state of a project that is read, in bytes. */
const STATE_MAX_BYTES = 4096;
/** The largest `sheets.json` that is read, in bytes. */
const SHEETS_MAX_BYTES = 262_144;
/** Settings of one window, with a title of 80 characters. */
const PRINT_MAX_BYTES = 4096;

const MANIFEST = 'manifest.json';
const META = 'meta.json';
const MAP = 'map.json';
const DRAWINGS = 'drawings.json';
const GROUPS = 'groups.json';
const TERRAIN = 'terrain.json';
const PRINT = 'print.json';
const SHEETS = 'sheets.json';
const STUDIO = 'studio.json';

/** What a project is, beside its entries. */
export type ProjectHead = Pick<ProjectManifest, 'uid' | 'name' | 'marking' | 'pack'>;

/** An entry of a project with its bytes, which nobody changes. */
export interface ProjectEntry extends Pick<ProjectEntryFacts, 'path' | 'class' | 'items'> {
  readonly data: Uint8Array;
}

/** A project as its file holds it. */
export interface Project {
  readonly head: ProjectHead;
  /** Every entry but the manifest, known or not, in the order of the paths. */
  readonly entries: readonly ProjectEntry[];
  /** The parsed `map.json`; null when the file has none. */
  readonly map: ProjectMap | null;
  /** The parsed `drawings.json`; null when the file has none. */
  readonly drawings: ProjectDrawings | null;
  /** The parsed `groups.json`, or the groups that older drawings name; null when the file has none. */
  readonly groups: ProjectGroups | null;
  /** The parsed `terrain.json`; null when the file has none. */
  readonly terrain: ProjectTerrain | null;
  /** The parsed `studio.json`; null when the file has none. */
  readonly studio: ProjectStudio | null;
  /** The parsed `sheets.json`; null when the file has none. */
  readonly sheets: ProjectSheets | null;
}

type Reason =
  JsonFault | 'schema' | 'no-manifest' | 'order' | 'missing' | 'unlisted' | 'digest' | 'class';

function invalid(file: string, reason: Reason, field = ''): Result<never, DataError> {
  const where = field === '' ? { file } : { file, field };
  return err(new DataError('project.invalid', where, { data: { reason } }));
}

/**
 * The JSON file `file` of a project, of `kind`. This version knows version 1 of it, and where `fromV1` makes
 * version 2 of that, version 2.
 */
function readEntry<T>(
  file: string,
  kind: string,
  schema: z.ZodMiniType<T>,
  maxBytes: number,
  bytes: Uint8Array,
  fromV1?: (json: unknown) => unknown,
): Result<T, DataError> {
  const json = readJson(bytes, maxBytes);
  if (!json.ok) return invalid(file, json.error);
  const schemaVersion = versionOf(json.value, kind);
  if (schemaVersion !== undefined && schemaVersion > (fromV1 === undefined ? 1 : 2)) {
    const where = { file, field: 'schemaVersion' };
    return err(new DataError('project.newer-schema', where, { data: { schemaVersion } }));
  }
  const parsed = schema.safeParse(
    fromV1 !== undefined && schemaVersion === 1 ? fromV1(json.value) : json.value,
  );
  return parsed.success
    ? ok(parsed.data)
    : invalid(file, 'schema', parsed.error.issues[0]?.path.join('.'));
}

/** `map` as an entry of a project. */
export function projectMapEntry(map: ProjectMap): ProjectEntry {
  return { path: MAP, class: 'map', items: map.views.length, data: canonicalJson(map) };
}

/** Reads the bytes of a `map.json`. The codes of a `DataError` are those of `readProject`. */
export const parseProjectMap = (bytes: Uint8Array): Result<ProjectMap, DataError> =>
  readEntry(MAP, 'project-map', ProjectMapV1, MAP_MAX_BYTES, bytes);

/** What the print window was set to, as an entry of a project. */
export const projectPrintEntry = (print: PrintSettings): ProjectEntry => ({
  path: PRINT,
  class: 'map',
  items: 0,
  data: canonicalJson(print),
});

/** Reads the bytes of a `print.json`. The codes of a `DataError` are those of `readProject`. */
export const parseProjectPrint = (bytes: Uint8Array): Result<PrintSettings, DataError> =>
  readEntry(PRINT, 'map-print', PrintSettings, PRINT_MAX_BYTES, bytes);

/** `drawings` as an entry of a project. */
export function projectDrawingsEntry(drawings: ProjectDrawings): ProjectEntry {
  const items = drawings.drawings.length;
  return { path: DRAWINGS, class: 'map', items, data: canonicalJson(drawings) };
}

/** Reads the bytes of a `drawings.json`. The codes of a `DataError` are those of `readProject`. */
export const parseProjectDrawings = (bytes: Uint8Array): Result<ProjectDrawings, DataError> =>
  readEntry(
    DRAWINGS,
    'project-drawings',
    ProjectDrawingsV2,
    PROJECT_ENTRY_MAX_BYTES,
    bytes,
    drawingsFromV1,
  );

/** `fields` as one drawing of a project; null when they are not one. For drawings from another file. */
export function savedDrawingOf(fields: unknown): SavedDrawing | null {
  const parsed = SavedDrawingV1.safeParse(fields);
  return parsed.success ? parsed.data : null;
}

/** `groups` as an entry of a project. */
export function projectGroupsEntry(groups: ProjectGroups): ProjectEntry {
  return { path: GROUPS, class: 'map', items: groups.groups.length, data: canonicalJson(groups) };
}

/** Reads the bytes of a `groups.json`. The codes of a `DataError` are those of `readProject`. */
export const parseProjectGroups = (bytes: Uint8Array): Result<ProjectGroups, DataError> =>
  readEntry(GROUPS, 'project-groups', ProjectGroupsV1, GROUPS_MAX_BYTES, bytes);

/** `terrain` as an entry of a project. */
export function projectTerrainEntry(terrain: ProjectTerrain): ProjectEntry {
  return {
    path: TERRAIN,
    class: 'map',
    items: terrain.kept.length,
    data: canonicalJson(terrain),
  };
}

/** Reads the bytes of a `terrain.json`. The codes of a `DataError` are those of `readProject`. */
export const parseProjectTerrain = (bytes: Uint8Array): Result<ProjectTerrain, DataError> =>
  readEntry(TERRAIN, 'project-terrain', ProjectTerrainV2, TERRAIN_MAX_BYTES, bytes, terrainFromV1);

/**
 * `entries` with a `groups.json` for the groups that an older `drawings.json` only names; `entries` itself
 * where there is one, or no name.
 */
export function withNamedGroups(entries: readonly ProjectEntry[]): readonly ProjectEntry[] {
  const drawings = entries.find(({ path }) => path === DRAWINGS);
  if (drawings === undefined || entries.some(({ path }) => path === GROUPS)) return entries;
  const json = readJson(drawings.data, PROJECT_ENTRY_MAX_BYTES);
  const names = json.ok ? groupNamesOf(json.value) : [];
  if (names.length === 0) return entries;
  const groups = names.map((name, i) => ({ id: i + 1, name, isHidden: false, isLocked: false }));
  const entry = projectGroupsEntry({
    kind: 'project-groups',
    schemaVersion: 1,
    lastId: groups.length,
    groups,
  });
  return [...entries, entry].sort(byPath);
}

/** `studio` as an entry of a project. */
export function projectStudioEntry(studio: ProjectStudio): ProjectEntry {
  return { path: STUDIO, class: 'map', items: studio.videos.length, data: canonicalJson(studio) };
}

/** Reads the bytes of a `studio.json`. The codes of a `DataError` are those of `readProject`. */
export const parseProjectStudio = (bytes: Uint8Array): Result<ProjectStudio, DataError> =>
  // Its first version is a second one that uses less.
  readEntry(STUDIO, 'project-studio', ProjectStudioV2, STUDIO_MAX_BYTES, bytes, (json) => json);

/** `sheets` as an entry of a project. */
export function projectSheetsEntry(sheets: ProjectSheets): ProjectEntry {
  return { path: SHEETS, class: 'map', items: sheets.sheets.length, data: canonicalJson(sheets) };
}

/** Reads the bytes of a `sheets.json`. The codes of a `DataError` are those of `readProject`. */
export const parseProjectSheets = (bytes: Uint8Array): Result<ProjectSheets, DataError> =>
  readEntry(SHEETS, 'project-sheets', ProjectSheetsV1, SHEETS_MAX_BYTES, bytes);

/** The entry `path` of a project as `read` gives it; null when there is none. */
function mapPart<T>(
  entries: readonly ProjectEntry[],
  path: string,
  read: (bytes: Uint8Array) => Result<T, DataError>,
): Result<T | null, DataError> {
  const entry = entries.find((each) => each.path === path);
  if (entry === undefined) return ok(null);
  return entry.class === 'map' ? read(entry.data) : invalid(path, 'class');
}

const byPath = (a: { readonly path: string }, b: { readonly path: string }): number =>
  a.path < b.path ? -1 : 1;

/** What a manifest says of `entry`. */
export function projectEntryFacts({
  path,
  class: of,
  items,
  data,
}: ProjectEntry): ProjectEntryFacts {
  return { path, class: of, items, bytes: data.byteLength, sha256: toHex(sha256(data)) };
}

/** The bytes of the `manifest.json` of a project with the entries of `facts`, in any order. */
export function writeProjectManifest(
  { uid, name, marking, pack }: ProjectHead,
  facts: readonly ProjectEntryFacts[],
): Uint8Array {
  const entries = [...facts].sort(byPath);
  const manifest: ProjectManifest = {
    kind: 'project',
    schemaVersion: 1,
    uid,
    name,
    marking,
    pack,
    entries,
  };
  return canonicalJson(manifest);
}

/** The files of a project by their path, the manifest first and the others in the order of the paths. */
export function writeProject(
  head: ProjectHead,
  entries: readonly ProjectEntry[],
): ReadonlyMap<string, Uint8Array> {
  return new Map([
    [MANIFEST, writeProjectManifest(head, entries.map(projectEntryFacts))],
    ...[...entries].sort(byPath).map(({ path, data }) => [path, data] as const),
  ]);
}

/** Reads a `manifest.json` by itself, as the list of projects does. */
export function parseProjectManifest(bytes: Uint8Array): Result<ProjectManifest, DataError> {
  const read = readEntry(MANIFEST, 'project', ProjectManifestV1, PROJECT_MANIFEST_MAX_BYTES, bytes);
  if (!read.ok) return read;
  const paths = read.value.entries.map(({ path }) => path);
  const wrong = paths.findIndex((path, i) => i > 0 && path <= (paths[i - 1] ?? ''));
  return wrong < 0 ? read : invalid(MANIFEST, 'order', `entries.${String(wrong)}.path`);
}

/**
 * Reads the files of a project, by their path.
 *
 * @remarks
 * A `DataError` has the code `project.newer-schema` when the manifest or an entry that this version
 * knows is of a later one, and `project.invalid` for every other refusal; it names the entry.
 */
export function readProject(files: ReadonlyMap<string, Uint8Array>): Result<Project, DataError> {
  const bytes = files.get(MANIFEST);
  if (bytes === undefined) return invalid(MANIFEST, 'no-manifest');
  const manifest = parseProjectManifest(bytes);
  if (!manifest.ok) return manifest;
  const { uid, name, marking, pack, entries } = manifest.value;
  const listed = new Set([MANIFEST, META, ...entries.map(({ path }) => path)]);
  // The name of such a file comes from the zip, so the error does not hold it.
  if ([...files.keys()].some((path) => !listed.has(path))) return invalid(MANIFEST, 'unlisted');
  const held: ProjectEntry[] = [];
  for (const { path, class: of, items, bytes: size, sha256: digest } of entries) {
    const data = files.get(path);
    if (data === undefined) return invalid(path, 'missing');
    if (data.byteLength !== size || toHex(sha256(data)) !== digest) return invalid(path, 'digest');
    held.push({ path, class: of, items, data });
  }
  const map = mapPart(held, MAP, (data) =>
    readEntry(MAP, 'project-map', ProjectMapV1, MAP_MAX_BYTES, data),
  );
  if (!map.ok) return map;
  const drawings = mapPart(held, DRAWINGS, parseProjectDrawings);
  if (!drawings.ok) return drawings;
  const groups = mapPart(withNamedGroups(held), GROUPS, parseProjectGroups);
  if (!groups.ok) return groups;
  const terrain = mapPart(held, TERRAIN, parseProjectTerrain);
  if (!terrain.ok) return terrain;
  const print = mapPart(held, PRINT, parseProjectPrint);
  if (!print.ok) return print;
  const studio = mapPart(held, STUDIO, parseProjectStudio);
  if (!studio.ok) return studio;
  const sheets = mapPart(held, SHEETS, parseProjectSheets);
  if (!sheets.ok) return sheets;
  const head = { uid, name, marking, pack };
  return ok({
    head,
    entries: held,
    map: map.value,
    drawings: drawings.value,
    groups: groups.value,
    terrain: terrain.value,
    studio: studio.value,
    sheets: sheets.value,
  });
}

/** Reads a state of the store of projects. The codes of a `DataError` are those of `readProject`. */
export function parseProjectState(bytes: Uint8Array): Result<ProjectState, DataError> {
  return readEntry('state', 'project-state', ProjectStateV1, STATE_MAX_BYTES, bytes);
}
