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

/** The names of the groups in a `drawings.json` of version 1, in the order of their first drawings. */
export function groupNamesOf(json: unknown): readonly string[] {
  if (!isFields(json) || json['schemaVersion'] !== 1) return [];
  const items: unknown = json['drawings'];
  const names = (Array.isArray(items) ? items : [])
    .map((item: unknown) => (isFields(item) ? item['group'] : null))
    .filter((name) => typeof name === 'string');
  return [...new Set(names)];
}

/** `json` as version 2, with `change` made to each item under `key`. What is no list stays, to be refused. */
function upgraded(json: unknown, key: string, change: (item: Fields) => Fields): unknown {
  if (!isFields(json)) return json;
  const items = json[key];
  return {
    ...json,
    schemaVersion: 2,
    [key]: Array.isArray(items)
      ? items.map((item: unknown) => (isFields(item) ? change(item) : item))
      : items,
  };
}

/** The version 2 of `drawings.json`: a drawing names its group by the place of the name, from 1. */
export function drawingsFromV1(json: unknown): unknown {
  const ids = new Map<unknown, number>(groupNamesOf(json).map((name, i) => [name, i + 1]));
  return upgraded(json, 'drawings', ({ group, ...others }) => ({
    ...others,
    // A group that is no name has no id, and the schema refuses the drawing.
    groupId: group === null ? null : ids.get(group),
  }));
}

/** The version 2 of `terrain.json`: nothing that was kept is in a group. */
export const terrainFromV1 = (json: unknown): unknown =>
  upgraded(json, 'kept', (item) => ({ ...item, groupId: null }));
