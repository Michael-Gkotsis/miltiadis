/**
 * What the layers of a planner's file hold, and the SQL that brings them into the layers of a pack.
 *
 * @remarks
 * Owns: how a layer is recognised (by the tags of OpenStreetMap, by the columns of its extracts as
 * shapefiles, by the codes of CORINE, or by the name of the layer and its geometry) and which class each
 * value becomes.
 * Does not own: reading a file (`inspect-features.ts`), running the SQL (`gather-features.ts`) or the
 * layers of a pack and their zooms (`make-config.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * INVARIANT: a feature that no rule knows is left out; nothing is drawn as something that its file does not
 * say. The planner is told which layers were not recognised.
 */
import { PACK_SHAPES } from '@miltiadis/domain';

/** The layers of a pack that a planner's files fill, in the order in which they are written. */
export const FEATURE_KINDS = [
  'building',
  'landcover',
  'place',
  'road',
  'water',
  'waterway',
] as const;

/** A layer of a pack that a planner's files fill. */
export type FeatureKind = (typeof FEATURE_KINDS)[number];

/** What a planner may say that a file with shapes holds, when the file does not say it. */
export type ShapeAnswer = FeatureAnswer | 'height';
/** An answer that makes the shapes features on the map. */
type FeatureAnswer = (typeof PACK_SHAPES)[number];
/** Every answer, in the order of a list to choose from. */
export const SHAPE_ANSWERS: readonly ShapeAnswer[] = [...PACK_SHAPES, 'height'];

const ANSWERED: Readonly<Record<FeatureAnswer, readonly [FeatureKind, string]>> = {
  road: ['road', 'minor'],
  path: ['road', 'path'],
  water: ['water', 'lake'],
  waterway: ['waterway', 'stream'],
  building: ['building', 'building'],
  wood: ['landcover', 'wood'],
  place: ['place', 'village'],
  peak: ['place', 'peak'],
};

/** The answers that fit a layer with this geometry. */
export const answersFor = (geometry: string): ShapeAnswer[] => {
  const shapes = shapesOf(geometry);
  const answers: ShapeAnswer[] = PACK_SHAPES.filter((answer) =>
    shapes.includes(SHAPE_OF[ANSWERED[answer][0]]),
  );
  return shapes.some((shape) => shape !== 'area') ? [...answers, 'height'] : answers;
};

/** What is known of a layer before its features are read. */
export interface LayerFacts {
  readonly name: string;
  /** The name of the file without its ending: a file with one layer often says there what it holds. */
  readonly file: string;
  /** The geometry type as GDAL names it, such as `MultiPolygon` or `Geometry`. */
  readonly geometry: string;
  readonly fields: readonly string[];
}

/** One selection from a layer into a layer of the pack. */
export interface Selection {
  readonly kind: FeatureKind;
  /** The columns after the geometry, as SQL. */
  readonly columns: string;
  /** Which features, as SQL. */
  readonly where: string;
}

type Shape = 'point' | 'line' | 'area';

const SHAPE_OF: Readonly<Record<FeatureKind, Shape>> = {
  building: 'area',
  landcover: 'area',
  place: 'point',
  road: 'line',
  water: 'area',
  waterway: 'line',
};

/** The endings of the names of geometry types that have a shape. */
const TYPES_OF: Readonly<Record<Shape, readonly string[]>> = {
  point: ['POINT', 'MULTIPOINT'],
  line: ['LINESTRING', 'MULTILINESTRING'],
  area: ['POLYGON', 'MULTIPOLYGON'],
};

/** Which shapes a layer can hold. `Geometry` and `GeometryCollection` can hold all of them. */
function shapesOf(geometry: string): readonly Shape[] {
  const type = geometry.toUpperCase();
  if (type.includes('POINT')) return ['point'];
  if (/LINE|CURVE/.test(type) && !type.includes('POLYGON')) return ['line'];
  if (/POLYGON|SURFACE/.test(type)) return ['area'];
  return ['point', 'line', 'area'];
}

const quoted = (name: string): string => `"${name.replaceAll('"', '""')}"`;
const list = (values: string): string =>
  values
    .split(' ')
    .map((value) => `'${value}'`)
    .join(',');

/** `CASE` over a value: each row is the class it becomes and the values that become it. */
const classes = (
  value: string,
  rows: readonly (readonly [string, string])[],
  other: string,
): string =>
  `CASE ${rows.map(([made, from]) => `WHEN ${value} IN (${list(from)}) THEN '${made}'`).join(' ')} ELSE ${other} END`;

