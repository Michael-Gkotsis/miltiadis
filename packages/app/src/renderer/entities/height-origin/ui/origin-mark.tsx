import type { Geodetic, Settings } from '@miltiadis/domain';
import { useEffect, useSyncExternalStore } from 'react';
import type { MapAdapter, OverlayLayerSpec } from '@/shared/map-adapter/index.ts';
import { COLORS } from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { heightOriginOf } from '../model/height-origin.ts';
import { useHeights } from './use-heights.ts';

const color = COLORS.dark;

const LAYERS: readonly OverlayLayerSpec[] = [
  {
    id: 'height-origin',
    type: 'circle',
    paint: {
      'circle-radius': 6,
      'circle-color': color['map-halo'],
      'circle-stroke-color': color['paper-ink'],
      'circle-stroke-width': 3,
    },
  },
  {
    id: 'height-origin-name',
    type: 'symbol',
    layout: {
      'text-field': ['get', 'name'],
      'text-size': 13,
      'text-anchor': 'top',
      'text-offset': [0, 0.8],
      'text-optional': true,
    },
    paint: {
      'text-color': color['paper-ink'],
      'text-halo-color': color['map-halo'],
      'text-halo-width': 2,
    },
  },
];

interface OriginMarkProps {
  readonly map: MapAdapter;
  readonly terrain: TerrainClient;
  readonly settings: Settings;
}

/** The spot that heights count from, on the map, with the height that reads there. */
export function OriginMark({ map, terrain, settings }: OriginMarkProps) {
  const origin = heightOriginOf(settings);
  const { choice, spot } = useSyncExternalStore(origin.store.subscribe, origin.store.getState);
  const { from, short, zeroMm } = useHeights(settings);
  const at: Geodetic | null = choice === 'spot' && spot !== null ? spot.at : null;
  const name = zeroMm === null ? '' : `${from} · ${short(zeroMm)}`;

  useEffect(() => {
    if (at === null) return undefined;
    const overlay = map.createGeoJsonOverlay('height-origin', 'analysis', LAYERS);
    const coordinates = [at.lonDeg, at.latDeg] as const;
    overlay.setData({
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { name }, geometry: { type: 'Point', coordinates } },
      ],
    });
    return () => {
      overlay.remove();
    };
  }, [map, at, name]);

  // Another pack, and heights that were added to it, can put the spot at another elevation.
  useEffect(
    () =>
      terrain.store.subscribe((state) => {
        if (state.status === 'ready') void origin.refresh(terrain);
      }),
    [terrain, origin],
  );
  return null;
}
