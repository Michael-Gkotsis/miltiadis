/**
 * `datacard.md`: what a pack holds, where it came from and what it must not be used for, as Markdown
 * made from the manifest (M1 plan 3.1, 4.9).
 *
 * @remarks
 * Owns: the text of the data card.
 * Does not own: the values, which are the manifest's.
 * Runs in: Node 24 and 26 only.
 *
 * SECURITY: titles, licences and notices are text of the person who builds the pack. Line breaks, pipes
 * and angle brackets are taken out of them, so they cannot add headings, cells or markup.
 */
import type { PackManifest } from '@miltiadis/domain';

/** Text of the configuration as one plain line. */
const plain = (value: string): string =>
  value
    .replace(/[\r\n]+/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\|/g, '\\|');

const degrees = (e7: number): string => (e7 / 1e7).toFixed(5);

const micro = (value: number): string => (value / 1e6).toFixed(3);

const table = (head: readonly string[], rows: readonly (readonly string[])[]): string[] =>
  [head, head.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`);

const inMetres = (mm: number): string => `${String(mm / 1000)} m`;

/** Millimetres as metres with as many digits as they are worth. */
const apart = (mm: number): string => `${(mm / 1000).toFixed(3)} m`;

/** How far the heights of the pack are from those of its files, where that was measured. */
function differences({ sources }: PackManifest): string[] {
  const rows = sources.flatMap(({ title, difference }) =>
    difference === null
      ? []
      : [
          [
            plain(title),
            apart(difference.rmsMm),
            apart(difference.p95Mm),
            apart(difference.largestMm),
            String(difference.places),
          ],
        ],
  );
  if (rows.length === 0) return [];
  return [
    'Difference between the heights of the pack and those of its files, at every cell of the files:',
    '',
    ...table(['File', 'Root mean square', '95 of 100 within', 'Largest', 'Places'], rows),
    '',
  ];
}

/** Where the heights of buildings and woods came from that nobody surveyed. */
function estimates(objects: NonNullable<PackManifest['analysisGrid']>['objects']): string[] {
  if (objects === null) return [];
  const { withHeight, withFloors, withTypical, floorMm, typicalMm } = objects;
  const each = (mm: number | null): string => (mm === null ? 'different heights' : inMetres(mm));
  return [
    'Buildings and trees have estimated heights and stand as solid blocks:',
    '',
    `- ${String(withHeight)} buildings with the height in the map data`,
    `- ${String(withFloors)} buildings with their number of floors, ${each(floorMm)} for each`,
    `- ${String(withTypical)} buildings with neither, at the typical height of ${each(typicalMm)}`,
    '',
  ];
}

/** What analysis can count on, or that it cannot. */
function gridSection(manifest: PackManifest): string[] {
  const { analysisGrid: grid, sources } = manifest;
  const title = ['## Heights for analysis', ''];
  if (grid === null) return [...title, 'None: this pack only shows a map.', ''];
  const heights = grid.layers.find(({ key }) => key === 'elevation');
  const basis = sources[heights?.sourceIxs[0] ?? 0]?.verticalErrorBasis ?? '-';
  return [
    ...title,
    ...table(
      ['Layer', 'Cell', 'Levels from', 'Bytes', 'Cells cut to 63.5 m'],
      grid.layers.map((layer) => [
        layer.key,
        inMetres(grid.frame.cellMm << layer.nativeLevel),
        String(layer.nativeLevel),
        String(layer.bytes),
        String(layer.saturatedCells),
      ]),
    ),
    '',
    `Stated vertical error: ${inMetres(heights?.verticalErrorMm ?? 0)} root mean square (${basis}).`,
    '',
    ...differences(manifest),
    ...estimates(grid.objects),
  ];
}

/** The data card of `manifest`. */
export function datacard(manifest: PackManifest): string {
  const { frame, extentE7, magnetic, builder, layers, sources, grid } = manifest;
  const fictional = manifest.fictional
    ? ['**Fictional terrain.** Every height, road, building and name in this pack is made up.', '']
    : [];
  return [
    `# Data card: ${plain(manifest.name)}`,
    '',
    ...fictional,
    plain(manifest.description),
    '',
    '## The pack',
    '',
    `- Identifier: \`${manifest.id}\``,
    `- Content hash: \`${manifest.contentHash}\``,
    `- Built on ${manifest.builtOn} by pack builder ${builder.version}, GDAL ${builder.gdal}, PROJ ${builder.proj}`,
    ...(manifest.quality === null
      ? []
      : [
          manifest.quality === 'exact'
            ? '- Exact: every pixel of the pictures and the finest worthwhile cells of the heights'
            : '- Smaller: heights and pictures are brought to fewer cells to save space',
        ]),
    `- Original files in the pack: ${manifest.originals.length === 0 ? 'none' : String(manifest.originals.length)}`,
    `- Licence: ${plain(manifest.licence)}`,
    `- Attribution: ${plain(manifest.attribution)}`,
    '',
    '## Position and datum',
    '',
    `- Working grid: UTM zone ${String(frame.utmZone)}${frame.hemisphere} on WGS 84, south-west corner ${String(frame.originEastingM)} E ${String(frame.originNorthingM)} N, ${String(frame.widthM)} by ${String(frame.heightM)} m`,
    `- Box in WGS 84: ${degrees(extentE7.minLatE7)} to ${degrees(extentE7.maxLatE7)} north, ${degrees(extentE7.minLonE7)} to ${degrees(extentE7.maxLonE7)} east`,
    `- Vertical datum: ${manifest.verticalDatum}`,
    `- Largest grid scale error: ${String(grid.maxScaleErrorPpm)} ppm`,
    `- Magnetic declination at the centre: ${micro(magnetic.declinationMicroDeg)} degrees east on ${magnetic.evaluatedOn}, changing ${micro(magnetic.annualChangeMicroDeg)} degrees a year (${magnetic.model}, valid to ${magnetic.validUntil})`,
    '',
    '## Layers',
    '',
    ...table(
      ['Layer', 'Encoding', 'Zooms', 'Tiles', 'Bytes', 'Source cell'],
      layers.map((layer) => [
        layer.key,
        layer.encoding,
        `${String(layer.minZoom)} to ${String(layer.maxZoom)}`,
        String(layer.tileCount),
        String(layer.bytes),
        layer.sourceCellMm === null ? '-' : `${(layer.sourceCellMm / 1000).toFixed(2)} m`,
      ]),
    ),
    '',
    ...gridSection(manifest),
    '## Sources',
    '',
    ...table(
      ['Source', 'Use', 'Licence', 'Attribution', 'Obtained', 'SHA-256'],
      sources.map((source) => [
        plain(source.title),
        source.role,
        plain(source.licence),
        plain(source.attribution),
        source.acquiredOn ?? '-',
        source.fileSha256,
      ]),
    ),
    '',
    '## Known limits',
    '',
    '- The display elevation is a picture for hillshade. No height, slope or sight line is read from it.',
    layers.some((layer) => layer.noDataFilled)
      ? '- Cells without data are filled for display: small holes from their edges, the rest at 0 m.'
      : '- Every cell of the frame had elevation data.',
    '- Ground outside the frame is drawn at 0 m.',
    '- Positions, shapes and names are only as good as the sources.',
    '',
  ].join('\n');
}
