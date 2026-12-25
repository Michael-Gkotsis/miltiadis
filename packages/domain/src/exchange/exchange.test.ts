import { expect, test } from 'vitest';
import { seededInts } from '../testing/index.ts';
import { formatE8, parseE8 } from './degrees.ts';
import {
  readGeoJson,
  readGpx,
  readKml,
  readMapFile,
  writeGeoJson,
  writeGpx,
  writeKml,
  type MapFeature,
  type MapFeatures,
} from './index.ts';

/** `TextEncoder` is in every runtime, but not in the library `domain` compiles with. */
declare const TextEncoder: new () => { encode(text: string): Uint8Array };

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

/** One line for each feature, and what was left out. */
const told = ({ features, leftOut }: MapFeatures): readonly string[] => [
  ...features.map(({ shape, points, name, note, stroke, fill }) =>
    [
      shape,
      name,
      note,
      stroke,
      fill,
      points.map(({ latE8, lonE8 }) => `${formatE8(latE8)} ${formatE8(lonE8)}`).join(', '),
    ].join('|'),
  ),
  ...leftOut.map(({ name, why }) => `left out: ${name}, ${why}`),
];

test(
  'drawings come back from each format with every digit, their names, colours and own fields',
  { tags: ['format'] },
  () => {
    const random = seededInts(7);
    const least = { point: 1, line: 2, area: 3 } as const;
    const features = Array.from({ length: 120 }, (_, i): MapFeature => {
      const shape = (['point', 'line', 'area'] as const)[i % 3] ?? 'point';
      const count = shape === 'point' ? 1 : least[shape] + random.below(5);
      return {
        shape,
        points: Array.from({ length: count }, () => ({
          latE8: random.below(2_000_000_000) * 9 - 9_000_000_000,
          lonE8: random.below(2_000_000_000) * 18 - 18_000_000_000,
        })),
        name: ['Γέφυρα & "ford" <1>', 'a]]>b', '', "it's"][i % 4] ?? '',
        note: i % 5 === 0 ? 'two\nlines' : '',
        stroke: i % 2 === 0 ? '#1a3f9a' : null,
        fill: shape === 'area' && i % 4 === 0 ? '#c0182a' : null,
        own: i % 3 === 1 ? { kind: 'route', widthMm: 1500, tags: ['a<b', 'é'], at: null } : null,
      };
    });
    const file = { title: 'Ridge & river', marking: 'EXERCISE <1>', features };
    /** An area may start and turn as the format wants, so its corners are compared as a set. */
    const plain = (list: readonly MapFeature[]): readonly unknown[] =>
      list.map(({ points, ...feature }) => {
        const places = points.map(({ latE8, lonE8 }) => `${String(latE8)} ${String(lonE8)}`);
        return {
          ...feature,
          places: feature.shape === 'area' ? places.sort((a, b) => (a < b ? -1 : 1)) : places,
        };
      });
    const back = { geojson: readGeoJson(writeGeoJson(file)), kml: readKml(writeKml(file)) };
    for (const [format, read] of Object.entries(back)) {
      expect.soft(read.ok && plain(read.value.features), format).toEqual(plain(features));
    }
    // The start tells what a file is.
    for (const written of [writeGeoJson(file), writeKml(file), writeGpx(file)]) {
      const marked = Uint8Array.from([0xef, 0xbb, 0xbf, ...written]);
      for (const each of [written, marked]) {
        const read = readMapFile(each);
        expect.soft(read.ok && read.value.features.length).toBe(features.length);
      }
    }
    const gpx = readGpx(writeGpx(file));
    // GPX has no colours, puts points first, and has an area only among the fields of a drawing.
    const inOrder = [
      ...features.filter(({ shape }) => shape === 'point'),
      ...features.filter(({ shape }) => shape !== 'point'),
    ].map((feature) => ({ ...feature, stroke: null, fill: null }));
    expect(gpx.ok && gpx.value.features.map(({ name, note, own }) => [name, note, own])).toEqual(
      inOrder.map(({ name, note, own }) => [name, note, own]),
    );
    expect(gpx.ok && gpx.value.features[0]).toEqual(inOrder[0]);
  },
);

