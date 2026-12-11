/**
 * Helpers shared by the local rules.
 *
 * @remarks
 * Owns: the repository-relative path of the linted file (the same on Windows and Linux) and the
 * small syntax helpers that more than one rule needs.
 * Does not own: any rule.
 * Runs in: Node 24 and 26 only (ESLint).
 *
 * @packageDocumentation
 */
import { isAbsolute, relative } from 'node:path';

/** The 12 `Math` members that ECMAScript defines exactly (M0 plan 4.3, SIM-DET-02). */
export const EXACT_MATH_MEMBERS = Object.freeze([
  'abs',
  'sign',
  'min',
  'max',
  'floor',
  'ceil',
  'round',
  'trunc',
  'fround',
  'imul',
  'clz32',
  'sqrt',
]);

/** The one file of an engine package that may touch `Math` (M0 plan 4.3). */
export const DET_MATH_FILE = 'packages/domain/src/det-math/exact.ts';

/**
 * The linted file as a forward-slash path relative to the working directory, so the same rule
 * decides the same way on Windows and Linux. A file outside the working directory keeps its
 * absolute path (with forward slashes).
 *
 * @param {import('eslint').Rule.RuleContext} context
 * @returns {string}
 */
export function repoPath(context) {
  const filename = context.filename;
  const rel = isAbsolute(filename) ? relative(context.cwd, filename) : filename;
  return rel.replaceAll('\\', '/');
}

/**
 * The package a repository path belongs to and the path inside it.
 *
 * @param {string} path forward-slash repository path
 * @returns {{ name: string, inner: string } | null}
 */
export function packageOf(path) {
  const match = /^packages\/([^/]+)\/(.*)$/.exec(path);
  return match === null ? null : { name: match[1] ?? '', inner: match[2] ?? '' };
}

/**
 * The string value of a literal or a template literal without expressions, else null.
 *
 * @param {import('estree').Node | null | undefined} node
 * @returns {string | null}
 */
export function staticString(node) {
  if (node === null || node === undefined) return null;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis[0]?.value.cooked ?? null;
  }
  return null;
}

/**
 * Adds a listener under a selector; several rules or doors may share a selector.
 *
 * @param {Record<string, (node: never) => void>} listeners
 * @param {string} selector
 * @param {(node: never) => void} fn
 */
export function listen(listeners, selector, fn) {
  const previous = listeners[selector];
  listeners[selector] =
    previous === undefined
      ? fn
      : (node) => {
          previous(node);
          fn(node);
        };
}
