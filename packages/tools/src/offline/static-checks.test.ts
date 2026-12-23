/**
 * The static half of the offline test: what must not be in the source that ships, its dependency tree
 * or the packaging settings (M0 plan 10.6).
 *
 * @remarks
 * Each fault is planted alone into a repository of a few lines that is otherwise clean.
 */
import { expect, test } from 'vitest';
import { staticProblems, type StaticInput } from './static-checks.ts';

const MAIN = 'packages/app/src/main/index.ts';
const PAGE = 'packages/app/src/renderer/shared/kernels/load.ts';
const WINDOW = 'packages/app/src/main/window/window-options.ts';
const LOCKDOWN = 'packages/app/src/main/security/lockdown.ts';

/** A lockfile in pnpm's form: the application ships `left`, and `undici` only builds it. */
const lockfile = (shipped: string): string => `---
lockfileVersion: '9.0'
importers:

  .: {}
---
lockfileVersion: '9.0'

importers:

  packages/app:
    dependencies:
      '@miltiadis/domain':
        specifier: workspace:*
        version: link:../domain
      left:
        specifier: 'catalog:'
        version: 1.0.0(peer@2.0.0)
    devDependencies:
      undici:
        specifier: 'catalog:'
        version: 7.0.0

  packages/domain: {}

  packages/sim: {}

  packages/symbology: {}

  packages/terrain: {}

packages:

snapshots:

  left@1.0.0(peer@2.0.0):
    dependencies:
      '@scope/deep': 3.0.0

  '@scope/deep@3.0.0':
    optionalDependencies:
      alias: ${shipped}@4.0.0

  ${shipped}@4.0.0: {}

  undici@7.0.0: {}
`;

const CLEAN: StaticInput = {
  lockfile: lockfile('harmless'),
  builderConfig: '{ "publish": null, "linux": {} }',
  sources: {
    [MAIN]: `
      import type { Server } from 'node:net';
      import { app, protocol } from 'electron';
      // crashReporter.start and fetch('https://a.invalid') in a comment are not code
      export const ORIGIN = 'app://bundle/*';
    `,
    [PAGE]: `export const load = () => fetch(new URL('/kernels.wasm', location.origin));`,
    [WINDOW]: `export const prefs = { spellcheck: false };`,
    [LOCKDOWN]: `export const lock = (s) => s.setSpellCheckerEnabled(false);`,
  },
};

const withSource = (path: string, code: string): StaticInput => ({
  ...CLEAN,
  sources: { ...CLEAN.sources, [path]: `${CLEAN.sources[path] ?? ''}\n${code}` },
});

// `slow` (test-strategy Rule 4): about 190 ms against the 50 ms cap of a unit test; it loads the
// TypeScript parser and judges sixteen small repositories.
test(
  'an updater, a crash reporter, a publish target, a spell checker or a socket of Node in what ships is refused',
  { tags: ['security', 'slow'] },
  () => {
    expect(staticProblems(CLEAN)).toEqual([]);
    const faults: readonly (readonly [string, StaticInput])[] = [
      ['an updater deep in the shipped tree', { ...CLEAN, lockfile: lockfile('electron-updater') }],
      ['a publish target', { ...CLEAN, builderConfig: '{ "publish": { "provider": "github" } }' }],
      [
        'a publish target of one system',
        { ...CLEAN, builderConfig: '{ "publish": null, "linux": { "publish": "github" } }' },
      ],
      ['no word on publishing', { ...CLEAN, builderConfig: '{}' }],
      ['a Node socket', withSource(MAIN, `import { connect } from 'node:net';`)],
      ['a Node resolver, without the prefix', withSource(PAGE, `await import('dns/promises');`)],
      ["Electron's net", withSource(LOCKDOWN, `import { net as web } from 'electron';`)],
      ['the whole of Electron', withSource(LOCKDOWN, `import * as electron from 'electron';`)],
      ['an updater package', withSource(MAIN, `require('update-electron-app');`)],
      ['a crash reporter', withSource(MAIN, `crashReporter.start({ uploadToServer: true });`)],
      ['the updater of Electron', withSource(MAIN, `electron.autoUpdater.checkForUpdates();`)],
      ['fetch in Node', withSource(MAIN, `await fetch('https://a.invalid');`)],
      ['a socket in Node', withSource(MAIN, `new WebSocket('wss://a.invalid');`)],
      ['a spell checker', withSource(MAIN, `export const other = { spellcheck: true };`)],
      [
        'the spell checker left on',
        {
          ...CLEAN,
          sources: { ...CLEAN.sources, [LOCKDOWN]: 'export const lock = () => undefined;' },
        },
      ],
    ];
    for (const [fault, input] of faults) {
      expect.soft(staticProblems(input), fault).toHaveLength(1);
    }
  },
);
