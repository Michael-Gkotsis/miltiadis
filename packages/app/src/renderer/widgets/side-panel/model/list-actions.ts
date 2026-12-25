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
import { createGroups, type Groups, type ProjectDocument } from '@/entities/map-project/index.ts';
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
  readonly hide: (keys: Keys, isHidden: boolean) => void;
  /** Kept lines and views have no lock of their own; that of their group holds for them. */
  readonly lock: (keys: Keys, isLocked: boolean) => void;
  readonly remove: (keys: Keys) => void;
  readonly rename: (key: string, name: string) => void;
  readonly group: (keys: Keys, groupId: number | null) => void;
  /** Puts them in a group before the row `beforeKey` of the same kind, or last. */
  readonly place: (keys: Keys, groupId: number | null, beforeKey: string | null) => void;
  /** Makes a group of them, or an empty one, with a name from its number; gives its id. */
  readonly makeGroup: (keys: Keys, nameOf: (number: string) => string) => number;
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
  };
  return {
    groups,
    group,
    remove,
    hide,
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
      const beforeOf = (of: Of): number | null => (before?.of === of ? before.id : null);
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
      let made = 0;
      document.inOneStep(() => {
        made = groups.add(nameOf(String((groups.list().at(-1)?.id ?? 0) + 1)));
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
      showOnly(null);
      const keys = [
        ...session.store
          .getState()
          .committed.filter((each) => each.isHidden)
          .map(({ id }) => keyOf('drawing', id)),
        ...document
          .get(KEPT_PART)
          .kept.filter((each) => each.isHidden)
          .map(({ id }) => keyOf('kept', id)),
      ];
      document.inOneStep(() => {
        hide(keys, false);
        for (const each of groups.list()) if (each.isHidden) session.setGroupHidden(each.id, false);
      });
    },
  };
}
