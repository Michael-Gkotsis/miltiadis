/**
 * The library channels: the folders that are searched for terrain packs, and what could not be read
 * there (M1 plan 7.4).
 *
 * @remarks
 * Owns: the `library:*` channels and the shape of a library folder and of a problem.
 * Does not own: the scan or the catalogue (`../main/storage/`), or the packs it lists (`packs.ts`).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 *
 * SECURITY: no channel takes a path and no response can hold an absolute one. Main shows the folder
 * dialog itself; a folder is named by its id and a label, its own name and its parent's; a problem
 * names a pack folder relative to its library folder.
 */
import * as z from 'zod/mini';
import { defineChannel } from './define-channel.ts';
import { CHANNEL_NAMES } from './names.ts';

const Count = z.number().check(z.int(), z.gte(0));
const RootId = z.number().check(z.int(), z.positive());

/** A folder of the library. `external` holds the one pack that `packs:openFolder` chose. */
const LibraryRoot = z.strictObject({
  id: RootId,
  kind: z.enum(['builtin', 'library', 'external']),
  label: z.string().check(z.maxLength(600)),
  status: z.enum(['ok', 'missing', 'read_only']),
});

/** A library folder as the window sees it. */
export type LibraryRoot = z.infer<typeof LibraryRoot>;

/** Where a page of problems ended. */
const ProblemCursor = z.strictObject({ rootId: RootId, relPath: z.string() });

/** `library:listRoots`: every library folder, in the order they were added. */
export const libraryListRoots = defineChannel({
  name: CHANNEL_NAMES.libraryListRoots,
  request: z.strictObject({}),
  response: z.strictObject({ roots: z.array(LibraryRoot) }),
});

/** `library:addRoot`: main asks for the folder. `user.cancelled` when the dialog is closed. */
export const libraryAddRoot = defineChannel({
  name: CHANNEL_NAMES.libraryAddRoot,
  request: z.strictObject({}),
  response: z.strictObject({ root: LibraryRoot }),
});

/** `library:removeRoot`: forgets a folder and its packs; no file is touched. */
export const libraryRemoveRoot = defineChannel({
  name: CHANNEL_NAMES.libraryRemoveRoot,
  request: z.strictObject({ rootId: RootId }),
  response: z.strictObject({}),
});

/**
 * `library:rescan`: looks at every folder again, packs found damaged included. It answers when the
 * rows are written; the digests of the archives are checked afterwards.
 */
export const libraryRescan = defineChannel({
  name: CHANNEL_NAMES.libraryRescan,
  request: z.strictObject({}),
  response: z.strictObject({ scanned: Count, indexed: Count, problems: Count }),
});

/** `library:listProblems`: what could not be read, by folder and name. */
export const libraryListProblems = defineChannel({
  name: CHANNEL_NAMES.libraryListProblems,
  request: z.strictObject({
    after: z.optional(ProblemCursor),
    limit: z.number().check(z.int(), z.gte(1), z.lte(200)),
  }),
  response: z.strictObject({
    rows: z
      .array(
        z.strictObject({
          rootId: RootId,
          relPath: z.string(),
          code: z.enum(['parse', 'schema', 'newer_schema', 'hash_mismatch', 'io']),
        }),
      )
      .check(z.maxLength(200)),
    next: z.nullable(ProblemCursor),
  }),
});
