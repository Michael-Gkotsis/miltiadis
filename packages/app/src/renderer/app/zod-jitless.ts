/**
 * Puts Zod in `jitless` mode before any schema is made (M0 plan 4.6).
 *
 * @remarks
 * Owns: the one setting. The renderer entry imports this module first.
 * Does not own: the schemas.
 *
 * SECURITY: without it Zod compiles parsers with `new Function`, which the content security policy
 * refuses (no `'unsafe-eval'`). `package.json` lists this file under `sideEffects`, so the bundler
 * keeps the bare import.
 */
import * as z from 'zod/mini';

z.config({ jitless: true });
