import { createMemorySettings } from '@miltiadis/domain/testing';
import { expect, test, vi } from 'vitest';
import { GUIDE_CHAPTERS, GUIDE_LINKS } from '@/shared/guide-door/index.ts';
import { addWorkspaceMessages, createI18n, followLocale } from '@/shared/i18n/index.ts';
import { chaptersIn, LANGUAGES } from './config/chapters.ts';
import { CONTENTS } from './config/contents.ts';
import { pressesOf, STUDIO_KEYS, WINDOW_SHORTCUTS } from '@/shared/lib/index.ts';
import { ACTION_LABELS, wordsOfMark, type AppWords } from './lib/marks.ts';
import { parseChapter, type Block, type ChapterText, type Inline } from './lib/parse.ts';
import { indexOf, searchGuide } from './lib/search.ts';
import { FIGURES } from './ui/figures.tsx';

/** The chapter files, by path, to see one that is missing: the guide itself shows the English one. */
const FILES = Object.keys(import.meta.glob('./chapters/*/*.md'));

const i18n = createI18n();
addWorkspaceMessages(i18n);
const wordsIn = (language: string): AppWords => ({
  messages(namespace, key) {
    const text: unknown = i18n.getResource(language, namespace, key);
    return typeof text === 'string' ? text : undefined;
  },
  presses: pressesOf({}),
});
const words = wordsIn('en');

/** Every block of a chapter, those in folds too. */
const blocksOf = ({ lead, sections }: ChapterText): readonly Block[] =>
  [...lead, ...sections.flatMap(({ blocks }) => blocks)].flatMap((block) =>
    block.kind === 'fold' ? [block, ...block.blocks] : [block],
  );

function piecesOf(block: Block): readonly Inline[] {
  if (block.kind === 'paragraph' || block.kind === 'note') return block.line;
  if (block.kind === 'steps' || block.kind === 'list') return block.items.flat();
  if (block.kind === 'table') return [block.head, ...block.rows].flat(2);
  return [];
}

test(
  'every mark, link, button and picture of every chapter leads somewhere',
  { tags: ['format'] },
  async () => {
    // The Greek messages are a chunk of their own, loaded when Greek is chosen.
    const root = { lang: 'en' };
    followLocale(i18n, createMemorySettings({ 'ui.locale': 'el' }), root)();
    await vi.waitFor(
      () => {
        expect(root.lang).toBe('el');
      },
      { timeout: 4000 },
    );
    for (const language of LANGUAGES) {
      const missing = GUIDE_CHAPTERS.filter(
        (id) => !FILES.includes(`./chapters/${language}/${id}.md`),
      );
      expect.soft(missing, `chapters not in ${language}`).toEqual([]);
      const chapters = chaptersIn(language);
      const places = new Set(
        [...chapters].flatMap(([id, { sections }]) => [
          id,
          ...sections.map((section) => `${id}/${section.id}`),
        ]),
      );
      for (const [id, chapter] of chapters) {
        const where = `${language}/${id}`;
        // The same sections in every language, since links name them.
        expect
          .soft(
            chapter.sections.map((section) => section.id),
            where,
          )
          .toEqual(
            chaptersIn('en')
              .get(id)
              ?.sections.map((section) => section.id),
          );
        for (const block of blocksOf(chapter)) {
          if (block.kind === 'start') expect.soft(ACTION_LABELS, where).toHaveProperty(block.id);
          if (block.kind === 'figure') expect.soft(FIGURES, where).toHaveProperty(block.id);
          if (block.kind === 'table') {
            const widths = new Set([block.head, ...block.rows].map((row) => row.length));
            expect.soft(widths.size, `${where}: a table with rows of one length`).toBe(1);
          }
          for (const piece of piecesOf(block)) {
            if (piece.kind === 'link') expect.soft([...places], where).toContain(piece.to);
            if (piece.kind === 'mark') {
              const said = wordsOfMark(wordsIn(language), piece.name, piece.value);
              expect.soft(said?.text, `${where}: ${piece.name}:${piece.value}`).toMatch(/^[^{}]+$/);
            }
          }
        }
      }
      for (const { chapter, section } of Object.values(GUIDE_LINKS)) {
        expect.soft([...places]).toContain(section === null ? chapter : `${chapter}/${section}`);
      }
    }
    expect(CONTENTS.flatMap(({ chapters }) => chapters)).toEqual([...GUIDE_CHAPTERS]);
  },
);

