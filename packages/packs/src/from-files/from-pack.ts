/**
 * The planner's files that a finished pack kept, to make another pack of them (M2 plan 1.9, T187).
 *
 * @remarks
 * Owns: which kept files belong together, and what the pack says of each: its source, the planner's answers
 * and whether it is the surface.
 * Does not own: what a file holds (`inspect.ts`) or how files are kept (`../steps/originals.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { join } from 'node:path';
import type { PackManifest } from '@miltiadis/domain';
import type { SourceText } from './make-pack.ts';
import type { PlannerFile } from './planner-files.ts';

/** A kept file, or files that belong together, with what the pack says of it. */
export interface KeptFile {
  readonly file: PlannerFile;
  readonly source: SourceText;
  readonly isSurface: boolean;
}

/** The kept files of the pack with this manifest in `folder`; none when it kept none. */
export function keptFiles(manifest: PackManifest, folder: string): KeptFile[] {
  const seen = new Set<string>();
  return manifest.originals.flatMap(({ path, name, sourceIx, said }) => {
    // `originals/3/roads.shp`, or `originals/3/roads.gdb/a0001.gdbtable` for a folder that is one data set.
    const [top = '', number = '', main = ''] = path.split('/');
    const source = manifest.sources[sourceIx];
    // The main file of a set is named first.
    if (seen.has(number) || source === undefined) return [];
    seen.add(number);
    const { id, title, licence, attribution } = source;
    return {
      file: {
        ...{ path: join(folder, top, number, main), shownName: name },
        ...(said === null ? {} : { said: { crs: said.crs, shapes: said.shapes } }),
      },
      source: { title, licence, attribution },
      isSurface: id === 'dsm',
    };
  });
}
