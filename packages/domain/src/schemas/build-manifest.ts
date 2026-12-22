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
import { z } from 'zod';
import { Sha256Hex } from './primitives.ts';

/** The build manifest, version 1. */
export const BuildManifest = z.strictObject({
  kind: z.literal('build-manifest').describe('File kind; always build-manifest.'),
  schemaVersion: z.literal(1).describe('Format version; this schema reads only 1.'),
  appVersion: z.string().describe('Application version.'),
  commit: z
    .string()
    .describe('Source commit of the build; ends in -dirty when the tree differed from it.'),
  flavour: z.enum(['release', 'e2e']).describe('Build flavour (M0 plan 11.2).'),
  electron: z.string().describe('Electron version.'),
  node: z.string().describe('Node.js version of the build.'),
  typescript: z.string().describe('TypeScript version of the build.'),
  rustc: z.string().describe('Rust compiler version of the build.'),
  lockHashes: z
    .strictObject({
      pnpmLock: Sha256Hex.describe('SHA-256 of pnpm-lock.yaml.'),
      cargoLock: Sha256Hex.describe('SHA-256 of Cargo.lock.'),
    })
    .describe('Digests of the two lockfiles the build used.'),
  kernels: z
    .strictObject({
      sha256: Sha256Hex.describe('SHA-256 of kernels.wasm.'),
      bytes: z.number().int().describe('Size of kernels.wasm, in bytes.'),
      abiVersion: z.number().int().describe('ABI version of the exports.'),
      layoutHash: z.number().int().describe('Hash of the memory layout, as an integer.'),
      builtOn: z.enum(['linux', 'win32']).describe('The system that built kernels.wasm.'),
    })
    .describe('The Wasm kernel module that the build ships.'),
  fuses: z
    .record(z.string(), z.boolean())
    .describe(
      'Electron fuse names and whether packaging switched each on; release checks read them back.',
    ),
});

/** A parsed build manifest. */
export type BuildManifest = z.infer<typeof BuildManifest>;
