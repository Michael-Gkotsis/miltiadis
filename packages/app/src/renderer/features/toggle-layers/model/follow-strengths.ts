import type { Settings } from '@miltiadis/domain';
import { strengthsOf } from '@/shared/config/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';

/** The strength, in percent, at which the colours of the analysis are drawn as they were designed. */
const DESIGNED = 60;

/** Draws slopes, viewsheds and imagery as strongly as was chosen, now and after each change. */
export function followStrengths(
  map: Pick<MapAdapter, 'analysis' | 'setImageryStrength'>,
  settings: Settings,
): () => void {
  const { store } = strengthsOf(settings);
  const apply = (): void => {
    const { slopes, viewshed, imagery } = store.getState();
    map.analysis.setStrength('classes', slopes / DESIGNED);
    map.analysis.setStrength('view', viewshed / DESIGNED);
    map.setImageryStrength(imagery / 100);
  };
  apply();
  return store.subscribe(apply);
}
