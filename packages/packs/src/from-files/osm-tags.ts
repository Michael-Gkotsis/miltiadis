/**
 * Which tags of an OpenStreetMap file GDAL gives a column of its own.
 *
 * @remarks
 * Owns: the settings file for GDAL's reader of `.osm` and `.osm.pbf`.
 * Does not own: what the tags mean (`feature-rules.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const NAMES = 'name,name:el,name:en,int_name';

const SETTINGS = `closed_ways_are_polygons=aeroway,amenity,boundary,building,craft,geological,historic,landuse,leisure,military,natural,office,place,shop,sport,tourism,water
attribute_name_laundering=yes
[points]
osm_id=yes
attributes=${NAMES},place,natural,ele
other_tags=no
[lines]
osm_id=yes
attributes=${NAMES},ref,highway,waterway,bridge,tunnel,intermittent
other_tags=no
[multipolygons]
osm_id=yes
attributes=name,building,height,building:levels,natural,landuse,leisure,water,waterway
other_tags=no
[multilinestrings]
osm_id=yes
attributes=name
other_tags=no
[other_relations]
osm_id=yes
attributes=name
other_tags=no
`;

/** The layers of an OpenStreetMap file that hold what a pack shows. */
export const OSM_LAYERS = ['points', 'lines', 'multipolygons'] as const;

/** Writes the settings into `folder` and gives the arguments that name them to a GDAL program. */
export function osmArguments(folder: string): string[] {
  const file = join(folder, 'osm-tags.ini');
  writeFileSync(file, SETTINGS);
  return ['-oo', `CONFIG_FILE=${file}`];
}
