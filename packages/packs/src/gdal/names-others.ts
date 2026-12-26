/**
 * Bytes that GDAL would take for a list of other files.
 *
 * @remarks
 * Owns: `saysOthers`.
 * Does not own: names of files that are lists, or what else is asked of a file before it is read (the callers).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * SECURITY: GDAL looks for these words at the start of a file, whatever its name or its first bytes are, and then
 * opens what the file names: a path of this machine or of a server. So no bytes of another person reach GDAL
 * before they were asked here.
 */

/** Lists of rasters or layers, services, overlays, and products of several files. */
const NAMES_OTHERS =
  /<(?:VRTDataset|OGRVRTDataSource|GDALTileIndexDataset|GDAL_WMS|GroundOverlay|NetworkLink|GDAL_WMTS|Table_of_Contents|(?:PHR_)?DIMAP_Document)\b|gdal_streamed_alg/i;

/** Whether `bytes`, the start of a file or all of it, name others that GDAL would open. */
export const saysOthers = (bytes: Uint8Array): boolean =>
  NAMES_OTHERS.test(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length).toString('latin1'));
