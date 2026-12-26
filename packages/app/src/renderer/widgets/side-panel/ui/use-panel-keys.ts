/**
 * The keys of the side panel, which also work while it is closed (`docs/design/keys.md`).
 *
 * @remarks
 * Owns: which shortcut opens which panel, and what the keys for groups and hiding act on.
 * Does not own: the keys themselves (`shared/lib/keys`) or what is done (`../model`).
 * Runs in: Electron renderer.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { MeasureSession } from '@/features/measure/index.ts';
import type { TerrainTools } from '@/features/terrain-tools/index.ts';
import { useCommands, type Commands, type Shortcut } from '@/shared/lib/index.ts';
import type { ListActions } from '../model/list-actions.ts';
import { keysInHand, type ListStore } from '../model/list-state.ts';
import type { PanelId, PanelStore } from '@/shared/config/index.ts';

const NONE: Commands = {};

/** The key of each panel. */
export const PANEL_KEYS = {
  drawings: 'drawingsPanel',
  layers: 'layersPanel',
  pack: 'packPanel',
  views: 'viewsPanel',
} as const satisfies Readonly<Record<PanelId, Shortcut>>;

/** Opens and closes the panels; `onClosing` is told before one goes. */
export function usePanelKeys(panels: PanelStore, onClosing: () => void): void {
  const press = (panel: PanelId) => (): undefined => {
    if (panels.store.getState().state?.isOpen === true) onClosing();
    panels.press(panel);
  };
  useCommands({
    [PANEL_KEYS.drawings]: press('drawings'),
    [PANEL_KEYS.layers]: press('layers'),
    [PANEL_KEYS.pack]: press('pack'),
    [PANEL_KEYS.views]: press('views'),
    sidePanel() {
      if (panels.store.getState().state?.isOpen === true) onClosing();
      panels.toggle();
      return undefined;
    },
  });
}

interface ListKeysProps {
  readonly panels: PanelStore;
  readonly list: ListStore;
  readonly actions: ListActions;
  readonly session: MeasureSession;
  readonly tools: TerrainTools;
}

/** Finds, groups and hides what is chosen, on the map or in the list. */
export function useListKeys({ panels, list, actions, session, tools }: ListKeysProps): void {
  const { t } = useTranslation('side-panel');
  /** Acts on what is in hand, and says so while that is nothing. */
  const on = (act: (keys: readonly string[]) => string | undefined) => (): string | undefined => {
    const keys = keysInHand(list, session, tools);
    return keys.length === 0 ? t('said.chooseFirst') : act(keys);
  };
  useCommands({
    findDrawing() {
      list.setState({ isFindAsked: true });
      panels.show('drawings');
      return undefined;
    },
    group: on((keys) => {
      const id = actions.makeGroup(keys, (number) => t('list.groupName', { number }));
      if (id === null) return t('said.locked');
      session.store.setState({ isChoosingSeveral: false });
      list.setState({ renaming: String(id) });
      panels.show('drawings');
      return undefined;
    }),
    hide: on((keys) => {
      actions.hide(keys, true);
      return t('said.hidden', { count: keys.length });
    }),
    showOnly: on((keys) => {
      actions.showOnly(keys);
      return undefined;
    }),
    showAll() {
      actions.showAll();
      return t('said.allShown');
    },
  });
  // Else it is the map's, where one part of a drawing can be lit up (`features/measure`).
  const isChoosing = useSyncExternalStore(
    session.store.subscribe,
    () => session.store.getState().isChoosingSeveral,
  );
  useCommands(
    isChoosing
      ? {
          remove: on((keys) => {
            const present = () => [session.store.getState().committed, tools.store.getState().kept];
            const before = present();
            actions.remove(keys);
            return present().every((each, i) => each === before[i]) ? t('said.locked') : undefined;
          }),
        }
      : NONE,
  );
  // The field that a key asks for stands in the card of what is chosen.
  useEffect(
    () =>
      session.store.subscribe(({ askedField }, before) => {
        if (askedField !== null && before.askedField === null) panels.show('drawings');
      }),
    [session, panels],
  );
}
