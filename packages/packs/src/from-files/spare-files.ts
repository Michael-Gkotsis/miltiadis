/**
 * What a drone survey leaves beside its map files: photographs without a place, tiles of web maps, 3D models
 * and the working files of the programs. One of each sort stands for all of them in the window, so that a whole
 * project folder can be chosen.
 *
 * @remarks
 * Owns: how such files are known by their names and by what lies beside them.
 * Does not own: which files are looked at (`planner-files.ts`) or what the others hold (`inspect.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * INVARIANT: nothing is judged by its name alone that could hold a map: a picture with a world file beside it
 * is no spare one, and text is looked into.
 */
import { stemOf } from '../file-names.ts';
import { pointsInTextFile } from '../point-cloud/other-points.ts';

/** Why a file is not looked into: a picture that lies nowhere, or a file that no map is made of. */
export type SpareSort = 'no-position' | 'no-map';

/** Pictures that say where they lie only by a file beside them. */
const PHOTOGRAPH = /\.(?:jpe?g|png|webp|dng|heic)$/i;
/** Files that place a picture. */
const PLACES = /\.(?:[jpw]gw|j2w|jpe?gw|pngw|webpw|wld|tab|aux\.xml)$/i;
/** 3D models, films, and what the receiver, the laser and the programs write for themselves. */
const NO_MAP =
  /\.(?:obj|mtl|stl|fbx|glb|gltf|b3dm|i3dm|cmpt|pnts|osgb|s3mb?|3mxb?|slpk|mp4|mov|lrv|srt|mrk|nav|obs|ldr|imu|p4[bd]|psx|npz|log)$/i;
/** A tile of a web map in its folders for the zoom and the column. */
const TILE = /[\\/]\d+[\\/]\d+[\\/]\d+\.(?:png|jpe?g|webp|kml|html)$/i;
/** Folders in which OpenDroneMap works. Its results lie beside them. */
const WORKING_FOLDER =
  /^(?:opensfm|odm_(?:meshing|texturing|texturing_25d|filterpoints|report)|entwine_pointcloud|3d_tiles|mve|openmvs)$/;
/** Its lists of photographs and outlines, which would be taken for shapes that nothing names. */
const WORKING_FILE =
  /^(?:(?:cameras|images|log|options|reconstruction|image_geocoords)\.json|shots\.geojson|cutline\.gpkg|odm_\w+\.bounds\.gpkg)$/;
/** Points as other programs want them; the same points lie beside them as LAZ or LAS. */
const POINT_COPY = /\.(?:ply|pcd|e57)$/i;
const TEXT_COPY = /\.(?:csv|xyz|txt)$/i;

/** Whether the folder `name` holds nothing for a map. */
export const isWorkingFolder = (name: string): boolean => WORKING_FOLDER.test(name);

/** Says of the files of one folder, whose names are `names`, which are spare. */
export function spareIn(
  names: readonly string[],
): (path: string, name: string) => SpareSort | null {
  const placed = new Set(names.filter((name) => PLACES.test(name)).map((name) => keyOf(name)));
  const las = new Set(names.filter((name) => /\.la[sz]$/i.test(name)).map((name) => stemOf(name)));
  const all = new Set(names);
  return (path, name) => {
    if (PHOTOGRAPH.test(name) || TILE.test(path)) {
      return placed.has(keyOf(name)) ? null : 'no-position';
    }
    if (NO_MAP.test(name) || WORKING_FILE.test(name)) return 'no-map';
    if (las.has(stemOf(name))) {
      if (POINT_COPY.test(name)) return 'no-map';
      // Heights in even rows may be better than what is made of the points.
      if (TEXT_COPY.test(name) && pointsInTextFile(path) === 'described') return 'no-map';
    }
    // OpenDroneMap keeps its results before their ragged edge was cut off.
    const cut = name.replace(/\.original(?=\.[a-z]+$)/, '');
    return cut !== name && all.has(cut) ? 'no-map' : null;
  };
}

/** `photo.jpg`, `photo.jgw` and `photo.jpg.aux.xml` have the same one. */
const keyOf = (name: string): string => stemOf(name.replace(/\.aux\.xml$/i, '')).toLowerCase();
