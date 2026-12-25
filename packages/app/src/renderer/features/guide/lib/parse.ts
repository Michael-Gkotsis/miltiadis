/**
 * Reads the text of a chapter (`../chapters/README.md` has the marks).
 *
 * @remarks
 * Owns: the few marks that the chapters use, and what they become. A mark that is not known throws, so
 * that a slip of the pen is found by the test that reads every chapter.
 * Does not own: what a mark in double braces shows (`marks.ts`) or how it looks (`../ui`).
 * Runs in: Electron renderer.
 */

/** A piece of a line. */
export type Inline =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'strong'; readonly text: string }
  /** What is typed, or the name of a file. */
  | { readonly kind: 'code'; readonly text: string }
  | { readonly kind: 'link'; readonly text: string; readonly to: string }
  /** `{{name:value}}`: something that the application itself names. */
  | { readonly kind: 'mark'; readonly name: string; readonly value: string };

export type Line = readonly Inline[];

export type Block =
  | { readonly kind: 'paragraph' | 'note'; readonly line: Line }
  | { readonly kind: 'heading'; readonly text: string }
  | { readonly kind: 'steps' | 'list'; readonly items: readonly Line[] }
  | { readonly kind: 'table'; readonly head: readonly Line[]; readonly rows: readonly Line[][] }
  | { readonly kind: 'start' | 'figure'; readonly id: string }
  /** Technical details, folded until they are asked for. */
  | { readonly kind: 'fold'; readonly title: string; readonly blocks: readonly Block[] };

export interface Section {
  readonly id: string;
  readonly title: string;
  readonly blocks: readonly Block[];
}

export interface ChapterText {
  readonly title: string;
  /** What stands before the first section. */
  readonly lead: readonly Block[];
  readonly sections: readonly Section[];
}

const INLINE = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(#([^)]+)\)|\{\{([a-z-]+):([^}]+)\}\}/g;

export function parseLine(source: string): Line {
  const line: Inline[] = [];
  let end = 0;
  for (const match of source.matchAll(INLINE)) {
    if (match.index > end) line.push({ kind: 'text', text: source.slice(end, match.index) });
    end = match.index + match[0].length;
    const [, strong, code, linked, to, name, value] = match;
    if (strong !== undefined) line.push({ kind: 'strong', text: strong });
    else if (code !== undefined) line.push({ kind: 'code', text: code });
    else if (linked !== undefined && to !== undefined)
      line.push({ kind: 'link', text: linked, to });
    else if (name !== undefined && value !== undefined) line.push({ kind: 'mark', name, value });
  }
  if (end < source.length) line.push({ kind: 'text', text: source.slice(end) });
  for (const piece of line) {
    // Marks do not nest, so one inside another would be shown as it is written.
    if (piece.kind !== 'mark' && /\*\*|`|\{\{|\}\}|\]\(/.test(piece.text)) {
      throw new Error(`A mark without its other half, or inside another: ${source}`);
    }
  }
  return line;
}

const cellsOf = (row: string): Line[] =>
  row
    .slice(1, -1)
    .split('|')
    .map((cell) => parseLine(cell.trim()));

const STEP = /^\d+\. /;
const ITEM = /^- /;
const ALONE = /^\{\{(start|figure):([a-z-]+)\}\}$/;

/** Reads one block, whose lines belong together. */
function parseBlock(lines: readonly string[]): Block {
  const [first = ''] = lines;
  const alone = ALONE.exec(first);
  if (alone?.[2] !== undefined && lines.length === 1) {
    return { kind: alone[1] === 'start' ? 'start' : 'figure', id: alone[2] };
  }
  if (first.startsWith('### ')) return { kind: 'heading', text: first.slice(4) };
  if (first.startsWith('|')) {
    const [head = '', , ...rows] = lines;
    return { kind: 'table', head: cellsOf(head), rows: rows.map(cellsOf) };
  }
  for (const [kind, start] of [
    ['steps', STEP],
    ['list', ITEM],
  ] as const) {
    if (!start.test(first)) continue;
    const items: string[] = [];
    for (const line of lines) {
      // A line that begins with neither goes on with the item before it.
      if (start.test(line)) items.push(line.replace(start, ''));
      else items.push(`${items.pop() ?? ''} ${line.trim()}`);
    }
    return { kind, items: items.map(parseLine) };
  }
  if (first.startsWith('> ')) {
    return {
      kind: 'note',
      line: parseLine(lines.map((line) => line.replace(/^> ?/, '')).join(' ')),
    };
  }
  if (first.startsWith('#')) throw new Error(`A heading in the wrong place: ${first}`);
  return { kind: 'paragraph', line: parseLine(lines.join(' ')) };
}

/** The blocks of a run of lines. A fold runs from `::: Title` to `:::`. */
function parseBlocks(lines: readonly string[]): readonly Block[] {
  const blocks: Block[] = [];
  let open: string[] = [];
  let fold: { readonly title: string; readonly from: number } | null = null;
  const finish = (): void => {
    if (open.length > 0) blocks.push(parseBlock(open));
    open = [];
  };
  for (const [at, line] of lines.entries()) {
    if (fold !== null) {
      if (line !== ':::') continue;
      blocks.push({
        kind: 'fold',
        title: fold.title,
        blocks: parseBlocks(lines.slice(fold.from, at)),
      });
      fold = null;
    } else if (line.startsWith('::: ')) {
      finish();
      fold = { title: line.slice(4), from: at + 1 };
    } else if (line === '') finish();
    else open.push(line);
  }
  if (fold !== null) throw new Error('A fold without its end.');
  finish();
  return blocks;
}

const TITLE = /^# (.+)$/;
const SECTION = /^## (.+) \{#([a-z-]+)\}$/;

export function parseChapter(source: string): ChapterText {
  const [first = '', ...lines] = source.split('\n').map((line) => line.trimEnd());
  const title = TITLE.exec(first)?.[1];
  if (title === undefined) throw new Error('A chapter begins with its title.');
  const starts = lines.flatMap((line, at) => (line.startsWith('## ') ? [at] : []));
  const sections = starts.map((from, i): Section => {
    const [, name, id] = SECTION.exec(lines[from] ?? '') ?? [];
    if (name === undefined || id === undefined) {
      throw new Error(`A section needs an id: ${lines[from] ?? ''}`);
    }
    return { id, title: name, blocks: parseBlocks(lines.slice(from + 1, starts[i + 1])) };
  });
  return { title, lead: parseBlocks(lines.slice(0, starts[0])), sections };
}
