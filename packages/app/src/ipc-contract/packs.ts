/**
 * The terrain pack channels (M1 plan 7.4).
 *
 * @remarks
 * Owns: `packs:open` and `packs:close`, and the shapes of an item id and a mount id.
 * Does not own: the manifest's schema (`@miltiadis/domain`), opening a pack
 * (`../main/packs/`) or the codes a refused pack gives (`errors.ts`).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 *
 * SECURITY: the renderer names a pack by the id that main issued, never by a path, and a mount by
 * 16 hexadecimal digits.
 */
import { PackManifestV1 } from '@miltiadis/domain';
import * as z from 'zod/mini';
import { defineChannel } from './define-channel.ts';
import { CHANNEL_NAMES } from './names.ts';

/** A catalogue item as main names it: a positive whole number that says nothing else. */
const ItemId = z.number().check(z.int(), z.positive());

/** A catalogue item id. */
export type ItemId = z.infer<typeof ItemId>;

/** The segment of a pack's address: the first 16 hexadecimal digits of its content hash. */
const MountId = z.string().check(z.regex(/^[0-9a-f]{16}$/));

/** `packs:open`. A refused pack is a reply with one of the `pack.*` codes. */
export const packsOpen = defineChannel({
  name: CHANNEL_NAMES.packsOpen,
  request: z.strictObject({ item: ItemId }),
  response: z.strictObject({ mountId: MountId, manifest: PackManifestV1 }),
});

/** `packs:close`. A mount that is not open is not an error. */
export const packsClose = defineChannel({
  name: CHANNEL_NAMES.packsClose,
  request: z.strictObject({ mountId: MountId }),
  response: z.strictObject({}),
});
