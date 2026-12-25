/**
 * The field table of a format page, from the schema of the format (STD-CMT-21).
 *
 * @remarks
 * Owns: how a schema reads as a table of fields, values and meanings.
 * Does not own: the rest of a page, which the test of each format writes.
 * Runs in: tests only.
 */
import * as z from 'zod/mini';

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

/** What a node is one of: a value or null, or one of several objects. */
const choicesOf = (node: Node): readonly Node[] | null =>
  ((node['anyOf'] ?? node['oneOf']) as Node[] | undefined) ?? null;

/** The type of the value a node accepts, in words. */
function valueOf(node: Node): string {
  if (node['const'] !== undefined)
    return `\`${JSON.stringify(node['const']).replaceAll('"', '')}\``;
  if (Array.isArray(node['enum']))
    return node['enum'].map((entry) => `\`${String(entry)}\``).join(' or ');
  const choices = choicesOf(node);
  if (choices !== null) return [...new Set(choices.map(valueOf))].join(' or ');
  const type = String(node['type']);
  if (type === 'array') return `list of ${valueOf(node['items'] as Node)}${limits(node)}`;
  const word = { string: 'text', boolean: 'true or false' }[type] ?? type;
  return `${word}${limits(node)}`;
}

/** One table row for each property below `node`, the nested ones under dotted names; each choice in turn. */
function rows(node: Node, prefix: string): string[] {
  const choices = choicesOf(node);
  if (choices !== null) return [...new Set(choices.flatMap((choice) => rows(choice, prefix)))];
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

/** The table of every field of `schema`. */
export function fieldTable(schema: z.core.$ZodType): string {
  const head = ['| Field | Value | Meaning |', '|---|---|---|'];
  return [...head, ...rows(z.toJSONSchema(schema), '')].join('\n');
}
