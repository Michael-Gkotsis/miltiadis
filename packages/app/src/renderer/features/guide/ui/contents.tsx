import { useId, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { GuidePlace } from '@/shared/guide-door/index.ts';
import { TextField } from '@/shared/ui/index.ts';
import { CONTENTS, type GroupId } from '../config/contents.ts';
import { searchGuide } from '../lib/search.ts';
import styles from './guide.module.css';
import type { GuideView } from './use-guide.ts';

export interface ShapeProps {
  readonly guide: GuideView;
  readonly place: GuidePlace | null;
  readonly query: string;
  readonly onQuery: (query: string) => void;
}

/** The titles of the groups, each written out where it is used. */
export function useGroupTitles(): Readonly<Record<GroupId, string>> {
  const { t } = useTranslation('guide');
  return {
    start: t('groups.start'),
    map: t('groups.map'),
    show: t('groups.show'),
    packs: t('groups.packs'),
    lookUp: t('groups.lookUp'),
  };
}

interface RowProps {
  readonly guide: GuideView;
  /** What is read. */
  readonly now: GuidePlace | null;
  readonly place: GuidePlace;
  readonly title: string;
  readonly detail?: string;
}

function Row({ guide, now, place, title, detail }: RowProps) {
  const isHere = now?.chapter === place.chapter && (place.section ?? now.section) === now.section;
  return (
    <li>
      <button
        type="button"
        className={styles['row']}
        aria-current={isHere ? 'page' : undefined}
        onClick={() => {
          guide.door.goTo(place);
        }}
      >
        {title}
        {detail !== undefined && <span className={styles['detail']}>{detail}</span>}
      </button>
    </li>
  );
}

function Results({ guide, place: now, query }: Omit<ShapeProps, 'onQuery'>) {
  const { t } = useTranslation('guide');
  const found = useMemo(() => searchGuide(guide.entries, query), [guide.entries, query]);
  return (
    <>
      <p role="status" className={styles['count']}>
        {t('search.found', { count: found.length })}
      </p>
      <ul className={styles['rows']} aria-label={t('search.label')}>
        {found.map(({ place, title, within, snippet }) => (
          <Row
            key={`${place.chapter} ${place.section ?? ''}`}
            guide={guide}
            now={now}
            place={place}
            title={title}
            detail={within === null ? snippet : `${within} · ${snippet}`}
          />
        ))}
      </ul>
    </>
  );
}

interface GroupProps extends Pick<ShapeProps, 'guide' | 'place'> {
  readonly id: GroupId;
  readonly title: string;
}

function Group({ guide, place: now, id, title }: GroupProps) {
  const headingId = useId();
  const chapters = CONTENTS.find(({ group }) => group === id)?.chapters ?? [];
  return (
    <section>
      <h3 id={headingId} className={styles['group']}>
        {title}
      </h3>
      <ul className={styles['rows']} aria-labelledby={headingId}>
        {chapters.map((chapter) => (
          <Row
            key={chapter}
            guide={guide}
            now={now}
            place={{ chapter, section: null }}
            title={guide.chapters.get(chapter)?.title ?? ''}
          />
        ))}
      </ul>
    </section>
  );
}

/** The search, and under it the contents or what was found. */
export function Contents({ guide, place, query, onQuery }: ShapeProps) {
  const { t } = useTranslation('guide');
  const titles = useGroupTitles();
  return (
    <>
      <div className={styles['search']}>
        <TextField
          label={t('search.label')}
          placeholder={t('search.placeholder')}
          value={query}
          onChange={onQuery}
        />
      </div>
      {query.trim() === '' ? (
        CONTENTS.map(({ group }) => (
          <Group key={group} guide={guide} place={place} id={group} title={titles[group]} />
        ))
      ) : (
        <Results guide={guide} place={place} query={query} />
      )}
    </>
  );
}
