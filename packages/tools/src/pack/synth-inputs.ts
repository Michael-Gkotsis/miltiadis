/**
 * `pack synth-inputs`: the synthetic inputs of the fixture pack, made from code and a seed (M1 plan
 * 10, STD-TEST-12).
 *
 * @remarks
 * Owns: the surface, the features and their fictional names, the landmarks and the build configuration
 * of `fixture-tiny`.
 * Does not own: building the pack (`pipeline.ts`) or committing it (`golden-update.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * Everything here is made up: no height, road or name is that of a real place, although the pack lies at
 * real coordinates, on both sides of 24 degrees east.
 *
 * The inputs are `dem.bin` with `dem.hdr` (an ENVI raster of 2 m cells in UTM zone 34), `osm.geojson`
 * (features tagged as OpenStreetMap tags them), `pack.json` (the build configuration) and
 * `landmarks.json` (places whose position is fixed by construction, for tests of the application). The
 * seed moves the buildings only; surface, lines and landmarks are the same for every seed.
 *
 * UNITS: `x` and `y` are metres east and north of the south-west corner of the frame of the pack.
 *
 * DETERMINISM: `det-math`, `seededInts` and a fixed order of writing. Test: `fixture-pack.golden.test.ts`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  geodesicDirect,
  geodeticFromGridMm,
  GeoStatus,
  InvariantError,
  mgrsFromGeodetic,
  mgrsToText,
  packFrameOf,
  trueBearingFromDegrees,
  type Geodetic,
  type PackManifest,
} from '@miltiadis/domain';
import { exp } from '@miltiadis/domain/det-math';
import { seededInts, type SeededInts } from '@miltiadis/domain/testing';
import type { PackBuildConfig } from './config.ts';
import { stableJson } from './stable-json.ts';

/** The frame that the extent of the configuration snaps to: 4,096 m square in zone 34. */
const FRAME: PackManifest['frame'] = {
  utmZone: 34,
  hemisphere: 'N',
  originEastingM: 761_344,
  originNorthingM: 4_208_128,
  widthM: 4096,
  heightM: 4096,
};

const EXTENT = { minLon: 23.978, minLat: 37.984, maxLon: 24.022, maxLat: 38.018 };

const CELL_M = 2;

/** The flat water in the south-west corner, in metres of height. */
const LAKE_M = 62;

/** The two hills: centre, height and radius, in metres. */
const HILLS = [
  { x: 2900, y: 2700, heightM: 180, sigmaM: 450 },
  { x: 1200, y: 3000, heightM: 110, sigmaM: 350 },
] as const;

/** The plane under the hills: its height at the corner and its rise per metre. */
const PLANE = { cornerM: 40, east: 0.03, north: 0.025 } as const;

/** The height of the surface: a plane and two smooth hills, flat where the lake lies. */
export function surfaceHeight(x: number, y: number): number {
  let height = PLANE.cornerM + PLANE.east * x + PLANE.north * y;
  for (const hill of HILLS) {
    const dx = x - hill.x;
    const dy = y - hill.y;
    height += hill.heightM * exp(-(dx * dx + dy * dy) / (2 * hill.sigmaM * hill.sigmaM));
  }
  return Math.max(LAKE_M, height);
}

/** A position in metres of the frame as WGS 84, to about a millimetre. */
function position(x: number, y: number): Geodetic {
  const at = new Float64Array(2);
  const status = geodeticFromGridMm(
    packFrameOf({ frame: FRAME }),
    Math.round(x * 1000),
    Math.round(y * 1000),
    at,
  );
  if (status !== GeoStatus.Ok) throw new InvariantError('pack.synth-position');
  return { latDeg: at[0] ?? 0, lonDeg: at[1] ?? 0 };
}

const lonLat = ({ latDeg, lonDeg }: Geodetic): [number, number] => [
  Math.round(lonDeg * 1e8) / 1e8,
  Math.round(latDeg * 1e8) / 1e8,
];

/** A point of the frame in the order of GeoJSON. */
const point = (x: number, y: number): [number, number] => lonLat(position(x, y));

type Tags = Readonly<Record<string, string | number>>;

interface Feature {
  readonly type: 'Feature';
  readonly properties: Tags;
  readonly geometry: { readonly type: string; readonly coordinates: unknown };
}

