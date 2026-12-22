/**
 * Puts Zod in `jitless` mode before any schema is made in a worker (M0 plan 4.6).
 *
 * @remarks
 * Owns: the one setting. Every worker entry imports this module first.
 * Does not own: the renderer's own copy (`../renderer/app/zod-jitless.ts`): a worker is a separate
 * bundle with a separate Zod.
 * Runs in: Web Worker.
 *
 * SECURITY: without it Zod compiles parsers with `new Function`, which the content security policy
 * refuses (no `'unsafe-eval'`). `package.json` lists this file under `sideEffects`, so the bundler
 * keeps the bare import.
 */
import * as z from 'zod/mini';

z.config({ jitless: true });
