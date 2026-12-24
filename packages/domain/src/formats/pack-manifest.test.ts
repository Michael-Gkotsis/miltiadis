import { expect, test } from 'vitest';
import * as z from 'zod/mini';
import { PackManifestV1 } from '../schemas/pack-manifest.ts';
import { aPackLayer, aPackManifest } from '../testing/builders.ts';
import { PACK_MANIFEST_MAX_BYTES, parsePackManifest } from './pack-manifest.ts';

/** `TextEncoder` is in every runtime, but not in the language library that `domain` compiles with. */
declare const TextEncoder: new () => { encode(text: string): Uint8Array };

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);

const file = (value: unknown): Uint8Array => utf8(JSON.stringify(value));

/** What the parser said of `bytes`: `ok`, or the code, the reason and the field. */
function outcome(bytes: Uint8Array): string {
  const read = parsePackManifest(bytes);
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
      ['version 2', file({ ...manifest, schemaVersion: 2 }), newer],
      ['version 3, other shape', file({ kind: 'terrain-pack', schemaVersion: 3 }), newer],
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

/** A node of an exported JSON Schema. */
type Node = Readonly<Record<string, unknown>>;

/** The limits a node sets, in words; the safe-integer bounds of `z.int()` are left out. */
function limits(node: Node): string {
  const count = (key: string): number | undefined => node[key] as number | undefined;
  const range = (low: number | undefined, high: number | undefined, of: string): string[] => {
    const least = low === undefined || low === Number.MIN_SAFE_INTEGER ? undefined : String(low);
    const most = high === undefined || high === Number.MAX_SAFE_INTEGER ? undefined : String(high);
    if (least !== undefined && most !== undefined) return [`${least} to ${most}${of}`];
    if (least !== undefined) return [`at least ${least}${of}`];
    return most === undefined ? [] : [`at most ${most}${of}`];
  };
  const found = [
    ...range(count('minimum'), count('maximum'), ''),
    ...range(count('minLength'), count('maxLength'), ' characters'),
    ...range(count('minItems'), count('maxItems'), ' entries'),
    ...(node['exclusiveMinimum'] === 0 ? ['above 0'] : []),
    ...(node['multipleOf'] === undefined ? [] : [`a multiple of ${String(count('multipleOf'))}`]),
    ...(typeof node['pattern'] === 'string' ? [`matching \`${node['pattern']}\``] : []),
  ];
  return found.map((limit) => `, ${limit}`).join('');
}

/** The type of the value a node accepts, in words. */
function valueOf(node: Node): string {
  if (node['const'] !== undefined)
    return `\`${JSON.stringify(node['const']).replaceAll('"', '')}\``;
  if (Array.isArray(node['enum']))
    return node['enum'].map((entry) => `\`${String(entry)}\``).join(' or ');
  if (Array.isArray(node['anyOf'])) return (node['anyOf'] as Node[]).map(valueOf).join(' or ');
  const type = String(node['type']);
  if (type === 'array') return `list of ${valueOf(node['items'] as Node)}${limits(node)}`;
  const word = { string: 'text', boolean: 'true or false' }[type] ?? type;
  return `${word}${limits(node)}`;
}

/** One table row for each property below `node`, the nested ones under dotted names. */
function rows(node: Node, prefix: string): string[] {
  const properties = (node['properties'] ?? {}) as Readonly<Record<string, Node>>;
  return Object.entries(properties).flatMap(([name, child]) => {
    const path = `${prefix}${name}`;
    const items = child['items'] as Node | undefined;
    return [
      `| \`${path}\` | ${valueOf(child)} | ${String(child['description'])} |`,
      ...rows(child, `${path}.`),
      ...(items === undefined ? [] : rows(items, `${path}[].`)),
    ];
  });
}

/** The format page, from the schema and the limit of the parser. */
function formatPage(): string {
  return `<!-- GENERATED: by \`pnpm exec vitest run packages/domain/src/formats/pack-manifest.test.ts -u\` from packages/domain/src/schemas/pack-manifest.ts and the test itself. Do not edit. -->

# Format: terrain pack manifest (version 1)

What a terrain pack holds: its identity, the frame in its working zone, the magnetic values, the sources with their licences, and one entry for each map archive.

| | |
|---|---|
| File | \`manifest.json\` in the pack folder \`<name>.tpack/\`, beside the archives it lists |
| \`kind\`, \`schemaVersion\` | \`terrain-pack\`, \`1\` |
| Schema | [\`PackManifestV1\` and \`PackLayerV1\`](../../packages/domain/src/schemas/pack-manifest.ts) |
| Parser | [\`parsePackManifest\`](../../packages/domain/src/formats/pack-manifest.ts) |
| Plan | [M1 plan 3.1 to 3.3 and 3.11](../plans/M01-offline-map.md) |

## Rules

A pack comes from another person's machine, so a reader takes the manifest through \`parsePackManifest\` only.

- The file is UTF-8 JSON of at most ${String(PACK_MANIFEST_MAX_BYTES)} bytes.
- Every object is strict: an unknown field is refused.
- A \`terrain-pack\` with a \`schemaVersion\` above 1 is refused as \`pack.newer-schema\`; every other refusal is \`pack.invalid\`.
- \`layers[].path\` is a flat file name, so it has no folder separator and no \`..\`.
- Each layer key occurs once; \`basemap\` and \`elevation\` are present.
- \`minZoom\` is not above \`maxZoom\`.
- In \`extentE7\` the west edge is below the east edge and the south edge below the north edge. The box holds the whole frame: its four corners, and the points where its edges cross the central meridian of the zone.
- The frame lies within 6 degrees of the central meridian of its zone.
- The parser does not open the archives: their sizes and digests are checked against the files by whoever reads them.

## Fields

Every field is required.

| Field | Value | Meaning |
|---|---|---|
${rows(z.toJSONSchema(PackManifestV1), '').join('\n')}
`;
}

test(
  'the format page of the manifest says what the schema says',
  { tags: ['format'] },
  async () => {
    await expect(formatPage()).toMatchFileSnapshot(
      '../../../../docs/formats/terrain-pack-manifest-v1.md',
    );
  },
);
