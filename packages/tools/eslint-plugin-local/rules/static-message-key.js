/**
 * `local/static-message-key`: a message key is written out where it is used, never built at run time.
 *
 * @remarks
 * Owns: a call `t(key)` or `<x>.t(key)` takes a string literal, a template literal without
 * expressions, or a choice (`a ? 'x' : 'y'`) of such (STD-TEST-16). A key that is put together or
 * arrives in a variable cannot be searched for, and the type check accepts some of them.
 * Does not own: whether the key exists: the keys are typed from the English files, so the compiler
 * refuses one that is missing (`renderer/shared/i18n`).
 * Runs in: Node 24 and 26 only (ESLint). A syntax-only judgement: a `t` under another name is not seen.
 *
 * @packageDocumentation
 */
import { staticString } from '../util.js';

/** @param {any} node @returns {boolean} */
const isWritten = (node) =>
  node?.type === 'ConditionalExpression'
    ? isWritten(node.consequent) && isWritten(node.alternate)
    : staticString(node) !== null;

/** @type {import('eslint').Rule.RuleModule} */
export const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'Message keys are written out, never built (STD-I18N-02, STD-TEST-16).' },
    schema: [],
    messages: {
      built:
        'Write the message key out: a key that is built or passed in a variable is not checked (STD-TEST-16).',
    },
  },
  create(context) {
    return {
      CallExpression(/** @type {any} */ node) {
        const { callee } = node;
        const name = callee.type === 'MemberExpression' ? callee.property.name : callee.name;
        if (name === 't' && !isWritten(node.arguments[0])) {
          context.report({ node, messageId: 'built' });
        }
      },
    };
  },
};
