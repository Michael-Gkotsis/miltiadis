import type { Settings } from '@miltiadis/domain';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import styles from './map-canvas.module.css';

interface MapCanvasProps {
  /** `null` while the map is loading. */
  readonly map: MapAdapter | null;
  /** Says which reference system's grid is drawn. */
  readonly settings: Settings;
}

/**
 * Writes the view on the region, as `data-lon-e7`, `data-lat-e7` and `data-zoom-milli` (the units of
 * the adapter): at the first frame, then as each movement ends. A canvas says nothing of where it
 * looks; the end-to-end journeys read it here. Without React, so no movement renders anything.
 */
function publishView(map: MapAdapter, region: HTMLElement): () => void {
  const write = (): void => {
    const { lonE7, latE7 } = map.getCenterE7();
    region.dataset['lonE7'] = String(lonE7);
    region.dataset['latE7'] = String(latE7);
    region.dataset['zoomMilli'] = String(map.getZoomMilli());
  };
  let stopMoves: (() => void) | undefined;
  const stopFirstFrame = map.onFirstFrame(() => {
    write();
    stopMoves = map.onMoveEnd(write);
  });
  return () => {
    stopFirstFrame();
    stopMoves?.();
  };
}

export function MapCanvas({ map, settings }: MapCanvasProps) {
  const region = useRef<HTMLDivElement>(null);
  const { t, i18n } = useTranslation('shell');
  const label = t('map.label');
  const keys = t('map.keys');
  useEffect(() => {
    map?.setLabel(label, keys);
  }, [map, label, keys]);
  useEffect(() => {
    const element = region.current;
    if (map === null || element === null) return;
    // Never undone: `mount` moves the one canvas and does nothing when it is already here.
    map.mount(element);
    return publishView(map, element);
  }, [map]);
  useEffect(() => {
    const element = region.current;
    if (map === null || element === null) return undefined;
    let grid: { stop(): void } | undefined;
    let isGone = false;
    // The grid draws with the projections of `domain`: loaded after the shell (entry budget).
    void import('../model/mgrs-grid-controller.ts').then(({ followChosenGrid }) => {
      if (!isGone) grid = followChosenGrid(map, element, settings);
    });
    return () => {
      isGone = true;
      grid?.stop();
    };
  }, [map, settings]);
  useEffect(() => {
    if (map === null) return undefined;
    let stop: (() => void) | undefined;
    let isGone = false;
    void import('../model/drawings-on-map.ts').then(({ showDrawings }) => {
      if (!isGone) stop = showDrawings(map, settings, i18n);
    });
    return () => {
      isGone = true;
      stop?.();
    };
  }, [map, settings, i18n]);
  return <div ref={region} className={styles['region']} role="application" aria-label={label} />;
}
