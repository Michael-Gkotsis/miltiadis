/**
 * The electron-vite build of the application (M0 plan 7.9: `pnpm build`).
 *
 * @remarks
 * Owns: the three build targets of `packages/app`: main (`src/main/index.ts`, ESM), the preload
 * (`src/preload/index.ts`, one CommonJS file) and the renderer (`src/renderer/index.html`, and in a
 * build made with `--mode spike` the two spike pages). The workers join in M00-T21.
 * Does not own: packaging (`electron-builder`, M00-T17) or the content policy (`src/main/protocol/headers.ts`).
 * Runs in: Node 24 and 26 (electron-vite loads it).
 *
 * A plain `.mjs` with JSDoc types: a TypeScript file at the package root would sit outside every
 * `tsconfig` and the lint configuration, which this task does not change.
 *
 * Main and the preload bundle their dependencies (`externalizeDeps: false`): the built folder has no
 * `node_modules`, and a sandboxed preload can require nothing but Electron. The preload is CommonJS
 * although the package is `"type": "module"`, because a sandboxed preload cannot be an ES module
 * (https://www.electronjs.org/docs/latest/tutorial/esm).
 *
 * `base: './'` makes the renderer's asset URLs relative, so they resolve under `app://bundle/`.
 * Pages carry no inline script, because the policy forbids it.
 */
import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';

export default defineConfig(({ mode }) => {
  /** @param {string} file A path below `src/renderer`. */
  const renderer = (file) => resolve(import.meta.dirname, 'src/renderer', file);
  return {
    main: { build: { externalizeDeps: false } },
    preload: {
      build: {
        externalizeDeps: false,
        rolldownOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } },
      },
    },
    renderer: {
      base: './',
      build: {
        rolldownOptions: {
          input: {
            index: renderer('index.html'),
            ...(mode === 'spike'
              ? { s01: renderer('spikes/s01.html'), s03: renderer('spikes/s03.html') }
              : {}),
          },
        },
      },
    },
  };
});
