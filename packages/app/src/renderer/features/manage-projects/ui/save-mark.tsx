import { useSyncExternalStore } from 'react';
import type { MapProject } from '@/entities/map-project/index.ts';
import { Button } from '@/shared/ui/index.ts';
import styles from './manage-projects.module.css';
import { useWords } from './use-words.ts';

/** Whether the last change is on the disk; nothing before there is a project. */
export function SaveMark({ project }: { readonly project: MapProject }) {
  const { t } = useWords();
  const { save } = useSyncExternalStore(project.store.subscribe, project.store.getState);
  switch (save.kind) {
    case 'nothing':
      return null;
    case 'saving':
      return <span className={styles['mark']}>{t('saved.saving')}</span>;
    case 'saved':
      return (
        <span className={styles['mark']}>
          <svg className={styles['tick']} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
          {t('saved.saved')}
        </span>
      );
    case 'failed':
      return (
        <span role="alert">
          <Button
            variant="danger"
            label={t('saved.failedLabel')}
            onPress={() => void project.flush()}
          >
            {t('saved.failed')}
          </Button>
        </span>
      );
  }
}
