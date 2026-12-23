/**
 * The comment-tag check for Rust files (STD-CMT-06).
 *
 * @remarks
 * Owns: finding the comment lines of a Rust file (`//`, `///`, `//!` and nested block comments, skipping
 * string, raw string and character literals) and handing them to the shared check of
 * `eslint-plugin-local/comment-tags-core.js`, so TypeScript and Rust share one vocabulary
 * (`tags.json`).
 * Does not own: the vocabulary or the check (`comment-tags-core.js`), or Rust syntax beyond what
 * finding a comment needs.
 * Runs in: Node 24 and 26 only.
 *
 * @see docs/plans/M00-foundations.md section 9.2
 *
 * @packageDocumentation
 */
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** One comment line, in the shape of `comment-tags-core.js`. */
export interface CommentLine {
  readonly text: string;
  readonly line: number;
  readonly column: number;
  readonly group: number;
}

/** One report of the core check. */
export interface TagFinding {
  readonly line: number;
  readonly column: number;
  readonly id: string;
  readonly data: Readonly<Record<string, string>>;
}

interface Core {
  checkTagLines(lines: readonly CommentLine[], budgetIds: ReadonlySet<string>): TagFinding[];
  readBudgetIds(cwd: string): Set<string>;
}

/** Loads the shared check; it is plain JavaScript beside the lint rules, so the lint set-up needs no build. */
export async function loadCore(root: string): Promise<Core> {
  const url = pathToFileURL(
    join(root, 'packages/tools/eslint-plugin-local/comment-tags-core.js'),
  ).href;
  return (await import(url)) as Core;
}

/**
 * The comment lines of a Rust source file.
 *
 * @param source - The file text, LF line ends.
 */
export function rustCommentLines(source: string): CommentLine[] {
  const lines: CommentLine[] = [];
  let group = 0;
  let line = 1;
  let lineStart = 0;
  let lastLineCommentOn = -2;
  let i = 0;
  const n = source.length;

  while (i < n) {
    const c = source[i];
    const next = source[i + 1];
    if (c === '\n') {
      line++;
      i++;
      lineStart = i;
    } else if (c === '/' && next === '/') {
      const end = source.indexOf('\n', i);
      const stop = end === -1 ? n : end;
      const raw = source.slice(i + 2, stop);
      // `///` and `//!` leave one marker character; `////` is a plain comment.
      const marker = /^[/!]/.test(raw) && !raw.startsWith('//') ? 1 : 0;
      if (lastLineCommentOn + 1 !== line) group++;
      lastLineCommentOn = line;
      lines.push({
        text: raw.slice(marker).trim(),
        line,
        column: i - lineStart + 2 + marker,
        group,
      });
      i = stop;
    } else if (c === '/' && next === '*') {
      group++;
      let depth = 1;
      let j = i + 2;
      let text = '';
      let startLine = line;
      let column = i - lineStart + 2;
      const flush = (): void => {
        lines.push({
          text: text.replace(/^\s*\*+(?!\/)/, '').trim(),
          line: startLine,
          column,
          group,
        });
        text = '';
      };
      while (j < n && depth > 0) {
        const d = source[j];
        if (d === '/' && source[j + 1] === '*') {
          depth++;
          text += '/*';
          j += 2;
        } else if (d === '*' && source[j + 1] === '/') {
          depth--;
          if (depth > 0) text += '*/';
          j += 2;
        } else if (d === '\n') {
          flush();
          line++;
          j++;
          lineStart = j;
          startLine = line;
          column = 0;
        } else {
          text += d ?? '';
          j++;
        }
      }
      flush();
      i = j;
    } else if (c === '"') {
      i = skipString(source, i + 1, () => line++);
    } else if (c === 'r' && /^r#*"/.test(source.slice(i, i + 40))) {
      const hashes = /^r(#*)"/.exec(source.slice(i, i + 40))?.[1] ?? '';
      const close = `"${hashes}`;
      const start = i + 2 + hashes.length;
      const end = source.indexOf(close, start);
      const stop = end === -1 ? n : end + close.length;
      for (const ch of source.slice(i, stop)) if (ch === '\n') line++;
      i = stop;
    } else if (c === "'") {
      const literal = /^'(?:\\[^']*|[^\\'\n])'/.exec(source.slice(i, i + 12));
      i += literal === null ? 1 : literal[0].length; // a lifetime is only the quote
    } else {
      i++;
    }
  }
  return lines;
}

/** Index after the closing quote of a string that starts at `from` (after the opening quote). */
function skipString(source: string, from: number, newline: () => void): number {
  let i = from;
  while (i < source.length) {
    const c = source[i];
    if (c === '\\') {
      if (source[i + 1] === '\n') newline();
      i += 2;
    } else if (c === '"') {
      return i + 1;
    } else {
      if (c === '\n') newline();
      i++;
    }
  }
  return i;
}
