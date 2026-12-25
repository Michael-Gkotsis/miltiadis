import { expect, test } from 'vitest';
import type { DataError } from '../core/errors.ts';
import type { Result } from '../core/result.ts';
import { frameHashOf, gridFrameOf } from '../geo/grid-frame.ts';
import { packFrameOf } from '../geo/pack-frame.ts';
import { GRID_MAX_CELLS, PackManifestV2 } from '../schemas/pack-manifest-v2.ts';
import { PACK_ZOOM_MAX, PackManifestV3 } from '../schemas/pack-manifest-v3.ts';
import { PackManifestV4, type GridLayer, type PackManifest } from '../schemas/pack-manifest-v4.ts';
import { PackManifestV1 } from '../schemas/pack-manifest.ts';
import { TerrainPatchV1 } from '../schemas/terrain-patch.ts';
import { aPackLayer, aPackManifest } from '../testing/builders.ts';
import { fieldTable } from './format-page.testing.ts';
import frozenV1AsV4 from './migrations/terrain-pack-manifest-v1-as-v4.json?raw';
import frozenV1 from './migrations/terrain-pack-manifest-v1.json?raw';
import frozenV2AsV4 from './migrations/terrain-pack-manifest-v2-as-v4.json?raw';
import frozenV2 from './migrations/terrain-pack-manifest-v2.json?raw';
import frozenV3AsV4 from './migrations/terrain-pack-manifest-v3-as-v4.json?raw';
import frozenV3 from './migrations/terrain-pack-manifest-v3.json?raw';
import { PACK_MANIFEST_MAX_BYTES, parsePackManifest } from './pack-manifest.ts';
import { parseTerrainPatch, TERRAIN_PATCH_MAX_BYTES } from './terrain-patch.ts';
import { packFieldsV4, storedPackManifest, type PackFieldV4 } from './written-manifest.ts';

/** `TextEncoder` is in every runtime, but not in the language library that `domain` compiles with. */
declare const TextEncoder: new () => { encode(text: string): Uint8Array };

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);

const file = (value: unknown): Uint8Array => utf8(JSON.stringify(value));

/** What the parser said of `bytes`: `ok`, or the code, the reason and the field. */
function outcome(
  bytes: Uint8Array,
  parse: (bytes: Uint8Array) => Result<unknown, DataError> = parsePackManifest,
): string {
  const read = parse(bytes);
  if (read.ok) return 'ok';
  const { code, data, field } = read.error;
  return [code, data['reason'], field].filter((part) => part !== undefined).join(' ');
}

const manifest = aPackManifest();
const basemap = aPackLayer('basemap');
const elevation = aPackLayer('elevation');

test(
  'a manifest is read from its bytes, and a newer version is told apart from a broken one',
  { tags: ['format'] },
  () => {
    const written = aPackManifest({ name: 'Παράδειγμα' });
    expect(parsePackManifest(file(written))).toEqual({ ok: true, value: written });

    const newer = 'pack.newer-schema schemaVersion';
    const broken = 'pack.invalid schema';
    const brokenBytes = file(manifest);
    brokenBytes[brokenBytes.indexOf(0x45)] = 0xff; // the `E` of the name: never a byte of UTF-8
    const cases: readonly (readonly [string, Uint8Array, string])[] = [
      ['version 5', file({ ...manifest, schemaVersion: 5 }), newer],
      ['version 6, other shape', file({ kind: 'terrain-pack', schemaVersion: 6 }), newer],
      ['version 4 that says 1', file({ ...manifest, schemaVersion: 1 }), `${broken} sources.0`],
      ['version 4 that says 2', file({ ...manifest, schemaVersion: 2 }), `${broken} sources.0`],
      ['version 4 that says 3', file({ ...manifest, schemaVersion: 3 }), `${broken} sources.0`],
      ['version 0', file({ ...manifest, schemaVersion: 0 }), `${broken} schemaVersion`],
      ['version as text', file({ ...manifest, schemaVersion: '2' }), `${broken} schemaVersion`],
      ['version 1.5', file({ ...manifest, schemaVersion: 1.5 }), `${broken} schemaVersion`],
      ['another kind', file({ kind: 'scenario', schemaVersion: 2 }), `${broken} kind`],
      ['a list', file([manifest]), broken],
      ['null', file(null), broken],
      ['cut short', file(manifest).slice(0, -1), 'pack.invalid not-json'],
      ['not UTF-8', brokenBytes, 'pack.invalid not-utf8'],
    ];
    for (const [name, bytes, expected] of cases) {
      expect.soft(outcome(bytes), name).toBe(expected);
    }
  },
);

