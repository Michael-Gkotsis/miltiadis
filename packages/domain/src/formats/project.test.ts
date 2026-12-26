import { expect, test } from 'vitest';
import { toHex } from '../bytes/hex.ts';
import { sha256 } from '../hash/sha256.ts';
import { ProjectDrawingsV2, type ProjectDrawings, type SavedDrawing } from '../schemas/drawings.ts';
import { ProjectSheetsV1, type ProjectSheets } from '../schemas/map-sheet.ts';
import { ProjectTerrainV2, type ProjectTerrain } from '../schemas/kept-terrain.ts';
import { ProjectGroupsV1, type ProjectGroups } from '../schemas/project-groups.ts';
import {
  ProjectManifestV1,
  ProjectMapV1,
  ProjectStateV1,
  type ProjectMap,
  type SavedMapView,
} from '../schemas/project.ts';
import { ProjectStudioV2, type ProjectStudio, type SavedStep } from '../schemas/studio.ts';
import { canonicalJson } from './canonical-json.ts';
import { fieldTable } from './format-page.testing.ts';
import {
  PROJECT_MANIFEST_MAX_BYTES,
  projectDrawingsEntry,
  projectMapEntry,
  projectStudioEntry,
  projectGroupsEntry,
  projectSheetsEntry,
  projectTerrainEntry,
  readProject,
  writeProject,
  type ProjectEntry,
  type ProjectHead,
} from './project.ts';

/** `TextEncoder` and its reverse are in every runtime, but not in the library `domain` compiles with. */
declare const TextEncoder: new () => { encode(text: string): Uint8Array };
declare const TextDecoder: new () => { decode(bytes: Uint8Array): string };

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);
const textOf = (bytes: Uint8Array | undefined): string =>
  new TextDecoder().decode(bytes ?? new Uint8Array());

const view: SavedMapView = {
  latE8: 3_797_001_234,
  lonE8: 2_372_004_567,
  zoomMilli: 13_250,
  bearingMilliDeg: 0,
  pitchMilliDeg: 0,
  is3d: false,
  heightScaleMilli: 1000,
  centreHeightMm: null,
};

const map: ProjectMap = {
  kind: 'project-map',
  schemaVersion: 1,
  description: 'Παράδειγμα\nline two',
  view,
  lastViewId: 2,
  views: [{ id: 2, name: 'From the north', view: { ...view, bearingMilliDeg: 180_000 } }],
};

const labelStyle: SavedDrawing['labelStyle'] = {
  sizePx: 12,
  isBold: true,
  isItalic: false,
  outline: 'light',
  paint: null,
  place: 'along',
  turnMilliDeg: 0,
};

const look: SavedDrawing['look'] = {
  line: 'dash-dot',
  start: 'none',
  end: 'open-arrow',
  widthPx: 3,
  fill: 'stripes',
  strengthPct: 40,
  hasPoints: false,
};

const [a, b] = [
  [3_797_001_234, 2_372_004_567],
  [3_798_001_234, 2_373_004_567],
] as const;

const course: SavedDrawing = {
  id: 1,
  kind: 'arrow',
  label: 'Δρόμος',
  labelStyle,
  paint: 'violet',
  look,
  hasFigures: true,
  points: [...a, ...b],
  branches: [[...a, 3_797_001_234, 2_373_004_567]],
  shape: 'roads',
  bends: [{ a: [...a], b: [...b], via: [...a] }],
  ways: [{ a: [...a], b: [...b], found: 'road', points: [...a, ...b] }],
  waysPack: 'a'.repeat(64),
  box: null,
  sector: null,
  strip: null,
  marker: null,
  rings: [],
  groupId: 2,
  typeId: 1,
  isLocked: false,
  isHidden: true,
};

const plain: SavedDrawing = {
  ...course,
  points: [...a],
  branches: [],
  shape: 'straight',
  bends: [],
  ways: [],
  waysPack: null,
};

