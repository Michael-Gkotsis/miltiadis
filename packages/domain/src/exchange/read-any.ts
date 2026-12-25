/**
 * Reads a map file by what it holds, whatever its name ends in.
 *
 * @remarks
 * Owns: which reader a file is for.
 * Does not own: the readers (`geojson.ts`, `gpx.ts`, `kml.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 */
import type { Result } from '../core/result.ts';
import type { ExchangeFault, MapFeatures } from './features.ts';
import { readGeoJson } from './geojson.ts';
import { readGpx } from './gpx.ts';
import { readKml } from './kml.ts';

const BRACE = 0x7b;
const TEXT = 0x20;
/** A mark of the byte order, which some programs write first. */
const MARK = [0xef, 0xbb, 0xbf];

/** Reads the GeoJSON, GPX or KML in `bytes`. */
export function readMapFile(bytes: Uint8Array): Result<MapFeatures, ExchangeFault> {
  const from = MARK.every((byte, i) => bytes[i] === byte) ? MARK.length : 0;
  // The first byte that is no space tells JSON from XML.
  const first = bytes.subarray(from).find((byte) => byte > TEXT);
  if (first === BRACE) return readGeoJson(bytes);
  const gpx = readGpx(bytes);
  return !gpx.ok && gpx.error === 'not-this-format' ? readKml(bytes) : gpx;
}