const ROADS = [
  ['motorway', 'motorway motorway_link'],
  ['primary', 'trunk trunk_link primary primary_link'],
  ['secondary', 'secondary secondary_link'],
  ['track', 'track track_grade1 track_grade2 track_grade3 track_grade4 track_grade5'],
  ['path', 'path footway pedestrian steps bridleway cycleway'],
  [
    'minor',
    'tertiary tertiary_link unclassified residential living_street service road busway unknown minor',
  ],
] as const;
const COVER = [
  ['wood', 'wood forest'],
  ['scrub', 'scrub heath shrub shrubbery'],
  ['rock', 'bare_rock rock scree shingle cliff glacier'],
  ['sand', 'sand beach dune'],
  ['wetland', 'wetland mud marsh salt_pond'],
  [
    'field',
    'farmland farmyard farm orchard vineyard greenhouse_horticulture plant_nursery allotments agriculture horticulture',
  ],
  ['built', 'residential industrial commercial retail construction garages railway developed'],
  ['open', 'grassland grass meadow park recreation_ground village_green managed fell'],
] as const;
const PLACES = 'city town village hamlet';
const LAKES = 'water lake pond reservoir basin dock lagoon river riverbank canal';

/** Words in the name of a layer or file, without accents and in lower case, and what they say it holds. */
const WORDS: readonly (readonly [FeatureKind, RegExp, string | null])[] = [
  ['road', /\b(tracks?|trails?|paths?|footpaths?)\b|monopat|μονοπατ/, 'path'],
  ['road', /road|street|highway|dromo|δρομ|οδικ|odiko/, null],
  ['waterway', /river|stream|waterway|watercourse|hydro|potam|ποταμ|ρεμα|υδρογραφ|ydro/, null],
  ['water', /water|lake|reservoir|limn|λιμν|hydro|υδρο|ydro|river|potam|ποταμ/, null],
  ['building', /building|house|ktir|κτιρ|κτηρ/, null],
  ['landcover', /forest|wood|dasos|dasi|δασ/, 'wood'],
  ['landcover', /land_?use|land_?cover|corine|clc|natural|χρησ|καλυψ/, null],
  ['place', /peak|summit|koryf|κορυφ/, 'peak'],
  ['place', /place|settlement|village|town|cities|oikism|οικισμ|τοπων|toponym/, null],
];

/** Whether the shapes of this answer are areas. */
export const isOfAreas = (answer: ShapeAnswer): boolean =>
  answer !== 'height' && SHAPE_OF[ANSWERED[answer][0]] === 'area';

/**
 * What shapes with only a name show; null when it says nothing. Of several answers the one that fits the
 * first of `geometries` counts: a layer `RIVER` is water when it holds areas, and a river when it holds lines.
 */
export function guessOf(name: string, geometries: readonly string[]): ShapeAnswer | null {
  const named = plain(name).replace(/[^\p{L}]+/gu, ' ');
  const answers = WORDS.flatMap(([kind, words, always]): FeatureAnswer[] => {
    if (!words.test(named)) return [];
    const [, usual] = ANSWERED[kind === 'landcover' ? 'wood' : kind];
    if (kind === 'landcover' && always === null) return [];
    const wanted = always ?? usual;
    return PACK_SHAPES.filter((one) => ANSWERED[one][0] === kind && ANSWERED[one][1] === wanted);
  });
  const fits = geometries.flatMap((geometry) =>
    answers.filter((answer) => shapesOf(geometry).includes(SHAPE_OF[ANSWERED[answer][0]])),
  );
  return fits[0] ?? null;
}

/** `text` without accents, in lower case. */
export const plain = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ');

