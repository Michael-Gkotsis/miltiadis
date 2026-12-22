import { useEffect, useRef } from 'react';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { MESSAGES } from '../config/messages.ts';
import styles from './map-canvas.module.css';

interface MapCanvasProps {
  /** `null` while the map is loading. */
  readonly map: MapAdapter | null;
}

export function MapCanvas({ map }: MapCanvasProps) {
  const region = useRef<HTMLDivElement>(null);
  // No cleanup: `mount` moves the one canvas and does nothing when it is already here.
  useEffect(() => {
    if (map !== null && region.current !== null) map.mount(region.current);
  }, [map]);
  return (
    <div
      ref={region}
      className={styles['region']}
      role="application"
      aria-label={MESSAGES.mapLabel}
    />
  );
}
