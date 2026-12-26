/**
 * The electron-vite build of the application (M0 plan 7.9: `pnpm build`).
 *
 * @remarks
 * Owns: the three build targets of `packages/app`: main (`src/main/index.ts`, ESM, with the database
 * thread as a chunk of its own, asked for with `?nodeWorker`, and the probe utility process and the pack
 * builder process as entries, and the geoid `egm96-15.tif` and `decoders.wasm` beside them), the preload (`src/preload/index.ts`,
 * one CommonJS file) and the renderer (`src/renderer/index.html`: React with the React Compiler preset,
 * the `@/` alias of the Feature-Sliced layers, the app version as a constant, and `kernels.wasm` beside
 * the page, where a worker fetches it); and the list of third-party modules that the bundler took
 * (`out/bundled-modules.json`), which the packaging holds against the licence report. A Web Worker is a bundle of its own, asked for with
 * `?worker&url`. The performance scenarios are an entry of their own, `assets/perf-scenarios.js`, which
 * no page names: a bench run loads it (M1 plan 5.5). So is the page that reads PDF files,
 * `assets/pdf-page.js` (`src/pdf-page/`), whose data lies beside main in `pdf-data/`. A build made with `--mode spike` adds the spike
 * pages, the entries of the S-04 and S-12 processes and threads, and the vector files of `det-math` as
 * a constant.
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
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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

/** The geoid EGM96, which the pack builder reads (`packages/packs/src/from-files/above-sea.ts`). */
const GEOID = new URL('../packs/geoid/egm96-15.tif', import.meta.url);

/** Where `pnpm kernels:build` writes the module of the decoders, which the pack builder starts. */
const DECODERS = new URL('../packs/dist/decoders/decoders.wasm', import.meta.url);

/**
 * Puts the files of the pack builder beside the entries of main, under their own names.
 *
 * @returns {import('vite').Plugin}
 */
const builderFilesPlugin = () => ({
  name: 'miltiadis:builder-files',
  generateBundle() {
    if (!existsSync(DECODERS)) {
      this.error('decoders.wasm is not built: run `pnpm kernels:build` first');
    }
    this.emitFile({ type: 'asset', fileName: 'decoders.wasm', source: readFileSync(DECODERS) });
    this.emitFile({ type: 'asset', fileName: 'egm96-15.tif', source: readFileSync(GEOID) });
  },
});

/** What pdf.js loads while it reads a document: character maps, fonts, decoders and a colour profile. */
const PDF_DATA = ['cmaps', 'iccs', 'standard_fonts', 'wasm'];

/**
 * Puts the data of the PDF reader beside main as `pdf-data/`, from where the closed-off window gets it. The
 * engine that would run scripts of a document is left out.
 *
 * @returns {import('vite').Plugin}
 */
const pdfDataPlugin = () => ({
  name: 'miltiadis:pdf-data',
  generateBundle() {
    const root = new URL('node_modules/pdfjs-dist/', import.meta.url);
    for (const folder of PDF_DATA) {
      for (const file of readdirSync(new URL(`${folder}/`, root))) {
        if (/^(LICENSE|quickjs)|_nowasm_fallback/.test(file)) continue;
        const source = readFileSync(new URL(`${folder}/${file}`, root));
        this.emitFile({ type: 'asset', fileName: `pdf-data/${folder}/${file}`, source });
      }
    }
  },
});

/** SHA-256 of the kernel module, which the window compares before it compiles it; empty while it is not built. */
const kernelsSha256 = () =>
  existsSync(KERNELS) ? createHash('sha256').update(readFileSync(KERNELS)).digest('hex') : '';

/**
 * Third-party and virtual modules of every target and worker of one build. No part of it is packaged.
 *
 * @type {Set<string>}
 */
const modules = new Set();

/**
 * Writes down what the bundler really took, for `pnpm package` to check against the shipped packages.
 *
 * @returns {import('vite').Plugin}
 */
const moduleListPlugin = () => ({
  name: 'miltiadis:module-list',
  generateBundle(_options, bundle) {
    const { root } = this.environment.config;
    for (const output of Object.values(bundle)) {
      // A file that is taken whole, such as the worker of the PDF reader, is named from the root of the build.
      const ids =
        output.type === 'chunk'
          ? output.moduleIds
          : output.originalFileNames.map((name) => resolve(root, name));
      for (const id of ids) {
        if (id.startsWith('\0') || id.replaceAll('\\', '/').includes('/node_modules/')) {
          modules.add(id);
        }
      }
    }
    const out = new URL('out/', import.meta.url);
    mkdirSync(out, { recursive: true });
    writeFileSync(new URL('bundled-modules.json', out), JSON.stringify([...modules].sort()));
  },
});

/**
 * Leaves the descriptions of the file formats (`z.describe`) out of the window: they are for the pages in
 * `docs/formats/`, change no check, and were 18 KB of what loads before the first frame.
 *
 * @returns {import('vite').Plugin}
 */
