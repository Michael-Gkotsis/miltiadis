/**
 * The small files that tell GDAL what a map sheet is: the picture put together, its points and what of it is
 * see-through (M15-T06).
 *
 * @remarks
 * Owns: `sheetVrt`, `whiteVrt`, `clearerVrt` and the names of coordinate systems for GDAL (`crsOf`).
 * Does not own: running GDAL (`build-sheet.ts`), the fit behind the points (`@miltiadis/domain/georef`).
 * Runs in: every runtime of the builder. It only makes text.
 *
 * SECURITY: every path is escaped. Most are those that the application chose itself; the pieces of a cut sheet
 * keep the names that they came with.
 */
import type { SheetGrid } from '@miltiadis/domain';

/** A coordinate system in full, and which of its axes a column and a row of the picture follow. */
export interface Srs {
  readonly wkt: string;
  readonly axes: string;
}

/** A picture that is a part of a sheet, by where its upper left corner stands, in pixels. */
export interface SheetPart {
  readonly path: string;
  /** The one GDAL driver that may read it; null for a file that the builder wrote itself. */
  readonly driver: string | null;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Whether it has no transparency of its own on a sheet whose other parts have some. */
  readonly isOpaque?: boolean;
}

/** A place on the sheet, in pixels, with its place in a coordinate system. */
export interface TiePoint {
  readonly sheet: readonly [number, number];
  readonly ground: readonly [number, number];
}

const escaped = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const COLOURS = ['Red', 'Green', 'Blue', 'Alpha'] as const;

/**
 * How fast colours that are nearly white fade. The pixels at the edge of a letter are half white: with 1 they
 * would stay half there and pale, and with a large number they would stand as a light rim.
 */
const FADE = 4;

/** How `grid` is written for GDAL; `isSouth` for the zones of UTM south of the equator. */
export function crsOf({ id, utmZone }: SheetGrid, isSouth: boolean): string {
  const zone = String(utmZone ?? 0);
  const south = isSouth ? ' +south' : '';
  switch (id) {
    case 'wgs84-geo':
      // Longitude first, unlike the register.
      return '+proj=longlat +datum=WGS84 +no_defs';
    case 'wgs84-utm':
    case 'pack-frame':
      return `+proj=utm +zone=${zone}${south} +datum=WGS84 +units=m +no_defs`;
    // The shifts are those of `domain/src/geo/datum.ts`, so that GDAL does not choose others by the area.
    case 'ed50-utm':
      return `+proj=utm +zone=${zone}${south} +ellps=intl +towgs84=-87,-98,-121 +units=m +no_defs`;
    case 'ggrs87-tm87':
      return '+proj=tmerc +lat_0=0 +lon_0=24 +k=0.9996 +x_0=500000 +y_0=0 +ellps=GRS80 +towgs84=-199.87,74.79,246.62 +units=m +no_defs';
  }
}

const rect = (name: string, x: number, y: number, width: number, height: number): string =>
  `<${name} xOff="${String(x)}" yOff="${String(y)}" xSize="${String(width)}" ySize="${String(height)}"/>`;

/**
 * SECURITY: with its driver named, a part that is no picture but a text for GDAL cannot lead it to other files.
 */
const source = (path: string, band: number, driver: string | null = null): string =>
  `<SourceFilename relativeToVRT="0">${escaped(driver === null ? path : `vrt://${path}?if=${driver}`)}</SourceFilename><SourceBand>${String(band)}</SourceBand>`;

/** Where a sheet lies, as it stands in the file for GDAL. */
export type VrtPlace =
  | { readonly by: 'ties'; readonly crs: string; readonly ties: readonly TiePoint[] }
  | {
      readonly by: 'transform';
      readonly srs: Srs | null;
      readonly geoTransform: readonly number[];
    };

