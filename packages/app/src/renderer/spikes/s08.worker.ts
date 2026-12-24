/**
 * Canary S-08, worker side of the identity goldens: computes the three digests in a Web Worker.
 *
 * @remarks
 * Owns: one answer to one message, which holds the vector files.
 * Does not own: what is computed (`@miltiadis/domain/testing`) or the verdict (`s08.ts`).
 * Runs in: a dedicated Web Worker started from `app://bundle`, in a `--mode spike` build only.
 */
import { identityDigests, type DetMathVectorsHex } from '@miltiadis/domain/testing';

onmessage = (event: MessageEvent<DetMathVectorsHex>): void => {
  postMessage(identityDigests(event.data));
};
