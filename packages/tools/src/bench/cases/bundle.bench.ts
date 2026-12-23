/**
 * The two byte ceilings (M0 plan 5.1; PERF-BLD-01): what the renderer loads before it runs, from the
 * electron-vite build (`pnpm build`), and the kernel module (`pnpm kernels:build`). Both are read as
 * built, so a stale build is measured as it is.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { readKernels } from '../../release/build-manifest.ts';
import type { MeasuredCase } from '../registry.ts';

/** The entry script and every chunk the page preloads: the static imports of the entry. */
function entryScripts(html: string): string[] {
  const tags = html.match(/<(?:script|link)\b[^>]*>/g) ?? [];
  return tags.flatMap((tag) => {
    const isScript = tag.startsWith('<script') && tag.includes('type="module"');
    if (!isScript && !tag.includes('rel="modulepreload"')) return [];
    const path = /\s(?:src|href)="\.\/([^"]+\.js)"/.exec(tag)?.[1];
    return path === undefined ? [] : [path];
  });
}

const bytes = (budgetId: string, value: number) => ({
  budgetId,
  value,
  unit: 'bytes',
  samples: 1,
  checksum: null,
  counters: {},
});

export const entryChunkCase: MeasuredCase = {
  kind: 'measured',
  id: 'app.bundle.entry-chunk',
  budgetIds: ['app.bundle.entry-chunk'],
  runtime: 'node',
  kernelSet: 'none',
  processes: 1,
  measure({ root }) {
    const renderer = join(root, 'packages', 'app', 'out', 'renderer');
    const page = join(renderer, 'index.html');
    if (!existsSync(page)) throw new Error('bench: no renderer build; run `pnpm build`');
    const scripts = entryScripts(readFileSync(page, 'utf8'));
    if (scripts.length === 0) throw new Error('bench: the built page names no entry script');
    const total = scripts.reduce((sum, path) => sum + statSync(join(renderer, path)).size, 0);
    return Promise.resolve([bytes('app.bundle.entry-chunk', total)]);
  },
};

export const kernelBytesCase: MeasuredCase = {
  kind: 'measured',
  id: 'kernels.wasm.bytes',
  budgetIds: ['kernels.wasm.bytes'],
  runtime: 'node',
  kernelSet: 'wasm',
  processes: 1,
  measure({ root }) {
    return Promise.resolve([bytes('kernels.wasm.bytes', readKernels(root).record.bytes)]);
  },
};
