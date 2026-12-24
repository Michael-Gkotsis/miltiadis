/**
 * Sub-path `@miltiadis/domain/testing`: helpers for tests and development tools, never for the
 * application (M0 plan 7.1).
 *
 * @remarks
 * Owns: the public surface of the sub-path: the seeded integer generator and the throwing-`Math`
 * guard (M00-T07), the builders `aHardwareProfile()` and `aBenchResult()` and the in-memory
 * `Settings` adapter `createMemorySettings()` (M00-T09); the reader of the shared SHA-256 vector file
 * and the `Hasher` port suite, `readSha256Vectors()` and `checkHasherContract()` (M00-T12); the
 * `Settings` port suite, `checkSettingsContract()` (M00-T14); the builders `aPackManifest()` and
 * `aPackLayer()` (M01-T08); the in-memory `PackCatalogue` adapter `createMemoryPackCatalogue()` and its
 * port suite `checkPackCatalogueContract()` (M01-T15); the identity goldens, `identityDigests()` with
 * their known answers `IDENTITY_ANSWERS` (exit item M01-X02).
 * Does not own: the Vitest set-up file (`vitest-setup.ts`, named by `vitest.config.ts`).
 * Runs in: Node 24 and 26 (tests and `tools`), and in Electron what the performance scenarios and the
 * platform canaries take of it; its code is free of Node imports like the rest of `domain`.
 *
 * @packageDocumentation
 */

export type { SeededInts } from './seeded-ints.ts';
export { seededInts } from './seeded-ints.ts';
export { installThrowingMath } from './throwing-math.ts';
export { aBenchResult, aHardwareProfile, aPackLayer, aPackManifest } from './builders.ts';
export type { MemorySettingsInit } from './memory-settings.ts';
export { createMemorySettings } from './memory-settings.ts';
export { checkSettingsContract } from './settings-contract.ts';
export type { Sha256Vector } from './hasher-contract.ts';
export { checkHasherContract, readSha256Vectors } from './hasher-contract.ts';
export { createMemoryPackCatalogue, toPackSummary } from './memory-pack-catalogue.ts';
export { checkPackCatalogueContract } from './pack-catalogue-contract.ts';
export type { DetMathVectorsHex, IdentityDigests } from './identity.ts';
export { IDENTITY_ANSWERS, identityDigests } from './identity.ts';
