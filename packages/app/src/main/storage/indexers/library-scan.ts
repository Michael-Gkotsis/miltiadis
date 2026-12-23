/**
 * The reconcile pass over the library folders (M1 plan 2.5 "Indexing", 3.7; DB-19).
 *
 * @remarks
 * Owns: which folders of a library folder are packs, the order of looking at them, marking what
 * vanished, one scan at a time and the queue of digest checks.
 * Does not own: what a look at one pack writes (`terrain-pack.ts`) or when a scan is asked for
 * (main: at start, when the window regains focus, and `library:rescan`).
 * Runs in: the database thread. It reads no clock: the time of the rows comes with the scan.
 *
 * A library folder comes from the person and may be anything: a home folder, a removable drive, a
 * folder of another system. Only its own entries named `*.tpack`, and itself when it holds a
 * manifest, are looked at, never a tree; a symbolic link to a folder is followed. A folder that
 * cannot be listed is `missing`, and so are its packs, until it is back: nothing is deleted.
 *
 * INVARIANT: at most one scan and one digest check run at a time. A scan asked for while one is
 * waiting joins it.
 */
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { DiagnosticData } from '@miltiadis/domain';
import type { OpenFile } from '../../packs/pack-file.ts';
import type { SqlDriver } from '../driver.ts';
import { bindQuery } from '../queries/define-query.ts';
import { deleteProblem, selectProblemPlaces, updateRootScan } from '../queries/library.ts';
import { selectItemsOfRoot, updateItemStatus } from '../queries/packs.ts';
import { AT_ROOT } from '../repos/pack-repo.ts';
import { createLibraryRepo, type RootRow } from '../repos/library-repo.ts';
import {
  createPackIndexer,
  INDEXER_VERSION,
  realFolder,
  type IndexOutcome,
  type PackSpot,
  type VerifyJob,
} from './terrain-pack.ts';

/** What the scan tells the diagnostics log: counts and codes, never a path or a name (STD-LOG-02). */
export type LibraryReport =
  | ({ readonly event: 'library.scanned' } & DiagnosticData<'library.scanned'>)
  | ({ readonly event: 'pack.indexed' } & DiagnosticData<'pack.indexed'>)
  | ({ readonly event: 'pack.hash-mismatch' } & DiagnosticData<'pack.hash-mismatch'>);

/** The answer of a scan. */
export interface ScanSummary {
  /** Pack folders looked at. */
  readonly scanned: number;
  /** Packs whose rows were written. */
  readonly indexed: number;
  /** Places with a problem after the scan. */
  readonly problems: number;
}

/** What a scan is asked with. */
export interface ScanRequest {
  /** Check again what was found damaged, at the cost of reading every byte of it. */
  readonly force: boolean;
  /** Wall clock, Unix epoch milliseconds. */
  readonly nowMs: number;
}

/** What the scanner needs besides the database. */
export interface ScannerDeps {
  readonly validateRows: boolean;
  readonly open?: OpenFile | undefined;
  readonly report: (entry: LibraryReport) => void;
  /** Called when rows that the window may show have changed. */
  readonly changed: () => void;
}

/** The pack folders of a library folder, by name; `null` when it cannot be listed. */
async function packNames(root: RootRow): Promise<string[] | null> {
  if (root.kind === 'external') {
    return (await realFolder(root.abs_path)) === null ? null : [AT_ROOT];
  }
  try {
    const entries = await readdir(root.abs_path, { withFileTypes: true });
    const names = entries
      .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
      .map((entry) => entry.name)
      .filter((name) => /\.tpack$/i.test(name))
      .sort((a, b) => (a < b ? -1 : 1));
    // A pack folder that was chosen as a library folder.
    const isPack = await stat(join(root.abs_path, 'manifest.json')).then(
      () => true,
      () => false,
    );
    return isPack ? [AT_ROOT, ...names] : names;
  } catch {
    return null;
  }
}

const spotOf = (root: RootRow, relPath: string): PackSpot => ({
  rootId: root.root_id,
  relPath,
  folder: relPath === AT_ROOT ? root.abs_path : join(root.abs_path, relPath),
});