const drawings: ProjectDrawings = {
  kind: 'project-drawings',
  schemaVersion: 2,
  lastId: 9,
  drawings: [
    course,
    { ...plain, id: 5, kind: 'circle', box: { lengthMm: 1000, widthMm: 1000, turnMilliDeg: 0 } },
    { ...plain, id: 4, kind: 'marker', marker: { icon: 'number', sizePx: 28, number: 3 } },
    { ...plain, id: 9, kind: 'rings', rings: [{ radiusMm: 500_000, paint: 'red', label: '' }] },
  ],
  lastTypeId: 1,
  types: [
    {
      id: 1,
      name: 'Way',
      meaning: '',
      kind: 'arrow',
      look,
      paint: 'violet',
      labelStyle,
      marker: null,
    },
  ],
};

const groups: ProjectGroups = {
  kind: 'project-groups',
  schemaVersion: 1,
  lastId: 3,
  groups: [
    { id: 3, name: 'Βορράς', isHidden: false, isLocked: true },
    { id: 2, name: 'North', isHidden: true, isLocked: false },
  ],
};

const terrain: ProjectTerrain = {
  kind: 'project-terrain',
  schemaVersion: 2,
  lastId: 3,
  kept: [
    {
      id: 3,
      kind: 'sight',
      number: 1,
      label: 'To the ford',
      nameA: '',
      nameB: 'Ford',
      a: [...a],
      b: [...b],
      observerMm: 2000,
      targetMm: 1000,
      radiusM: 800,
      groupId: 2,
      isHidden: false,
      answer: {
        pack: 'a'.repeat(64),
        patches: ['b'.repeat(64)],
        blockMode: 'surface',
        isCurved: true,
        sees: 'marginal-visible',
        lowestMm: null,
        highestMm: null,
        seenMilli: null,
      },
    },
  ],
  overview: { kind: 'along', line: 4, path: 0, isWhole: false, partE6: 250_000 },
  seenFrom: { line: 4, path: 0, place: [...a], keptId: 3 },
};

const step: SavedStep = {
  id: 2,
  thing: { of: 'drawing', id: 4, part: 'line', ring: null },
  kind: 'appears',
  startMs: 500,
  lengthMs: 4000,
  pace: 'eased',
  way: 'along',
  fromShare: 0,
  toShare: 65_536,
  isBackwards: false,
  hasRest: true,
  hasLength: false,
  change: null,
  view: null,
  follows: null,
};

const studio: ProjectStudio = {
  kind: 'project-studio',
  schemaVersion: 1,
  lastId: 5,
  videos: [
    {
      id: 1,
      name: 'Way to the ford',
      shape: 'wide',
      lengthMs: 12_000,
      hasTitle: true,
      hasScale: true,
      view,
      words: [{ id: 5, text: 'After dark', xMilli: 500, yMilli: 900, sizeMilli: 40 }],
      steps: [
        step,
        { ...step, id: 3, thing: { of: 'view' }, kind: 'changes', view, follows: 4 },
        { ...step, id: 4, thing: { of: 'words', id: 5 }, way: 'letters' },
      ],
    },
  ],
};

const sheets: ProjectSheets = {
  kind: 'project-sheets',
  schemaVersion: 1,
  isShown: true,
  sheets: [
    {
      sheetId: 's0002',
      sha256: 'c'.repeat(64),
      name: 'Φύλλο 2',
      isShown: true,
      strengthPct: 70,
      hidesMap: false,
    },
  ],
};

const head: ProjectHead = {
  uid: '0123456789abcdef0123456789abcdef',
  name: 'Example project',
  marking: '',
  pack: { id: 'example-pack', name: 'Example pack', contentHash: 'a'.repeat(64), patches: [] },
};

/** An entry of a part that this version does not know: not even JSON. */
const unknown: ProjectEntry = {
  path: 'sheets/later.bin',
  class: 'map',
  items: 3,
  data: Uint8Array.of(0, 255, 10, 13),
};

