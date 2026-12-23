/**
 * The library folders, the problems of their scan and the recently opened packs (M1 plan 7.4;
 * DB-19, DB-46).
 *
 * @remarks
 * Owns: `createLibraryRepo` and the label by which a folder is shown.
 * Does not own: looking at the folders (`../indexers/library-scan.ts`) or the statements
 * (`../queries/library.ts`).
 * Runs in: the database thread. It reads no clock: the times come with each call.
 *
 * SECURITY: `abs_path` stays in the database thread and main. The window sees the label: the folder's
 * name and its parent's.
 */
import { basename, dirname, parse } from 'node:path';
import type { SqlDriver } from '../driver.ts';
import { bindQuery } from '../queries/define-query.ts';
import {
  countProblems,
  deleteRoot,
  insertRoot,
  selectProblems,
  selectRecentPacks,
  selectRootByPath,
  selectRoots,
  touchRecent,
} from '../queries/library.ts';

/** A folder of the library as the database holds it. */
export interface RootRow {
  readonly root_id: number;
  readonly kind: 'builtin' | 'library' | 'external';
  readonly abs_path: string;
  readonly label: string;
  readonly status: 'ok' | 'missing' | 'read_only';
}

/** Where a page of problems ended. */
export interface ProblemCursor {
  readonly rootId: number;
  readonly relPath: string;
}

/** The folder's name and its parent's, `maps/packs`; a drive's root is the drive. */
export function labelOf(folder: string): string {
  const names = [basename(dirname(folder)), basename(folder)].filter((name) => name !== '');
  return names.length > 0 ? names.join('/') : parse(folder).root.replace(/[\\/]+$/, '') || '/';
}

/** The library's tables over `driver`. */
export function createLibraryRepo(driver: SqlDriver, options: { readonly validateRows: boolean }) {
  const { validateRows } = options;
  const roots = bindQuery(selectRoots, driver.prepare(selectRoots.sql), validateRows);
  const byPath = bindQuery(selectRootByPath, driver.prepare(selectRootByPath.sql), validateRows);
  const insert = bindQuery(insertRoot, driver.prepare(insertRoot.sql), validateRows);
  const remove = bindQuery(deleteRoot, driver.prepare(deleteRoot.sql), validateRows);
  const page = bindQuery(selectProblems, driver.prepare(selectProblems.sql), validateRows);
  const count = bindQuery(countProblems, driver.prepare(countProblems.sql), validateRows);
  const touch = bindQuery(touchRecent, driver.prepare(touchRecent.sql), validateRows);
  const recent = bindQuery(selectRecentPacks, driver.prepare(selectRecentPacks.sql), validateRows);

  return {
    roots: (): RootRow[] => roots.all(),
    rootAt: (folder: string): RootRow | undefined => byPath.get(folder),
    /** The folder's root: the one already there, or a new one. */
    addRoot(kind: RootRow['kind'], folder: string, nowMs: number): RootRow {
      const held = byPath.get(folder);
      if (held !== undefined) return held;
      insert.get(kind, folder, labelOf(folder), nowMs);
      const made = byPath.get(folder);
      if (made === undefined) throw new Error('storage.root');
      return made;
    },
    removeRoot: (rootId: number): void => {
      remove.run(rootId);
    },
    problems(after: ProblemCursor | null, limit: number) {
      const rows = page
        .all(after?.rootId ?? 0, after?.relPath ?? '', limit + 1)
        .map((row) => ({ rootId: row.root_id, relPath: row.rel_path, code: row.code }));
      const shown = rows.slice(0, limit);
      const last = shown.at(-1);
      return {
        rows: shown,
        next:
          rows.length > limit && last !== undefined
            ? { rootId: last.rootId, relPath: last.relPath }
            : null,
      };
    },
    problemCount: (): number => count.get()?.n ?? 0,
    touchPack(folder: string, uid: string | null, title: string, nowMs: number): void {
      touch.run('terrain_pack', folder, uid, title, nowMs);
    },
    recentPacks: (limit: number) => recent.all(limit),
  };
}
