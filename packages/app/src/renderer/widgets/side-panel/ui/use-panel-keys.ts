/**
 * The keys of the side panel, which also work while it is closed (`docs/design/keys.md`).
 *
 * @remarks
 * Owns: which shortcut opens which panel, and what the keys for groups and hiding act on.
 * Does not own: the keys themselves (`shared/lib/keys`) or what is done (`../model`).
 * Runs in: Electron renderer.
 */
import { useEffect, useEffectEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { MeasureSession } from '@/features/measure/index.ts';
import type { TerrainTools } from '@/features/terrain-tools/index.ts';
import { shortcutOf, type Shortcut } from '@/shared/lib/index.ts';
import type { ListActions } from '../model/list-actions.ts';
import { keysInHand, type ListStore } from '../model/list-state.ts';
import type { PanelId, PanelStore } from '../model/panel-store.ts';

/** The key of each panel. */
export const PANEL_KEYS = {
  drawings: 'drawingsPanel',
  layers: 'layersPanel',
  pack: 'packPanel',
  views: 'viewsPanel',
} as const satisfies Readonly<Record<PanelId, Shortcut>>;

/** Calls `act` for each shortcut that is pressed once; it tells whether the key was for it. */
function useShortcuts(act: (shortcut: Shortcut) => boolean): void {
  const onKey = useEffectEvent((event: KeyboardEvent): void => {
    const shortcut = shortcutOf(event);
    // Held down, a key would open and close a panel over and over.
    if (shortcut === null || event.repeat) return;
    if (act(shortcut)) event.preventDefault();
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent): void => {
      onKey(event);
    };
    window.addEventListener('keydown', listen);
    return () => {
      window.removeEventListener('keydown', listen);
    };
  }, []);
}

/** Opens and closes the panels; `onClosing` is told before one goes. */
export function usePanelKeys(panels: PanelStore, onClosing: () => void): void {
  useShortcuts((shortcut) => {
    const { state } = panels.store.getState();
    if (shortcut === 'sidePanel') {
      if (state?.isOpen === true) onClosing();
      panels.toggle();
      return true;
    }
    const panel = (['drawings', 'layers', 'pack', 'views'] as const).find(
      (id) => PANEL_KEYS[id] === shortcut,
    );
    if (panel === undefined) return false;
    if (state?.isOpen === true) onClosing();
    panels.press(panel);
    return true;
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
  /** Each acts on what is in hand, and does nothing while that is nothing. */
  const isChoosing = (): boolean => session.store.getState().isChoosingSeveral;
  const acts: Partial<Record<Shortcut, (keys: readonly string[]) => void>> = {
    findDrawing: () => {
      list.setState({ isFindAsked: true });
      panels.show('drawings');
    },
    group: (keys) => {
      if (keys.length === 0) return;
      const id = actions.makeGroup(keys, (number) => t('list.groupName', { number }));
      if (id === null) return;
      session.store.setState({ isChoosingSeveral: false });
      list.setState({ renaming: String(id) });
      panels.show('drawings');
    },
    hide: (keys) => {
      if (keys.length === 0) return;
      // Hiding acts on what is hidden by itself, so what was shown alone comes first.
      if (session.store.getState().onlyIds !== null) actions.showOnly(null);
      actions.hide(keys, true);
    },
    showOnly: (keys) => {
      if (keys.length > 0) actions.showOnly(keys);
    },
    showAll: actions.showAll,
    // Else it is the map's, where one part of a drawing can be lit up (`features/measure`).
    remove: (keys) => {
      if (isChoosing()) actions.remove(keys);
    },
  };
  useShortcuts((shortcut) => {
    const act = acts[shortcut];
    act?.(keysInHand(list, session, tools));
    return act !== undefined && (shortcut !== 'remove' || isChoosing());
  });
}
