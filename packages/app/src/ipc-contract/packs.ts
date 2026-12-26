/**
 * The terrain pack channels and the catalogue event (M1 plan 7.4).
 *
 * @remarks
 * Owns: the `packs:*` channels, the event `catalogue:changed` and the shapes of an item id, a mount
 * id and a catalogue row, and the event `packs:unpacking`.
 * Does not own: the manifest's schema (`@miltiadis/domain`), opening a pack (`../main/packs/`), the
 * catalogue (`../main/storage/`) or the codes a refused pack gives (`errors.ts`).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 *
 * SECURITY: the renderer names a pack by the id that main issued, never by a path, and a mount by
 * 16 hexadecimal digits. No response has a field for a path of the file system: `packs:openFolder` and
 * `packs:openZip` show main's own dialogs, and the only path in a row is the name of an archive inside
 * its pack. One request has one, `packs:openDropped`: the preload asks Electron where the dropped file
 * lies and sends that, so the page neither chooses the path nor sees it.
 */
import {
  OverviewManifestV1,
  PackManifestV1,
  PackManifestV4,
  Sha256Hex,
  TerrainPatchV1,
} from '@miltiadis/domain';
import * as z from 'zod/mini';
import { defineChannel } from './define-channel.ts';
import { MountId } from './mount-id.ts';
import { CHANNEL_NAMES, EVENT_NAMES } from './names.ts';
import { BuildFailureCode, FileId, MAX_FILES, SourceText } from './new-pack.ts';
import { Sheets } from './sheets.ts';

const Int = z.number().check(z.int());
const Count = z.number().check(z.int(), z.gte(0));

/** A catalogue item as main names it: a positive whole number that says nothing else. */
const ItemId = z.number().check(z.int(), z.positive());

/** A catalogue item id. */
export type ItemId = z.infer<typeof ItemId>;

const Extent = z.strictObject({ minLonE7: Int, minLatE7: Int, maxLonE7: Int, maxLatE7: Int });

/** A row of the pack list, `PackSummary` of the `PackCatalogue` port. */
const Summary = z.strictObject({
  item: ItemId,
  uid: z.nullable(z.string()),
  name: z.string(),
  contentHash: z.nullable(Sha256Hex),
  utmZone: z.nullable(Int),
  finestCellMm: z.nullable(Int),
  verticalDatum: z.nullable(z.string()),
  licence: z.nullable(z.string()),
  bytes: Count,
  extent: z.nullable(Extent),
  isOverview: z.boolean(),
  status: z.enum(['ok', 'missing', 'invalid', 'newer_schema']),
  modifiedAtMs: Int,
});

const Detail = z.strictObject({
  ...Summary.shape,
  layers: z.array(
    z.strictObject({
      key: z.string(),
      format: z.enum(['pmtiles', 'gridstore']),
      cellMm: z.nullable(Int),
      path: z.string().check(z.regex(/^(grid\/|patches\/p\d{4}\/)?[^/\\]*$/)),
      bytes: Count,
      contentHash: Sha256Hex,
    }),
  ),
  sources: z.array(PackManifestV1.shape.sources.def.element),
});

/** Where a page of the list ended. */
const Cursor = z.strictObject({
  key: z.union([z.string().check(z.maxLength(1000)), Int]),
  item: ItemId,
});

const Rows = z.array(Summary).check(z.maxLength(200));

/** `packs:list`. The sort is one of two fixed clauses in main. */
export const packsList = defineChannel({
  name: CHANNEL_NAMES.packsList,
  request: z.strictObject({
    sort: z.enum(['recent', 'name']),
    after: z.optional(Cursor),
    limit: z.number().check(z.int(), z.gte(1), z.lte(200)),
  }),
  response: z.strictObject({ rows: Rows, next: z.nullable(Cursor) }),
});

/** `packs:get`. An id the catalogue does not hold is `pack.missing`. */
export const packsGet = defineChannel({
  name: CHANNEL_NAMES.packsGet,
  request: z.strictObject({ item: ItemId }),
  response: Detail,
});

/** `packs:recent`: the packs that were opened, the latest first. */
export const packsRecent = defineChannel({
  name: CHANNEL_NAMES.packsRecent,
  request: z.strictObject({ limit: z.number().check(z.int(), z.gte(1), z.lte(20)) }),
  response: z.strictObject({ rows: z.array(Summary).check(z.maxLength(20)) }),
});

/** The better heights that were added to a pack, in that order (`../main/packs/patches.ts`). */
const Patches = z.array(TerrainPatchV1).check(z.maxLength(64));

/** A mounted pack. */
const mounted = { mountId: MountId, manifest: PackManifestV4, patches: Patches, sheets: Sheets };

/**
 * `packs:open`. A refused pack is a reply with one of the `pack.*` codes. With `isBeside` it is only drawn
 * beside the open pack (M16): it is not remembered as opened, and it makes way when there are too many.
 */
export const packsOpen = defineChannel({
  name: CHANNEL_NAMES.packsOpen,
  request: z.strictObject({ item: ItemId, isBeside: z.boolean() }),
  response: z.strictObject(mounted),
});

