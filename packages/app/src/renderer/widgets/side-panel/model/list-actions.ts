/**
 * What the list of the Drawings panel does to its rows and groups (`docs/plans/left-panel.md` sections 3, 4).
 *
 * @remarks
 * Owns: joining drawings with kept lines and views, so that one action takes both in one step of the undo.
 * Does not own: how each kind changes (`features/measure`, `features/terrain-tools`) or the groups
 * (`entities/map-project`).
 * Runs in: Electron renderer, without the DOM.
 * Pattern: Command (STD-PAT-02).
 */
import {
  createGroups,
  type Group,
  type Groups,
  type ProjectDocument,
} from '@/entities/map-project/index.ts';
import type { MeasureSession } from '@/features/measure/index.ts';
import {
  KEPT_PART,
  type KeptArranging,
  type TerrainTools,
} from '@/features/terrain-tools/index.ts';

type Of = 'drawing' | 'kept';

/** Both kinds count their own ids, so a row is named by its kind and its id. */
export const keyOf = (of: Of, id: number): string => `${of}:${String(id)}`;

export function rowOfKey(key: string): { readonly of: Of; readonly id: number } {
  const [of, id] = key.split(':');
  return { of: of === 'kept' ? 'kept' : 'drawing', id: Number(id) };
}

const idsOf = (keys: readonly string[], of: Of): readonly number[] =>
  keys
    .map(rowOfKey)
    .filter((row) => row.of === of)
    .map(({ id }) => id);

type Keys = readonly string[];

export interface ListActions {
  readonly groups: Groups;
  /** To hide something ends `showOnly`, which goes before what is hidden by itself. */
  readonly hide: (keys: Keys, isHidden: boolean) => void;
  /** Has them on the map for certain: also a group that is hidden is shown, and what else was left off. */
  readonly reveal: (keys: Keys) => void;
  /** Kept lines and views have no lock of their own; that of their group holds for them. */
  readonly lock: (keys: Keys, isLocked: boolean) => void;
  readonly remove: (keys: Keys) => void;
  readonly rename: (key: string, name: string) => void;
  readonly group: (keys: Keys, groupId: number | null) => void;
  /** Puts them in a group before the row `beforeKey` of the same kind, or last. */
  readonly place: (keys: Keys, groupId: number | null, beforeKey: string | null) => void;
  /**
   * Makes a group of them, or an empty one of no keys, with a name from its number; gives its id. Of keys that
   * are all locked it makes none.
   */
  readonly makeGroup: (keys: Keys, nameOf: (number: string) => string) => number | null;
  /** Takes the group away with what is in it. What is locked stays, and the group with it. */
  readonly removeGroup: (id: number, members: Keys) => void;
  /** What is drawn or kept next goes into it, or into none. */
  readonly setNextGroup: (id: number | null) => void;
  /** Shows these alone; with `null` again all that is not hidden. */
  readonly showOnly: (keys: Keys | null) => void;
  /** Shows everything, also what is hidden by itself or with its group. */
  readonly showAll: () => void;
}