/** What `sheetVrt` puts together. */
export interface SheetVrt {
  readonly size: readonly [number, number];
  readonly parts: readonly SheetPart[];
  /** Whether the parts have a fourth band with their transparency. */
  readonly hasAlpha: boolean;
  /** One band of the size of the sheet that takes the place of that transparency; null for none. */
  readonly alphaPath: string | null;
  readonly place: VrtPlace | null;
}

const dataset = ([width, height]: readonly [number, number], content: string): string =>
  `<VRTDataset rasterXSize="${String(width)}" rasterYSize="${String(height)}">${content}</VRTDataset>`;

function placeText(place: VrtPlace | null): string {
  if (place === null) return '';
  if (place.by === 'transform') {
    const { srs, geoTransform } = place;
    const system =
      srs === null
        ? ''
        : `<SRS dataAxisToSRSAxisMapping="${escaped(srs.axes)}">${escaped(srs.wkt)}</SRS>`;
    return `${system}<GeoTransform>${geoTransform.join(',')}</GeoTransform>`;
  }
  const ties = place.ties.map(
    ({ sheet: [x, y], ground: [e, n] }, i) =>
      `<GCP Id="${String(i + 1)}" Pixel="${String(x)}" Line="${String(y)}" X="${String(e)}" Y="${String(n)}"/>`,
  );
  return `<GCPList Projection="${escaped(place.crs)}">${ties.join('')}</GCPList>`;
}

/** The sheet as one picture of red, green, blue and transparency when it has some. */
export function sheetVrt({ size, parts, hasAlpha, alphaPath, place }: SheetVrt): string {
  const count = hasAlpha || alphaPath !== null ? 4 : 3;
  const bands = COLOURS.slice(0, count).map((colour, i) => {
    const band = i + 1;
    const sources =
      band === 4 && alphaPath !== null
        ? `<SimpleSource>${source(alphaPath, 1)}</SimpleSource>`
        : parts
            .map(({ path, driver, x, y, width, height, isOpaque = false }) => {
              const place = `${rect('SrcRect', 0, 0, width, height)}${rect('DstRect', x, y, width, height)}`;
              // Every pixel of a part without transparency counts as 255 there.
              return band === 4 && isOpaque
                ? `<ComplexSource>${source(path, 1, driver)}${place}<ScaleOffset>255</ScaleOffset><ScaleRatio>0</ScaleRatio></ComplexSource>`
                : `<SimpleSource>${source(path, band, driver)}${place}</SimpleSource>`;
            })
            .join('');
    return `<VRTRasterBand dataType="Byte" band="${String(band)}"><ColorInterp>${colour}</ColorInterp>${sources}</VRTRasterBand>`;
  });
  return dataset(size, placeText(place) + bands.join(''));
}

/** One band that GDAL works out for each pixel from other ones, `sources`. */
const derived = (size: readonly [number, number], how: 'max' | 'min', sources: string): string =>
  dataset(
    size,
    `<VRTRasterBand dataType="Byte" band="1" subClass="VRTDerivedRasterBand"><PixelFunctionType>${how}</PixelFunctionType><SourceTransferType>Float32</SourceTransferType>${sources}</VRTRasterBand>`,
  );

/**
 * One band for the sheet in `path`: 0 where it is white, 255 where it has a colour, and in between near white.
 * It is the largest distance of the three colours from white, so a pure red stays whole.
 */
export function whiteVrt(path: string, size: readonly [number, number]): string {
  const distances = [1, 2, 3].map(
    (band) =>
      `<ComplexSource>${source(path, band)}<ScaleOffset>${String(255 * FADE)}</ScaleOffset><ScaleRatio>-${String(FADE)}</ScaleRatio></ComplexSource>`,
  );
  return derived(size, 'max', distances.join(''));
}

/** One band that is as clear as the clearer of the transparency of `path` and the band `other`. */
export const clearerVrt = (path: string, other: string, size: readonly [number, number]): string =>
  derived(
    size,
    'min',
    `<SimpleSource>${source(path, 4)}</SimpleSource><SimpleSource>${source(other, 1)}</SimpleSource>`,
  );
