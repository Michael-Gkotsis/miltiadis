import { useEffect, useRef, useState, type FC } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure } from '@/shared/lib/index.ts';
import { VisuallyHidden } from '@/shared/ui/index.ts';
import { followView } from '../lib/follow-view.ts';
import { scaleLengthOf } from '../lib/map-readings.ts';
import type { MapPartProps } from './part-props.ts';
import styles from './scale-bar.module.css';

/** The scale bar (M1 plan 8), at the bottom right of the map. */
export const ScaleBar: FC<MapPartProps> = ({ map }) => {
  const { t, i18n } = useTranslation('map-canvas');
  const bar = useRef<HTMLSpanElement>(null);
  const length = useRef<HTMLSpanElement>(null);
  const locale = i18n.language;

  useEffect(() => {
    if (map === null) return undefined;
    return followView(map, (view) => {
      if (bar.current === null || length.current === null) return;
      const { metres, widthPx } = scaleLengthOf(view.metresPerPixel);
      bar.current.style.width = `${String(widthPx)}px`;
      length.current.textContent =
        metres < 1000
          ? t('scale.metres', { value: formatMeasure(locale, metres) })
          : t('scale.kilometres', { value: formatMeasure(locale, metres / 1000) });
    });
  }, [map, t, locale]);

  const [up, setUp] = useState<number | null>(null);
  useEffect(
    () =>
      map?.onRelief(() => {
        setUp(map.getRelief());
      }),
    [map],
  );

  if (map === null) return null;
  return (
    <div className={styles['scale']}>
      {up !== null && up !== 1 && (
        <span style={{ color: 'var(--accent)', fontWeight: 600 }}>Heights ×{up}</span>
      )}
      <span ref={bar} className={styles['bar']} />
      <VisuallyHidden>{t('scale.name')}</VisuallyHidden>
      <span ref={length} />
    </div>
  );
};
