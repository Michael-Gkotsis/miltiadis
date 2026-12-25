import { outputMarking } from '@miltiadis/domain';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import type { ContextMenuItem } from '@/shared/ui/index.ts';
import type { ExchangeFormat } from '@/shared/worker-client/index.ts';
import { figuresOf, nameOf } from '../lib/readout.ts';
import type { DrawingExchange, SentOut } from '../model/exchange.ts';
import type { Measurement } from '../model/measurement.ts';
import { useWording } from './use-wording.ts';

/** The entries of the "Export" menu that write the drawings for another map program. */
export function useExportItems(
  exchange: DrawingExchange,
  settings: MapSettingsStore,
  about: Pick<SentOut, 'title' | 'marking'>,
): readonly ContextMenuItem[] {
  const { t } = useTranslation('exchange');
  const words = useWording(settings);
  const { isBusy } = useSyncExternalStore(exchange.store.subscribe, exchange.store.getState);
  const noteOf = (drawing: Measurement): string => {
    const type = exchange.typeOf(drawing);
    const meaning = type === undefined ? [] : [type.name, type.meaning];
    return [figuresOf(words, drawing), ...meaning].filter((line) => line !== '').join('\n');
  };
  const item = (format: ExchangeFormat, label: string, whatFor: string): ContextMenuItem => ({
    id: format,
    label,
    description: whatFor,
    isDisabled: isBusy,
    onAction: () => {
      const marking = outputMarking(about.marking) ?? '';
      const nameOfEach = (each: Measurement): string => nameOf(words, each);
      void exchange.send(format, { ...about, marking, nameOf: nameOfEach, noteOf });
    },
  });
  return [
    item('kml', t('export.kml'), t('export.kmlFor')),
    item('geojson', t('export.geojson'), t('export.geojsonFor')),
    item('gpx', t('export.gpx'), t('export.gpxFor')),
  ];
}
