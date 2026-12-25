import { useEffect, useRef, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { GuidePlace } from '@/shared/guide-door/index.ts';
import { CLOSE_GLYPH, IconButton } from '@/shared/ui/index.ts';
import { CONTENTS } from '../config/contents.ts';
import { Blocks } from './blocks.tsx';
import { Contents, useGroupTitles, type ShapeProps } from './contents.tsx';
import styles from './guide.module.css';
import { isSamePlace, type GuideView } from './use-guide.ts';

const WHOLE = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />
  </svg>
);

interface PlaceProps {
  readonly guide: GuideView;
  readonly place: GuidePlace;
  readonly title: RefObject<HTMLHeadingElement | null>;
}

/** One place: a section, or the beginning of a chapter with the list of its sections. */
function Place({ guide, place, title }: PlaceProps) {
  const groups = useGroupTitles();
  const chapter = guide.chapters.get(place.chapter);
  if (chapter === undefined) return null;
  const section = chapter.sections.find(({ id }) => id === place.section);
  const group = CONTENTS.find(({ chapters }) => chapters.includes(place.chapter))?.group;
  return (
    <article className={styles['article']}>
      <div>
        <p className={styles['within']}>
          {section === undefined ? group !== undefined && groups[group] : chapter.title}
        </p>
        <h2 ref={title} tabIndex={-1} className={styles['title']}>
          {section?.title ?? chapter.title}
        </h2>
      </div>
      <Blocks guide={guide} blocks={section?.blocks ?? chapter.lead} />
      {section === undefined && (
        <ul className={styles['sections']}>
          {chapter.sections.map(({ id, title }) => (
            <li key={id}>
              <button
                type="button"
                className={styles['row']}
                onClick={() => {
                  guide.door.goTo({ chapter: place.chapter, section: id });
                }}
              >
                {title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

/** The places before and after this one, in the order in which the guide is read. */
function Neighbours({ guide, place }: { readonly guide: GuideView; readonly place: GuidePlace }) {
  const { t } = useTranslation('guide');
  const at = guide.entries.findIndex((entry) => isSamePlace(entry.place, place));
  const [before, after] = [guide.entries[at - 1], guide.entries[at + 1]];
  return (
    <nav className={styles['neighbours']}>
      {before !== undefined && (
        <button
          type="button"
          className={styles['neighbour']}
          aria-label={t('previous', { title: before.title })}
          onClick={() => {
            guide.door.goTo(before.place);
          }}
        >
          ‹ {before.title}
        </button>
      )}
      {after !== undefined && (
        <button
          type="button"
          className={`${styles['neighbour'] ?? ''} ${styles['after'] ?? ''}`}
          aria-label={t('next', { title: after.title })}
          onClick={() => {
            guide.door.goTo(after.place);
          }}
        >
          {after.title} ›
        </button>
      )}
    </nav>
  );
}

/** The guide as a column at the right of the map, one place at a time, to be read while the hands work. */
export function BesideMap({ guide, place, query, onQuery }: ShapeProps) {
  const { t } = useTranslation('guide');
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    // What was pressed is gone with the place before, and with it the focus. The map or the button that
    // has it when the guide opens keeps it.
    if (document.activeElement === document.body) title.current?.focus();
  }, [place]);
  const { door } = guide;
  return (
    <aside
      data-guide
      className={styles['side']}
      aria-label={t('title')}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        door.close();
      }}
    >
      <header className={styles['head']}>
        {place === null ? (
          <h2 ref={title} tabIndex={-1} className={styles['name']}>
            {t('title')}
          </h2>
        ) : (
          <button
            type="button"
            className={styles['back']}
            onClick={() => {
              door.goTo(null);
            }}
          >
            ‹ {t('contents')}
          </button>
        )}
        <IconButton
          label={t('whole')}
          icon={WHOLE}
          onPress={() => {
            door.setMode('whole');
          }}
        />
        <IconButton label={t('close')} icon={CLOSE_GLYPH} onPress={door.close} />
      </header>
      {/* A place of its own for each place, so that each begins at its top. */}
      <div
        key={place === null ? '' : `${place.chapter} ${place.section ?? ''}`}
        className={styles['scroll']}
      >
        {place === null ? (
          <Contents guide={guide} place={null} query={query} onQuery={onQuery} />
        ) : (
          <Place guide={guide} place={place} title={title} />
        )}
      </div>
      {place !== null && <Neighbours guide={guide} place={place} />}
    </aside>
  );
}
