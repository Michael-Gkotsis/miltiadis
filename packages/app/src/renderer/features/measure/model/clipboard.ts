/**
 * Drawings that were cut or copied, to be pasted elsewhere on the map or in another project.
 *
 * @remarks
 * Owns: what is held, and which group and type it still has where it is pasted.
 * Does not own: putting it in the list (`arranging.ts`), or the clipboard of the system, which other
 * applications read: drawings never go there.
 * Runs in: Electron renderer, without the DOM.
 */
import type { MeasureState } from './measure-state.ts';
import type { Measurement } from './measurement.ts';

type Place = Pick<MeasureState, 'groups' | 'ownTypes' | 'openings'>;

export interface Clipboard {
  /** Whether nothing was cut or copied yet. */
  readonly isEmpty: () => boolean;
  readonly hold: (drawings: readonly Measurement[], from: Place) => void;
  /** What is held, as it can stand beside `to`. */
  readonly heldFor: (to: Place) => readonly Measurement[];
}

export function createClipboard(): Clipboard {
  let held: { readonly drawings: readonly Measurement[]; readonly openings: number } | null = null;
  return {
    isEmpty: () => held === null,
    hold(drawings, { openings }) {
      held = { drawings, openings };
    },
    heldFor({ groups, ownTypes, openings }) {
      if (held === null) return [];
      // Every project counts its groups and types from 1, and calls them alike: in another one, or in the
      // same one opened again, the number may be that of something else.
      const isSame = held.openings === openings;
      const kept = (id: number | null, now: readonly { readonly id: number }[]): number | null =>
        isSame && now.some((each) => each.id === id) ? id : null;
      return held.drawings.map((each) => ({
        ...each,
        groupId: kept(each.groupId, groups),
        typeId: kept(each.typeId, ownTypes),
      }));
    },
  };
}
