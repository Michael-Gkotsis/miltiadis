/**
 * `local/no-unsafe-apis`: the Electron and React calls that the security standard bans.
 *
 * @remarks
 * Owns: `dangerouslySetInnerHTML` (STD-SEC-09), `shell.openExternal` (STD-SEC-05) and `sendSync`
 * (M0 plan 9.1, security rules). `eval` and `new Function` are the core rules `no-eval` and
 * `no-new-func` (`config.js`).
 * Does not own: the content security policy or the window options (unit tests read those).
 * Runs in: Node 24 and 26 only (ESLint).
 *
 * @packageDocumentation
 */
import { listen } from '../util.js';

/** One entry per banned API: the message id, the selector and the message. */
const BANS = [
  {
    id: 'dangerouslySetInnerHTML',
    selector:
      "JSXAttribute[name.name='dangerouslySetInnerHTML'], Property[key.name='dangerouslySetInnerHTML']",
    message: 'User text is rendered as text: `dangerouslySetInnerHTML` is banned (STD-SEC-09).',
  },
  {
    id: 'openExternal',
    selector: "MemberExpression[property.name='openExternal'], Property[key.name='openExternal']",
    message: '`shell.openExternal` opens a URL outside the application and is banned (STD-SEC-05).',
  },
  {
    id: 'sendSync',
    selector: "MemberExpression[property.name='sendSync'], Property[key.name='sendSync']",
    message: '`sendSync` blocks the renderer on the main process and is banned (STD-SEC-06).',
  },
];

/** @type {import('eslint').Rule.RuleModule} */
export const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'Banned Electron and React APIs (security rules of M0 plan 9.1).' },
    schema: [],
    messages: Object.fromEntries(BANS.map((ban) => [ban.id, ban.message])),
  },
  create(context) {
    /** @type {Record<string, (node: never) => void>} */
    const listeners = {};
    for (const ban of BANS) {
      listen(listeners, ban.selector, (/** @type {import('estree').Node} */ node) =>
        context.report({ node, messageId: ban.id }),
      );
    }
    return listeners;
  },
};
