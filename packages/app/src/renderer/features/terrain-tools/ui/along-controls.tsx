import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { RadioGroup, Slider } from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { drawnLinesOf, type OpenPath, type PathAnswer } from '../model/drawn-lines.ts';
import type { Overview, OverviewWork } from '../model/overview.ts';
import { useLength } from './use-metres.ts';

/** The name of a drawn line; empty for none. */
export function useLineName(terrain: TerrainClient, line: OpenPath | null): string {
  const { store } = drawnLinesOf(terrain);
  return useSyncExternalStore(
    store.subscribe,
    () => store.getState().lines.find(({ id }) => id === line?.id)?.name ?? '',
  );
}

/** The heights along a drawn line, once they are known. */
export function usePathAnswer(terrain: TerrainClient, line: OpenPath | null): PathAnswer | null {
  const { store } = drawnLinesOf(terrain);
  const found = useSyncExternalStore(store.subscribe, () =>
    line === null ? undefined : store.getState().answers.get(line.id)?.[line.path],
  );
  return typeof found === 'object' ? found : null;
}

interface AlongControlsProps {
  readonly terrain: TerrainClient;
  readonly overview: OverviewWork;
  readonly open: Extract<Overview, { readonly kind: 'along' }>;
}

/** One place of a line or all of it, and where on the line that place is. */
export function AlongControls({ terrain, overview, open }: AlongControlsProps) {
  const { t } = useTranslation('terrain-tools');
  const lengthOf = useLength();
  const path = usePathAnswer(terrain, open.line);
  const { isWhole, part } = open;
  const last = (path?.places.length ?? 1) - 1;
  const lengthMm = path?.section.lengthMm ?? 0;
  return (
    <>
      <RadioGroup
        label={t('along.choice')}
        value={isWhole ? 'whole' : 'one'}
        options={[
          { value: 'one', label: t('along.one') },
          { value: 'whole', label: t('along.whole') },
        ]}
        onChange={(next) => {
          overview.setWhole(next === 'whole');
        }}
        isBar
      />
      {!isWhole && last > 0 && (
        <Slider
          label={t('along.slider')}
          value={Math.round(part * last)}
          min={0}
          max={last}
          valueText={t('along.at', { at: lengthOf(lengthMm * part), length: lengthOf(lengthMm) })}
          onChange={(station) => {
            overview.moveTo(station / last);
          }}
        />
      )}
    </>
  );
}
