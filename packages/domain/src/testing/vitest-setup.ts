/**
 * The Vitest set-up file of the engine packages: installs the throwing-`Math` guard before any test
 * file is loaded (M0 plan 4.3; R3 SIM-DET-02, "Test").
 *
 * @remarks
 * Owns: the order of events: the guard is in place before an engine module is imported, so a module
 * that reads a banned member at load time fails too.
 * Does not own: the guard itself (`throwing-math.ts`); which projects use this file (`vitest.config.ts`
 * at the repository root lists it for `domain`, and for `terrain` and `sim` once they have tests).
 * Runs in: Node 24 and 26, inside a Vitest worker only.
 */
import { installThrowingMath } from './throwing-math.ts';

installThrowingMath();
