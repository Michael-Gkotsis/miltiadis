import { GUIDE_CHAPTERS, type GuideChapter } from '@/shared/guide-door/index.ts';
import { parseChapter, type ChapterText } from '../lib/parse.ts';

/** The files of the chapters, by path. They come with the chunk of the guide, which loads when it is opened. */
const FILES = import.meta.glob<string>('../chapters/*/*.md', {
  eager: true,
  query: '?raw',
  import: 'default',
});

/** The languages that have a chapter of their own; English has all. */
export const LANGUAGES = [...new Set(Object.keys(FILES).map((path) => path.split('/')[2] ?? ''))];

const read = new Map<string, ReadonlyMap<GuideChapter, ChapterText>>();

/** Every chapter in `language`, or in English where it has none. */
export function chaptersIn(language: string): ReadonlyMap<GuideChapter, ChapterText> {
  const known = read.get(language);
  if (known !== undefined) return known;
  const chapters = new Map(
    GUIDE_CHAPTERS.map((id): [GuideChapter, ChapterText] => {
      const source = FILES[`../chapters/${language}/${id}.md`] ?? FILES[`../chapters/en/${id}.md`];
      if (source === undefined) throw new Error(`The guide has no chapter ${id}.`);
      return [id, parseChapter(source)];
    }),
  );
  read.set(language, chapters);
  return chapters;
}