test(
  'a manifest that breaks a rule across its fields is refused with the field',
  { tags: ['format'] },
  () => {
    const box = manifest.extentE7;
    const frame = manifest.frame;
    const tight = {
      minLonE7: 211_348_855,
      minLatE7: 370_100_089,
      maxLonE7: 211_925_530,
      maxLatE7: 370_562_418,
    };
    const cases: readonly (readonly [string, object, string])[] = [
      ['one zoom only', { layers: [{ ...basemap, minZoom: 15 }, elevation] }, 'ok'],
      [
        'a key twice',
        { layers: [basemap, elevation, { ...basemap, path: 'other.pmtiles' }] },
        'pack.invalid duplicate-layer layers.2.key',
      ],
      ['no basemap', { layers: [elevation] }, 'pack.invalid missing-layer layers'],
      ['no elevation', { layers: [basemap] }, 'pack.invalid missing-layer layers'],
      [
        'zooms reversed',
        { layers: [basemap, { ...elevation, minZoom: 12, maxZoom: 11 }] },
        'pack.invalid zoom-order layers.1.minZoom',
      ],
      [
        'west not below east',
        { extentE7: { ...box, minLonE7: box.maxLonE7 } },
        'pack.invalid extent-order extentE7',
      ],
      [
        'south above north',
        { extentE7: { ...box, minLatE7: box.maxLatE7 + 1 } },
        'pack.invalid extent-order extentE7',
      ],
      [
        // The corners of the frame by PROJ 9.8.1, in degrees times 10^7, rounded outwards.
        'the smallest box around the frame',
        { extentE7: tight },
        'ok',
      ],
      [
        'a box one unit short in the north',
        { extentE7: { ...tight, maxLatE7: tight.maxLatE7 - 1 } },
        'pack.invalid extent-frame extentE7',
      ],
      [
        'a box one unit short in the west',
        { extentE7: { ...tight, minLonE7: tight.minLonE7 + 1 } },
        'pack.invalid extent-frame extentE7',
      ],
      [
        'a box one unit short in the south',
        { extentE7: { ...tight, minLatE7: tight.minLatE7 + 1 } },
        'pack.invalid extent-frame extentE7',
      ],
      [
        'a box one unit short in the east',
        { extentE7: { ...tight, maxLonE7: tight.maxLonE7 - 1 } },
        'pack.invalid extent-frame extentE7',
      ],
      [
        'a frame of 99,840 m, too wide for the box',
        { frame: { ...frame, widthM: 99_840 } },
        'pack.invalid extent-frame extentE7',
      ],
      [
        'a frame above 100 km',
        { frame: { ...frame, widthM: 100_352 } },
        'pack.invalid schema frame.widthM',
      ],
      [
        'a frame of 10,000 km',
        { frame: { ...frame, heightM: 512 * 20_000 } },
        'pack.invalid schema frame.heightM',
      ],
      [
        'a frame that lies nowhere',
        { frame: { ...frame, originEastingM: 512 * 1e12 } },
        'pack.invalid frame-place frame',
      ],
      [
        'a frame beyond the pole',
        { frame: { ...frame, originNorthingM: 512 * 19_530 } },
        'pack.invalid frame-place frame',
      ],
      [
        'origin off the 512 m lattice',
        { frame: { ...frame, originNorthingM: frame.originNorthingM + 1 } },
        'pack.invalid schema frame.originNorthingM',
      ],
    ];
    for (const [name, change, expected] of cases) {
      expect.soft(outcome(file({ ...manifest, ...change })), name).toBe(expected);
    }
  },
);