const feature = (properties: Tags, type: string, coordinates: unknown): Feature => ({
  type: 'Feature',
  properties,
  geometry: { type, coordinates },
});

type Pairs = readonly (readonly [number, number])[];

const line = (tags: Tags, points: Pairs): Feature =>
  feature(
    tags,
    'LineString',
    points.map(([x, y]) => point(x, y)),
  );

const area = (tags: Tags, points: Pairs): Feature =>
  feature(tags, 'Polygon', [[...points, ...points.slice(0, 1)].map(([x, y]) => point(x, y))]);

/** The three names of a place: the Greek one is its name, the Latin one its English name. */
const names = (greek: string, latin: string): Tags => ({
  name: greek,
  'name:el': greek,
  'name:en': latin,
});

const road = (highway: string, points: Pairs, tags: Tags = {}): Feature =>
  line({ highway, ...tags }, points);

/** The road lattice, two streams, the water and the land cover. */
function terrainFeatures(): Feature[] {
  const primary: Tags = { ...names('Οδός Υποθετική', 'Hypothetical Road'), ref: 'F1' };
  // Where the lake meets the edges: the plane reaches the height of the water.
  const rise = LAKE_M - PLANE.cornerM;
  return [
    road(
      'primary',
      [
        [0, 1500],
        [740, 1500],
      ],
      primary,
    ),
    road(
      'primary',
      [
        [740, 1500],
        [820, 1500],
      ],
      { ...primary, bridge: 'yes' },
    ),
    road(
      'primary',
      [
        [820, 1500],
        [2048, 1500],
        [3000, 1560],
        [4096, 1540],
      ],
      primary,
    ),
    road(
      'secondary',
      [
        [2048, 0],
        [2048, 1500],
        [1980, 2600],
        [2100, 4096],
      ],
      names('Δρόμος Πλαστοχωρίου', 'Plastochori Way'),
    ),
    road(
      'tertiary',
      [
        [2048, 1500],
        [2800, 1900],
        [3600, 2400],
        [4096, 2800],
      ],
      {},
    ),
    road('track', [
      [1000, 0],
      [1000, 4096],
    ]),
    road('track', [
      [3100, 0],
      [3100, 1560],
      [3150, 2200],
    ]),
    road('track', [
      [0, 2400],
      [1980, 2400],
      [3600, 2400],
    ]),
    road('track', [
      [1000, 3500],
      [4096, 3500],
    ]),
    road('path', [
      [3100, 2200],
      [2980, 2450],
      [2900, 2700],
    ]),
    line({ waterway: 'stream', ...names('Ρέμα Πλαστό', 'Plasto Stream') }, [
      [1200, 2600],
      [950, 2000],
      [780, 1500],
      [620, 1050],
      [380, 380],
    ]),
    line({ waterway: 'stream', intermittent: 'yes' }, [
      [2900, 2350],
      [3300, 1900],
      [3800, 1200],
      [4096, 800],
    ]),
    area({ natural: 'water', ...names('Λίμνη Πλαστή', 'Lake Plasti') }, [
      [0, 0],
      [rise / PLANE.east, 0],
      [0, rise / PLANE.north],
    ]),
    area({ natural: 'wood' }, [
      [700, 2700],
      [1700, 2650],
      [1750, 3400],
      [900, 3550],
    ]),
    area({ natural: 'scrub' }, [
      [2500, 2350],
      [3400, 2500],
      [3300, 3150],
      [2550, 3050],
    ]),
    area({ landuse: 'farmland' }, [
      [2300, 300],
      [3000, 250],
      [3000, 1300],
      [2300, 1250],
    ]),
    area({ landuse: 'residential' }, [
      [1850, 1350],
      [2320, 1380],
      [2300, 1760],
      [1870, 1740],
    ]),
  ];
}

/** Two rows of houses beside the crossroads, each moved and sized by the seed. */
function buildings(random: SeededInts): Feature[] {
  const houses: Feature[] = [];
  for (const rowY of [1420, 1600]) {
    for (let i = 0; i < 12; i += 1) {
      const x = 1870 + i * 36 + random.below(8);
      const y = rowY + random.below(24);
      const [width, depth] = [10 + random.below(12), 8 + random.below(8)];
      houses.push(
        area({ building: 'yes' }, [
          [x, y],
          [x + width, y],
          [x + width, y + depth],
          [x, y + depth],
        ]),
      );
    }
  }
  return houses;
}

