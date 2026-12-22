import type { ReactNode } from 'react';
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
}

export function PlanPage({ map, blocker, notice }: PlanPageProps) {
  const { t } = useTranslation('shell');
  return (
    <main className={styles['page']}>
      {blocker ?? <MapCanvas map={map} />}
      {notice !== null && <div className={styles['notice']}>{notice}</div>}
      <p className={styles['version']}>{t('version', { version: __APP_VERSION__ })}</p>
    </main>
  );
}
