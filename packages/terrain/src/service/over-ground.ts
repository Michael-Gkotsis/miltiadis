/**
 * What an estimated building or tree hides, told apart from what the ground hides (ADR-0094).
 *
 * @remarks
 * Owns: `sightClassOf`, the class of a place from an answer with the objects and one over the bare ground;
 * `countJoint`, the same over the cells of a viewshed; `markProbable`, the same for a count of several places.
 * Does not own: the two answers (`terrain-service.ts`), or the class on the map, which the shader of the
 * application works out in the same way.
 * Runs in: terrain workers and the thread of the service, Node. No DOM, no Node imports.
 *
 * ASSUMPTION(TER-OBJECT-V1): only the ground makes dead ground. What the ground leaves open and an estimated
 * object hides is "probably hidden", since the height of the object is no measurement and has no margin.
 */
import { CLEARANCE_CLASS } from '../kernels/ts/classify.ts';
import { NO_CLASS } from './exposure-area.ts';
import type { SightClass } from './requests.ts';

/** The first line that fits counts: not known, hidden by the ground, hidden by an object, as with the objects. */
export function sightClassOf(withObjects: SightClass, overGround: SightClass): SightClass {
  if (withObjects === 'unknown' || overGround === 'unknown') return 'unknown';
  if (overGround === 'hidden') return 'hidden';
  return withObjects === 'hidden' ? 'probably-hidden' : withObjects;
}

/** Bytes in which `countJoint` counts: seen, marginal, probably hidden, hidden and not known, a word each. */
export const JOINT_COUNTS_BYTES = 20;

/** Adds the cells of each class to `counts`. Both arrays hold numbers of `CLEARANCE_CLASS` for the same cells. */
export function countJoint(
  withObjects: Uint8Array,
  overGround: Uint8Array,
  counts: Uint32Array,
): void {
  const { notComputed, seen, hidden, unknown } = CLEARANCE_CLASS;
  let [sees, marginal, probable, dead, unclear] = [0, 0, 0, 0, 0];
  for (let i = 0; i < withObjects.length; i += 1) {
    const [object, ground] = [withObjects[i] ?? 0, overGround[i] ?? 0];
    if (object === notComputed) continue;
    if (object === unknown || ground === unknown) unclear += 1;
    else if (ground === hidden) dead += 1;
    else if (object === hidden) probable += 1;
    else if (object === seen) sees += 1;
    else marginal += 1;
  }
  [sees, marginal, probable, dead, unclear].forEach((cells, at) => {
    counts[at] = (counts[at] ?? 0) + cells;
  });
}

/**
 * Gives the class `probable` to the cells that no place sees with the objects, and one sees or perhaps sees
 * over the bare ground. `hidden` and the class behind it, "not known", are those of `classifyExposure`.
 *
 * @returns How many cells were marked.
 */
export function markProbable(
  withObjects: Uint8Array,
  overGround: Uint8Array,
  hidden: number,
  probable: number,
): number {
  let marked = 0;
  for (let i = 0; i < withObjects.length; i += 1) {
    const ground = overGround[i] ?? NO_CLASS;
    // The classes below `hidden` are those of cells that a place sees for certain or perhaps.
    if (withObjects[i] !== hidden || ground >= hidden) continue;
    withObjects[i] = probable;
    marked += 1;
  }
  return marked;
}
