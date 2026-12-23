/**
 * Entry of the development tools: `pnpm tools <command> [options]`.
 *
 * @remarks
 * Owns: turning on Node's compile cache and then loading the command table (`commands.ts`).
 * Does not own: the commands.
 * Runs in: Node 24 and 26 only.
 *
 * Node caches only what it compiles after the call, and static imports load before a module's first
 * line runs, so the table is imported here at run time (PERF-BLD-02). The cache is in the system's
 * temporary folder, or where `NODE_COMPILE_CACHE` says, and not in the repository.
 */
import { enableCompileCache } from 'node:module';

enableCompileCache();
await import('./commands.ts');
