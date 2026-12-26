import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useExportItems, type DrawingExchange } from '@/features/measure/index.ts';
import { usePrintItem, type PrintSession } from '@/features/print-map/index.ts';
import { usePictureItem, type Pictures } from '@/features/studio/index.ts';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import { useCommandOf } from '@/shared/lib/index.ts';
import { CardRow, CardSection, type ContextMenuItem } from '@/shared/ui/index.ts';
import { GLYPHS } from '../glyphs.tsx';

export interface ExportCardProps {
  readonly exchange: DrawingExchange;
  readonly print: PrintSession;
  readonly pictures: Pictures;
  readonly packs: PackStore;
  readonly settings: MapSettingsStore;
  /** What stands on every file. */
  readonly about: { readonly title: string; readonly marking: string };
}

/** Everything that leaves the application: on paper, as a picture, as a video, as a file. */
export function ExportCard(props: ExportCardProps) {
  const { exchange, print, pictures, packs, settings, about } = props;
  const { t } = useTranslation('top-bar');
  const commandOf = useCommandOf();
  const rowOf = ({ id, label, onAction, ...item }: ContextMenuItem, icon: ReactNode) => (
    <CardRow key={id} {...item} label={label} icon={icon} onPress={onAction} />
  );
  const files = useExportItems(exchange, settings, about);
  return (
    <>
      <CardSection>
        {rowOf(usePrintItem(print, packs), GLYPHS.print)}
        {rowOf(usePictureItem(pictures), GLYPHS.picture)}
        <CardRow
          {...commandOf('studio')}
          icon={GLYPHS.film}
          label={t('export.studio')}
          description={t('export.studioFor')}
        />
      </CardSection>
      <CardSection title={t('export.drawings')}>
        {files.map((item) => rowOf(item, GLYPHS.send))}
      </CardSection>
    </>
  );
}
