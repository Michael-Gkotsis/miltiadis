import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { TITLE } from '@/entities/map-project/index.ts';
import { isOnPack, type PackStore } from '@/entities/terrain-pack/index.ts';
import { GuideButton } from '@/features/guide/index.ts';
import {
  ProjectMenu,
  ProjectWindow,
  SaveMark,
  type ProjectWindows,
} from '@/features/manage-projects/index.ts';
import { BringInWindow, useExportItems, type DrawingExchange } from '@/features/measure/index.ts';
import { PrintWindow, usePrintItem, type PrintSession } from '@/features/print-map/index.ts';
import {
  SavePicture,
  usePictureItem,
  type Pictures,
  type Studio,
} from '@/features/studio/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import { useGuideDoor, useGuideOffers } from '@/shared/guide-door/index.ts';
import { shortcutOf, type Shortcut } from '@/shared/lib/index.ts';
import { Button, ContextMenu, IconButton, type ContextMenuItem } from '@/shared/ui/index.ts';
import { DisplayMenu } from './display-menu.tsx';
import styles from './top-bar.module.css';

export interface TopBarProps {
  readonly windows: ProjectWindows;
  readonly exchange: DrawingExchange;
  readonly print: PrintSession;
  readonly pictures: Pictures;
  readonly studio: Studio;
  readonly packs: PackStore;
  readonly api: Pick<Api, 'settings'>;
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

const EXPORT = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 15V4M7 8l5-5 5 5M4 14v6h16v-6" />
  </svg>
);

const FILM = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 5h16v14H4zM8 5v14M16 5v14M4 12h4M16 12h4" />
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
function useKeys(
  { project, show, saveFile }: ProjectWindows,
  openPrint: () => void,
  openStudio: () => void,
): void {
  useEffect(() => {
    const actions: Readonly<Partial<Record<Shortcut, () => void>>> = {
      // Not while something is being drawn: its listener stands before this one and takes the key.
      undo: project.document.undo,
      redo: project.document.redo,
      saveFile: () => void saveFile(),
      print: openPrint,
      projects: () => {
        show({ kind: 'projects' });
      },
      studio: openStudio,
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
  }, [project, show, saveFile, openPrint, openStudio]);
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

/** The first entry takes the focus, so that the arrows go on from there. */
const BY_KEY = 'keyboard';

/** The button for everything that leaves the application as a file, with its menu. */
function ExportMenu({ items }: { readonly items: readonly ContextMenuItem[] }) {
  const { t } = useTranslation('exchange');
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ x: number; y: number; pointer: string } | null>(null);
  return (
    <div ref={box}>
      <Button
        icon={EXPORT}
        onPress={() => {
          const { left = 0, bottom = 0 } = box.current?.getBoundingClientRect() ?? {};
          setAt({ x: left, y: bottom, pointer: BY_KEY });
        }}
      >
        {t('export.button')}
      </Button>
      <ContextMenu
        at={at}
        label={t('export.button')}
        items={items}
        onClose={() => {
          setAt(null);
        }}
      />
    </div>
  );
}

/** The bar across the top, and the windows for projects that it opens. */
export function TopBar({ windows, exchange, print, pictures, studio, packs, api }: TopBarProps) {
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
  useKeys(windows, print.open, studio.open);
  useOneAtTheSide(windows);
  const printItem = usePrintItem(print, packs);
  const { t: tx } = useTranslation('exchange');
  const { t: ts } = useTranslation('studio');
  const settings = mapSettingsOf(api.settings);
  const title = useSyncExternalStore(document.store.subscribe, () => document.get(TITLE));
  const about = {
    title: title.name === '' ? t('unnamed') : title.name,
    marking: title.marking,
  };
  const picture = usePictureItem(pictures);
  const exports = [picture, ...useExportItems(exchange, settings, about)];
  const bringIn = { id: 'bring-in', label: tx('bringIn'), onAction: () => void exchange.open() };
  return (
    <section className={styles['bar']} aria-label={t('label')}>
      <span className={styles['product']}>
        {MARK}
        {t('product')}
      </span>
      <span className={styles['slash']} aria-hidden="true">
        /
      </span>
      <ProjectMenu windows={windows} more={[bringIn]} />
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
      <Button icon={FILM} onPress={studio.open}>
        {ts('open')}
      </Button>
      <ExportMenu items={[printItem, ...exports]} />
      <DisplayMenu settings={api.settings} />
      <GuideButton />
      <ProjectWindow windows={windows} />
      <PrintWindow session={print} settings={settings} />
      <SavePicture pictures={pictures} about={{ title: title.name, marking: title.marking }} />
      <BringInWindow
        exchange={exchange}
        settings={settings}
        isOnMap={(at) => {
          const { pack } = packs.store.getState();
          // Without a pack nothing is outside.
          return pack === null || isOnPack(pack.manifest, at);
        }}
      />
    </section>
  );
}
