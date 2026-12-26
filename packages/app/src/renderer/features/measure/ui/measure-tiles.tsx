import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useKeyOf } from '@/shared/lib/index.ts';
import { CardTile } from '@/shared/ui/index.ts';
import { measureSessionOf } from '../model/measure-session.ts';
import type { MEASURE_KINDS } from '../model/kinds.ts';
import type { ToolTilesProps } from './draw-tiles.tsx';
import { glyphOf } from './tool-glyphs.tsx';

/** The tools that give a figure, and the one that takes hold of what is there; the others draw. */
export type MeasuringTool = 'select' | Exclude<(typeof MEASURE_KINDS)[number], 'text'>;

export const MEASURING: readonly MeasuringTool[] = [
  'select',
  'distance',
  'bearing',
  'area',
  'rings',
];

/** What each measuring tool is called. */
export function useMeasuringNames(): Readonly<Record<MeasuringTool, string>> {
  const { t } = useTranslation('measure');
  // A key is written out where it is used.
  return {
    select: t('tools.select'),
    distance: t('tools.distance'),
    bearing: t('tools.bearing'),
    area: t('tools.area'),
    rings: t('tools.rings'),
  };
}

/** The measuring tools, as the card "Measure" of the bar at the top shows them. */
export function MeasureTiles({ map, api }: ToolTilesProps) {
  const { t } = useTranslation('measure');
  const keyOf = useKeyOf();
  const names = useMeasuringNames();
  const [session] = useState(() => measureSessionOf(map, api.settings));
  const { subscribe, getState } = session.store;
  const tool = useSyncExternalStore(subscribe, () => getState().draft.tool);
  const isSuspended = useSyncExternalStore(subscribe, () => getState().isSuspended);
  const hints: Readonly<Record<MeasuringTool, string>> = {
    select: t('hints.select'),
    distance: t('hints.distance'),
    bearing: t('hints.bearing'),
    area: t('hints.area'),
    rings: t('hints.rings'),
  };
  return MEASURING.map((each) => (
    <CardTile
      key={each}
      label={names[each]}
      hint={hints[each]}
      icon={glyphOf(each)}
      shortcut={keyOf(each)}
      isSelected={tool === each && !isSuspended}
      onPress={() => {
        session.send({ type: 'choose', tool: each }, false);
        map.focus();
      }}
    />
  ));
}
