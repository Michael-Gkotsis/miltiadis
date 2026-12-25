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
import { KEPT_PART, type Asked } from './kept-part.ts';

type Ids = readonly number[];
type Amended = 'label' | 'isHidden' | 'groupId';

export interface KeptArranging {
  readonly rename: (id: number, label: string) => void;
  readonly hide: (ids: Ids, isHidden: boolean) => void;
  /** Puts them in a group, or in none, before another kept one in the order of the list, or last. */
  readonly place: (ids: Ids, groupId: number | null, beforeId: number | null) => void;
  readonly group: (ids: Ids, groupId: number | null) => void;
  readonly remove: (ids: Ids) => void;
  /** Whether any of them is in the group. */
  readonly isUsed: (groupId: number) => boolean;
  /** Whether its group keeps it from changes. */
  readonly isLocked: (id: number) => boolean;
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
  /** A list with the same ones in the same order is no change, and so no step of the undo. */
  const put = (kept: ReturnType<typeof list>): void => {
    document.change(KEPT_PART, (state) => {
      const isSame =
        kept.length === state.kept.length && kept.every((each, i) => each === state.kept[i]);
      return isSame ? state : { ...state, kept };
    });
  };
  /** Gives those of `its` other fields; one that has them already stays the same object. */
  const amend = (its: ReadonlySet<number>, to: Partial<Pick<Asked, Amended>>): void => {
    // SAFETY: the keys of a part of a kept one are those of its type.
    const keys = Object.keys(to) as Amended[];
    put(
      list().map((each) =>
        its.has(each.id) && keys.some((key) => each[key] !== to[key]) ? { ...each, ...to } : each,
      ),
    );
  };
  return {
    rename(id, label) {
      amend(free([id]), { label });
    },
    hide(ids, isHidden) {
      amend(new Set(ids), { isHidden });
    },
    place(ids, groupId, beforeId) {
      const its = free(ids);
      if (its.size === 0) return;
      const all = list();
      const from = beforeId === null ? -1 : all.findIndex(({ id }) => id === beforeId);
      const before = from < 0 ? undefined : all.slice(from).find(({ id }) => !its.has(id));
      const others = all.filter(({ id }) => !its.has(id));
      const at = before === undefined ? others.length : others.indexOf(before);
      const moved = all
        .filter(({ id }) => its.has(id))
        .map((each) => (each.groupId === groupId ? each : { ...each, groupId }));
      put([...others.slice(0, at), ...moved, ...others.slice(at)]);
    },
    group(ids, groupId) {
      amend(free(ids), { groupId });
    },
    isLocked: (id) => free([id]).size === 0,
    isUsed: (groupId) => list().some((each) => each.groupId === groupId),
    remove(ids) {
      const its = free(ids);
      put(list().filter(({ id }) => !its.has(id)));
    },
  };
}