/** A place of the fixture whose position tests may rely on. */
export interface Landmark {
  readonly id: string;
  readonly nameEl: string;
  readonly nameEn: string;
  readonly latDeg: number;
  readonly lonDeg: number;
  /** The reference at 1 m in the true zone of the place. */
  readonly mgrs: string;
}

function landmark(id: string, nameEl: string, nameEn: string, at: Geodetic): Landmark {
  const [lonDeg, latDeg] = lonLat(at);
  const ref = mgrsFromGeodetic({ latDeg, lonDeg }, 5);
  if (!ref.ok) throw new InvariantError('pack.synth-position');
  return { id, nameEl, nameEn, latDeg, lonDeg, mgrs: mgrsToText(ref.value, false) };
}

/** Bravo lies exactly this far from alpha, due east on the ellipsoid. */
export const BASELINE = { from: 'alpha', to: 'bravo', distanceM: 1000, trueBearingDeg: 90 };

/**
 * The landmarks: alpha west of 24 degrees east, bravo 1,000 m from it on the other side, gamma further
 * east, delta south, all in clear ground.
 */
export function landmarks(): Landmark[] {
  const alpha = position(1500, 2100);
  const bravo = geodesicDirect(
    alpha,
    trueBearingFromDegrees(BASELINE.trueBearingDeg),
    BASELINE.distanceM,
  );
  if (!bravo.ok) throw new InvariantError('pack.synth-position');
  return [
    landmark('alpha', 'Ορόσημο Άλφα', 'Landmark Alpha', alpha),
    landmark('bravo', 'Ορόσημο Βήτα', 'Landmark Bravo', bravo.value),
    landmark('gamma', 'Ορόσημο Γάμμα', 'Landmark Gamma', position(3600, 2000)),
    landmark('delta', 'Ορόσημο Δέλτα', 'Landmark Delta', position(1600, 600)),
  ];
}

/** The settlements, the two summits and the landmarks. */
function places(): Feature[] {
  const at = (x: number, y: number, tags: Tags): Feature => feature(tags, 'Point', point(x, y));
  const summit = (i: 0 | 1, greek: string, latin: string): Feature => {
    const { x, y } = HILLS[i];
    const ele = Math.round(surfaceHeight(x, y));
    return at(x, y, { natural: 'peak', ...names(greek, latin), ele });
  };
  return [
    at(2060, 1560, { place: 'village', ...names('Πλαστοχώρι', 'Plastochori') }),
    at(3400, 900, { place: 'hamlet', ...names('Νεφελοχώρι', 'Nefelochori') }),
    summit(0, 'Υποθετική Κορυφή', 'Hypothetical Peak'),
    summit(1, 'Φανταστική Ράχη', 'Fantastic Ridge'),
    ...landmarks().map((mark) =>
      feature({ place: 'locality', ...names(mark.nameEl, mark.nameEn) }, 'Point', [
        mark.lonDeg,
        mark.latDeg,
      ]),
    ),
  ];
}

const source = (title: string) => ({
  title,
  licence: 'CC0-1.0',
  attribution: 'Fictional data made by Miltiadis.',
});

const sql = (columns: string, where: string): string =>
  `SELECT geometry${columns} FROM osm WHERE ${where} ORDER BY rowid`;

/**
 * The layers of the basemap: what each takes from the tags, and from which zoom (M1 plan 3.4). GDAL
 * takes the type of a column from its first row, so a column is a field of the input or has no null.
 */
