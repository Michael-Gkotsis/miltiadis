import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { TITLE } from '@/entities/map-project/index.ts';
import { isOnMap, type PackStore } from '@/entities/terrain-pack/index.ts';
import { GuideButton } from '@/features/guide/index.ts';
import {
  ProjectName,
  ProjectWindow,
  SaveMark,
  type ProjectWindows,
} from '@/features/manage-projects/index.ts';
import { BringInWindow, type DrawingExchange } from '@/features/measure/index.ts';
import { PrintWindow, type PrintSession } from '@/features/print-map/index.ts';
import { SavePicture, type Pictures, type Studio } from '@/features/studio/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { mapSettingsOf, panelsOf } from '@/shared/config/index.ts';
import { useGuideDoor, useGuideOffers } from '@/shared/guide-door/index.ts';
import {
  cardOnShow,
  PANEL_BUTTON,
  runCommand,
  say,
  showCard,
  toggleCard,
  useCommands,
  useKeyOf,
  type CardId,
} from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { IconButton, WordBar, type Word } from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { DataCard } from './cards/data-card.tsx';
import { ExportCard } from './cards/export-card.tsx';
import { ProjectCard } from './cards/project-card.tsx';
import { DrawCard, MeasureCard } from './cards/tool-cards.tsx';
import { ViewCard } from './cards/view-card.tsx';
import { useDisplayCommand } from './display-choices.tsx';
import { GLYPHS } from './glyphs.tsx';
import { ToolChip } from './tool-chip.tsx';
import styles from './top-bar.module.css';

export interface TopBarProps {
  readonly windows: ProjectWindows;
  readonly exchange: DrawingExchange;
  readonly print: PrintSession;
  readonly pictures: Pictures;
  readonly studio: Studio;
  /** `null` while the map is loading. */
  readonly map: MapAdapter | null;
  readonly packs: PackStore;
  readonly terrain: TerrainClient;
  readonly api: Pick<Api, 'settings'>;
  /** Opens what the application says about itself. */
  readonly onAbout: () => void;
}

/** `docs/design/logo/mark-small.svg`. */
const MARK = (
  <svg className={styles['logo']} viewBox="0 0 24 24" aria-hidden="true">
    <path className={styles['light']} d="M2 7.75L7 3.75L7 16.25L2 20.25Z" />
    <path className={styles['shade']} d="M7 3.75L12 7.75L12 20.25L7 16.25Z" />
    <path className={styles['light']} d="M12 7.75L17 3.75L17 16.25L12 20.25Z" />
    <path className={styles['shade']} d="M17 3.75L22 7.75L22 20.25L17 16.25Z" />
  </svg>
);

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

/** The button that opens and closes the panel with the lists, at the left of the map. */
function ListsButton({ api }: Pick<TopBarProps, 'api'>) {
  const { t } = useTranslation('top-bar');
  const keyOf = useKeyOf();
  const panels = panelsOf(api.settings);
  const isOpen = useSyncExternalStore(
    panels.store.subscribe,
    () => panels.store.getState().state?.isOpen === true,
  );
  return (
    <IconButton
      id={PANEL_BUTTON}
      label={t('lists')}
      words=""
      hint={t('listsHint')}
      shortcut={keyOf('sidePanel')}
      icon={GLYPHS.lists}
      isSelected={isOpen}
      onPress={panels.toggle}
    />
  );
}