/** `packs:openOverview`: opens an overview pack, which is drawn under and between the others (M16). */
export const packsOpenOverview = defineChannel({
  name: CHANNEL_NAMES.packsOpenOverview,
  request: z.strictObject({ item: ItemId }),
  response: z.strictObject({ mountId: MountId, manifest: OverviewManifestV1 }),
});

/**
 * `packs:openFolder`: main asks for a pack folder, opens it and adds it to the library.
 * `user.cancelled` when the dialog is closed; `pack.overview` for an overview, which is in the library then.
 */
export const packsOpenFolder = defineChannel({
  name: CHANNEL_NAMES.packsOpenFolder,
  request: z.strictObject({}),
  response: z.strictObject({ item: ItemId, ...mounted }),
});

/** The pack that a zip or a dropped thing held, open and in the library. */
const OpenedItem = packsOpenFolder.response;

/**
 * `packs:openZip`: main asks for a zip, unpacks its pack into the application's own library folder and
 * opens it. `user.cancelled` when the dialog is closed or the unpacking is cancelled.
 */
export const packsOpenZip = defineChannel({
  name: CHANNEL_NAMES.packsOpenZip,
  request: z.strictObject({}),
  response: OpenedItem,
});

/** `packs:openDropped`: opens a pack folder or a zipped pack that was dropped on the window. */
export const packsOpenDropped = defineChannel({
  name: CHANNEL_NAMES.packsOpenDropped,
  request: z.strictObject({ path: z.string().check(z.minLength(1), z.maxLength(32_767)) }),
  response: OpenedItem,
});

/** `packs:cancelUnpack`. Nothing being unpacked is not an error. */
export const packsCancelUnpack = defineChannel({
  name: CHANNEL_NAMES.packsCancelUnpack,
  request: z.strictObject({}),
  response: z.strictObject({}),
});

/** The event main sends some times a second while it unpacks. */
export const packUnpacking = Object.freeze({
  name: EVENT_NAMES.packUnpacking,
  payload: z.strictObject({
    /** The name of the zip, without its folder. */
    file: z.string(),
    doneBytes: Count,
    totalBytes: Count,
  }),
});

/** How far the unpacking of a zip has come. */
export type UnpackProgress = z.infer<typeof packUnpacking.payload>;

/** `packs:close`. A mount that is not open is not an error. */
export const packsClose = defineChannel({
  name: CHANNEL_NAMES.packsClose,
  /** With `isBeside` only a pack that is drawn beside is closed, not one that was opened to work in. */
  request: z.strictObject({ mountId: MountId, isBeside: z.boolean() }),
  response: z.strictObject({}),
});

/**
 * `packs:delete`: moves the folder of a pack to the system's recycle bin and takes the pack out of the
 * library; a pack whose folder is gone is only taken out. `pack.not-deleted` when the system refuses, such
 * as on a drive that has no recycle bin: nothing is ever erased for good.
 */
export const packsDelete = defineChannel({
  name: CHANNEL_NAMES.packsDelete,
  request: z.strictObject({ item: ItemId }),
  /** `forgotten`: its folder was not there, so nothing went to the recycle bin. */
  response: z.strictObject({ outcome: z.enum(['recycled', 'forgotten']) }),
});

/**
 * `packs:addHeights`: cuts better heights for a part of an open pack out of files that `newPack:chooseFiles`
 * or `newPack:addDropped` read, and puts them over the pack. `newPack:cancel` stops it.
 */
export const packsAddHeights = defineChannel({
  name: CHANNEL_NAMES.packsAddHeights,
  request: z.strictObject({
    mountId: MountId,
    files: z.array(FileId).check(z.minLength(1), z.maxLength(MAX_FILES)),
    name: z.string().check(z.minLength(1), z.maxLength(120)),
    source: SourceText,
    /** `YYYY-MM-DD`; `null` when it is not known. */
    acquiredOn: z.nullable(z.iso.date()),
    /** From where the heights of the files are measured that do not say so. */
    verticalDatum: z.string().check(z.maxLength(40)),
    verticalErrorMm: z.number().check(z.int(), z.gte(1), z.lte(100_000)),
    /** Whether that error is the publisher's or the person's own. */
    isPublishedError: z.boolean(),
  }),
  response: z.discriminatedUnion('outcome', [
    z.strictObject({
      outcome: z.literal('added'),
      patchId: TerrainPatchV1.shape.patchId,
      patches: Patches,
    }),
    z.strictObject({
      outcome: z.literal('failed'),
      code: BuildFailureCode,
      /** What the programs said, without a path; for copying. */
      details: z.string(),
    }),
  ]),
});

/** `packs:removeHeights`: takes added heights away from an open pack. Unknown ones are not an error. */
export const packsRemoveHeights = defineChannel({
  name: CHANNEL_NAMES.packsRemoveHeights,
  request: z.strictObject({ mountId: MountId, patchId: TerrainPatchV1.shape.patchId }),
  response: z.strictObject({ patches: Patches }),
});

/** The event main sends to the window after the catalogue changed: which kinds of item. */
export const catalogueChanged = Object.freeze({
  name: EVENT_NAMES.catalogueChanged,
  payload: z.strictObject({ kinds: z.array(z.enum(['terrain_pack'])) }),
});