test(
  'a hostile manifest is refused: too large, an unknown key, or a file outside the pack folder',
  { tags: ['security'] },
  () => {
    const text = JSON.stringify(manifest);
    const padded = (size: number): Uint8Array => utf8(text + ' '.repeat(size - text.length));
    expect(outcome(padded(PACK_MANIFEST_MAX_BYTES)), 'at the limit').toBe('ok');
    expect(outcome(padded(PACK_MANIFEST_MAX_BYTES + 1))).toBe('pack.invalid too-large');
    expect(outcome(utf8('['.repeat(500_000))), 'deep nesting').toMatch(/^pack\.invalid /);

    const paths = [
      '../x.pmtiles',
      '..',
      '/etc/x.pmtiles',
      'sub/x.pmtiles',
      'sub\\x.pmtiles',
      'c:x.pmtiles',
      '\\\\host\\share\\x.pmtiles',
      '%2e%2e%2fx.pmtiles',
      'x.pmtiles/..',
      'x.pmtiles\n',
      'x.pmtiles\u0000',
      '.pmtiles',
      'manifest.json',
    ];
    for (const path of paths) {
      const change = { layers: [basemap, { ...elevation, path }] };
      expect
        .soft(outcome(file({ ...manifest, ...change })), JSON.stringify(path))
        .toBe('pack.invalid schema layers.1.path');
    }

    // Written as text: an object literal cannot hold an own `__proto__` key.
    const unknown: readonly (readonly [string, string])[] = [
      ['top', text.replace('{', '{"extra":1,')],
      ['__proto__', text.replace('{', '{"__proto__":{"fictional":false},')],
      ['layer', text.replace('"key":', '"url":"x","key":')],
      ['frame', text.replace('"utmZone":', '"__proto__":1,"utmZone":')],
      ['source', text.replace('"role":', '"path":"/etc","role":')],
    ];
    for (const [name, changed] of unknown) {
      expect.soft(outcome(utf8(changed)), name).toMatch(/^pack\.invalid schema/);
    }

    // What a log may hold of the refusal carries no text of the file (STD-LOG-02).
    const read = parsePackManifest(
      file({ ...manifest, 'Secret Place': 1, name: '', description: 'Secret Place' }),
    );
    expect(read.ok).toBe(false);
    if (read.ok) return;
    const { code, data, message, field } = read.error;
    expect(JSON.stringify({ code, data, message, field })).not.toContain('Secret');
  },
);

test(
  'versions 1 to 3 read as version 4, and the steps to it never change',
  { tags: ['format'] },
  () => {
    for (const [old, asV4] of [
      [frozenV1, frozenV1AsV4],
      [frozenV2, frozenV2AsV4],
      [frozenV3, frozenV3AsV4],
    ] as const) {
      const read = parsePackManifest(utf8(old));
      expect(read).toEqual({ ok: true, value: JSON.parse(asV4) as unknown });
    }
    // The way back: what uses nothing new is stored as version 3, and anything new keeps version 4.
    const plain = JSON.parse(frozenV3AsV4) as PackManifest;
    expect(storedPackManifest(plain)).toEqual(JSON.parse(frozenV3));
    const part = { id: 'west', name: 'West', contentHash: plain.contentHash };
    const said = { crs: null, shapes: 'height', verticalDatum: null } as const;
    const news: readonly (readonly [PackFieldV4, Partial<PackManifest>])[] = [
      ['isEstimate', { sources: plain.sources.map((one) => ({ ...one, isEstimate: true })) }],
      ['objects', { layers: [...plain.layers, { ...basemap, key: 'objects' }] }],
      ['joinedFrom', { joinedFrom: [part] }],
      ['area', { area: { id: 'large', name: 'Large', part: 1, parts: 2 } }],
      ['height', { originals: plain.originals.map((one) => ({ ...one, said })) }],
    ];
    for (const [field, change] of news) {
      const changed = { ...plain, ...change };
      expect.soft(packFieldsV4(changed)).toEqual([field]);
      expect.soft(storedPackManifest(changed)).toBe(changed);
    }
  },
);

/** The better heights of a patch, whose source is that of version 2. */
const patchSource = {
  id: 'heights',
  title: 'Generated heights',
  role: 'elevation',
  licence: 'CC0-1.0',
  attribution: 'Synthetic data.',
  acquiredOn: '2025-06-01',
  fileSha256: manifest.contentHash,
  verticalErrorMm: 1500,
  verticalErrorBasis: 'declared-by-user',
  nativeCellMm: 1000,
} as const;