test('one value has one canonical text', { tags: ['hot:formats'] }, () => {
  const value = {
    b: [
      { y: 1, x: [[1, -0]] },
      { x: null, gone: undefined },
    ],
    a: 'é \ud800',
    c: { e: [], d: [1, { f: true }], é: {} },
  };
  const text = `{
  "a": "é \ufffd",
  "b": [
    {"x":[[1,0]],"y":1},
    {"x":null}
  ],
  "c": {
    "d": [
      1,
      {
        "f": true
      }
    ],
    "e": [],
    "é": {}
  }
}
`;
  expect(textOf(canonicalJson(value))).toBe(text);
  expect(canonicalJson(JSON.parse(text))).toEqual(utf8(text));
  for (const wrong of [0.5, NaN, Number.MAX_SAFE_INTEGER + 1, 1n, [undefined]]) {
    expect(() => canonicalJson({ wrong })).toThrow('canonical-json.not-writable');
  }
});

test(
  'a project reads back as it was written, with the entries this version does not know',
  { tags: ['hot:formats'] },
  () => {
    const entries = [
      unknown,
      projectMapEntry(map),
      projectDrawingsEntry(drawings),
      projectGroupsEntry(groups),
      projectTerrainEntry(terrain),
      projectStudioEntry(studio),
      projectSheetsEntry(sheets),
    ];
    const files = writeProject(head, entries);
    expect([...files.keys()]).toEqual([
      'manifest.json',
      'drawings.json',
      'groups.json',
      'map.json',
      'sheets.json',
      'sheets/later.bin',
      'studio.json',
      'terrain.json',
    ]);
    const read = readProject(new Map([...files, ['meta.json', utf8('anything')]]));
    if (!read.ok) throw read.error;
    expect(read.value).toEqual({
      head,
      map,
      drawings,
      groups,
      terrain,
      studio,
      sheets,
      entries: [
        projectDrawingsEntry(drawings),
        projectGroupsEntry(groups),
        projectMapEntry(map),
        projectSheetsEntry(sheets),
        unknown,
        projectStudioEntry(studio),
        projectTerrainEntry(terrain),
      ],
    });
    expect(writeProject(read.value.head, read.value.entries)).toEqual(files);

    const bare = readProject(writeProject({ ...head, pack: null }, []));
    expect(bare).toEqual({
      ok: true,
      value: {
        head: { ...head, pack: null },
        map: null,
        drawings: null,
        groups: null,
        terrain: null,
        studio: null,
        sheets: null,
        entries: [],
      },
    });
  },
);

test(
  'a project of the first version opens with its drawings in the groups they named',
  { tags: ['hot:formats'] },
  () => {
    const names = ['South', null, 'North', 'South'];
    const withoutGroup = (item: object): object =>
      Object.fromEntries(Object.entries(item).filter(([key]) => key !== 'groupId'));
    const older = (entry: ProjectEntry, value: object): ProjectEntry => ({
      ...entry,
      data: canonicalJson({ ...value, schemaVersion: 1 }),
    });
    const entries = [
      older(projectDrawingsEntry(drawings), {
        ...drawings,
        drawings: drawings.drawings.map((each, i) => ({
          ...withoutGroup(each),
          group: names[i],
        })),
      }),
      older(projectTerrainEntry(terrain), {
        ...terrain,
        kept: terrain.kept.map(withoutGroup),
      }),
    ];
    const read = readProject(writeProject(head, entries));
    if (!read.ok) throw read.error;
    expect(read.value.drawings).toEqual({
      ...drawings,
      drawings: drawings.drawings.map((each, i) => ({ ...each, groupId: [1, null, 2, 1][i] })),
    });
    expect(read.value.groups).toMatchObject({
      lastId: 2,
      groups: [
        { id: 1, name: 'South' },
        { id: 2, name: 'North' },
      ],
    });
    expect(read.value.terrain?.kept.map(({ groupId }) => groupId)).toEqual([null]);
    // As the disk has them, so that a look at a project writes nothing.
    expect(read.value.entries).toEqual(entries);
  },
);

/** What reading says of the files of the example after `change`: `ok`, or the code, file, reason and field. */
function outcome(change: (files: Map<string, Uint8Array>) => void): string {
  const files = new Map(writeProject(head, [projectMapEntry(map), unknown]));
  change(files);
  const read = readProject(files);
  if (read.ok) return 'ok';
  const { code, file, data, field } = read.error;
  return [code, file, data['reason'], field].filter((part) => part !== undefined).join(' ');
}

