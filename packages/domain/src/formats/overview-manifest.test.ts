import { expect, test } from 'vitest';
import {
  OVERVIEW_ZOOM_MAX,
  OverviewManifestV1,
  type OverviewManifest,
} from '../schemas/overview-manifest.ts';
import { aPackLayer, aPackManifest } from '../testing/builders.ts';
import { fieldTable } from './format-page.testing.ts';
import { parseOverviewManifest } from './overview-manifest.ts';
import { PACK_MANIFEST_MAX_BYTES, parsePackManifest } from './pack-manifest.ts';

/** `TextEncoder` is in every runtime, but not in the language library that `domain` compiles with. */
declare const TextEncoder: new () => { encode(text: string): Uint8Array };

const file = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));

const basemap = { ...aPackLayer('basemap'), key: 'basemap' as const, minZoom: 4, maxZoom: 8 };
const elevation = { ...aPackLayer('elevation'), key: 'elevation' as const, minZoom: 4, maxZoom: 8 };
const { name, description, contentHash, builtOn, builder, extentE7, licence, attribution } =
  aPackManifest();

const overview: OverviewManifest = {
  kind: 'overview-pack',
  schemaVersion: 1,
  id: 'example-overview',
  name,
  description,
  fictional: true,
  contentHash,
  builtOn,
  builder,
  extentE7,
  sources: [
    {
      id: 'synthetic',
      title: 'Generated surface',
      role: 'elevation',
      licence,
      attribution,
      acquiredOn: null,
      fileSha256: contentHash,
      fileCount: 1,
    },
  ],
  licence,
  attribution,
  layers: [basemap, elevation],
  area: null,
};

/** What the parser said of `value`: `ok`, `other` for another kind, or the code, the reason and the field. */
function outcome(value: unknown): string {
  const read = parseOverviewManifest(file(value));
  if (read === null) return 'other';
  if (read.ok) return 'ok';
  const { code, data, field } = read.error;
  return [code, data['reason'], field].filter((part) => part !== undefined).join(' ');
}

const page =
  (): string => `<!-- GENERATED: by \`pnpm exec vitest run packages/domain/src/formats/overview-manifest.test.ts -u\` from packages/domain/src/schemas/overview-manifest.ts and the test itself. Do not edit. -->

# Format: overview pack manifest (version 1)

A coarse map of a large region, drawn under and between the terrain packs of the library. It is for orientation: nothing is calculated from it.

| | |
|---|---|
| File | \`manifest.json\` in the pack folder \`<name>.tpack/\` |
| \`kind\`, \`schemaVersion\` | \`overview-pack\`, \`1\` |
| Schema | [\`OverviewManifestV1\`](../../packages/domain/src/schemas/overview-manifest.ts) |
| Parser | [\`parseOverviewManifest\`](../../packages/domain/src/formats/overview-manifest.ts) |
| Plan | [M16 plan, T07](../plans/M16-neighbouring-packs.md) |

## Rules

- The file is UTF-8 JSON of at most ${String(PACK_MANIFEST_MAX_BYTES)} bytes, and every object is strict.
- It has no frame, no zone, no analysis grid and no stated error, so nothing can calculate with it. An application that knows only terrain packs refuses it.
- An \`overview-pack\` with a \`schemaVersion\` above 1 is refused as \`pack.newer-schema\`; every other refusal is \`pack.invalid\`.
- There is one archive of each key, and no zoom is above ${String(OVERVIEW_ZOOM_MAX)}, where terrain packs begin. Nearer in, the last zoom is drawn larger.
- The box is ordered, does not cross the antimeridian and ends at 85 degrees north and south.
- The layers of the vector tiles are those of a terrain pack, with only the larger water, roads and places.

## Fields

Every field is required.

${fieldTable(OverviewManifestV1)}
`;

test(
  'an overview is read as a kind of its own, is no terrain pack, and is refused when a rule is broken',
  { tags: ['format'] },
  async () => {
    const box = overview.extentE7;
    const cases: readonly (readonly [string, unknown, string])[] = [
      ['as it is', overview, 'ok'],
      ['of a split area', { ...overview, area: { id: 'large-area', name: 'Large area' } }, 'ok'],
      ['a terrain pack', aPackManifest(), 'other'],
      ['a list', [overview], 'other'],
      ['a later version', { ...overview, schemaVersion: 2 }, 'pack.newer-schema schemaVersion'],
      ['a frame', { ...overview, frame: aPackManifest().frame }, 'pack.invalid schema'],
      [
        'one key twice',
        { ...overview, layers: [basemap, basemap] },
        'pack.invalid duplicate-layer layers.1.key',
      ],
      [
        'too fine',
        { ...overview, layers: [basemap, { ...elevation, maxZoom: OVERVIEW_ZOOM_MAX + 1 }] },
        'pack.invalid schema layers.1.maxZoom',
      ],
      [
        'zooms reversed',
        { ...overview, layers: [{ ...basemap, minZoom: 6, maxZoom: 5 }, elevation] },
        'pack.invalid zoom-order layers.0.minZoom',
      ],
      [
        'a box off the map',
        { ...overview, extentE7: { ...box, maxLatE7: 86e7 } },
        'pack.invalid extent-order extentE7',
      ],
    ];
    for (const [title, value, expected] of cases) {
      expect.soft(outcome(value), title).toBe(expected);
    }
    // Nothing that works in a pack takes it.
    expect(parsePackManifest(file(overview)).ok).toBe(false);
    await expect(page()).toMatchFileSnapshot(
      '../../../../docs/formats/overview-pack-manifest-v1.md',
    );
  },
);
