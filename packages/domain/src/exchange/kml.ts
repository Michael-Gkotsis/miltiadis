/**
 * KML 2.2, the format of Google Earth (`docs/plans/map-finish.md` section 3).
 *
 * @remarks
 * Owns: reading placemarks with their names, colours and geometry, saying what else the file holds, and
 * writing drawings as placemarks.
 * Does not own: the XML (`xml.ts`), or unpacking a KMZ (main, through the guarded zip reader).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Heights and times are left out: a drawing lies on the ground.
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

interface Look {
  stroke: string | null;
  fill: string | null;
}

interface Shape {
  readonly shape: MapFeature['shape'];
  readonly places: readonly (PlaceE8 | null)[];
}

/** What is known of the placemark or the overlay that is open. */
interface Item {
  name: string;
  note: string;
  styleUrl: string;
  readonly look: Look;
  readonly shapes: Shape[];
  readonly own: Map<string, string>;
  hasModel: boolean;
}

const LEFT_OUT = new Map([
  ['GroundOverlay', 'picture'],
  ['ScreenOverlay', 'picture'],
  ['PhotoOverlay', 'picture'],
  ['NetworkLink', 'link'],
] as const);

const newItem = (): Item => ({
  name: '',
  note: '',
  styleUrl: '',
  look: { stroke: null, fill: null },
  shapes: [],
  own: new Map(),
  hasModel: false,
});

/** `aabbggrr` as `#rrggbb`; null for another text. */
function colourOf(text: string): string | null {
  const [, blue, green, red] =
    /^#?[0-9a-f]{2}([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(text) ?? [];
  return blue === undefined ? null : `#${red ?? ''}${green ?? ''}${blue}`.toLowerCase();
}

/** Longitude, latitude and perhaps a height, between `separator`s. */
function placeOf(tuple: string, separator: string): PlaceE8 | null {
  const [lon = '', lat = ''] = tuple.split(separator);
  const lonE8 = parseE8(lon.trim());
  const latE8 = parseE8(lat.trim());
  return lonE8 === null || latE8 === null ? null : { latE8, lonE8 };
}

/** Some programs put blanks round the commas: a piece that starts or follows with one goes on. */
function placesOf(text: string): readonly (PlaceE8 | null)[] {
  const tuples: string[] = [];
  let isOpen = false;
  for (const piece of text.split(/\s+/)) {
    if (piece === '') continue;
    const before = isOpen || piece.startsWith(',') ? tuples.pop() : undefined;
    tuples.push((before ?? '') + piece);
    isOpen = piece.endsWith(',');
  }
  return tuples.map((tuple) => placeOf(tuple, ','));
}

