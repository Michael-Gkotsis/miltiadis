/**
 * The planner's own types: keeping them and giving them to drawings (ADR-0074).
 *
 * @remarks
 * Owns: that a type and the drawings of it change together, as one step of the undo.
 * Does not own: what a type is and how a drawing takes its look (`own-types.ts`).
 * Runs in: Electron renderer.
 */
import type { Drawn } from './drawings-part.ts';
import type { Desk } from './desk.ts';
import { ofType, type OwnType } from './own-types.ts';

export interface TypeKeeping {
  /** Keeps a type, new or changed; every drawing of it that is not locked gets its look. */
  readonly keepType: (type: Omit<OwnType, 'id'>, id?: number) => number;
  /** Gives a drawing the type `typeId` and its look, or takes its type away and leaves the look. */
  readonly giveType: (id: number, typeId: number | null) => void;
  /** Forgets a type; its drawings stay as they look. */
  readonly removeType: (id: number) => void;
}

/** Every drawing of `type` that is not locked, in the look of it. */
const inLookOf = (type: OwnType, { committed }: Drawn): Drawn['committed'] =>
  committed.map((each) => (each.typeId === type.id && !each.isLocked ? ofType(each, type) : each));

export function createTypeKeeping({ store, drawings, change, together }: Desk): TypeKeeping {
  return {
    keepType(type, old) {
      const id = old ?? drawings.newTypeId();
      const kept: OwnType = { ...type, id };
      drawings.apply({
        recipe: (before) => ({
          committed: inLookOf(kept, before),
          ownTypes: before.ownTypes.some((each) => each.id === id)
            ? before.ownTypes.map((each) => (each.id === id ? kept : each))
            : [...before.ownTypes, kept],
        }),
      });
      return id;
    },
    giveType(id, typeId) {
      const type = store.getState().ownTypes.find((each) => each.id === typeId);
      change(id, (each) => (type === undefined ? { ...each, typeId: null } : ofType(each, type)));
    },
    removeType(id) {
      const forget = ({ committed, ownTypes }: Drawn): Drawn => ({
        committed: committed.map((each) => (each.typeId === id ? { ...each, typeId: null } : each)),
        ownTypes: ownTypes.filter((each) => each.id !== id),
      });
      together(
        () => {
          drawings.apply({ recipe: forget });
        },
        () => (store.getState().nextTypeId === id ? { nextTypeId: null } : {}),
      );
    },
  };
}
