/**
 * GPX 1.1, the format of navigation devices (`docs/plans/map-finish.md` section 3).
 *
 * @remarks
 * Owns: reading way points, routes and tracks, and writing drawings as them.
 * Does not own: the XML (`xml.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * GPX has no areas: one is written as a closed track, and is an area again only for this application.
 */
import { err, ok, type Result } from '../core/result.ts';
import { formatE8, parseE8 } from './degrees.ts';
import {
  createGatherer,
  type ExchangeFault,
  type MapFeature,
  type MapFeatures,
  type MapFeaturesToWrite,
  type PlaceE8,
} from './features.ts';
import { ownFields, ownText } from './own-fields.ts';
import { escaped, xmlFile } from './write-xml.ts';
import { readXml } from './xml.ts';

const NAMESPACE = 'urn:x-miltiadis:drawing:1';
/** Beside the fields of the drawing: that the closed track is an area. */
const AREA = 'area';
const ITEMS: ReadonlySet<string> = new Set(['wpt', 'rte', 'trk']);

interface Item {
  name: string;
  description: string;
  comment: string;
  /** One list for each segment of a track. */
  readonly parts: (PlaceE8 | null)[][];
  readonly own: Map<string, string>;
  isArea: boolean;
}

/** What the GPX file in `bytes` holds. */
export function readGpx(bytes: Uint8Array): Result<MapFeatures, ExchangeFault> {
  const gatherer = createGatherer();
  const path: string[] = [];
  let item: Item | null = null;
  /** The outermost element, once it was heard. */
  const root: string[] = [];
  let text = '';
  let field = '';

  const read = readXml(bytes, {
    open(name, attributes) {
      if (path.length === 0) root.push(name);
      const place = (): PlaceE8 | null => {
        const latE8 = parseE8((attributes.get('lat') ?? '').trim());
        const lonE8 = parseE8((attributes.get('lon') ?? '').trim());
        return latE8 === null || lonE8 === null ? null : { latE8, lonE8 };
      };
      if (ITEMS.has(name) && path.length === 1) {
        const parts = name === 'trk' ? [] : [name === 'wpt' ? [place()] : []];
        item = { name: '', description: '', comment: '', parts, own: new Map(), isArea: false };
      } else if (name === 'trkseg') item?.parts.push([]);
      else if (name === 'rtept' || name === 'trkpt') item?.parts.at(-1)?.push(place());
      else if (name === 'drawing' && item !== null) {
        item.isArea = attributes.get(AREA) === '1';
      } else if (name === 'field') field = attributes.get('name') ?? '';
      path.push(name);
      text = '';
    },
    text(more) {
      text = more;
    },
    close(name) {
      path.pop();
      if (item === null) return;
      const value = text.trim();
      text = '';
      if (name === 'field') item.own.set(field, value);
      // Not the name of a point of a route.
      if (path.length === 2) {
        if (name === 'name') item.name = value;
        if (name === 'desc') item.description = value;
        if (name === 'cmt') item.comment = value;
      }
      if (path.length !== 1 || !ITEMS.has(name)) return;
      const { parts, own, isArea, description, comment } = item;
      const shape = name === 'wpt' ? 'point' : isArea ? 'area' : 'line';
      const look = { name: item.name, note: description === '' ? comment : description };
      for (const places of parts.length === 0 ? [[]] : parts) {
        gatherer.add(shape, places, { ...look, stroke: null, fill: null, own: ownFields(own) });
      }
      item = null;
    },
  });
  if (!read.ok) return read;
  if (root[0] !== 'gpx') return err('not-this-format');
  const result = gatherer.result();
  return result === null ? err('too-large') : ok(result);
}

const at = ({ latE8, lonE8 }: PlaceE8): string =>
  `lat="${formatE8(latE8)}" lon="${formatE8(lonE8)}"`;

function element({ shape, points, name, note, own }: MapFeature): string[] {
  const texts = [...ownText(own)];
  const about = [
    `  <name>${escaped(name)}</name>`,
    ...(note === '' ? [] : [`  <desc>${escaped(note)}</desc>`]),
    ...(texts.length === 0
      ? []
      : [
          '  <extensions>',
          `    <md:drawing${shape === 'area' ? ` ${AREA}="1"` : ''}>`,
          ...texts.map(
            ([key, value]) => `      <md:field name="${escaped(key)}">${escaped(value)}</md:field>`,
          ),
          '    </md:drawing>',
          '  </extensions>',
        ]),
  ];
  const [first] = points;
  if (first === undefined) return [];
  if (shape === 'point') return [`<wpt ${at(first)}>`, ...about, '</wpt>'];
  const places = shape === 'area' ? [...points, first] : points;
  return [
    '<trk>',
    ...about,
    '  <trkseg>',
    ...places.map((place) => `    <trkpt ${at(place)}/>`),
    '  </trkseg>',
    '</trk>',
  ];
}

/** The bytes of a GPX file with `features`: way points first, as the format wants, then tracks. */
export function writeGpx({ title, marking, features }: MapFeaturesToWrite): Uint8Array {
  const ordered = [
    ...features.filter(({ shape }) => shape === 'point'),
    ...features.filter(({ shape }) => shape !== 'point'),
  ];
  return xmlFile([
    `<gpx version="1.1" creator="Miltiadis" xmlns="http://www.topografix.com/GPX/1/1" xmlns:md="${NAMESPACE}">`,
    '  <metadata>',
    `    <name>${escaped(title)}</name>`,
    ...(marking === '' ? [] : [`    <desc>${escaped(marking)}</desc>`]),
    '  </metadata>',
    ...ordered.flatMap(element).map((line) => `  ${line}`),
    '</gpx>',
  ]);
}
