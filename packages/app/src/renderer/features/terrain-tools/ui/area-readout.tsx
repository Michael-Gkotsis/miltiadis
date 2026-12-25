/**
 * What kind of ground lies under the pointer, and near which place (M2 plan, T38).
 *
 * @remarks
 * Owns: the text, written straight into its element, and the place it is for: the pointer, or the centre
 * of the view while it is off the map, as the position beside it.
 * Does not own: finding it out (`../model/ground.ts`).
 * Runs in: Electron renderer.
 */
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure, newestOnly } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { nameOf } from '../lib/ground-kinds.ts';
import { kindWord, shapeWord, windWord } from '../lib/ground-words.ts';
import { groundOf, type GroundArea } from '../model/ground.ts';
import styles from './terrain-tools.module.css';

interface AreaReadoutProps {
  readonly map: MapAdapter | null;
  readonly terrain: TerrainClient;
}

export function AreaReadout({ map, terrain }: AreaReadoutProps) {
  const { t, i18n } = useTranslation('terrain-tools');
  const ref = useRef<HTMLSpanElement>(null);
  const locale = i18n.language;

  useEffect(() => {
    const element = ref.current;
    if (map === null || element === null) return;
    const ground = groundOf(map, terrain);
    const wordsOf = ({ kind, shape, nearest }: GroundArea): string => {
      const parts = [kind === null ? t('ground.unknown') : kindWord(t, kind)];
      if (kind === 'building') parts.push(t('ground.noHeight'));
      if (shape !== null) parts.push(shapeWord(t, shape));
      if (nearest !== null) {
        const { place, distanceM, eighth } = nearest;
        const name = nameOf(place, locale);
        const isInside = (kind === 'built' || kind === 'building') && distanceM < place.reachM;
        const km = formatMeasure(locale, Math.round(distanceM / 100) / 10, 1);
        const wind = windWord(t, eighth);
        parts.push(isInside ? name : t('ground.away', { km, wind, name }));
      }
      return parts.join(' · ');
    };
    let isGone = false;
    const follow = newestOnly(async (place: { latDeg: number; lonDeg: number }) => {
      const words = map.basemapTiles() === null ? '' : wordsOf(await ground.areaAt(place));
      if (isGone) return;
      element.textContent = words;
      element.title = words;
    });
    const at = new Float64Array(2);
    const update = (): void => {
      if (map.pointer.latest(at)) follow({ latDeg: at[1] ?? 0, lonDeg: at[0] ?? 0 });
      else {
        const { latE7, lonE7 } = map.getCenterE7();
        follow({ latDeg: latE7 / 1e7, lonDeg: lonE7 / 1e7 });
      }
    };
    update();
    const stops = [
      map.pointer.onChange(update),
      map.onBasePack(update),
      terrain.store.subscribe(update),
    ];
    return () => {
      isGone = true;
      for (const stop of stops) stop();
    };
  }, [map, terrain, t, locale]);

  return <span ref={ref} className={styles['area']} data-area />;
}
