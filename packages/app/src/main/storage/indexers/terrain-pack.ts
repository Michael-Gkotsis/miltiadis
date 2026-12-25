/**
 * The indexer of one terrain pack folder, version 2 (M1 plan 3.7, M2 plan 3.10; DB-18, DB-19).
 *
 * @remarks
 * Owns: what a look at one `.tpack` folder writes: its `item`, `terrain_pack`, `terrain_layer` and
 * search rows, or its `index_problem`; and the check of the files' digests afterwards.
 * Does not own: which folders are looked at, or when (`library-scan.ts`), reading and checking the
 * manifest (`../../packs/`) or the statements (`../queries/`).
 * Runs in: the database thread.
 *
 * One transaction per pack: the pack's rows are removed and written again (DB-18). A pack whose rows
 * are written but whose digests are not yet checked has `indexer_version` 0, so a session that ended
 * in between checks it at the next start. A pack whose digest was found wrong stays `invalid` while a
 * forced scan reads it again; only a digest that matches makes it `ok`.
 *
 * THREAD: a digest of gigabytes must not hold up a query. A file is read in pieces of `HASH_PIECE`
 * bytes, each with its own positional read, so the thread answers main between two pieces; a piece
 * costs a few milliseconds.
 *
 * SECURITY: a pack comes from another person's machine. Its files are opened only inside the pack
 * folder by real path (`openPackFile`), the manifest is size-limited and strictly parsed, and no
 * problem holds a path or a text of the file.
 */
