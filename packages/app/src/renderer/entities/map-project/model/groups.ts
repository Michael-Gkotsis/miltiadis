/**
 * The groups of the project, which drawings and kept lines and views are sorted into
 * (`docs/plans/left-panel.md` section 3; ADR-0090).
 *
 * @remarks
 * Owns: `GROUPS_PART` and every change of a group, each one step of the undo.
 * Does not own: the members, each of which names its group by id in the part of its feature.
 * Runs in: Electron renderer, without the DOM.
 * Pattern: Command (STD-PAT-02).
 *
 * INVARIANT: an id is never given twice, so a member whose group is gone has none, and has it again when an
 * undo brings the group back. That is why taking a group away changes no member.
 */
import {
  ok,
  parseProjectGroups,
  projectGroupsEntry,
  savedText,
  type ProjectGroups,
} from '@miltiadis/domain';
import type { ProjectDocument, ProjectPart } from './document.ts';

export type Group = Readonly<ProjectGroups['groups'][number]>;

export interface GroupsInProject {
  readonly lastId: number;
  /** In the order of their list. */
  readonly groups: readonly Group[];
}

const MOST_LETTERS = 400;

export const GROUPS_PART: ProjectPart<GroupsInProject> = {
  path: 'groups.json',
  empty: { lastId: 0, groups: [] },
  write: ({ lastId, groups }) =>
    lastId === 0
      ? null
      : projectGroupsEntry({
          kind: 'project-groups',
          schemaVersion: 1,
          lastId,
          groups: groups.map((each) => ({ ...each })),
        }),
  read(data) {
    const read = parseProjectGroups(data);
    return read.ok ? ok({ lastId: read.value.lastId, groups: read.value.groups }) : read;
  },
  settle: ({ groups }, { lastId }) => ({ groups, lastId }),
};

export interface Groups {
  readonly list: () => readonly Group[];
  /**
   * The new group, last in the list; `name` without its outer spaces. Its id is above `lastUsed`, the highest
   * one that a member names: a damaged file can name more than there ever were.
   */
  readonly add: (name: string, lastUsed?: number) => number;
  /** A name without letters changes nothing. */
  readonly rename: (id: number, name: string) => void;
  readonly setHidden: (id: number, isHidden: boolean) => void;
  readonly setLocked: (id: number, isLocked: boolean) => void;
  /** Puts it before `beforeId`, or last where that is `null`. */
  readonly move: (id: number, beforeId: number | null) => void;
  /** Takes the group away; its members stay, in no group. */
  readonly remove: (id: number) => void;
}

const nameOf = (typed: string): string => savedText(typed.trim(), MOST_LETTERS);

/** The groups of the project that `document` is the content of. */
export function createGroups(document: ProjectDocument): Groups {
  const list = (): readonly Group[] => document.get(GROUPS_PART).groups;
  const change = (to: (groups: readonly Group[]) => readonly Group[]): void => {
    document.change(GROUPS_PART, (state) => {
      const groups = to(state.groups);
      const isSame =
        groups.length === state.groups.length &&
        groups.every((each, i) => each === state.groups[i]);
      return isSame ? state : { ...state, groups };
    });
  };
  const amend = (id: number, parts: Partial<Omit<Group, 'id'>>): void => {
    change((groups) => groups.map((each) => (each.id === id ? { ...each, ...parts } : each)));
  };
  return {
    list,
    add(name, lastUsed = 0) {
      const id = Math.max(document.get(GROUPS_PART).lastId, lastUsed) + 1;
      document.change(GROUPS_PART, ({ groups }) => ({
        lastId: id,
        groups: [...groups, { id, name: nameOf(name), isHidden: false, isLocked: false }],
      }));
      return id;
    },
    rename(id, typed) {
      const name = nameOf(typed);
      if (name !== '') amend(id, { name });
    },
    setHidden(id, isHidden) {
      amend(id, { isHidden });
    },
    setLocked(id, isLocked) {
      amend(id, { isLocked });
    },
    move(id, beforeId) {
      change((groups) => {
        const moved = groups.find((each) => each.id === id);
        if (moved === undefined || id === beforeId) return groups;
        const others = groups.filter((each) => each !== moved);
        const at = others.findIndex((each) => each.id === beforeId);
        return at < 0 ? [...others, moved] : [...others.slice(0, at), moved, ...others.slice(at)];
      });
    },
    remove(id) {
      change((groups) => groups.filter((each) => each.id !== id));
    },
  };
}
