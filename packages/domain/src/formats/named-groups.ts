/**
 * Version 1 of `drawings.json` and `terrain.json`, from before groups were an entry of their own: a drawing
 * had the name of its group, and what was kept had none (ADR-0090).
 *
 * @remarks
 * Owns: making version 2 of them, and turning the names into groups with ids: always the same ones for the
 * same entry, so that a file where only some entries were saved anew still fits together.
 * Does not own: the entries as they are now (`../schemas/`) or their reading (`project.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: works on JSON that no schema has read yet, so it takes nothing for granted, and what it gives
 * goes through the schema.
 */

type Fields = Readonly<Record<string, unknown>>;

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The items of the entry `json` under `key`; none when it is something else. */
const itemsOf = (json: unknown, key: string): readonly unknown[] => {
  const items = isFields(json) ? json[key] : undefined;
  return Array.isArray(items) ? items : [];
};

/** The names of the groups in a `drawings.json` of version 1, in the order of their first drawings. */
export function groupNamesOf(json: unknown): readonly string[] {
  if (!isFields(json) || json['schemaVersion'] !== 1) return [];
  const names = itemsOf(json, 'drawings')
    .map((item) => (isFields(item) ? item['group'] : null))
    .filter((name) => typeof name === 'string');
  return [...new Set(names)];
}

/** The version 2 of `drawings.json`: a drawing names its group by the place of the name, from 1. */
export function drawingsFromV1(json: unknown): unknown {
  if (!isFields(json)) return json;
  const ids = new Map<unknown, number>(groupNamesOf(json).map((name, i) => [name, i + 1]));
  return {
    ...json,
    schemaVersion: 2,
    drawings: itemsOf(json, 'drawings').map((item) => {
      if (!isFields(item)) return item;
      const { group, ...others } = item;
      return { ...others, groupId: ids.get(group) ?? null };
    }),
  };
}

/** The version 2 of `terrain.json`: nothing that was kept is in a group. */
export const terrainFromV1 = (json: unknown): unknown =>
  isFields(json)
    ? {
        ...json,
        schemaVersion: 2,
        kept: itemsOf(json, 'kept').map((item) =>
          isFields(item) ? { ...item, groupId: null } : item,
        ),
      }
    : json;
