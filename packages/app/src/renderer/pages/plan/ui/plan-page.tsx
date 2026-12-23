import type { ReactNode } from 'react';
import { Button } from 'react-aria-components/Button';
import { useTranslation } from 'react-i18next';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { MapCanvas } from '@/widgets/map-canvas/index.ts';
import styles from './plan-page.module.css';

interface PlanPageProps {
  readonly map: MapAdapter | null;
  /** Shown in place of the map when there can be none. */
  readonly blocker: ReactNode;
  /** Shown over the top of the map. */
  readonly notice: ReactNode;
  /** Shown over the lower left corner of the map: the terrain pack. */
  readonly pack: ReactNode;
  /** A press on the version label. */
  readonly onOpenDiagnostics: () => void;
}

export function PlanPage({ map, blocker, notice, pack, onOpenDiagnostics }: PlanPageProps) {
  const { t } = useTranslation('shell');
  return (
    <main className={styles['page']}>
      {blocker ?? <MapCanvas map={map} />}
      {notice !== null && <div className={styles['notice']}>{notice}</div>}
      {/* A pack is for the map: with no map there is nothing to open one for. */}
      {blocker === null && <div className={styles['pack']}>{pack}</div>}
      {/* The label is the button's only face; the button gives it a target of the minimum size. */}
      <Button
        className={styles['version'] ?? ''}
        aria-label={t('openAbout', { version: __APP_VERSION__ })}
        onPress={onOpenDiagnostics}
      >
        <span className={styles['versionText']}>{t('version', { version: __APP_VERSION__ })}</span>
      </Button>
    </main>
  );
}
