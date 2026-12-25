/**
 * `local/map-part`: the map part of the application never imports the tactical part.
 *
 * @remarks
 * Owns: the list of what is tactical (`docs/plans/map-projects.md` section 1; ADR-0076), and the one
 * way from the map part to it: a dynamic import of `app/tactical/` from `app/`, which runs when the
 * switch is turned on.
 * Does not own: the direction between packages (`package-boundaries.js`) or between layers (Steiger).
 * Runs in: Node 24 and 26 only (ESLint).
 *
 * What is not in the list is map. A new tactical slice that nobody listed is so refused at its first
 * import of a listed one, and not let through.
 *
 * @see ADR-0076
 *
 * @packageDocumentation
 */
import { posix } from 'node:path';
import { listen, repoPath, staticString } from '../util.js';

const RENDERER = 'packages/app/src/renderer/';
/** The module that brings the tactical part in, with M3. */
const JOINT = 'app/tactical';

/** Slices and folders of the renderer that are tactical, by the milestone whose plan names them. */
const TACTICAL = [
  JOINT,
  // M3
  'entities/capability-table',
  'entities/entity',
  'entities/scenario',
  'entities/unit',
  'features/declutter-symbols',
  'features/edit-capability-table',
  'features/edit-order-of-battle',
  'features/manage-scenario',
  'features/place-unit',
  'pages/capability-tables',
  'widgets/map-canvas/unit-layer',
  'widgets/order-of-battle-panel',
  // M4
  'entities/course-of-action',
  'entities/graphic',
  'features/compare-courses-of-action',
  'features/draw-graphic',
  'features/edit-decision-point',
  'features/edit-graphic',
  'features/edit-phases',
  'features/edit-task',
  'features/exchange-graphics',
  'features/manage-courses-of-action',
  'pages/courses-of-action',
  'widgets/coa-cards',
  'widgets/map-canvas/graphic-layer',
  'widgets/plan-timeline',
  'widgets/synchronisation-matrix',
];

/** The engine packages of the tactical part. */
const TACTICAL_PACKAGE = /^@miltiadis\/(?:sim|symbology)(?:\/.*)?$/;
/** The hardware probe measures with loops of `sim`; it shows no tactical content. */
const PROBE = /^packages\/app\/src\/(?:main\/probe\/|workers\/probe[./-])/;

/** @param {string} path A repository path, or one without its ending. */
const isTactical = (path) =>
  TACTICAL.some((each) => `${path.replace(/\.[jt]sx?$/, '')}/`.startsWith(`${RENDERER}${each}/`));

/** @type {import('eslint').Rule.RuleModule} */
export const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'The map part never imports the tactical part (ADR-0076).' },
    schema: [],
    messages: {
      tactical:
        'The map part may not import `{{source}}`, which is of the tactical part; the tactical part adds itself through `app/tactical/` (ADR-0076).',
    },
  },
  create(context) {
    const path = repoPath(context);
    if (!path.startsWith('packages/app/src/') || isTactical(path) || PROBE.test(path)) return {};

    /** @param {import('estree').Node} node @param {string | null} source */
    function check(node, source) {
      if (source === null) return;
      let target = source;
      if (source.startsWith('@/')) target = `${RENDERER}${source.slice(2)}`;
      else if (source.startsWith('.')) target = posix.join(posix.dirname(path), source);
      if (!isTactical(target) && !TACTICAL_PACKAGE.test(source)) return;
      const isJoint = `${target}/`.startsWith(`${RENDERER}${JOINT}/`);
      if (isJoint && node.type === 'ImportExpression' && path.startsWith(`${RENDERER}app/`)) return;
      context.report({ node, messageId: 'tactical', data: { source } });
    }

    /** @type {Record<string, (node: never) => void>} */
    const listeners = {};
    listen(
      listeners,
      'ImportDeclaration, ExportNamedDeclaration[source], ExportAllDeclaration, ImportExpression',
      (/** @type {any} */ node) => check(node, staticString(node.source)),
    );
    listen(listeners, 'TSImportType', (/** @type {any} */ node) =>
      check(node, staticString(node.argument?.literal ?? node.argument)),
    );
    return listeners;
  },
};
