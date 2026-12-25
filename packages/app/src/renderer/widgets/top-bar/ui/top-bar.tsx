import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { GuideButton } from '@/features/guide/index.ts';
import {
  ProjectMenu,
  ProjectWindow,
  SaveMark,
  type ProjectWindows,
} from '@/features/manage-projects/index.ts';
import { useGuideDoor, useGuideOffers } from '@/shared/guide-door/index.ts';
import { shortcutOf, type Shortcut } from '@/shared/lib/index.ts';
import { IconButton } from '@/shared/ui/index.ts';
import styles from './top-bar.module.css';

export interface TopBarProps {
  readonly windows: ProjectWindows;
}

const UNDO = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />
  </svg>
);

const REDO = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" />
  </svg>
);

/** `docs/design/logo/mark-small.svg`. */
const MARK = (
  <svg className={styles['logo']} viewBox="0 0 24 24" aria-hidden="true">
    <path className={styles['light']} d="M2 7.75L7 3.75L7 16.25L2 20.25Z" />
    <path className={styles['shade']} d="M7 3.75L12 7.75L12 20.25L7 16.25Z" />
    <path className={styles['light']} d="M12 7.75L17 3.75L17 16.25L12 20.25Z" />
    <path className={styles['shade']} d="M17 3.75L22 7.75L22 20.25L17 16.25Z" />
  </svg>
);

/** The keys of the whole project, wherever the focus is but in a field, a menu or a dialog. */
function useKeys({ project, show, saveFile }: ProjectWindows): void {
  useEffect(() => {
    const actions: Readonly<Partial<Record<Shortcut, () => void>>> = {
      // Not while something is being drawn: its listener stands before this one and takes the key.
      undo: project.document.undo,
      redo: project.document.redo,
      saveFile: () => void saveFile(),
      projects: () => {
        show({ kind: 'projects' });
      },
    };
    const onKey = (event: KeyboardEvent): void => {
      const shortcut = shortcutOf(event);
      if (shortcut === null) return;
      const action = actions[shortcut];
      if (action === undefined) return;
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [project, show, saveFile]);
}

/** Leaves room for the map: of the versions and the guide, the one that was opened last stands beside it. */
function useOneAtTheSide({ store, showVersions }: ProjectWindows): void {
  const door = useGuideDoor();
  useEffect(() => {
    if (door === null) return;
    const stops = [
      store.subscribe((now, before) => {
        if (!now.isVersionsShown || before.isVersionsShown) return;
        if (door.store.getState().mode === 'side') door.close();
      }),
      door.store.subscribe((now, before) => {
        if (now.mode !== 'side' || before.mode === 'side') return;
        if (store.getState().isVersionsShown) showVersions(false);
      }),
    ];
    return () => {
      for (const stop of stops) stop();
    };
  }, [door, store, showVersions]);
}

/** The bar across the top, and the windows for projects that it opens. */
export function TopBar({ windows }: TopBarProps) {
  const [offers] = useState(() => ({
    projects: {
      run: () => {
        windows.show({ kind: 'projects' });
      },
    },
  }));
  useGuideOffers(offers);
  const { document } = windows.project;
  const { t } = useTranslation('top-bar');
  const { canUndo, canRedo } = useSyncExternalStore(
    document.store.subscribe,
    document.store.getState,
  );
  useKeys(windows);
  useOneAtTheSide(windows);
  return (
    <header className={styles['bar']} aria-label={t('label')}>
      <span className={styles['product']}>
        {MARK}
        {t('product')}
      </span>
      <span className={styles['slash']} aria-hidden="true">
        /
      </span>
      <ProjectMenu windows={windows} />
      <span className={styles['space']} />
      <IconButton
        label={t('undo')}
        shortcut={t('ctrlZ')}
        icon={UNDO}
        isDisabled={!canUndo}
        onPress={document.undo}
      />
      <IconButton
        label={t('redo')}
        shortcut={t('ctrlY')}
        icon={REDO}
        isDisabled={!canRedo}
        onPress={document.redo}
      />
      <SaveMark project={windows.project} />
      <GuideButton />
      <ProjectWindow windows={windows} />
    </header>
  );
}
