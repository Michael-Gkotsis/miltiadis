/**
 * The channels of the projects (`docs/plans/map-projects.md`; ADR-0075).
 *
 * @remarks
 * Owns: the `projects:*` channels and the shape in which a project crosses them: its head, and its entries
 * as bytes.
 * Does not own: what the entries hold (`@miltiadis/domain`), the store and the project files
 * (`../main/projects/`) or the codes of a refusal (`errors.ts`).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 *
 * SECURITY: the window names a project by its uid, which main checks before it becomes a path. Main shows
 * its own dialogs for files, no request has a path, and an answer has the name of a file without its folder.
 */
import { ProjectManifestV1, PROJECT_ENTRY_MAX_BYTES } from '@miltiadis/domain';
import * as z from 'zod/mini';
import { defineChannel } from './define-channel.ts';
import type { IpcError } from './errors.ts';
import { CHANNEL_NAMES } from './names.ts';

/** Why a project was not opened or not saved. */
export type ProjectErrorCode = Extract<IpcError['code'], `project.${string}`>;

const Manifest = ProjectManifestV1.shape;
const Facts = Manifest.entries.def.element;
const Uid = Manifest.uid;
const Count = z.number().check(z.int(), z.gte(0));
const VersionNumber = z.number().check(z.int(), z.positive());
const Name = Manifest.name;

const Head = z.strictObject({ name: Name, marking: Manifest.marking, pack: Manifest.pack });

const Entry = z.strictObject({
  path: Facts.shape.path,
  class: Facts.shape.class,
  items: Facts.shape.items,
  data: z
    .instanceof(Uint8Array)
    .check(z.refine((data) => data.byteLength <= PROJECT_ENTRY_MAX_BYTES)),
});
const Entries = z.array(Entry).check(z.maxLength(256));

/** How many things each entry lists, for the lists of projects and of versions. */
const Items = z.array(z.strictObject({ path: Facts.shape.path, items: Facts.shape.items }));

const FileFacts = z.nullable(
  z.strictObject({
    /** Without the folder. */
    name: z.string(),
    /** Whether it holds the present state of the project. */
    isCurrent: z.boolean(),
    /** Whether it is gone, or was changed elsewhere since it was read or written here. */
    isForeign: z.boolean(),
  }),
);
/** The file that a project was saved to; null when there is none. */
export type ProjectFileFacts = z.infer<typeof FileFacts>;

const Opened = z.strictObject({
  uid: Uid,
  head: Head,
  entries: Entries,
  savedAtMs: Count,
  /** Whether the last state was damaged and this is one from before it. */
  isOlder: z.boolean(),
  /** Whether the application had another state of it, which it kept as a version. */
  hasReplaced: z.boolean(),
  file: FileFacts,
});
/** A project that was opened. */
export type OpenedProject = z.infer<typeof Opened>;

const Row = z.strictObject({
  uid: Uid,
  savedAtMs: Count,
  /** How many versions are kept. */
  versions: Count,
  /** Null for a project whose present state cannot be read as it is. */
  about: z.nullable(z.strictObject({ name: Name, pack: Manifest.pack, items: Items })),
});
/** A project in the list. */
export type ProjectRow = z.infer<typeof Row>;

const Version = z.strictObject({
  n: VersionNumber,
  savedAtMs: Count,
  /** Null for one that the application made by itself. */
  name: z.nullable(Name),
  /** Null when it cannot be read. */
  items: z.nullable(Items),
});
/** A version in the list of the open project. */
export type ProjectVersionRow = z.infer<typeof Version>;

const Change = z.strictObject({
  /** The project that the window has open; one that main has not open is not written. */
  uid: Uid,
  head: Head,
  /** The entries that changed, whole. */
  entries: Entries,
  /** Paths of the entries that are gone. */
  removed: z.array(Facts.shape.path).check(z.maxLength(256)),
  /** False when only the view of the map moved. */
  isWork: z.boolean(),
});
/** A change that is saved. */
export type ProjectChange = z.infer<typeof Change>;

const Nothing = z.strictObject({});

/** `projects:list`: every project in the application's folder, the last saved first. */
export const projectsList = defineChannel({
  name: CHANNEL_NAMES.projectsList,
  request: Nothing,
  response: z.strictObject({ rows: z.array(Row) }),
});

/** `projects:create`: makes a project and opens it. */
export const projectsCreate = defineChannel({
  name: CHANNEL_NAMES.projectsCreate,
  request: z.strictObject({ head: Head, entries: Entries }),
  response: z.strictObject({ uid: Uid }),
});

/** `projects:open`: leaves the open project and opens another one. */
export const projectsOpen = defineChannel({
  name: CHANNEL_NAMES.projectsOpen,
  request: z.strictObject({ uid: Uid }),
  response: Opened,
});

/** `projects:openFile`: main asks for a project file and opens it; `user.cancelled` without one. */
export const projectsOpenFile = defineChannel({
  name: CHANNEL_NAMES.projectsOpenFile,
  request: Nothing,
  response: Opened,
});

/** `projects:autosave`: answers when the change of the open project is on the disk. */
export const projectsAutosave = defineChannel({
  name: CHANNEL_NAMES.projectsAutosave,
  request: Change,
  response: z.strictObject({ savedAtMs: Count }),
});

/** `projects:saveFile`: writes the open project to its file; main asks for a place when it has none. */
export const projectsSaveFile = defineChannel({
  name: CHANNEL_NAMES.projectsSaveFile,
  request: z.strictObject({
    /** Whether main asks for a place although the project has a file. */
    isElsewhere: z.boolean(),
    /** Whether a file that was changed elsewhere may be replaced. */
    mayReplace: z.boolean(),
  }),
  response: z.strictObject({
    outcome: z.enum(['saved', 'cancelled', 'foreign']),
    file: FileFacts,
  }),
});

/** `projects:remove`: moves a project to the recycle bin, as a project file. */
export const projectsRemove = defineChannel({
  name: CHANNEL_NAMES.projectsRemove,
  request: z.strictObject({ uid: Uid }),
  response: Nothing,
});

/** `projects:versions`: the versions of the open project, the latest first. */
export const projectsVersions = defineChannel({
  name: CHANNEL_NAMES.projectsVersions,
  request: Nothing,
  response: z.strictObject({ rows: z.array(Version) }),
});

/** `projects:keepVersion`: keeps the present state; without a name it counts as an automatic one. */
export const projectsKeepVersion = defineChannel({
  name: CHANNEL_NAMES.projectsKeepVersion,
  request: z.strictObject({ name: z.nullable(Name) }),
  response: Nothing,
});

/** `projects:changeVersion`: gives a version a name, or removes it. */
export const projectsChangeVersion = defineChannel({
  name: CHANNEL_NAMES.projectsChangeVersion,
  request: z.strictObject({
    n: VersionNumber,
    change: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('name'), name: z.nullable(Name) }),
      z.strictObject({ kind: z.literal('remove') }),
    ]),
  }),
  response: Nothing,
});

/** `projects:goBack`: makes a version the present state and keeps what was present as a version. */
export const projectsGoBack = defineChannel({
  name: CHANNEL_NAMES.projectsGoBack,
  request: z.strictObject({ n: VersionNumber }),
  response: z.strictObject({ head: Head, entries: Entries }),
});

/** `projects:openVersion`: makes a project of its own from a version, and opens it. */
export const projectsOpenVersion = defineChannel({
  name: CHANNEL_NAMES.projectsOpenVersion,
  request: z.strictObject({ n: VersionNumber, name: Name }),
  response: Opened,
});