const LAYERS: PackBuildConfig['vector']['layers'] = {
  building: { sql: sql('', 'building IS NOT NULL'), minZoom: 13 },
  landcover: {
    sql: sql(
      `, CASE WHEN "natural" IN ('wood', 'scrub') THEN "natural" WHEN landuse = 'farmland' THEN 'field' ELSE 'built' END AS class`,
      `"natural" IN ('wood', 'scrub') OR landuse IN ('farmland', 'residential')`,
    ),
    minZoom: 8,
  },
  place: {
    sql: sql(
      `, CASE WHEN "natural" = 'peak' THEN 'peak' ELSE place END AS class, name, "name:el" AS name_el, "name:en" AS name_en, ele AS ele_m`,
      `place IS NOT NULL OR "natural" = 'peak'`,
    ),
    minZoom: 8,
  },
  road: {
    sql: sql(
      `, CASE highway WHEN 'tertiary' THEN 'minor' ELSE highway END AS class, CASE bridge WHEN 'yes' THEN 1 ELSE 0 END AS bridge, 0 AS tunnel, name, ref`,
      'highway IS NOT NULL',
    ),
    minZoom: 8,
  },
  water: { sql: sql(`, 'lake' AS class`, `"natural" = 'water'`), minZoom: 8 },
  waterway: {
    sql: sql(
      `, waterway AS class, CASE intermittent WHEN 'yes' THEN 1 ELSE 0 END AS intermittent`,
      'waterway IS NOT NULL',
    ),
    minZoom: 11,
  },
};

/** The build configuration beside the inputs. */
function buildConfig(): PackBuildConfig {
  return {
    kind: 'pack-build-config',
    schemaVersion: 1,
    id: 'fixture-tiny',
    name: 'Fixture tiny (fictional)',
    description:
      'Synthetic terrain for tests: a plane, two hills, a lake, roads and places that do not exist.',
    fictional: true,
    builtOn: '2026-12-23',
    extent: EXTENT,
    utmZone: FRAME.utmZone,
    elevation: [
      {
        ...source('Synthetic surface'),
        path: 'dem.bin',
        verticalDatum: 'EPSG:3855',
        acquiredOn: null,
      },
    ],
    vector: { ...source('Synthetic features'), path: 'osm.geojson', layers: LAYERS },
    imagery: null,
    contours: { intervalM: 5, indexEvery: 5, fromCellM: 10 },
    demStepInv: 64,
    // A frame of 0.5 m for the patches that tests import; the surface itself lies at level 2.
    grid: {
      verticalErrorMm: 100,
      verticalErrorBasis: 'declared-by-user',
      frameCellMm: 500,
      dsm: null,
      canopy: null,
      landcover: null,
      classes: [],
    },
    licence: 'CC0-1.0',
  };
}

/** The heights of the frame as little-endian Float32, row after row from the north edge. */
function heightBytes(columns: number, rows: number): Uint8Array {
  const view = new DataView(new ArrayBuffer(columns * rows * 4));
  for (let row = 0; row < rows; row += 1) {
    const y = (rows - row - 0.5) * CELL_M;
    for (let column = 0; column < columns; column += 1) {
      const x = (column + 0.5) * CELL_M;
      view.setFloat32((row * columns + column) * 4, surfaceHeight(x, y), true);
    }
  }
  return new Uint8Array(view.buffer);
}

/** Writes the inputs of the seed `seed` into `outDir`; returns the path of the configuration. */
export function synthInputs(seed: number, outDir: string): string {
  mkdirSync(outDir, { recursive: true });
  const columns = FRAME.widthM / CELL_M;
  const rows = FRAME.heightM / CELL_M;
  writeFileSync(join(outDir, 'dem.bin'), heightBytes(columns, rows));
  const north = FRAME.originNorthingM + FRAME.heightM;
  const header = [
    'ENVI',
    `samples = ${String(columns)}`,
    `lines = ${String(rows)}`,
    'bands = 1',
    'header offset = 0',
    'file type = ENVI Standard',
    'data type = 4',
    'interleave = bsq',
    'byte order = 0',
    `map info = {UTM, 1, 1, ${String(FRAME.originEastingM)}, ${String(north)}, ${String(CELL_M)}, ${String(CELL_M)}, ${String(FRAME.utmZone)}, North, WGS-84}`,
    '',
  ];
  writeFileSync(join(outDir, 'dem.hdr'), header.join('\n'));

  const features = [...terrainFeatures(), ...buildings(seededInts(seed)), ...places()];
  writeFileSync(join(outDir, 'osm.geojson'), stableJson({ type: 'FeatureCollection', features }));
  const marks = { frame: FRAME, baseline: BASELINE, landmarks: landmarks() };
  writeFileSync(join(outDir, 'landmarks.json'), stableJson(marks));
  const config = join(outDir, 'pack.json');
  writeFileSync(config, stableJson(buildConfig()));
  return config;
}
