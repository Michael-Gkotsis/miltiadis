/**
 * The build manifest, version 1 (M0 plan 3.4; `docs/formats/build-manifest.md`).
 *
 * @remarks
 * Owns: `BuildManifest`, `build-manifest.json`, written at package time inside the ASAR archive and
 * read by the About and diagnostics dialog (IMP-21).
 * Does not own: the packaging step that writes it (`@miltiadis/tools`, `release/`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Every field carries a description (STD-CMT-21).
 *
 * @see docs/plans/M00-foundations.md section 3.4
 */
import * as z from 'zod/mini';
import { Sha256Hex } from './primitives.ts';

/** The build manifest, version 1. */
export const BuildManifest = z.strictObject({
  kind: z.literal('build-manifest').check(z.describe('File kind; always build-manifest.')),
  schemaVersion: z.literal(1).check(z.describe('Format version; this schema reads only 1.')),
  appVersion: z.string().check(z.describe('Application version.')),
  commit: z
    .string()
    .check(
      z.describe('Source commit of the build; ends in -dirty when the tree differed from it.'),
    ),
  flavour: z.enum(['release', 'e2e']).check(z.describe('Build flavour (M0 plan 11.2).')),
  electron: z.string().check(z.describe('Electron version.')),
  node: z.string().check(z.describe('Node.js version of the build.')),
  typescript: z.string().check(z.describe('TypeScript version of the build.')),
  rustc: z.string().check(z.describe('Rust compiler version of the build.')),
  lockHashes: z
    .strictObject({
      pnpmLock: Sha256Hex.check(z.describe('SHA-256 of pnpm-lock.yaml.')),
      cargoLock: Sha256Hex.check(z.describe('SHA-256 of Cargo.lock.')),
    })
    .check(z.describe('Digests of the two lockfiles the build used.')),
  kernels: z
    .strictObject({
      sha256: Sha256Hex.check(z.describe('SHA-256 of kernels.wasm.')),
      bytes: z.number().check(z.int(), z.describe('Size of kernels.wasm, in bytes.')),
      abiVersion: z.number().check(z.int(), z.describe('ABI version of the exports.')),
      layoutHash: z
        .number()
        .check(z.int(), z.describe('Hash of the memory layout, as an integer.')),
      builtOn: z.enum(['linux', 'win32']).check(z.describe('The system that built kernels.wasm.')),
    })
    .check(z.describe('The Wasm kernel module that the build ships.')),
  fuses: z
    .record(z.string(), z.boolean())
    .check(
      z.describe(
        'Electron fuse names and whether packaging switched each on; release checks read them back.',
      ),
    ),
});

/** A parsed build manifest. */
export type BuildManifest = z.infer<typeof BuildManifest>;
