/**
 * What the list does to kept lines and views, one or several, each a step of the undo.
 *
 * @remarks
 * Owns: the changes of the project's kept ones that need no card and no answer.
 * Does not own: putting them on the map, which follows from the project (`keep-in-project.ts`), or the
 * groups (`entities/map-project`).
 * Runs in: Electron renderer, without the DOM.
 * Pattern: Command (STD-PAT-02).
 *
 * They go through the project and not through the tools, so that one step can hold drawings as well.
 */
import { GROUPS_PART, type ProjectDocument } from '@/entities/map-project/index.ts';
import { KEPT_PART } from './kept-part.ts';

type Ids = readonly number[];

export interface KeptArranging {
  readonly rename: (id: number, label: string) => void;
  readonly hide: (ids: Ids, isHidden: boolean) => void;
  /** Puts them in a group, or in none, before another kept one in the order of the list, or last. */
  readonly place: (ids: Ids, groupId: number | null, beforeId: number | null) => void;
  readonly group: (ids: Ids, groupId: number | null) => void;
  readonly remove: (ids: Ids) => void;
  /** Whether any of them is in the group. */
  readonly isUsed: (groupId: number) => boolean;
}

/** Works on the kept ones of `document`; those in a locked group stay as they are, but can be hidden. */
export function createKeptArranging(document: ProjectDocument): KeptArranging {
  const list = () => document.get(KEPT_PART).kept;
  const free = (ids: Ids): ReadonlySet<number> => {
    const { groups } = document.get(GROUPS_PART);
    const locked = new Set(groups.filter(({ isLocked }) => isLocked).map(({ id }) => id));
    return new Set(
      list()
        .filter(({ id, groupId }) => ids.includes(id) && (groupId === null || !locked.has(groupId)))
        .map(({ id }) => id),
    );
  };
  const put = (kept: ReturnType<typeof list>): void => {
    document.change(KEPT_PART, (state) => ({ ...state, kept }));
  };
  return {
    rename(id, label) {
      const its = free([id]);
      if (its.size > 0) put(list().map((each) => (its.has(each.id) ? { ...each, label } : each)));
    },
    hide(ids, isHidden) {
      const its = new Set(ids);
      if (its.size > 0)
        put(list().map((each) => (its.has(each.id) ? { ...each, isHidden } : each)));
    },
    place(ids, groupId, beforeId) {
      const its = free(ids);
      if (its.size === 0) return;
      const all = list();
      const from = beforeId === null ? -1 : all.findIndex(({ id }) => id === beforeId);
      const before = from < 0 ? undefined : all.slice(from).find(({ id }) => !its.has(id));
      const others = all.filter(({ id }) => !its.has(id));
      const at = before === undefined ? others.length : others.indexOf(before);
      const moved = all.filter(({ id }) => its.has(id)).map((each) => ({ ...each, groupId }));
      put([...others.slice(0, at), ...moved, ...others.slice(at)]);
    },
    group(ids, groupId) {
      const its = free(ids);
      if (its.size > 0) put(list().map((each) => (its.has(each.id) ? { ...each, groupId } : each)));
    },
    isUsed: (groupId) => list().some((each) => each.groupId === groupId),
    remove(ids) {
      const its = free(ids);
      if (its.size > 0) put(list().filter(({ id }) => !its.has(id)));
    },
  };
}
