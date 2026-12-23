/**
 * The comment-tag check, shared by `local/comment-tags` (TypeScript and JavaScript comments) and the
 * Rust comment scan of `pnpm tools docs:check`.
 *
 * @remarks
 * Owns: reading `tags.json` and deciding, for the lines of a file's comments, which tag lines break
 * STD-CMT-06 (M0 plan 9.2): an unknown upper-case tag, `FIXME`, `XXX`, a bare `TODO`, a tag with no
 * text, a wrong argument, `GENERATED:` away from the top of the file, and a `PERF:` whose `Bench:` id is
 * missing from `budgets.json`.
 * Does not own: finding the comments in a language (the rule and the Rust scanner do that), or
 * `budgets.json` itself (the benchmark task, M00-T25).
 * Runs in: Node 24 and 26 only.
 *
 * @packageDocumentation
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const vocabulary = JSON.parse(readFileSync(new URL('./tags.json', import.meta.url), 'utf8'));

/** The tag names of the vocabulary. */
export const TAG_NAMES = Object.freeze(Object.keys(vocabulary.tags));

const FORBIDDEN = new Set(vocabulary.forbidden);
const BENCH_ID = new RegExp(vocabulary.benchId);
const ARGUMENTS = Object.fromEntries(
  Object.entries(vocabulary.tags).map(([name, spec]) => [
    name,
    spec.argument === undefined ? null : new RegExp(spec.argument),
  ]),
);
const TAG_LINE = /^([A-Z][A-Z0-9_]*)(?:\(([^)]*)\))?:(?:\s+(.*))?$/;
const WORD_LINE = /^(TODO|FIXME|XXX)(?![A-Za-z0-9_])/;

/**
 * One line of a comment, with the comment markers removed.
 *
 * @typedef {object} CommentLine
 * @property {string} text The line without its comment markers, trimmed.
 * @property {number} line 1-based line in the file.
 * @property {number} column 0-based column of the first character of `text`.
 * @property {number} group Lines of one comment, or of adjacent `//` lines, share a group number.
 */

/**
 * One report.
 *
 * @typedef {object} TagFinding
 * @property {number} line
 * @property {number} column
 * @property {'unknownTag' | 'forbiddenTag' | 'bareTodo' | 'emptyTag' | 'badArgument' | 'unexpectedArgument' | 'notFirstLine' | 'missingBench' | 'unknownBench'} id
 * @property {Record<string, string>} data
 */

/**
 * The benchmark ids of `budgets.json` (`{ kind, schemaVersion, budgets: [{ id }] }`). A missing or
 * unreadable file gives an empty set: no `PERF:` can pass before the file exists.
 *
 * @param {string} cwd Repository root.
 * @param {string} [relativePath] Overrides the path in `tags.json` (the fixtures use it).
 * @returns {Set<string>}
 */
export function readBudgetIds(cwd, relativePath = vocabulary.budgets) {
  const file = join(cwd, relativePath);
  if (!existsSync(file)) return new Set();
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    return new Set((parsed.budgets ?? []).map((/** @type {{ id: string }} */ b) => b.id));
  } catch {
    return new Set();
  }
}

/**
 * Checks the tag lines of one file.
 *
 * @param {readonly CommentLine[]} lines Every comment line of the file, in order.
 * @param {ReadonlySet<string>} budgetIds The known benchmark ids.
 * @returns {TagFinding[]}
 */
export function checkTagLines(lines, budgetIds) {
  /** @type {TagFinding[]} */
  const findings = [];
  /** @param {string} text */
  const startsTag = (text) => TAG_LINE.test(text) || WORD_LINE.test(text) || text.startsWith('@');
  lines.forEach((entry, index) => {
    const { text, line, column } = entry;
    const at = { line, column };
    const match = TAG_LINE.exec(text);
    if (match === null) {
      const word = WORD_LINE.exec(text)?.[1];
      if (word !== undefined) {
        findings.push({
          ...at,
          id: FORBIDDEN.has(word) ? 'forbiddenTag' : 'bareTodo',
          data: { tag: word },
        });
      }
      return;
    }
    const [, name = '', argument, first = ''] = match;
    if (FORBIDDEN.has(name)) {
      findings.push({ ...at, id: 'forbiddenTag', data: { tag: name } });
      return;
    }
    if (!TAG_NAMES.includes(name)) {
      findings.push({ ...at, id: 'unknownTag', data: { tag: name } });
      return;
    }
    const pattern = ARGUMENTS[name];
    if (pattern === null || pattern === undefined) {
      if (argument !== undefined) {
        findings.push({ ...at, id: 'unexpectedArgument', data: { tag: name } });
        return;
      }
    } else if (argument === undefined || !pattern.test(argument)) {
      findings.push(
        name === 'TODO' && argument === undefined
          ? { ...at, id: 'bareTodo', data: { tag: name } }
          : { ...at, id: 'badArgument', data: { tag: name } },
      );
      return;
    }
    if (vocabulary.tags[name].firstLineOnly === true && index !== 0) {
      findings.push({ ...at, id: 'notFirstLine', data: { tag: name } });
      return;
    }
    // The text of the tag: its own line and the lines of the same comment up to a blank line, a
    // `@` tag line or the next tag.
    let body = first;
    for (let next = index + 1; next < lines.length; next++) {
      const following = lines[next];
      if (following === undefined || following.group !== entry.group) break;
      if (following.text === '' || startsTag(following.text)) break;
      body += ` ${following.text}`;
    }
    if (body.trim() === '') {
      findings.push({ ...at, id: 'emptyTag', data: { tag: name } });
      return;
    }
    if (vocabulary.tags[name].bench === true) {
      // `Bench:` may sit on a continuation line.
      const id = /Bench:\s*([^\s,;()]+)/.exec(body)?.[1]?.replace(/\.+$/, '');
      if (id === undefined) findings.push({ ...at, id: 'missingBench', data: { tag: name } });
      else if (!BENCH_ID.test(id) || !budgetIds.has(id))
        findings.push({ ...at, id: 'unknownBench', data: { id } });
    }
  });
  return findings;
}
