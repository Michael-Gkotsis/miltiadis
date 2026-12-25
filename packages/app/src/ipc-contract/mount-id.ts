/**
 * How the window names an open pack.
 *
 * @remarks
 * Owns: `MountId`. Does not own: the table of open packs (`../main/packs/mounts.ts`).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 */
import * as z from 'zod/mini';

/** The segment of a pack's address: the first 16 hexadecimal digits of its content hash. */
export const MountId = z.string().check(z.regex(/^[0-9a-f]{16}$/));
