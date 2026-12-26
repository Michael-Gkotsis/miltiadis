import { useTranslation } from 'react-i18next';
import { DrawTiles, MeasureTiles } from '@/features/measure/index.ts';
import { TerrainTiles } from '@/features/terrain-tools/index.ts';
import { useCommandOf } from '@/shared/lib/index.ts';
import { CardRow, CardSection } from '@/shared/ui/index.ts';
import { GLYPHS } from '../glyphs.tsx';
import type { MapCardProps } from './map-props.ts';
import { usePanelRow } from './use-panel-row.ts';

/** Everything that draws, and the way to what is drawn. */
export function DrawCard({ map, api }: MapCardProps) {
  const { t } = useTranslation('top-bar');
  const panelRow = usePanelRow(api);
  return (
    <>
      {map !== null && <DrawTiles map={map} api={api} />}
      <CardSection>
        <CardRow {...panelRow('drawings')} icon={GLYPHS.drawings} label={t('draw.list')} />
      </CardSection>
    </>
  );
}

/** Figures of the map and of the ground, and finding a place. */
export function MeasureCard({ map, terrain, api }: MapCardProps) {
  const { t } = useTranslation('top-bar');
  const commandOf = useCommandOf();
  return (
    <>
      {map !== null && (
        <>
          <CardSection title={t('measure.onMap')} as="tiles">
            <MeasureTiles map={map} api={api} />
          </CardSection>
          <CardSection title={t('measure.terrain')} as="tiles">
            <TerrainTiles map={map} terrain={terrain} api={api} />
          </CardSection>
        </>
      )}
      <CardSection title={t('measure.find')}>
        <CardRow {...commandOf('find')} icon={GLYPHS.find} label={t('measure.findRow')} />
      </CardSection>
    </>
  );
}
