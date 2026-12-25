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
import type { Measurement } from './measurement.ts';
import { canBeOf, fitting, isSameLook, ofType, type OwnType } from './own-types.ts';

export interface TypeKeeping {
  /** Keeps a new type, and gives it to the drawing `giveTo` that it was made from. */
  readonly addType: (type: Omit<OwnType, 'id'>, giveTo: number | null) => void;
  /** Keeps a changed type: with another look, every drawing of it that is not locked gets that. */
  readonly changeType: (type: OwnType) => void;
  /** Gives a drawing the type `typeId` and its look, or takes its type away and leaves the look. */
  readonly giveType: (id: number, typeId: number | null) => void;
  /** Forgets a type; its drawings stay as they look. */
  readonly removeType: (id: number) => void;
}

const given = (each: Measurement, type: OwnType, isKept: boolean): Measurement =>
  isKept || !canBeOf(each.kind, type) ? each : ofType(each, type);

export function createTypeKeeping({
  store,
  drawings,
  isLocked,
  change,
  together,
}: Desk): TypeKeeping {
  return {
    addType(type, giveTo) {
      const kept: OwnType = { ...type, id: drawings.newTypeId() };
      drawings.apply({
        recipe: ({ committed, ownTypes }) => ({
          committed: committed.map((each) =>
            each.id === giveTo ? given(each, kept, isLocked(each.id)) : each,
          ),
          ownTypes: [...ownTypes, kept],
        }),
      });
    },
    changeType(type) {
      drawings.apply({
        recipe({ committed, ownTypes: before }) {
          const ownTypes = before.map((each) => (each.id === type.id ? type : each));
          const old = before.find(({ id }) => id === type.id);
          // Looks that were tuned one by one stay when only the words of the type change.
          const isNewLook = old === undefined || !isSameLook(old, type);
          const next = (each: Measurement): Measurement =>
            each.typeId !== type.id
              ? each
              : fitting(isNewLook ? given(each, type, isLocked(each.id)) : each, ownTypes);
          return { committed: committed.map(next), ownTypes };
        },
      });
    },
    giveType(id, typeId) {
      const type = store.getState().ownTypes.find((each) => each.id === typeId);
      change(id, (each) =>
        type === undefined ? { ...each, typeId: null } : given(each, type, false),
      );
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