const source: PackManifest['sources'][number] = {
  ...patchSource,
  fileCount: 2,
  isEstimate: false,
  difference: { rmsMm: 13, p95Mm: 25, largestMm: 410, places: 1_000_000 },
};

const gridLayer: GridLayer = {
  key: 'elevation',
  format: 'gridstore',
  file: 'elevation.tgs',
  bytes: 4096,
  contentHash: manifest.contentHash,
  nativeLevel: 0,
  planes: ['value', 'max'],
  sourceIxs: [0],
  verticalErrorMm: 1500,
  acquiredOn: '2025-06-01',
  saturatedCells: 0,
};

test(
  'an analysis grid that is not on the frame of the pack, or hides an error, is refused',
  { tags: ['format'] },
  () => {
    const onPack = gridFrameOf(packFrameOf(manifest), 1000);
    const frame = { ...onPack, frameHash: frameHashOf(onPack) };
    const classes = [
      { code: 0, key: 'open', label: 'Open ground' },
      { code: 7, key: 'water', label: 'Water' },
    ];
    const landcover = { ...gridLayer, key: 'landcover', file: 'landcover.tgs', planes: ['value'] };
    const grid = {
      frame,
      layers: [gridLayer, landcover],
      surfaceClasses: classes,
      quantisation: 'floor(m*100+0.5)',
      objects: null,
    };
    const surface = { ...gridLayer, key: 'surface', file: 'surface.tgs' };
    const objects = {
      ...{ withHeight: 14, withFloors: 37, withTypical: 1153 },
      ...{ floorMm: 3000, typicalMm: 8000 },
    };
    const blocks = { ...basemap, key: 'objects', path: 'objects.pmtiles' };
    const good = { ...manifest, sources: [source], analysisGrid: grid };
    const kept = {
      sourceIx: 0,
      name: 'Υψόμετρα.tif',
      path: 'originals/0/dem.tif',
      bytes: 10,
      sha256: manifest.contentHash,
      said: { crs: 'EPSG:2100', shapes: null, verticalDatum: null },
    };
    const coarse = { ...gridFrameOf(packFrameOf(manifest), 2000) };
    const withLayer = (change: object): object => ({
      ...good,
      analysisGrid: { ...grid, layers: [{ ...gridLayer, ...change }, landcover] },
    });
    const withGrid = (change: object): object => ({
      ...good,
      analysisGrid: { ...grid, ...change },
    });
    const at = 'analysisGrid';
    const cases: readonly (readonly [string, object, string])[] = [
      ['a good one', good, 'ok'],
      [
        'another cell size, all else in step',
        withGrid({ frame: { ...coarse, frameHash: frameHashOf(coarse) } }),
        'ok',
      ],
      [
        'one row short',
        withGrid({ frame: { ...frame, rows: frame.rows - 1 } }),
        `pack.invalid grid-frame ${at}.frame.rows`,
      ],
      [
        'the hash of another frame',
        withGrid({ frame: { ...frame, frameHash: frameHashOf(coarse) } }),
        `pack.invalid grid-frame ${at}.frame.frameHash`,
      ],
      [
        'a cell off the ladder',
        withGrid({ frame: { ...frame, cellMm: 3000 } }),
        `pack.invalid schema ${at}.frame.cellMm`,
      ],
      [
        'the file of another layer',
        withLayer({ file: 'canopy.tgs' }),
        `pack.invalid grid-layer ${at}.layers.0.file`,
      ],
      [
        'a file outside the folder',
        withLayer({ file: '../elevation.tgs' }),
        `pack.invalid schema ${at}.layers.0.file`,
      ],
      [
        'a level above the last',
        withLayer({ nativeLevel: frame.levelCount }),
        `pack.invalid grid-layer ${at}.layers.0.nativeLevel`,
      ],
      [
        'a source that is not there',
        withLayer({ sourceIxs: [0, 1] }),
        `pack.invalid grid-source ${at}.layers.0.sourceIxs`,
      ],
      [
        'an error smaller than that of its source',
        withLayer({ verticalErrorMm: 1499 }),
        `pack.invalid grid-source ${at}.layers.0.verticalErrorMm`,
      ],
      [
        'heights without a stated error',
        { ...good, sources: [{ ...source, verticalErrorMm: null, verticalErrorBasis: null }] },
        'pack.invalid grid-source sources.0.verticalErrorMm',
      ],
      [
        'an error that rests on nothing',
        { ...good, sources: [{ ...source, verticalErrorBasis: null }] },
        'pack.invalid error-basis sources.0.verticalErrorBasis',
      ],
      ['estimated buildings', withGrid({ layers: [gridLayer, surface, landcover], objects }), 'ok'],
      [
        'estimated buildings that no layer holds',
        withGrid({ objects }),
        `pack.invalid objects ${at}.objects`,
      ],
      [
        'a building higher than the grid can hold',
        withGrid({ objects: { ...objects, typicalMm: 63_501 } }),
        `pack.invalid schema ${at}.objects.typicalMm`,
      ],
      [
        'blocks of nothing',
        { ...good, layers: [basemap, elevation, blocks] },
        'pack.invalid objects layers',
      ],
      [
        'the third of two parts',
        { ...good, area: { id: 'large', name: 'Large', part: 3, parts: 2 } },
        'pack.invalid area area.part',
      ],
      [
        'no typical height, though one pack was built',
        withGrid({
          layers: [gridLayer, surface, landcover],
          objects: { ...objects, typicalMm: null },
        }),
        `pack.invalid objects ${at}.objects`,
      ],
      [
        'one of three parts of an area, itself joined from packs of other typical heights',
        {
          ...withGrid({
            layers: [gridLayer, surface, landcover],
            objects: { ...objects, typicalMm: null },
          }),
          joinedFrom: [{ id: 'west', name: 'West', contentHash: manifest.contentHash }],
          area: { id: 'large', name: 'Large', part: 3, parts: 3 },
        },
        'ok',
      ],
      [
        'a kept file of heights',
        { ...good, originals: [{ ...kept, said: { ...kept.said, shapes: 'height' } }] },
        'ok',
      ],
      ['a file kept', { ...good, originals: [kept] }, 'ok'],
      [
        'a file of no source',
        { ...good, originals: [{ ...kept, sourceIx: 1 }] },
        'pack.invalid originals originals.0.sourceIx',
      ],
      [
        'two files in one place',
        { ...good, originals: [kept, { ...kept, path: 'originals/0/DEM.tif' }] },
        'pack.invalid originals originals.1.path',
      ],
      ...['originals/0/../x', '../0/x', 'originals/0/.x', 'originals/x', 'originals/0/a/b/c'].map(
        (path) =>
          [
            `a file at ${path}`,
            { ...good, originals: [{ ...kept, path }] },
            'pack.invalid schema originals.0.path',
          ] as const,
      ),
      ['no heights', withGrid({ layers: [landcover] }), `pack.invalid missing-layer ${at}.layers`],
      [
        'land cover without classes',
        withGrid({ surfaceClasses: [] }),
        `pack.invalid grid-classes ${at}.surfaceClasses`,
      ],
      [
        'one code for two classes',
        withGrid({ surfaceClasses: [classes[0], { ...classes[1], code: 0 }] }),
        `pack.invalid grid-classes ${at}.surfaceClasses`,
      ],
    ];
    for (const [name, change, expected] of cases) {
      expect.soft(outcome(file(change)), name).toBe(expected);
    }
  },
);

