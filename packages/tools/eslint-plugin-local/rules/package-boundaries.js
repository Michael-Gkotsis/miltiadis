/**
 * `local/package-boundaries`: the import direction between packages and inside `app`.
 *
 * @remarks
 * Owns: STD-TS-11 (domain <- terrain <- sim; domain <- symbology; terrain <- packs; all
 * five <- app; all but app <- tools),
 * the run-time limit of M0 plan 2.2 (`app` imports engine run-time code only under `src/workers/` and
 * `src/main/probe/`, and the pack builder only under `src/main/pack-builder/`; types from anywhere), the rule that a relative import never leaves its package,
 * the renderer/main split of STD-FSD-08, and the preload's single import from the IPC contract
 * (`names.ts`, M0 plan 2.5).
 * Does not own: which names a package exports (its `exports` map) or import cycles.
 * Runs in: Node 24 and 26 only (ESLint).
 *
 * @packageDocumentation
 */
import { posix } from 'node:path';
import { listen, packageOf, repoPath, staticString } from '../util.js';

/** What each package may import by name. */
const ALLOWED = {
  domain: [],
  terrain: ['domain'],
  sim: ['domain', 'terrain'],
  symbology: ['domain'],
  packs: ['domain', 'terrain'],
  app: ['domain', 'terrain', 'sim', 'symbology', 'packs'],
  tools: ['domain', 'terrain', 'sim', 'symbology', 'packs'],
};

const ENGINE_DIRS = ['src/workers/', 'src/main/probe/'];
/**
 * Packages whose run-time code `app` may load only in these places.
 *
 * @type {Readonly<Record<string, readonly string[]>>}
 */
const RUNTIME_DIRS = {
  terrain: ENGINE_DIRS,
  sim: ENGINE_DIRS,
  symbology: ENGINE_DIRS,
  packs: ['src/main/pack-builder/'],
};

/** @type {import('eslint').Rule.RuleModule} */
export const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'Import direction between packages and inside app (STD-TS-11).' },
    schema: [],
    messages: {
      direction:
        '`{{from}}` may not import `@miltiadis/{{to}}`: the direction is domain <- terrain <- sim, domain <- symbology, terrain <- packs, all five <- app, all but app <- tools (STD-TS-11).',
      engineRuntime:
        '`app` loads run-time code of `@miltiadis/{{to}}` only under {{dirs}}; elsewhere import types only (`import type`).',
      leavesPackage:
        'A relative import may not leave its package; import `@miltiadis/<package>` by name.',
      rendererMain:
        'The renderer and main may not import each other; both may import src/ipc-contract (STD-FSD-08).',
      preloadContract:
        'The preload imports src/ipc-contract/names.ts and nothing else of the contract.',
    },
  },
  create(context) {
    const path = repoPath(context);
    const here = packageOf(path);
    if (here === null) return {};

    /**
     * @param {import('estree').Node} node
     * @param {string | null} source
     * @param {boolean} typeOnly
     */
    function check(node, source, typeOnly) {
      if (source === null) return;
      const named = /^@miltiadis\/([^/]+)(?:\/.*)?$/.exec(source);
      if (named !== null) {
        const to = named[1] ?? '';
        if (to === here?.name) return;
        const allowed = ALLOWED[/** @type {keyof typeof ALLOWED} */ (here?.name)];
        if (allowed !== undefined && !allowed.includes(to) && to in ALLOWED) {
          context.report({ node, messageId: 'direction', data: { from: here?.name ?? '', to } });
          return;
        }
        const dirs = RUNTIME_DIRS[to];
        if (
          here?.name === 'app' &&
          dirs !== undefined &&
          !typeOnly &&
          !dirs.some((dir) => here.inner.startsWith(dir))
        ) {
          context.report({
            node,
            messageId: 'engineRuntime',
            data: { to, dirs: dirs.join(' and ') },
          });
        }
        return;
      }
      if (!source.startsWith('.')) return;
      const target = posix.join(posix.dirname(path), source);
      const there = packageOf(target);
      if (there === null || there.name !== here?.name) {
        context.report({ node, messageId: 'leavesPackage' });
        return;
      }
      if (here.name !== 'app') return;
      const inRenderer = here.inner.startsWith('src/renderer/');
      const inMain = here.inner.startsWith('src/main/');
      if (
        (inRenderer && there.inner.startsWith('src/main/')) ||
        (inMain && there.inner.startsWith('src/renderer/'))
      ) {
        context.report({ node, messageId: 'rendererMain' });
        return;
      }
      if (here.inner.startsWith('src/preload/') && there.inner.startsWith('src/ipc-contract/')) {
        const file = there.inner.replace(/\.[cm]?[jt]s$/, '');
        if (file !== 'src/ipc-contract/names')
          context.report({ node, messageId: 'preloadContract' });
      }
    }

    /** @type {Record<string, (node: never) => void>} */
    const listeners = {};
    listen(listeners, 'ImportDeclaration', (/** @type {any} */ node) => {
      const specifiers = /** @type {any[]} */ (node.specifiers);
      const typeOnly =
        node.importKind === 'type' ||
        (specifiers.length > 0 && specifiers.every((s) => s.importKind === 'type'));
      check(node, staticString(node.source), typeOnly);
    });
    listen(
      listeners,
      'ExportNamedDeclaration[source], ExportAllDeclaration',
      (/** @type {any} */ node) => {
        const specifiers = /** @type {any[]} */ (node.specifiers ?? []);
        const typeOnly =
          node.exportKind === 'type' ||
          (specifiers.length > 0 && specifiers.every((s) => s.exportKind === 'type'));
        check(node, staticString(node.source), typeOnly);
      },
    );
    listen(listeners, 'ImportExpression', (/** @type {any} */ node) => {
      check(node, staticString(node.source), false);
    });
    listen(listeners, 'TSImportType', (/** @type {any} */ node) => {
      const literal = node.argument?.literal ?? node.argument;
      check(node, staticString(literal), true);
    });
    return listeners;
  },
};
