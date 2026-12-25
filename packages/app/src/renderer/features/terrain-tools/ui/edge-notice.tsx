import type { Geodetic } from '@miltiadis/domain';
import { useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Callout } from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { cutsOf, placesBeyond, type Side } from '../lib/edge.ts';
import { useLength } from './use-metres.ts';

/**
 * Offers what helps with places that lie off the open pack; nothing where nothing does. With `isCutOff` the first
 * place is on it, and a view from there goes on to the others.
 */
export type WayOn = (places: readonly Geodetic[], isCutOff?: boolean) => ReactNode;

export interface EdgeNoticeProps {
  readonly terrain: Pick<TerrainClient, 'store'>;
  /** Where the views are looked from. */
  readonly places: readonly Geodetic[];
  readonly radiusM: number;
  readonly wayOn: WayOn;
}

/** UNITS: metres, to the next ten, or to the next hundred of a kilometre and more. */
const roundedUp = (metres: number): number => {
  const step = metres < 1000 ? 10 : 100;
  return Math.ceil(metres / step) * step;
};

/** Says that the edge of the open pack cuts a view off, and how much of it is missing; else nothing. */
export function EdgeNotice({ terrain, places, radiusM, wayOn }: EdgeNoticeProps) {
  const { t } = useTranslation('terrain-tools');
  const length = useLength();
  const state = useSyncExternalStore(terrain.store.subscribe, terrain.store.getState);
  if (state.status !== 'ready') return null;
  const cuts = cutsOf(state.frame, places, radiusM);
  if (cuts.size === 0) return null;
  // A key is written out where it is used.
  const wordsOf: Record<Side, (missing: string) => string> = {
    north: (missing) => t('edge.north', { length: missing }),
    east: (missing) => t('edge.east', { length: missing }),
    south: (missing) => t('edge.south', { length: missing }),
    west: (missing) => t('edge.west', { length: missing }),
  };
  const parts = [...cuts].map(([side, metres]) => wordsOf[side](length(roundedUp(metres) * 1000)));
  return (
    <>
      <Callout tone="warning">
        {t('edge.cut', { name: state.manifest.name, parts: parts.join(', ') })}
      </Callout>
      {wayOn(placesBeyond(state.frame, places, radiusM), true)}
    </>
  );
}
