import type { Geodetic } from '@miltiadis/domain';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { ContextMenuItem } from '@/shared/ui/index.ts';
import { extendable, type MeasureSession } from '../model/measure-session.ts';
import { canFinish } from '../model/tool-machine.ts';

/**
 * What can be done to the drawing under way, or to what was measured last, for the menu that opens
 * at `at`: beside the pointer, so that no hand has to go to the readout in the corner.
 */
export function useMeasureMenu(session: MeasureSession, at: Geodetic | null): ContextMenuItem[] {
  const { t } = useTranslation('measure');
  const state = useSyncExternalStore(session.store.subscribe, session.store.getState);
  if (at === null) return [];
  const { draft, shownId } = state;
  if (draft.points.length > 0) {
    const send = (type: 'finish' | 'back' | 'cancel') => (): void => {
      session.send({ type });
    };
    const finish = { id: 'finish', label: t('menu.finish'), onAction: send('finish') };
    return [
      ...(canFinish(draft) ? [{ ...finish, shortcut: t('keys.enter') }] : []),
      {
        id: 'back',
        label: t('menu.back'),
        shortcut: t('keys.backspace'),
        onAction: send('back'),
      },
      {
        id: 'cancel',
        label: t('menu.cancel'),
        shortcut: t('keys.escape'),
        onAction: send('cancel'),
      },
    ];
  }
  const items: ContextMenuItem[] = [];
  if (extendable(state) !== undefined) {
    items.push({
      id: 'add-leg',
      label: t('menu.addLeg'),
      onAction: () => {
        session.extend(at);
      },
    });
  }
  if (shownId !== null) {
    items.push({
      id: 'remove',
      label: t('menu.remove'),
      shortcut: t('keys.delete'),
      onAction: () => {
        session.remove(shownId);
      },
    });
  }
  return items;
}
