/**
 * What changes in the calls of GDAL for a pack of a large area, up to 100 by 100 km.
 *
 * @remarks
 * Owns: the first zoom of each class of road and place, and contours in short lines.
 * Does not own: the calls themselves (`steps/`) or the cutting of a line (`short-lines.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * - A class of road or place starts at its own zoom, or the low zooms of a large pack would hold every
 *   footpath. A configuration has one first zoom for a layer, so the last call of `ogr2ogr` is changed on
 *   its way to GDAL.
 * - Contours are cut into short lines, for speed on wide, flat ground.
 */
import { InvariantError } from '@miltiadis/domain';
import type { GdalRunner } from './gdal/runner.ts';
import { cutLines } from './short-lines.ts';

/** For a layer: its parts, each with a name, its first zoom and its classes. */
const PARTS: Readonly<Record<string, readonly (readonly [string, number, string])[]>> = {
  road: [
    ['road_a', 8, "'motorway','primary'"],
    ['road_b', 9, "'secondary'"],
    ['road_c', 11, "'minor'"],
    ['road_d', 12, "'track','path'"],
  ],
  place: [
    ['place_a', 8, "'city','town'"],
    ['place_b', 10, "'village'"],
    ['place_c', 11, "'hamlet','peak'"],
  ],
};

/** The call that writes one archive of a pack: its source, its layers, and the call for others. */
function archiveCall(args: readonly string[]) {
  const at = args.findIndex((arg) => arg.startsWith('CONF='));
  const [conf, source] = [args[at], args[3]];
  if (conf === undefined || source === undefined) {
    throw new InvariantError('packs.archive-call');
  }
  const layers = JSON.parse(conf.slice('CONF='.length)) as Record<string, object>;
  const withLayers = (changed: ReadonlyMap<string, object>): string[] => [
    ...args.with(at, `CONF=${JSON.stringify(Object.fromEntries(changed))}`),
    ...changed.keys(),
  ];
  return { source, layers: new Map(Object.entries(layers)), withLayers };
}

/** Writes the basemap with the layers of `PARTS` cut into their parts. */
async function inParts(real: GdalRunner, args: readonly string[]): ReturnType<GdalRunner['run']> {
  const { source, layers, withLayers } = archiveCall(args);
  for (const [layer, parts] of Object.entries(PARTS)) {
    if (!layers.has(layer)) continue;
    for (const [name, minzoom, classes] of parts) {
      const sql = `SELECT * FROM ${layer} WHERE class IN (${classes}) ORDER BY fid`;
      const cut = ['-f', 'GPKG', '-update', '-append', source, source, '-nln', name];
      const made = await real.run('ogr2ogr', [...cut, '-dialect', 'SQLite', '-sql', sql]);
      if (!made.ok) return made;
      layers.set(name, { target_name: layer, minzoom, maxzoom: 15 });
    }
    layers.delete(layer);
  }
  return real.run('ogr2ogr', withLayers(layers));
}

/** Writes the contours from a copy in which every line is short. */
function inShortLines(real: GdalRunner, args: readonly string[]): ReturnType<GdalRunner['run']> {
  const { source, layers } = archiveCall(args);
  const short = source.replace(/\.gpkg$/, '_short.gpkg');
  cutLines(source, short, [...layers.keys()]);
  return real.run('ogr2ogr', args.with(3, short));
}

/** `real`, with the calls that write the two vector archives changed for areas up to 100 km. */
export function forLargeAreas(real: GdalRunner): GdalRunner {
  return {
    run(program, args) {
      const archive = program === 'ogr2ogr' && args[1] === 'PMTiles' ? args[2] : undefined;
      if (archive?.endsWith('basemap.pmtiles') === true) return inParts(real, args);
      if (archive?.endsWith('contours.pmtiles') === true) return inShortLines(real, args);
      return real.run(program, args);
    },
  };
}
