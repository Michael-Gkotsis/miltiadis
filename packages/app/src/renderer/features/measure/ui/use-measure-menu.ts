import type { Geodetic } from '@miltiadis/domain';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { ContextMenuItem } from '@/shared/ui/index.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import { nameOf } from '../lib/readout.ts';
import { canFinish } from '../model/tool-machine.ts';

/**
 * What can be done to the drawing under way, or to what was measured last, for the menu that opens
 * at `at`: beside the pointer, so that no hand has to go to the readout in the corner.
 */
export function useMeasureMenu(session: MeasureSession, at: Geodetic | null): ContextMenuItem[] {
  const { t } = useTranslation('measure');
  const state = useSyncExternalStore(session.store.subscribe, session.store.getState);
  if (at === null) return [];
  const { draft, shownId, committed } = state;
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
  const target = session.under(at);
  const found = committed.find(({ id }) => id === (target?.id ?? shownId));
  const isOnPoint = found?.kind === 'distance' && target?.at !== undefined;
  const start = isOnPoint ? { id: found.id, at: target.at } : session.startNear(at);
  const items: ContextMenuItem[] = [];
  if (start !== undefined) {
    items.push({
      id: 'add-leg',
      label: isOnPoint ? t('menu.startLeg') : t('menu.addLeg'),
      onAction: () => {
        session.extend(start, isOnPoint ? undefined : at);
      },
    });
  }
  if (found === undefined) return items;
  const { id } = found;
  items.push(
    {
      id: 'edit',
      label: t('menu.edit'),
      onAction: () => {
        session.pick({ id });
      },
    },
    {
      id: 'label',
      label: found.kind === 'text' ? t('menu.text') : t('menu.label'),
      onAction: () => {
        session.type(id);
      },
    },
    {
      id: 'remove',
      label: t('menu.remove', { name: nameOf({ t }, found) }),
      ...(id === shownId ? { shortcut: t('keys.delete') } : {}),
      onAction: () => {
        session.remove(id);
      },
    },
  );
  return items;
}
