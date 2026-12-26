import type { MapSheet } from '@miltiadis/domain';
import { useTranslation } from 'react-i18next';
import { ContextMenu, type ContextMenuItem } from '@/shared/ui/index.ts';
import type { SheetRow } from '../lib/sheet-rows.ts';
import type { MapSheets } from '../model/map-sheets.ts';
import type { Placing } from '../model/placing.ts';

export const MORE = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 5h.01M12 12h.01M12 19h.01" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

/** A window that a sheet is asked about in. */
export interface Asked {
  readonly about: 'words' | 'remove';
  readonly row: SheetRow;
}

interface SheetMenuProps {
  readonly sheets: MapSheets;
  readonly placing: Placing;
  readonly row: SheetRow;
  readonly at: { readonly x: number; readonly y: number } | null;
  readonly onClose: () => void;
  readonly onAsk: (asked: Asked) => void;
  readonly onSavePoints: (sheet: MapSheet) => void;
}

/** What can be done with a sheet; one that is missing can only be taken off the list. */
export function SheetMenu(props: SheetMenuProps) {
  const { sheets, placing, row, at, onClose, onAsk, onSavePoints } = props;
  const { t } = useTranslation('map-sheets');
  const { shown, sheet, beside } = row;
  const { sheetId, isShown, hidesMap, name } = shown;
  const why = (isIt: boolean, description: string) =>
    isIt ? { isDisabled: true, description } : {};
  const ofSheet = (it: MapSheet): readonly ContextMenuItem[] => {
    // Sheets are placed in the open pack.
    const notKept =
      beside === null
        ? why(!it.file.isKept, t('menu.notKept'))
        : why(true, t('menu.otherPack', { name: beside.manifest.name }));
    const byFile = why(it.placed.by === 'file', t('menu.noPoints'));
    return [
      {
        id: 'show',
        label: isShown ? t('menu.hide') : t('menu.show'),
        onAction() {
          sheets.change(sheetId, { isShown: !isShown });
        },
      },
      {
        id: 'hide-map',
        label: hidesMap && !it.isWhiteClear ? t('menu.showMap') : t('menu.hideMap'),
        ...why(it.isWhiteClear, t('menu.whiteClear')),
        onAction() {
          sheets.change(sheetId, { hidesMap: !hidesMap });
        },
      },
      {
        id: 'words',
        label: t('menu.words'),
        onAction() {
          onAsk({ about: 'words', row });
        },
      },
      {
        id: 'points',
        label: t('menu.points'),
        ...notKept,
        onAction() {
          placing.openAnew(it, false);
        },
      },
      {
        id: 'margin',
        label: t('menu.margin'),
        ...notKept,
        onAction() {
          placing.openAnew(it, true);
        },
      },
      {
        id: 'save-points',
        label: t('menu.savePoints'),
        ...byFile,
        onAction() {
          onSavePoints(it);
        },
      },
    ];
  };
  const remove: ContextMenuItem = {
    id: 'remove',
    label: t('menu.remove'),
    onAction() {
      onAsk({ about: 'remove', row });
    },
  };
  return (
    <ContextMenu
      at={at}
      label={t('row.more', { name })}
      onClose={onClose}
      items={[...(sheet === null ? [] : ofSheet(sheet)), remove]}
    />
  );
}
