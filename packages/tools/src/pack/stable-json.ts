/**
 * The text of a JSON file of a pack: sorted keys, two spaces, LF, in the layout that the repository's
 * formatter keeps, so a committed pack stays as the builder wrote it.
 *
 * @remarks
 * Owns: `stableJson`.
 * Does not own: the canonical text that is hashed (`sortedJson` of the PMTiles writer).
 * Runs in: Node 24 and 26 only.
 */

/** The width of a line of the formatter. */
const WIDTH = 100;

function text(value: unknown, indent: string, taken: number): string {
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);
  const inner = `${indent}  `;
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    // A list of plain values stays on one line when it fits.
    if (value.every((item) => typeof item !== 'object' || item === null)) {
      const line = `[${value.map((item) => JSON.stringify(item)).join(', ')}]`;
      if (taken + line.length + 1 <= WIDTH) return line;
    }
    const items = value.map((item) => `${inner}${text(item, inner, inner.length)}`);
    return `[\n${items.join(',\n')}\n${indent}]`;
  }
  const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1));
  if (entries.length === 0) return '{}';
  const members = entries.map(([key, item]) => {
    const head = `${inner}${JSON.stringify(key)}: `;
    return `${head}${text(item, inner, head.length)}`;
  });
  return `{\n${members.join(',\n')}\n${indent}}`;
}

/** `value` as the text of a file, with a final newline. */
export function stableJson(value: unknown): string {
  return `${text(value, '', 0)}\n`;
}
