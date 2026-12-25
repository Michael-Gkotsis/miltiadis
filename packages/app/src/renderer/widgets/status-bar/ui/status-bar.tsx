import { useState, useSyncExternalStore, type FC } from 'react';
import { useTranslation } from 'react-i18next';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import { AreaReadout } from '@/features/terrain-tools/index.ts';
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
}

/** A CSS pixel is 1/96 inch, the measure that the scale of a screen is given for. */
const PIXEL_M = 0.0254 / 96;

/** The `n` of "1:n" to three figures, without a group separator. */
function denominatorOf(metresPerPixel: number): string {
  const exact = metresPerPixel / PIXEL_M;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(exact)) - 2);
  return String(Math.round(exact / step) * step);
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
export const StatusBar: FC<StatusBarProps> = ({ map, packs, terrain, api }) => {
  const { t } = useTranslation('status-bar');
  const [settings] = useState(() => mapSettingsOf(api.settings));
  const { pack } = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  return (
    <div className={styles['bar']}>
      <div className={styles['position']}>
        <PositionReadout map={map} pack={pack?.manifest ?? null} settings={settings} />
        <SystemChoice settings={settings} />
      </div>
      <GroundReadout map={map} terrain={terrain} settings={api.settings} />
      <AreaReadout map={map} terrain={terrain} />
      <Scale map={map} />
      <BearingChoice settings={settings} />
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
        <span className={styles['source']} title={pack.manifest.attribution}>
          {pack.manifest.attribution}
        </span>
      )}
    </div>
  );
};
