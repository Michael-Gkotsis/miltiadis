import type { Geodetic } from '@miltiadis/domain';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { ContextMenuItem } from '@/shared/ui/index.ts';
import { isEdge, isPath, isWords } from '../model/kinds.ts';
import type { LineShape } from '../model/measurement.ts';
import { useKeyOf } from '@/shared/lib/index.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import { partedAt } from '../lib/changes.ts';
import { nameOf } from '../lib/readout.ts';
import { canFinish } from '../model/tool-machine.ts';

export interface MeasureMenu {
  /** First in the menu: what concerns a drawing. */
  readonly ofDrawing: readonly ContextMenuItem[];
  /** After all else: where no drawing is meant, the signs of the map itself are explained. */
  readonly ofMap: readonly ContextMenuItem[];
}

/**
 * What can be done to the drawing under way, or to what was measured last, for the menu that opens
 * at `at`: beside the pointer, so that no hand has to go to the readout in the corner. `showOnly` shows these
 * drawings and nothing else that is drawn or kept, or all of it again.
 */
export function useMeasureMenu(
  session: MeasureSession,
  at: Geodetic | null,
  showOnly: (ids: readonly number[] | null) => void,
): MeasureMenu {
  const { t } = useTranslation('measure');
  const { t: drawingT } = useTranslation('drawing');
  const keyOf = useKeyOf();
  // Closed, it takes no part in what changes with every movement of the pointer.
  const state = useSyncExternalStore(session.store.subscribe, () =>
    at === null ? null : session.store.getState(),
  );
  if (at === null || state === null) return { ofDrawing: [], ofMap: [] };
  const ofDrawing = (items: readonly ContextMenuItem[]): MeasureMenu => ({
    ofDrawing: items,
    ofMap: [],
  });
  const { draft, shownId, committed, picked } = state;
  const roadsItem = (shape: LineShape): ContextMenuItem => ({
    id: 'roads',
    label: shape === 'roads' ? t('menu.offRoads') : t('menu.roads'),
    shortcut: keyOf('roads'),
    onAction: () => {
      session.toggleShape('roads');
    },
  });
  /** The shapes that a distance does not have; that of `shape` is what it goes back from. */
  const shapeItems = (shape: LineShape, isClosed: boolean): ContextMenuItem[] => [
    {
      id: 'curved',
      label: shape === 'curved' ? t('menu.straight') : t('menu.curved'),
      shortcut: keyOf('curved'),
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
    return ofDrawing([
      ...(canFinish(draft) ? [{ ...finish, shortcut: keyOf('finish') }] : []),
      ...(isPath(draft.tool) || isEdge(draft.tool)
        ? shapeItems(state.nextShape, isEdge(draft.tool))
        : []),
      {
        id: 'back',
        label: t('menu.back'),
        shortcut: keyOf('undoPoint'),
        onAction: send('back'),
      },
      {
        id: 'cancel',
        label: t('menu.cancel'),
        shortcut: keyOf('cancel'),
        onAction: send('cancel'),
      },
    ]);
  }
  const target = session.under(at);
  const chosenIds = session.chosenIds().filter(session.isShownOnMap);
  const history: ContextMenuItem[] = [
    ...(state.onlyIds === null
      ? []
      : [
          {
            id: 'rest',
            label: t('menu.rest'),
            onAction: () => {
              showOnly(null);
            },
          },
        ]),
    ...(state.canUndo
      ? [
          {
            id: 'undo',
            label: drawingT('history.undo'),
            shortcut: keyOf('undo'),
            onAction: session.undo,
          },
        ]
      : []),
    ...(state.canRedo
      ? [
          {
            id: 'redo',
            label: drawingT('history.redo'),
            shortcut: keyOf('redo'),
            onAction: session.redo,
          },
        ]
      : []),
  ];
  const isOfMap = target === null && !committed.some((each) => each.id === shownId);
  const meaning: ContextMenuItem = {
    id: 'meaning',
    label: isOfMap ? drawingT('meaning.signs') : drawingT('meaning.open'),
    shortcut: keyOf('meaning'),
    onAction: () => {
      if (target !== null) session.pick(target);
      session.store.setState({ meaningOf: isOfMap ? 'map' : 'chosen' });
    },
  };
  const moveHere: ContextMenuItem = {
    id: 'move-here',
    label: chosenIds.length > 1 ? drawingT('change.moveAllHere') : drawingT('change.moveHere'),
    onAction: () => {
      session.arrange.moveTo(chosenIds, at);
    },
  };
  // A key acts on what is chosen, so only its items name one.
  const isChosen = (ids: readonly number[]): boolean => ids.every((id) => chosenIds.includes(id));
  const hideItem = (ids: readonly number[]): ContextMenuItem => ({
    id: 'hide',
    label: t('menu.hide'),
    ...(isChosen(ids) ? { shortcut: keyOf('hide') } : {}),
    onAction: () => {
      // What is shown alone goes before what is hidden by itself.
      if (state.onlyIds !== null) showOnly(null);
      session.hide(ids, true);
    },
  });
  const onlyItem = (ids: readonly number[]): ContextMenuItem => ({
    id: 'only',
    label: t('menu.only'),
    ...(isChosen(ids) ? { shortcut: keyOf('showOnly') } : {}),
    onAction: () => {
      showOnly(ids);
    },
  });
  if (state.several.length > 0) {
    return ofDrawing([
      moveHere,
      hideItem(chosenIds),
      onlyItem(chosenIds),
      {
        id: 'duplicate',
        label: drawingT('change.duplicate'),
        shortcut: keyOf('duplicate'),
        onAction: () => {
          session.arrange.duplicate(chosenIds);
        },
      },
      {
        id: 'remove',
        label: drawingT('change.remove'),
        shortcut: keyOf('remove'),
        onAction: () => {
          session.arrange.remove(chosenIds);
        },
      },
      ...history,
    ]);
  }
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
      shortcut: keyOf('addPoint'),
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
  if (found === undefined) return { ofDrawing: [...items, ...history], ofMap: [meaning] };
  const { id } = found;
  if (session.isLocked(id)) {
    const unlock: ContextMenuItem = {
      id: 'unlock',
      label: drawingT('change.unlock'),
      onAction: () => {
        session.arrange.lock([id], false);
      },
    };
    // Held by its group alone, it is let go of there.
    const own = found.isLocked ? [unlock] : [];
    return ofDrawing([...own, hideItem([id]), onlyItem([id]), ...history, meaning]);
  }
  if (isOnPoint && partedAt(found, target.at) !== null) {
    const place = target.at;
    items.push({
      id: 'split',
      label: drawingT('change.split'),
      shortcut: keyOf('split'),
      onAction: () => {
        session.arrange.split(id, place);
      },
    });
  }
  // The way to move a whole drawing without a drag.
  if (chosen !== undefined && target === null) items.push(moveHere);
  if ((isPath(found.kind) || isEdge(found.kind)) && id === shownId)
    items.push(...shapeItems(found.shape, isEdge(found.kind)));
  items.push(
    {
      id: 'edit',
      label: t('menu.edit'),
      onAction: () => {
        session.pick(target ?? { id });
        session.store.setState({ isEditAsked: true });
      },
    },
    {
      id: 'label',
      label: isWords(found.kind) ? t('menu.text') : t('menu.label'),
      onAction: () => {
        session.type(id);
      },
    },
    hideItem([id]),
    onlyItem([id]),
    {
      id: 'duplicate',
      label: drawingT('change.duplicate'),
      ...(isChosen([id]) ? { shortcut: keyOf('duplicate') } : {}),
      onAction: () => {
        session.arrange.duplicate([id]);
      },
    },
    {
      id: 'lock',
      label: drawingT('change.lock'),
      ...(isChosen([id]) ? { shortcut: keyOf('lock') } : {}),
      onAction: () => {
        session.arrange.lock([id], true);
      },
    },
    {
      id: 'remove',
      label: t('menu.remove', { name: nameOf({ t }, found) }),
      ...(id === shownId ? { shortcut: keyOf('remove') } : {}),
      onAction: () => {
        session.remove(id);
      },
    },
    ...history,
    meaning,
  );
  return ofDrawing(items);
}