export function createListActions(
  document: ProjectDocument,
  session: MeasureSession,
  tools: TerrainTools,
  kept: KeptArranging,
): ListActions {
  const groups = createGroups(document);
  /** Runs what concerns each kind, where there is any of it, as one step. */
  const both = (
    keys: Keys,
    ofDrawings: (ids: readonly number[]) => void,
    ofKept: (ids: readonly number[]) => void,
  ): void => {
    const [drawings, others] = [idsOf(keys, 'drawing'), idsOf(keys, 'kept')];
    document.inOneStep(() => {
      if (drawings.length > 0) ofDrawings(drawings);
      if (others.length > 0) ofKept(others);
    });
  };
  const { arrange } = session;
  const group: ListActions['group'] = (keys, groupId) => {
    both(
      keys,
      (ids) => {
        arrange.group(ids, groupId);
      },
      (ids) => {
        kept.group(ids, groupId);
      },
    );
  };
  const remove: ListActions['remove'] = (keys) => {
    both(keys, arrange.remove, kept.remove);
  };
  /** All that can be in a group. */
  const members = (): readonly {
    readonly key: string;
    readonly groupId: number | null;
    readonly isHidden?: boolean | undefined;
  }[] => [
    ...session.store
      .getState()
      .committed.map((each) => ({ ...each, key: keyOf('drawing', each.id) })),
    ...document.get(KEPT_PART).kept.map((each) => ({ ...each, key: keyOf('kept', each.id) })),
  ];
  const hide: ListActions['hide'] = (keys, isHidden) => {
    both(
      keys,
      (ids) => {
        session.hide(ids, isHidden);
      },
      (ids) => {
        kept.hide(ids, isHidden);
      },
    );
  };
  const showOnly: ListActions['showOnly'] = (keys) => {
    session.showOnly(keys === null ? null : idsOf(keys, 'drawing'));
    tools.showOnly(keys === null ? null : idsOf(keys, 'kept'));
    if (keys !== null) tools.bringBack(idsOf(keys, 'kept'));
  };
  const isOnly = (): boolean => session.store.getState().onlyIds !== null;
  const revealWith = (keys: Keys, its: readonly Group[]): void => {
    // Said only where it holds, as it chooses anew what is seen.
    if (isOnly()) showOnly(null);
    document.inOneStep(() => {
      hide(keys, false);
      for (const { id, isHidden } of its) if (isHidden) session.setGroupHidden(id, false);
    });
    tools.bringBack(idsOf(keys, 'kept'));
  };
  return {
    groups,
    reveal(keys) {
      const chosen = new Set(keys);
      const ids = new Set(
        members()
          .filter(({ key }) => chosen.has(key))
          .map(({ groupId }) => groupId),
      );
      revealWith(
        keys,
        groups.list().filter(({ id }) => ids.has(id)),
      );
    },
    group,
    remove,
    hide(keys, isHidden) {
      if (isHidden && isOnly()) showOnly(null);
      hide(keys, isHidden);
    },
    lock(keys, isLocked) {
      arrange.lock(idsOf(keys, 'drawing'), isLocked);
    },
    rename(key, name) {
      const { of, id } = rowOfKey(key);
      if (of === 'drawing') session.update(id, { label: name });
      else kept.rename(id, name);
    },
    place(keys, groupId, beforeKey) {
      const before = beforeKey === null ? null : rowOfKey(beforeKey);
      // In a group the drawings stand before the kept ones, so among drawings a kept one goes first of its own.
      const firstKept = (): number | null =>
        document.get(KEPT_PART).kept.find((each) => each.groupId === groupId)?.id ?? null;
      const beforeOf = (of: Of): number | null => {
        if (before?.of === of) return before.id;
        return before?.of === 'drawing' ? firstKept() : null;
      };
      both(
        keys,
        (ids) => {
          arrange.place(ids, groupId, beforeOf('drawing'));
        },
        (ids) => {
          kept.place(ids, groupId, beforeOf('kept'));
        },
      );
    },
    makeGroup(keys, nameOf) {
      const isLocked = (key: string): boolean => {
        const { of, id } = rowOfKey(key);
        return of === 'drawing' ? session.isLocked(id) : kept.isLocked(id);
      };
      if (keys.length > 0 && keys.every(isLocked)) return null;
      const number = 1 + Math.max(0, ...groups.list().map(({ id }) => id));
      const lastUsed = members().reduce((most, { groupId }) => Math.max(most, groupId ?? 0), 0);
      let made = 0;
      document.inOneStep(() => {
        made = groups.add(nameOf(String(number)), lastUsed);
        group(keys, made);
      });
      return made;
    },
    removeGroup(id, members) {
      document.inOneStep(() => {
        remove(members);
        const isLeft =
          session.store.getState().committed.some((each) => each.groupId === id) || kept.isUsed(id);
        if (!isLeft) groups.remove(id);
      });
    },
    setNextGroup(id) {
      session.store.setState({ nextGroupId: id });
      tools.setNextGroup(id);
    },
    showOnly,
    showAll() {
      // Also groups that have nothing in them.
      revealWith(
        members().map(({ key }) => key),
        groups.list(),
      );
    },
  };
}