test(
  'blanks round the commas of a KML file join, however many they are',
  { tags: ['format'] },
  () => {
    const kml = (list: string): Uint8Array =>
      new TextEncoder().encode(
        `<kml><Placemark><LineString><coordinates>${list}</coordinates></LineString></Placemark></kml>`,
      );
    const read = readKml(kml(` 21 , 40,0\n22,\t41 ${' '.repeat(500_000)} 23 ,42 `));
    expect(read.ok && read.value.features[0]?.points.map(({ lonE8 }) => lonE8)).toEqual([
      2_100_000_000, 2_200_000_000, 2_300_000_000,
    ]);
  },
);

test('degrees are read digit by digit', { tags: ['format'] }, () => {
  const cases = ['40.123456785', '-0.000000015', '+7', '7.', '-0', '1e-7', '1,5', '', 'NaN', '0x1'];
  expect(cases.map(parseE8)).toEqual([4_012_345_679, -2, 7e8, 7e8, 0, 10, null, null, null, null]);
  expect([formatE8(-2), formatE8(4_012_345_679)]).toEqual(['-0.00000002', '40.12345679']);
});

test(
  'a KML file of another program gives its lines, areas and points',
  { tags: ['format'] },
  () => {
    const read = readKml(
      bytes(`<?xml version="1.0" encoding="UTF-8"?>
<!-- made elsewhere -->
<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2"><Document>
<name>Weekend</name>
<StyleMap id="m"><Pair><key>normal</key><styleUrl>#red</styleUrl></Pair>
<Pair><key>highlight</key><styleUrl>#blue</styleUrl></Pair></StyleMap>
<Folder><name>Ways</name>
<Placemark><name>Way up</name><description><![CDATA[<b>steep</b>]]></description><styleUrl>#m</styleUrl>
<LineString><coordinates>
 21.5,40.25,900 21.5,40.25,901
 21.6, 40.35, 950
</coordinates></LineString></Placemark>
<Placemark><name>Camp &#38; spring</name><Style><LineStyle><color>ff8ac34c</color></LineStyle></Style>
<MultiGeometry><Point><coordinates>21,40</coordinates></Point>
<Polygon><outerBoundaryIs><LinearRing><coordinates>21,40 22,40 22,41 21,40</coordinates></LinearRing></outerBoundaryIs>
<innerBoundaryIs><LinearRing><coordinates>21.5,40 21.6,40 21.6,40.1 21.5,40</coordinates></LinearRing></innerBoundaryIs>
</Polygon></MultiGeometry></Placemark>
<Placemark><name>Walked</name><gx:Track><when>2026-01-01T00:00:00Z</when>
<gx:coord>21 40 5</gx:coord><gx:coord>21.1 40 5</gx:coord></gx:Track></Placemark></Folder>
<GroundOverlay><name>Photo</name></GroundOverlay>
<Placemark><name>Nowhere</name></Placemark>
<Placemark><name>Beyond</name><Point><coordinates>21,95</coordinates></Point></Placemark>
<Style id="red"><LineStyle><color>ff0000ff</color></LineStyle><PolyStyle><color>40ff0000</color></PolyStyle></Style>
</Document></kml>`),
    );
    expect(read.ok && read.value.hasHoles).toBe(true);
    expect(read.ok && told(read.value)).toEqual([
      'line|Way up|<b>steep</b>|#ff0000|#0000ff|40.25000000 21.50000000, 40.35000000 21.60000000',
      'point|Camp & spring||#4cc38a||40.00000000 21.00000000',
      'area|Camp & spring||#4cc38a||40.00000000 21.00000000, 40.00000000 22.00000000, 41.00000000 22.00000000',
      'line|Walked||||40.00000000 21.00000000, 40.00000000 21.10000000',
      'left out: Photo, picture',
      'left out: Nowhere, no-place',
      'left out: Beyond, no-place',
    ]);
  },
);

