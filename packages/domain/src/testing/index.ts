/**
 * Sub-path `@miltiadis/domain/testing`: helpers for tests and development tools, never for the
 * application (M0 plan 7.1).
 *
 * @remarks
 * Owns: the public surface of the sub-path: the seeded integer generator and the throwing-`Math`
 * guard (M00-T07). The builders (`aHardwareProfile()`, `aBenchResult()`) arrive with the schemas
 * (M00-T09) and `createMemorySettings()` with the `Settings` port.
 * Does not own: the Vitest set-up file (`vitest-setup.ts`, named by `vitest.config.ts`).
 * Runs in: Node 24 and 26 (tests and `tools`); its code is free of Node imports like the rest of
 * `domain`.
 *
 * @packageDocumentation
 */

export type { SeededInts } from './seeded-ints.ts';
export { seededInts } from './seeded-ints.ts';
export { installThrowingMath } from './throwing-math.ts';
