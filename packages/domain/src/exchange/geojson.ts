/**
 * GeoJSON (RFC 7946), which QGIS and most map programs read (`docs/plans/map-finish.md` section 3).
 *
 * @remarks
 * Owns: reading features with their geometry, names and colours (the `stroke` and `fill` of simplestyle),
 * and writing drawings as features.
 * Does not own: decoding the JSON (`../formats/read-json.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * INVARIANT: a coordinate with at most eight decimals comes back exactly, although JSON gives it as a
 * binary fraction (the proof is in M4 plan 4.8).
 */
import { err, ok, type Result } from '../core/result.ts';
import { readJson } from '../formats/read-json.ts';
import { e8Of, formatE8 } from './degrees.ts';
import {
  createGatherer,
  EXCHANGE_MAX_BYTES,
  type ExchangeFault,
  type Gatherer,
  type MapFeature,
  type MapFeatures,
  type MapFeaturesToWrite,
  type PlaceE8,
} from './features.ts';
import { OWN_KEY, OWN_VERSION } from './own-fields.ts';

declare const TextEncoder: new () => { encode(text: string): Uint8Array };

type Fields = Readonly<Record<string, unknown>>;

const fieldsOf = (value: unknown): Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Fields) : {};

const listOf = (value: unknown): readonly unknown[] =>
  Array.isArray(value) ? (value as readonly unknown[]) : [];

function placeOf(value: unknown): PlaceE8 | null {
  const [lon, lat] = listOf(value);
  return typeof lon === 'number' && typeof lat === 'number'
    ? { latE8: e8Of(lat), lonE8: e8Of(lon) }
    : null;
}

const textOf = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';

function colourOf(value: unknown): string | null {
  const [, long, short] = /^#?(?:([0-9a-f]{6})|([0-9a-f]{3}))$/i.exec(textOf(value)) ?? [];
  if (long !== undefined) return `#${long.toLowerCase()}`;
  return short === undefined ? null : `#${short.toLowerCase().replace(/./g, '$&$&')}`;
}

type Look = Omit<MapFeature, 'shape' | 'points'>;

/** Adds a geometry; one inside a collection has the look of the whole. */
function addGeometry(gatherer: Gatherer, value: unknown, look: Look): void {
  const { type, coordinates, geometries } = fieldsOf(value);
  const line = (list: unknown): readonly (PlaceE8 | null)[] => listOf(list).map(placeOf);
  const area = (rings: unknown): void => {
    const [outer, ...holes] = listOf(rings);
    gatherer.add('area', line(outer), look);
    if (holes.length > 0) gatherer.noteHole();
  };
  switch (type) {
    case 'Point':
      gatherer.add('point', [placeOf(coordinates)], look);
      return;
    case 'MultiPoint':
      for (const place of line(coordinates)) gatherer.add('point', [place], look);
      return;
    case 'LineString':
      gatherer.add('line', line(coordinates), look);
      return;
    case 'MultiLineString':
      for (const part of listOf(coordinates)) gatherer.add('line', line(part), look);
      return;
    case 'Polygon':
      area(coordinates);
      return;
    case 'MultiPolygon':
      listOf(coordinates).forEach(area);
      return;
    case 'GeometryCollection':
      // One level: a collection in a collection is not to be written, says the RFC.
      for (const part of listOf(geometries)) {
        if (fieldsOf(part)['type'] !== 'GeometryCollection') addGeometry(gatherer, part, look);
      }
      return;
    default:
      gatherer.leaveOut(look.name, 'no-place');
  }
}

function lookOf(properties: Fields): Look {
  const own = fieldsOf(properties[OWN_KEY]);
  const { v, ...fields } = own;
  return {
    name: textOf(properties['name'] ?? properties['title']),
    note: textOf(properties['description'] ?? properties['desc']),
    stroke: colourOf(properties['stroke'] ?? properties['marker-color']),
    fill: colourOf(properties['fill']),
    own: v === OWN_VERSION ? fields : null,
  };
}