test(
  'the manifest of a patch is read, and refused when its parts contradict each other',
  { tags: ['format'] },
  () => {
    const patch = {
      kind: 'terrain-patch',
      schemaVersion: 1,
      patchId: 'p0001',
      packId: manifest.id,
      frameHash: manifest.contentHash,
      name: 'Λόφος',
      source: patchSource,
      madeFrom: { crs: 'GGRS87 / Greek Grid', verticalDatum: null, files: 2 },
      verticalDatum: 'EGM2008',
      footprint: { col0: 512, row0: 0, cols: 1000, rows: 700 },
      layers: [gridLayer],
      contentHash: gridLayer.contentHash,
      seam: {
        samples: 340,
        meanOffsetMm: -120,
        rmsOffsetMm: 300,
        p95AbsOffsetMm: 610,
        maxAbsOffsetMm: 900,
      },
      noDataCells: 0,
      terrainModelVersion: 1,
    };
    expect(parseTerrainPatch(file(patch))).toEqual({ ok: true, value: patch });
    const said = (change: object): string =>
      outcome(file({ ...patch, ...change }), parseTerrainPatch);
    expect.soft(said({ schemaVersion: 2 })).toBe('patch.newer-schema schemaVersion');
    expect.soft(said({ extra: 1 })).toMatch(/^patch\.invalid schema/);
    expect.soft(said({ patchId: '../p1' })).toBe('patch.invalid schema patchId');
    const cases: readonly (readonly [object, string])[] = [
      [
        { source: { ...patchSource, verticalErrorMm: null, verticalErrorBasis: null } },
        'error-basis source.verticalErrorMm',
      ],
      [{ footprint: { ...patch.footprint, col0: 65_000 } }, 'footprint footprint.cols'],
      [{ layers: [{ ...gridLayer, key: 'canopy' }] }, 'grid-layer layers.0.key'],
      [{ layers: [{ ...gridLayer, sourceIxs: [1] }] }, 'grid-layer layers.0.sourceIxs'],
      [{ layers: [{ ...gridLayer, verticalErrorMm: 1 }] }, 'grid-layer layers.0.verticalErrorMm'],
      [{ contentHash: '0'.repeat(64) }, 'content-hash contentHash'],
    ];
    for (const [change, expected] of cases) {
      expect.soft(said(change), expected).toBe(`patch.invalid ${expected}`);
    }
  },
);

