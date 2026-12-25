/**
 * Opens a file with drawings that the planner chose: KML, KMZ, GeoJSON or GPX (M2 plan, T128).
 *
 * @remarks
 * Owns: the limit of the file, and the KML file inside a KMZ.
 * Does not own: the dialog (the composition root passes it) or what the file says
 * (`@miltiadis/domain/exchange`, in the window).
 * Runs in: Electron main.
 *
 * SECURITY: the file comes from another person's machine. It is held to a limit before it is read, a KMZ
 * goes through the guarded reader `../storage/zip.ts`, and nothing is unpacked to disk.
 */
import { open, type FileHandle } from 'node:fs/promises';
import { basename } from 'node:path';
import { EXCHANGE_MAX_BYTES } from '@miltiadis/domain/exchange';
import type { drawingsOpenFile, DrawingFileFault, ResponseOf } from '../../ipc-contract/index.ts';
import { listZip, readEntry, ZipEntryError, type ZipEntry } from '../storage/zip.ts';

/** The endings that the dialog offers, without the dot. */
export const DRAWING_FILE_ENDINGS = ['kml', 'kmz', 'geojson', 'json', 'gpx'];

/** UNITS: bytes. The pictures in a KMZ count for this and are not read. */
const MAX_KMZ_BYTES = 256 * 1024 * 1024;
const ZIP_START = 0x0403_4b50;

/** The KML file that a KMZ is about: `doc.kml`, else the first one that lies in no folder. */
function mainKml(entries: readonly ZipEntry[]): ZipEntry | undefined {
  const all = entries.filter(({ name }) => /\.kml$/i.test(name));
  return (
    all.find(({ name }) => name.toLowerCase() === 'doc.kml') ??
    all.find(({ name }) => !name.includes('/')) ??
    all[0]
  );
}

async function bytesOf(handle: FileHandle): Promise<Uint8Array<ArrayBuffer> | DrawingFileFault> {
  const info = await handle.stat();
  if (!info.isFile()) return 'damaged';
  const start = Buffer.alloc(4);
  await handle.read(start, 0, 4, 0);
  if (start.readUInt32LE() !== ZIP_START) {
    if (info.size > EXCHANGE_MAX_BYTES) return 'too-large';
    // As many bytes as there were: what is added meanwhile is not read.
    const bytes = new Uint8Array(info.size);
    const { bytesRead } = await handle.read(bytes, 0, info.size, 0);
    return bytes.subarray(0, bytesRead);
  }
  if (info.size > MAX_KMZ_BYTES) return 'too-large';
  const list = await listZip(handle, info.size);
  if (!list.ok) return 'damaged';
  const entry = mainKml(list.value);
  if (entry === undefined) return 'no-kml';
  if (entry.bytes > EXCHANGE_MAX_BYTES) return 'too-large';
  const chunks: Uint8Array[] = [];
  for await (const chunk of readEntry(handle, entry, new AbortController().signal)) {
    chunks.push(chunk);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

/** Asks for a file with `choose`, which gives null after "Cancel", and reads it. */
export async function openDrawingFile(
  choose: () => Promise<string | null>,
): Promise<ResponseOf<typeof drawingsOpenFile>> {
  const path = await choose();
  if (path === null) return { outcome: 'cancelled' };
  const name = basename(path);
  const handle = await open(path, 'r');
  try {
    const bytes = await bytesOf(handle);
    return typeof bytes === 'string'
      ? { outcome: 'refused', name, fault: bytes }
      : { outcome: 'opened', name, bytes };
  } catch (error) {
    if (error instanceof ZipEntryError) return { outcome: 'refused', name, fault: 'damaged' };
    throw error;
  } finally {
    await handle.close();
  }
}
