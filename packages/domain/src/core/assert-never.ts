/**
 * The exhaustive check at the end of every `switch` over a union (STD-TS-06).
 *
 * @remarks
 * Owns: `assertNever`.
 * Does not own: finding a missed case; the compiler does that, because only `never` may be passed.
 * Runs in: every runtime. No DOM, no Node imports.
 */
import { InvariantError } from './errors.ts';

/**
 * Marks a branch that the types make unreachable.
 *
 * @throws InvariantError `unreachable` if a value arrives at run time anyway (data that bypassed its
 *   types, such as an unchecked message).
 */
export function assertNever(x: never): never {
  throw new InvariantError('unreachable', { data: { kind: typeof x } });
}
