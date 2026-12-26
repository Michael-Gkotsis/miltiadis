import { useSyncExternalStore } from 'react';
import { TITLE } from '@/entities/map-project/index.ts';
import { Button } from '@/shared/ui/index.ts';
import type { ProjectWindows } from '../model/project-windows.ts';
import styles from './manage-projects.module.css';
import { useWords } from './use-words.ts';

/** The name of the open project; a press opens the window for its name and marking. */
export function ProjectName({ windows }: { readonly windows: ProjectWindows }) {
  const { t, nameOf } = useWords();
  const { document } = windows.project;
  const title = useSyncExternalStore(document.store.subscribe, () => document.get(TITLE));
  const name = nameOf(title.name);
  return (
    <Button
      variant="ghost"
      label={t('menu.open', { name })}
      onPress={() => {
        windows.show({ kind: 'details' });
      }}
    >
      <span className={styles['name']} title={name}>
        {name}
      </span>
    </Button>
  );
}