test('GPX and GeoJSON of other programs give what they draw', { tags: ['format'] }, () => {
  const gpx = readGpx(
    bytes(`<gpx xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>Device</name></metadata>
<wpt lat="40.5" lon="21.5"><ele>12</ele><name>Hut</name><cmt>shut in winter</cmt></wpt>
<rte><name>Plan</name><rtept lat="40" lon="21"><name>Start</name></rtept><rtept lat="40.1" lon="21"/></rte>
<trk><name>Walk</name><trkseg><trkpt lat="1" lon="1"/><trkpt lat="1" lon="2"/></trkseg>
<trkseg><trkpt lat="1" lon="3"/></trkseg></trk></gpx>`),
  );
  expect(gpx.ok && told(gpx.value)).toEqual([
    'point|Hut|shut in winter|||40.50000000 21.50000000',
    'line|Plan||||40.00000000 21.00000000, 40.10000000 21.00000000',
    'line|Walk||||1.00000000 1.00000000, 1.00000000 2.00000000',
    'left out: Walk, no-place',
  ]);
  const geojson = readGeoJson(
    bytes(
      JSON.stringify({
        type: 'FeatureCollection',
        crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::4326' } },
        features: [
          {
            type: 'Feature',
            properties: { name: 12, stroke: '#F00' },
            geometry: {
              type: 'MultiLineString',
              coordinates: [
                [
                  [21, 40, 5],
                  [21.1, 40],
                ],
                [[1, 1]],
              ],
            },
          },
          { type: 'Feature', properties: null, geometry: null },
        ],
      }),
    ),
  );
  expect(geojson.ok && told(geojson.value)).toEqual([
    'line|12||#ff0000||40.00000000 21.00000000, 40.00000000 21.10000000',
    'left out: 12, no-place',
    'left out: , no-place',
  ]);
});

test(
  'a file that is hostile, damaged or of another kind is refused by name',
  { tags: ['security'] },
  () => {
    const kml = (inner: string): string => `<kml>${inner}</kml>`;
    const refused: Readonly<Record<string, string>> = {
      '<!DOCTYPE kml [<!ENTITY a "aaaa">]><kml>&a;</kml>': 'doctype',
      [kml('<!ENTITY a "b">')]: 'doctype',
      [kml('&a;')]: 'damaged',
      [kml('&#0;')]: 'damaged',
      [kml('&#xD800;')]: 'damaged',
      [kml('a & b')]: 'damaged',
      [kml('<a></b>')]: 'damaged',
      [kml('<a x=1/>')]: 'damaged',
      [`${kml('')}<kml/>`]: 'damaged',
      '<kml>': 'damaged',
      '': 'damaged',
      '<?xml version="1.0" encoding="UTF-16"?><kml/>': 'encoding',
      [kml('<a>'.repeat(80) + '</a>'.repeat(80))]: 'too-large',
      [kml('<Placemark/>'.repeat(5002))]: 'too-large',
      '<gpx/>': 'not-this-format',
    };
    for (const [text, fault] of Object.entries(refused)) {
      const read = readKml(bytes(text));
      expect.soft(read.ok ? 'read' : read.error, text.slice(0, 60)).toBe(fault);
    }
    const crs = { type: 'name', properties: { name: 'EPSG:2100' } };
    const json: readonly (readonly [unknown, string])[] = [
      [{ type: 'FeatureCollection', crs, features: [] }, 'other-system'],
      [{ type: 'Topology' }, 'not-this-format'],
      [[], 'not-this-format'],
    ];
    for (const [value, fault] of json) {
      const read = readGeoJson(bytes(JSON.stringify(value)));
      expect.soft(read.ok ? 'read' : read.error).toBe(fault);
    }
  },
);
