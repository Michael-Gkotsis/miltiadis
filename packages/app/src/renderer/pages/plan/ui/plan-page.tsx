import type { Settings } from '@miltiadis/domain';
import { lazy, Suspense, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { MapCanvas } from '@/widgets/map-canvas/index.ts';
import styles from './plan-page.module.css';

const VersionButton = lazy(() =>
  import('./version-button.tsx').then((loaded) => ({ default: loaded.VersionButton })),
);

/** The places round the map (mock-up "Map workspace"), filled by `app/`. */
export interface PlanSlots {
  /** The row across the top. */
  readonly topBar: ReactNode;
  /** The column at the left, as wide as it makes itself, and nothing while it is closed. */
  readonly panel: ReactNode;
  /** The column at the right, which takes no room while it is empty. */
  readonly side: ReactNode;
  /** Over the top of the map, under `notice`. */
  readonly messages: ReactNode;
  /** Over the top left corner of the map: what the tool in hand asks for. */
  readonly tools: ReactNode;
  /** Over the top right corner of the map. */
  readonly controls: ReactNode;
  /** Along the foot of the map, over the scale. */
  readonly results: ReactNode;
  /** Over the whole map: what comes for a moment. */
  readonly over: ReactNode;
  /** Over the bottom right corner of the map. */
  readonly scale: ReactNode;
  /** The row across the foot. */
  readonly statusBar: ReactNode;
}

interface PlanPageProps {
  readonly map: MapAdapter | null;
  /** The settings that the map itself follows: the reference system of its grid. */
  readonly settings: Settings;
  /** Shown in place of the whole workspace when there can be no map. */
  readonly blocker: ReactNode;
  /** Shown over the top of the map, one message under another. */
  readonly notice: ReactNode;
  readonly slots: PlanSlots;
  /** A press on the version label. */
  readonly onOpenDiagnostics: () => void;
}

export function PlanPage(props: PlanPageProps) {
  const { map, settings, blocker, notice, slots, onOpenDiagnostics } = props;
  const { t } = useTranslation('shell');
  return (
    <main className={styles['page']}>
      {/* The page's one first-level heading, for those who read the page by its headings. */}
      <h1 className={styles['title']}>{t('workspace')}</h1>
      {blocker === null ? (
        <>
          <div className={styles['topBar']}>{slots.topBar}</div>
          <div className={styles['panel']}>{slots.panel}</div>
          <div className={styles['area']}>
            <MapCanvas map={map} settings={settings} />
            <div className={styles['tools']}>{slots.tools}</div>
            <div className={styles['controls']}>{slots.controls}</div>
            <div className={styles['results']}>{slots.results}</div>
            <div className={styles['scale']}>{slots.scale}</div>
            <div className={styles['over']}>{slots.over}</div>
            <div className={styles['notice']}>
              {notice}
              {slots.messages}
            </div>
          </div>
          <div className={styles['side']}>{slots.side}</div>
          <div className={styles['statusBar']}>{slots.statusBar}</div>
        </>
      ) : (
        // With no map there is nothing to open a pack for, or to measure.
        <div className={styles['blocked']}>
          {blocker}
          {notice !== null && <div className={styles['notice']}>{notice}</div>}
        </div>
      )}
      <Suspense fallback={null}>
        <VersionButton onPress={onOpenDiagnostics} />
      </Suspense>
    </main>
  );
}
