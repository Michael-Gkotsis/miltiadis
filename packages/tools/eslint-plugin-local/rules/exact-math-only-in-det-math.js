/**
 * `local/exact-math-only-in-det-math`: `Math` is touched only in `det-math/exact.ts`.
 *
 * @remarks
 * Owns: the location rule and the alias rule of the determinism block (M0 plan 4.3, 9.1;
 * SIM-DET-02). Outside `packages/domain/src/det-math/exact.ts` every use of the global `Math` is an
 * error. Inside it, `Math` may appear only as `Math.<member>`; assigning, passing or destructuring
 * `Math` is an alias and an error everywhere.
 * Does not own: which members are exact, and computed access (`Math[x]`); the `no-restricted-syntax`
 * selectors of the determinism block report those (`config.js`). A use is reported once, by one rule.
 * Runs in: Node 24 and 26 only (ESLint).
 *
 * @packageDocumentation
 */
import { DET_MATH_FILE, EXACT_MATH_MEMBERS, repoPath } from '../util.js';

/** @type {import('eslint').Rule.RuleModule} */
export const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'Math only through det-math/exact.ts (SIM-DET-02).' },
    schema: [],
    messages: {
      outside:
        '`Math` is touched only in domain/src/det-math/exact.ts; import the member from there.',
      alias:
        '`Math` may not be aliased, passed or destructured; write `Math.<member>` in det-math/exact.ts.',
    },
  },
  create(context) {
    const inDetMath = repoPath(context) === DET_MATH_FILE;
    return {
      'Program:exit'(program) {
        const globalScope = context.sourceCode.getScope(program);
        const references = [
          ...(globalScope.set.get('Math')?.references ?? []),
          ...globalScope.through.filter((reference) => reference.identifier.name === 'Math'),
        ];
        for (const { identifier } of references) {
          const parent = /** @type {import('estree').Node & { parent?: any }} */ (identifier)
            .parent;
          if (parent?.type === 'TSTypeQuery') continue;
          const isMember = parent?.type === 'MemberExpression' && parent.object === identifier;
          if (isMember && parent.computed) continue; // reported by the computed-access selector
          if (isMember) {
            const member = parent.property.name;
            if (!EXACT_MATH_MEMBERS.includes(member)) continue; // reported by the allow-list selector
            if (!inDetMath) context.report({ node: identifier, messageId: 'outside' });
            continue;
          }
          context.report({ node: identifier, messageId: 'alias' });
        }
      },
    };
  },
};
