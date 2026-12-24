/**
 * `local/single-door`: each outside capability is reached through exactly one place.
 *
 * @remarks
 * Owns: the table of doors below (M0 plan 2.5, 9.1; STD-FSD-07, STD-SEC-06, STD-SEC-07, DB-12):
 * `node:sqlite` only in `node-sqlite-driver.ts`; `maplibre-gl` only in `shared/map-adapter`;
 * `new Worker` only in `shared/worker-client`; `window.bridge` only in `shared/api`;
 * `ipcMain.handle` (and the other ways to receive a message) only in `main/ipc/register.ts`;
 * `contextBridge` only in the preload; a typed view on a kernel memory only in `terrain/src/memory/views.ts`; `proj4` not in what ships (the engines have their own ban, in the
 * determinism block); and the classic `zod` entry nowhere, because every schema is written with
 * `zod/mini`, which the bundler can tree-shake out of the renderer's entry chunk.
 * Does not own: the content of a door. One table here, instead of one core `no-restricted-*` rule
 * per door, because a flat config keeps only the last options of a core rule that several blocks
 * set for the same file.
 * Runs in: Node 24 and 26 only (ESLint).
 *
 * @packageDocumentation
 */
import { listen, repoPath, staticString } from '../util.js';

/**
 * @typedef {object} Door
 * @property {string} id The message id.
 * @property {string} message
 * @property {RegExp} scope Repository paths the door guards.
 * @property {RegExp} [allowedIn] Repository paths that may pass it; absent when none may.
 * @property {RegExp} [module] A module specifier that may not be imported (static, dynamic, re-export).
 * @property {{ module: RegExp, name: string }} [importedName] A name that may not be imported from a module.
 * @property {string} [selector] A syntax pattern that may not appear.
 */

/** @type {readonly Door[]} */
export const DOORS = [
  {
    id: 'nodeSqlite',
    message: '`node:sqlite` is imported only in main/storage/node-sqlite-driver.ts (DB-12).',
    scope: /^packages\/(?:app|tools)\//,
    allowedIn: /\/node-sqlite-driver\.ts$/,
    module: /^node:sqlite$/,
  },
  {
    id: 'maplibre',
    message: '`maplibre-gl` is imported only in renderer/shared/map-adapter (STD-FSD-07).',
    scope: /^packages\//,
    allowedIn: /^packages\/app\/src\/renderer\/shared\/map-adapter\//,
    module: /^maplibre-gl(?:\/.*)?$/,
  },
  {
    id: 'worker',
    message: '`new Worker` is used only in renderer/shared/worker-client (STD-FSD-07).',
    scope: /^packages\/app\/src\/renderer\//,
    allowedIn: /^packages\/app\/src\/renderer\/shared\/worker-client\//,
    selector: 'NewExpression[callee.name=/^(?:Worker|SharedWorker)$/]',
  },
  {
    id: 'windowBridge',
    message: '`window.bridge` is read only in renderer/shared/api (STD-FSD-07).',
    scope: /^packages\/app\/src\/renderer\//,
    allowedIn: /^packages\/app\/src\/renderer\/shared\/api\//,
    selector:
      "MemberExpression[object.name=/^(?:window|globalThis|self)$/]:matches([computed=false][property.name='bridge'], [computed=true][property.value='bridge'])",
  },
  {
    id: 'ipcMainHandle',
    message: '`ipcMain.handle` (or `on`) is called only in main/ipc/register.ts (STD-SEC-06).',
    scope: /^packages\/app\/src\//,
    allowedIn: /^packages\/app\/src\/main\/ipc\/register\.ts$/,
    selector:
      "CallExpression[callee.object.name='ipcMain'][callee.property.name=/^(?:handle|handleOnce|on|once)$/]",
  },
  {
    id: 'contextBridge',
    message: '`contextBridge` is used only in the preload (STD-SEC-07).',
    scope: /^packages\/app\/src\//,
    allowedIn: /^packages\/app\/src\/preload\//,
    importedName: { module: /^electron(?:\/.*)?$/, name: 'contextBridge' },
    selector: "MemberExpression[property.name='contextBridge']",
  },
  {
    id: 'classicZod',
    message:
      "Import `zod/mini` (`import * as z from 'zod/mini'`), not the classic `zod` entry, which is not tree-shaken.",
    scope: /^packages\//,
    module: /^zod(?:$|\/(?!mini$))/,
  },
  {
    id: 'proj4',
    message:
      '`proj4` is a second opinion for the tests of `tools`; geodesy comes from `@miltiadis/domain`.',
    scope: /^packages\/(?:app|symbology)\//,
    module: /^proj4(?:\/.*)?$/,
  },
  {
    id: 'memoryView',
    message:
      'A view on the kernel memory is made only in terrain/src/memory/views.ts, from a generated offset (PERF-MEM-01).',
    scope: /^packages\/(?:terrain|sim|app\/src\/workers)\//,
    allowedIn: /^packages\/terrain\/src\/memory\/views\.ts$/,
    selector:
      "NewExpression[callee.name=/^(?:DataView|[A-Z][A-Za-z0-9]*Array)$/] > MemberExpression.arguments:first-child[property.name='buffer']:matches([object.name=/[mM]emory$/], [object.property.name=/[mM]emory$/])",
  },
];

/** @type {import('eslint').Rule.RuleModule} */
export const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'One door for each outside capability (M0 plan 9.1).' },
    schema: [],
    messages: Object.fromEntries(DOORS.map((door) => [door.id, door.message])),
  },
  create(context) {
    const path = repoPath(context);
    const doors = DOORS.filter(
      (door) => door.scope.test(path) && door.allowedIn?.test(path) !== true,
    );
    /** @type {Record<string, (node: never) => void>} */
    const listeners = {};
    /** @param {Door} door @param {import('estree').Node} node */
    const report = (door, node) => context.report({ node, messageId: door.id });

    for (const door of doors) {
      const { module: banned, importedName, selector } = door;
      if (banned !== undefined) {
        const check = (/** @type {any} */ node) => {
          const source = staticString(node.source);
          if (source !== null && banned.test(source)) report(door, node);
        };
        listen(listeners, 'ImportDeclaration', check);
        listen(listeners, 'ExportNamedDeclaration[source], ExportAllDeclaration', check);
        listen(listeners, 'ImportExpression', check);
      }
      if (importedName !== undefined) {
        const check = (/** @type {any} */ node) => {
          const source = staticString(node.source);
          if (source === null || !importedName.module.test(source)) return;
          for (const specifier of node.specifiers) {
            const name = specifier.imported?.name ?? specifier.local?.name;
            if (name === importedName.name) report(door, specifier);
          }
        };
        listen(listeners, 'ImportDeclaration', check);
        listen(listeners, 'ExportNamedDeclaration[source]', check);
      }
      if (selector !== undefined) {
        listen(listeners, selector, (/** @type {import('estree').Node} */ node) =>
          report(door, node),
        );
      }
    }
    return listeners;
  },
};
