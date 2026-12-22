/**
 * The electron-vite build of the application (M0 plan 7.9: `pnpm build`).
 *
 * @remarks
 * Owns: the three build targets of `packages/app`: main (`src/main/index.ts`, ESM, with the database
 * thread as a chunk of its own, asked for with `?nodeWorker`), the preload (`src/preload/index.ts`,
 * one CommonJS file) and the renderer (`src/renderer/index.html`: React with the React Compiler preset,
 * the `@/` alias of the Feature-Sliced layers, the app version as a constant). A build made with `--mode spike`
 * adds the spike pages and the entry of the S-12 threads and processes. The web workers join in
 * M00-T21.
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
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';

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
        ...(mode === 'spike'
          ? {
              rolldownOptions: {
                input: { index: main('index.ts'), 's12-entry': main('spike/s12-entry.ts') },
              },
            }
          : {}),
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
      plugins: [react(), babel({ presets: [reactCompilerPreset()] })],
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
                  s06: renderer('spikes/s06.html'),
                  s11: renderer('spikes/s11.html'),
                }
              : {}),
          },
        },
      },
    },
  };
});
