import { useTranslation } from 'react-i18next';
import { useCommandOf } from '@/shared/lib/index.ts';
import { CardRow, CardSection } from '@/shared/ui/index.ts';
import { GLYPHS } from '../glyphs.tsx';
import type { MapCardProps } from './map-props.ts';
import { usePanelRow } from './use-panel-row.ts';

/** Where the map comes from: the packs, better heights for them, and map sheets over them. */
export function DataCard({ api }: Pick<MapCardProps, 'api'>) {
  const { t } = useTranslation('top-bar');
  const commandOf = useCommandOf();
  const panelRow = usePanelRow(api);
  return (
    <>
      <CardSection title={t('data.packs')}>
        <CardRow {...commandOf('openPack')} icon={GLYPHS.openPack} label={t('data.open')} />
        <CardRow {...commandOf('newPack')} icon={GLYPHS.newPack} label={t('data.new')} />
        <CardRow {...commandOf('betterHeights')} icon={GLYPHS.heights} label={t('data.heights')} />
        <CardRow {...commandOf('joinPacks')} icon={GLYPHS.join} label={t('data.join')} />
        <CardRow {...panelRow('pack')} icon={GLYPHS.pack} label={t('data.shown')} />
      </CardSection>
      <CardSection title={t('data.sheets')}>
        <CardRow {...commandOf('mapSheet')} icon={GLYPHS.sheet} label={t('data.sheet')} />
        <CardRow {...panelRow('layers')} icon={GLYPHS.layers} label={t('data.sheetsShown')} />
      </CardSection>
    </>
  );
}
