/**
 * The one map adapter, with the look of the design tokens (M0 plan 7.8; M1 plan 3.4; ADR-0084).
 *
 * @remarks
 * Owns: which token colours and label sizes the map draws with, in each look of the application, and
 * handing the map another look when it is chosen.
 * Does not own: MapLibre (`shared/map-adapter`) or when the map is made (`load-map.ts`, which loads
 * this module with a dynamic import, so that it and MapLibre stay out of the entry chunk).
 * Runs in: Electron renderer.
 */
import { momentOnMapOf } from '@/entities/moment/index.ts';
import type { LookId, LookSetting } from '@/shared/config/index.ts';
import {
  createMapAdapter,
  mapWorkerUrl,
  type MapAdapter,
  type MapLook,
} from '@/shared/map-adapter/index.ts';
import { colorsOf, TYPE } from '@/shared/ui/index.ts';

/** An aerial picture has no colours of ours to choose, so at night it is only made darker. */
const NIGHT_IMAGERY_LIGHT = 0.4;

const mapLookOf = (look: LookId): MapLook => ({
  palette: colorsOf(look),
  textPx: {
    large: TYPE.title.sizePx,
    medium: TYPE.control.sizePx,
    small: TYPE.caption.sizePx,
    line: TYPE.micro.sizePx,
  },
  ...(look === 'night' ? { imageryLight: NIGHT_IMAGERY_LIGHT } : {}),
});

/** Pictures and videos have it whatever the look of the page, and so has the map while the studio shows one. */
const PICTURE_LOOK = mapLookOf('dark');

/** The map lives as long as the page, and so does its following of `store`. */
export function createMap({ store }: LookSetting): MapAdapter {
  const map = createMapAdapter({
    workerUrl: mapWorkerUrl(),
    look: mapLookOf(store.getState().look),
    pictureLook: PICTURE_LOOK,
  });
  const video = momentOnMapOf(map);
  let shown = store.getState().look;
  const follow = (): void => {
    const look = video.getState().moment === null ? store.getState().look : 'dark';
    if (look === shown) return;
    shown = look;
    map.setLook(look === 'dark' ? PICTURE_LOOK : mapLookOf(look));
  };
  store.subscribe(follow);
  video.subscribe(follow);
  return map;
}