const plainSchemasPlugin = () => ({
  name: 'miltiadis:plain-schemas',
  transform: {
    order: 'post',
    filter: { id: /[\\/]domain[\\/]src[\\/]schemas[\\/][\w-]+\.ts$/ },
    handler(code) {
      /** @type {[number, number][]} */
      const cuts = [];
      /** @param {any} node Any part of the syntax tree. */
      const visit = (node) => {
        if (node === null || typeof node !== 'object') return;
        if (node.type === 'CallExpression') {
          node.arguments.forEach((/** @type {any} */ argument, /** @type {number} */ i) => {
            const callee = argument.type === 'CallExpression' ? argument.callee : null;
            if (callee?.object?.name !== 'z' || callee.property?.name !== 'describe') return;
            // With the comma before it, or, for the first of several, the one after it.
            const before = node.arguments[i - 1]?.end ?? argument.start;
            const after = i === 0 ? (node.arguments[1]?.start ?? argument.end) : argument.end;
            cuts.push([before, after]);
          });
        }
        for (const part of Object.values(node)) visit(part);
      };
      visit(this.parse(code));
      let plain = code;
      for (const [start, end] of cuts.sort(([a], [b]) => b - a)) {
        plain = plain.slice(0, start) + plain.slice(end);
      }
      return { code: plain, map: null };
    },
  },
});

/** The inputs of the `det-math` digest, which the canaries S-04 and S-08 compute in Electron. */
const DET_MATH_VECTORS = new URL('../domain/fixtures/det-math/', import.meta.url);

/** The vector files as hex, by function name, as `vitest.config.ts` hands them to the tests. */
const detMathVectorsHex = () =>
  Object.fromEntries(
    readdirSync(DET_MATH_VECTORS).map((file) => [
      file.replace(/\.vec$/, ''),
      readFileSync(new URL(file, DET_MATH_VECTORS)).toString('hex'),
    ]),
  );

/** The application's version, which the Plan page shows. */
const { version } = /** @type {{ version: string }} */ (
  JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8'))
);

export default defineConfig(({ mode }) => {
  /** @param {string} file A path below `src/renderer`. */
  const renderer = (file) => resolve(import.meta.dirname, 'src/renderer', file);
  /** @param {string} file A path below `src/main`. */
  const main = (file) => resolve(import.meta.dirname, 'src/main', file);
  const spikeConstants =
    mode === 'spike' ? { __DET_MATH_VECTORS_HEX__: JSON.stringify(detMathVectorsHex()) } : {};
  return {
    main: {
      plugins: [builderFilesPlugin(), pdfDataPlugin(), moduleListPlugin()],
      define: spikeConstants,
      // The Node build of fflate (of `pmtiles`) declares a `require` of its own, and electron-vite adds
      // another: the process would not start. Its other build is the same code without worker threads.
      resolve: { alias: { fflate: 'fflate/browser' } },
      build: {
        externalizeDeps: false,
        rolldownOptions: {
          input: {
            index: main('index.ts'),
            'utility-entry': main('probe/utility-entry.ts'),
            'pack-builder-entry': main('pack-builder/builder-entry.ts'),
            ...(mode === 'spike'
              ? {
                  's04-entry': main('spike/s04-entry.ts'),
                  's12-entry': main('spike/s12-entry.ts'),
                }
              : {}),
          },
          output: { chunkFileNames: '[name]-[hash].js' },
        },
      },
    },
    preload: {
      plugins: [moduleListPlugin()],
      build: {
        externalizeDeps: false,
        rolldownOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } },
      },
    },
    renderer: {
      base: './',
      // React Compiler runs as a Babel preset after the React transform (STD-REACT-01, spike S-16).
      plugins: [
        react(),
        babel({ presets: [reactCompilerPreset()] }),
        plainSchemasPlugin(),
        kernelsPlugin(),
        moduleListPlugin(),
      ],
      worker: { plugins: () => [plainSchemasPlugin(), moduleListPlugin()] },
      define: {
        __APP_VERSION__: JSON.stringify(version),
        __BUILD_NAME__: JSON.stringify(process.env['MILTIADIS_BUILD_NAME'] ?? ''),
        __KERNELS_SHA256__: JSON.stringify(kernelsSha256()),
        ...spikeConstants,
      },
      resolve: { alias: { '@': resolve(import.meta.dirname, 'src/renderer') } },
      build: {
        // electron-vite leaves code unminified by default; the entry-chunk budget counts minified bytes
        // (M0 plan 5.1).
        minify: true,
        rolldownOptions: {
          input: {
            index: renderer('index.html'),
            'perf-scenarios': renderer('app/perf-scenarios/index.ts'),
            'pdf-page': resolve(import.meta.dirname, 'src/pdf-page/index.ts'),
            ...(mode === 'spike'
              ? {
                  s01: renderer('spikes/s01.html'),
                  s02: renderer('spikes/s02.html'),
                  s08: renderer('spikes/s08.html'),
                  s11: renderer('spikes/s11.html'),
                }
              : {}),
          },
          output: {
            // Names without a hash, so that a bench run and the window for PDF files can ask for them.
            entryFileNames: (chunk) =>
              ['perf-scenarios', 'pdf-page'].includes(chunk.name)
                ? 'assets/[name].js'
                : 'assets/[name]-[hash].js',
          },
        },
      },
    },
  };
});
