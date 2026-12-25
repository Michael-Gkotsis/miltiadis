/**
 * The files of a pack folder as the terrain engine reads them.
 *
 * @remarks
 * Owns: `folderBytes`, the adapter of the port `ByteSource` for Node.
 * Does not own: which files there are (`packDescriptorOf`).
 * Runs in: Node 24 and 26 only.
 */
import { open, type FileHandle } from 'node:fs/promises';
import { join } from 'node:path';
import { err, ok } from '@miltiadis/domain';
import type { ByteSource } from '@miltiadis/terrain';

/** Reads the files in `folder`, each opened once and kept open. */
export function folderBytes(folder: string): ByteSource & { close(): Promise<void> } {
  const files = new Map<string, Promise<FileHandle>>();
  return {
    async read(file, offset, dst) {
      let handle = files.get(file);
      if (handle === undefined) {
        handle = open(join(folder, file), 'r');
        files.set(file, handle);
      }
      try {
        const { bytesRead } = await (await handle).read(dst, 0, dst.length, offset);
        return bytesRead === dst.length ? ok(undefined) : err({ code: 'terrain.read' });
      } catch {
        return err({ code: 'terrain.read' });
      }
    },
    /** Closes the files; nothing may be read afterwards. */
    async close() {
      for (const handle of files.values()) await (await handle).close();
      files.clear();
    },
  };
}
