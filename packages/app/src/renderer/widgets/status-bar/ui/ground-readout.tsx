/**
 * Height and slope of the ground under the pointer (M2 plan 8).
 *
 * @remarks
 * Owns: the two texts, written straight into their elements, and the place they are for: the pointer,
 * or the centre of the view while it is off the map, as in `position-readout.tsx`.
 * Does not own: asking for them (`../lib/follow-ground.ts`).
 * Runs in: Electron renderer.
 */
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { bandDegrees, followGround } from '../lib/follow-ground.ts';
import styles from './status-bar.module.css';

interface GroundReadoutProps {
  readonly map: MapAdapter | null;
  readonly terrain: TerrainClient;
}

export function GroundReadout({ map, terrain }: GroundReadoutProps) {
  const { t, i18n } = useTranslation('status-bar');
  const elevationRef = useRef<HTMLSpanElement>(null);
  const slopeRef = useRef<HTMLSpanElement>(null);
  const locale = i18n.language;

  useEffect(() => {
    const [elevation, slope] = [elevationRef.current, slopeRef.current];
    if (elevation === null || slope === null) return;
    const slopeText = (band: number | null): string => {
      if (band === null) return t('noSlope');
      const { from, to } = bandDegrees(band);
      if (from === undefined) return t('slopeUnder', { to });
      return to === undefined ? t('slopeOver', { from }) : t('slope', { from, to });
    };
    let isGone = false;
    const follow = followGround(terrain, ({ heightMm, band }) => {
      if (isGone) return;
      elevation.textContent =
        heightMm === null
          ? t('noElevation')
          : t('elevation', { metres: formatMeasure(locale, heightMm / 1000) });
      slope.textContent = slopeText(band);
    });
    if (map === null) return;
    const at = new Float64Array(2);
    const update = (): void => {
      if (map.pointer.latest(at)) follow({ latDeg: at[1] ?? 0, lonDeg: at[0] ?? 0 });
      else {
        const { latE7, lonE7 } = map.getCenterE7();
        follow({ latDeg: latE7 / 1e7, lonDeg: lonE7 / 1e7 });
      }
    };
    update();
    const stops = [map.pointer.onChange(update), terrain.store.subscribe(update)];
    return () => {
      isGone = true;
      for (const stop of stops) stop();
    };
  }, [map, terrain, t, locale]);

  return (
    <span className={styles['ground']}>
      <span ref={elevationRef} className={styles['elevation']} data-elevation>
        {t('noElevation')}
      </span>
      <span ref={slopeRef} className={styles['slope']} data-slope>
        {t('noSlope')}
      </span>
    </span>
  );
}
