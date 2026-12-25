/**
 * What is chosen of the drawings: one, a part of it, or several.
 *
 * @remarks
 * Owns: the changes of the selection; none of them is a step of the undo.
 * Does not own: what lies under a press (`pick.ts`) or what is done to what is chosen (`editing.ts`, `arranging.ts`).
 * Runs in: Electron renderer.
 */
import type { Desk } from './desk.ts';
import { idOfChosen, NONE_CHOSEN, type Target } from './measure-state.ts';
import { withoutBlanks } from './drawings-part.ts';

export interface Selecting {
  /** What is chosen: one drawing, several or none. */
  readonly chosenIds: () => readonly number[];
  /** What a key acts on: what is chosen, else the drawing whose card shows. */
  readonly inHand: () => readonly number[];
  /** Chooses a drawing or a part of it. */
  readonly pick: (target: Target) => void;
  /** Adds a drawing to those that are chosen, or takes it out. */
  readonly pickAlso: (id: number) => void;
  /** Chooses these and nothing else. */
  readonly pickAll: (ids: readonly number[]) => void;
  readonly hint: (target: Target | null) => void;
  /** Takes the readout of a finished measurement off the screen, and lets go of what was chosen. */
  readonly dismiss: () => void;
  /** Opens or closes the field for a label on the map; a text without words goes. */
  readonly type: (id: number | null) => void;
}

export function createSelecting({ store, tidy }: Desk): Selecting {
  const pickAll = (ids: readonly number[]): void => {
    const [first] = ids;
    const isOne = ids.length === 1 && first !== undefined;
    tidy({
      ...NONE_CHOSEN,
      ...(isOne ? { shownId: first, picked: { id: first } } : { several: ids }),
    });
  };
  const chosenIds = (): readonly number[] => {
    const { several, picked } = store.getState();
    if (several.length > 0) return several;
    return picked === null ? [] : [picked.id];
  };
  return {
    pickAll,
    chosenIds,
    inHand() {
      const chosen = chosenIds();
      const shown = idOfChosen(store.getState());
      return chosen.length > 0 || shown === null ? chosen : [shown];
    },
    pick(target) {
      tidy({ shownId: target.id, picked: target, moving: null, several: [] }, target.id);
    },
    pickAlso(id) {
      const before = chosenIds();
      const next = before.includes(id) ? before.filter((each) => each !== id) : [...before, id];
      pickAll(next);
    },
    hint(target) {
      store.setState({ hinted: target });
    },
    dismiss() {
      tidy(NONE_CHOSEN);
    },
    type(id) {
      const { committed, shownId } = store.getState();
      const isLeft = withoutBlanks(committed, id).some((each) => each.id === shownId);
      tidy({ typingId: id, ...(isLeft ? {} : NONE_CHOSEN) }, id);
    },
  };
}