/** The bar across the top: every function of the map part under six words, and the windows that they open. */
export function TopBar(props: TopBarProps) {
  const { windows, exchange, print, pictures, studio, map, packs, terrain, api, onAbout } = props;
  const hasPack = useSyncExternalStore(
    packs.store.subscribe,
    () => packs.store.getState().pack !== null,
  );
  const offers = useMemo(
    () => ({
      projects: {
        run: () => {
          windows.show({ kind: 'projects' });
        },
      },
      studio: { run: studio.open, icon: GLYPHS.film },
      picture: { run: pictures.open },
      print: { run: hasPack ? print.open : null },
    }),
    [windows, studio, pictures, print, hasPack],
  );
  useGuideOffers(offers);
  const { document } = windows.project;
  const { t } = useTranslation('top-bar');
  const { canUndo, canRedo } = useSyncExternalStore(
    document.store.subscribe,
    document.store.getState,
  );
  const keyOf = useKeyOf();
  useCommands({
    // Not while something is being drawn: `features/measure` then offers both itself.
    undo() {
      document.undo();
      return canUndo ? undefined : t('said.nothingToUndo');
    },
    redo() {
      document.redo();
      return canRedo ? undefined : t('said.nothingToRedo');
    },
    saveFile() {
      void windows.saveFile();
      return undefined;
    },
    saveVersion() {
      windows.show({ kind: 'name-version', version: null });
      return undefined;
    },
    projects() {
      windows.show({ kind: 'projects' });
      return undefined;
    },
    projectDetails() {
      windows.show({ kind: 'details' });
      return undefined;
    },
    versions() {
      windows.showVersions(!windows.store.getState().isVersionsShown);
      return undefined;
    },
    newProject() {
      const { store } = windows.project;
      const isKept = store.getState().uid !== null;
      void windows.startNew().then(() => {
        // Not when the one before could not be saved, which then stays open.
        if (isKept && store.getState().uid === null) say(t('said.newProject'));
      });
      return undefined;
    },
    print() {
      print.open();
      return packs.store.getState().pack === null ? t('said.noPack') : undefined;
    },
    studio() {
      studio.open();
      return undefined;
    },
    picture() {
      pictures.open();
      return undefined;
    },
    export() {
      toggleCard('export');
      return undefined;
    },
    bringIn() {
      void exchange.open();
      return undefined;
    },
  });
  useOneAtTheSide(windows);
  useDisplayCommand(api);
  const openId = useSyncExternalStore(cardOnShow.subscribe, () => cardOnShow.getState().id);
  // The studio takes the page: no card is open when the map comes back.
  useEffect(
    () => () => {
      showCard(null);
    },
    [],
  );
  const settings = mapSettingsOf(api.settings);
  const title = useSyncExternalStore(document.store.subscribe, () => document.get(TITLE));
  const about = {
    title: title.name === '' ? t('unnamed') : title.name,
    marking: title.marking,
  };
  const ofMap = { map, packs, terrain, api };
  const words: readonly Word<CardId>[] = [
    {
      id: 'project',
      label: t('words.project'),
      card: () => <ProjectCard windows={windows} api={api} onAbout={onAbout} />,
    },
    { id: 'draw', label: t('words.draw'), card: () => <DrawCard {...ofMap} /> },
    { id: 'measure', label: t('words.measure'), card: () => <MeasureCard {...ofMap} /> },
    { id: 'view', label: t('words.view'), card: () => <ViewCard {...ofMap} /> },
    { id: 'data', label: t('words.data'), card: () => <DataCard api={api} /> },
    {
      id: 'export',
      label: t('words.export'),
      card: () => (
        <ExportCard
          exchange={exchange}
          print={print}
          pictures={pictures}
          packs={packs}
          settings={settings}
          about={about}
        />
      ),
    },
  ];
  return (
    <section className={styles['bar']} aria-label={t('label')}>
      <span className={styles['product']} title={t('product')}>
        {MARK}
      </span>
      <ListsButton api={api} />
      <WordBar label={t('functions')} words={words} openId={openId} onOpen={showCard} />
      {map !== null && <ToolChip {...ofMap} map={map} />}
      <span className={styles['space']} />
      <ProjectName windows={windows} />
      <SaveMark project={windows.project} />
      <IconButton
        label={t('undo')}
        words=""
        shortcut={keyOf('undo')}
        icon={GLYPHS.undo}
        isDisabled={!canUndo}
        onPress={document.undo}
      />
      <IconButton
        label={t('redo')}
        words=""
        shortcut={keyOf('redo')}
        icon={GLYPHS.redo}
        isDisabled={!canRedo}
        onPress={document.redo}
      />
      <IconButton
        label={t('find')}
        words=""
        shortcut={keyOf('find')}
        icon={GLYPHS.find}
        onPress={() => runCommand('find')}
      />
      <GuideButton />
      <ProjectWindow windows={windows} />
      <PrintWindow session={print} settings={settings} />
      <SavePicture pictures={pictures} about={{ title: title.name }} />
      <BringInWindow
        exchange={exchange}
        settings={settings}
        isOnMap={(at) => isOnMap(packs.store.getState(), at)}
      />
    </section>
  );
}
