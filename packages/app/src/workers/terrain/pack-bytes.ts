/**
 * The files of the mounted pack as the terrain engine reads them (M2 plan 2.4).
 *
 * @remarks
 * Owns: `packBytes`, the adapter of the port `ByteSource` over ranged requests.
 * Does not own: the answer to such a request (`../../main/protocol/pack-range.ts`).
 * Runs in: Web Worker.
 */
import { err, ok } from '@miltiadis/domain';
import type { ByteSource } from '@miltiadis/terrain';

/** The most bytes that main gives for one request (`PACK_RANGE_MAX_BYTES`). */
const MOST = 8 * 1024 * 1024;

/** The files of a pack, which `mount` names when the read begins. */
export function packBytes(mount: () => string, get: typeof fetch = fetch): ByteSource {
  const readPart = async (url: string, start: number, dst: Uint8Array): Promise<boolean> => {
    const range = `bytes=${String(start)}-${String(start + dst.length - 1)}`;
    const response = await get(url, { headers: { Range: range } });
    if (response.status !== 206) return false;
    const body = new Uint8Array(await response.arrayBuffer());
    if (body.length !== dst.length) return false;
    dst.set(body);
    return true;
  };
  return {
    async read(file, offset, dst) {
      const url = `app://bundle/~pack/${mount()}/${file}`;
      try {
        for (let at = 0; at < dst.length; at += MOST) {
          const part = dst.subarray(at, at + MOST);
          if (!(await readPart(url, offset + at, part))) return err({ code: 'terrain.read' });
        }
        return ok(undefined);
      } catch {
        // The pack was closed, or its drive was taken away.
        return err({ code: 'terrain.read' });
      }
    },
  };
}