/** The head of a generated page. */
const generatedFrom = (schema: string): string =>
  `<!-- GENERATED: by \`pnpm exec vitest run packages/domain/src/formats/pack-manifest.test.ts -u\` from packages/domain/src/schemas/${schema} and the test itself. Do not edit. -->`;

/** The format page of version 1, which old packs have. */
function pageOfV1(): string {
  return `${generatedFrom('pack-manifest.ts')}

# Format: terrain pack manifest (version 1)

What a terrain pack holds: its identity, the frame in its working zone, the magnetic values, the sources with their licences, and one entry for each map archive.

| | |
|---|---|
| File | \`manifest.json\` in the pack folder \`<name>.tpack/\`, beside the archives it lists |
| \`kind\`, \`schemaVersion\` | \`terrain-pack\`, \`1\` |
| Schema | [\`PackManifestV1\` and \`PackLayerV1\`](../../packages/domain/src/schemas/pack-manifest.ts) |
| Parser | [\`parsePackManifest\`](../../packages/domain/src/formats/pack-manifest.ts) |
| Current version | [Version 4](terrain-pack-manifest-v4.md); a version 1 file is read as version 4 and is never rewritten |
| Plan | [M1 plan 3.1 to 3.3 and 3.11](../plans/M01-offline-map.md) |

## Rules

A pack comes from another person's machine, so a reader takes the manifest through \`parsePackManifest\` only.

- The file is UTF-8 JSON of at most ${String(PACK_MANIFEST_MAX_BYTES)} bytes.
- Every object is strict: an unknown field is refused.
- A \`terrain-pack\` with a \`schemaVersion\` above 4 is refused as \`pack.newer-schema\`; every other refusal is \`pack.invalid\`.
- \`layers[].path\` is a flat file name, so it has no folder separator and no \`..\`.
- Each layer key occurs once; \`basemap\` and \`elevation\` are present.
- \`minZoom\` is not above \`maxZoom\`.
- In \`extentE7\` the west edge is below the east edge and the south edge below the north edge. The box holds the whole frame: its four corners, and the points where its edges cross the central meridian of the zone.
- The frame lies within 6 degrees of the central meridian of its zone.
- The parser does not open the archives: their sizes and digests are checked against the files by whoever reads them.

## Fields

Every field is required.

${fieldTable(PackManifestV1)}
`;
}

