import { useEffect, useId, useRef } from 'react';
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

/** One place: a section, or the beginning of a chapter with the list of its sections. */
function Place({ guide, place }: { readonly guide: GuideView; readonly place: GuidePlace }) {
  const groups = useGroupTitles();
  const chapter = guide.chapters.get(place.chapter);
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(place);
  useEffect(() => {
    // Not when the guide opens: the map or the button keeps the focus.
    if (isSamePlace(shown.current, place)) return;
    shown.current = place;
    heading.current?.focus();
  }, [place]);
  if (chapter === undefined) return null;
  const section = chapter.sections.find(({ id }) => id === place.section);
  const group = CONTENTS.find(({ chapters }) => chapters.includes(place.chapter))?.group;
  return (
    <article className={styles['article']}>
      <div>
        <p className={styles['within']}>
          {section === undefined ? group !== undefined && groups[group] : chapter.title}
        </p>
        <h2 ref={heading} tabIndex={-1} className={styles['title']}>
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
export function BesideMap({ guide, query, onQuery }: ShapeProps) {
  const { t } = useTranslation('guide');
  const headingId = useId();
  const { door, state } = guide;
  const { place } = state;
  return (
    <aside
      className={styles['side']}
      aria-labelledby={headingId}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        door.close();
      }}
    >
      <header className={styles['head']}>
        {place === null ? (
          <h2 id={headingId} className={styles['name']}>
            {t('title')}
          </h2>
        ) : (
          <button
            id={headingId}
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
          <Contents guide={guide} query={query} onQuery={onQuery} />
        ) : (
          <Place guide={guide} place={place} />
        )}
      </div>
      {place !== null && <Neighbours guide={guide} place={place} />}
    </aside>
  );
}
