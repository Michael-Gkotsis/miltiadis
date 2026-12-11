/**
 * A parser for the small subset of YAML that the workflows of this repository use.
 *
 * @remarks
 * Owns: turning workflow text into plain values, and refusing everything outside the subset.
 * Does not own: the lint rules (`workflow-lint.ts`) or any YAML feature the workflows do not use.
 * Runs in: Node 24 and 26 only.
 *
 * Why not a YAML library: M00-T02 may add only the formatter and commitlint as dependencies, and
 * the workflows are ours, so they are written in a small subset. The parser throws on anything
 * else (anchors, aliases, tags, tabs, multi-line plain or quoted scalars, several documents), so a
 * workflow that steps outside the subset fails the lint instead of being half-read.
 *
 * Supported: comments; block mappings and sequences (a sequence may sit at the indent of its key);
 * plain, single-quoted and double-quoted one-line scalars; `|` and `>` block scalars; one-line flow
 * sequences and mappings; `true`, `false`, `null` and `~`. Other scalars stay strings, numbers too.
 *
 * @packageDocumentation
 */

/** A parsed value. */
export type YamlValue = null | boolean | string | YamlValue[] | { [key: string]: YamlValue };

/** Thrown for malformed input and for input outside the supported subset. */
export class YamlError extends Error {
  readonly line: number;
  constructor(message: string, line: number) {
    super(`line ${line}: ${message}`);
    this.name = 'YamlError';
    this.line = line;
  }
}

const KEY = /^("[^"]*"|'[^']*'|[^\s:'"#\-[\]{},&*!|>%@`][^:]*?|-[^\s:][^:]*?)\s*:(?:\s+(.*))?$/;

/** Parses `text`; the result of an empty document is `null`. */
export function parseYaml(text: string): YamlValue {
  return new Parser(text).parseDocument();
}

/** Removes a trailing ` # comment` that is outside quotes; keeps the rest as it is. */
export function stripComment(line: string): string {
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote !== null) {
      if (c === '\\' && quote === '"') i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '#' && (i === 0 || line[i - 1] === ' ')) {
      return line.slice(0, i).trimEnd();
    }
  }
  return line.trimEnd();
}

class Parser {
  private readonly lines: string[];
  private i = 0;

  constructor(text: string) {
    this.lines = text.replace(/\r\n/g, '\n').split('\n');
  }

  parseDocument(): YamlValue {
    for (let n = 0; n < this.lines.length; n++) {
      if (this.lines[n]?.includes('\t')) {
        // Tabs are allowed inside a block scalar, but never worth the doubt in a workflow.
        if (/^\s*\t/.test(this.lines[n] ?? '')) throw new YamlError('tab in indentation', n + 1);
      }
    }
    this.skipBlank();
    if (this.i < this.lines.length && /^---\s*$/.test(this.lines[this.i] ?? '')) this.i++;
    this.skipBlank();
    if (this.i >= this.lines.length) return null;
    const value = this.parseBlock(this.indentOf(this.i));
    this.skipBlank();
    if (this.i < this.lines.length) {
      throw new YamlError('unexpected content (several documents or bad indentation)', this.i + 1);
    }
    return value;
  }

  private indentOf(index: number): number {
    const line = this.lines[index] ?? '';
    return line.length - line.trimStart().length;
  }

  private content(index: number): string {
    return stripComment(this.lines[index] ?? '').trim();
  }

  /** Moves past empty lines and comment-only lines. */
  private skipBlank(): void {
    while (this.i < this.lines.length && this.content(this.i) === '') this.i++;
  }

  private parseBlock(indent: number): YamlValue {
    const text = this.content(this.i);
    if (text === '-' || text.startsWith('- ')) return this.parseSequence(indent);
    return this.parseMapping(indent);
  }

  private parseMapping(indent: number): { [key: string]: YamlValue } {
    const map: { [key: string]: YamlValue } = {};
    for (;;) {
      this.skipBlank();
      if (this.i >= this.lines.length || this.indentOf(this.i) < indent) return map;
      const lineNo = this.i + 1;
      if (this.indentOf(this.i) > indent) throw new YamlError('unexpected indentation', lineNo);
      const text = this.content(this.i);
      if (text === '-' || text.startsWith('- ')) return map;
      const match = KEY.exec(text);
      if (match === null) throw new YamlError(`not a "key: value" line: ${text}`, lineNo);
      const key = unquote(match[1] ?? '', lineNo);
      if (Object.hasOwn(map, key)) throw new YamlError(`duplicate key ${key}`, lineNo);
      const rest = (match[2] ?? '').trim();
      map[key] = this.parseValueAfterKey(indent, rest, lineNo);
    }
  }

  private parseValueAfterKey(indent: number, rest: string, lineNo: number): YamlValue {
    if (rest === '') {
      this.i++;
      this.skipBlank();
      if (this.i >= this.lines.length) return null;
      const next = this.indentOf(this.i);
      const text = this.content(this.i);
      const isSequence = text === '-' || text.startsWith('- ');
      if (next > indent) return this.parseBlock(next);
      if (next === indent && isSequence) return this.parseSequence(indent);
      return null;
    }
    if (/^[|>][+-]?$/.test(rest)) return this.parseBlockScalar(indent, rest.startsWith('>'));
    this.i++;
    return parseInline(rest, lineNo);
  }

