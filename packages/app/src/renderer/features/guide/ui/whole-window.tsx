import { useEffect, useRef } from 'react';
import { Dialog } from 'react-aria-components/Dialog';
import { Modal, ModalOverlay } from 'react-aria-components/Modal';
import { useTranslation } from 'react-i18next';
import type { GuidePlace } from '@/shared/guide-door/index.ts';
import { CLOSE_GLYPH, IconButton } from '@/shared/ui/index.ts';
import { CONTENTS } from '../config/contents.ts';
import { Blocks } from './blocks.tsx';
import { Contents, useGroupTitles, type ShapeProps } from './contents.tsx';
import styles from './guide.module.css';
import type { GuideView } from './use-guide.ts';

const SIDE = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 5h16v14H4zM14 5v14" />
  </svg>
);

/** A whole chapter, brought to the section that is asked for. */
function Chapter({ guide, place }: { readonly guide: GuideView; readonly place: GuidePlace }) {
  const groups = useGroupTitles();
  const article = useRef<HTMLElement>(null);
  useEffect(() => {
    const target =
      place.section === null
        ? article.current?.querySelector('h2')
        : article.current?.querySelector(`[data-section="${place.section}"]`);
    target?.scrollIntoView({ block: 'start' });
  }, [place]);
  const chapter = guide.chapters.get(place.chapter);
  const group = CONTENTS.find(({ chapters }) => chapters.includes(place.chapter))?.group;
  if (chapter === undefined) return null;
  return (
    <article ref={article} className={styles['article']}>
      <h2 className={styles['title']}>
        {group !== undefined && <span className={styles['within']}>{groups[group]}</span>}
        {chapter.title}
      </h2>
      <Blocks guide={guide} blocks={chapter.lead} />
      {chapter.sections.map(({ id, title, blocks }) => (
        <section key={id} className={styles['section']} data-section={id}>
          <h3 className={styles['subtitle']}>{title}</h3>
          <Blocks guide={guide} blocks={blocks} />
        </section>
      ))}
    </article>
  );
}

/** The guide over the whole window: the contents, a chapter and its sections side by side. */
export function WholeWindow({ guide, query, onQuery }: ShapeProps) {
  const { t } = useTranslation('guide');
  const { door, state } = guide;
  const place = state.place ?? { chapter: 'first-steps', section: null };
  const sections = guide.chapters.get(place.chapter)?.sections ?? [];
  return (
    <ModalOverlay
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) door.close();
      }}
      className={styles['overlay'] ?? ''}
    >
      <Modal className={styles['modal'] ?? ''}>
        <Dialog className={styles['whole'] ?? ''} aria-label={t('title')}>
          <nav className={styles['aside']} aria-label={t('contents')}>
            <Contents guide={guide} query={query} onQuery={onQuery} />
          </nav>
          <div className={styles['middle']}>
            <Chapter key={place.chapter} guide={guide} place={place} />
          </div>
          <div className={styles['right']}>
            <div className={styles['tools']}>
              {!state.isOverWindow && (
                <IconButton
                  label={t('side')}
                  icon={SIDE}
                  onPress={() => {
                    door.setMode('side');
                  }}
                />
              )}
              <IconButton label={t('close')} icon={CLOSE_GLYPH} onPress={door.close} />
            </div>
            <nav aria-label={t('onThisPage')}>
              <h3 className={styles['group']}>{t('onThisPage')}</h3>
              <ul className={styles['rows']}>
                {sections.map(({ id, title }) => (
                  <li key={id}>
                    <button
                      type="button"
                      className={styles['row']}
                      onClick={() => {
                        door.goTo({ chapter: place.chapter, section: id });
                      }}
                    >
                      {title}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