/** Whether the file names no system, or WGS 84 with the longitude first. */
function isWgs84(crs: unknown): boolean {
  if (crs === undefined || crs === null) return true;
  const name = textOf(fieldsOf(fieldsOf(crs)['properties'])['name']);
  return /(?:CRS84|EPSG:(?:[\d.]*:)?4326)$/i.test(name);
}

const GEOMETRY = /^(?:(?:Multi)?(?:Point|LineString|Polygon)|GeometryCollection)$/;

/** What the GeoJSON file in `bytes` holds. */
export function readGeoJson(bytes: Uint8Array): Result<MapFeatures, ExchangeFault> {
  const read = readJson(bytes, EXCHANGE_MAX_BYTES);
  if (!read.ok) {
    const faults = {
      'too-large': 'too-large',
      'not-utf8': 'encoding',
      'not-json': 'damaged',
    } as const;
    return err(faults[read.error]);
  }
  const root = fieldsOf(read.value);
  const type = textOf(root['type']);
  const isGeometry = GEOMETRY.test(type);
  if (!isGeometry && type !== 'Feature' && type !== 'FeatureCollection') {
    return err('not-this-format');
  }
  if (!isWgs84(root['crs'])) return err('other-system');
  const gatherer = createGatherer();
  if (isGeometry) addGeometry(gatherer, root, lookOf({}));
  for (const feature of type === 'Feature' ? [root] : listOf(root['features'])) {
    const { geometry, properties } = fieldsOf(feature);
    addGeometry(gatherer, geometry, lookOf(fieldsOf(properties)));
  }
  const result = gatherer.result();
  return result === null ? err('too-large') : ok(result);
}

/** Whether the corners go round against the clock, as the RFC wants the outside of an area. */
function isAntiClockwise(points: readonly PlaceE8[]): boolean {
  let twice = 0;
  const [origin] = points;
  if (origin === undefined) return true;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length] ?? a;
    // From the first corner, so that the products keep their digits.
    twice +=
      (a.lonE8 - origin.lonE8) * (b.latE8 - origin.latE8) -
      (b.lonE8 - origin.lonE8) * (a.latE8 - origin.latE8);
  });
  return twice >= 0;
}

function coordinates({ shape, points }: MapFeature): string {
  const place = ({ latE8, lonE8 }: PlaceE8): string => `[${formatE8(lonE8)},${formatE8(latE8)}]`;
  const [first] = points;
  if (shape === 'point') return first === undefined ? '[]' : place(first);
  if (shape === 'line') return `[${points.map(place).join(',')}]`;
  const ring = isAntiClockwise(points) ? points : points.toReversed();
  return `[[${[...ring, ...ring.slice(0, 1)].map(place).join(',')}]]`;
}

const TYPES = { point: 'Point', line: 'LineString', area: 'Polygon' } as const;

function featureText(feature: MapFeature): string {
  const { shape, name, note, stroke, fill, own } = feature;
  const properties = JSON.stringify({
    name,
    ...(note === '' ? {} : { description: note }),
    ...(stroke === null ? {} : { [shape === 'point' ? 'marker-color' : 'stroke']: stroke }),
    ...(fill === null ? {} : { fill }),
    ...(own === null ? {} : { [OWN_KEY]: { v: OWN_VERSION, ...own } }),
  });
  const geometry = `{"type":"${TYPES[shape]}","coordinates":${coordinates(feature)}}`;
  return `{"type":"Feature","properties":${properties},"geometry":${geometry}}`;
}

/** The bytes of a GeoJSON file with `features`, one on each line. */
export function writeGeoJson({ title, marking, features }: MapFeaturesToWrite): Uint8Array {
  const head = [
    '"type": "FeatureCollection"',
    `"name": ${JSON.stringify(title.toWellFormed())}`,
    ...(marking === '' ? [] : [`"marking": ${JSON.stringify(marking.toWellFormed())}`]),
  ];
  const list = features.map((feature) => `    ${featureText(feature)}`).join(',\n');
  const text = `{\n  ${head.join(',\n  ')},\n  "features": [\n${list}\n  ]\n}\n`;
  return new TextEncoder().encode(text);
}
