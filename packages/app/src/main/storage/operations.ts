/**
 * The named operations of the catalogue's library and packs, which main asks of the database thread
 * (M1 plan 7.4; DB-16).
 *
 * @remarks
 * Owns: `CatalogueOps`, the arguments and result of each operation, and `createCatalogueOperations`,
 * which answers them over one database.
 * Does not own: the messages between the threads (`client.ts`, `worker.ts`), the scan
 * (`indexers/`) or the statements.
 * Runs in: the database thread; main imports the types only.
 *
 * SECURITY: operations are named; no SQL text crosses the thread. Paths cross between main and this
 * thread only, never to the renderer.
 */
import { basename, dirname, resolve } from 'node:path';
import type { ItemId, PackCursor, PackDetail, PackSort, PackSummary } from '@miltiadis/domain';
import type { OpenFile } from '../packs/pack-file.ts';
import type { SqlDriver } from './driver.ts';
import {
  createLibraryScanner,
  type LibraryReport,
  type ScanSummary,
} from './indexers/library-scan.ts';
import { bindQuery } from './queries/define-query.ts';
import { deleteProblem } from './queries/library.ts';
import { deleteItem, selectItemAt } from './queries/packs.ts';
import { createLibraryRepo, type ProblemCursor, type RootRow } from './repos/library-repo.ts';
import { AT_ROOT, createSqlPackCatalogue } from './repos/pack-repo.ts';

/** A library folder as the window sees it. */
export interface CatalogueRoot {
  readonly id: number;
  readonly kind: RootRow['kind'];
  readonly label: string;
  readonly status: RootRow['status'];
}

/** Each operation: what it takes and what it answers. */
export interface CatalogueOps {
  'library.roots': { args: object; result: { roots: CatalogueRoot[] } };
  /** The path of a library folder, for main alone; `null` when there is none. */
  'library.path': { args: { rootId: number }; result: string | null };
  /** Adds the folder, if it is new, and scans in the background. */
  'library.add': { args: { path: string; nowMs: number }; result: CatalogueRoot };
  /** Puts the pack folder at `path`, which has just been opened, into the library. */
  'library.addPack': { args: { path: string; nowMs: number }; result: { item: ItemId } };
  'library.remove': { args: { rootId: number }; result: null };
  'library.scan': { args: { force: boolean; nowMs: number }; result: ScanSummary };
  'library.problems': {
    args: { after?: ProblemCursor | undefined; limit: number };
    result: ReturnType<ReturnType<typeof createLibraryRepo>['problems']>;
  };
  'packs.list': {
    args: { sort: PackSort; after?: PackCursor | undefined; limit: number };
    result: { rows: PackSummary[]; next: PackCursor | null };
  };
  'packs.get': { args: { item: ItemId }; result: PackDetail | null };
  'packs.recent': { args: { limit: number }; result: { rows: PackSummary[] } };
  /** SECURITY: the answer holds a path, for main alone. */
  'packs.place': { args: { item: ItemId }; result: { folder: string; damaged: boolean } | null };
  /** Takes the pack out of the library. Its folder is not touched. */
  'packs.forget': { args: { item: ItemId }; result: null };
  'recent.touch': { args: { item: ItemId; nowMs: number }; result: null };
}

/** The name of an operation. */
export type CatalogueOp = keyof CatalogueOps;

/** Asks for one operation. It rejects when the database is not there or refuses. */
export type CatalogueCall = <K extends CatalogueOp>(
  op: K,
  args: CatalogueOps[K]['args'],
) => Promise<CatalogueOps[K]['result']>;

/** What the operations need besides the database. */
export interface OperationDeps {
  readonly validateRows: boolean;
  readonly open?: OpenFile | undefined;
  readonly report: (entry: LibraryReport) => void;
  /** Rows that the window may show have changed. */
  readonly changed: () => void;
  /** A row that exists only in the database has changed: the folders, or what was opened. */
  readonly localChanged: () => void;
}

/** How many recently opened files are looked through for the ones still in the library. */
const RECENT_SEARCHED = 100;

const toRoot = ({ root_id, kind, label, status }: RootRow): CatalogueRoot => ({
  id: root_id,
  kind,
  label,
  status,
});