  private parseSequence(indent: number): YamlValue[] {
    const items: YamlValue[] = [];
    for (;;) {
      this.skipBlank();
      if (this.i >= this.lines.length || this.indentOf(this.i) < indent) return items;
      const lineNo = this.i + 1;
      const text = this.content(this.i);
      if (this.indentOf(this.i) > indent) throw new YamlError('unexpected indentation', lineNo);
      if (!(text === '-' || text.startsWith('- '))) return items;
      const raw = this.lines[this.i] ?? '';
      const dash = raw.indexOf('-');
      const after = raw.slice(dash + 1);
      const gap = after.length - after.trimStart().length;
      const inner = stripComment(after).trim();
      if (inner === '') {
        this.i++;
        this.skipBlank();
        const next = this.i < this.lines.length ? this.indentOf(this.i) : -1;
        items.push(next > indent ? this.parseBlock(next) : null);
      } else if (KEY.test(inner) && !/^["'[{]/.test(inner)) {
        // A mapping that starts on the dash line: re-read the line as if it began at the key.
        const keyIndent = dash + 1 + gap;
        this.lines[this.i] = ' '.repeat(keyIndent) + raw.slice(keyIndent);
        items.push(this.parseMapping(keyIndent));
      } else if (/^[|>][+-]?$/.test(inner)) {
        items.push(this.parseBlockScalar(indent, inner.startsWith('>')));
      } else {
        this.i++;
        items.push(parseInline(inner, lineNo));
      }
    }
  }

  /** The current line is the one with the `|` or `>` header; the text follows, indented deeper. */
  private parseBlockScalar(parentIndent: number, folded: boolean): string {
    this.i++;
    const body: string[] = [];
    let blockIndent = -1;
    while (this.i < this.lines.length) {
      const line = this.lines[this.i] ?? '';
      if (line.trim() === '') {
        body.push('');
        this.i++;
        continue;
      }
      const indent = this.indentOf(this.i);
      if (indent <= parentIndent) break;
      if (blockIndent === -1) blockIndent = indent;
      body.push(line.slice(Math.min(blockIndent, indent)));
      this.i++;
    }
    while (body.length > 0 && body[body.length - 1] === '') body.pop();
    return body.join(folded ? ' ' : '\n');
  }
}

function unquote(token: string, lineNo: number): string {
  if (token.startsWith("'") && token.endsWith("'") && token.length >= 2) {
    return token.slice(1, -1).replaceAll("''", "'");
  }
  if (token.startsWith('"') && token.endsWith('"') && token.length >= 2) {
    return token.slice(1, -1).replace(/\\(["\\nt/])/g, (_all, c: string) => {
      return c === 'n' ? '\n' : c === 't' ? '\t' : c;
    });
  }
  if (token.startsWith('"') || token.startsWith("'")) {
    throw new YamlError(`unterminated quoted scalar: ${token}`, lineNo);
  }
  return token;
}

/** A one-line value: a quoted or plain scalar, or a flow sequence or mapping. */
function parseInline(text: string, lineNo: number): YamlValue {
  const t = text.trim();
  if (t.startsWith('[') || t.startsWith('{')) return parseFlow(t, lineNo);
  if (/^[&*!%@`]/.test(t)) {
    throw new YamlError(`anchors, aliases, tags and directives are not supported: ${t}`, lineNo);
  }
  if (t.startsWith('"') || t.startsWith("'")) {
    const quote = t[0] ?? '"';
    let end = -1;
    for (let i = 1; i < t.length; i++) {
      if (quote === '"' && t[i] === '\\') i++;
      else if (t[i] === quote) {
        if (quote === "'" && t[i + 1] === "'") i++;
        else {
          end = i;
          break;
        }
      }
    }
    if (end === -1) throw new YamlError(`unterminated quoted scalar (multi-line): ${t}`, lineNo);
    if (t.slice(end + 1).trim() !== '')
      throw new YamlError(`text after a quoted scalar: ${t}`, lineNo);
    return unquote(t.slice(0, end + 1), lineNo);
  }
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (t === 'null' || t === '~' || t === '') return null;
  return t;
}

function parseFlow(text: string, lineNo: number): YamlValue {
  const open = text[0];
  const close = open === '[' ? ']' : '}';
  if (!text.endsWith(close)) throw new YamlError(`unterminated flow collection: ${text}`, lineNo);
  const inner = text.slice(1, -1);
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (quote !== null) {
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') depth--;
    else if (c === ',' && depth === 0) {
      parts.push(inner.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(inner.slice(start));
  const nonEmpty = parts.map((p) => p.trim()).filter((p) => p !== '');
  if (open === '[') return nonEmpty.map((p) => parseInline(p, lineNo));
  const map: { [key: string]: YamlValue } = {};
  for (const part of nonEmpty) {
    const match = KEY.exec(part);
    if (match === null)
      throw new YamlError(`not a "key: value" pair in a flow mapping: ${part}`, lineNo);
    map[unquote(match[1] ?? '', lineNo)] = parseInline(match[2] ?? '', lineNo);
  }
  return map;
}
