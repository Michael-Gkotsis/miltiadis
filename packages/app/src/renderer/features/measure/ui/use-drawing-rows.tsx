/**
 * The drawings as rows for a list of everything on the map (`docs/plans/left-panel.md` section 4).
 *
 * @remarks
 * Owns: what the row of a drawing says and shows, and what a press on it does.
 * Does not own: the list, the groups or the menu of a row (`widgets/side-panel`), or the figures
 * (`../lib/readout.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Api } from '@/shared/api/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { middleOf } from '../lib/changes.ts';
import { figuresOf, nameOf, riseText } from '../lib/readout.ts';
import { isOff } from '../model/in-groups.ts';
import { idOfChosen, riseOf } from '../model/measure-state.ts';
import { measureSessionOf, type MeasureSession } from '../model/measure-session.ts';
import { DrawingPicture } from './drawing-picture.tsx';
import { useWording } from './use-wording.ts';

export interface DrawingItem {
  readonly id: number;
  readonly groupId: number | null;
  readonly name: string;
  readonly isOff: boolean;
  /** By its own lock; that of its group shows at the group. */
  readonly isLocked: boolean;
}

export interface DrawingRow extends DrawingItem {
  readonly detail: string;
  readonly picture: ReactNode;
  readonly isSelected: boolean;
  readonly onHint: (isOn: boolean) => void;
}

export interface DrawingRowsProps {
  readonly map: MapAdapter;
  readonly api: Pick<Api, 'settings'>;
  /** Whether a place is on the pack that is on the map. */
  readonly isOnMap: (at: Geodetic) => boolean;
}

export interface DrawingRows {
  readonly session: MeasureSession;
  /** In the order of the list. */
  readonly items: readonly DrawingItem[];
  /** The row of one of them, for those in sight. */
  readonly rowOf: (id: number) => DrawingRow | null;
  /** The one drawing that is chosen, on the map or in the list, or was drawn last: `Delete` takes it. */
  readonly chosenId: number | null;
  /** Several that are chosen together. */
  readonly several: readonly number[];
}

/** Moves the map to a drawing; without `isAlways` only if nothing of it is in sight. */
export function bringDrawing(
  map: MapAdapter,
  session: MeasureSession,
  id: number,
  isAlways = false,
): void {
  const drawing = session.store.getState().committed.find((each) => each.id === id);
  if (drawing === undefined) return;
  const { west, south, east, north } = map.camera.view();
  const isSeen = drawing.points.some(
    ({ latDeg, lonDeg }) => lonDeg >= west && lonDeg <= east && latDeg >= south && latDeg <= north,
  );
  const middle = middleOf([drawing]) ?? drawing.points[0];
  if (middle !== undefined && (isAlways || !isSeen)) map.camera.flyTo(middle);
}

export function useDrawingRows({ map, api, isOnMap }: DrawingRowsProps): DrawingRows {
  const { t } = useTranslation('measure');
  const [session] = useState(() => measureSessionOf(map, api.settings));
  const words = useWording(mapSettingsOf(api.settings));
  const { subscribe, getState } = session.store;
  const committed = useSyncExternalStore(subscribe, () => getState().committed);
  const groups = useSyncExternalStore(subscribe, () => getState().groups);
  const onlyIds = useSyncExternalStore(subscribe, () => getState().onlyIds);
  const rises = useSyncExternalStore(subscribe, () => getState().rises);
  const chosenId = useSyncExternalStore(subscribe, () => idOfChosen(getState()));
  const several = useSyncExternalStore(subscribe, () => getState().several);
  return {
    session,
    items: committed.map((each) => ({
      id: each.id,
      groupId: each.groupId,
      name: nameOf(words, each),
      isOff: isOff({ groups, onlyIds }, each),
      isLocked: each.isLocked,
    })),
    rowOf(id) {
      const drawing = committed.find((each) => each.id === id);
      if (drawing === undefined) return null;
      const isHidden = isOff({ groups, onlyIds }, drawing);
      const detail = [
        figuresOf(words, drawing),
        riseText(words, riseOf(rises, drawing)),
        drawing.points.some(isOnMap) ? '' : t('list.outside'),
        isHidden ? t('list.notShown') : '',
      ];
      return {
        id,
        groupId: drawing.groupId,
        name: nameOf(words, drawing),
        detail: detail.filter((text) => text !== '').join(' · '),
        picture: <DrawingPicture drawing={drawing} />,
        isSelected: chosenId === id || several.includes(id),
        isOff: isHidden,
        isLocked: drawing.isLocked,
        onHint: (isOn) => {
          session.hint(isOn ? { id } : null);
        },
      };
    },
    chosenId,
    several,
  };
}
