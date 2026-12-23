import type { FC } from 'react';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import type { Api } from '@/shared/api/index.ts';
import styles from './status-bar.module.css';

export interface StatusBarProps {
  /** `null` while the map is loading. */
  readonly map: MapAdapter | null;
  readonly packs: PackStore;
  readonly api: Api;
}

/** The bar across the foot of the workspace. Empty: the readout and the scale come with M01-T18. */
export const StatusBar: FC<StatusBarProps> = () => <div className={styles['bar']} />;
