/**
 * Canary S-04: the entry of the utility process that computes the identity goldens of `domain`
 * (M1 plan 14, exit item 2).
 *
 * @remarks
 * Owns: one message with the three digests as this process computes them.
 * Does not own: what is computed (`@miltiadis/domain/testing`) or the verdict (`s04-run.ts`). Nothing
 * imports this file: its code runs when it is loaded.
 * Runs in: an Electron utility process of a build made with `--mode spike`; the config adds this entry
 * to that build only.
 */
import { identityDigests, type DetMathVectorsHex } from '@miltiadis/domain/testing';

/** The vector files of `det-math`, which `electron.vite.config.mjs` writes into a spike build. */
declare const __DET_MATH_VECTORS_HEX__: DetMathVectorsHex;

process.parentPort.postMessage(identityDigests(__DET_MATH_VECTORS_HEX__));
