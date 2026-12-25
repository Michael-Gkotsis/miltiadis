import { expect, test } from 'vitest';
import { MapSheetV1, type MapSheet } from '../schemas/map-sheet.ts';
import { fieldTable } from './format-page.testing.ts';
import { MAP_SHEET_MAX_BYTES, parseMapSheet } from './map-sheet.ts';

/** `TextEncoder` is in every runtime, but not in the library `domain` compiles with. */
declare const TextEncoder: new () => { encode(text: string): Uint8Array };

const point = (id: number, x: number, y: number): object => ({
  id,
  at: { xMilli: x * 1000, yMilli: y * 1000 },
  isUsed: true,
  east: 512_000_000 + x * 2000,
  north: 4_096_000_000 - y * 2000,
});

const placed = {
  by: 'points',
  grid: 'wgs84-utm',
  utmZone: 34,
  paper: 'flat',
  offMm: 1200,
  points: [point(1, 100, 100), point(2, 900, 100), point(3, 100, 700)],
};

const sheet = {
  kind: 'map-sheet',
  schemaVersion: 1,
  sheetId: 's0001',
  packId: 'example-pack',
  name: 'Φύλλο 1',
  source: 'Own drawing',
  marking: '',
  file: {
    format: 'pdf',
    name: 'sheet.pdf',
    bytes: 1000,
    sha256: 'a'.repeat(64),
    page: 1,
    dpi: 300,
    layersOff: [],
    widthPx: 1000,
    heightPx: 800,
    isKept: true,
  },
  placed,
  margin: null,
  isWhiteClear: false,
  picture: {
    bytes: 5000,
    sha256: 'b'.repeat(64),
    minZoom: 5,
    maxZoom: 16,
    pixelMm: 2000,
    extentE7: {
      minLonE7: 211_300_000,
      minLatE7: 370_000_000,
      maxLonE7: 211_500_000,
      maxLatE7: 370_200_000,
    },
  },
} as unknown as MapSheet;

const outcome = (change: object): string => {
  const read = parseMapSheet(new TextEncoder().encode(JSON.stringify({ ...sheet, ...change })));
  if (read.ok) return 'ok';
  const { code, data, field } = read.error;
  return [code, data['reason'], field].filter((part) => part !== undefined).join(' ');
};

test(
  'the record of a map sheet is read, and one that breaks a rule is refused with the field',
  { tags: ['format'] },
  () => {
    const { file, picture } = sheet;
    const [first] = placed.points;
    const at = { xMilli: 0, yMilli: 0 };
    const cases: readonly (readonly [object, string])[] = [
      [{}, 'ok'],
      [{ placed: { by: 'file', crs: 'EPSG:2100' }, margin: [at, at, at, at] }, 'ok'],
      [{ schemaVersion: 2, more: 1 }, 'sheet.newer-schema schemaVersion'],
      [{ more: 1 }, 'sheet.invalid schema '],
      [{ sheetId: '../s0001' }, 'sheet.invalid schema sheetId'],
      [{ file: { ...file, format: 'png' } }, 'sheet.invalid file file.page'],
      [{ file: { ...file, dpi: null } }, 'sheet.invalid file file.dpi'],
      [{ placed: { ...placed, utmZone: null } }, 'sheet.invalid zone placed.utmZone'],
      [{ placed: { ...placed, points: [first, first] } }, 'sheet.invalid points placed.points'],
      [
        { placed: { ...placed, points: [first, point(2, 1001, 0)] } },
        'sheet.invalid points placed.points',
      ],
      [{ margin: [at, at, at, { ...at, yMilli: 800_001 }] }, 'sheet.invalid margin margin'],
      [{ picture: { ...picture, minZoom: 17 } }, 'sheet.invalid zoom picture.minZoom'],
      [
        { picture: { ...picture, extentE7: { ...picture.extentE7, maxLatE7: 370_000_000 } } },
        'sheet.invalid extent picture.extentE7',
      ],
    ];
    for (const [change, expected] of cases) {
      expect.soft(outcome(change), expected).toBe(expected.trimEnd());
    }
  },
);

const page = `<!-- GENERATED: by \`pnpm exec vitest run packages/domain/src/formats/map-sheet.test.ts -u\` from packages/domain/src/schemas/map-sheet.ts and the test itself. Do not edit. -->

# Format: map sheet (version 1)

A map from a drawing program, a scan or a photograph, placed on the ground beside a terrain pack. It is only looked at: no height and no distance is read from it. The pack itself is not changed.

| | |
|---|---|
| File | \`sheet.json\` in \`sheets/<sheetId>/\` of the pack folder, beside \`sheet.pmtiles\` and, when \`file.isKept\` is true, \`source\`, a copy of the file; for a pack that cannot be written, the same tree in the application's own folder |
| \`kind\`, \`schemaVersion\` | \`map-sheet\`, \`1\` |
| Schema | [\`MapSheetV1\`](../../packages/domain/src/schemas/map-sheet.ts) |
| Parser | [\`parseMapSheet\`](../../packages/domain/src/formats/map-sheet.ts) |
| Plan | [M15 reconcile](../progress/M15-reconcile.md) |

## Rules

- The file is UTF-8 JSON of at most ${String(MAP_SHEET_MAX_BYTES)} bytes, and every object is strict.
- A \`map-sheet\` with a \`schemaVersion\` above 1 is refused as \`sheet.newer-schema\`; every other refusal is \`sheet.invalid\`.
- \`file.page\` and \`file.dpi\` are stated exactly for a PDF, and \`placed.utmZone\` exactly for a grid with zones.
- The ids of the points differ, and points and margin lie on the sheet.
- The fit is not saved: \`placeSheet\` works it out from the points, the same on every machine.
- Whoever opens the sheet compares \`packId\` with that of the pack, and the size with \`sheet.pmtiles\`. The digest tells one state of a sheet from another; it is not worked out at each opening.

## Fields

Every field is required.

${fieldTable(MapSheetV1)}
`;

test('the format page of a map sheet says what the schema says', { tags: ['format'] }, async () => {
  await expect(page).toMatchFileSnapshot('../../../../docs/formats/map-sheet-v1.md');
});
