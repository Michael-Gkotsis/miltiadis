/**
 * What a planner's file is known by after a restart of the application (M16, begun areas).
 *
 * @remarks
 * Owns: `keyOf`, which main writes down with an area and the builder process looks for when it goes on.
 * Runs in: main and the builder process.
 */

/** The path of a file, or its name for one that was unpacked from a zip into a folder below `workDir`. */
export const keyOf = (
  { path, shownName }: { readonly path: string; readonly shownName: string },
  workDir: string,
): string => (path.startsWith(workDir) ? shownName : path);