/** The format page of version 2. */
function pageOfV2(): string {
  return `${generatedFrom('pack-manifest-v2.ts')}

# Format: terrain pack manifest (version 2)

Version 1 with the analysis grid, which holds the heights that sight lines and slopes are computed from, and with the stated error of every source.

| | |
|---|---|
| File | \`manifest.json\` in the pack folder \`<name>.tpack/\`; the files of the analysis grid lie in its folder \`grid/\` |
| \`kind\`, \`schemaVersion\` | \`terrain-pack\`, \`2\` |
| Schema | [\`PackManifestV2\`](../../packages/domain/src/schemas/pack-manifest-v2.ts) |
| Parser | [\`parsePackManifest\`](../../packages/domain/src/formats/pack-manifest.ts) |
| Current version | [Version 4](terrain-pack-manifest-v4.md); a version 2 file is read as version 4 and is never rewritten |
| Step from version 1 | [\`packManifestV1ToV2\`](../../packages/domain/src/formats/migrations/pack-manifest-v1-to-v2.ts): \`analysisGrid\` and the new fields of sources and layers are null |
| Plan | [M2 plan 3.1 to 3.3](../plans/M02-terrain-analysis.md) |

## Rules

The rules of [version 1](terrain-pack-manifest-v1.md) hold, and these:

- \`verticalErrorMm\` and \`verticalErrorBasis\` of a source are both null or both stated.
- The frame of the analysis grid is the rectangle of \`frame\` in cells of \`cellMm\`: zone, hemisphere, origin, columns, rows, level count and \`frameHash\` all follow from those two and are refused when they do not.
- Each key of a grid layer occurs once, its file is \`<key>.tgs\`, and \`elevation\` is present. Every layer holds the plane \`value\`.
- \`nativeLevel\` is below \`levelCount\`.
- Every source behind the grid layer \`elevation\` states its error, and the error of the layer is the largest of them.
- \`surfaceClasses\` has entries exactly when there is a \`landcover\` layer. Codes and keys occur once, and no key is \`default\`.

## Fields

Every field is required.

${fieldTable(PackManifestV2)}
`;
}

/** The format page of version 3. */
function pageOfV3(): string {
  return `${generatedFrom('pack-manifest-v3.ts')}

# Format: terrain pack manifest (version 3)

Version 2 with what the pack kept of its files: whether it is exact, the files it was made of, and how far its heights are from theirs.

| | |
|---|---|
| File | \`manifest.json\` in the pack folder \`<name>.tpack/\`; kept files lie in its folder \`originals/\` |
| \`kind\`, \`schemaVersion\` | \`terrain-pack\`, \`3\` |
| Schema | [\`PackManifestV3\`](../../packages/domain/src/schemas/pack-manifest-v3.ts) |
| Parser | [\`parsePackManifest\`](../../packages/domain/src/formats/pack-manifest.ts) |
| Current version | [Version 4](terrain-pack-manifest-v4.md); a version 3 file is read as version 4 and is never rewritten |
| Step from version 2 | [\`packManifestV2ToV3\`](../../packages/domain/src/formats/migrations/pack-manifest-v2-to-v3.ts): \`quality\` and each \`difference\` are null, \`originals\` is empty |
| Decision | [ADR-0088](../decisions/0088-exact-packs-beside-smaller-ones.md) |

## Rules

The rules of [version 2](terrain-pack-manifest-v2.md) and [version 1](terrain-pack-manifest-v1.md) hold, and these:

- The cell of level 0 may also be 125 mm, and an archive may go to zoom ${String(PACK_ZOOM_MAX)}.
- \`sourceIx\` of an original names an entry of \`sources\`. Each \`path\` occurs once, also where capital letters are not told apart.
- Files that belong together, such as those of a shapefile, share a numbered folder under \`originals/\` and keep their names as far as these are plain letters, digits, dots, dashes and underscores.
- \`difference\` compares, at the middle of every cell of the source inside the pack, the height that the pack gives there with that of the source. Places that a later source lies over, or that touch one, are left out. Heights with trees and buildings have the worst figures of their files.
- The originals are under their own SHA-256 values and outside \`contentHash\`: the same map with and without them is the same pack.

## Fields

Every field is required.

${fieldTable(PackManifestV3)}
`;
}