/** The first of `names` that the layer has, as it is written there. */
function fieldOf(fields: readonly string[], names: readonly string[]): string | undefined {
  const own = new Map(fields.map((field) => [plain(field), field]));
  for (const name of names) {
    const found = own.get(name);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** A column as text in lower case. */
const value = (field: string): string => `lower(CAST(${quoted(field)} AS TEXT))`;

const TRUTH = `'yes','true','t','1','viaduct','culvert'`;

/** The names of the columns with the height of a building and with its floors; a shapefile cuts them short. */
const HEIGHTS = ['height', 'building_height', 'building_h', 'bldg_height', 'ypsos', 'υψοσ'];
const FLOORS = [
  ...['building_levels', 'building:levels', 'building_l', 'levels', 'num_floors', 'floors'],
  ...['storeys', 'stories', 'orofoi', 'οροφοι'],
];

/** The columns `height`, in metres, and `floors` of buildings; NULL where the file gives no number. */
function buildingHeights(fields: readonly string[]): string[] {
  const number = (names: readonly string[], as: string): string => {
    const field = fieldOf(fields, names);
    if (field === undefined) return `CAST(NULL AS REAL) AS ${as}`;
    const text = `replace(${value(field)}, ',', '.')`;
    // `40 ft` and `40'` are the ways in which OpenStreetMap writes feet.
    const unit = `CASE WHEN ${text} LIKE '%ft%' OR ${text} LIKE '%''%' THEN 0.3048 ELSE 1.0 END`;
    return `nullif(max(0.0, CAST(${text} AS REAL) * ${unit}), 0.0) AS ${as}`;
  };
  return [number(HEIGHTS, 'height'), number(FLOORS, 'floors')];
}

/** The text columns of `kind`, taken from whatever the layer calls them. */
function labels(kind: FeatureKind, fields: readonly string[]): string[] {
  const text = (names: readonly string[], as: string): string => {
    const field = fieldOf(fields, names);
    return `${field === undefined ? 'NULL' : `CAST(${quoted(field)} AS TEXT)`} AS ${as}`;
  };
  const truth = (names: readonly string[], as: string): string => {
    const field = fieldOf(fields, names);
    return `${field === undefined ? '0' : `CASE WHEN ${value(field)} IN (${TRUTH}) THEN 1 ELSE 0 END`} AS ${as}`;
  };
  const NAMES = ['name', 'onoma', 'ονομα', 'ονομασια', 'onomasia', 'toponym', 'label', 'title'];
  switch (kind) {
    case 'place': {
      const height = fieldOf(fields, ['ele', 'elevation', 'height', 'ypsos', 'υψοσ', 'z']);
      return [
        text(NAMES, 'name'),
        text(['name:el', 'name_el', 'name_gr'], 'name_el'),
        text(['name:en', 'name_en', 'int_name', 'name_latin'], 'name_en'),
        `${height === undefined ? 'NULL' : `CAST(CAST(round(CAST(${quoted(height)} AS REAL)) AS INTEGER) AS TEXT)`} AS ele_m`,
      ];
    }
    case 'road':
      return [
        truth(['bridge'], 'bridge'),
        truth(['tunnel'], 'tunnel'),
        text(NAMES, 'name'),
        text(['ref'], 'ref'),
      ];
    case 'waterway':
      return [truth(['intermittent', 'seasonal'], 'intermittent')];
    case 'building':
      return buildingHeights(fields);
    case 'landcover':
    case 'water':
      return [];
  }
}

/** The SQL that gives the class of a feature of `kind` from its `value`; NULL for one that is left out. */
function classOf(kind: FeatureKind, from: string, other: string): string {
  switch (kind) {
    case 'road':
      return classes(from, ROADS, other);
    case 'waterway':
      return classes(
        from,
        [
          ['river', 'river'],
          ['canal', 'canal'],
          ['stream', 'stream drain ditch brook'],
        ],
        other,
      );
    case 'water':
      return classes(
        from,
        [
          ['river', 'river riverbank canal stream'],
          ['sea', 'sea ocean'],
          ['lake', LAKES],
        ],
        other,
      );
    case 'landcover':
      return classes(from, COVER, other);
    case 'place':
      return classes(
        from,
        [
          ['city', 'city national_capital'],
          ['town', 'town'],
          ['village', 'village'],
          ['hamlet', 'hamlet isolated_dwelling'],
          ['peak', 'peak volcano mountain summit'],
        ],
        other,
      );
    case 'building':
      return `CASE WHEN ${from} = 'no' THEN NULL ELSE 'building' END`;
  }
}

/** The classes of a CORINE code, by its first digits. */
const corine = (field: string): string => {
  const code = `CAST(${quoted(field)} AS TEXT)`;
  const rows = [
    ['1%', 'built'],
    ['2%', 'field'],
    ['31%', 'wood'],
    ['32%', 'scrub'],
    ['331', 'sand'],
    ['33%', 'rock'],
    ['4%', 'wetland'],
  ] as const;
  return `CASE ${rows.map(([like, made]) => `WHEN ${code} LIKE '${like}' THEN '${made}'`).join(' ')} END`;
};

/**
 * How the features of a layer are taken into a pack; empty when nothing says what the layer holds. An `answer`
 * of the planner counts before everything that the file says.
 */
export function selectionsOf(layer: LayerFacts, answer: ShapeAnswer | null = null): Selection[] {
  if (answer === 'height') return [];
  const shapes = shapesOf(layer.geometry);
  const { fields } = layer;
  const made: Selection[] = [];
  const add = (kind: FeatureKind, classSql: string, where = '1'): void => {
    const shape = SHAPE_OF[kind];
    if (!shapes.includes(shape)) return;
    const types = TYPES_OF[shape].map((type) => `'${type}'`).join(',');
    // GDAL writes the type without its third dimension or measure.
    const isShape = `replace(replace(upper(ST_GeometryType(geom)), ' ', ''), 'ST_', '') IN (${types})`;
    const columns = [
      ...(kind === 'building' ? [] : [`${classSql} AS class`]),
      ...labels(kind, fields),
    ];
    made.push({
      kind,
      columns: columns.join(', '),
      where: `${isShape} AND ${where} AND (${classSql}) IS NOT NULL`,
    });
  };
  if (answer !== null) {
    const [kind, always] = ANSWERED[answer];
    add(kind, `'${always}'`);
    return made;
  }
  const tag = (name: string): string | undefined => {
    const field = fieldOf(fields, [name]);
    return field === undefined ? undefined : value(field);
  };

  // The tags of OpenStreetMap, each in a column of its own.
  const [highway, waterway, natural, water, landuse, building, place, leisure] = [
    'highway',
    'waterway',
    'natural',
    'water',
    'landuse',
    'building',
    'place',
    'leisure',
  ].map(tag);
  if (highway !== undefined) add('road', classOf('road', highway, 'NULL'));
  if (waterway !== undefined) add('waterway', classOf('waterway', waterway, 'NULL'));
  if (building !== undefined) {
    add(
      'building',
      `CASE WHEN ${building} IS NULL THEN NULL ELSE ${classOf('building', building, '')} END`,
    );
  }
  if (natural !== undefined || landuse !== undefined || waterway !== undefined) {
    const kind = [
      ...(natural === undefined ? [] : [`${natural} IN ('water','bay','strait')`]),
      ...(waterway === undefined ? [] : [`${waterway} IN ('riverbank','dock')`]),
      ...(landuse === undefined ? [] : [`${landuse} IN ('reservoir','basin')`]),
    ].join(' OR ');
    const detail = water ?? waterway;
    const lake = detail === undefined ? `'lake'` : classOf('water', detail, `'lake'`);
    if (kind !== '') add('water', `CASE WHEN ${kind} THEN ${lake} END`);
  }
  const cover = [natural, landuse, leisure].filter((field) => field !== undefined);
  if ((natural ?? landuse) !== undefined) {
    // The first tag that has a class; a wood inside a military area is still a wood.
    const parts = cover.map((field) => classOf('landcover', field, 'NULL'));
    add('landcover', parts.length === 1 ? (parts[0] ?? '') : `coalesce(${parts.join(', ')})`);
  }
  if (place !== undefined || natural !== undefined) {
    const parts = [
      ...(place === undefined
        ? []
        : [
            classes(
              place,
              [...PLACES.split(' ')].map((p) => [p, p]),
              'NULL',
            ),
          ]),
      ...(natural === undefined
        ? []
        : [`CASE WHEN ${natural} IN ('peak','volcano') THEN 'peak' END`]),
    ];
    add('place', parts.length === 1 ? (parts[0] ?? '') : `coalesce(${parts.join(', ')})`);
  }
  if (made.length > 0) return made;

  const code = fields.find((field) =>
    /^(code|clc|gridcode).{0,1}(\d\d(\d\d)?)?(_code)?$/.test(plain(field)),
  );
  const named = plain(`${layer.name} ${layer.file}`).replace(/[^\p{L}]+/gu, ' ');
  if (code !== undefined && /corine|clc|u\d+ /.test(plain(`${layer.name} ${layer.file} `))) {
    add('landcover', corine(code));
    return made;
  }

  // A column that says what each feature is, and a name that says what they all are.
  const type = fieldOf(fields, [
    'fclass',
    'class',
    'type',
    'kind',
    'subtype',
    'category',
    'typos',
    'τυποσ',
  ]);
  for (const [kind, words, always] of WORDS) {
    if (!words.test(named) || made.some((other) => SHAPE_OF[other.kind] === SHAPE_OF[kind]))
      continue;
    const isExtract = type !== undefined && plain(type) === 'fclass';
    const usual: Readonly<Record<FeatureKind, string>> = {
      building: `'building'`,
      // Ground cover of an unknown sort is not drawn as something else.
      landcover: 'NULL',
      place: isExtract ? 'NULL' : `'village'`,
      road: `'minor'`,
      water: isExtract ? 'NULL' : `'lake'`,
      waterway: `'stream'`,
    };
    const other = always === null ? usual[kind] : `'${always}'`;
    if (type === undefined) {
      if (other !== 'NULL') add(kind, other);
      continue;
    }
    add(kind, classOf(kind, value(type), other));
  }
  return made;
}