import { createHash } from 'node:crypto';
import { readdir, realpath, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { catalogueSources, type PackStatus } from '@miltiadis/domain';
import { foldText } from '../../../common/text-fold.ts';
import { isAsListed, listedFiles, type ListedFile } from '../../packs/listed-files.ts';
import { openFile, openPackFile, type OpenFile } from '../../packs/pack-file.ts';
import { openPatches, patchFile, PATCHES } from '../../packs/patches.ts';
import { readAnyManifest } from '../../packs/read-manifest.ts';
import { isOverview, type AnyManifest } from '../../packs/shown-manifest.ts';
import type { SqlDriver } from '../driver.ts';
import { bindQuery } from '../queries/define-query.ts';
import { deleteProblem, selectProblem, selectRoots, upsertProblem } from '../queries/library.ts';
import {
  deletePackRows,
  deleteSearch,
  insertLayerRow,
  insertPackRow,
  insertSearch,
  selectItemAt,
  updateItemStatus,
  upsertItem,
} from '../queries/packs.ts';

/** What this indexer writes into `item.indexer_version`; a higher one re-reads the packs (DB-41). */
export const INDEXER_VERSION = 2;

/** The size of one read of a digest. */
const HASH_PIECE = 1024 * 1024;

/** A pack folder in a library folder. */
export interface PackSpot {
  readonly rootId: number;
  /** The folder's name in the library folder, or `.` for the library folder itself. */
  readonly relPath: string;
  /** SECURITY: the absolute path; never stored in a problem, sent or logged. */
  readonly folder: string;
}

/** What is wrong with a pack: the code of `index_problem` and a fixed word for its message. */
interface Fault {
  readonly code: 'parse' | 'schema' | 'newer_schema' | 'hash_mismatch' | 'io';
  /** `size`, `hash`, `grid`, `file`, or why the manifest was refused. */
  readonly message: string;
}

/** The archives of a written pack whose digests are still to be checked. */
export interface VerifyJob {
  readonly item: number;
  readonly spot: PackSpot;
  readonly realDir: string;
  readonly fingerprint: Fingerprint;
  readonly layers: readonly ListedFile[];
}

/** What a digest check found and whether the rows the window shows changed. */
export interface Verdict {
  /** `size`, `hash` or `file` when an archive is not as the manifest says. */
  readonly fault: string | null;
  readonly changed: boolean;
}

/**
 * The time of the manifest, and its size together with those of the added heights: a change of either means
 * the pack is read again.
 */
interface Fingerprint {
  readonly size: number;
  readonly mtimeMs: number;
}

/** What one look at a folder came to. */
export type IndexOutcome =
  /** There is no pack: no folder, or no manifest in it. */
  | { readonly kind: 'absent' }
  /** Nothing to write. */
  | { readonly kind: 'unchanged' }
  /** The pack's rows were written. */
  | {
      readonly kind: 'written';
      readonly status: PackStatus;
      readonly layers: number;
      readonly bytes: number;
      readonly fault: string | null;
      readonly verify: VerifyJob | null;
    }
  /** The manifest could not be read; only the problem was recorded. */
  | { readonly kind: 'problem'; readonly changed: boolean };

/** What the indexer needs besides the database. */
export interface IndexerDeps {
  readonly validateRows: boolean;
  /** A test passes its own to watch the handles. */
  readonly open?: OpenFile | undefined;
  /** True while nothing may be written any more. */
  readonly stopped: () => boolean;
  /** True while the digests of `item` are being checked or are waiting to be. */
  readonly pending: (item: number) => boolean;
}

/** The folder with its links resolved, or `null` when there is no folder. */
export async function realFolder(folder: string): Promise<string | null> {
  try {
    const real = await realpath(folder);
    return (await stat(real)).isDirectory() ? real : null;
  } catch {
    return null;
  }
}

/** The fingerprint of the manifest of `folder`, or `null` when there is none. */
async function fingerprintOf(folder: string): Promise<Fingerprint | null> {
  try {
    const info = await stat(join(folder, 'manifest.json'));
    const patches = join(folder, PATCHES);
    let { size } = info;
    for (const id of await readdir(patches).catch(() => [])) {
      size += (await stat(join(patches, id, 'patch.json')).catch(() => ({ size: 0 }))).size;
    }
    return { size, mtimeMs: Math.floor(info.mtimeMs) };
  } catch {
    return null;
  }
}

const bytesOf = (files: readonly ListedFile[]): number =>
  files.reduce((sum, { bytes }) => sum + bytes, 0);

/** The earliest of the dates that are known; ISO dates sort as text. */
const oldestOf = (dates: readonly (string | null)[]): string | null =>
  dates.filter((date) => date !== null).sort()[0] ?? null;

/** The indexer over `driver`. */
export function createPackIndexer(driver: SqlDriver, deps: IndexerDeps) {
  const { validateRows, stopped, pending } = deps;
  const openPath = deps.open ?? openFile;
  const itemAt = bindQuery(selectItemAt, driver.prepare(selectItemAt.sql), validateRows);
  const upsert = bindQuery(upsertItem, driver.prepare(upsertItem.sql), validateRows);
  const setStatus = bindQuery(updateItemStatus, driver.prepare(updateItemStatus.sql), validateRows);
  const dropPack = bindQuery(deletePackRows, driver.prepare(deletePackRows.sql), validateRows);
  const addPack = bindQuery(insertPackRow, driver.prepare(insertPackRow.sql), validateRows);
  const addLayer = bindQuery(insertLayerRow, driver.prepare(insertLayerRow.sql), validateRows);
  const dropSearch = bindQuery(deleteSearch, driver.prepare(deleteSearch.sql), validateRows);
  const addSearch = bindQuery(insertSearch, driver.prepare(insertSearch.sql), validateRows);
  const problemAt = bindQuery(selectProblem, driver.prepare(selectProblem.sql), validateRows);
  const setProblem = bindQuery(upsertProblem, driver.prepare(upsertProblem.sql), validateRows);
  const dropProblem = bindQuery(deleteProblem, driver.prepare(deleteProblem.sql), validateRows);
  const roots = bindQuery(selectRoots, driver.prepare(selectRoots.sql), validateRows);

  /** A transaction for a folder that is still in the library; false when it is not. */
  const write = (rootId: number, change: () => void): boolean => {
    if (stopped()) return false;
    return driver.transaction(() => {
      if (!roots.all().some((root) => root.root_id === rootId)) return false;
      change();
      return true;
    });
  };

  const noteProblem = (spot: PackSpot, fault: Fault, nowMs: number): void => {
    setProblem.run(spot.rootId, spot.relPath, fault.code, fault.message, nowMs);
  };

  /** The first archive that is not there, or not of the listed size. */
  const archiveFault = async (realDir: string, manifest: AnyManifest): Promise<Fault | null> => {
    for (const layer of listedFiles(manifest)) {
      const file = await openPackFile(realDir, layer.path, openPath);
      if (!file.ok) return { code: 'io', message: 'file' };
      const { handle, bytes } = file.value;
      try {
        if (bytes !== layer.bytes) return { code: 'hash_mismatch', message: 'size' };
        // An archive has a digest of the whole file, checked later; a grid file states its content.
        if (layer.fileSha256 === null && !(await isAsListed(layer, file.value))) {
          return { code: 'hash_mismatch', message: 'grid' };
        }
      } finally {
        await handle.close();
      }
    }
    return null;
  };

  /** The better heights that lie in the pack folder. Those in the application's own folder are not listed. */
  const patchesOf = async (realDir: string, manifest: AnyManifest): Promise<ListedFile[]> => {
    if (isOverview(manifest)) return [];
    const cellMm = manifest.analysisGrid?.frame.cellMm ?? 0;
    const found = await openPatches([realDir], manifest, openPath);
    await Promise.all(found.map(({ file }) => file.handle.close()));
    return found.map(({ patch }) => patchFile(patch, cellMm));
  };

  /** Writes the item, and the pack rows when there is a manifest; returns the item's id. */
  const writeItem = (
    spot: PackSpot,
    pack: {
      readonly manifest: AnyManifest | null;
      readonly patches?: readonly ListedFile[];
      readonly schemaVersion: number;
      readonly status: PackStatus;
      readonly indexerVersion: number;
      readonly fingerprint: Fingerprint;
      readonly nowMs: number;
    },
  ): number => {
    const { manifest, fingerprint } = pack;
    // A manifest that cannot be read names nothing: the folder's name stands for the pack.
    const name = manifest?.name ?? basename(spot.folder).replace(/\.tpack$/i, '');
    const description = manifest?.description ?? '';
    const extent = manifest?.extentE7;
    const { patches = [] } = pack;
    const files = manifest === null ? [] : [...listedFiles(manifest), ...patches];
    const row = upsert.get(
      spot.rootId,
      spot.relPath,
      manifest?.id ?? null,
      // The schema of the manifest holds a hash to 64 hexadecimal digits.
      manifest === null ? null : Buffer.from(manifest.contentHash, 'hex'),
      pack.schemaVersion,
      name,
      foldText(name),
      description,
      bytesOf(files),
      fingerprint.size,
      fingerprint.mtimeMs,
      fingerprint.mtimeMs,
      extent?.minLonE7 ?? null,
      extent?.maxLonE7 ?? null,
      extent?.minLatE7 ?? null,
      extent?.maxLatE7 ?? null,
      pack.indexerVersion,
      pack.nowMs,
      pack.status,
    );
    if (row === undefined) throw new Error('storage.item');
    const item = row.item_pk;
    dropSearch.run(item);
    dropPack.run(item);
    const titles = manifest?.sources.map((source) => source.title) ?? [];
    addSearch.run(item, foldText(name), foldText([description, ...titles].join(' ')));
    // An overview has no zone and no datum, so no row of a terrain pack: that is how the list tells it apart.
    if (manifest === null || isOverview(manifest)) return item;
    addPack.run(
      item,
      manifest.frame.utmZone,
      Math.min(
        manifest.resolution.finestCellMm,
        ...patches.map(({ cellMm }) => cellMm ?? Infinity),
      ),
      manifest.verticalDatum,
      manifest.licence,
      oldestOf(manifest.sources.map((source) => source.acquiredOn)),
      files.length,
      JSON.stringify(catalogueSources(manifest.sources)),
    );
    for (const layer of files) {
      addLayer.run(
        item,
        layer.key,
        layer.format,
        layer.cellMm,
        layer.verticalErrorMm,
        layer.acquiredOn,
        layer.path,
        layer.bytes,
        Buffer.from(layer.contentHash, 'hex'),
      );
    }
    return item;
  };

  /** Looks at the folder of `spot` and writes what has changed. */
  const index = async (
    spot: PackSpot,
    options: { readonly force: boolean; readonly nowMs: number },
  ): Promise<IndexOutcome> => {
    const realDir = await realFolder(spot.folder);
    const fingerprint = realDir === null ? null : await fingerprintOf(realDir);
    if (realDir === null || fingerprint === null) return { kind: 'absent' };
    const held = itemAt.get(spot.rootId, spot.relPath);
    const problem = problemAt.get(spot.rootId, spot.relPath);
    const same = held?.fp_size === fingerprint.size && held.fp_mtime_ms === fingerprint.mtimeMs;
    if (held !== undefined && same && held.status !== 'missing') {
      if (pending(held.item_pk)) return { kind: 'unchanged' };
      // A pack found broken is looked at again, so that a copy that was still under way comes good.
      // A wrong digest costs a read of every byte: only a forced scan checks it again.
      const settled =
        held.status === 'invalid'
          ? !options.force && problem?.message === 'hash'
          : held.indexer_version >= INDEXER_VERSION;
      if (settled) return { kind: 'unchanged' };
    }

    const read = await readAnyManifest(realDir, openPath);
    if (!read.ok) {
      const { code, data } = read.error;
      if (code === 'pack.missing') return { kind: 'absent' };
      if (code === 'pack.newer-schema') {
        const written = write(spot.rootId, () => {
          writeItem(spot, {
            manifest: null,
            schemaVersion: Number(data['schemaVersion']),
            status: 'newer_schema',
            indexerVersion: INDEXER_VERSION,
            fingerprint,
            nowMs: options.nowMs,
          });
          noteProblem(spot, { code: 'newer_schema', message: 'manifest' }, options.nowMs);
        });
        if (!written) return { kind: 'unchanged' };
        return {
          kind: 'written',
          status: 'newer_schema',
          layers: 0,
          bytes: 0,
          fault: null,
          verify: null,
        };
      }
      // No reason: the manifest is a link that leads out of the folder.
      const reason = typeof data['reason'] === 'string' ? data['reason'] : 'file';
      const fault: Fault = {
        code:
          reason === 'file'
            ? 'io'
            : reason === 'not-json' || reason === 'not-utf8'
              ? 'parse'
              : 'schema',
        message: reason,
      };
      const changed = problem?.code !== fault.code || problem.message !== fault.message;
      write(spot.rootId, () => {
        // The rows of an earlier reading stay, marked.
        if (held !== undefined) setStatus.run('invalid', INDEXER_VERSION, held.item_pk);
        noteProblem(spot, fault, options.nowMs);
      });
      return { kind: 'problem', changed };
    }

    const manifest = read.value;
    const files = listedFiles(manifest);
    const patches = await patchesOf(realDir, manifest);
    const fault = await archiveFault(realDir, manifest);
    if (same && held.status === 'invalid' && fault !== null && problem?.message === fault.message) {
      return { kind: 'unchanged' };
    }
    // Found wrong before and nothing in the manifest changed: not `ok` until the digests say so.
    const suspect =
      fault === null && same && held.status === 'invalid' && problem?.message === 'hash';
    const status: PackStatus = fault === null && !suspect ? 'ok' : 'invalid';
    let item = 0;
    const written = write(spot.rootId, () => {
      item = writeItem(spot, {
        manifest,
        patches,
        schemaVersion: manifest.schemaVersion,
        status,
        indexerVersion: fault === null ? 0 : INDEXER_VERSION,
        fingerprint,
        nowMs: options.nowMs,
      });
      if (fault !== null) noteProblem(spot, fault, options.nowMs);
      else if (!suspect) dropProblem.run(spot.rootId, spot.relPath);
    });
    if (!written) return { kind: 'unchanged' };
    return {
      kind: 'written',
      status,
      layers: files.length + patches.length,
      bytes: bytesOf([...files, ...patches]),
      fault: fault?.message ?? null,
      verify: fault === null ? { item, spot, realDir, fingerprint, layers: files } : null,
    };
  };

  /** The first archive whose digest is not the manifest's; `stopped` when no longer wanted. */
  const digestFault = async (
    job: VerifyJob,
    wanted: () => boolean,
  ): Promise<Fault | null | 'stopped'> => {
    const piece = Buffer.alloc(HASH_PIECE);
    for (const layer of job.layers) {
      if (layer.fileSha256 === null) continue;
      const file = await openPackFile(job.realDir, layer.path, openPath);
      if (!file.ok) return { code: 'io', message: 'file' };
      const { handle } = file.value;
      try {
        const hash = createHash('sha256');
        let at = 0;
        // A file that grows while it is read ends the loop at its listed size.
        while (at <= layer.bytes) {
          if (!wanted()) return 'stopped';
          const { bytesRead } = await handle.read(piece, 0, piece.length, at);
          if (bytesRead === 0) break;
          hash.update(piece.subarray(0, bytesRead));
          at += bytesRead;
        }
        if (at !== layer.bytes) return { code: 'hash_mismatch', message: 'size' };
        if (hash.digest('hex') !== layer.fileSha256) {
          return { code: 'hash_mismatch', message: 'hash' };
        }
      } finally {
        await handle.close();
      }
    }
    return null;
  };

  /**
   * Checks the digests of a written pack and says what that changed. A result that is of no use any
   * more, because the pack was removed or its manifest changed meanwhile, changes nothing: the next
   * scan reads the pack again.
   */
  const verify = async (job: VerifyJob, nowMs: number): Promise<Verdict> => {
    const { spot, item } = job;
    const isHeld = (): boolean => itemAt.get(spot.rootId, spot.relPath)?.item_pk === item;
    const unchanged: Verdict = { fault: null, changed: false };
    const fault = await digestFault(job, () => !stopped() && isHeld());
    if (fault === 'stopped') return unchanged;
    const now = await fingerprintOf(job.realDir);
    if (now?.size !== job.fingerprint.size || now.mtimeMs !== job.fingerprint.mtimeMs) {
      return unchanged;
    }
    let verdict = unchanged;
    write(spot.rootId, () => {
      const held = itemAt.get(spot.rootId, spot.relPath);
      if (held?.item_pk !== item) return;
      if (fault === null) {
        setStatus.run('ok', INDEXER_VERSION, item);
        dropProblem.run(spot.rootId, spot.relPath);
        verdict = { fault: null, changed: held.status !== 'ok' };
        return;
      }
      setStatus.run('invalid', INDEXER_VERSION, item);
      noteProblem(spot, fault, nowMs);
      verdict = { fault: fault.message, changed: true };
    });
    return verdict;
  };

  return { index, verify, noteProblem };
}