/** The format page of version 4. */
function pageOfV4(): string {
  return `${generatedFrom('pack-manifest-v4.ts')}

# Format: terrain pack manifest (version 4)

Version 3 with what is estimated in a pack, and with the packs that it was joined from or cut with.

| | |
|---|---|
| File | \`manifest.json\` in the pack folder \`<name>.tpack/\` |
| \`kind\`, \`schemaVersion\` | \`terrain-pack\`, \`4\` |
| Schema | [\`PackManifestV4\`](../../packages/domain/src/schemas/pack-manifest-v4.ts) |
| Parser | [\`parsePackManifest\`](../../packages/domain/src/formats/pack-manifest.ts) |
| Step from version 3 | [\`packManifestV3ToV4\`](../../packages/domain/src/formats/migrations/pack-manifest-v3-to-v4.ts): \`isEstimate\` is false, \`objects\` and \`area\` are null, \`joinedFrom\` is empty |
| Decision | [ADR-0094](../decisions/0094-estimated-buildings-and-woods.md) |

## Rules

The rules of [version 3](terrain-pack-manifest-v3.md) and the versions before it hold, and these:

- With \`analysisGrid.objects\` the grid has a layer \`surface\`, which holds the estimated buildings and woods. What only they hide is called probably hidden.
- An archive \`objects\` comes only with \`analysisGrid.objects\`.
- \`isEstimate\` is general: it marks the canopy map and the outlines whose heights were worked out, and also ground that a filter found among laser points.
- The counts of a joined pack are the sums of its parts, so a building across a border may count twice.
- \`area.part\` is at most \`area.parts\`.
- A builder writes version 3 for a pack that uses none of the new fields (\`storedPackManifest\`). The application refuses a pack with a field that it cannot show yet as one of a newer version.
- \`contentHash\` covers \`analysisGrid.objects\` where it is not null; \`isEstimate\`, \`joinedFrom\` and \`area\` are outside it.

## Fields

Every field is required.

${fieldTable(PackManifestV4)}
`;
}

/** The format page of a patch. */
function pageOfPatch(): string {
  return `${generatedFrom('terrain-patch.ts')}

# Format: terrain patch manifest (version 1)

Better heights for a part of a terrain pack, which the planner added. The pack itself is not changed.

| | |
|---|---|
| File | \`patch.json\` in \`patches/<patchId>/\` of the pack folder, beside \`elevation.tgs\`; for a pack that cannot be written, the same tree in the application's own folder |
| \`kind\`, \`schemaVersion\` | \`terrain-patch\`, \`1\` |
| Schema | [\`TerrainPatchV1\`](../../packages/domain/src/schemas/terrain-patch.ts) |
| Parser | [\`parseTerrainPatch\`](../../packages/domain/src/formats/terrain-patch.ts) |
| Plan | [M2 plan 3.3](../plans/M02-terrain-analysis.md) |

## Rules

- The file is UTF-8 JSON of at most ${String(TERRAIN_PATCH_MAX_BYTES)} bytes, and every object is strict.
- A \`terrain-patch\` with a \`schemaVersion\` above 1 is refused as \`patch.newer-schema\`; every other refusal is \`patch.invalid\`.
- The source states its vertical error, and the error of the layer is the same.
- The footprint ends within ${String(GRID_MAX_CELLS)} cells of the origin on both sides.
- There is one layer, \`elevation\`, whose only source is the \`source\` of the patch, and \`contentHash\` is that of the layer.
- Whoever opens the patch compares \`packId\`, \`frameHash\` and \`verticalDatum\` with those of the pack.

## Fields

Every field is required.

${fieldTable(TerrainPatchV1)}
`;
}

test('the format pages say what the schemas say', { tags: ['format'] }, async () => {
  const folder = '../../../../docs/formats/';
  await expect(pageOfV1()).toMatchFileSnapshot(`${folder}terrain-pack-manifest-v1.md`);
  await expect(pageOfV2()).toMatchFileSnapshot(`${folder}terrain-pack-manifest-v2.md`);
  await expect(pageOfV3()).toMatchFileSnapshot(`${folder}terrain-pack-manifest-v3.md`);
  await expect(pageOfV4()).toMatchFileSnapshot(`${folder}terrain-pack-manifest-v4.md`);
  await expect(pageOfPatch()).toMatchFileSnapshot(`${folder}terrain-patch-v1.md`);
});
