/**
 * What the group of a drawing says over the drawing itself (`docs/plans/left-panel.md` section 3).
 *
 * @remarks
 * Owns: whether a drawing is off the map or kept from changes, by its own word or by that of its group.
 * Every reader asks here, so that a drawing keeps its own choice while its group is hidden or locked.
 * Does not own: the groups (`entities/map-project`).
 * Runs in: Electron renderer, without the DOM.
 */
import type { Group } from '@/entities/map-project/index.ts';
import type { Measurement } from './measurement.ts';

/** What is shown of the drawings: the groups, and the only ones that are looked at, if any. */
export interface Showing {
  readonly groups: readonly Group[];
  readonly onlyIds?: ReadonlySet<number> | null;
}

type Member = Pick<Measurement, 'groupId' | 'isHidden' | 'isLocked'>;

/** The group of a drawing; one that is gone counts as none. */
export const groupOf = (
  groups: readonly Group[],
  { groupId }: Pick<Member, 'groupId'>,
): Group | undefined =>
  groupId === null ? undefined : groups.find((group) => group.id === groupId);

/** The group that something new goes into: `id`, unless it is gone, hidden or locked. */
export function openGroup(groups: readonly Group[], id: number | null): number | null {
  const found = groupOf(groups, { groupId: id });
  return found === undefined || found.isHidden || found.isLocked ? null : found.id;
}

/** Whether it is left off the map. */
export const isOff = (
  { groups, onlyIds = null }: Showing,
  drawing: Member & Pick<Measurement, 'id'>,
): boolean =>
  onlyIds === null
    ? drawing.isHidden === true || groupOf(groups, drawing)?.isHidden === true
    : !onlyIds.has(drawing.id);

/** Whether nothing of it can be changed. */
export const isHeld = (groups: readonly Group[], drawing: Member): boolean =>
  drawing.isLocked || groupOf(groups, drawing)?.isLocked === true;
