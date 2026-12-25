import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton, Popover } from '@/shared/ui/index.ts';
import type { NamedViews } from '../model/named-views.ts';
import { NameView, type Naming } from './name-view.tsx';
import { ViewsList } from './views-list.tsx';
import styles from './views-list.module.css';

const MAP = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M9 5L3.5 7v12L9 17l6 2 5.5-2V5L15 7 9 5zM9 5v12M15 7v12" />
  </svg>
);

/** The button under the map controls, and the list of views with a name that it opens. */
export function ViewsButton({ views }: { readonly views: NamedViews }) {
  const { t } = useTranslation('named-views');
  const [isOpen, setIsOpen] = useState(false);
  const [naming, setNaming] = useState<Naming | null>(null);
  return (
    <>
      <Popover
        label={t('title')}
        placement="left"
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        trigger={<IconButton label={t('button')} words={t('buttonWords')} icon={MAP} />}
      >
        <h2 className={styles['title']}>{t('title')}</h2>
        <ViewsList
          views={views}
          onName={(next) => {
            setIsOpen(false);
            setNaming(next);
          }}
        />
      </Popover>
      {naming !== null && (
        <NameView
          views={views}
          naming={naming}
          onDone={(isNamed) => {
            setNaming(null);
            setIsOpen(isNamed);
          }}
        />
      )}
    </>
  );
}
