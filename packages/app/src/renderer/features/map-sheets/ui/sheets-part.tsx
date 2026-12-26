import type { MapSheet } from '@miltiadis/domain';
import { writeQgisPoints } from '@miltiadis/domain/georef';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import type { FileExport } from '@/shared/api/index.ts';
import { useGuideOffers } from '@/shared/guide-door/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Button, Dialog } from '@/shared/ui/index.ts';
import type { MapSheets } from '../model/map-sheets.ts';
import type { Placing } from '../model/placing.ts';
import { ImportWindow } from './import-window.tsx';
import { AskAboutSheet } from './sheet-dialogs.tsx';
import type { Asked } from './sheet-menu.tsx';
import { SheetsGroup } from './sheets-group.tsx';

/** The points of a sheet as a file of QGIS; the coordinates are those of the grid of the sheet. */
function pointsFile({ placed }: MapSheet): Uint8Array | null {
  if (placed.by === 'file') return null;
  const units = placed.grid === 'wgs84-geo' ? 1e8 : 1000;
  const text = writeQgisPoints(
    placed.points.map(({ at, east, north, isUsed }) => ({
      sheet: [at.xMilli / 1000, at.yMilli / 1000],
      grid: [east / units, north / units],
      isUsed,
    })),
  );
  return new TextEncoder().encode(text);
}

export interface SheetsPartProps {
  readonly sheets: MapSheets;
  readonly placing: Placing;
  readonly packs: PackStore;
  readonly map: MapAdapter | null;
  readonly saves: Pick<FileExport, 'saveFile'>;
  /** The panel is open; closed, only the windows are there. */
  readonly isOpen: boolean;
  readonly isFolded: boolean;
  readonly onToggle: () => void;
}

/** The map sheets of the panel Layers, with every window that they open. */
export function SheetsPart(props: SheetsPartProps) {
  const { sheets, placing, packs, map, saves, isOpen, isFolded, onToggle } = props;
  const { t } = useTranslation('map-sheets');
  const { hasFailed } = useSyncExternalStore(sheets.store.subscribe, sheets.store.getState);
  const { pack } = useSyncExternalStore(packs.store.subscribe, packs.store.getState);
  const [asked, setAsked] = useState<Asked | null>(null);
  const canImport = map !== null && pack !== null;
  const offers = useMemo(
    () => ({ 'map-sheet': { run: canImport ? placing.open : null } }),
    [canImport, placing],
  );
  useGuideOffers(offers);
  return (
    <>
      {isOpen && (
        <SheetsGroup
          sheets={sheets}
          placing={placing}
          isFolded={isFolded}
          onToggle={onToggle}
          hasPack={pack !== null}
          onAsk={setAsked}
          onSavePoints={(sheet) => {
            const bytes = pointsFile(sheet);
            if (bytes !== null) void saves.saveFile('points', sheet.name, bytes);
          }}
        />
      )}
      {asked !== null && (
        <AskAboutSheet
          sheets={sheets}
          asked={asked}
          onClose={() => {
            setAsked(null);
          }}
        />
      )}
      {hasFailed && (
        <Dialog
          isOpen
          onOpenChange={sheets.forgetFailure}
          title={t('title')}
          closeLabel={t('words.close')}
          footer={<Button onPress={sheets.forgetFailure}>{t('ok')}</Button>}
        >
          <p>{t('removeFailed')}</p>
        </Dialog>
      )}
      {map !== null && pack !== null && <ImportWindow placing={placing} map={map} pack={pack} />}
    </>
  );
}