/** The example with fields of its manifest changed. */
const withManifest =
  (change: (manifest: Record<string, unknown>) => object) =>
  (files: Map<string, Uint8Array>): void => {
    const manifest = JSON.parse(textOf(files.get('manifest.json'))) as Record<string, unknown>;
    files.set('manifest.json', canonicalJson({ ...manifest, ...change(manifest) }));
  };

/** The example with drawings whose first one is changed. */
const withDrawing =
  (change: Partial<SavedDrawing>) =>
  (files: Map<string, Uint8Array>): void => {
    const changed = { ...drawings, drawings: [{ ...course, ...change }] };
    const entries = [projectDrawingsEntry(changed), projectMapEntry(map), unknown];
    for (const [path, bytes] of writeProject(head, entries)) files.set(path, bytes);
  };

const TURNED: Partial<SavedStep> = {
  thing: { of: 'kept', id: 4 },
  kind: 'changes',
  change: {
    paint: null,
    line: null,
    widthPx: null,
    fill: null,
    strengthPct: 40,
    text: null,
    sizePx: null,
    radiusMm: null,
    place: [4_123_000_000, 2_612_000_000],
  },
};

/** The example with a studio whose only step is changed. */
const withStep =
  (change: Partial<SavedStep>, schemaVersion: 1 | 2 = 1) =>
  (files: Map<string, Uint8Array>): void => {
    const videos = studio.videos.map((each) => ({ ...each, steps: [{ ...step, ...change }] }));
    const entries = [projectStudioEntry({ ...studio, videos, schemaVersion }), unknown];
    files.delete('map.json');
    for (const [path, bytes] of writeProject(head, entries)) files.set(path, bytes);
  };

/** The example with a `drawings.json` of version 1 that holds `list`. */
const withOlderDrawings =
  (list: unknown) =>
  (files: Map<string, Uint8Array>): void => {
    const data = canonicalJson({ ...drawings, schemaVersion: 1, drawings: list });
    const entries = [{ ...projectDrawingsEntry(drawings), data }, projectMapEntry(map), unknown];
    for (const [path, bytes] of writeProject(head, entries)) files.set(path, bytes);
  };

/** The example with other bytes in `map.json`, which its manifest states truly. */
const withMap =
  (data: Uint8Array) =>
  (files: Map<string, Uint8Array>): void => {
    const entry: ProjectEntry = { path: 'map.json', class: 'map', items: null, data };
    for (const [path, bytes] of writeProject(head, [entry, unknown])) files.set(path, bytes);
  };

