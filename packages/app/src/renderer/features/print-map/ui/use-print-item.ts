import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import { useKeyOf } from '@/shared/lib/index.ts';
import type { ContextMenuItem } from '@/shared/ui/index.ts';
import type { PrintSession } from '../model/print-session.ts';

/** The entry of the menu "Export" that opens the print window; with no pack there is no map to print. */
export function usePrintItem(session: PrintSession, { store }: PackStore): ContextMenuItem {
  const { t } = useTranslation('print-map');
  const key = useKeyOf()('print');
  const hasPack = useSyncExternalStore(store.subscribe, () => store.getState().pack !== null);
  return {
    id: 'print',
    label: t('menu.item'),
    description: t('menu.for'),
    ...(key === undefined ? {} : { shortcut: key }),
    isDisabled: !hasPack,
    onAction: session.open,
  };
}
