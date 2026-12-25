import { useEffect } from 'react';
import { shortcutOf } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { centreOf, isNear, pointerOf } from '../lib/places.ts';
import type { TerrainTools } from '../model/terrain-tools.ts';

/** How near a pointer must come to a place to take hold of it: a finger is less exact. */
const GRAB_PX = { mouse: 14, touch: 22 } as const;

/** Feeds the tools from the gestures of the map. */
function followGestures(map: MapAdapter, { store, send, follow }: TerrainTools): () => void {
  const stops = [
    map.pointer.onGesture((gesture) => {
      if (store.getState().tool === null) return;
      const { type } = gesture;
      if (type === 'cancel') send({ type: 'abort' });
      else if (type === 'dragMove' || type === 'dragEnd') send({ type, at: gesture.at });
      else if (type === 'tap' || type === 'dragStart') {
        const { at, pointer } = gesture;
        const from = type === 'tap' ? at : gesture.from;
        const reach = pointer === 'touch' ? GRAB_PX.touch : GRAB_PX.mouse;
        send({ type, from, at, isOn: (place) => isNear(map, place, from, reach) });
      }
    }),
    map.pointer.onChange(() => {
      const { tool, places } = store.getState();
      if (tool === null || places.line?.b !== null) return;
      const at = pointerOf(map);
      // A finger that put the first end down is still there, and shows no second one.
      if (at !== null && !isNear(map, at, places.line.a, 2)) follow(at);
    }),
  ];
  return () => {
    for (const stop of stops) stop();
  };
}

/**
 * The keys: `L`, `P` and `S` take a tool up; `Enter` puts a place at the centre of the map; `Esc` lets go
 * of an end that was picked up, then of what the tool has made, then of the tool.
 */
function followKeys(map: MapAdapter, tools: TerrainTools): () => void {
  const cancel = (): void => {
    const { tool, places } = tools.store.getState();
    if (places.held !== null) tools.letGo();
    else if (tool === 'view' && places.observer !== null) tools.clearView();
    else if (tool !== 'view' && places.line !== null) tools.clearLine();
    else tools.choose(null);
  };
  const onKey = (event: KeyboardEvent): void => {
    const shortcut = shortcutOf(event);
    const isInUse = tools.store.getState().tool !== null;
    if (shortcut === 'sight' || shortcut === 'profile' || shortcut === 'view') {
      event.preventDefault();
      tools.choose(shortcut);
      map.focus();
    } else if (shortcut === 'cancel') {
      if (isInUse) cancel();
    } else if (shortcut === 'finish' && isInUse) {
      const { target } = event;
      // `Enter` on a button is the button's.
      if (target !== document.body && !(target instanceof HTMLCanvasElement)) return;
      event.preventDefault();
      tools.send({ type: 'tap', at: centreOf(map) });
    }
  };
  window.addEventListener('keydown', onKey);
  return () => {
    window.removeEventListener('keydown', onKey);
  };
}

export function useToolsInput(map: MapAdapter, tools: TerrainTools): void {
  useEffect(() => followGestures(map, tools), [map, tools]);
  useEffect(() => followKeys(map, tools), [map, tools]);
}