test(
  'a project file that lies, is broken or is of a later version is refused by name',
  { tags: ['security'] },
  () => {
    const entry = { class: 'map', items: null, bytes: 0, sha256: toHex(sha256(new Uint8Array())) };
    const path = (name: string) => withManifest(() => ({ entries: [{ ...entry, path: name }] }));
    const badPath = 'project.invalid manifest.json schema entries.0.path';
    const cases: readonly (readonly [string, (files: Map<string, Uint8Array>) => void, string])[] =
      [
        ['nothing changed', () => undefined, 'ok'],
        [
          'no manifest',
          (files) => files.delete('manifest.json'),
          'project.invalid manifest.json no-manifest',
        ],
        [
          'a manifest over the limit',
          (files) => files.set('manifest.json', new Uint8Array(PROJECT_MANIFEST_MAX_BYTES + 1)),
          'project.invalid manifest.json too-large',
        ],
        [
          'a later manifest of another shape',
          (files) => files.set('manifest.json', utf8('{"kind":"project","schemaVersion":2}')),
          'project.newer-schema manifest.json schemaVersion',
        ],
        [
          'a later map entry of another shape',
          withMap(utf8('{"kind":"project-map","schemaVersion":7}')),
          'project.newer-schema map.json schemaVersion',
        ],
        [
          'a file no one lists',
          (files) => files.set('extra', utf8('')),
          'project.invalid manifest.json unlisted',
        ],
        [
          'an entry that is gone',
          (files) => files.delete(unknown.path),
          'project.invalid sheets/later.bin missing',
        ],
        [
          'other bytes of the same length',
          (files) => files.set(unknown.path, new Uint8Array(4)),
          'project.invalid sheets/later.bin digest',
        ],
        [
          'a path that is listed twice',
          withManifest(({ entries }) => ({
            entries: [entries, entries].flatMap((e) => (e as object[]).slice(0, 1)),
          })),
          'project.invalid manifest.json order entries.1.path',
        ],
        ...['../up', '/root', 'a//b', 'a/./b', 'a\\b', 'c:x', 'a.', 'manifest.json', 'UP', ''].map(
          (name) => [`the path "${name}"`, path(name), badPath] as const,
        ),
        [
          'text that is no text',
          withMap(utf8(textOf(canonicalJson(map)).replace('line two', '\\ud800'))),
          'project.invalid map.json schema description',
        ],
        [
          'a centre off the globe',
          withMap(canonicalJson({ ...map, view: { ...view, latE8: 9_000_000_001 } })),
          'project.invalid map.json schema view.latE8',
        ],
        [
          'a field that this version does not have',
          withMap(canonicalJson({ ...map, extra: 1 })),
          'project.invalid map.json schema',
        ],
        ['a drawing', withDrawing({}), 'ok'],
        [
          'a circle without a size',
          withDrawing({ kind: 'circle', points: [...a] }),
          'project.invalid drawings.json schema drawings.0',
        ],
        [
          'a line with a sign',
          withDrawing({ marker: { icon: 'dot', sizePx: 20, number: 1 } }),
          'project.invalid drawings.json schema drawings.0',
        ],
        [
          'half a place',
          withDrawing({ points: [1, 2, 3] }),
          'project.invalid drawings.json schema drawings.0.points',
        ],
        [
          'a latitude that is a longitude',
          withDrawing({ points: [9_000_000_001, 0] }),
          'project.invalid drawings.json schema drawings.0.points',
        ],
        [
          'a view of two places',
          (files) => {
            const kept = terrain.kept.map((each) => ({ ...each, kind: 'view' as const }));
            const entries = [projectTerrainEntry({ ...terrain, kept }), unknown];
            files.delete('map.json');
            for (const [path, bytes] of writeProject(head, entries)) files.set(path, bytes);
          },
          'project.invalid terrain.json schema kept.0',
        ],
        ['a step of something that is gone', withStep({}), 'ok'],
        ['a sight line that turns to another target', withStep(TURNED, 2), 'ok'],
        [
          'the same in the first version, which has no such step',
          withStep(TURNED),
          'project.invalid studio.json schema schemaVersion',
        ],
        ...(
          [
            ['a step of the view that leaves', { thing: { of: 'view' }, kind: 'leaves', view }],
            ['a step of a drawing with a view', { view }],
            [
              'a ring that says not which',
              { thing: { of: 'drawing', id: 4, part: 'ring', ring: null } },
            ],
            ['a line that ends before it begins', { fromShare: 2, toShare: 1 }],
            ['a change into nothing', { kind: 'changes' }],
          ] as const
        ).map(
          ([name, change]) =>
            [
              name,
              withStep(change),
              'project.invalid studio.json schema videos.0.steps.0',
            ] as const,
        ),
        [
          'a step with an id above the highest',
          withStep({ id: 6 }),
          'project.invalid studio.json schema lastId',
        ],
        [
          'drawings of the first version that are no list',
          withOlderDrawings(null),
          'project.invalid drawings.json schema drawings',
        ],
        [
          'a group of the first version that is no name',
          withOlderDrawings([{ ...course, groupId: undefined, group: 5 }]),
          'project.invalid drawings.json schema drawings.0.groupId',
        ],
        [
          'an id above the highest',
          withDrawing({ id: 10 }),
          'project.invalid drawings.json schema lastId',
        ],
      ];
    for (const [name, change, expected] of cases) expect(outcome(change), name).toBe(expected);
  },
);

