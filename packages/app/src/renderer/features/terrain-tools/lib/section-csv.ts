/**
 * The figures of a section as a table file (M2 plan, T60).
 *
 * @remarks
 * Owns: its columns and its form: RFC 4180, UTF-8 with a mark, a point in decimals.
 * Does not own: saving it (`export:saveFile`) or the words of its columns (`shared/i18n`).
 * Runs in: Electron renderer.
 *
 * The figures are those of the calculation, one row for each station, and not the rounded ones on screen.
 */
import type { Geodetic, ReferenceSystemId } from '@miltiadis/domain';
import type { GroundKind } from '@/entities/ground/index.ts';
import { positionText } from '@/shared/lib/index.ts';
import { groundAt, type GroundRun } from './ground-runs.ts';
import { distanceMmAt, type Section } from './section.ts';

interface Columns {
  readonly distance: string;
  readonly ground: string;
  readonly line: string;
  /** Of the estimated height of what stands there. */
  readonly object: string;
  readonly slope: string;
  readonly kind: string;
  readonly latitude: string;
  readonly longitude: string;
  readonly reference: string;
  readonly kindOf: (kind: GroundKind) => string;
}

const cell = (text: string): string =>
  /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
const metres = (mm: number | null | undefined): string =>
  mm == null ? '' : (mm / 1000).toFixed(1);

export function sectionCsv(
  {
    section,
    placeAt,
  }: { readonly section: Section; readonly placeAt: (part: number) => Geodetic | null },
  {
    grades,
    runs,
  }: { readonly grades: readonly (number | null)[]; readonly runs: readonly GroundRun[] },
  system: ReferenceSystemId,
  words: Columns,
): Uint8Array {
  const { groundMm, lineMm, objects } = section;
  const last = groundMm.length - 1;
  const head = [
    `${words.distance} (m)`,
    `${words.ground} (m)`,
    ...(objects === undefined ? [] : [`${words.object} (m)`]),
    ...(lineMm === null ? [] : [`${words.line} (m)`]),
    `${words.slope} (°)`,
    words.kind,
    `${words.latitude} (WGS 84)`,
    `${words.longitude} (WGS 84)`,
    words.reference,
  ];
  const rows = groundMm.map((mm, i) => {
    const at = placeAt(i / last);
    const kind = groundAt(runs, i / last);
    return [
      metres(distanceMmAt(section, i)),
      metres(mm),
      ...(objects === undefined ? [] : [metres(objects[i]?.heightMm)]),
      ...(lineMm === null ? [] : [metres(lineMm[i])]),
      // To the next station; the last one repeats that of the one before.
      grades[Math.min(i, last - 1)]?.toFixed(1) ?? '',
      kind == null ? '' : words.kindOf(kind),
      at?.latDeg.toFixed(6) ?? '',
      at?.lonDeg.toFixed(6) ?? '',
      at === null ? '' : (positionText(system, at, 5).text ?? ''),
    ];
  });
  const text = [head, ...rows].map((row) => `${row.map(cell).join(',')}\r\n`).join('');
  // The mark tells spreadsheets that Greek letters are UTF-8.
  return new TextEncoder().encode(`\u{feff}${text}`);
}
