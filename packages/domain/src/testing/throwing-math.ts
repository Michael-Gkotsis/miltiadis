/**
 * The throwing-`Math` guard: the run-time half of the determinism rule for test runs of the engines
 * (M0 plan 4.3; R3 SIM-DET-02, "Pitfalls").
 *
 * @remarks
 * Owns: `installThrowingMath`, which replaces every function member of `Math` outside the 12 exact
 * ones with a function that throws `InvariantError('det.math.banned')`, and puts the originals back
 * when its returned function is called.
 * Does not own: the list of exact members (`det-math/exact.ts`, and the lint allow-list in
 * `eslint-plugin-local/util.js`, which name the same 12); the lint rules, which see syntax only and so
 * miss an alias such as `const m = Math; m.sin(x)`. This guard catches what lint cannot.
 * Runs in: Node 24 and 26, inside a Vitest worker, through `vitest-setup.ts`. Never in the
 * application: it changes a global.
 *
 * The constants (`Math.PI`, `Math.E` and the rest) are read-only and cannot be replaced; they are
 * exact values, and lint bans them in the engines. Function members added by a later ECMAScript
 * edition are replaced too, because the guard keeps a list of what is allowed, not of what is banned.
 */
import { InvariantError } from '../core/errors.ts';

/** The members that ECMA-262 defines exactly (M0 plan 4.3); the same 12 as `det-math/exact.ts`. */
const EXACT = new Set([
  'abs',
  'sign',
  'min',
  'max',
  'floor',
  'ceil',
  'round',
  'trunc',
  'fround',
  'imul',
  'clz32',
  'sqrt',
]);

// eslint-disable-next-line local/exact-math-only-in-det-math -- SAFETY: the guard has to reach every member of Math to replace it, and it only replaces members, never calls them; it runs in Vitest set-up only, never in the application (M0 plan 4.3).
const MATH: object = Math;

/** The property descriptors the current installation replaced, or null when none is installed. */
let saved: Map<string, PropertyDescriptor> | null = null;

/** A replacement for the member `name` that throws instead of computing. */
function banned(name: string): () => never {
  return () => {
    throw new InvariantError('det.math.banned', {
      message: `Math.${name} is not exact; engines use det-math/exact.ts (SIM-DET-02)`,
      data: { member: name },
    });
  };
}

/**
 * Replaces every function member of `Math` except the 12 exact ones with a function that throws
 * `InvariantError` with code `det.math.banned` and `data.member` set to the member's name.
 *
 * Calling it again while installed changes nothing.
 *
 * @returns A function that puts the original members back.
 */
export function installThrowingMath(): () => void {
  if (saved === null) {
    const replaced = new Map<string, PropertyDescriptor>();
    for (const name of Object.getOwnPropertyNames(MATH)) {
      const descriptor = Object.getOwnPropertyDescriptor(MATH, name);
      if (EXACT.has(name) || descriptor === undefined) continue;
      if (typeof descriptor.value !== 'function' || descriptor.configurable !== true) continue;
      replaced.set(name, descriptor);
      Object.defineProperty(MATH, name, { ...descriptor, value: banned(name) });
    }
    saved = replaced;
  }
  return uninstall;
}

/** Puts back the members that `installThrowingMath` replaced. */
function uninstall(): void {
  if (saved === null) return;
  for (const [name, descriptor] of saved) Object.defineProperty(MATH, name, descriptor);
  saved = null;
}