/** Makes the scanner of the library folders of `driver`. */
export function createLibraryScanner(driver: SqlDriver, deps: ScannerDeps) {
  const { validateRows } = deps;
  const library = createLibraryRepo(driver, { validateRows });
  const items = bindQuery(selectItemsOfRoot, driver.prepare(selectItemsOfRoot.sql), validateRows);
  const setStatus = bindQuery(updateItemStatus, driver.prepare(updateItemStatus.sql), validateRows);
  const places = bindQuery(
    selectProblemPlaces,
    driver.prepare(selectProblemPlaces.sql),
    validateRows,
  );
  const dropProblem = bindQuery(deleteProblem, driver.prepare(deleteProblem.sql), validateRows);
  const setRoot = bindQuery(updateRootScan, driver.prepare(updateRootScan.sql), validateRows);

  let stopped = false;
  // Read through a call: it changes while this function's promises wait.
  const isStopped = (): boolean => stopped;
  const pending = new Set<number>();
  const indexer = createPackIndexer(driver, {
    validateRows,
    open: deps.open,
    stopped: () => stopped,
    pending: (item) => pending.has(item),
  });
  /** The digest checks, one after another. */
  let verifying: Promise<void> = Promise.resolve();

  const enqueue = (job: VerifyJob, nowMs: number): void => {
    pending.add(job.item);
    verifying = verifying.then(async () => {
      try {
        const { fault, changed } = await indexer.verify(job, nowMs);
        if (fault !== null) deps.report({ event: 'pack.hash-mismatch', code: fault });
        if (changed) deps.changed();
      } catch {
        // A drive that went away: the pack keeps version 0 and is read again by the next scan.
      } finally {
        pending.delete(job.item);
      }
    });
  };

  /** Looks at one pack folder, reports it and queues its digest check. */
  const look = async (spot: PackSpot, request: ScanRequest): Promise<IndexOutcome> => {
    const outcome = await indexer.index(spot, request);
    if (outcome.kind === 'written') {
      const { status, layers, bytes } = outcome;
      deps.report({ event: 'pack.indexed', status, layers, bytes });
      if (outcome.fault === 'size') deps.report({ event: 'pack.hash-mismatch', code: 'size' });
      if (outcome.verify !== null) enqueue(outcome.verify, request.nowMs);
    }
    return outcome;
  };

  /** Marks the items of `root` that are not in `present` as missing; true when one was. */
  const markMissing = (root: RootRow, present: ReadonlySet<string>): boolean => {
    let marked = false;
    for (const item of items.all(root.root_id)) {
      if (present.has(item.rel_path) || item.status === 'missing') continue;
      setStatus.run('missing', INDEXER_VERSION, item.item_pk);
      marked = true;
    }
    return marked;
  };

  const scanRoot = async (root: RootRow, request: ScanRequest) => {
    const counts = { scanned: 0, indexed: 0, changed: false };
    const names = await packNames(root);
    const present = new Set<string>();
    for (const name of names ?? []) {
      if (isStopped()) return counts;
      const spot = spotOf(root, name);
      try {
        const outcome = await look(spot, request);
        if (outcome.kind === 'absent') continue;
        present.add(name);
        counts.scanned += 1;
        if (outcome.kind === 'written') counts.indexed += 1;
        counts.changed ||=
          outcome.kind === 'written' || (outcome.kind === 'problem' && outcome.changed);
      } catch {
        // A pack that fails to be read must not end the scan of the others.
        present.add(name);
        counts.scanned += 1;
        if (!isStopped()) {
          try {
            indexer.noteProblem(spot, { code: 'io', message: 'file' }, request.nowMs);
          } catch {
            // the folder was removed from the library meanwhile
          }
        }
      }
    }
    if (isStopped()) return counts;
    const status = names === null ? 'missing' : 'ok';
    driver.transaction(() => {
      if (markMissing(root, present)) counts.changed = true;
      // The problem of a place that is gone says nothing any more.
      if (names !== null) {
        for (const { rel_path } of places.all(root.root_id)) {
          if (!present.has(rel_path)) dropProblem.run(root.root_id, rel_path);
        }
      }
      setRoot.run(status, request.nowMs, root.root_id);
    });
    counts.changed ||= status !== root.status;
    return counts;
  };

  const run = async (request: ScanRequest): Promise<ScanSummary> => {
    const started = performance.now();
    let scanned = 0;
    let indexed = 0;
    let changed = false;
    if (isStopped()) return { scanned, indexed, problems: 0 };
    const roots = library.roots();
    for (const root of roots) {
      const counts = await scanRoot(root, request);
      scanned += counts.scanned;
      indexed += counts.indexed;
      changed ||= counts.changed;
      if (isStopped()) return { scanned, indexed, problems: 0 };
    }
    const problems = library.problemCount();
    if (roots.length > 0) {
      deps.report({
        event: 'library.scanned',
        roots: roots.length,
        scanned,
        indexed,
        problems,
        ms: Math.round(performance.now() - started),
      });
    }
    if (changed) deps.changed();
    return { scanned, indexed, problems };
  };

  /** The scans, one after another, and the one that has not started yet. */
  let scans: Promise<unknown> = Promise.resolve();
  let waiting: Promise<ScanSummary> | null = null;
  let forced = false;

  const scan = (request: ScanRequest): Promise<ScanSummary> => {
    forced ||= request.force;
    if (waiting !== null) return waiting;
    const next = scans.then(() => {
      const force = forced;
      forced = false;
      waiting = null;
      return run({ force, nowMs: request.nowMs });
    });
    waiting = next;
    scans = next.catch(() => undefined);
    return next;
  };

  return {
    scan,
    /** One pack folder outside a scan, as `packs:openFolder` adds it. */
    look,
    /** Resolves when the scans and digest checks asked for so far are done. */
    async idle(): Promise<void> {
      await scans;
      await verifying;
    },
    /** Nothing is written after this; what is under way ends at its next piece. */
    stop(): void {
      stopped = true;
    },
  };
}