/** Makes the operations over `driver`. */
export function createCatalogueOperations(driver: SqlDriver, deps: OperationDeps) {
  const { validateRows } = deps;
  const packs = createSqlPackCatalogue(driver, { validateRows });
  const library = createLibraryRepo(driver, { validateRows });
  const scanner = createLibraryScanner(driver, deps);
  const items = bindQuery(selectItemAt, driver.prepare(selectItemAt.sql), validateRows);

  const dropItem = bindQuery(deleteItem, driver.prepare(deleteItem.sql), validateRows);
  const dropProblem = bindQuery(deleteProblem, driver.prepare(deleteProblem.sql), validateRows);

  /** The library folder that holds, or is made to hold, the pack folder `folder`. */
  const rootFor = (folder: string, nowMs: number): { root: RootRow; relPath: string } => {
    const parent = library.rootAt(dirname(folder));
    if (parent?.kind === 'library' && /\.tpack$/i.test(folder)) {
      return { root: parent, relPath: basename(folder) };
    }
    return { root: library.addRoot('external', folder, nowMs), relPath: AT_ROOT };
  };

  /** The items that the recently opened files are now, the latest first, each once. */
  const recent = (limit: number): PackSummary[] => {
    const rows: PackSummary[] = [];
    for (const { locator, uid } of library.recentPacks(RECENT_SEARCHED)) {
      if (rows.length === limit) break;
      if (uid === null) continue;
      // The pack at the same place; a moved or rebuilt catalogue still knows it by its uid.
      const copies = packs.copiesOf(uid);
      const found = copies.find((copy) => packs.place(copy.item)?.folder === locator) ?? copies[0];
      if (found !== undefined && !rows.some((row) => row.item === found.item)) rows.push(found);
    }
    return rows;
  };

  const operations: {
    [K in CatalogueOp]: (
      args: CatalogueOps[K]['args'],
    ) => CatalogueOps[K]['result'] | Promise<CatalogueOps[K]['result']>;
  } = {
    'library.roots': () => ({ roots: library.roots().map(toRoot) }),
    'library.path': ({ rootId }) =>
      library.roots().find((root) => root.root_id === rootId && root.kind === 'library')
        ?.abs_path ?? null,
    'library.add': ({ path, nowMs }) => {
      const root = library.addRoot('library', resolve(path), nowMs);
      deps.localChanged();
      deps.changed();
      // The answer does not wait for the folder to be read; its rows are announced.
      void scanner.scan({ force: false, nowMs }).catch(() => undefined);
      return toRoot(root);
    },
    'library.addPack': async ({ path, nowMs }) => {
      const folder = resolve(path);
      const { root, relPath } = rootFor(folder, nowMs);
      await scanner.look({ rootId: root.root_id, relPath, folder }, { force: false, nowMs });
      const item = items.get(root.root_id, relPath)?.item_pk;
      if (item === undefined) throw new Error('storage.pack');
      deps.localChanged();
      deps.changed();
      return { item };
    },
    'library.remove': ({ rootId }) => {
      library.removeRoot(rootId);
      deps.localChanged();
      deps.changed();
      return null;
    },
    'library.scan': (request) => scanner.scan(request),
    'library.problems': ({ after, limit }) => library.problems(after ?? null, limit),
    'packs.list': async (query) => {
      const listed = await packs.list(query);
      if (!listed.ok) throw listed.error;
      return { rows: [...listed.value.rows], next: listed.value.next };
    },
    'packs.get': async ({ item }) => {
      const found = await packs.get(item);
      if (found.ok) return found.value;
      if (found.error.code === 'pack.missing') return null;
      throw found.error;
    },
    'packs.recent': ({ limit }) => ({ rows: recent(limit) }),
    'packs.place': ({ item }) => {
      const place = packs.place(item);
      return place === null ? null : { folder: place.folder, damaged: place.damaged };
    },
    'packs.forget': ({ item }) => {
      const place = packs.place(item);
      if (place === null) return null;
      const { rootId, relPath } = place;
      // A library folder that was the pack itself has nothing left to look for.
      if (relPath === AT_ROOT) {
        library.removeRoot(rootId);
        deps.localChanged();
      } else {
        dropItem.run(item);
        dropProblem.run(rootId, relPath);
      }
      deps.changed();
      return null;
    },
    'recent.touch': ({ item, nowMs }) => {
      const place = packs.place(item);
      if (place !== null) {
        library.touchPack(place.folder, place.uid, place.name, nowMs);
        deps.localChanged();
      }
      return null;
    },
  };

  const call: CatalogueCall = async (op, args) => operations[op](args);

  return {
    call,
    idle: () => scanner.idle(),
    stop: () => {
      scanner.stop();
    },
  };
}
