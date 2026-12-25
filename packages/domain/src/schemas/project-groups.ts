/**
 * The entry `groups.json` of a project, version 1: the groups that a planner sorts drawings and kept lines
 * and views into (`docs/plans/left-panel.md` section 3; ADR-0090).
 *
 * @remarks
 * Owns: `ProjectGroupsV1`. A member names its group by id in its own entry (`drawings.json`,
 * `terrain.json`); an id that no group here has counts as no group.
 * Does not own: the project around it (`project.ts`), or what a hidden or locked group does (the interface).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: as `project.ts`.
 */
import * as z from 'zod/mini';
import { text, whole } from './primitives.ts';

const GroupV1 = z.strictObject({
  id: whole(1, 1_000_000_000).check(
    z.describe('Identifier in this entry; no other group ever has it.'),
  ),
  name: text(400).check(z.describe('Name that the planner gave.')),
  isHidden: z
    .boolean()
    .check(z.describe('Whether its members are left off the map, whatever each of them says.')),
  isLocked: z
    .boolean()
    .check(z.describe('Whether its members are kept from changes, whatever each of them says.')),
});

/** The entry `groups.json`, version 1. */
export const ProjectGroupsV1 = z
  .strictObject({
    kind: z.literal('project-groups').check(z.describe('Entry kind; always project-groups.')),
    schemaVersion: z
      .literal(1)
      .check(z.describe('Version of this entry; this schema reads only 1.')),
    lastId: whole(0, 1_000_000_000).check(
      z.describe('The highest id that a group has had; no id is used again.'),
    ),
    groups: z
      .array(GroupV1)
      .check(z.maxLength(10_000), z.describe('The groups, in the order of their list.')),
  })
  .check(
    z.refine(
      ({ groups, lastId }) =>
        new Set(groups.map(({ id }) => id)).size === groups.length &&
        groups.every(({ id }) => id <= lastId),
      { path: ['lastId'] },
    ),
  );

/** The parsed entry `groups.json`. */
export type ProjectGroups = z.infer<typeof ProjectGroupsV1>;
