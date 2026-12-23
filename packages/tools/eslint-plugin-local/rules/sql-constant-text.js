/**
 * `local/sql-constant-text`: SQL text is a constant; `exec` has two homes (DB-51).
 *
 * @remarks
 * Owns: in `app` main, a call `<x>.prepare(text)` or `<x>.exec(text)` takes a constant: a string
 * literal, a template literal without expressions, a `const` that holds one, an imported binding, or
 * `<q>.sql` of a `defineQuery` result or an imported binding (DB-44). A template literal with
 * expressions, a concatenation, a parameter or any computed value is an error. `exec` is called only
 * in `main/storage/migrate.ts` (the migration runner) and `main/storage/open.ts` (the opening
 * sequence). `main/storage/node-sqlite-driver.ts` implements the port and passes text through, so it
 * is exempt; its callers are checked.
 * Does not own: the content of a statement or what the typed queries bind (the query walker test).
 * Runs in: Node 24 and 26 only (ESLint).
 *
 * `RegExp.prototype.exec` is not SQL: a call whose receiver is a regular expression literal, or a
 * variable that holds one, is skipped. This is a syntax-only judgement.
 *
 * @packageDocumentation
 */
import { repoPath, staticString } from '../util.js';

const DRIVER = /\/main\/storage\/node-sqlite-driver\.ts$/;
const EXEC_HOMES = /\/main\/storage\/(?:migrate|open)\.ts$/;

/** @type {import('eslint').Rule.RuleModule} */
export const rule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'SQL text is constant; exec only in the migration runner and opening sequence (DB-51).',
    },
    schema: [],
    messages: {
      text: '`{{method}}` takes a constant string (a literal, a `const`, an import or `<defineQuery>.sql`); values go in as bound parameters (DB-51).',
      execHome:
        '`exec` is called only in main/storage/migrate.ts and main/storage/open.ts (DB-51).',
    },
  },
  create(context) {
    const path = repoPath(context);
    if (DRIVER.test(path)) return {};
    const execAllowed = EXEC_HOMES.test(path);

    /** @param {import('estree').Identifier} id */
    function variableOf(id) {
      for (let scope = context.sourceCode.getScope(id); scope !== null; scope = scope.upper) {
        const variable = scope.set.get(id.name);
        if (variable !== undefined) return variable;
      }
      return undefined;
    }

    /** @param {import('estree').Identifier} id @param {(init: any) => boolean} accepts */
    function boundTo(id, accepts) {
      const variable = variableOf(id);
      const definition = variable?.defs[0];
      if (definition === undefined) return false;
      if (definition.type === 'ImportBinding') return true;
      if (definition.type !== 'Variable') return false;
      const declaration = /** @type {any} */ (definition.parent);
      return declaration?.kind === 'const' && accepts(/** @type {any} */ (definition.node).init);
    }

    /** @param {any} node */
    function isConstant(node) {
      if (staticString(node) !== null) return true;
      if (node?.type === 'Identifier') return boundTo(node, (init) => staticString(init) !== null);
      if (
        node?.type === 'MemberExpression' &&
        !node.computed &&
        node.property.name === 'sql' &&
        node.object.type === 'Identifier'
      ) {
        return boundTo(
          node.object,
          (init) => init?.type === 'CallExpression' && init.callee.name === 'defineQuery',
        );
      }
      return false;
    }

    /** @param {any} receiver */
    function isRegExp(receiver) {
      if (receiver?.type === 'Literal' && 'regex' in receiver) return true;
      if (receiver?.type !== 'Identifier') return false;
      return boundTo(
        receiver,
        (init) =>
          (init?.type === 'Literal' && 'regex' in init) ||
          (init?.type === 'NewExpression' && init.callee.name === 'RegExp'),
      );
    }

    return {
      CallExpression(/** @type {any} */ node) {
        const callee = node.callee;
        if (callee.type !== 'MemberExpression') return;
        const method = callee.computed ? staticString(callee.property) : callee.property.name;
        if (method !== 'prepare' && method !== 'exec') return;
        if (method === 'exec' && isRegExp(callee.object)) return;
        if (method === 'exec' && !execAllowed) {
          context.report({ node, messageId: 'execHome' });
          return;
        }
        if (!isConstant(node.arguments[0]))
          context.report({ node, messageId: 'text', data: { method } });
      },
    };
  },
};
