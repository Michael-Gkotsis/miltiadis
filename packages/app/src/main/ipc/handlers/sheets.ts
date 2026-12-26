/**
 * The handlers of the `sheets:*` channels (M15-T04).
 *
 * @remarks
 * Owns: main's file dialog for a sheet, which pack a sheet goes to, and the answer with every sheet that lies
 * beside the pack afterwards.
 * Does not own: reading, drawing and building (`../../sheets/sheet-maker.ts`), where sheets lie
 * (`../../sheets/sheets.ts`), the mount table or the schemas (`../../../ipc-contract/sheets.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: the window names an open pack by its mount and a sheet by its number. No reply holds a path.
 */
import { err, ok, type MapSheet, type PackManifest, type Result } from '@miltiadis/domain';
import type { IpcError } from '../../../ipc-contract/errors.ts';
import {
  sheetsBuild,
  sheetsCancel,
  sheetsChange,
  sheetsChoose,
  sheetsLook,
  sheetsPrepare,
  sheetsRemove,
} from '../../../ipc-contract/sheets.ts';
import type { MakerFault } from '../../pack-builder/builder-call.ts';
import { shelfRoots } from '../../packs/beside-pack.ts';
import type { PackMounts } from '../../packs/mounts.ts';
import { openFile, type OpenFile } from '../../packs/pack-file.ts';
import { readPackManifest } from '../../packs/read-manifest.ts';
import type { SheetMaker } from '../../sheets/sheet-maker.ts';
import { changeRecord, keptSource, openSheets, SHEET_SHELF, SHEETS } from '../../sheets/sheets.ts';
import type { RegisterChannel } from '../register.ts';

/** What the handlers need. */
export interface SheetHandlerDeps {
  readonly maker: SheetMaker;
  readonly mounts: PackMounts;
  /** Main's dialog for one file; `null` when the person closes it. */
  readonly chooseFile: () => Promise<string | null>;
  /** The application's folder for what was added to packs that cannot be written. */
  readonly addedFolder: string;
  /** A test passes its own to watch the handles. */
  readonly open?: OpenFile;
}

/** An open pack with the folders in which its sheets may lie. */
interface OpenedPack {
  readonly mountId: string;
  readonly realDir: string;
  readonly manifest: PackManifest;
  readonly roots: readonly [string, string];
}

const CODES = {
  cancelled: 'user.cancelled',
  'tools-missing': 'new-pack.tools-missing',
  failed: 'new-pack.failed',
} as const;

/** Registers the channels. */
export function registerSheetHandlers(register: RegisterChannel, deps: SheetHandlerDeps): void {
  const { maker, mounts, chooseFile, addedFolder, open = openFile } = deps;

  const missing = (channel: string) =>
    err<IpcError>({ code: 'pack.missing', message: `${channel}: the pack is not open` });
  const reply = <T>(channel: string, result: Result<T, MakerFault>): Result<T, IpcError> =>
    result.ok ? result : err({ code: CODES[result.error], message: `${channel}: ${result.error}` });

  const packOf = async (mountId: string): Promise<OpenedPack | null> => {
    const realDir = mounts.folderOf(mountId);
    if (realDir === undefined) return null;
    const read = await readPackManifest(realDir, open);
    if (!read.ok) return null;
    const manifest = read.value;
    return { mountId, realDir, manifest, roots: shelfRoots(realDir, manifest, addedFolder) };
  };

  /** Serves the sheets beside the pack as they are now, `except` one, and gives them back. */
  const serve = async (pack: OpenedPack, except?: string): Promise<MapSheet[]> => {
    const { mountId, realDir, manifest, roots } = pack;
    const found = await openSheets(roots, manifest, open, except);
    // A pack that was closed meanwhile has its sheets on the disk and shows them when it is opened.
    await mounts.renew(SHEETS, {
      mountId,
      realDir,
      archives: new Map(found.map(({ path, file }) => [path, file])),
    });
    return found.map(({ sheet }) => sheet);
  };

  register(sheetsChoose, async ({ from }) => {
    const { name } = sheetsChoose;
    if (from.by === 'sheet') {
      const pack = await packOf(from.mountId);
      if (pack === null) return missing(name);
      const kept = await keptSource(pack.roots, pack.manifest, from.sheetId, open);
      if (kept === null) return ok({ outcome: 'refused', reason: 'gone', details: '' });
      return reply(name, await maker.choose(kept.path, kept.sheet.file.name));
    }
    const path = from.by === 'drop' ? from.path : await chooseFile();
    return reply(name, path === null ? err('cancelled') : await maker.choose(path));
  });

  register(sheetsLook, async ({ page, layersOff }) =>
    reply(sheetsLook.name, await maker.look(page, layersOff)),
  );
  register(sheetsPrepare, async ({ mountId, drawing }) => {
    const { name } = sheetsPrepare;
    const pack = await packOf(mountId);
    return pack === null
      ? missing(name)
      : reply(name, await maker.makeView(drawing, pack.manifest.extentE7));
  });

  register(sheetsBuild, async ({ mountId, ...request }) => {
    const pack = await packOf(mountId);
    if (pack === null) return missing(sheetsBuild.name);
    const { manifest, roots } = pack;
    const { replaces } = request;
    /** The sheet that is placed anew is off the map while its files are moved. */
    const old = { isOff: false };
    const replace = async (id: string, folder: string): Promise<void> => {
      // Closed first: Windows moves no file that is open.
      old.isOff = true;
      await serve(pack, id);
      await SHEET_SHELF.replace(roots, id, folder);
    };
    try {
      const built = await maker.build(request, {
        packId: manifest.id,
        isSouth: manifest.frame.hemisphere === 'S',
        makePlace: () => SHEET_SHELF.place(roots, replaces),
        replace: replaces === null ? null : (folder) => replace(replaces, folder),
      });
      if (!built.ok) return reply(sheetsBuild.name, built);
      if (built.value.outcome === 'refused') return ok(built.value);
      const sheets = await serve(pack);
      old.isOff = false;
      return ok({ ...built.value, sheets });
    } finally {
      // It did not work: the old sheet is where it was, and is shown again.
      if (old.isOff) await serve(pack);
    }
  });

  register(sheetsCancel, async ({ forget }) => {
    await maker.cancel(forget);
    return ok({});
  });

  register(sheetsChange, async ({ mountId, sheetId, ...change }) => {
    const pack = await packOf(mountId);
    if (pack === null) return missing(sheetsChange.name);
    await changeRecord(pack.roots, pack.manifest, sheetId, change, open);
    return ok({ sheets: await serve(pack) });
  });

  register(sheetsRemove, async ({ mountId, sheetId }) => {
    const pack = await packOf(mountId);
    if (pack === null) return missing(sheetsRemove.name);
    const sheets = await serve(pack, sheetId);
    await SHEET_SHELF.remove(pack.roots, sheetId);
    return ok({ sheets });
  });
}
