/**
 * Drawings that were cut or copied, to be pasted elsewhere on the map or in another project.
 *
 * @remarks
 * Owns: what is held, and which group and type it still has where it is pasted.
 * Does not own: putting it in the list (`arranging.ts`), or the clipboard of the system, which other
 * applications read: drawings never go there.
 * Runs in: Electron renderer, without the DOM.
 */
import type { Group } from '@/entities/map-project/index.ts';
import type { DrawingsState } from './drawings.ts';
import type { Measurement } from './measurement.ts';
import type { OwnType } from './own-types.ts';

export interface Clipboard {
  /** Whether nothing was cut or copied yet. */
  readonly isEmpty: () => boolean;
  readonly hold: (drawings: readonly Measurement[], from: DrawingsState) => void;
  /** What is held, as it can stand beside `to`. */
  readonly heldFor: (to: DrawingsState) => readonly Measurement[];
}

type Named = Pick<Group | OwnType, 'id' | 'name'>;

/** Every project counts its groups and types from 1, so a number alone may be another one's there. */
const stillThere = (
  id: number | null,
  before: readonly Named[],
  now: readonly Named[],
): number | null => {
  const name = before.find((each) => each.id === id)?.name;
  return now.some((each) => each.id === id && each.name === name) ? id : null;
};

export function createClipboard(): Clipboard {
  let held: { readonly drawings: readonly Measurement[]; readonly from: DrawingsState } | null =
    null;
  return {
    isEmpty: () => held === null,
    hold(drawings, from) {
      held = { drawings, from };
    },
    heldFor(to) {
      if (held === null) return [];
      const { drawings, from } = held;
      return drawings.map((each) => ({
        ...each,
        groupId: stillThere(each.groupId, from.groups, to.groups),
        typeId: stillThere(each.typeId, from.ownTypes, to.ownTypes),
      }));
    },
  };
}
