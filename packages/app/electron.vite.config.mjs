/**
 * The electron-vite build of the application (M0 plan 7.9: `pnpm build`).
 *
 * @remarks
 * Owns: the three build targets of `packages/app`: main (`src/main/index.ts`, ESM, with the database
 * thread as a chunk of its own, asked for with `?nodeWorker`, and the probe utility process as a second
 * entry), the preload (`src/preload/index.ts`,
 * one CommonJS file) and the renderer (`src/renderer/index.html`: React with the React Compiler preset,
 * the `@/` alias of the Feature-Sliced layers, the app version as a constant, and `kernels.wasm` beside
 * the page, where a worker fetches it). A Web Worker is a bundle of its own, asked for with
 * `?worker&url`. A build made with `--mode spike` adds the spike pages and the entry of the S-12 threads
 * and processes.
 * Does not own: packaging (`electron-builder.json`; `packages/tools/src/release/`) or the content policy (`src/main/protocol/headers.ts`).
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
import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';

/** Where `pnpm kernels:build` writes the kernel module. */
const KERNELS = new URL('../terrain/dist/kernels/kernels.wasm', import.meta.url);

/**
 * Puts the one kernel module at `kernels.wasm` in the renderer's build, under its own name: main and the
 * package checks read the same file.
 *
 * @returns {import('vite').Plugin}
 */
const kernelsPlugin = () => ({
  name: 'miltiadis:kernels',
  generateBundle() {
    if (!existsSync(KERNELS))
      this.error('kernels.wasm is not built: run `pnpm kernels:build` first');
    this.emitFile({ type: 'asset', fileName: 'kernels.wasm', source: readFileSync(KERNELS) });
  },
});

/** The application's version, which the Plan page shows. */
const { version } = /** @type {{ version: string }} */ (
  JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8'))
);

export default defineConfig(({ mode }) => {
  /** @param {string} file A path below `src/renderer`. */
  const renderer = (file) => resolve(import.meta.dirname, 'src/renderer', file);
  /** @param {string} file A path below `src/main`. */
  const main = (file) => resolve(import.meta.dirname, 'src/main', file);
  return {
    main: {
      build: {
        externalizeDeps: false,
        rolldownOptions: {
          input: {
            index: main('index.ts'),
            'utility-entry': main('probe/utility-entry.ts'),
            ...(mode === 'spike' ? { 's12-entry': main('spike/s12-entry.ts') } : {}),
          },
          output: { chunkFileNames: '[name]-[hash].js' },
        },
      },
    },
    preload: {
      build: {
        externalizeDeps: false,
        rolldownOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } },
      },
    },
    renderer: {
      base: './',
      // React Compiler runs as a Babel preset after the React transform (STD-REACT-01, spike S-16).
      plugins: [react(), babel({ presets: [reactCompilerPreset()] }), kernelsPlugin()],
      define: { __APP_VERSION__: JSON.stringify(version) },
      resolve: { alias: { '@': resolve(import.meta.dirname, 'src/renderer') } },
      build: {
        // electron-vite leaves code unminified by default; the entry-chunk budget counts minified bytes
        // (M0 plan 5.1).
        minify: true,
        rolldownOptions: {
          input: {
            index: renderer('index.html'),
            ...(mode === 'spike'
              ? {
                  s01: renderer('spikes/s01.html'),
                  s02: renderer('spikes/s02.html'),
                  s03: renderer('spikes/s03.html'),
                  s05: renderer('spikes/s05.html'),
                  s06: renderer('spikes/s06.html'),
                  s08: renderer('spikes/s08.html'),
                  s09: renderer('spikes/s09.html'),
                  s11: renderer('spikes/s11.html'),
                  s14: renderer('spikes/s14.html'),
                }
              : {}),
          },
        },
      },
    },
  };
});
