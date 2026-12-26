import { useState, useSyncExternalStore, type FC } from 'react';
import { useTranslation } from 'react-i18next';
import { creditsOf, type PackStore } from '@/entities/terrain-pack/index.ts';
import { SheetsStatus, type MapSheets } from '@/features/map-sheets/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import { AreaReadout } from '@/entities/ground/index.ts';
import { denominatorOf } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { BearingChoice } from './bearing-choice.tsx';
import { GroundReadout } from './ground-readout.tsx';
import { PositionReadout } from './position-readout.tsx';
import { SystemChoice } from './system-choice.tsx';
import styles from './status-bar.module.css';

export interface StatusBarProps {
  /** `null` while the map is loading. */
  readonly map: MapAdapter | null;
  readonly packs: PackStore;
  readonly terrain: TerrainClient;
  readonly api: Api;
  /** The map sheets over the pack. */
  readonly sheets: MapSheets;
}

/** The scale of the view, as of the end of its last movement. */
function Scale({ map }: { readonly map: MapAdapter | null }) {
  const { t } = useTranslation('status-bar');
  const denominator = useSyncExternalStore(
    (changed) => map?.onMoveEnd(changed) ?? (() => undefined),
    () => (map === null ? null : denominatorOf(map.camera.view().metresPerPixel)),
  );
  return denominator === null ? null : <span>{t('scale', { denominator })}</span>;
}

/** The bar across the foot of the workspace. */
export const StatusBar: FC<StatusBarProps> = ({ map, packs, terrain, api, sheets }) => {
  const { t } = useTranslation('status-bar');
  const [settings] = useState(() => mapSettingsOf(api.settings));
  const onMap = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  const { pack, beside } = onMap;
  const credits = creditsOf(onMap).join(' · ');
  return (
    <div className={styles['bar']}>
      <div className={styles['position']}>
        <PositionReadout map={map} pack={pack?.manifest ?? null} settings={settings} />
        <SystemChoice settings={settings} />
      </div>
      <GroundReadout map={map} terrain={terrain} settings={api.settings} />
      <AreaReadout map={map} terrain={terrain} />
      {pack !== null && beside.length > 0 && (
        <span>{t('workingIn', { name: pack.manifest.name })}</span>
      )}
      <Scale map={map} />
      <BearingChoice settings={settings} />
      <SheetsStatus sheets={sheets} />
      <span className={styles['offline']}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
        {t('offline')}
      </span>
      {pack?.manifest.fictional === true && (
        <span className={styles['fictional']}>{t('fictional')}</span>
      )}
      {pack !== null && (
        <span className={styles['source']} title={credits}>
          <span className={styles['sourceText']}>{credits}</span>
        </span>
      )}
    </div>
  );
};
