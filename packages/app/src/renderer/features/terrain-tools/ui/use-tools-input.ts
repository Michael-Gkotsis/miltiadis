import type { Geodetic } from '@miltiadis/domain';
import { useEffect } from 'react';
import { shortcutOf, showCard, useCommands } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { centreOf, isNear, pointerOf } from '../lib/places.ts';
import { keptUnder } from '../lib/under.ts';
import type { Kept } from '../model/kept.ts';
import type { Picked } from '../model/picking.ts';
import type { TerrainTools } from '../model/terrain-tools.ts';
import type { PlaceName } from '../model/tool-points.ts';

/** How near a pointer must come to a place to take hold of it: a finger is less exact. */
const GRAB_PX = { mouse: 14, touch: 22 } as const;

/**
 * While no tool is in use, a drag moves a place of what is on the map, and a tap on something kept opens
 * its card.
 */
function followWithoutTool(map: MapAdapter, tools: TerrainTools): () => void {
  const { store, send } = tools;
  /** What the press was on; asked before the gesture is known. */
  let claimed: PlaceName | null = null;
  const underPress = (at: Geodetic): PlaceName | null => {
    const { line, observer } = store.getState().places;
    const isOn = (place: Geodetic | null | undefined): boolean =>
      place != null && isNear(map, place, at, GRAB_PX.touch);
    if (line?.b != null && isOn(line.b)) return 'b';
    if (line?.b != null && isOn(line.a)) return 'a';
    return isOn(observer) ? 'observer' : null;
  };
  const stops = [
    map.pointer.addClaim((at, isTaken) => {
      claimed = isTaken || store.getState().tool !== null ? null : underPress(at);
      return claimed !== null;
    }),
    map.pointer.onGesture((gesture) => {
      const { tool, places, kept } = store.getState();
      // Another tool of the map has the pointer.
      if (tool !== null || map.pointer.getMode() === 'draw') return;
      const by = claimed === 'observer' ? 'view' : tools.lineTool();
      const { type } = gesture;
      if (type === 'cancel') {
        if (places.drag !== null)
          send({ type: 'abort' }, places.drag.end === 'observer' ? 'view' : by);
      } else if (type === 'tap') {
        const reach = GRAB_PX[gesture.pointer === 'touch' ? 'touch' : 'mouse'];
        const found = keptUnder(map, kept, gesture.at, reach);
        if (found !== null) tools.open(found.id);
      } else if (claimed !== null && type === 'dragStart') {
        const from = claimed === 'observer' ? places.observer : places.line?.[claimed];
        send({ type, from: gesture.from, at: gesture.at, isOn: (place) => place === from }, by);
      } else if (places.drag !== null && (type === 'dragMove' || type === 'dragEnd')) {
        send({ type, at: gesture.at }, by);
      }
    }),
  ];
  return () => {
    for (const stop of stops) stop();
  };
}

/** The kept view that is there, or else the place itself. */
function pickedAt(map: MapAdapter, kept: readonly Kept[], at: Geodetic, reachPx: number): Picked {
  const views = kept.filter(({ kind }) => kind === 'view');
  const under = keptUnder(map, views, at, reachPx);
  return { at: under?.a ?? at, kept: under };
}

/** Feeds the tools from the gestures of the map. */
function followGestures(
  map: MapAdapter,
  { store, send, follow, putPicked }: TerrainTools,
): () => void {
  const stops = [
    map.pointer.onGesture((gesture) => {
      const { tool, isPicking, kept } = store.getState();
      if (isPicking && gesture.type === 'tap') {
        putPicked(
          pickedAt(map, kept, gesture.at, GRAB_PX[gesture.pointer === 'touch' ? 'touch' : 'mouse']),
        );
      }
      if (tool === null) return;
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
 * The keys of the tool in use: `Enter` puts a place at the centre of the map; `Esc` lets go
 * of an end that was picked up, then of what the tool has made, then of the tool. A place that is asked for is
 * given and called off by the same two.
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
    const { tool, isPicking, kept } = tools.store.getState();
    const isInUse = tool !== null || isPicking;
    if (shortcut === 'cancel') {
      if (isPicking) tools.putPicked(null);
      else if (isInUse) cancel();
    } else if (shortcut === 'finish' && isInUse) {
      const { target } = event;
      // `Enter` on a button is the button's.
      if (target !== document.body && !(target instanceof HTMLCanvasElement)) return;
      event.preventDefault();
      // Held down it is one press, or both ends of a line would lie in one place.
      if (event.repeat) return;
      const at = centreOf(map);
      if (isPicking) tools.putPicked(pickedAt(map, kept, at, GRAB_PX.touch));
      else tools.send({ type: 'tap', at });
    }
  };
  window.addEventListener('keydown', onKey);
  return () => {
    window.removeEventListener('keydown', onKey);
  };
}

/** `unready` says in words why the tools cannot calculate now; null when they can. */
export function useToolsInput(map: MapAdapter, tools: TerrainTools, unready: string | null): void {
  const choose = (tool: 'sight' | 'profile' | 'view') => (): string | undefined => {
    showCard(null);
    if (unready !== null) return unready;
    tools.choose(tool);
    map.focus();
    return undefined;
  };
  useCommands({ sight: choose('sight'), profile: choose('profile'), view: choose('view') });
  // First, while the pointer is still taken: a tap that answers `pick` gives it back, and opens nothing.
  useEffect(() => followWithoutTool(map, tools), [map, tools]);
  useEffect(() => followGestures(map, tools), [map, tools]);
  useEffect(() => followKeys(map, tools), [map, tools]);
}