/** What the KML file in `bytes` holds. */
export function readKml(bytes: Uint8Array): Result<MapFeatures, ExchangeFault> {
  const gatherer = createGatherer();
  const styles = new Map<string, Look>();
  /** The style that a style map gives for "not under the pointer". */
  const maps = new Map<string, string>();
  const items: Item[] = [];
  const path: string[] = [];
  let item: Item | null = null;
  let style: Look | null = null;
  let map: { readonly id: string; key: string } | null = null;
  let data = '';
  let text = '';
  let track: (PlaceE8 | null)[] = [];
  /** The outermost element, once it was heard. */
  const root: string[] = [];

  const finish = (name: string): void => {
    if (item === null) return;
    const why = LEFT_OUT.get(name as 'NetworkLink');
    if (why !== undefined) gatherer.leaveOut(item.name, why);
    else items.push(item);
    item = null;
  };

  /** The end of an element with nothing but text in it. */
  function take(name: string, value: string): void {
    const parent = path.at(-1) ?? '';
    if (name === 'color' && style !== null) {
      if (parent === 'LineStyle') style.stroke = colourOf(value);
      if (parent === 'PolyStyle') style.fill = colourOf(value);
      return;
    }
    if (map !== null) {
      if (name === 'key') map.key = value;
      if (name === 'styleUrl' && map.key === 'normal') maps.set(map.id, value);
      return;
    }
    if (item === null) return;
    const isOfItem = parent === 'Placemark' || LEFT_OUT.has(parent as 'NetworkLink');
    if (isOfItem && name === 'name') item.name = value;
    else if (isOfItem && name === 'description') item.note = value;
    else if (isOfItem && name === 'styleUrl') item.styleUrl = value;
    else if (parent === 'Data' && name === 'value') item.own.set(data, value);
    else if (name === 'coord') track.push(placeOf(value.replace(/\s+/g, ' '), ' '));
    else if (name === 'coordinates') {
      if (parent === 'Point') item.shapes.push({ shape: 'point', places: placesOf(value) });
      else if (parent === 'LineString')
        item.shapes.push({ shape: 'line', places: placesOf(value) });
      else if (parent === 'LinearRing' && path.at(-2) === 'innerBoundaryIs') gatherer.noteHole();
      else if (parent === 'LinearRing')
        item.shapes.push({ shape: 'area', places: placesOf(value) });
    }
  }

  const read = readXml(bytes, {
    open(name, attributes) {
      if (path.length === 0) root.push(name);
      if (name === 'Placemark' || LEFT_OUT.has(name as 'NetworkLink')) item = newItem();
      else if (name === 'Style') {
        // A style of a placemark is its own; any other has an id by which placemarks name it.
        style = item?.look ?? { stroke: null, fill: null };
        const id = attributes.get('id');
        if (item === null && id !== undefined) styles.set(id, style);
      } else if (name === 'StyleMap') map = { id: attributes.get('id') ?? '', key: '' };
      else if (name === 'Data') data = attributes.get('name') ?? '';
      else if (name === 'Track') track = [];
      else if (name === 'Model' && item !== null) item.hasModel = true;
      path.push(name);
      text = '';
    },
    text(more) {
      text = more;
    },
    close(name) {
      path.pop();
      take(name, text.trim());
      text = '';
      if (name === 'Style') style = null;
      else if (name === 'StyleMap') map = null;
      else if (name === 'Track') item?.shapes.push({ shape: 'line', places: track });
      else if (name === 'Placemark' || LEFT_OUT.has(name as 'NetworkLink')) finish(name);
    },
  });
  if (!read.ok) return read;
  if (root[0] !== 'kml') return err('not-this-format');

  // Last, because a style may stand after the placemark that names it.
  for (const { name, note, styleUrl, look, shapes, own, hasModel } of items) {
    const id = styleUrl.replace(/^.*#/, '');
    const named = styles.get((maps.get(id) ?? id).replace(/^.*#/, ''));
    const all = {
      name,
      note,
      stroke: look.stroke ?? named?.stroke ?? null,
      fill: look.fill ?? named?.fill ?? null,
      own: ownFields(own),
    };
    for (const { shape, places } of shapes) gatherer.add(shape, places, all);
    if (shapes.length === 0) gatherer.leaveOut(name, hasModel ? 'model' : 'no-place');
  }
  const result = gatherer.result();
  return result === null ? err('too-large') : ok(result);
}

const kmlColour = (colour: string, alpha: string): string =>
  `${alpha}${colour.slice(5, 7)}${colour.slice(3, 5)}${colour.slice(1, 3)}`;

function geometry({ shape, points }: MapFeature): string[] {
  const text = (places: readonly PlaceE8[]): string =>
    places.map(({ latE8, lonE8 }) => `${formatE8(lonE8)},${formatE8(latE8)}`).join(' ');
  if (shape === 'point')
    return ['<Point>', `  <coordinates>${text(points)}</coordinates>`, '</Point>'];
  if (shape === 'line') {
    return [
      '<LineString>',
      '  <tessellate>1</tessellate>',
      `  <coordinates>${text(points)}</coordinates>`,
      '</LineString>',
    ];
  }
  return [
    '<Polygon>',
    '  <tessellate>1</tessellate>',
    `  <outerBoundaryIs><LinearRing><coordinates>${text([...points, ...points.slice(0, 1)])}</coordinates></LinearRing></outerBoundaryIs>`,
    '</Polygon>',
  ];
}

function placemark(feature: MapFeature): string[] {
  const { name, note, stroke, fill, own } = feature;
  const style = [
    ...(stroke === null
      ? []
      : [`  <LineStyle><color>${kmlColour(stroke, 'ff')}</color><width>3</width></LineStyle>`]),
    ...(fill === null
      ? feature.shape === 'area'
        ? ['  <PolyStyle><fill>0</fill></PolyStyle>']
        : []
      : [`  <PolyStyle><color>${kmlColour(fill, '40')}</color></PolyStyle>`]),
  ];
  const data = [...ownText(own)].map(
    ([key, value]) => `  <Data name="${escaped(key)}"><value>${escaped(value)}</value></Data>`,
  );
  const inner = [
    `<name>${escaped(name)}</name>`,
    ...(note === '' ? [] : [`<description>${escaped(note)}</description>`]),
    ...(style.length === 0 ? [] : ['<Style>', ...style, '</Style>']),
    ...(data.length === 0 ? [] : ['<ExtendedData>', ...data, '</ExtendedData>']),
    ...geometry(feature),
  ];
  return ['<Placemark>', ...inner.map((line) => `  ${line}`), '</Placemark>'];
}

/** The bytes of a KML file with `features`, one placemark for each. */
export function writeKml({ title, marking, features }: MapFeaturesToWrite): Uint8Array {
  return xmlFile([
    '<kml xmlns="http://www.opengis.net/kml/2.2">',
    '  <Document>',
    `    <name>${escaped(title)}</name>`,
    ...(marking === '' ? [] : [`    <description>${escaped(marking)}</description>`]),
    ...features.flatMap(placemark).map((line) => `    ${line}`),
    '  </Document>',
    '</kml>',
  ]);
}
