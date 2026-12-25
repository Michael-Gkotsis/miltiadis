import { mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { zipStore } from '../diagnostics/zip-store.ts';
import { openDrawingFile } from './drawing-file.ts';

const folder = mkdtempSync(join(tmpdir(), 'drawings-'));
afterAll(() => {
  rmSync(folder, { recursive: true });
});
const utf8 = (text: string) => new TextEncoder().encode(text);

test(
  'a drawing file is read within its limit, a KMZ by its main KML, and only its name is told',
  { tags: ['security'] },
  async () => {
    const zip = (...names: string[]) =>
      zipStore(
        names.map((name) => ({ name, data: utf8(name) })),
        0,
        { isDeflated: true },
      );
    const damaged = zip('doc.kml');
    damaged[40] = (damaged[40] ?? 0) ^ 255;
    const files: Readonly<Record<string, Uint8Array>> = {
      'a.gpx': utf8('<gpx/>'),
      'empty.kml': new Uint8Array(),
      'b.kmz': zip('files/old.kml', 'other.kml', 'doc.kml'),
      'c.kmz': zip('files/old.kml', 'other.KML'),
      'd.kmz': zip('picture.png'),
      'e.kmz': damaged,
      'f.kmz': zip('doc.kml').subarray(0, 50),
    };
    const outcomes: Record<string, string> = {};
    const openIt = async (name: string): Promise<void> => {
      const reply = await openDrawingFile(() => Promise.resolve(join(folder, name)));
      if (reply.outcome === 'cancelled') throw new Error('not cancelled');
      expect(reply.name).toBe(name);
      outcomes[name] =
        reply.outcome === 'refused' ? reply.fault : `"${new TextDecoder().decode(reply.bytes)}"`;
    };
    for (const [name, bytes] of Object.entries(files)) {
      writeFileSync(join(folder, name), bytes);
      await openIt(name);
    }
    writeFileSync(join(folder, 'large.kml'), '');
    truncateSync(join(folder, 'large.kml'), 33 * 1024 * 1024);
    await openIt('large.kml');
    expect(outcomes).toEqual({
      'a.gpx': '"<gpx/>"',
      'empty.kml': '""',
      'b.kmz': '"doc.kml"',
      'c.kmz': '"other.KML"',
      'd.kmz': 'no-kml',
      'e.kmz': 'damaged',
      'f.kmz': 'damaged',
      'large.kml': 'too-large',
    });
    await expect(openDrawingFile(() => Promise.resolve(null))).resolves.toEqual({
      outcome: 'cancelled',
    });
  },
);
