/**
 * Finding a section of the guide by words (accents, capitals and the order of the words do not count).
 *
 * @remarks
 * Owns: the index of the sections and the order of what is found.
 * Does not own: the chapters or the words of their marks, which are read once for each language.
 * Runs in: Electron renderer.
 */
import type { GuideChapter, GuidePlace } from '@/shared/guide-door/index.ts';
import { foldText } from '@/shared/lib/index.ts';
import { wordsOfMark, type Messages } from './marks.ts';
import type { Block, ChapterText, Line } from './parse.ts';

export interface Entry {
  readonly place: GuidePlace;
  readonly title: string;
  /** The title of the chapter, for a section of it. */
  readonly within: string | null;
  readonly text: string;
}

export interface Found extends Entry {
  /** The words round the first place where the search was found. */
  readonly snippet: string;
}

export function lineText(line: Line, messages: Messages): string {
  return line
    .map((piece) =>
      piece.kind === 'mark'
        ? (wordsOfMark(messages, piece.name, piece.value)?.text ?? '')
        : piece.text,
    )
    .join('');
}

function blockText(block: Block, messages: Messages): string {
  switch (block.kind) {
    case 'paragraph':
    case 'note':
      return lineText(block.line, messages);
    case 'heading':
      return block.text;
    case 'steps':
    case 'list':
      return block.items.map((item) => lineText(item, messages)).join(' ');
    case 'table':
      return [block.head, ...block.rows]
        .map((row) => row.map((cell) => lineText(cell, messages)).join(' · '))
        .join('. ');
    case 'fold':
      return `${block.title}. ${blocksText(block.blocks, messages)}`;
    case 'start':
    case 'figure':
      return '';
  }
}

const blocksText = (blocks: readonly Block[], messages: Messages): string =>
  blocks
    .map((block) => blockText(block, messages))
    .filter((text) => text !== '')
    .join(' ');

export function indexOf(
  chapters: ReadonlyMap<GuideChapter, ChapterText>,
  messages: Messages,
): readonly Entry[] {
  return [...chapters].flatMap(([chapter, { title, lead, sections }]) => [
    {
      place: { chapter, section: null },
      title,
      within: null,
      text: blocksText(lead, messages),
    },
    ...sections.map((section) => ({
      place: { chapter, section: section.id },
      title: section.title,
      within: title,
      text: blocksText(section.blocks, messages),
    })),
  ]);
}

const SNIPPET_CHARS = 110;
const MOST_FOUND = 20;

function snippetOf(text: string, word: string): string {
  const at = Math.max(0, foldText(text).indexOf(word));
  const from = at < SNIPPET_CHARS / 2 ? 0 : text.lastIndexOf(' ', at - SNIPPET_CHARS / 3) + 1;
  const cut = text.slice(from, from + SNIPPET_CHARS);
  return `${from > 0 ? '…' : ''}${cut.trim()}${from + SNIPPET_CHARS < text.length ? '…' : ''}`;
}

/** The sections that hold every word of `query`: first those with a word in the title. */
export function searchGuide(entries: readonly Entry[], query: string): readonly Found[] {
  const words = foldText(query)
    .split(/\s+/)
    .filter((word) => word !== '');
  if (words.length === 0) return [];
  return entries
    .flatMap((entry) => {
      const title = foldText(entry.title);
      // The title of the chapter too: "drone overlap" means the overlap of the chapter on drones.
      const all = `${title} ${foldText(`${entry.within ?? ''} ${entry.text}`)}`;
      if (!words.every((word) => all.includes(word))) return [];
      const inTitle = words.filter((word) => title.includes(word)).length;
      return [{ entry, inTitle }];
    })
    .sort((a, b) => b.inTitle - a.inTitle)
    .slice(0, MOST_FOUND)
    .map(({ entry }) => ({ ...entry, snippet: snippetOf(entry.text, words[0] ?? '') }));
}
