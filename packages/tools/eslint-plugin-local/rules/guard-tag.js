/**
 * `local/guard-tag`: every test names what it guards, with exactly one guard tag.
 *
 * @remarks
 * Owns: test-strategy.md Rule 1 (change C1). A `test` or `it` call (also `.skip`, `.only`, `.each`,
 * `.concurrent` and the Playwright forms) must carry exactly one guard tag from `guard-tags.json`:
 * `hot:<id>`, `format`, `security`, `determinism`, `exit:<Mxx-Xnn>`, `regression:<issue>` or `journey`.
 * A tag comes from the options object (`{ tags: [...] }` for Vitest, `{ tag: [...] }` for Playwright),
 * from a tagged enclosing `describe`, and, in `e2e` files, from `@name` words in the title. The modifier tags
 * `slow` and `touch` may accompany it. An unknown tag, a tag that is not a literal and a
 * `@module-tag` comment (it would hide a second tag from this rule) are errors.
 * Does not own: declaring the tags to Vitest with `strictTags` on; `vitest.config.ts` (M00-T07) reads
 * the same `guard-tags.json`, and Vitest refuses a tag it does not declare.
 * Runs in: Node 24 and 26 only (ESLint).
 *
 * @packageDocumentation
 */
import { readFileSync } from 'node:fs';
import { repoPath, staticString } from '../util.js';

const vocabulary = JSON.parse(readFileSync(new URL('../guard-tags.json', import.meta.url), 'utf8'));
const FIXED = new Set(vocabulary.guard.fixed);
const HOT = new Set(vocabulary.guard.hot);
const EXIT = new RegExp(vocabulary.guard.exitPattern);
const REGRESSION = new RegExp(vocabulary.guard.regressionPattern);
const MODIFIERS = new Set(vocabulary.modifiers);

const MODS = new Set([
  'only',
  'skip',
  'todo',
  'fails',
  'concurrent',
  'sequential',
  'each',
  'for',
  'runIf',
  'skipIf',
  'fixme',
  'fail',
  'serial',
  'parallel',
]);

/** @param {string} tag @returns {'guard' | 'modifier' | 'unknown'} */
export function kindOfTag(tag) {
  if (FIXED.has(tag)) return 'guard';
  const [family, id, ...rest] = tag.split(':');
  if (rest.length === 0 && id !== undefined) {
    if (family === 'hot' && HOT.has(id)) return 'guard';
    if (family === 'exit' && EXIT.test(id)) return 'guard';
    if (family === 'regression' && REGRESSION.test(id)) return 'guard';
  }
  return MODIFIERS.has(tag) ? 'modifier' : 'unknown';
}

/**
 * What a call defines: a test, a suite or neither.
 *
 * @param {any} call
 * @returns {{ kind: 'test' | 'suite', call: any } | null}
 */
function classify(call) {
  let callee = call.callee;
  // `test.each(table)(name, fn)`: the outer call is the definition.
  if (callee.type === 'CallExpression') callee = callee.callee;
  const members = [];
  while (callee.type === 'MemberExpression' && !callee.computed) {
    members.unshift(callee.property.name);
    callee = callee.object;
  }
  if (callee.type !== 'Identifier') return null;
  const root = callee.name;
  const args = call.arguments;
  const hasBody = args.some(
    (/** @type {any} */ a) =>
      a.type === 'ArrowFunctionExpression' || a.type === 'FunctionExpression',
  );
  const isTodo = members.includes('todo');
  if (!hasBody && !isTodo) return null;
  if (args[0]?.type === 'ArrowFunctionExpression' || args[0]?.type === 'FunctionExpression')
    return null;
  if (root === 'test' || root === 'it') {
    if (members[0] === 'describe') {
      return members.slice(1).every((m) => MODS.has(m)) ? { kind: 'suite', call } : null;
    }
    return members.every((m) => MODS.has(m)) ? { kind: 'test', call } : null;
  }
  if (root === 'describe' || root === 'suite') {
    return members.every((m) => MODS.has(m)) ? { kind: 'suite', call } : null;
  }
  return null;
}

/**
 * The tags a call states itself.
 *
 * @param {any} call
 * @param {boolean} titleTags whether `@name` words of the title count (Playwright files)
 * @returns {{ tags: string[], dynamic: boolean }}
 */
function ownTags(call, titleTags) {
  /** @type {string[]} */
  const tags = [];
  let dynamic = false;
  const add = (/** @type {string} */ raw) => tags.push(raw.replace(/^@/, ''));
  for (const arg of call.arguments) {
    if (arg.type !== 'ObjectExpression') continue;
    for (const property of arg.properties) {
      if (property.type !== 'Property' || property.computed) continue;
      const key = property.key.name ?? property.key.value;
      if (key !== 'tags' && key !== 'tag') continue;
      const value = property.value;
      const single = staticString(value);
      if (single !== null) add(single);
      else if (value.type === 'ArrayExpression') {
        for (const element of value.elements) {
          const text = staticString(element);
          if (text === null) dynamic = true;
          else add(text);
        }
      } else dynamic = true;
    }
  }
  if (titleTags) {
    const title = staticString(call.arguments[0]);
    for (const match of (title ?? '').matchAll(/(?:^|\s)@(\S+)/g)) add(match[1] ?? '');
  }
  return { tags, dynamic };
}

/** @type {import('eslint').Rule.RuleModule} */
export const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'Every test carries exactly one guard tag (test-strategy.md Rule 1).' },
    schema: [],
    messages: {
      noGuard:
        'A test carries exactly one guard tag: hot:<id>, format, security, determinism, exit:<Mxx-Xnn>, regression:<issue> or journey (test-strategy.md Rule 1).',
      manyGuards: 'A test carries exactly one guard tag, not {{count}} ({{tags}}).',
      unknownTag: 'The tag `{{tag}}` is not in packages/tools/eslint-plugin-local/guard-tags.json.',
      dynamicTags:
        'Tags are string literals, so that they can be checked without running the test.',
      moduleTag:
        '`@module-tag` hides a tag from the one-guard-tag rule; tag each test in its options.',
    },
  },
  create(context) {
    const titleTags = repoPath(context).includes('/e2e/');
    /** @type {string[][]} */
    const suites = [];
    /** @type {Map<unknown, boolean>} */
    const opened = new Map();

    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (comment.value.includes('@module-tag')) {
            context.report({ loc: /** @type {any} */ (comment.loc), messageId: 'moduleTag' });
          }
        }
      },
      CallExpression(/** @type {any} */ node) {
        const found = classify(node);
        if (found === null) return;
        const { tags, dynamic } = ownTags(node, titleTags);
        for (const tag of tags) {
          if (kindOfTag(tag) === 'unknown')
            context.report({ node, messageId: 'unknownTag', data: { tag } });
        }
        if (dynamic) context.report({ node, messageId: 'dynamicTags' });
        if (found.kind === 'suite') {
          suites.push(tags);
          opened.set(node, true);
          return;
        }
        const all = [...suites.flat(), ...tags];
        const guards = all.filter((tag) => kindOfTag(tag) === 'guard');
        if (dynamic) return; // already reported; the count would be a guess
        if (guards.length === 0) context.report({ node, messageId: 'noGuard' });
        else if (guards.length > 1) {
          context.report({
            node,
            messageId: 'manyGuards',
            data: { count: String(guards.length), tags: guards.join(', ') },
          });
        }
      },
      'CallExpression:exit'(/** @type {any} */ node) {
        if (opened.delete(node)) suites.pop();
      },
    };
  },
};
