/**
 * Points, lines and areas from and for other map programs: GeoJSON, KML and GPX
 * (`docs/plans/map-finish.md` section 3).
 *
 * @remarks
 * Owns: the public API of the sub-path `@miltiadis/domain/exchange`. It is a sub-path so that only the
 * worker that reads and writes such files loads it.
 * Does not own: opening files, unpacking a KMZ, or how a feature becomes a drawing (the application).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * @packageDocumentation
 */
export {
  EXCHANGE_MAX_BYTES,
  type ExchangeFault,
  type MapFeature,
  type MapFeatures,
  type MapFeaturesToWrite,
  type PlaceE8,
} from './features.ts';
export { readGeoJson, writeGeoJson } from './geojson.ts';
export { readGpx, writeGpx } from './gpx.ts';
export { readKml, writeKml } from './kml.ts';
export { readMapFile } from './read-any.ts';
