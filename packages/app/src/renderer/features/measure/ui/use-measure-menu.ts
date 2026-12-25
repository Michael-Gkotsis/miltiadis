import type { Geodetic } from '@miltiadis/domain';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { ContextMenuItem } from '@/shared/ui/index.ts';
import { isEdge, isPath, isWords } from '../model/kinds.ts';
import type { LineShape } from '../model/measurement.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import { nameOf } from '../lib/readout.ts';
import { canFinish } from '../model/tool-machine.ts';

/**
 * What can be done to the drawing under way, or to what was measured last, for the menu that opens
 * at `at`: beside the pointer, so that no hand has to go to the readout in the corner.
 */
export function useMeasureMenu(session: MeasureSession, at: Geodetic | null): ContextMenuItem[] {
  const { t } = useTranslation('measure');
  // Closed, it takes no part in what changes with every movement of the pointer.
  const state = useSyncExternalStore(session.store.subscribe, () =>
    at === null ? null : session.store.getState(),
  );
  if (at === null || state === null) return [];
  const { draft, shownId, committed, picked } = state;
  const roadsItem = (shape: LineShape): ContextMenuItem => ({
    id: 'roads',
    label: shape === 'roads' ? t('menu.offRoads') : t('menu.roads'),
    shortcut: t('keys.roads'),
    onAction: () => {
      session.toggleShape('roads');
    },
  });
  /** The shapes that a distance does not have; that of `shape` is what it goes back from. */
  const shapeItems = (shape: LineShape, isClosed: boolean): ContextMenuItem[] => [
    {
      id: 'curved',
      label: shape === 'curved' ? t('menu.straight') : t('menu.curved'),
      shortcut: t('keys.curved'),
      onAction: () => {
        session.toggleShape('curved');
      },
    },
    ...(isClosed || (shape !== 'roads' && session.hasNoRoads()) ? [] : [roadsItem(shape)]),
  ];
  if (draft.points.length > 0) {
    const send = (type: 'finish' | 'back' | 'cancel') => (): void => {
      session.send({ type });
    };
    const finish = { id: 'finish', label: t('menu.finish'), onAction: send('finish') };
    return [
      ...(canFinish(draft) ? [{ ...finish, shortcut: t('keys.enter') }] : []),
      ...(isPath(draft.tool) || isEdge(draft.tool)
        ? shapeItems(state.nextShape, isEdge(draft.tool))
        : []),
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
  const seen = committed.filter(({ id }) => session.isShownOnMap(id));
  const found = seen.find(({ id }) => id === (target?.id ?? shownId));
  const isOnPoint = found !== undefined && isPath(found.kind) && target?.at !== undefined;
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
  if (found !== undefined && isPath(found.kind) && target !== null && target.at === undefined) {
    items.push({
      id: 'add-point',
      label: t('menu.addPoint'),
      shortcut: t('keys.addPoint'),
      onAction: () => {
        session.addPoint(at);
      },
    });
  }
  if (isOnPoint && session.canTakeOut(start ?? { id: found.id, at })) {
    const point = { id: found.id, at: target.at };
    items.push({
      id: 'take-out',
      label: t('menu.takeOut'),
      onAction: () => {
        session.takeOut(point);
      },
    });
  }
  const chosen = seen.find(({ id }) => id === picked?.id);
  const place = picked?.at;
  if (chosen !== undefined && place !== undefined && target?.at === undefined) {
    // The way to move a point without a drag: by a tap, or by key at the centre.
    items.push({
      id: 'move',
      label: t('menu.move'),
      onAction: () => {
        session.move(place, at);
        session.endMove(true);
      },
    });
  }
  if (found === undefined) return items;
  const { id } = found;
  if ((isPath(found.kind) || isEdge(found.kind)) && id === shownId)
    items.push(...shapeItems(found.shape, isEdge(found.kind)));
  items.push(
    {
      id: 'edit',
      label: t('menu.edit'),
      onAction: () => {
        session.pick(target ?? { id });
      },
    },
    {
      id: 'label',
      label: isWords(found.kind) ? t('menu.text') : t('menu.label'),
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
