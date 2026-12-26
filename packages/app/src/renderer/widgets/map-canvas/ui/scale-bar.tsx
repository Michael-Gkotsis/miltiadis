import { useEffect, useRef, useState, useSyncExternalStore, type FC } from 'react';
import { useTranslation } from 'react-i18next';
import { areEstimatesOnMap, hasEstimates } from '@/entities/terrain-pack/index.ts';
import { areasOf, terrainToolsOf } from '@/features/terrain-tools/index.ts';
import { formatMeasure, scaleLengthOf } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { VisuallyHidden } from '@/shared/ui/index.ts';
import { followView } from '../lib/follow-view.ts';
import type { MapPartProps } from './part-props.ts';
import styles from './scale-bar.module.css';
import { useRelief } from './use-relief.ts';

/** Says that heights of buildings and trees are estimates, as long as the map shows something of them. */
function EstimateNote({ map, packs, terrain, api }: MapPartProps & { readonly map: MapAdapter }) {
  const { t } = useTranslation('terrain-pack');
  const { isRaised } = useRelief(map);
  const [tools] = useState(() => terrainToolsOf(map, terrain, api.settings));
  const [{ overview, seenFrom }] = useState(() => areasOf(map, terrain, api.settings));
  const shown = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  const isAnswered = useSyncExternalStore(tools.store.subscribe, () => {
    const { line, view, kept } = tools.store.getState();
    return line !== null || view !== null || kept.length > 0;
  });
  const hasOverview = useSyncExternalStore(
    overview.store.subscribe,
    () => overview.store.getState().open !== null,
  );
  const hasLine = useSyncExternalStore(
    seenFrom.store.subscribe,
    () => seenFrom.store.getState().line !== null,
  );
  // The map in 3D stands on every pack; answers come from the open one.
  const isWorkedOut =
    shown.pack !== null &&
    hasEstimates(shown.pack.manifest) &&
    (isAnswered || hasOverview || hasLine);
  return (isRaised && areEstimatesOnMap(shown)) || isWorkedOut ? (
    <span>{t('estimated')}</span>
  ) : null;
}

/** The scale bar (M1 plan 8), at the bottom right of the map. It says when hills are shown too high. */
export const ScaleBar: FC<MapPartProps> = ({ map, packs, terrain, api }) => {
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

  const { times } = useRelief(map);

  if (map === null) return null;
  return (
    <div className={styles['scale']}>
      <EstimateNote map={map} packs={packs} terrain={terrain} api={api} />
      {times !== null && times !== 1 && (
        <span className={styles['raised']}>{t('scale.raised', { times })}</span>
      )}
      <span ref={bar} className={styles['bar']} />
      <VisuallyHidden>{t('scale.name')}</VisuallyHidden>
      <span ref={length} />
    </div>
  );
};