test(
  'the guide names every shortcut of the application and every key of the studio',
  { tags: ['format'] },
  () => {
    const missing = (
      language: string,
      id: 'keys' | 'studio',
      mark: string,
      all: readonly string[],
    ) => {
      const chapter = chaptersIn(language).get(id);
      const named = new Set(
        (chapter === undefined ? [] : blocksOf(chapter))
          .flatMap(piecesOf)
          .flatMap((piece) => (piece.kind === 'mark' && piece.name === mark ? [piece.value] : [])),
      );
      return all.filter((each) => !named.has(each));
    };
    const withKey = Object.entries(words.presses).filter(([, presses]) => presses.length > 0);
    const shortcuts = [...withKey.map(([name]) => name), ...Object.keys(WINDOW_SHORTCUTS)];
    for (const language of LANGUAGES) {
      expect(missing(language, 'keys', 'key', shortcuts)).toEqual([]);
      expect(missing(language, 'studio', 'studio-key', Object.keys(STUDIO_KEYS))).toEqual([]);
    }
    expect([...LANGUAGES].sort()).toEqual(['el', 'en']);
    // A planner's own key is said, and that there is none.
    const own = { ...words, presses: pressesOf({ distance: 'KeyW', sight: '' }) };
    expect(wordsOfMark(own, 'key', 'distance')?.text).toBe('W');
    expect(wordsOfMark(own, 'key', 'sight')?.text).toBe('no key set');
  },
);

test(
  'a chapter is read into its blocks, and a slip of the pen is refused',
  { tags: ['format'] },
  () => {
    const chapter = parseChapter(
      [
        '# Title',
        'Two lines,',
        'one paragraph.',
        '',
        '## First {#first}',
        '1. Press {{key:sight}}.',
        '2. Go on',
        '   here.',
        '',
        '::: More',
        '| A | B |',
        '|---|---|',
        '| **x** | [y](#draw) |',
        ':::',
      ].join('\n'),
    );
    expect(chapter).toEqual({
      title: 'Title',
      lead: [{ kind: 'paragraph', line: [{ kind: 'text', text: 'Two lines, one paragraph.' }] }],
      sections: [
        {
          id: 'first',
          title: 'First',
          blocks: [
            {
              kind: 'steps',
              items: [
                [
                  { kind: 'text', text: 'Press ' },
                  { kind: 'mark', name: 'key', value: 'sight' },
                  { kind: 'text', text: '.' },
                ],
                [{ kind: 'text', text: 'Go on here.' }],
              ],
            },
            {
              kind: 'fold',
              title: 'More',
              blocks: [
                {
                  kind: 'table',
                  head: [[{ kind: 'text', text: 'A' }], [{ kind: 'text', text: 'B' }]],
                  rows: [
                    [[{ kind: 'strong', text: 'x' }], [{ kind: 'link', text: 'y', to: 'draw' }]],
                  ],
                },
              ],
            },
          ],
        },
      ],
    });
    for (const slip of [
      'No title',
      '# T\n## No id',
      '# T\n::: Open',
      '# T\n**half',
      '# T\n{{key:x',
      '# T\n**{{key:sight}}**',
    ]) {
      expect(() => parseChapter(slip), slip).toThrow();
    }
  },
);

test(
  'a search finds sections by words, in any order, those with the word in the title first',
  { tags: ['format'] },
  () => {
    const entries = indexOf(chaptersIn('en'), words);
    const first = (query: string) => searchGuide(entries, query)[0]?.place;
    expect(first('ground points')).toEqual({ chapter: 'drone', section: 'ground-points' });
    expect(first('ROADS curves')).toEqual({ chapter: 'draw', section: 'shape' });
    // The section itself does not say "drone"; its chapter does.
    expect(searchGuide(entries, 'drone overlap').map(({ place }) => place)).toContainEqual({
      chapter: 'drone',
      section: 'fly',
    });
    // The words of a mark are found, although the file of the chapter does not hold them.
    expect(searchGuide(entries, 'viewshed').length).toBeGreaterThan(2);
    expect(searchGuide(entries, 'geopackage shapefile')[0]?.place.chapter).toBe('pack-files');
    expect(searchGuide(entries, 'zzz')).toEqual([]);
  },
);