/** The format page. */
const page = `<!-- GENERATED: by \`pnpm exec vitest run packages/domain/src/formats/project.test.ts -u\` from packages/domain/src/schemas/project.ts and the test itself. Do not edit. -->

# Format: project file (version 1)

Everything a planner made on a map, in one file: drawings, kept sight lines and views, the studio, and later the tactical plan.

| | |
|---|---|
| File | \`<name>.miltiadis\`, a zip; its files are the entries below |
| \`kind\`, \`schemaVersion\` | \`project\`, \`1\`; each entry has a kind and a version of its own |
| Schema | [\`ProjectManifestV1\` and \`ProjectMapV1\`](../../packages/domain/src/schemas/project.ts), [\`ProjectDrawingsV2\`](../../packages/domain/src/schemas/drawings.ts), [\`ProjectGroupsV1\`](../../packages/domain/src/schemas/project-groups.ts), [\`ProjectTerrainV2\`](../../packages/domain/src/schemas/kept-terrain.ts), [\`ProjectStudioV2\`](../../packages/domain/src/schemas/studio.ts), [\`ProjectSheetsV1\`](../../packages/domain/src/schemas/map-sheet.ts) |
| Reader and writer | [\`readProject\` and \`writeProject\`](../../packages/domain/src/formats/project.ts) |
| Plan | [Map projects, section 2](../plans/map-projects.md) |

## Rules

- Every entry that this application writes is canonical JSON: UTF-8, a final newline, keys sorted by UTF-16 code units, whole numbers only, and each element of a list of objects on a line of its own.
- \`manifest.json\` has at most ${String(PROJECT_MANIFEST_MAX_BYTES)} bytes and lists every other entry but \`meta.json\`, once, in the order of the paths, with its size and SHA-256. A file with an entry missing, changed or not listed is refused as \`project.invalid\`.
- \`meta.json\` is advisory (application version and time of saving) and under no digest.
- An entry that the application does not know is kept byte for byte and written back.
- A manifest or a known entry with a \`schemaVersion\` above the known one is refused as \`project.newer-schema\`.
- \`drawings.json\` and \`terrain.json\` of version 1, from before \`groups.json\`, are upgraded as they are read: there a drawing had the name of its group in \`group\` and what was kept had no group. The names become groups with the ids 1, 2 and so on, in the order of their first drawings.
- An entry that is left out is one that has nothing in it.

## \`manifest.json\`

Every field is required.

${fieldTable(ProjectManifestV1)}

## \`map.json\`

Of class \`map\`. Every field is required.

${fieldTable(ProjectMapV1)}

## \`drawings.json\`

Of class \`map\`. Every field is required. A place is on WGS 84 in 10^-8 degree. A drawing whose size, sign or number of points is not that of its kind is refused, and so is an id that is there twice or above the highest.

${fieldTable(ProjectDrawingsV2)}

## \`groups.json\`

Of class \`map\`. Every field is required. Drawings and what is kept name their group by its id; an id that is not here counts as none. An id that is there twice or above the highest is refused.

${fieldTable(ProjectGroupsV1)}

## \`terrain.json\`

Of class \`map\`. Every field is required. The answers are worked out anew at every opening; the saved one only tells what another pack changed.

${fieldTable(ProjectTerrainV2)}

## \`studio.json\`

Of class \`map\`. Every field is required but \`targetMm\`. Version 2 lets a step change what is kept; without such a step version 1 is written, which an older application reads. A step names a thing by its id; one whose thing is gone is kept, and the studio says so. A step that has not what its thing needs is refused, and so is an id that is there twice or above the highest.

${fieldTable(ProjectStudioV2)}

## \`sheets.json\`

Of class \`map\`. Every field is required. The sheets themselves lie beside the pack ([map sheet](map-sheet-v1.md)) and are not in the project. One that is not there, or whose \`sha256\` is another, stays in the list, and the application says which is missing. A sheet that is there twice is refused.

${fieldTable(ProjectSheetsV1)}

## The store of the application

While a project is worked on it lies in the application's folder, not in its file: \`projects/<uid>/\` holds \`objects/<SHA-256>\`, every manifest and entry once, and states that name a manifest. \`head.json\` is the present state, \`head.previous.json\` the one before it and \`versions/<number>.json\` a kept version. Every field is required.

${fieldTable(ProjectStateV1)}
`;

test('the format page says what the schemas say', { tags: ['format'] }, async () => {
  await expect(page).toMatchFileSnapshot('../../../../docs/formats/project-v1.md');
});
